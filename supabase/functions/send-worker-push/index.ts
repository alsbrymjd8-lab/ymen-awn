// Supabase Edge Function: send-worker-push
// الغرض: إرسال إشعار FCM لمقدّم خدمة واحد أو مجموعة (Batch) عبر Firebase Cloud Messaging HTTP v1 API
// مع تنظيف الرموز المنتهية (UNREGISTERED / 404) تلقائياً من workers.fcm_tokens.
// الأسرار المطلوبة في Supabase Secrets:
//   - FIREBASE_PROJECT_ID
//   - FIREBASE_CLIENT_EMAIL
//   - FIREBASE_PRIVATE_KEY (مع استبدال \n بأسطر فعلية)
//   - ALLOWED_ORIGINS (اختياري: قائمة نطاقات مفصولة بفاصلة)

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const DEFAULT_ALLOWED_ORIGINS = [
  'https://localhost',
  'capacitor://localhost',
  'http://localhost:5173',
  'http://localhost:4173',
];

function getCorsHeaders(req: Request): Record<string, string> {
  const configured = (Deno.env.get('ALLOWED_ORIGINS') ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  const allowList = configured.length > 0 ? configured : DEFAULT_ALLOWED_ORIGINS;
  const origin = req.headers.get('Origin') ?? '';
  const allowOrigin = origin && allowList.includes(origin) ? origin : allowList[0];

  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };
}

interface PushRequestBody {
  worker_id?: string;
  worker_ids?: string[];
  title: string;
  body: string;
  order_id?: string | null;
  data?: Record<string, string>;
}

function jsonResponse(
  body: unknown,
  status = 200,
  corsHeaders: Record<string, string> = {}
): Response {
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

function isUnregisteredFcmResponse(status: number, bodyText: string): boolean {
  if (status === 404) return true;
  return bodyText.includes('UNREGISTERED') || bodyText.includes('NOT_FOUND');
}

Deno.serve(async (req: Request) => {
  const corsHeaders = getCorsHeaders(req);
  const respond = (body: unknown, status = 200) => jsonResponse(body, status, corsHeaders);

  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return respond({ ok: false, message: 'Method not allowed' }, 405);
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

    const firebaseProjectId = Deno.env.get('FIREBASE_PROJECT_ID');
    const firebaseClientEmail = Deno.env.get('FIREBASE_CLIENT_EMAIL');
    const firebasePrivateKey = Deno.env.get('FIREBASE_PRIVATE_KEY');

    if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey) {
      return respond({ ok: false, message: 'Missing Supabase server secrets.' }, 500);
    }

    const authHeader = req.headers.get('Authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return respond({ ok: false, message: 'Unauthorized.' }, 401);
    }

    const callerClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userErr } = await callerClient.auth.getUser();
    if (userErr || !userData?.user) {
      return respond({ ok: false, message: 'Unauthorized.' }, 401);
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
      return respond({ ok: false, message: 'Forbidden: admin access required.' }, 403);
    }

    const payload = (await req.json()) as PushRequestBody;
    const targetIds = Array.from(
      new Set(
        [
          ...(Array.isArray(payload.worker_ids) ? payload.worker_ids : []),
          ...(payload.worker_id ? [payload.worker_id] : []),
        ].filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
      )
    );

    if (targetIds.length === 0 || !payload.title || !payload.body) {
      return respond(
        { ok: false, message: 'worker_id/worker_ids, title, and body are required.' },
        400
      );
    }

    const { data: workers, error: workerErr } = await adminClient
      .from('workers')
      .select('id, fcm_tokens')
      .in('id', targetIds);

    if (workerErr || !workers || workers.length === 0) {
      return respond({ ok: false, message: 'Worker(s) not found.' }, 404);
    }

    const targets = workers.map((w) => ({
      id: w.id as string,
      tokens: Array.isArray(w.fcm_tokens)
        ? (w.fcm_tokens as string[]).filter((t) => typeof t === 'string' && t.length > 0)
        : [],
    }));
    const totalTokens = targets.reduce((acc, t) => acc + t.tokens.length, 0);

    if (totalTokens === 0) {
      return respond({
        ok: true,
        sent: 0,
        total: 0,
        pruned: 0,
        message: 'No FCM tokens registered for the selected worker(s).',
      });
    }

    if (!firebaseProjectId || !firebaseClientEmail || !firebasePrivateKey) {
      return respond(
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

    let sent = 0;
    let pruned = 0;

    await Promise.all(
      targets.map(async (workerTarget) => {
        if (workerTarget.tokens.length === 0) return;

        const deadTokens = new Set<string>();
        await Promise.all(
          workerTarget.tokens.map(async (token) => {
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

            if (res.ok) {
              sent += 1;
              return;
            }
            const errBody = await res.text().catch(() => '');
            if (isUnregisteredFcmResponse(res.status, errBody)) {
              deadTokens.add(token);
            }
          })
        );

        if (deadTokens.size > 0) {
          const remaining = workerTarget.tokens.filter((t) => !deadTokens.has(t));
          const { error: pruneErr } = await adminClient
            .from('workers')
            .update({ fcm_tokens: remaining })
            .eq('id', workerTarget.id);
          if (!pruneErr) {
            pruned += deadTokens.size;
          }
        }
      })
    );

    return respond({ ok: true, sent, total: totalTokens, pruned });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected push error.';
    return respond({ ok: false, message }, 500);
  }
});
