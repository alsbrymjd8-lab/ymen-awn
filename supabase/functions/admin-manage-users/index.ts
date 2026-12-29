// Supabase Edge Function: admin-manage-users
// الغرض: إنشاء حسابات المناديب/العمال، تعديل بيانات المندوب، تعيين/إعادة تعيين كلمة السر، وتفعيل/تعطيل الحسابات.
// الأمان: تتحقق من JWT المستخدم وأن دوره role = 'admin' قبل استخدام SUPABASE_SERVICE_ROLE_KEY.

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

const USERNAME_PATTERN = /^[a-z0-9._-]{3,32}$/;

type RequestBody =
  | {
      action: 'create_account';
      role: 'agent' | 'worker';
      full_name: string;
      phone?: string;
      username?: string;
      gender?: 'male' | 'female';
      email?: string;
      password?: string;
      worker_id?: string;
    }
  | {
      action: 'update_agent';
      user_id: string;
      full_name: string;
      phone?: string | null;
      username?: string | null;
      gender?: 'male' | 'female';
    }
  | {
      action: 'set_password';
      user_id: string;
      new_password: string;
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

function jsonResponse(body: unknown, status = 200, corsHeaders: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8' },
  });
}

function normalizeYemeniPhone(raw?: string | null): string {
  let digits = (raw ?? '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('00967')) digits = digits.slice(5);
  else if (digits.startsWith('967') && digits.length >= 12) digits = digits.slice(3);
  if (digits.startsWith('0') && digits.length === 10) digits = digits.slice(1);
  if (/^7[01378]\d{7}$/.test(digits)) return `967${digits}`;
  return digits;
}

function isValidCanonicalYemeniPhone(raw: string): boolean {
  return /^9677[01378]\d{7}$/.test(raw);
}

function normalizeUsername(raw?: string | null): string | null {
  if (!raw) return null;
  const cleaned = raw.trim().toLowerCase().replace(/\s+/g, '');
  return cleaned.length > 0 ? cleaned : null;
}

function generateSecureTempPassword(length = 14): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*';
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
}

function generateOpaqueAgentEmail(): string {
  const token = crypto.randomUUID().replace(/-/g, '').slice(0, 16);
  return `ag_${token}@agents.awn-app.ye`;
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

    if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey) {
      return respond({ ok: false, message: 'Missing server secrets configuration.' }, 500);
    }

    const authHeader = req.headers.get('Authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return respond({ ok: false, message: 'Unauthorized: missing token.' }, 401);
    }

    // 1) التحقق من هوية المتصل عبر JWT الخاص به
    const callerClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userError } = await callerClient.auth.getUser();
    if (userError || !userData?.user) {
      return respond({ ok: false, message: 'Unauthorized: invalid JWT.' }, 401);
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
      return respond({ ok: false, message: 'Forbidden: admin access required.' }, 403);
    }

    const body = (await req.json()) as RequestBody;

    if (body.action === 'create_account') {
      const fullName = body.full_name?.trim() ?? '';
      if (fullName.length < 2) {
        return respond({ ok: false, message: 'يرجى إدخال الاسم الكامل.' }, 400);
      }

      const normalizedPhone = normalizeYemeniPhone(body.phone);
      const normalizedUsername = normalizeUsername(body.username);
      const gender = body.gender === 'female' ? 'female' : 'male';

      if (normalizedPhone && !isValidCanonicalYemeniPhone(normalizedPhone)) {
        return respond({ ok: false, message: 'رقم الهاتف اليمني غير صالح.' }, 400);
      }

      if (normalizedUsername && !USERNAME_PATTERN.test(normalizedUsername)) {
        return respond(
          {
            ok: false,
            message:
              'اسم المستخدم يجب أن يكون 3 إلى 32 حرفاً إنجليزياً صغيراً أو أرقاماً أو (_ . -) بدون مسافات.',
          },
          400
        );
      }

      if (body.role === 'agent' && !normalizedPhone && !normalizedUsername) {
        return respond(
          { ok: false, message: 'يجب إدخال رقم الهاتف أو اسم المستخدم على الأقل للمندوب.' },
          400
        );
      }

      if (body.role === 'worker' && !isValidCanonicalYemeniPhone(normalizedPhone)) {
        return respond(
          { ok: false, message: 'رقم الهاتف اليمني إجباري لمقدّم الخدمة.' },
          400
        );
      }

      const minPwLength = body.role === 'agent' ? 8 : 6;
      if (body.password !== undefined && body.password !== '') {
        if (body.password.length < minPwLength || !body.password.trim()) {
          return respond(
            {
              ok: false,
              message: `كلمة السر يجب أن تكون ${minPwLength} خانات على الأقل.`,
            },
            400
          );
        }
      }

      const email =
        body.email?.trim().toLowerCase() ||
        (body.role === 'worker'
          ? `w_${normalizedPhone}@workers.awn-app.ye`
          : generateOpaqueAgentEmail());

      const initialPassword =
        body.password && body.password.length >= minPwLength
          ? body.password
          : generateSecureTempPassword();

      const { data: created, error: createError } = await adminClient.auth.admin.createUser({
        email,
        password: initialPassword,
        email_confirm: true,
        user_metadata: {
          full_name: fullName,
          role: body.role,
          username: normalizedUsername,
          gender,
        },
      });

      if (createError || !created.user) {
        return respond({ ok: false, message: createError?.message ?? 'Failed to create user.' }, 400);
      }

      const newUserId = created.user.id;

      const { error: insertProfileErr } = await adminClient.from('profiles').insert({
        id: newUserId,
        full_name: fullName,
        phone: normalizedPhone,
        username: normalizedUsername,
        gender,
        role: body.role,
        is_active: true,
      });

      if (insertProfileErr) {
        await adminClient.auth.admin.deleteUser(newUserId);
        const msg =
          insertProfileErr.code === '23505'
            ? 'اسم المستخدم مستخدم بالفعل لحساب آخر.'
            : insertProfileErr.message;
        return respond({ ok: false, message: msg }, 400);
      }

      if (body.role === 'worker' && body.worker_id) {
        const { error: linkError } = await adminClient
          .from('workers')
          .update({
            auth_user_id: newUserId,
            profile_mode: 'with_dashboard',
            is_read_only_mode: false,
          })
          .eq('id', body.worker_id);

        if (linkError) {
          return respond(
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

      // تُعاد كلمة السر مرة واحدة فقط للمدير ولا تُخزّن أبداً في جدول عام
      return respond({
        ok: true,
        user_id: newUserId,
        email,
        username: normalizedUsername,
        phone: normalizedPhone,
        temp_password: initialPassword,
        message: 'تم إنشاء الحساب بنجاح. انسخ بيانات الدخول الآن فلن تظهر كلمة السر مرة أخرى.',
      });
    }

    if (body.action === 'update_agent') {
      if (!body.user_id) {
        return respond({ ok: false, message: 'user_id is required.' }, 400);
      }
      const fullName = body.full_name?.trim() ?? '';
      if (fullName.length < 2) {
        return respond({ ok: false, message: 'يرجى إدخال الاسم الكامل للمندوب.' }, 400);
      }

      const normalizedPhone = normalizeYemeniPhone(body.phone);
      const normalizedUsername = normalizeUsername(body.username);
      const gender = body.gender === 'female' ? 'female' : 'male';

      if (normalizedPhone && !isValidCanonicalYemeniPhone(normalizedPhone)) {
        return respond({ ok: false, message: 'رقم الهاتف اليمني غير صالح.' }, 400);
      }
      if (normalizedUsername && !USERNAME_PATTERN.test(normalizedUsername)) {
        return respond(
          {
            ok: false,
            message:
              'اسم المستخدم يجب أن يكون 3 إلى 32 حرفاً إنجليزياً صغيراً أو أرقاماً أو (_ . -) بدون مسافات.',
          },
          400
        );
      }
      if (!normalizedPhone && !normalizedUsername) {
        return respond(
          { ok: false, message: 'يجب توفر رقم الهاتف أو اسم المستخدم على الأقل للمندوب.' },
          400
        );
      }

      const { data: targetProfile, error: targetErr } = await adminClient
        .from('profiles')
        .select('id, role')
        .eq('id', body.user_id)
        .maybeSingle();

      if (targetErr || !targetProfile || targetProfile.role !== 'agent') {
        return respond({ ok: false, message: 'حساب المندوب غير موجود.' }, 404);
      }

      const { error: updateProfileErr } = await adminClient
        .from('profiles')
        .update({
          full_name: fullName,
          phone: normalizedPhone,
          username: normalizedUsername,
          gender,
          updated_at: new Date().toISOString(),
        })
        .eq('id', body.user_id);

      if (updateProfileErr) {
        const msg =
          updateProfileErr.code === '23505'
            ? 'اسم المستخدم مستخدم بالفعل لحساب آخر.'
            : updateProfileErr.message;
        return respond({ ok: false, message: msg }, 400);
      }

      // مزامنة بيانات Auth (وتحديث البريد الداخلي فقط للحسابات القديمة ذات النمط المباشر a_ أو au_)
      const { data: existingAuth } = await adminClient.auth.admin.getUserById(body.user_id);
      const currentEmail = existingAuth?.user?.email?.toLowerCase() ?? '';
      const isLegacyDeterministicAgentEmail =
        /^(?:a|au)_.+@agents\.awn-app\.ye$/.test(currentEmail);

      const authPatch: {
        email?: string;
        email_confirm?: boolean;
        user_metadata: Record<string, unknown>;
      } = {
        user_metadata: {
          ...(existingAuth?.user?.user_metadata ?? {}),
          full_name: fullName,
          username: normalizedUsername,
          gender,
        },
      };

      if (isLegacyDeterministicAgentEmail) {
        const syncedEmail = normalizedPhone
          ? `a_${normalizedPhone}@agents.awn-app.ye`
          : `au_${normalizedUsername}@agents.awn-app.ye`;
        if (syncedEmail !== currentEmail) {
          authPatch.email = syncedEmail;
          authPatch.email_confirm = true;
        }
      }

      const { error: syncAuthErr } = await adminClient.auth.admin.updateUserById(
        body.user_id,
        authPatch
      );

      if (syncAuthErr) {
        return respond(
          { ok: false, message: `تم تحديث الملف لكن فشلت مزامنة Auth: ${syncAuthErr.message}` },
          400
        );
      }

      return respond({
        ok: true,
        user_id: body.user_id,
        username: normalizedUsername,
        phone: normalizedPhone,
        email: authPatch.email ?? currentEmail,
        message: 'تم تحديث بيانات المندوب ومزامنة معرّف الدخول بنجاح.',
      });
    }

    if (body.action === 'set_password') {
      if (!body.user_id) {
        return respond({ ok: false, message: 'user_id is required.' }, 400);
      }

      const { data: targetProfile, error: targetErr } = await adminClient
        .from('profiles')
        .select('id, role')
        .eq('id', body.user_id)
        .maybeSingle();

      if (targetErr || !targetProfile) {
        return respond({ ok: false, message: 'الحساب غير موجود.' }, 404);
      }
      if (targetProfile.role === 'admin' && body.user_id !== userData.user.id) {
        return respond({ ok: false, message: 'لا يمكن تغيير كلمة مرور حساب مدير آخر.' }, 403);
      }

      const minPwLength = targetProfile.role === 'worker' ? 6 : 8;
      if (!body.new_password || body.new_password.length < minPwLength || !body.new_password.trim()) {
        return respond(
          { ok: false, message: `كلمة السر الجديدة يجب أن تكون ${minPwLength} خانات على الأقل.` },
          400
        );
      }

      const { error: resetError } = await adminClient.auth.admin.updateUserById(body.user_id, {
        password: body.new_password,
      });

      if (resetError) {
        return respond({ ok: false, message: resetError.message }, 400);
      }

      return respond({
        ok: true,
        user_id: body.user_id,
        message: 'تم تعيين كلمة السر الجديدة بنجاح.',
      });
    }

    if (body.action === 'reset_random_password') {
      if (!body.user_id) {
        return respond({ ok: false, message: 'user_id is required.' }, 400);
      }

      const { data: targetProfile, error: targetErr } = await adminClient
        .from('profiles')
        .select('id, role')
        .eq('id', body.user_id)
        .maybeSingle();

      if (targetErr || !targetProfile) {
        return respond({ ok: false, message: 'الحساب غير موجود.' }, 404);
      }
      if (targetProfile.role === 'admin' && body.user_id !== userData.user.id) {
        return respond({ ok: false, message: 'لا يمكن إعادة تعيين كلمة مرور حساب مدير آخر.' }, 403);
      }

      const tempPassword = generateSecureTempPassword();
      const { error: resetError } = await adminClient.auth.admin.updateUserById(body.user_id, {
        password: tempPassword,
      });

      if (resetError) {
        return respond({ ok: false, message: resetError.message }, 400);
      }

      return respond({
        ok: true,
        user_id: body.user_id,
        temp_password: tempPassword,
        message: 'تم توليد كلمة سر مؤقتة جديدة. سلّمها للمستخدم الآن.',
      });
    }

    if (body.action === 'toggle_active') {
      if (!body.user_id || typeof body.is_active !== 'boolean') {
        return respond({ ok: false, message: 'user_id and is_active are required.' }, 400);
      }
      if (body.user_id === userData.user.id && !body.is_active) {
        return respond({ ok: false, message: 'لا يمكن تعطيل حسابك الإداري الحالي.' }, 400);
      }

      const { data: targetProfile, error: targetErr } = await adminClient
        .from('profiles')
        .select('id, role')
        .eq('id', body.user_id)
        .maybeSingle();

      if (targetErr || !targetProfile) {
        return respond({ ok: false, message: 'الحساب غير موجود.' }, 404);
      }
      if (targetProfile.role === 'admin' && body.user_id !== userData.user.id) {
        return respond({ ok: false, message: 'لا يمكن تغيير حالة حساب مدير آخر.' }, 403);
      }

      const { error: toggleProfileErr } = await adminClient
        .from('profiles')
        .update({ is_active: body.is_active })
        .eq('id', body.user_id);

      if (toggleProfileErr) {
        return respond({ ok: false, message: toggleProfileErr.message }, 400);
      }

      // حظر/فك حظر المستخدم على مستوى Supabase Auth أيضاً
      await adminClient.auth.admin.updateUserById(body.user_id, {
        ban_duration: body.is_active ? 'none' : '876000h',
      });

      return respond({
        ok: true,
        user_id: body.user_id,
        is_active: body.is_active,
        message: body.is_active ? 'تم تفعيل الحساب.' : 'تم تعطيل الحساب.',
      });
    }

    return respond({ ok: false, message: 'Unsupported action.' }, 400);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected server error.';
    return respond({ ok: false, message }, 500);
  }
});
