// Supabase Edge Function: send-worker-push
// الغرض: إرسال إشعار FCM للعمال عبر Firebase Cloud Messaging HTTP v1 API.
// الأسرار المطلوبة في Supabase Secrets:
//   - FIREBASE_PROJECT_ID
//   - FIREBASE_CLIENT_EMAIL
//   - FIREBASE_PRIVATE_KEY (مع استبدال \n بأسطر فعلية)

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

interface PushRequestBody {
  worker_id: string;
  title: string;
  body: string;
  order_id?: string | null;
  data?: Record<string, string>;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8' },
  });
}

function base64UrlEncode(input: Uint8Array | string): string {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function pemToArrayBuffer(pem: string): ArrayBuffer {
  const cleaned = pem
    .replace(/\\n/g, '\n')
    .replace(/-----BEGIN PRIVATE KEY-----/g, '')
    .replace(/-----END PRIVATE KEY-----/g, '')
    .replace(/\s+/g, '');
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

async function getFirebaseAccessToken(clientEmail: string, privateKeyPem: string): Promise<string> {
  const nowSec = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claimSet = base64UrlEncode(
    JSON.stringify({
      iss: clientEmail,
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
      aud: 'https://oauth2.googleapis.com/token',
      iat: nowSec,
      exp: nowSec + 3600,
    })
  );

  const signingInput = `${header}.${claimSet}`;
  const key = await crypto.subtle.importKey(
    'pkcs8',
    pemToArrayBuffer(privateKeyPem),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign']
  );

  const signature = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    key,
    new TextEncoder().encode(signingInput)
  );
  const jwt = `${signingInput}.${base64UrlEncode(new Uint8Array(signature))}`;

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: jwt,
    }),
  });

  if (!tokenRes.ok) {
    const errText = await tokenRes.text();
    throw new Error(`Failed to obtain Firebase OAuth token: ${errText}`);
  }

  const tokenJson = (await tokenRes.json()) as { access_token: string };
  return tokenJson.access_token;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ ok: false, message: 'Method not allowed' }, 405);
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

    const firebaseProjectId = Deno.env.get('FIREBASE_PROJECT_ID');
    const firebaseClientEmail = Deno.env.get('FIREBASE_CLIENT_EMAIL');
    const firebasePrivateKey = Deno.env.get('FIREBASE_PRIVATE_KEY');

    if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey) {
      return jsonResponse({ ok: false, message: 'Missing Supabase server secrets.' }, 500);
    }

    const authHeader = req.headers.get('Authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return jsonResponse({ ok: false, message: 'Unauthorized.' }, 401);
    }

    const callerClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userErr } = await callerClient.auth.getUser();
    if (userErr || !userData?.user) {
      return jsonResponse({ ok: false, message: 'Unauthorized.' }, 401);
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: callerProfile } = await adminClient
      .from('profiles')
      .select('role, is_active')
      .eq('id', userData.user.id)
      .maybeSingle();

    if (!callerProfile || callerProfile.role !== 'admin' || !callerProfile.is_active) {
      return jsonResponse({ ok: false, message: 'Forbidden: admin access required.' }, 403);
    }

    const payload = (await req.json()) as PushRequestBody;
    if (!payload.worker_id || !payload.title || !payload.body) {
      return jsonResponse({ ok: false, message: 'worker_id, title, and body are required.' }, 400);
    }

    const { data: worker, error: workerErr } = await adminClient
      .from('workers')
      .select('id, fcm_tokens')
      .eq('id', payload.worker_id)
      .maybeSingle();

    if (workerErr || !worker) {
      return jsonResponse({ ok: false, message: 'Worker not found.' }, 404);
    }

    const tokens = Array.isArray(worker.fcm_tokens) ? worker.fcm_tokens.filter(Boolean) : [];
    if (tokens.length === 0) {
      return jsonResponse({ ok: true, sent: 0, message: 'No FCM tokens registered for this worker.' });
    }

    if (!firebaseProjectId || !firebaseClientEmail || !firebasePrivateKey) {
      return jsonResponse(
        {
          ok: false,
          configured: false,
          message: 'Firebase secrets are not configured yet (see FCM_SETUP.md).',
        },
        503
      );
    }

    const accessToken = await getFirebaseAccessToken(firebaseClientEmail, firebasePrivateKey);
    const endpoint = `https://fcm.googleapis.com/v1/projects/${firebaseProjectId}/messages:send`;

    const results = await Promise.all(
      tokens.map(async (token) => {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            message: {
              token,
              notification: {
                title: payload.title,
                body: payload.body,
              },
              data: {
                ...(payload.order_id ? { order_id: payload.order_id } : {}),
                ...(payload.data ?? {}),
              },
              android: {
                priority: 'high',
                notification: {
                  channel_id: 'awn_orders',
                  sound: 'default',
                },
              },
            },
          }),
        });
        return { token, ok: res.ok, status: res.status };
      })
    );

    const sent = results.filter((r) => r.ok).length;
    return jsonResponse({ ok: true, sent, total: tokens.length, results });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected push error.';
    return jsonResponse({ ok: false, message }, 500);
  }
});
