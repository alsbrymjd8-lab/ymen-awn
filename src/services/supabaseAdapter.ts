import { requireSupabase } from '../lib/supabase';
import type {
  AdminManageUserAction,
  AdminManageUserResult,
  AdminOrderUpdateInput,
  AdminUpdateWorkerProfileInput,
  AdminWorkerUpdateInput,
  AgentPortalStats,
  AgentRegisteredWorkersPayload,
  AgentResubmitDocsInput,
  AgentResubmitDocsResult,
  AgentWorkerSummary,
  AppSettings,
  AuthSession,
  CreatedOrderReceipt,
  CreateOrderV2Input,
  CustomerOrderTrackingView,
  DataAdapter,
  District,
  Governorate,
  OrderRecord,
  Profile,
  RegisterWorkerV2Input,
  StorageBucketName,
  Trade,
  TradeCategory,
  UpdateAppSettingsInput,
  UserRole,
  WorkerDashboardData,
  WorkerNotification,
  WorkerRecord,
  WorkerSelfUpdateInput,
  WorkerStatusV2,
} from '../types';
import {
  canonicalYemeniPhone,
  isValidCanonicalYemeniPhone,
  normalizeUsername,
  resolveAuthEmail,
} from '../utils/authIdentity';
import { MAX_WORKER_BIO_LENGTH } from '../utils/constants';

const INACTIVE_ACCOUNT_MSG = 'هذا الحساب موقوف حالياً، يرجى التواصل مع إدارة عون.';
const PROFILE_SELECT_COLS =
  'id, full_name, phone, username, avatar_path, gender, role, is_active, created_at, updated_at';

function computeEmptyAgentStats(): AgentPortalStats {
  return {
    total: 0,
    today: 0,
    this_month: 0,
    pending_review: 0,
    needs_docs: 0,
    approved: 0,
    rejected: 0,
    suspended: 0,
  };
}

function randomPathSegment(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
}

async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  const response = await fetch(dataUrl);
  return response.blob();
}

const ALLOWED_UPLOAD_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

async function uploadToPrivateBucket(
  bucket: StorageBucketName,
  folder: string,
  fileInput: File | Blob | string | null | undefined
): Promise<string | null> {
  if (!fileInput) return null;
  if (typeof fileInput === 'string' && !fileInput.startsWith('data:')) {
    return fileInput;
  }

  const client = requireSupabase();
  let blob: Blob;
  let ext = 'jpg';

  if (typeof fileInput === 'string') {
    blob = await dataUrlToBlob(fileInput);
    const mimeMatch = fileInput.match(/^data:image\/([a-zA-Z0-9+]+);/);
    if (mimeMatch) ext = mimeMatch[1] === 'jpeg' ? 'jpg' : mimeMatch[1];
  } else {
    blob = fileInput;
    if (fileInput instanceof File && fileInput.name.includes('.')) {
      ext = fileInput.name.split('.').pop()?.toLowerCase() ?? 'jpg';
    } else if (blob.type.startsWith('image/')) {
      const sub = blob.type.split('/')[1];
      ext = sub === 'jpeg' ? 'jpg' : sub || 'jpg';
    }
  }

  const mimeType = (blob.type || 'image/jpeg').toLowerCase();
  if (!ALLOWED_UPLOAD_IMAGE_TYPES.has(mimeType)) {
    throw new Error('صيغة الملف غير مدعومة. يرجى رفع صورة (JPG أو PNG أو WebP).');
  }
  if (blob.size > MAX_UPLOAD_BYTES) {
    throw new Error('حجم الصورة يتجاوز الحد المسموح (5 ميجابايت).');
  }

  const path = `${folder}/${randomPathSegment()}.${ext}`;
  const { error } = await client.storage.from(bucket).upload(path, blob, {
    upsert: false,
    contentType: mimeType,
  });

  if (error) {
    throw new Error(`فشل رفع الملف (${error.message})`);
  }

  return path;
}

async function buildAuthSession(
  userId: string,
  email: string
): Promise<AuthSession | null> {
  const result = await buildAuthSessionDetailed(userId, email);
  return result.session;
}

async function buildAuthSessionDetailed(
  userId: string,
  email: string
): Promise<{ session: AuthSession | null; isInactive: boolean }> {
  const client = requireSupabase();
  const { data: profile, error } = await client
    .from('profiles')
    .select(PROFILE_SELECT_COLS)
    .eq('id', userId)
    .maybeSingle();

  if (error || !profile) {
    return { session: null, isInactive: false };
  }
  if (!profile.is_active) {
    return { session: null, isInactive: true };
  }

  return {
    session: {
      userId,
      email,
      profile: {
        ...profile,
        phone: profile.phone ?? '',
        username: profile.username ?? null,
        avatar_path: profile.avatar_path ?? null,
        gender: profile.gender === 'female' ? 'female' : 'male',
      } as Profile,
      isDemoSession: false,
    },
    isInactive: false,
  };
}

/**
 * Live Supabase Data Adapter (Postgres + Auth + Storage Signed URLs + RPC + Realtime).
 * Used automatically when VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are configured.
 * Contains zero demo shortcuts or hardcoded passwords.
 */
export const supabaseAdapter: DataAdapter = {
  mode: 'supabase',

  // ---------------- Auth ----------------
  async getSession(): Promise<AuthSession | null> {
    const client = requireSupabase();
    const { data, error } = await client.auth.getSession();
    if (error || !data.session?.user) return null;
    return buildAuthSession(
      data.session.user.id,
      data.session.user.email ?? ''
    );
  },

  async signInWithIdentifier(
    identifier: string,
    password: string,
    roleHint?: UserRole
  ): Promise<AuthSession> {
    const client = requireSupabase();
    const trimmed = identifier.trim();
    let email = '';

    if (roleHint === 'agent' && !trimmed.includes('@')) {
      const normalizedUser = normalizeUsername(trimmed);
      let resolved: string | null = null;
      try {
        const { data: rpcEmail } = await client.rpc('resolve_agent_login_email', {
          p_identifier: normalizedUser,
        });
        if (typeof rpcEmail === 'string' && rpcEmail.includes('@')) {
          resolved = rpcEmail.trim().toLowerCase();
        }
      } catch {
        // Fallback to deterministic phone-based email for legacy agents if RPC unavailable
      }

      if (resolved) {
        email = resolved;
      } else if (isValidCanonicalYemeniPhone(trimmed)) {
        email = resolveAuthEmail(trimmed, 'agent');
      } else {
        // Generic error to avoid leaking account existence
        throw new Error('بيانات الدخول غير صحيحة أو الحساب غير مفعّل.');
      }
    } else {
      email = resolveAuthEmail(trimmed, roleHint);
    }

    const { data, error } = await client.auth.signInWithPassword({
      email,
      password,
    });

    if (error || !data.user) {
      const errMsg = error?.message?.toLowerCase() ?? '';
      if (errMsg.includes('banned')) {
        throw new Error(INACTIVE_ACCOUNT_MSG);
      }
      throw new Error('بيانات الدخول غير صحيحة أو الحساب غير مفعّل.');
    }

    const { session, isInactive } = await buildAuthSessionDetailed(
      data.user.id,
      data.user.email ?? email
    );
    if (!session) {
      await client.auth.signOut();
      throw new Error(
        isInactive
          ? INACTIVE_ACCOUNT_MSG
          : 'تم تعطيل هذا الحساب أو لم يتم إعداد صلاحياته بعد.'
      );
    }
    return session;
  },

  async signOut(): Promise<void> {
    const client = requireSupabase();
    await client.auth.signOut();
  },

  onAuthStateChange(callback: (session: AuthSession | null) => void): () => void {
    const client = requireSupabase();
    const { data } = client.auth.onAuthStateChange((_event, rawSession) => {
      if (!rawSession?.user) {
        callback(null);
        return;
      }
      void buildAuthSession(
        rawSession.user.id,
        rawSession.user.email ?? ''
      ).then(callback);
    });
    return () => {
      data.subscription.unsubscribe();
    };
  },

  // ---------------- Catalogs & Settings ----------------
  async getGovernorates(includeInactive = false): Promise<Governorate[]> {
    const client = requireSupabase();
    let query = client
      .from('governorates')
      .select('id, name, is_active, sort_order')
      .order('sort_order', { ascending: true });
    if (!includeInactive) query = query.eq('is_active', true);

    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return (data ?? []) as Governorate[];
  },

  async getDistricts(
    governorateId?: string,
    includeInactive = false
  ): Promise<District[]> {
    const client = requireSupabase();
    let query = client
      .from('districts')
      .select('id, governorate_id, name, is_active, sort_order')
      .order('sort_order', { ascending: true });
    if (governorateId) query = query.eq('governorate_id', governorateId);
    if (!includeInactive) query = query.eq('is_active', true);

    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return (data ?? []) as District[];
  },

  async getTradeCategories(includeInactive = false): Promise<TradeCategory[]> {
    const client = requireSupabase();
    let query = client
      .from('trade_categories')
      .select('id, name, icon_name, is_active, sort_order')
      .order('sort_order', { ascending: true });
    if (!includeInactive) query = query.eq('is_active', true);

    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return (data ?? []).map((row) => ({
      id: row.id,
      name: row.name,
      icon_name: row.icon_name || 'briefcase',
      is_active: row.is_active !== false,
      sort_order: row.sort_order ?? 0,
    })) as TradeCategory[];
  },

  async getTrades(categoryId?: string, includeInactive = false): Promise<Trade[]> {
    const client = requireSupabase();
    let query = client
      .from('trades')
      .select('id, category_id, name, search_keywords, is_featured, is_active, sort_order')
      .order('sort_order', { ascending: true });
    if (categoryId) query = query.eq('category_id', categoryId);
    if (!includeInactive) query = query.eq('is_active', true);

    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return (data ?? []).map((row) => ({
      id: row.id,
      category_id: row.category_id,
      name: row.name,
      search_keywords: Array.isArray(row.search_keywords) ? row.search_keywords : [],
      is_featured: Boolean(row.is_featured),
      is_active: row.is_active !== false,
      sort_order: row.sort_order ?? 0,
    })) as Trade[];
  },

  async getSettings(): Promise<AppSettings> {
    const client = requireSupabase();
    const { data, error } = await client
      .from('settings')
      .select('*')
      .eq('id', 1)
      .single();
    if (error) throw new Error(error.message);
    return data as AppSettings;
  },

  async updateSettings(patch: UpdateAppSettingsInput): Promise<AppSettings> {
    const client = requireSupabase();
    const { data, error } = await client
      .from('settings')
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq('id', 1)
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    const updated = data as AppSettings;
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('awn-settings-updated', { detail: updated })
      );
    }
    return updated;
  },

  // ---------------- Public / Customer Orders & RPCs ----------------
  async createOrder(input: CreateOrderV2Input): Promise<CreatedOrderReceipt> {
    const client = requireSupabase();
    const orderPhotoPath = await uploadToPrivateBucket(
      'order-files',
      'orders',
      input.order_photo_file
    );

    const { data, error } = await client.rpc('create_public_order', {
      p_customer_name: input.customer_name.trim(),
      p_customer_phone: canonicalYemeniPhone(input.customer_phone),
      p_governorate_id: input.governorate_id,
      p_district_id: input.district_id ?? null,
      p_custom_area_text: input.custom_area_text?.trim() || null,
      p_customer_address_notes: input.customer_address_notes.trim(),
      p_trade_id: input.trade_id ?? null,
      p_custom_trade_text: input.custom_trade_text?.trim() || null,
      p_details: input.details.trim(),
      p_trade_extra_answers: input.trade_extra_answers ?? null,
      p_preferred_time: input.preferred_time.trim(),
      p_is_emergency: Boolean(input.is_emergency),
      p_order_photo_path: orderPhotoPath,
      p_preferred_worker_gender: input.preferred_worker_gender ?? 'any',
    });

    if (error) throw new Error(error.message);
    const row = Array.isArray(data) ? data[0] : data;
    if (!row) throw new Error('تعذّر إنشاء الطلب، يرجى المحاولة مرة أخرى.');
    return row as CreatedOrderReceipt;
  },

  async getOrderForCustomer(
    orderCode: string,
    trackingToken: string | null,
    phone: string
  ): Promise<CustomerOrderTrackingView | null> {
    const cleanToken = trackingToken?.trim() ?? '';
    if (!cleanToken) {
      return null;
    }
    const client = requireSupabase();
    const { data, error } = await client.rpc('get_order_for_customer', {
      p_order_code: orderCode.trim().toUpperCase(),
      p_tracking_token: cleanToken,
      p_phone: canonicalYemeniPhone(phone),
    });
    if (error) throw new Error(error.message);
    if (!data) return null;
    const row = Array.isArray(data) ? data[0] : data;
    return (row as CustomerOrderTrackingView | undefined) ?? null;
  },

  async acceptQuoteAndSubmitPayment({
    orderCode,
    trackingToken,
    phone,
    disclaimerAccepted,
    receiptFile,
  }): Promise<boolean> {
    if (!disclaimerAccepted) {
      throw new Error('يجب الموافقة على الشروط وإخلاء المسؤولية قبل إرسال السند.');
    }
    const client = requireSupabase();
    const receiptPath = await uploadToPrivateBucket(
      'order-files',
      'receipts',
      receiptFile
    );
    if (!receiptPath) {
      throw new Error('يرجى إرفاق صورة سند التحويل.');
    }

    const { data, error } = await client.rpc('accept_quote_and_submit_payment', {
      p_order_code: orderCode.trim().toUpperCase(),
      p_tracking_token: trackingToken.trim(),
      p_phone: canonicalYemeniPhone(phone),
      p_disclaimer_accepted: true,
      p_receipt_path: receiptPath,
    });
    if (error) throw new Error(error.message);
    return Boolean(data);
  },

  async rejectQuoteOrCancelBeforePayment({
    orderCode,
    trackingToken,
    phone,
    reason,
  }): Promise<boolean> {
    const client = requireSupabase();
    const { data, error } = await client.rpc('reject_quote_or_cancel_before_payment', {
      p_order_code: orderCode.trim().toUpperCase(),
      p_tracking_token: trackingToken.trim(),
      p_phone: canonicalYemeniPhone(phone),
      p_reason: reason.trim(),
    });
    if (error) throw new Error(error.message);
    return Boolean(data);
  },

  async submitCustomerCompletionAndRating({
    orderCode,
    trackingToken,
    phone,
    rating,
    feedback,
  }): Promise<boolean> {
    const client = requireSupabase();
    const { data, error } = await client.rpc('submit_customer_completion_and_rating', {
      p_order_code: orderCode.trim().toUpperCase(),
      p_tracking_token: trackingToken.trim(),
      p_phone: canonicalYemeniPhone(phone),
      p_rating: Math.min(5, Math.max(1, Math.round(rating))),
      p_feedback: feedback?.trim() || null,
    });
    if (error) throw new Error(error.message);
    return Boolean(data);
  },

  // ---------------- Workers ----------------
  async registerWorker(
    input: RegisterWorkerV2Input
  ): Promise<{ id: string; status: WorkerStatusV2; autoSignedIn?: boolean }> {
    const client = requireSupabase();
    const normalizedPhone = canonicalYemeniPhone(input.phone);

    const isAgentRegistration = Boolean(input.registered_by_agent_id);
    let agentFolderPrefix: string | null = null;
    if (isAgentRegistration) {
      const { data: agentAuthData } = await client.auth.getUser();
      const agentUid = agentAuthData.user?.id ?? input.registered_by_agent_id ?? '';
      if (!agentUid) {
        throw new Error('يرجى تسجيل الدخول كمندوب نشط قبل إضافة مقدّم خدمة.');
      }
      agentFolderPrefix = `agent-uploads/${agentUid}`;
    }

    // 1) التحقق المسبق من توفر رقم الهاتف قبل رفع الصور أو إنشاء حساب auth.users لتجنّب الحسابات اليتيمة
    if (!isAgentRegistration) {
      try {
        const { data: available, error: checkErr } = await client.rpc(
          'check_worker_phone_available',
          { p_phone: normalizedPhone }
        );
        if (!checkErr && available === false) {
          throw new Error('رقم الهاتف مسجّل مسبقاً لدى عون. يمكنك تسجيل الدخول بحسابك أو التواصل مع الدعم.');
        }
      } catch (err) {
        if (err instanceof Error && err.message.includes('مسجّل مسبقاً')) {
          throw err;
        }
        // استمرار آمن إذا لم تُنفَّذ دالة الفحص على قاعدة أقدم
      }
    }

    // 2) رفع جميع الصور والوثائق قبل إنشاء حساب auth.users حتى لا يبقى حساب عالقاً إذا انقطع الإنترنت
    const frontFolder = agentFolderPrefix ? `${agentFolderPrefix}/id-front` : 'id-front';
    const backFolder = agentFolderPrefix ? `${agentFolderPrefix}/id-back` : 'id-back';
    const workFolder = agentFolderPrefix ? `${agentFolderPrefix}/work-photos` : 'work-photos';

    const idFrontPath = await uploadToPrivateBucket(
      'worker-docs',
      frontFolder,
      input.id_front_file
    );
    const idBackPath = await uploadToPrivateBucket(
      'worker-docs',
      backFolder,
      input.id_back_file
    );
    const avatarPath = isAgentRegistration
      ? null
      : await uploadToPrivateBucket('worker-docs', 'avatars', input.avatar_file);

    const workPhotoPaths: string[] = [];
    for (const item of (input.work_photo_files ?? []).slice(0, 6)) {
      const path = await uploadToPrivateBucket('worker-docs', workFolder, item);
      if (path) workPhotoPaths.push(path);
    }

    // 3) إنشاء حساب الدخول الاختياري (للتسجيل الذاتي فقط — المندوب لا يُنشئ كلمة سر أبداً)
    let authUserId: string | null = null;
    let autoSignedIn = false;
    if (input.password && input.password.trim().length >= 6 && !isAgentRegistration) {
      const email = resolveAuthEmail(normalizedPhone, 'worker');
      const { data: signUpData, error: signUpErr } = await client.auth.signUp({
        email,
        password: input.password.trim(),
        options: {
          data: {
            full_name: input.full_name.trim(),
            role: 'worker',
          },
        },
      });
      if (signUpErr) {
        throw new Error(`تعذّر إنشاء حساب الدخول: ${signUpErr.message}`);
      }
      authUserId = signUpData.user?.id ?? null;
      autoSignedIn = Boolean(signUpData.session);
      if (!autoSignedIn && authUserId) {
        try {
          const { data: signInData } = await client.auth.signInWithPassword({
            email,
            password: input.password.trim(),
          });
          autoSignedIn = Boolean(signInData.session);
        } catch {
          autoSignedIn = false;
        }
      }
    }

    const clientWorkerId = randomPathSegment();
    const insertPayload = {
      ...(isAgentRegistration ? { id: clientWorkerId } : {}),
      auth_user_id: authUserId,
      full_name: input.full_name.trim(),
      gender: input.gender,
      trade_ids: input.trade_ids,
      trades_custom: (input.trades_custom ?? []).map((t) => t.trim()).filter(Boolean),
      experience_years: Math.max(0, Math.round(input.experience_years || 0)),
      phone: normalizedPhone,
      alt_phones: (input.alt_phones ?? [])
        .map(canonicalYemeniPhone)
        .filter(Boolean),
      governorate_id: input.governorate_id,
      district_id: input.district_id ?? null,
      custom_area_text: input.custom_area_text?.trim() || null,
      exact_address_landmarks: input.exact_address_landmarks.trim(),
      home_origin: input.home_origin.trim(),
      id_doc_type: input.id_doc_type,
      id_front_path: idFrontPath ?? '',
      id_back_path: idBackPath,
      avatar_path: avatarPath,
      bio: isAgentRegistration ? null : input.bio?.trim().slice(0, MAX_WORKER_BIO_LENGTH) || null,
      work_photo_paths: workPhotoPaths,
      status: 'pending_review',
      registered_by_agent_id: input.registered_by_agent_id ?? null,
      registered_by_agent_name: input.registered_by_agent_name ?? null,
    };

    // في وضع المندوب: لا ننفّذ SELECT بعد INSERT لأن المندوب ممنوع من قراءة جدول workers مباشرة.
    if (isAgentRegistration) {
      const { error } = await client.from('workers').insert(insertPayload);
      if (error) throw new Error(error.message);
      return { id: clientWorkerId, status: 'pending_review', autoSignedIn: false };
    }

    const { data, error } = await client
      .from('workers')
      .insert(insertPayload)
      .select('id, status')
      .single();

    if (error) {
      if (authUserId) {
        await client.auth.signOut().catch(() => {});
      }
      if (error.code === '23505') {
        throw new Error('رقم الهاتف مسجّل مسبقاً لدى عون. يمكنك تسجيل الدخول بحسابك أو التواصل مع الدعم.');
      }
      throw new Error(error.message);
    }
    return { ...(data as { id: string; status: WorkerStatusV2 }), autoSignedIn };
  },

  async getAgentRegisteredWorkers(): Promise<AgentRegisteredWorkersPayload> {
    const client = requireSupabase();
    const { data, error } = await client.rpc('get_agent_registered_workers');
    if (error) throw new Error(error.message);
    const payload = data as Partial<AgentRegisteredWorkersPayload> | null;
    const workers = Array.isArray(payload?.workers)
      ? (payload.workers as AgentWorkerSummary[])
      : [];
    const stats: AgentPortalStats = {
      ...computeEmptyAgentStats(),
      ...(payload?.stats ?? {}),
    };
    return { workers, stats };
  },

  async agentResubmitWorkerDocs(
    input: AgentResubmitDocsInput
  ): Promise<AgentResubmitDocsResult> {
    const client = requireSupabase();
    const { data: userData, error: userErr } = await client.auth.getUser();
    if (userErr || !userData.user) {
      throw new Error('يرجى تسجيل الدخول كمندوب نشط أولاً.');
    }

    const prefix = `agent-uploads/${userData.user.id}/resubmit`;
    const newFrontPath = input.id_front_file
      ? await uploadToPrivateBucket('worker-docs', `${prefix}/front`, input.id_front_file)
      : null;
    const newBackPath =
      input.id_doc_type === 'national_id' && input.id_back_file
        ? await uploadToPrivateBucket('worker-docs', `${prefix}/back`, input.id_back_file)
        : null;

    if (!newFrontPath && !newBackPath) {
      throw new Error('يرجى رفع صورة واحدة جديدة على الأقل قبل الإرسال.');
    }

    const { data, error } = await client.rpc('agent_resubmit_worker_docs', {
      p_worker_id: input.worker_id,
      p_id_doc_type: input.id_doc_type,
      p_id_front_path: newFrontPath,
      p_id_back_path: newBackPath,
    });
    if (error) throw new Error(error.message);

    const res = data as Partial<AgentResubmitDocsResult> | null;
    return {
      ok: Boolean(res?.ok ?? true),
      status: (res?.status as WorkerStatusV2) ?? 'pending_review',
      docs_resubmitted_at: res?.docs_resubmitted_at ?? new Date().toISOString(),
    };
  },

  async getWorkerDashboardData(): Promise<WorkerDashboardData | null> {
    const client = requireSupabase();
    const { data, error } = await client.rpc('get_worker_dashboard_data');
    if (error) throw new Error(error.message);
    return (data as WorkerDashboardData | null) ?? null;
  },

  async updateWorkerOwnProfile(patch: WorkerSelfUpdateInput): Promise<boolean> {
    const client = requireSupabase();
    const { data: userData } = await client.auth.getUser();
    if (!userData.user) return false;

    const allowedPatch: WorkerSelfUpdateInput = {};
    if (patch.is_available_today !== undefined) {
      allowedPatch.is_available_today = patch.is_available_today;
    }
    if (patch.trade_ids !== undefined) allowedPatch.trade_ids = patch.trade_ids;
    if (patch.trades_custom !== undefined) {
      allowedPatch.trades_custom = patch.trades_custom;
    }
    if (patch.avatar_path !== undefined) {
      allowedPatch.avatar_path = patch.avatar_path;
    }
    if (patch.bio !== undefined) {
      allowedPatch.bio = patch.bio ? patch.bio.trim().slice(0, MAX_WORKER_BIO_LENGTH) : null;
    }
    if (patch.work_photo_paths !== undefined) {
      allowedPatch.work_photo_paths = patch.work_photo_paths.slice(0, 6);
    }
    if (patch.fcm_tokens !== undefined) allowedPatch.fcm_tokens = patch.fcm_tokens;

    const { error } = await client
      .from('workers')
      .update(allowedPatch)
      .eq('auth_user_id', userData.user.id);
    if (error) throw new Error(error.message);
    return true;
  },

  async uploadWorkerAvatar(file: File | Blob | string): Promise<string> {
    const path = await uploadToPrivateBucket('worker-docs', 'avatars', file);
    if (!path) throw new Error('تعذّر رفع الصورة الشخصية.');
    return path;
  },

  async uploadWorkerWorkPhoto(file: File | Blob | string): Promise<string> {
    const path = await uploadToPrivateBucket('worker-docs', 'work-photos', file);
    if (!path) throw new Error('تعذّر رفع صورة العمل.');
    return path;
  },

  async workerMarkOrderDone(orderId: string): Promise<boolean> {
    const client = requireSupabase();
    const { data, error } = await client.rpc('worker_mark_order_done', {
      p_order_id: orderId,
    });
    if (error) throw new Error(error.message);
    return Boolean(data);
  },

  async markNotificationRead(notificationId: string): Promise<void> {
    const client = requireSupabase();
    const { error } = await client
      .from('notifications')
      .update({ is_read: true })
      .eq('id', notificationId);
    if (error) throw new Error(error.message);
  },

  subscribeToWorkerNotifications(
    workerId: string,
    onNotification: (notification: WorkerNotification) => void
  ): () => void {
    const client = requireSupabase();
    const channel = client
      .channel(`worker-notifications-${workerId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `worker_id=eq.${workerId}`,
        },
        (payload) => {
          onNotification(payload.new as WorkerNotification);
        }
      )
      .subscribe();

    return () => {
      void client.removeChannel(channel);
    };
  },

  // ---------------- Admin Operations ----------------
  async listAllWorkers(): Promise<WorkerRecord[]> {
    const client = requireSupabase();
    const { data, error } = await client
      .from('workers')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []) as WorkerRecord[];
  },

  async adminUpdateWorker(
    workerId: string,
    patch: AdminWorkerUpdateInput
  ): Promise<WorkerRecord> {
    const client = requireSupabase();
    const { data, error } = await client
      .from('workers')
      .update(patch)
      .eq('id', workerId)
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return data as WorkerRecord;
  },

  async adminGetWorkerDashboardPreview(
    workerId: string
  ): Promise<WorkerDashboardData | null> {
    const client = requireSupabase();
    const { data, error } = await client.rpc('admin_get_worker_dashboard_preview', {
      p_worker_id: workerId,
    });
    if (error) throw new Error(error.message);
    return (data as WorkerDashboardData | null) ?? null;
  },

  async adminUpdateWorkerProfile(
    workerId: string,
    patch: AdminUpdateWorkerProfileInput
  ): Promise<boolean> {
    const client = requireSupabase();
    const payload: AdminUpdateWorkerProfileInput = {
      ...patch,
      profile_update_needs_review: patch.profile_update_needs_review ?? false,
    };
    const { data, error } = await client.rpc('admin_update_worker_profile', {
      p_worker_id: workerId,
      p_payload: payload,
    });
    if (error) throw new Error(error.message);
    return Boolean((data as { ok?: boolean } | null)?.ok ?? true);
  },

  async changeOwnPasswordWithCurrent(
    currentPassword: string,
    newPassword: string
  ): Promise<void> {
    if (!currentPassword) {
      throw new Error('يرجى إدخال كلمة المرور الحالية.');
    }
    if (!newPassword || newPassword.length < 6 || !newPassword.trim()) {
      throw new Error('كلمة المرور الجديدة يجب أن تكون 6 خانات على الأقل.');
    }
    const client = requireSupabase();
    const { data: userData, error: userErr } = await client.auth.getUser();
    const email = userData?.user?.email;
    if (userErr || !email) {
      throw new Error('تعذّر التحقق من جلسة الدخول الحالية.');
    }

    // التحقق من كلمة المرور الحالية (أو المؤقتة) قبل السماح بالتحديث
    const { error: verifyErr } = await client.auth.signInWithPassword({
      email,
      password: currentPassword,
    });
    if (verifyErr) {
      throw new Error('كلمة المرور الحالية غير صحيحة.');
    }

    const { error: updateErr } = await client.auth.updateUser({
      password: newPassword,
    });
    if (updateErr) {
      throw new Error(updateErr.message);
    }
  },

  async listAllOrders(): Promise<OrderRecord[]> {
    const client = requireSupabase();
    const { data, error } = await client
      .from('orders')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    const toNumOrNull = (val: unknown): number | null => {
      if (val === null || val === undefined || val === '') return null;
      const n = Number(val);
      return Number.isFinite(n) ? n : null;
    };
    return (data ?? []).map((row) => ({
      ...row,
      worker_wage: toNumOrNull(row.worker_wage),
      commission_amount: toNumOrNull(row.commission_amount),
      final_price: toNumOrNull(row.final_price),
      cancellation_fee: toNumOrNull(row.cancellation_fee),
      refund_amount: toNumOrNull(row.refund_amount),
    })) as OrderRecord[];
  },

  async adminUpdateOrder(
    orderId: string,
    patch: AdminOrderUpdateInput
  ): Promise<OrderRecord> {
    const client = requireSupabase();
    const { data, error } = await client
      .from('orders')
      .update(patch)
      .eq('id', orderId)
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return data as OrderRecord;
  },

  async listProfiles(): Promise<Profile[]> {
    const client = requireSupabase();
    const { data, error } = await client
      .from('profiles')
      .select(PROFILE_SELECT_COLS)
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []).map((row) => ({
      ...row,
      phone: row.phone ?? '',
      username: row.username ?? null,
      avatar_path: row.avatar_path ?? null,
      gender: row.gender === 'female' ? 'female' : 'male',
    })) as Profile[];
  },

  async adminManageUser(
    payload: AdminManageUserAction
  ): Promise<AdminManageUserResult> {
    const client = requireSupabase();
    const { data, error } = await client.functions.invoke('admin-manage-users', {
      body: payload,
    });
    if (error) throw new Error(error.message);
    return data as AdminManageUserResult;
  },

  async createNotification(params: {
    worker_id: string;
    order_id?: string | null;
    title: string;
    body: string;
  }): Promise<WorkerNotification> {
    const client = requireSupabase();
    const { data, error } = await client
      .from('notifications')
      .insert({
        worker_id: params.worker_id,
        order_id: params.order_id ?? null,
        title: params.title.trim(),
        body: params.body.trim(),
      })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return data as WorkerNotification;
  },

  async createNotificationsBulk(params: {
    worker_ids: string[];
    order_id?: string | null;
    title: string;
    body: string;
  }): Promise<number> {
    if (params.worker_ids.length === 0) return 0;
    const client = requireSupabase();
    const { data, error } = await client.rpc('admin_bulk_create_notifications', {
      p_worker_ids: params.worker_ids,
      p_order_id: params.order_id ?? null,
      p_title: params.title.trim(),
      p_body: params.body.trim(),
    });
    if (error) throw new Error(error.message);
    return Number(data ?? 0);
  },

  async sendWorkerPush(params: {
    worker_id: string;
    title: string;
    body: string;
    order_id?: string | null;
  }): Promise<{ ok: boolean; sent?: number; pruned?: number; message?: string }> {
    const client = requireSupabase();
    const { data, error } = await client.functions.invoke('send-worker-push', {
      body: params,
    });
    if (error) {
      return { ok: false, message: error.message };
    }
    return (
      (data as { ok: boolean; sent?: number; pruned?: number; message?: string }) ?? {
        ok: true,
      }
    );
  },

  async sendWorkersPushBatch(params: {
    worker_ids: string[];
    title: string;
    body: string;
    order_id?: string | null;
  }): Promise<{ ok: boolean; sent?: number; total?: number; pruned?: number; message?: string }> {
    if (params.worker_ids.length === 0) return { ok: true, sent: 0, total: 0, pruned: 0 };
    const client = requireSupabase();
    const { data, error } = await client.functions.invoke('send-worker-push', {
      body: params,
    });
    if (error) {
      return { ok: false, message: error.message };
    }
    return (
      (data as { ok: boolean; sent?: number; total?: number; pruned?: number; message?: string }) ?? {
        ok: true,
      }
    );
  },

  async updateOwnPassword(newPassword: string): Promise<void> {
    const client = requireSupabase();
    const { error } = await client.auth.updateUser({ password: newPassword });
    if (error) throw new Error(error.message);
  },

  async upsertGovernorate(input: {
    id?: string;
    name: string;
    is_active: boolean;
    sort_order: number;
  }): Promise<Governorate> {
    const client = requireSupabase();
    if (input.id) {
      const { data, error } = await client
        .from('governorates')
        .update({
          name: input.name.trim(),
          is_active: input.is_active,
          sort_order: input.sort_order,
        })
        .eq('id', input.id)
        .select('*')
        .single();
      if (error) throw new Error(error.message);
      return data as Governorate;
    }
    const { data, error } = await client
      .from('governorates')
      .insert({
        name: input.name.trim(),
        is_active: input.is_active,
        sort_order: input.sort_order,
      })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return data as Governorate;
  },

  async upsertDistrict(input: {
    id?: string;
    governorate_id: string;
    name: string;
    is_active: boolean;
    sort_order: number;
  }): Promise<District> {
    const client = requireSupabase();
    if (input.id) {
      const { data, error } = await client
        .from('districts')
        .update({
          governorate_id: input.governorate_id,
          name: input.name.trim(),
          is_active: input.is_active,
          sort_order: input.sort_order,
        })
        .eq('id', input.id)
        .select('*')
        .single();
      if (error) throw new Error(error.message);
      return data as District;
    }
    const { data, error } = await client
      .from('districts')
      .insert({
        governorate_id: input.governorate_id,
        name: input.name.trim(),
        is_active: input.is_active,
        sort_order: input.sort_order,
      })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return data as District;
  },

  async upsertTradeCategory(input: {
    id?: string;
    name: string;
    icon_name?: string;
    is_active?: boolean;
    sort_order: number;
  }): Promise<TradeCategory> {
    const client = requireSupabase();
    const payload = {
      name: input.name.trim(),
      icon_name: input.icon_name?.trim() || 'briefcase',
      is_active: input.is_active !== false,
      sort_order: input.sort_order,
    };
    if (input.id) {
      const { data, error } = await client
        .from('trade_categories')
        .update(payload)
        .eq('id', input.id)
        .select('*')
        .single();
      if (error) throw new Error(error.message);
      return data as TradeCategory;
    }
    const { data, error } = await client
      .from('trade_categories')
      .insert(payload)
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return data as TradeCategory;
  },

  async deleteTradeCategory(categoryId: string): Promise<void> {
    const client = requireSupabase();
    const { data: catTrades, error: checkError } = await client
      .from('trades')
      .select('id, is_active')
      .eq('category_id', categoryId);
    if (checkError) throw new Error(checkError.message);

    const activeCount = (catTrades ?? []).filter((t) => t.is_active !== false).length;
    if (activeCount > 0) {
      throw new Error(
        `لا يمكن حذف الفئة لأنها تحتوي على ${activeCount} مهنة نشطة. انقل المهن أو أخفِها أولاً.`
      );
    }

    const { error } = await client
      .from('trade_categories')
      .delete()
      .eq('id', categoryId);
    if (error) {
      if (error.code === '23503') {
        throw new Error(
          'لا يمكن حذف الفئة لوجود طلبات سابقة مرتبطة بإحدى مهنها. يمكنك إخفاؤها بدلاً من حذفها.'
        );
      }
      throw new Error(error.message);
    }
  },

  async upsertTrade(input: {
    id?: string;
    category_id: string;
    name: string;
    search_keywords?: string[];
    is_featured: boolean;
    is_active: boolean;
    sort_order: number;
  }): Promise<Trade> {
    const client = requireSupabase();
    const cleanedKeywords = Array.isArray(input.search_keywords)
      ? Array.from(new Set(input.search_keywords.map((k) => k.trim()).filter(Boolean)))
      : undefined;

    if (input.id) {
      const updatePayload: Record<string, unknown> = {
        category_id: input.category_id,
        name: input.name.trim(),
        is_featured: input.is_featured,
        is_active: input.is_active,
        sort_order: input.sort_order,
      };
      if (cleanedKeywords !== undefined) {
        updatePayload.search_keywords = cleanedKeywords;
      }
      const { data, error } = await client
        .from('trades')
        .update(updatePayload)
        .eq('id', input.id)
        .select('*')
        .single();
      if (error) throw new Error(error.message);
      return data as Trade;
    }
    const { data, error } = await client
      .from('trades')
      .insert({
        category_id: input.category_id,
        name: input.name.trim(),
        search_keywords: cleanedKeywords ?? [],
        is_featured: input.is_featured,
        is_active: input.is_active,
        sort_order: input.sort_order,
      })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return data as Trade;
  },

  // ---------------- Storage Signed URLs ----------------
  async getSignedFileUrl(
    bucket: StorageBucketName,
    path: string,
    expiresInSeconds = 300
  ): Promise<string | null> {
    if (!path) return null;
    const client = requireSupabase();
    const { data, error } = await client.storage
      .from(bucket)
      .createSignedUrl(path, expiresInSeconds);
    if (error) return null;
    return data?.signedUrl ?? null;
  },
};
