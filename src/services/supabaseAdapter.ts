import { requireSupabase } from '../lib/supabase';
import type {
  AccountDeletionRequestRecord,
  AccountDeletionStatus,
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
  BlockedPhoneRecord,
  CandidateWorkerView,
  ChatViolationRecord,
  CreatedOrderReceipt,
  CreateOrderV2Input,
  CustomerLoyaltyStatus,
  CustomerOrderTrackingView,
  DataAdapter,
  District,
  EmployeeAvailabilityStatus,
  Governorate,
  OrderMessageRecord,
  OrderRecord,
  Profile,
  PublicEmployeeCatalogItem,
  RegisterWorkerV2Input,
  SendOrderMessageResult,
  StorageBucketName,
  SubmitAccountDeletionInput,
  SubmitAccountDeletionResult,
  Trade,
  TradeCategory,
  UpdateAppSettingsInput,
  UserRole,
  WeeklyAvailability,
  WorkerDashboardData,
  WorkerNotification,
  WorkerProfileMode,
  WorkerRecord,
  WorkerSelfUpdateInput,
  WorkerStatusV2,
  WorkerWarningRecord,
} from '../types';
import {
  canonicalYemeniPhone,
  isValidCanonicalYemeniPhone,
  normalizeUsername,
  resolveAuthEmail,
} from '../utils/authIdentity';
import { mergeUniqueFcmToken } from '../utils/fcmTokens';
import {
  ALLOWED_CERTIFICATE_MIME_TYPES,
  ALLOWED_IMAGE_MIME_TYPES,
  ALLOWED_PDF_MIME_TYPES,
  DEFAULT_APK_DOWNLOAD_URL,
  DEFAULT_APP_LATEST_VERSION,
  DEFAULT_APP_LATEST_VERSION_CODE,
  DEFAULT_APP_MIN_SUPPORTED_VERSION_CODE,
  DEFAULT_APP_UPDATE_MODE,
  DEFAULT_CUSTOMER_EMERGENCY_COMMISSION_TYPE,
  DEFAULT_CUSTOMER_EMERGENCY_COMMISSION_VALUE,
  DEFAULT_CUSTOMER_NORMAL_COMMISSION_TYPE,
  DEFAULT_CUSTOMER_NORMAL_COMMISSION_VALUE,
  DEFAULT_EMPLOYEE_COMMISSION_TYPE,
  DEFAULT_EMPLOYEE_COMMISSION_VALUE,
  DEFAULT_INACTIVITY_NO_RESPONSE_THRESHOLD,
  DEFAULT_LOYALTY_DISCOUNT_CAP,
  DEFAULT_LOYALTY_ORDERS_THRESHOLD,
  DEFAULT_MAINTENANCE_MODE,
  DEFAULT_PAUSE_ORDERS_MESSAGE,
  DEFAULT_WORKER_NO_DASHBOARD_COMMISSION_TYPE,
  DEFAULT_WORKER_NO_DASHBOARD_COMMISSION_VALUE,
  MAX_UPLOAD_FILE_BYTES,
  MAX_WORKER_BIO_LENGTH,
} from '../utils/constants';
import { readCatalogCache, writeCatalogCache } from '../utils/catalogCache';
import { compressImageToBase64, isHeicOrHeifFile } from '../utils/image';
import { isNetworkError, toArabicNetworkErrorMessage } from '../utils/networkError';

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
    inactive: 0,
  };
}

function toNumOrNull(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

function normalizeSettingsRow(row: Record<string, unknown>): AppSettings {
  return {
    ...(row as unknown as AppSettings),
    customer_normal_commission_type:
      row.customer_normal_commission_type === 'fixed'
        ? 'fixed'
        : DEFAULT_CUSTOMER_NORMAL_COMMISSION_TYPE,
    customer_normal_commission_value:
      toNumOrNull(row.customer_normal_commission_value) ??
      DEFAULT_CUSTOMER_NORMAL_COMMISSION_VALUE,
    worker_no_dashboard_commission_type:
      row.worker_no_dashboard_commission_type === 'fixed'
        ? 'fixed'
        : DEFAULT_WORKER_NO_DASHBOARD_COMMISSION_TYPE,
    worker_no_dashboard_commission_value:
      toNumOrNull(row.worker_no_dashboard_commission_value) ??
      DEFAULT_WORKER_NO_DASHBOARD_COMMISSION_VALUE,
    customer_emergency_commission_type:
      row.customer_emergency_commission_type === 'fixed'
        ? 'fixed'
        : DEFAULT_CUSTOMER_EMERGENCY_COMMISSION_TYPE,
    customer_emergency_commission_value:
      toNumOrNull(row.customer_emergency_commission_value) ??
      DEFAULT_CUSTOMER_EMERGENCY_COMMISSION_VALUE,
    employee_commission_type:
      row.employee_commission_type === 'percentage'
        ? 'percentage'
        : DEFAULT_EMPLOYEE_COMMISSION_TYPE,
    employee_commission_value:
      toNumOrNull(row.employee_commission_value) ?? DEFAULT_EMPLOYEE_COMMISSION_VALUE,
    emergency_enabled: row.emergency_enabled !== false,
    loyalty_orders_threshold:
      toNumOrNull(row.loyalty_orders_threshold) ?? DEFAULT_LOYALTY_ORDERS_THRESHOLD,
    loyalty_discount_cap:
      toNumOrNull(row.loyalty_discount_cap) ?? DEFAULT_LOYALTY_DISCOUNT_CAP,
    inactivity_no_response_threshold:
      toNumOrNull(row.inactivity_no_response_threshold) ??
      DEFAULT_INACTIVITY_NO_RESPONSE_THRESHOLD,
    app_latest_version:
      typeof row.app_latest_version === 'string' && row.app_latest_version.trim()
        ? row.app_latest_version.trim()
        : DEFAULT_APP_LATEST_VERSION,
    app_latest_version_code: Math.max(
      1,
      Math.floor(toNumOrNull(row.app_latest_version_code) ?? DEFAULT_APP_LATEST_VERSION_CODE)
    ),
    app_min_supported_version_code: Math.max(
      1,
      Math.floor(
        toNumOrNull(row.app_min_supported_version_code) ??
          DEFAULT_APP_MIN_SUPPORTED_VERSION_CODE
      )
    ),
    app_update_mode:
      row.app_update_mode === 'optional' || row.app_update_mode === 'force'
        ? row.app_update_mode
        : DEFAULT_APP_UPDATE_MODE,
    app_update_message:
      typeof row.app_update_message === 'string' ? row.app_update_message : null,
    app_update_url:
      typeof row.app_update_url === 'string' && row.app_update_url.trim()
        ? row.app_update_url.trim()
        : DEFAULT_APK_DOWNLOAD_URL,
    maintenance_mode:
      row.maintenance_mode === 'pause_orders' || row.maintenance_mode === 'full'
        ? row.maintenance_mode
        : DEFAULT_MAINTENANCE_MODE,
    maintenance_message:
      typeof row.maintenance_message === 'string' ? row.maintenance_message : null,
  };
}

function normalizeWorkerRow(row: Record<string, unknown>): WorkerRecord {
  const raw = row as unknown as WorkerRecord;
  return {
    ...raw,
    experience_years: Number(raw.experience_years ?? 0),
    completed_orders_count: Number(raw.completed_orders_count ?? 0),
    avg_rating: Number(raw.avg_rating ?? 0),
    worker_category: raw.worker_category === 'employee' ? 'employee' : 'craftsman',
    profile_mode:
      raw.profile_mode === 'with_dashboard' || raw.profile_mode === 'no_dashboard'
        ? raw.profile_mode
        : raw.auth_user_id
          ? 'with_dashboard'
          : 'no_dashboard',
    is_read_only_mode: Boolean(raw.is_read_only_mode),
    accepts_emergency: Boolean(raw.accepts_emergency),
    portfolio_pdf_paths: Array.isArray(raw.portfolio_pdf_paths)
      ? raw.portfolio_pdf_paths
      : [],
    expected_salary: toNumOrNull(raw.expected_salary),
    employee_skills: Array.isArray(raw.employee_skills) ? raw.employee_skills : [],
    certificate_paths: Array.isArray(raw.certificate_paths) ? raw.certificate_paths : [],
    employee_availability_status:
      raw.employee_availability_status === 'hired' ? 'hired' : 'available',
    warnings_count: Number(raw.warnings_count ?? 0),
    no_response_count: Number(raw.no_response_count ?? 0),
  };
}

function normalizeOrderRow(row: Record<string, unknown>): OrderRecord {
  const raw = row as unknown as OrderRecord;
  return {
    ...raw,
    order_type: raw.order_type === 'employee' ? 'employee' : 'daily',
    preferred_time_mode: raw.preferred_time_mode === 'manual' ? 'manual' : 'preset',
    is_remote_service: Boolean(raw.is_remote_service),
    show_gps_to_worker: Boolean(raw.show_gps_to_worker),
    customer_lat: toNumOrNull(raw.customer_lat),
    customer_lng: toNumOrNull(raw.customer_lng),
    customer_budget_estimate: toNumOrNull(raw.customer_budget_estimate),
    declined_worker_ids: Array.isArray(raw.declined_worker_ids)
      ? raw.declined_worker_ids
      : [],
    worker_wage: toNumOrNull(raw.worker_wage),
    commission_amount: toNumOrNull(raw.commission_amount),
    final_price: toNumOrNull(raw.final_price),
    cancellation_fee: toNumOrNull(raw.cancellation_fee),
    refund_amount: toNumOrNull(raw.refund_amount),
    customer_commission_rate_snapshot: toNumOrNull(raw.customer_commission_rate_snapshot),
    customer_commission_base_snapshot: toNumOrNull(raw.customer_commission_base_snapshot),
    customer_commission_snapshot: toNumOrNull(raw.customer_commission_snapshot),
    worker_commission_rate_snapshot: toNumOrNull(raw.worker_commission_rate_snapshot),
    worker_commission_snapshot: toNumOrNull(raw.worker_commission_snapshot),
    loyalty_discount_applied: Boolean(raw.loyalty_discount_applied),
    loyalty_discount_amount: toNumOrNull(raw.loyalty_discount_amount) ?? 0,
    emergency_speed_bonus: toNumOrNull(raw.emergency_speed_bonus) ?? 0,
    warning_deduction_amount: toNumOrNull(raw.warning_deduction_amount) ?? 0,
    transfer_fee_amount: toNumOrNull(raw.transfer_fee_amount) ?? 0,
    proposed_salary: toNumOrNull(raw.proposed_salary),
    agreed_salary: toNumOrNull(raw.agreed_salary),
    cv_unlocked_after_payment: Boolean(raw.cv_unlocked_after_payment),
    no_refund_policy_accepted: Boolean(raw.no_refund_policy_accepted),
    payment_rejection_reason:
      typeof raw.payment_rejection_reason === 'string'
        ? raw.payment_rejection_reason
        : null,
    payment_rejected_at:
      typeof raw.payment_rejected_at === 'string' ? raw.payment_rejected_at : null,
    order_source:
      raw.order_source === 'phone' ||
      raw.order_source === 'whatsapp' ||
      raw.order_source === 'admin'
        ? raw.order_source
        : 'web',
    preferred_worker_id:
      typeof raw.preferred_worker_id === 'string' ? raw.preferred_worker_id : null,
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

type UploadKind = 'image' | 'pdf' | 'certificate';

const ALLOWED_IMAGE_SET = new Set<string>(ALLOWED_IMAGE_MIME_TYPES);
const ALLOWED_PDF_SET = new Set<string>(ALLOWED_PDF_MIME_TYPES);
const ALLOWED_CERT_SET = new Set<string>(ALLOWED_CERTIFICATE_MIME_TYPES);
const UNSUPPORTED_IMAGE_MSG =
  'يُرجى اختيار صورة JPG أو PNG أو WebP، أو التصوير مباشرةً من داخل التطبيق.';

function assertValidPreUploadFile(
  fileInput: File | Blob | string | null | undefined,
  kind: UploadKind = 'image'
): void {
  if (!fileInput) return;
  if (typeof fileInput === 'string') {
    if (!fileInput.startsWith('data:')) return;
    if (/^data:image\/(heic|heif);/i.test(fileInput)) {
      throw new Error(UNSUPPORTED_IMAGE_MSG);
    }
    return;
  }
  if (fileInput instanceof File && isHeicOrHeifFile(fileInput)) {
    throw new Error(UNSUPPORTED_IMAGE_MSG);
  }
  const mime = (fileInput.type || '').toLowerCase();
  const ext =
    fileInput instanceof File && fileInput.name.includes('.')
      ? fileInput.name.split('.').pop()?.toLowerCase() ?? ''
      : '';

  if (kind === 'pdf') {
    if ((mime && !ALLOWED_PDF_SET.has(mime)) || (ext && ext !== 'pdf')) {
      throw new Error('صيغة الملف غير مدعومة. يرجى رفع ملف PDF فقط.');
    }
  } else if (kind === 'certificate') {
    if (ext === 'heic' || ext === 'heif' || (mime && !ALLOWED_CERT_SET.has(mime))) {
      throw new Error(
        ext === 'heic' || ext === 'heif'
          ? UNSUPPORTED_IMAGE_MSG
          : 'صيغة الشهادة غير مدعومة. يُسمح بـ PDF أو JPG أو PNG أو WebP.'
      );
    }
  } else if (
    ext === 'heic' ||
    ext === 'heif' ||
    (mime && !ALLOWED_IMAGE_SET.has(mime))
  ) {
    throw new Error(UNSUPPORTED_IMAGE_MSG);
  }

  if (fileInput.size > MAX_UPLOAD_FILE_BYTES) {
    throw new Error('حجم الملف يتجاوز الحد المسموح (5 ميجابايت).');
  }
}

async function prepareImageInput(
  fileInput: File | Blob | string | null | undefined,
  maxDimension = 1024
): Promise<File | Blob | string | null | undefined> {
  if (!fileInput) return fileInput;
  if (fileInput instanceof File) {
    if (isHeicOrHeifFile(fileInput)) {
      throw new Error(UNSUPPORTED_IMAGE_MSG);
    }
    return compressImageToBase64(fileInput, maxDimension, 0.78);
  }
  assertValidPreUploadFile(fileInput, 'image');
  return fileInput;
}

async function resolveUserScopedFolder(baseFolder: string): Promise<string> {
  const client = requireSupabase();
  const { data } = await client.auth.getUser();
  const uid = data.user?.id;
  return uid ? `${baseFolder}/${uid}` : baseFolder;
}

async function uploadToPrivateBucket(
  bucket: StorageBucketName,
  folder: string,
  fileInput: File | Blob | string | null | undefined,
  kind: UploadKind = 'image'
): Promise<string | null> {
  if (!fileInput) return null;
  if (typeof fileInput === 'string' && !fileInput.startsWith('data:')) {
    return fileInput;
  }

  assertValidPreUploadFile(fileInput, kind);

  const client = requireSupabase();
  let blob: Blob;
  let ext = kind === 'pdf' ? 'pdf' : 'jpg';

  if (typeof fileInput === 'string') {
    blob = await dataUrlToBlob(fileInput);
    const pdfMatch = fileInput.match(/^data:application\/pdf;/);
    const imgMatch = fileInput.match(/^data:image\/([a-zA-Z0-9+]+);/);
    if (pdfMatch) ext = 'pdf';
    else if (imgMatch) ext = imgMatch[1] === 'jpeg' ? 'jpg' : imgMatch[1];
  } else {
    blob = fileInput;
    if (fileInput instanceof File && fileInput.name.includes('.')) {
      ext = fileInput.name.split('.').pop()?.toLowerCase() ?? ext;
    } else if (blob.type === 'application/pdf') {
      ext = 'pdf';
    } else if (blob.type.startsWith('image/')) {
      const sub = blob.type.split('/')[1];
      ext = sub === 'jpeg' ? 'jpg' : sub || 'jpg';
    }
  }

  const mimeType = (
    blob.type || (ext === 'pdf' ? 'application/pdf' : 'image/jpeg')
  ).toLowerCase();

  if (kind === 'pdf') {
    if (!ALLOWED_PDF_SET.has(mimeType) || ext !== 'pdf') {
      throw new Error('صيغة الملف غير مدعومة. يرجى رفع ملف PDF فقط.');
    }
  } else if (kind === 'certificate') {
    if (ext === 'heic' || ext === 'heif' || mimeType === 'image/heic' || mimeType === 'image/heif') {
      throw new Error(UNSUPPORTED_IMAGE_MSG);
    }
    if (!ALLOWED_CERT_SET.has(mimeType)) {
      throw new Error('صيغة الشهادة غير مدعومة. يُسمح بـ PDF أو JPG أو PNG أو WebP.');
    }
  } else if (
    ext === 'heic' ||
    ext === 'heif' ||
    !ALLOWED_IMAGE_SET.has(mimeType)
  ) {
    throw new Error(UNSUPPORTED_IMAGE_MSG);
  }

  if (blob.size > MAX_UPLOAD_FILE_BYTES) {
    throw new Error('حجم الملف يتجاوز الحد المسموح (5 ميجابايت).');
  }

  const path = `${folder}/${randomPathSegment()}.${ext}`;
  try {
    const { error } = await client.storage.from(bucket).upload(path, blob, {
      upsert: false,
      contentType: mimeType,
    });

    if (error) {
      throw new Error(
        toArabicNetworkErrorMessage(error, `فشل رفع الملف (${error.message})`)
      );
    }
  } catch (err) {
    throw new Error(
      toArabicNetworkErrorMessage(
        err,
        'تعذّر رفع الملف حالياً. يرجى التحقق من الشبكة والمحاولة مجدداً.'
      )
    );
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
    const usePublicCache = !includeInactive;
    try {
      const client = requireSupabase();
      let query = client
        .from('governorates')
        .select('id, name, is_active, sort_order')
        .order('sort_order', { ascending: true });
      if (!includeInactive) query = query.eq('is_active', true);

      const { data, error } = await query;
      if (error) throw new Error(error.message);
      const list = (data ?? []) as Governorate[];
      if (usePublicCache) writeCatalogCache('governorates', list);
      return list;
    } catch (err) {
      if (usePublicCache) {
        const cached = readCatalogCache<Governorate[]>('governorates');
        if (cached && cached.length > 0) return cached;
      }
      throw err;
    }
  },

  async getDistricts(
    governorateId?: string,
    includeInactive = false
  ): Promise<District[]> {
    const usePublicCache = !includeInactive && !governorateId;
    try {
      const client = requireSupabase();
      let query = client
        .from('districts')
        .select('id, governorate_id, name, is_active, sort_order')
        .order('sort_order', { ascending: true });
      if (governorateId) query = query.eq('governorate_id', governorateId);
      if (!includeInactive) query = query.eq('is_active', true);

      const { data, error } = await query;
      if (error) throw new Error(error.message);
      const list = (data ?? []) as District[];
      if (usePublicCache) writeCatalogCache('districts', list);
      return list;
    } catch (err) {
      if (usePublicCache) {
        const cached = readCatalogCache<District[]>('districts');
        if (cached && cached.length > 0) return cached;
      }
      throw err;
    }
  },

  async getTradeCategories(includeInactive = false): Promise<TradeCategory[]> {
    const usePublicCache = !includeInactive;
    try {
      const client = requireSupabase();
      let query = client
        .from('trade_categories')
        .select('id, name, icon_name, is_remote_allowed, is_active, sort_order')
        .order('sort_order', { ascending: true });
      if (!includeInactive) query = query.eq('is_active', true);

      const { data, error } = await query;
      if (error) throw new Error(error.message);
      const list = (data ?? []).map((row) => ({
        id: row.id,
        name: row.name,
        icon_name: row.icon_name || 'briefcase',
        is_remote_allowed: Boolean(row.is_remote_allowed),
        is_active: row.is_active !== false,
        sort_order: row.sort_order ?? 0,
      })) as TradeCategory[];
      if (usePublicCache) writeCatalogCache('trade_categories', list);
      return list;
    } catch (err) {
      if (usePublicCache) {
        const cached = readCatalogCache<TradeCategory[]>('trade_categories');
        if (cached && cached.length > 0) return cached;
      }
      throw err;
    }
  },

  async getTrades(categoryId?: string, includeInactive = false): Promise<Trade[]> {
    const usePublicCache = !includeInactive && !categoryId;
    try {
      const client = requireSupabase();
      let query = client
        .from('trades')
        .select(
          'id, category_id, name, search_keywords, is_remote_allowed, is_featured, is_active, sort_order'
        )
        .order('sort_order', { ascending: true });
      if (categoryId) query = query.eq('category_id', categoryId);
      if (!includeInactive) query = query.eq('is_active', true);

      const { data, error } = await query;
      if (error) throw new Error(error.message);
      const list = (data ?? []).map((row) => ({
        id: row.id,
        category_id: row.category_id,
        name: row.name,
        search_keywords: Array.isArray(row.search_keywords) ? row.search_keywords : [],
        is_remote_allowed: Boolean(row.is_remote_allowed),
        is_featured: Boolean(row.is_featured),
        is_active: row.is_active !== false,
        sort_order: row.sort_order ?? 0,
      })) as Trade[];
      if (usePublicCache) writeCatalogCache('trades', list);
      return list;
    } catch (err) {
      if (usePublicCache) {
        const cached = readCatalogCache<Trade[]>('trades');
        if (cached && cached.length > 0) return cached;
      }
      throw err;
    }
  },

  async getSettings(): Promise<AppSettings> {
    try {
      const client = requireSupabase();
      const { data, error } = await client
        .from('settings')
        .select('*')
        .eq('id', 1)
        .single();
      if (error) throw new Error(error.message);
      const normalized = normalizeSettingsRow(data as Record<string, unknown>);
      writeCatalogCache('settings', normalized);
      return normalized;
    } catch (err) {
      const cached = readCatalogCache<AppSettings>('settings');
      if (cached) return normalizeSettingsRow(cached as unknown as Record<string, unknown>);
      throw err;
    }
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
    const updated = normalizeSettingsRow(data as Record<string, unknown>);
    writeCatalogCache('settings', updated);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('awn-settings-updated', { detail: updated })
      );
    }
    return updated;
  },

  async getPublicEmployeesCatalog(): Promise<PublicEmployeeCatalogItem[]> {
    const client = requireSupabase();
    const { data, error } = await client.rpc('get_public_employees_catalog');
    if (error) throw new Error(error.message);
    return Array.isArray(data) ? (data as PublicEmployeeCatalogItem[]) : [];
  },

  // ---------------- Public / Customer Orders & RPCs ----------------
  async createOrder(input: CreateOrderV2Input): Promise<CreatedOrderReceipt> {
    const client = requireSupabase();
    const orderSource = input.order_source ?? 'web';
    if (orderSource === 'web') {
      const currentSettings = await this.getSettings();
      if (
        currentSettings.maintenance_mode === 'pause_orders' ||
        currentSettings.maintenance_mode === 'full'
      ) {
        throw new Error(
          currentSettings.maintenance_message?.trim() || DEFAULT_PAUSE_ORDERS_MESSAGE
        );
      }
    }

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
      p_order_type: input.order_type ?? 'daily',
      p_preferred_time_mode: input.preferred_time_mode ?? 'preset',
      p_preferred_date: input.preferred_date ?? null,
      p_preferred_time_manual: input.preferred_time_manual?.trim() || null,
      p_preferred_time_note: input.preferred_time_note?.trim() || null,
      p_customer_lat: input.customer_lat ?? null,
      p_customer_lng: input.customer_lng ?? null,
      p_customer_budget_estimate: input.customer_budget_estimate ?? null,
      p_terms_accepted: Boolean(input.terms_accepted),
      p_privacy_accepted: Boolean(input.privacy_accepted),
      p_company_name: input.company_name?.trim() || null,
      p_company_contact_person: input.company_contact_person?.trim() || null,
      p_requested_job_title: input.requested_job_title?.trim() || null,
      p_requested_specialization: input.requested_specialization?.trim() || null,
      p_requested_experience_years: input.requested_experience_years ?? null,
      p_requested_education: input.requested_education?.trim() || null,
      p_requested_work_schedule: input.requested_work_schedule ?? null,
      p_proposed_salary: input.proposed_salary ?? null,
      p_work_location_text: input.work_location_text?.trim() || null,
      p_no_refund_policy_accepted: Boolean(input.no_refund_policy_accepted),
      p_assigned_worker_id: input.assigned_worker_id ?? null,
      p_order_source: orderSource,
      p_preferred_worker_id:
        (input.order_type ?? 'daily') === 'daily'
          ? (input.preferred_worker_id ?? null)
          : null,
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

  async getOrderMessagesCustomer(
    orderCode: string,
    trackingToken: string,
    phone = ''
  ): Promise<OrderMessageRecord[]> {
    const client = requireSupabase();
    const { data, error } = await client.rpc('get_order_messages_customer', {
      p_order_code: orderCode.trim().toUpperCase(),
      p_tracking_token: trackingToken.trim(),
      p_phone: phone.trim() ? canonicalYemeniPhone(phone) : '',
    });
    if (error) throw new Error(error.message);
    return Array.isArray(data) ? (data as OrderMessageRecord[]) : [];
  },

  async sendOrderMessageCustomer(
    orderCode: string,
    trackingToken: string,
    body: string,
    phone = ''
  ): Promise<SendOrderMessageResult> {
    const client = requireSupabase();
    const { data, error } = await client.rpc('send_order_message_customer', {
      p_order_code: orderCode.trim().toUpperCase(),
      p_tracking_token: trackingToken.trim(),
      p_body: body,
      p_phone: phone.trim() ? canonicalYemeniPhone(phone) : '',
    });
    if (error) throw new Error(error.message);
    return (data as SendOrderMessageResult) ?? { ok: false, blocked: false };
  },

  async submitAccountDeletionRequest(
    input: SubmitAccountDeletionInput
  ): Promise<SubmitAccountDeletionResult> {
    const client = requireSupabase();
    const { data, error } = await client.rpc('submit_account_deletion_request', {
      p_requester_type: input.requester_type,
      p_full_name: input.full_name.trim(),
      p_phone: canonicalYemeniPhone(input.phone),
      p_reason: input.reason?.trim() || null,
      p_worker_id: input.worker_id ?? null,
    });
    if (error) throw new Error(error.message);
    return data as SubmitAccountDeletionResult;
  },

  // ---------------- Workers ----------------
  async registerWorker(
    input: RegisterWorkerV2Input
  ): Promise<{ id: string; status: WorkerStatusV2; autoSignedIn?: boolean }> {
    const client = requireSupabase();
    const normalizedPhone = canonicalYemeniPhone(input.phone);
    if (!isValidCanonicalYemeniPhone(normalizedPhone)) {
      throw new Error('رقم الهاتف اليمني غير صالح.');
    }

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

    // 1) التحقق المسبق من توفر رقم الهاتف + ضغط الصور وفحص الملفات محلياً قبل أي Auth signUp
    if (!isAgentRegistration) {
      const { data: available, error: checkErr } = await client.rpc(
        'check_worker_phone_available',
        { p_phone: normalizedPhone }
      );
      if (checkErr) {
        throw new Error(
          toArabicNetworkErrorMessage(checkErr, 'تعذّر التحقق من رقم الهاتف حالياً.')
        );
      }
      if (available === false) {
        throw new Error(
          'رقم الهاتف مسجّل مسبقاً لدى عون. يمكنك تسجيل الدخول بحسابك أو التواصل مع الدعم.'
        );
      }
    }

    const preparedFront = await prepareImageInput(input.id_front_file, 1024);
    const preparedBack = await prepareImageInput(input.id_back_file, 1024);
    const preparedAvatar = isAgentRegistration
      ? null
      : await prepareImageInput(input.avatar_file, 600);
    const preparedWorkPhotos: Array<File | Blob | string> = [];
    for (const item of (input.work_photo_files ?? []).slice(0, 6)) {
      const prepared = await prepareImageInput(item, 1024);
      if (prepared) preparedWorkPhotos.push(prepared);
    }
    const preparedPortfolioPdfs = (input.portfolio_pdf_files ?? []).slice(0, 6);
    for (const item of preparedPortfolioPdfs) {
      assertValidPreUploadFile(item, 'pdf');
    }
    assertValidPreUploadFile(input.cv_file, 'pdf');
    const preparedCerts = (input.certificate_files ?? []).slice(0, 10);
    for (const item of preparedCerts) {
      assertValidPreUploadFile(item, 'certificate');
    }

    // 2) إنشاء حساب الدخول الاختياري قبل رفع الملفات (للتسجيل الذاتي فقط) مع التعافي التلقائي من الحسابات اليتيمة
    let authUserId: string | null = null;
    let autoSignedIn = false;
    const cleanPassword = input.password?.trim() ?? '';
    if (cleanPassword.length >= 6 && !isAgentRegistration) {
      const email = resolveAuthEmail(normalizedPhone, 'worker');
      const { data: signUpData, error: signUpErr } = await client.auth.signUp({
        email,
        password: cleanPassword,
        options: {
          data: {
            full_name: input.full_name.trim(),
            role: 'worker',
          },
        },
      });

      const alreadyRegistered =
        (signUpErr &&
          /already registered|already exists|user_already_exists/i.test(
            signUpErr.message
          )) ||
        (!signUpErr &&
          signUpData.user &&
          Array.isArray(signUpData.user.identities) &&
          signUpData.user.identities.length === 0);

      if (alreadyRegistered) {
        const { data: signInData, error: signInErr } =
          await client.auth.signInWithPassword({
            email,
            password: cleanPassword,
          });
        if (signInErr || !signInData.user) {
          throw new Error(
            'رقم الهاتف مسجّل مسبقاً لدى عون. يمكنك تسجيل الدخول بحسابك أو التواصل مع الدعم.'
          );
        }

        const { data: existingWorker } = await client
          .from('workers')
          .select('id')
          .eq('auth_user_id', signInData.user.id)
          .maybeSingle();

        if (existingWorker) {
          await client.auth.signOut().catch(() => {});
          throw new Error(
            'رقم الهاتف مسجّل مسبقاً لدى عون. يمكنك تسجيل الدخول بحسابك أو التواصل مع الدعم.'
          );
        }

        // حساب Auth يتيم من محاولة تسجيل سابقة منقطعة — نستكمل التسجيل تلقائياً
        authUserId = signInData.user.id;
        autoSignedIn = Boolean(signInData.session);
      } else if (signUpErr) {
        throw new Error(
          toArabicNetworkErrorMessage(
            signUpErr,
            `تعذّر إنشاء حساب الدخول: ${signUpErr.message}`
          )
        );
      } else {
        authUserId = signUpData.user?.id ?? null;
        autoSignedIn = Boolean(signUpData.session);
        if (!autoSignedIn && authUserId) {
          try {
            const { data: signInData } = await client.auth.signInWithPassword({
              email,
              password: cleanPassword,
            });
            autoSignedIn = Boolean(signInData.session);
          } catch {
            autoSignedIn = false;
          }
        }
      }
    }

    // 3) رفع جميع الصور والوثائق والملفات تحت مجلد <auth.uid()>/ عند وجود جلسة مصادَقة
    const userScopedId = !isAgentRegistration && autoSignedIn ? authUserId : null;
    const scopeFolder = (base: string) =>
      agentFolderPrefix
        ? `${agentFolderPrefix}/${base}`
        : userScopedId
          ? `${base}/${userScopedId}`
          : base;

    const idFrontPath = await uploadToPrivateBucket(
      'worker-docs',
      scopeFolder('id-front'),
      preparedFront,
      'image'
    );
    const idBackPath = await uploadToPrivateBucket(
      'worker-docs',
      scopeFolder('id-back'),
      preparedBack,
      'image'
    );
    const avatarPath = isAgentRegistration
      ? null
      : await uploadToPrivateBucket(
          'worker-docs',
          scopeFolder('avatars'),
          preparedAvatar,
          'image'
        );

    const workPhotoPaths: string[] = [];
    for (const item of preparedWorkPhotos) {
      const path = await uploadToPrivateBucket(
        'worker-docs',
        scopeFolder('work-photos'),
        item,
        'image'
      );
      if (path) workPhotoPaths.push(path);
    }

    const portfolioPdfPaths: string[] = [];
    for (const item of preparedPortfolioPdfs) {
      const path = await uploadToPrivateBucket(
        'worker-docs',
        scopeFolder('portfolio-pdfs'),
        item,
        'pdf'
      );
      if (path) portfolioPdfPaths.push(path);
    }

    const cvPath = await uploadToPrivateBucket(
      'worker-docs',
      scopeFolder('cv'),
      input.cv_file,
      'pdf'
    );

    const certificatePaths: string[] = [];
    for (const item of preparedCerts) {
      const path = await uploadToPrivateBucket(
        'worker-docs',
        scopeFolder('certificates'),
        item,
        'certificate'
      );
      if (path) certificatePaths.push(path);
    }

    const clientWorkerId = randomPathSegment();
    const workerCategory = input.worker_category === 'employee' ? 'employee' : 'craftsman';
    const insertPayload = {
      ...(isAgentRegistration ? { id: clientWorkerId } : {}),
      auth_user_id: authUserId,
      full_name: input.full_name.trim(),
      gender: input.gender,
      worker_category: workerCategory,
      profile_mode:
        !isAgentRegistration && authUserId ? 'with_dashboard' : 'no_dashboard',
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
      portfolio_pdf_paths: portfolioPdfPaths,
      weekly_availability: input.weekly_availability ?? null,
      accepts_emergency: Boolean(input.accepts_emergency),
      job_title: input.job_title?.trim() || null,
      specialization: input.specialization?.trim() || null,
      education_degree: input.education_degree?.trim() || null,
      education_institution: input.education_institution?.trim() || null,
      expected_salary: input.expected_salary ?? null,
      work_schedule_type: input.work_schedule_type ?? null,
      employee_skills: (input.employee_skills ?? []).map((s) => s.trim()).filter(Boolean),
      cv_path: cvPath,
      cv_mode: input.cv_mode ?? (cvPath ? 'pdf' : input.cv_statement ? 'form' : 'pdf'),
      cv_statement: input.cv_statement ?? null,
      certificate_paths: certificatePaths,
      terms_accepted: Boolean(input.terms_accepted),
      privacy_accepted: Boolean(input.privacy_accepted),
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

    let lastInsertErr: { code?: string; message: string } | null = null;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const { data, error } = await client
        .from('workers')
        .insert(insertPayload)
        .select('id, status')
        .single();

      if (!error && data) {
        return { ...(data as { id: string; status: WorkerStatusV2 }), autoSignedIn };
      }

      lastInsertErr = error ?? { message: 'تعذّر حفظ بيانات التسجيل.' };
      if (lastInsertErr.code === '23505') {
        break;
      }
      if (!isNetworkError(lastInsertErr) || attempt === 2) {
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 600 * (attempt + 1)));
    }

    if (authUserId) {
      await client.auth.signOut().catch(() => {});
    }
    if (lastInsertErr?.code === '23505') {
      throw new Error(
        'رقم الهاتف مسجّل مسبقاً لدى عون. يمكنك تسجيل الدخول بحسابك أو التواصل مع الدعم.'
      );
    }
    if (authUserId) {
      throw new Error(
        'تم إنشاء حساب الدخول بنجاح، لكن تعذّر إكمال حفظ بياناتك بسبب انقطاع مؤقت. أعد المحاولة بنفس رقم الهاتف وكلمة المرور وسيتم استكمال التسجيل تلقائياً.'
      );
    }
    throw new Error(lastInsertErr?.message ?? 'تعذّر إكمال التسجيل حالياً.');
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

    const basePrefix = `agent-uploads/${userData.user.id}`;
    const newFrontPath = input.id_front_file
      ? await uploadToPrivateBucket(
          'worker-docs',
          `${basePrefix}/resubmit-front`,
          input.id_front_file,
          'image'
        )
      : null;
    const newBackPath =
      input.id_doc_type === 'national_id' && input.id_back_file
        ? await uploadToPrivateBucket(
            'worker-docs',
            `${basePrefix}/resubmit-back`,
            input.id_back_file,
            'image'
          )
        : null;
    const newCvPath = input.cv_file
      ? await uploadToPrivateBucket(
          'worker-docs',
          `${basePrefix}/cv`,
          input.cv_file,
          'pdf'
        )
      : null;

    const newCertPaths: string[] = [];
    for (const item of (input.certificate_files ?? []).slice(0, 10)) {
      const path = await uploadToPrivateBucket(
        'worker-docs',
        `${basePrefix}/certificates`,
        item,
        'certificate'
      );
      if (path) newCertPaths.push(path);
    }

    if (!newFrontPath && !newBackPath && !newCvPath && newCertPaths.length === 0 && !input.cv_statement) {
      throw new Error('يرجى رفع وثيقة أو ملف أو تحديث البيان الرقمي قبل الإرسال.');
    }

    const { data, error } = await client.rpc('agent_resubmit_worker_docs', {
      p_worker_id: input.worker_id,
      p_id_doc_type: input.id_doc_type,
      p_id_front_path: newFrontPath,
      p_id_back_path: newBackPath,
      p_cv_path: newCvPath,
      p_certificate_paths: newCertPaths.length > 0 ? newCertPaths : null,
      p_cv_mode: input.cv_mode ?? null,
      p_cv_statement: input.cv_statement ?? null,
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

    const rpcPayload: Record<string, unknown> = {};
    if (patch.is_available_today !== undefined) {
      rpcPayload.is_available_today = patch.is_available_today;
    }
    if (patch.trade_ids !== undefined) rpcPayload.trade_ids = patch.trade_ids;
    if (patch.trades_custom !== undefined) {
      rpcPayload.trades_custom = patch.trades_custom;
    }
    if (patch.avatar_path !== undefined) {
      rpcPayload.avatar_path = patch.avatar_path;
    }
    if (patch.bio !== undefined) {
      rpcPayload.bio = patch.bio ? patch.bio.trim().slice(0, MAX_WORKER_BIO_LENGTH) : null;
    }
    if (patch.work_photo_paths !== undefined) {
      rpcPayload.work_photo_paths = patch.work_photo_paths.slice(0, 6);
    }
    if (patch.portfolio_pdf_paths !== undefined) {
      rpcPayload.portfolio_pdf_paths = patch.portfolio_pdf_paths.slice(0, 6);
    }
    if (patch.cv_path !== undefined) {
      rpcPayload.cv_path = patch.cv_path;
    }
    if (patch.certificate_paths !== undefined) {
      rpcPayload.certificate_paths = patch.certificate_paths.slice(0, 10);
    }

    if (Object.keys(rpcPayload).length > 0) {
      const { error } = await client.rpc('worker_update_own_profile', {
        p_payload: rpcPayload,
      });
      if (error) throw new Error(error.message);
    }

    if (patch.fcm_tokens !== undefined) {
      const { error } = await client
        .from('workers')
        .update({ fcm_tokens: patch.fcm_tokens })
        .eq('auth_user_id', userData.user.id);
      if (error) throw new Error(error.message);
    }
    return true;
  },

  async saveWorkerFcmToken(token: string): Promise<string[]> {
    const cleanToken = token.trim();
    if (!cleanToken) {
      throw new Error('رمز الإشعارات المستلم فارغ.');
    }

    const client = requireSupabase();
    const { data: userData, error: userErr } = await client.auth.getUser();
    if (userErr) throw new Error(userErr.message);
    if (!userData.user) {
      throw new Error('انتهت جلسة الدخول؛ أعد تسجيل الدخول لحفظ رمز الإشعارات.');
    }

    const { data: existingWorker, error: fetchErr } = await client
      .from('workers')
      .select('id, fcm_tokens')
      .eq('auth_user_id', userData.user.id)
      .maybeSingle();

    if (fetchErr) throw new Error(fetchErr.message);
    if (!existingWorker) {
      throw new Error('لم يتم العثور على ملف مقدّم الخدمة المرتبط بالحساب.');
    }

    const currentTokens = Array.isArray(existingWorker.fcm_tokens)
      ? existingWorker.fcm_tokens.filter(
          (item): item is string => typeof item === 'string' && item.trim().length > 0
        )
      : [];

    const mergedTokens = mergeUniqueFcmToken(currentTokens, cleanToken);
    const unchanged =
      currentTokens.length === mergedTokens.length &&
      currentTokens.every((item, idx) => item === mergedTokens[idx]);

    if (unchanged) {
      return mergedTokens;
    }

    const { error: updateErr } = await client
      .from('workers')
      .update({ fcm_tokens: mergedTokens })
      .eq('id', existingWorker.id);

    if (updateErr) throw new Error(updateErr.message);
    return mergedTokens;
  },

  async uploadWorkerAvatar(file: File | Blob | string): Promise<string> {
    const folder = await resolveUserScopedFolder('avatars');
    const path = await uploadToPrivateBucket('worker-docs', folder, file, 'image');
    if (!path) throw new Error('تعذّر رفع الصورة الشخصية.');
    return path;
  },

  async uploadWorkerWorkPhoto(file: File | Blob | string): Promise<string> {
    const folder = await resolveUserScopedFolder('work-photos');
    const path = await uploadToPrivateBucket('worker-docs', folder, file, 'image');
    if (!path) throw new Error('تعذّر رفع صورة العمل.');
    return path;
  },

  async uploadWorkerPortfolioPdf(file: File | Blob | string): Promise<string> {
    const folder = await resolveUserScopedFolder('portfolio-pdfs');
    const path = await uploadToPrivateBucket('worker-docs', folder, file, 'pdf');
    if (!path) throw new Error('تعذّر رفع ملف PDF.');
    return path;
  },

  async uploadWorkerCv(file: File | Blob | string): Promise<string> {
    const folder = await resolveUserScopedFolder('cv');
    const path = await uploadToPrivateBucket('worker-docs', folder, file, 'pdf');
    if (!path) throw new Error('تعذّر رفع ملف السيرة الذاتية.');
    return path;
  },

  async uploadWorkerCertificate(file: File | Blob | string): Promise<string> {
    const folder = await resolveUserScopedFolder('certificates');
    const path = await uploadToPrivateBucket(
      'worker-docs',
      folder,
      file,
      'certificate'
    );
    if (!path) throw new Error('تعذّر رفع ملف الشهادة.');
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

  async workerSubmitQuote(
    orderId: string,
    workerWage: number,
    proposedSchedule?: string | null
  ): Promise<boolean> {
    const client = requireSupabase();
    const { data, error } = await client.rpc('worker_submit_quote', {
      p_order_id: orderId,
      p_worker_wage: workerWage,
      p_proposed_schedule: proposedSchedule?.trim() || null,
    });
    if (error) throw new Error(error.message);
    return Boolean(data);
  },

  async workerDeclineQuote(orderId: string, reason?: string | null): Promise<boolean> {
    const client = requireSupabase();
    const { data, error } = await client.rpc('worker_decline_quote', {
      p_order_id: orderId,
      p_reason: reason?.trim() || null,
    });
    if (error) throw new Error(error.message);
    return Boolean(data);
  },

  async workerAdvanceOrderStep(
    orderId: string,
    nextStep: 'on_the_way' | 'arrived' | 'pending_admin_review'
  ): Promise<boolean> {
    const client = requireSupabase();
    const { data, error } = await client.rpc('worker_advance_order_step', {
      p_order_id: orderId,
      p_next_step: nextStep,
    });
    if (error) throw new Error(error.message);
    return Boolean(data);
  },

  async workerRequestReactivation(): Promise<{
    ok: boolean;
    reactivation_requested_at: string;
  }> {
    const client = requireSupabase();
    const { data, error } = await client.rpc('worker_request_reactivation');
    if (error) throw new Error(error.message);
    return data as { ok: boolean; reactivation_requested_at: string };
  },

  async workerUpdateAvailabilitySchedule(
    weeklyAvailability: WeeklyAvailability | null,
    acceptsEmergency: boolean
  ): Promise<boolean> {
    const client = requireSupabase();
    const { data, error } = await client.rpc('worker_update_availability_schedule', {
      p_weekly_availability: weeklyAvailability,
      p_accepts_emergency: acceptsEmergency,
    });
    if (error) throw new Error(error.message);
    return Boolean(data);
  },

  async workerUpdateEmployeeAvailability(
    status: EmployeeAvailabilityStatus
  ): Promise<boolean> {
    const client = requireSupabase();
    const { data, error } = await client.rpc('worker_update_employee_availability', {
      p_status: status,
    });
    if (error) throw new Error(error.message);
    return Boolean(data);
  },

  async workerUpdateEmployeeProfile(
    patch: Parameters<import('../types').DataAdapter['workerUpdateEmployeeProfile']>[0]
  ): Promise<boolean> {
    const client = requireSupabase();
    const { data, error } = await client.rpc('worker_update_employee_profile', {
      p_job_title: patch.job_title ?? null,
      p_specialization: patch.specialization ?? null,
      p_education_degree: patch.education_degree ?? null,
      p_education_institution: patch.education_institution ?? null,
      p_expected_salary: patch.expected_salary ?? null,
      p_work_schedule_type: patch.work_schedule_type ?? null,
      p_employee_skills: patch.employee_skills ?? null,
      p_cv_mode: patch.cv_mode ?? null,
      p_cv_statement: patch.cv_statement ?? null,
      p_cv_path: patch.cv_path ?? null,
      p_certificate_paths: patch.certificate_paths ?? null,
    });
    if (error) throw new Error(error.message);
    return Boolean(data);
  },

  async getOrderMessagesWorker(orderId: string): Promise<OrderMessageRecord[]> {
    const client = requireSupabase();
    const { data, error } = await client.rpc('get_order_messages_worker', {
      p_order_id: orderId,
    });
    if (error) throw new Error(error.message);
    return Array.isArray(data) ? (data as OrderMessageRecord[]) : [];
  },

  async sendOrderMessageWorker(
    orderId: string,
    body: string
  ): Promise<SendOrderMessageResult> {
    const client = requireSupabase();
    const { data, error } = await client.rpc('send_order_message_worker', {
      p_order_id: orderId,
      p_body: body,
    });
    if (error) throw new Error(error.message);
    return (data as SendOrderMessageResult) ?? { ok: false, blocked: false };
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

  subscribeToWorkerProfile(
    workerId: string,
    onWorkerUpdate: (worker: Partial<WorkerRecord>) => void
  ): () => void {
    const client = requireSupabase();
    const channel = client
      .channel(`worker-profile-${workerId}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'workers',
          filter: `id=eq.${workerId}`,
        },
        (payload) => {
          onWorkerUpdate(
            normalizeWorkerRow((payload.new ?? {}) as Record<string, unknown>)
          );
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
    return (data ?? []).map((row) =>
      normalizeWorkerRow(row as Record<string, unknown>)
    );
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
    return normalizeWorkerRow(data as Record<string, unknown>);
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

  async adminGetCandidateWorkers(orderId: string): Promise<CandidateWorkerView[]> {
    const client = requireSupabase();
    const { data, error } = await client.rpc('admin_get_candidate_workers', {
      p_order_id: orderId,
    });
    if (error) throw new Error(error.message);
    return Array.isArray(data) ? (data as CandidateWorkerView[]) : [];
  },

  async adminGetCustomerLoyaltyStatus(
    customerPhone: string
  ): Promise<CustomerLoyaltyStatus> {
    const client = requireSupabase();
    const { data, error } = await client.rpc('admin_get_customer_loyalty_status', {
      p_customer_phone: canonicalYemeniPhone(customerPhone),
    });
    if (error) throw new Error(error.message);
    return data as CustomerLoyaltyStatus;
  },

  async adminIncrementWorkerNoResponse(workerId: string): Promise<{
    id: string;
    no_response_count: number;
    status: WorkerStatusV2;
    threshold: number;
  }> {
    const client = requireSupabase();
    const { data, error } = await client.rpc('admin_increment_worker_no_response', {
      p_worker_id: workerId,
    });
    if (error) throw new Error(error.message);
    return data as {
      id: string;
      no_response_count: number;
      status: WorkerStatusV2;
      threshold: number;
    };
  },

  async adminResetWorkerNoResponse(workerId: string): Promise<{
    id: string;
    no_response_count: number;
    status: WorkerStatusV2;
  }> {
    const client = requireSupabase();
    const { data, error } = await client.rpc('admin_reset_worker_no_response', {
      p_worker_id: workerId,
    });
    if (error) throw new Error(error.message);
    return data as { id: string; no_response_count: number; status: WorkerStatusV2 };
  },

  async adminConvertWorkerProfileMode(
    workerId: string,
    newMode: WorkerProfileMode
  ): Promise<{ id: string; profile_mode: WorkerProfileMode; is_read_only_mode: boolean }> {
    const client = requireSupabase();
    const { data, error } = await client.rpc('admin_convert_worker_profile_mode', {
      p_worker_id: workerId,
      p_new_mode: newMode,
    });
    if (error) throw new Error(error.message);
    return data as {
      id: string;
      profile_mode: WorkerProfileMode;
      is_read_only_mode: boolean;
    };
  },

  async adminListWorkerWarnings(workerId?: string): Promise<WorkerWarningRecord[]> {
    const client = requireSupabase();
    let query = client
      .from('worker_warnings')
      .select('*')
      .order('created_at', { ascending: false });
    if (workerId) query = query.eq('worker_id', workerId);
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return (data ?? []).map((row) => ({
      ...(row as WorkerWarningRecord),
      deduction_amount: Number((row as WorkerWarningRecord).deduction_amount ?? 0),
    }));
  },

  async adminAddWorkerWarning(params: {
    worker_id: string;
    order_id?: string | null;
    reason: string;
    deduction_amount?: number;
  }): Promise<{
    warning: WorkerWarningRecord;
    warnings_count: number;
    worker_status: WorkerStatusV2;
  }> {
    const client = requireSupabase();
    const { data, error } = await client.rpc('admin_add_worker_warning', {
      p_worker_id: params.worker_id,
      p_order_id: params.order_id ?? null,
      p_reason: params.reason.trim(),
      p_deduction_amount: Math.max(0, Number(params.deduction_amount ?? 0)),
    });
    if (error) throw new Error(error.message);
    return data as {
      warning: WorkerWarningRecord;
      warnings_count: number;
      worker_status: WorkerStatusV2;
    };
  },

  async adminResolveWorkerWarning(warningId: string): Promise<{
    warning: WorkerWarningRecord;
    warnings_count: number;
    worker_status: WorkerStatusV2;
  }> {
    const client = requireSupabase();
    const { data, error } = await client.rpc('admin_resolve_worker_warning', {
      p_warning_id: warningId,
    });
    if (error) throw new Error(error.message);
    return data as {
      warning: WorkerWarningRecord;
      warnings_count: number;
      worker_status: WorkerStatusV2;
    };
  },

  async adminGetOrderMessages(orderId: string): Promise<OrderMessageRecord[]> {
    const client = requireSupabase();
    const { data, error } = await client
      .from('order_messages')
      .select('*')
      .eq('order_id', orderId)
      .order('created_at', { ascending: true });
    if (error) throw new Error(error.message);
    await client
      .from('order_messages')
      .update({ is_read_by_admin: true })
      .eq('order_id', orderId)
      .eq('is_read_by_admin', false);
    return (data ?? []) as OrderMessageRecord[];
  },

  async adminSendOrderMessage(
    orderId: string,
    body: string
  ): Promise<OrderMessageRecord> {
    const client = requireSupabase();
    const { data: userData } = await client.auth.getUser();
    const { data, error } = await client
      .from('order_messages')
      .insert({
        order_id: orderId,
        sender_role: 'admin',
        sender_profile_id: userData.user?.id ?? null,
        body: body.trim(),
        is_read_by_admin: true,
      })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return data as OrderMessageRecord;
  },

  async adminListChatViolations(): Promise<ChatViolationRecord[]> {
    const client = requireSupabase();
    const { data, error } = await client
      .from('chat_violations')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []) as ChatViolationRecord[];
  },

  async adminMarkChatViolationReviewed(violationId: string): Promise<void> {
    const client = requireSupabase();
    const { data: userData } = await client.auth.getUser();
    const { error } = await client
      .from('chat_violations')
      .update({
        is_reviewed: true,
        reviewed_by: userData.user?.id ?? null,
      })
      .eq('id', violationId);
    if (error) throw new Error(error.message);
  },

  async adminListBlockedPhones(): Promise<BlockedPhoneRecord[]> {
    const client = requireSupabase();
    const { data, error } = await client
      .from('blocked_phones')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []) as BlockedPhoneRecord[];
  },

  async adminBlockPhone(params: {
    phone: string;
    reason: string;
    source_violation_id?: string | null;
  }): Promise<BlockedPhoneRecord> {
    const client = requireSupabase();
    const normPhone = canonicalYemeniPhone(params.phone);
    const { data: userData } = await client.auth.getUser();
    const { data, error } = await client
      .from('blocked_phones')
      .upsert(
        {
          phone: normPhone,
          reason: params.reason.trim(),
          source_violation_id: params.source_violation_id ?? null,
          blocked_by: userData.user?.id ?? null,
          is_active: true,
        },
        { onConflict: 'phone' }
      )
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return data as BlockedPhoneRecord;
  },

  async adminUnblockPhone(phone: string): Promise<void> {
    const client = requireSupabase();
    const normPhone = canonicalYemeniPhone(phone);
    const { error } = await client
      .from('blocked_phones')
      .update({ is_active: false })
      .eq('phone', normPhone);
    if (error) throw new Error(error.message);
  },

  async adminListAccountDeletionRequests(): Promise<AccountDeletionRequestRecord[]> {
    const client = requireSupabase();
    const { data, error } = await client
      .from('account_deletion_requests')
      .select('*')
      .order('requested_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []) as AccountDeletionRequestRecord[];
  },

  async adminUpdateAccountDeletionRequest(
    id: string,
    patch: { status: AccountDeletionStatus; admin_notes?: string | null }
  ): Promise<AccountDeletionRequestRecord> {
    const client = requireSupabase();
    const { data, error } = await client
      .from('account_deletion_requests')
      .update({
        status: patch.status,
        admin_notes: patch.admin_notes ?? null,
        processed_at:
          patch.status === 'completed' || patch.status === 'rejected'
            ? new Date().toISOString()
            : null,
      })
      .eq('id', id)
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return data as AccountDeletionRequestRecord;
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
    return (data ?? []).map((row) =>
      normalizeOrderRow(row as Record<string, unknown>)
    );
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
    return normalizeOrderRow(data as Record<string, unknown>);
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
    is_remote_allowed?: boolean;
    is_active?: boolean;
    sort_order: number;
  }): Promise<TradeCategory> {
    const client = requireSupabase();
    const payload = {
      name: input.name.trim(),
      icon_name: input.icon_name?.trim() || 'briefcase',
      is_remote_allowed: Boolean(input.is_remote_allowed),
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
    is_remote_allowed?: boolean;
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
      if (input.is_remote_allowed !== undefined) {
        updatePayload.is_remote_allowed = Boolean(input.is_remote_allowed);
      }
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
        is_remote_allowed: Boolean(input.is_remote_allowed),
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
