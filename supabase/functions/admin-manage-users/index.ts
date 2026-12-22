// Supabase Edge Function: admin-manage-users
// الغرض: إنشاء حسابات المناديب/العمال، إعادة تعيين كلمة سر عشوائية مؤقتة، وتفعيل/تعطيل الحسابات.
// الأمان: تتحقق من JWT المستخدم وأن دوره role = 'admin' قبل استخدام SUPABASE_SERVICE_ROLE_KEY.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

type RequestBody =
  | {
      action: 'create_account';
      role: 'agent' | 'worker';
      full_name: string;
      phone: string;
      email?: string;
      worker_id?: string;
    }
  | {
      action: 'reset_random_password';
      user_id: string;
    }
  | {
      action: 'toggle_active';
      user_id: string;
      is_active: boolean;
    };

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8' },
  });
}

function normalizeYemeniPhone(raw: string): string {
  let digits = (raw ?? '').replace(/\D/g, '');
  if (digits.startsWith('00967')) digits = digits.slice(5);
  else if (digits.startsWith('967') && digits.length >= 12) digits = digits.slice(3);
  if (digits.startsWith('0') && digits.length === 10) digits = digits.slice(1);
  if (/^7[01378]\d{7}$/.test(digits)) return `967${digits}`;
  return digits;
}

function generateSecureTempPassword(length = 14): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*';
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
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

    if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey) {
      return jsonResponse({ ok: false, message: 'Missing server secrets configuration.' }, 500);
    }

    const authHeader = req.headers.get('Authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return jsonResponse({ ok: false, message: 'Unauthorized: missing token.' }, 401);
    }

    // 1) التحقق من هوية المتصل عبر JWT الخاص به
    const callerClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userError } = await callerClient.auth.getUser();
    if (userError || !userData?.user) {
      return jsonResponse({ ok: false, message: 'Unauthorized: invalid JWT.' }, 401);
    }

    // 2) استخدام Service Role فقط للتحقق من الدور الإداري وتنفيذ العملية المطلوبة
    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: callerProfile, error: profileError } = await adminClient
      .from('profiles')
      .select('role, is_active')
      .eq('id', userData.user.id)
      .maybeSingle();

    if (profileError || !callerProfile || callerProfile.role !== 'admin' || !callerProfile.is_active) {
      return jsonResponse({ ok: false, message: 'Forbidden: admin access required.' }, 403);
    }

    const body = (await req.json()) as RequestBody;

    if (body.action === 'create_account') {
      const normalizedPhone = normalizeYemeniPhone(body.phone);
      const email =
        body.email?.trim().toLowerCase() ||
        (body.role === 'worker'
          ? `w_${normalizedPhone}@workers.awn-app.ye`
          : `a_${normalizedPhone}@agents.awn-app.ye`);

      const tempPassword = generateSecureTempPassword();

      const { data: created, error: createError } = await adminClient.auth.admin.createUser({
        email,
        password: tempPassword,
        email_confirm: true,
        user_metadata: {
          full_name: body.full_name.trim(),
          role: body.role,
        },
      });

      if (createError || !created.user) {
        return jsonResponse({ ok: false, message: createError?.message ?? 'Failed to create user.' }, 400);
      }

      const newUserId = created.user.id;

      const { error: insertProfileErr } = await adminClient.from('profiles').insert({
        id: newUserId,
        full_name: body.full_name.trim(),
        phone: normalizedPhone,
        role: body.role,
        is_active: true,
      });

      if (insertProfileErr) {
        await adminClient.auth.admin.deleteUser(newUserId);
        return jsonResponse({ ok: false, message: insertProfileErr.message }, 400);
      }

      if (body.role === 'worker' && body.worker_id) {
        const { error: linkError } = await adminClient
          .from('workers')
          .update({ auth_user_id: newUserId })
          .eq('id', body.worker_id);

        if (linkError) {
          return jsonResponse(
            {
              ok: false,
              user_id: newUserId,
              email,
              message: `تم إنشاء الحساب لكن فشل ربطه بالعامل: ${linkError.message}`,
            },
            500
          );
        }
      }

      // تُعاد كلمة السر المؤقتة مرة واحدة فقط للمدير ولا تُخزّن أبداً في جدول عام
      return jsonResponse({
        ok: true,
        user_id: newUserId,
        email,
        temp_password: tempPassword,
        message: 'تم إنشاء الحساب بنجاح. انسخ كلمة السر المؤقتة الآن فلن تظهر مرة أخرى.',
      });
    }

    if (body.action === 'reset_random_password') {
      if (!body.user_id) {
        return jsonResponse({ ok: false, message: 'user_id is required.' }, 400);
      }

      const tempPassword = generateSecureTempPassword();
      const { error: resetError } = await adminClient.auth.admin.updateUserById(body.user_id, {
        password: tempPassword,
      });

      if (resetError) {
        return jsonResponse({ ok: false, message: resetError.message }, 400);
      }

      return jsonResponse({
        ok: true,
        user_id: body.user_id,
        temp_password: tempPassword,
        message: 'تم توليد كلمة سر مؤقتة جديدة. سلّمها للمستخدم الآن.',
      });
    }

    if (body.action === 'toggle_active') {
      if (!body.user_id || typeof body.is_active !== 'boolean') {
        return jsonResponse({ ok: false, message: 'user_id and is_active are required.' }, 400);
      }

      const { error: toggleProfileErr } = await adminClient
        .from('profiles')
        .update({ is_active: body.is_active })
        .eq('id', body.user_id);

      if (toggleProfileErr) {
        return jsonResponse({ ok: false, message: toggleProfileErr.message }, 400);
      }

      // حظر/فك حظر المستخدم على مستوى Supabase Auth أيضاً
      await adminClient.auth.admin.updateUserById(body.user_id, {
        ban_duration: body.is_active ? 'none' : '876000h',
      });

      return jsonResponse({
        ok: true,
        user_id: body.user_id,
        is_active: body.is_active,
        message: body.is_active ? 'تم تفعيل الحساب.' : 'تم تعطيل الحساب.',
      });
    }

    return jsonResponse({ ok: false, message: 'Unsupported action.' }, 400);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected server error.';
    return jsonResponse({ ok: false, message }, 500);
  }
});
