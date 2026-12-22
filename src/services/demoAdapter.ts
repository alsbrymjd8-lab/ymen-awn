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
  WorkerOrderView,
  WorkerRecord,
  WorkerSelfUpdateInput,
  WorkerStatusV2,
} from '../types';
import { normalizeArabic } from '../utils/arabicSearch';
import { MAX_WORKER_BIO_LENGTH } from '../utils/constants';
import {
  canonicalYemeniPhone,
  isValidCanonicalYemeniPhone,
  isValidUsername,
  normalizeUsername,
} from '../utils/authIdentity';
import { idbGet, idbSet } from './demoDb';
import {
  DEMO_ADMIN_ID,
  DEMO_AGENT_ID,
  DEMO_DISTRICTS,
  DEMO_FILES,
  DEMO_GOVERNORATES,
  DEMO_NOTIFICATIONS,
  DEMO_ORDERS,
  DEMO_PROFILES,
  DEMO_SETTINGS,
  DEMO_TRADE_CATEGORIES,
  DEMO_TRADES,
  DEMO_WORKER_USER_ID,
  DEMO_WORKERS,
} from './demoSeed';

interface DemoDatabaseState {
  schemaVersion?: number;
  profiles: Profile[];
  /** كلمات سر تجريبية محلية للمعاينة فقط — لا تُعرض ولا تُعاد عبر listProfiles أو أي واجهة قراءة. */
  demoPasswords?: Record<string, string>;
  governorates: Governorate[];
  districts: District[];
  tradeCategories: TradeCategory[];
  trades: Trade[];
  settings: AppSettings;
  workers: WorkerRecord[];
  orders: OrderRecord[];
  notifications: WorkerNotification[];
  files: Record<string, string>;
  session: AuthSession | null;
}

const DEMO_STATE_KEY = 'state_v2';
const CURRENT_DEMO_SCHEMA_VERSION = 4;
const DEMO_INACTIVE_ACCOUNT_MSG = 'هذا الحساب موقوف حالياً، يرجى التواصل مع إدارة عون.';
const DEMO_AGENT_PREVIEW_PASS = 'demo1234';
const DEMO_WORKER_PREVIEW_PASS = 'worker1234';

type AuthListener = (session: AuthSession | null) => void;
type NotificationListener = (notification: WorkerNotification) => void;

const authListeners = new Set<AuthListener>();
const notificationListeners = new Map<string, Set<NotificationListener>>();

function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `demo-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
}

function buildInitialState(): DemoDatabaseState {
  return {
    schemaVersion: CURRENT_DEMO_SCHEMA_VERSION,
    profiles: structuredClone(DEMO_PROFILES),
    demoPasswords: {
      [DEMO_AGENT_ID]: DEMO_AGENT_PREVIEW_PASS,
      [DEMO_WORKER_USER_ID]: DEMO_WORKER_PREVIEW_PASS,
    },
    governorates: structuredClone(DEMO_GOVERNORATES),
    districts: structuredClone(DEMO_DISTRICTS),
    tradeCategories: structuredClone(DEMO_TRADE_CATEGORIES),
    trades: structuredClone(DEMO_TRADES),
    settings: structuredClone(DEMO_SETTINGS),
    workers: structuredClone(DEMO_WORKERS),
    orders: structuredClone(DEMO_ORDERS),
    notifications: structuredClone(DEMO_NOTIFICATIONS),
    files: { ...DEMO_FILES },
    session: null,
  };
}

function migrateDemoState(state: DemoDatabaseState): boolean {
  let changed = false;

  // Always guard missing fields in persisted entries
  const seedCatByNormName = new Map(
    DEMO_TRADE_CATEGORIES.map((c) => [normalizeArabic(c.name), c])
  );
  const seedTradeByNormName = new Map(
    DEMO_TRADES.map((t) => [normalizeArabic(t.name), t])
  );

  for (const cat of state.tradeCategories) {
    const seed = seedCatByNormName.get(normalizeArabic(cat.name));
    if (!cat.icon_name) {
      cat.icon_name = seed?.icon_name ?? 'briefcase';
      changed = true;
    }
    if (cat.is_active === undefined) {
      cat.is_active = true;
      changed = true;
    }
  }

  for (const trade of state.trades) {
    if (!Array.isArray(trade.search_keywords)) {
      const seed = seedTradeByNormName.get(normalizeArabic(trade.name));
      trade.search_keywords = seed ? [...seed.search_keywords] : [];
      changed = true;
    } else if (trade.search_keywords.length === 0) {
      const seed = seedTradeByNormName.get(normalizeArabic(trade.name));
      if (seed && seed.search_keywords.length > 0 && (state.schemaVersion ?? 1) < CURRENT_DEMO_SCHEMA_VERSION) {
        trade.search_keywords = [...seed.search_keywords];
        changed = true;
      }
    }
  }

  for (const worker of state.workers) {
    if (worker.gender !== 'male' && worker.gender !== 'female') {
      worker.gender = 'male';
      changed = true;
    }
    if (worker.avatar_path === undefined) {
      worker.avatar_path = null;
      changed = true;
    }
    if (worker.bio === undefined) {
      worker.bio = null;
      changed = true;
    }
    if (worker.review_note === undefined) {
      worker.review_note = null;
      changed = true;
    }
    if (worker.docs_resubmitted_at === undefined) {
      worker.docs_resubmitted_at = null;
      changed = true;
    }
  }

  for (const profile of state.profiles) {
    if (profile.username === undefined) {
      profile.username =
        profile.id === DEMO_AGENT_ID
          ? 'ahmed_sanaa'
          : profile.id === DEMO_ADMIN_ID
            ? 'admin_awn'
            : null;
      changed = true;
    }
    if (profile.avatar_path === undefined) {
      profile.avatar_path = null;
      changed = true;
    }
    if (profile.gender !== 'male' && profile.gender !== 'female') {
      profile.gender = 'male';
      changed = true;
    }
    if (!profile.updated_at) {
      profile.updated_at = profile.created_at;
      changed = true;
    }
  }

  if (!state.demoPasswords || typeof state.demoPasswords !== 'object') {
    state.demoPasswords = {
      [DEMO_AGENT_ID]: DEMO_AGENT_PREVIEW_PASS,
      [DEMO_WORKER_USER_ID]: DEMO_WORKER_PREVIEW_PASS,
    };
    changed = true;
  } else {
    if (!state.demoPasswords[DEMO_AGENT_ID]) {
      state.demoPasswords[DEMO_AGENT_ID] = DEMO_AGENT_PREVIEW_PASS;
      changed = true;
    }
    if (!state.demoPasswords[DEMO_WORKER_USER_ID]) {
      state.demoPasswords[DEMO_WORKER_USER_ID] = DEMO_WORKER_PREVIEW_PASS;
      changed = true;
    }
  }

  for (const order of state.orders) {
    if (
      order.preferred_worker_gender !== 'any' &&
      order.preferred_worker_gender !== 'male' &&
      order.preferred_worker_gender !== 'female'
    ) {
      order.preferred_worker_gender = 'any';
      changed = true;
    }
  }

  // Seed new v3 categories & trades once without overwriting admin edits/deletions afterwards
  if ((state.schemaVersion ?? 1) < CURRENT_DEMO_SCHEMA_VERSION) {
    const existingCatIds = new Map<string, string>();
    for (const c of state.tradeCategories) {
      existingCatIds.set(normalizeArabic(c.name), c.id);
    }
    for (const seedCat of DEMO_TRADE_CATEGORIES) {
      const norm = normalizeArabic(seedCat.name);
      if (!existingCatIds.has(norm)) {
        state.tradeCategories.push(structuredClone(seedCat));
        existingCatIds.set(norm, seedCat.id);
      }
    }

    const existingTradeNames = new Set(state.trades.map((t) => normalizeArabic(t.name)));
    const seedCatIdToNorm = new Map(
      DEMO_TRADE_CATEGORIES.map((c) => [c.id, normalizeArabic(c.name)])
    );
    for (const seedTrade of DEMO_TRADES) {
      const normTrade = normalizeArabic(seedTrade.name);
      if (!existingTradeNames.has(normTrade)) {
        const catNorm = seedCatIdToNorm.get(seedTrade.category_id);
        const targetCatId = (catNorm && existingCatIds.get(catNorm)) || seedTrade.category_id;
        state.trades.push({
          ...structuredClone(seedTrade),
          category_id: targetCatId,
        });
        existingTradeNames.add(normTrade);
      }
    }

    // Seed sample needs_docs worker once when upgrading from v3 -> v4
    const needsDocsSample = DEMO_WORKERS.find((w) => w.status === 'needs_docs');
    if (needsDocsSample && !state.workers.some((w) => w.id === needsDocsSample.id)) {
      state.workers.unshift(structuredClone(needsDocsSample));
    }

    state.schemaVersion = CURRENT_DEMO_SCHEMA_VERSION;
    changed = true;
  }

  return changed;
}

let cachedState: DemoDatabaseState | null = null;

async function loadState(): Promise<DemoDatabaseState> {
  if (cachedState) return cachedState;
  const persisted = await idbGet<DemoDatabaseState>(DEMO_STATE_KEY);
  if (persisted && persisted.settings && Array.isArray(persisted.orders)) {
    const migrated = migrateDemoState(persisted);
    cachedState = persisted;
    if (migrated) {
      await idbSet(DEMO_STATE_KEY, cachedState);
    }
    return cachedState;
  }
  cachedState = buildInitialState();
  await idbSet(DEMO_STATE_KEY, cachedState);
  return cachedState;
}

async function saveState(state: DemoDatabaseState): Promise<void> {
  cachedState = state;
  await idbSet(DEMO_STATE_KEY, state);
}

function notifyAuth(session: AuthSession | null): void {
  authListeners.forEach((listener) => listener(session));
}

function fileToDataUrl(file: File | Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('تعذّر قراءة الملف محلياً.'));
    reader.readAsDataURL(file);
  });
}

async function storeDemoFile(
  state: DemoDatabaseState,
  bucket: StorageBucketName,
  prefix: string,
  input: File | Blob | string | null | undefined
): Promise<string | null> {
  if (!input) return null;
  if (typeof input === 'string') {
    if (input.startsWith('data:') || input.startsWith('http://') || input.startsWith('https://')) {
      const path = `${bucket}/${prefix}/${createId()}`;
      state.files[path] = input;
      return path;
    }
    return input;
  }
  const dataUrl = await fileToDataUrl(input);
  const path = `${bucket}/${prefix}/${createId()}`;
  state.files[path] = dataUrl;
  return path;
}

function generateNextOrderCode(orders: OrderRecord[]): string {
  const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  const existing = new Set(orders.map((o) => o.order_code.toUpperCase()));
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const bytes = new Uint8Array(6);
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < 6; i += 1) bytes[i] = Math.floor(Math.random() * 256);
    }
    const suffix = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
    const candidate = `AWN-${suffix}`;
    if (!existing.has(candidate)) return candidate;
  }
  return `AWN-${Date.now().toString(36).slice(-6).toUpperCase()}`;
}

function firstNameOnly(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  return parts[0] ?? 'فني عون';
}

function matchOrderAccess(
  order: OrderRecord,
  orderCode: string,
  trackingToken: string | null,
  phone: string
): boolean {
  const cleanToken = trackingToken?.trim() ?? '';
  if (!cleanToken) return false;
  const codeMatch = order.order_code.trim().toUpperCase() === orderCode.trim().toUpperCase();
  const phoneMatch =
    canonicalYemeniPhone(order.customer_phone) === canonicalYemeniPhone(phone);
  const tokenMatch = order.tracking_token.trim() === cleanToken;
  return codeMatch && tokenMatch && phoneMatch;
}

function buildGeneralArea(
  state: DemoDatabaseState,
  governorateId: string,
  districtId: string | null,
  customAreaText: string | null
): string {
  const govName =
    state.governorates.find((g) => g.id === governorateId)?.name ?? 'غير محدد';
  const distName = districtId
    ? state.districts.find((d) => d.id === districtId)?.name
    : null;
  if (distName) return `${govName} — ${distName}`;
  if (customAreaText) return `${govName} — ${customAreaText}`;
  return govName;
}

function buildDemoSessionForRole(
  state: DemoDatabaseState,
  role: UserRole
): AuthSession {
  const profileId =
    role === 'admin'
      ? DEMO_ADMIN_ID
      : role === 'agent'
        ? DEMO_AGENT_ID
        : DEMO_WORKER_USER_ID;

  const profile =
    state.profiles.find((p) => p.id === profileId) ??
    state.profiles.find((p) => p.role === role);

  if (!profile) {
    throw new Error('لم يتم العثور على حساب معاينة لهذا الدور.');
  }

  return {
    userId: profile.id,
    email:
      role === 'worker'
        ? `w_${profile.phone}@workers.awn-app.ye`
        : role === 'agent'
          ? `a_${profile.phone}@agents.awn-app.ye`
          : 'admin@demo.awn-app.ye',
    profile,
    isDemoSession: true,
  };
}

function generateTemporaryPassword(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$';
  const bytes = new Uint8Array(14);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
}

/**
 * Local IndexedDB-backed adapter used strictly when Supabase keys are not configured.
 * Provides full preview functionality without risking QuotaExceededError or white screens.
 */
export const demoAdapter: DataAdapter & { resetAllDemoData: () => Promise<void> } = {
  mode: 'demo',

  // ---------------- Auth ----------------
  async getSession(): Promise<AuthSession | null> {
    const state = await loadState();
    return state.session;
  },

  async signInWithIdentifier(
    identifier: string,
    password: string,
    roleHint?: UserRole
  ): Promise<AuthSession> {
    if (roleHint === 'agent') {
      const state = await loadState();
      const raw = identifier.trim();
      if (!raw || !password) {
        throw new Error('يرجى إدخال رقم الهاتف أو اسم المستخدم وكلمة السر.');
      }

      const normUsername = normalizeUsername(raw);
      const normPhone = canonicalYemeniPhone(raw);
      const isPhoneInput = isValidCanonicalYemeniPhone(raw);

      const profile = state.profiles.find((p) => {
        if (p.role !== 'agent' && p.role !== 'admin') return false;
        if (p.username && normalizeUsername(p.username) === normUsername) return true;
        if (isPhoneInput && p.phone && canonicalYemeniPhone(p.phone) === normPhone) return true;
        return false;
      });

      if (!profile) {
        throw new Error('بيانات الدخول غير صحيحة أو الحساب غير مفعّل.');
      }

      const storedPassword = state.demoPasswords?.[profile.id];
      if (!storedPassword || storedPassword !== password) {
        throw new Error('بيانات الدخول غير صحيحة أو الحساب غير مفعّل.');
      }

      if (!profile.is_active) {
        throw new Error(DEMO_INACTIVE_ACCOUNT_MSG);
      }

      const session: AuthSession = {
        userId: profile.id,
        email:
          profile.role === 'admin'
            ? 'admin@demo.awn-app.ye'
            : `ag_${profile.id.slice(0, 8)}@agents.awn-app.ye`,
        profile: { ...profile },
        isDemoSession: true,
      };
      state.session = session;
      await saveState(state);
      notifyAuth(session);
      return session;
    }

    throw new Error(
      'وضع المعاينة التجريبي لا يستخدم كلمات مرور حقيقية. استخدم أزرار "دخول معاينة" السريعة أو اربط Supabase.'
    );
  },

  async signInDemoRole(role: UserRole): Promise<AuthSession> {
    const state = await loadState();
    const session = buildDemoSessionForRole(state, role);
    state.session = session;
    await saveState(state);
    notifyAuth(session);
    return session;
  },

  async signOut(): Promise<void> {
    const state = await loadState();
    state.session = null;
    await saveState(state);
    notifyAuth(null);
  },

  onAuthStateChange(callback: AuthListener): () => void {
    authListeners.add(callback);
    void this.getSession().then(callback);
    return () => {
      authListeners.delete(callback);
    };
  },

  // ---------------- Catalogs & Settings ----------------
  async getGovernorates(includeInactive = false): Promise<Governorate[]> {
    const state = await loadState();
    return state.governorates
      .filter((g) => includeInactive || g.is_active)
      .sort((a, b) => a.sort_order - b.sort_order);
  },

  async getDistricts(
    governorateId?: string,
    includeInactive = false
  ): Promise<District[]> {
    const state = await loadState();
    return state.districts
      .filter((d) => (governorateId ? d.governorate_id === governorateId : true))
      .filter((d) => includeInactive || d.is_active)
      .sort((a, b) => a.sort_order - b.sort_order);
  },

  async getTradeCategories(includeInactive = false): Promise<TradeCategory[]> {
    const state = await loadState();
    return state.tradeCategories
      .filter((c) => includeInactive || c.is_active !== false)
      .map((c) => ({
        ...c,
        icon_name: c.icon_name || 'briefcase',
        is_active: c.is_active !== false,
      }))
      .sort((a, b) => a.sort_order - b.sort_order);
  },

  async getTrades(categoryId?: string, includeInactive = false): Promise<Trade[]> {
    const state = await loadState();
    return state.trades
      .filter((t) => (categoryId ? t.category_id === categoryId : true))
      .filter((t) => includeInactive || t.is_active)
      .map((t) => ({
        ...t,
        search_keywords: Array.isArray(t.search_keywords) ? t.search_keywords : [],
      }))
      .sort((a, b) => a.sort_order - b.sort_order);
  },

  async getSettings(): Promise<AppSettings> {
    const state = await loadState();
    return { ...state.settings };
  },

  async updateSettings(patch: UpdateAppSettingsInput): Promise<AppSettings> {
    const state = await loadState();
    const next: AppSettings = {
      ...state.settings,
      ...patch,
      id: 1,
      updated_at: new Date().toISOString(),
    };
    state.settings = next;
    await saveState(state);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('awn-settings-updated', { detail: next }));
    }
    return { ...next };
  },

  // ---------------- Public / Customer Orders & RPCs ----------------
  async createOrder(input: CreateOrderV2Input): Promise<CreatedOrderReceipt> {
    const state = await loadState();
    const photoPath = await storeDemoFile(
      state,
      'order-files',
      'orders',
      input.order_photo_file
    );

    const newOrder: OrderRecord = {
      id: createId(),
      order_code: generateNextOrderCode(state.orders),
      tracking_token: createId(),
      customer_name: input.customer_name.trim(),
      customer_phone: canonicalYemeniPhone(input.customer_phone),
      governorate_id: input.governorate_id,
      district_id: input.district_id ?? null,
      custom_area_text: input.custom_area_text?.trim() || null,
      customer_address_notes: input.customer_address_notes.trim(),
      trade_id: input.trade_id ?? null,
      custom_trade_text: input.custom_trade_text?.trim() || null,
      details: input.details.trim(),
      trade_extra_answers: input.trade_extra_answers ?? null,
      preferred_time: input.preferred_time.trim(),
      preferred_worker_gender:
        input.preferred_worker_gender === 'male' || input.preferred_worker_gender === 'female'
          ? input.preferred_worker_gender
          : 'any',
      is_emergency: Boolean(input.is_emergency),
      order_photo_path: photoPath,
      status: 'new',
      assigned_worker_id: null,
      worker_wage: null,
      commission_amount: null,
      final_price: null,
      scheduled_at_note: null,
      disclaimer_accepted: false,
      payment_receipt_path: null,
      payment_verified: false,
      worker_marked_done_at: null,
      customer_rating: null,
      customer_feedback: null,
      cancellation_fee: null,
      refund_amount: null,
      cancellation_note: null,
      worker_payout_status: 'unpaid',
      payout_method: null,
      payout_ref_number: null,
      transfer_fee_note: null,
      payout_date: null,
      admin_notes: null,
      created_at: new Date().toISOString(),
    };

    state.orders = [newOrder, ...state.orders];
    await saveState(state);

    return {
      id: newOrder.id,
      order_code: newOrder.order_code,
      tracking_token: newOrder.tracking_token,
      status: newOrder.status,
      created_at: newOrder.created_at,
    };
  },

  async getOrderForCustomer(
    orderCode: string,
    trackingToken: string | null,
    phone: string
  ): Promise<CustomerOrderTrackingView | null> {
    const state = await loadState();
    const order = state.orders.find((o) =>
      matchOrderAccess(o, orderCode, trackingToken, phone)
    );
    if (!order) return null;

    const tradeName = order.trade_id
      ? state.trades.find((t) => t.id === order.trade_id)?.name ?? null
      : null;
    const govName =
      state.governorates.find((g) => g.id === order.governorate_id)?.name ?? null;
    const distName = order.district_id
      ? state.districts.find((d) => d.id === order.district_id)?.name ?? null
      : null;
    const worker = order.assigned_worker_id
      ? state.workers.find((w) => w.id === order.assigned_worker_id) ?? null
      : null;

    return {
      order_code: order.order_code,
      status: order.status,
      trade_name: tradeName,
      custom_trade_text: order.custom_trade_text,
      governorate_name: govName,
      district_name: distName,
      custom_area_text: order.custom_area_text,
      preferred_time: order.preferred_time,
      preferred_worker_gender: order.preferred_worker_gender ?? 'any',
      is_emergency: order.is_emergency,
      final_price: order.final_price,
      scheduled_at_note: order.scheduled_at_note,
      disclaimer_accepted: order.disclaimer_accepted,
      payment_verified: order.payment_verified,
      worker_first_name: worker ? firstNameOnly(worker.full_name) : null,
      worker_general_area: worker
        ? buildGeneralArea(
            state,
            worker.governorate_id,
            worker.district_id,
            worker.custom_area_text
          )
        : null,
      customer_rating: order.customer_rating,
      customer_feedback: order.customer_feedback,
      customer_confirmed_at: order.customer_confirmed_at ?? null,
      rated_at: order.rated_at ?? null,
      cancellation_fee: order.cancellation_fee,
      refund_amount: order.refund_amount,
      cancellation_note: order.cancellation_note,
      created_at: order.created_at,
    };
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
    const state = await loadState();
    const order = state.orders.find((o) =>
      matchOrderAccess(o, orderCode, trackingToken, phone)
    );
    if (!order || order.status !== 'quoted') {
      return false;
    }

    const receiptPath = await storeDemoFile(
      state,
      'order-files',
      'receipts',
      receiptFile
    );
    order.disclaimer_accepted = true;
    order.payment_receipt_path = receiptPath;
    order.status = 'payment_submitted';
    order.payment_submitted_at = order.payment_submitted_at ?? new Date().toISOString();
    await saveState(state);
    return true;
  },

  async rejectQuoteOrCancelBeforePayment({
    orderCode,
    trackingToken,
    phone,
    reason,
  }): Promise<boolean> {
    const state = await loadState();
    const order = state.orders.find((o) =>
      matchOrderAccess(o, orderCode, trackingToken, phone)
    );
    if (!order || (order.status !== 'new' && order.status !== 'quoted')) {
      return false;
    }
    order.status = 'cancelled';
    order.cancelled_at = order.cancelled_at ?? new Date().toISOString();
    order.cancellation_note = reason.trim() || 'تم الإلغاء من قبل العميل قبل الدفع.';
    await saveState(state);
    return true;
  },

  async submitCustomerCompletionAndRating({
    orderCode,
    trackingToken,
    phone,
    rating,
    feedback,
  }): Promise<boolean> {
    const state = await loadState();
    const order = state.orders.find((o) =>
      matchOrderAccess(o, orderCode, trackingToken, phone)
    );
    if (
      !order ||
      (order.status !== 'pending_admin_review' && order.status !== 'completed') ||
      order.rated_at
    ) {
      return false;
    }

    const safeRating = Math.min(5, Math.max(1, Math.round(rating)));
    const nowIso = new Date().toISOString();
    order.customer_rating = safeRating;
    order.customer_feedback = feedback?.trim() || null;
    order.customer_confirmed_at = order.customer_confirmed_at ?? nowIso;
    order.rated_at = nowIso;

    if (order.assigned_worker_id) {
      const worker = state.workers.find((w) => w.id === order.assigned_worker_id);
      if (worker) {
        const ratedOrders = state.orders.filter(
          (o) => o.assigned_worker_id === worker.id && o.customer_rating !== null
        );
        const total = ratedOrders.reduce((acc, o) => acc + (o.customer_rating ?? 0), 0);
        worker.avg_rating = ratedOrders.length
          ? Number((total / ratedOrders.length).toFixed(2))
          : safeRating;
      }
    }

    await saveState(state);
    return true;
  },

  // ---------------- Workers ----------------
  async registerWorker(
    input: RegisterWorkerV2Input
  ): Promise<{ id: string; status: WorkerStatusV2; autoSignedIn?: boolean }> {
    const state = await loadState();
    const normalizedPhone = canonicalYemeniPhone(input.phone);
    if (state.workers.some((w) => w.phone === normalizedPhone)) {
      throw new Error('رقم الهاتف مسجل مسبقاً في النظام.');
    }

    const activeAgent =
      state.session?.profile.role === 'agent' || state.session?.profile.role === 'admin'
        ? state.session.profile
        : null;
    const isAgentRegistration = Boolean(input.registered_by_agent_id);
    const uploadPrefix =
      isAgentRegistration && (input.registered_by_agent_id || activeAgent?.id)
        ? `agent-uploads/${input.registered_by_agent_id ?? activeAgent?.id}`
        : null;

    const idFrontPath =
      (await storeDemoFile(
        state,
        'worker-docs',
        uploadPrefix ? `${uploadPrefix}/id-front` : 'id-front',
        input.id_front_file
      )) ?? '';
    const idBackPath = await storeDemoFile(
      state,
      'worker-docs',
      uploadPrefix ? `${uploadPrefix}/id-back` : 'id-back',
      input.id_back_file
    );
    const avatarPath = isAgentRegistration
      ? null
      : await storeDemoFile(state, 'worker-docs', 'avatars', input.avatar_file);

    const workPhotoPaths: string[] = [];
    for (const item of (input.work_photo_files ?? []).slice(0, 6)) {
      const path = await storeDemoFile(
        state,
        'worker-docs',
        uploadPrefix ? `${uploadPrefix}/work-photos` : 'work-photos',
        item
      );
      if (path) workPhotoPaths.push(path);
    }

    let linkedUserId: string | null = null;
    if (input.password && input.password.trim().length >= 6 && !isAgentRegistration) {
      linkedUserId = createId();
      const workerProfile: Profile = {
        id: linkedUserId,
        full_name: input.full_name.trim(),
        phone: normalizedPhone,
        username: null,
        avatar_path: null,
        gender: input.gender === 'female' ? 'female' : 'male',
        role: 'worker',
        is_active: true,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      state.profiles = [workerProfile, ...state.profiles];
      if (!state.demoPasswords || typeof state.demoPasswords !== 'object') {
        state.demoPasswords = {};
      }
      state.demoPasswords[linkedUserId] = input.password.trim();
    }

    const trimmedBio = isAgentRegistration ? null : input.bio?.trim().slice(0, MAX_WORKER_BIO_LENGTH) || null;

    const newWorker: WorkerRecord = {
      id: createId(),
      auth_user_id: linkedUserId,
      full_name: input.full_name.trim(),
      gender: input.gender === 'female' ? 'female' : 'male',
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
      id_front_path: idFrontPath,
      id_back_path: idBackPath,
      avatar_path: avatarPath,
      bio: trimmedBio,
      work_photo_paths: workPhotoPaths,
      // Always enforce pending_review on self/agent registration.
      status: 'pending_review',
      review_note: null,
      docs_resubmitted_at: null,
      is_available_today: true,
      profile_update_needs_review: false,
      last_profile_update_at: null,
      registered_by_agent_id:
        isAgentRegistration ? (input.registered_by_agent_id ?? activeAgent?.id ?? null) : null,
      registered_by_agent_name:
        isAgentRegistration ? (input.registered_by_agent_name ?? activeAgent?.full_name ?? null) : null,
      admin_notes: null,
      completed_orders_count: 0,
      avg_rating: 0,
      fcm_tokens: [],
      created_at: new Date().toISOString(),
    };

    state.workers = [newWorker, ...state.workers];

    if (linkedUserId) {
      const workerProfile = state.profiles.find((p) => p.id === linkedUserId);
      if (workerProfile) {
        const session: AuthSession = {
          userId: workerProfile.id,
          email: `w_${normalizedPhone}@workers.awn-app.ye`,
          profile: workerProfile,
          isDemoSession: true,
        };
        state.session = session;
        await saveState(state);
        notifyAuth(session);
        return { id: newWorker.id, status: newWorker.status, autoSignedIn: true };
      }
    }

    await saveState(state);
    return { id: newWorker.id, status: newWorker.status, autoSignedIn: false };
  },

  async getAgentRegisteredWorkers(): Promise<AgentRegisteredWorkersPayload> {
    const state = await loadState();
    const current = state.session?.profile;
    if (!current) {
      throw new Error('يرجى تسجيل الدخول أولاً.');
    }
    const freshProfile = state.profiles.find((p) => p.id === current.id);
    if (!freshProfile || !freshProfile.is_active) {
      throw new Error(DEMO_INACTIVE_ACCOUNT_MSG);
    }
    if (freshProfile.role !== 'agent' && freshProfile.role !== 'admin') {
      throw new Error('هذا الحساب غير مصرح له بدخول بوابة المناديب.');
    }

    const tradeMap = new Map(state.trades.map((t) => [t.id, t.name]));
    const ownWorkers = state.workers
      .filter((w) => w.registered_by_agent_id === current.id)
      .sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );

    const now = new Date();
    const startOfToday = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate()
    ).getTime();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();

    const stats: AgentPortalStats = {
      total: ownWorkers.length,
      today: 0,
      this_month: 0,
      pending_review: 0,
      needs_docs: 0,
      approved: 0,
      rejected: 0,
      suspended: 0,
    };

    const summaries: AgentWorkerSummary[] = ownWorkers.map((w) => {
      const createdMs = new Date(w.created_at).getTime();
      if (createdMs >= startOfToday) stats.today += 1;
      if (createdMs >= startOfMonth) stats.this_month += 1;
      if (w.status === 'pending_review') stats.pending_review += 1;
      else if (w.status === 'needs_docs') stats.needs_docs += 1;
      else if (w.status === 'approved') stats.approved += 1;
      else if (w.status === 'rejected') stats.rejected += 1;
      else if (w.status === 'suspended') stats.suspended += 1;

      const trades = [
        ...w.trade_ids
          .map((id) => tradeMap.get(id))
          .filter((name): name is string => Boolean(name)),
        ...(w.trades_custom ?? []),
      ];

      return {
        id: w.id,
        full_name: w.full_name,
        gender: w.gender === 'female' ? 'female' : 'male',
        trades,
        area: buildGeneralArea(
          state,
          w.governorate_id,
          w.district_id,
          w.custom_area_text
        ),
        id_doc_type: w.id_doc_type,
        status: w.status,
        review_note: w.review_note ?? null,
        docs_resubmitted_at: w.docs_resubmitted_at ?? null,
        created_at: w.created_at,
      };
    });

    return { workers: summaries, stats };
  },

  async agentResubmitWorkerDocs(
    input: AgentResubmitDocsInput
  ): Promise<AgentResubmitDocsResult> {
    const state = await loadState();
    const current = state.session?.profile;
    if (!current) {
      throw new Error('يرجى تسجيل الدخول أولاً.');
    }
    const freshProfile = state.profiles.find((p) => p.id === current.id);
    if (!freshProfile || !freshProfile.is_active) {
      throw new Error(DEMO_INACTIVE_ACCOUNT_MSG);
    }
    if (freshProfile.role !== 'agent') {
      throw new Error('هذه العملية متاحة للمناديب النشطين فقط.');
    }

    const worker = state.workers.find((w) => w.id === input.worker_id);
    if (!worker || worker.registered_by_agent_id !== current.id) {
      throw new Error('السجل غير موجود أو غير مرتبط بحسابك كمندوب.');
    }
    if (worker.status !== 'needs_docs' && worker.status !== 'rejected') {
      throw new Error('يمكن إعادة رفع الوثائق فقط للسجلات بحالة ناقص وثائق أو مرفوض.');
    }
    if (!input.id_front_file && !input.id_back_file) {
      throw new Error('يرجى رفع صورة واحدة جديدة على الأقل قبل الإرسال.');
    }

    const prefix = `agent-uploads/${current.id}/resubmit`;
    const newFrontPath = input.id_front_file
      ? await storeDemoFile(state, 'worker-docs', `${prefix}/front`, input.id_front_file)
      : null;
    const newBackPath =
      input.id_doc_type === 'national_id' && input.id_back_file
        ? await storeDemoFile(state, 'worker-docs', `${prefix}/back`, input.id_back_file)
        : null;

    let mergedFront: string | null = null;
    let mergedBack: string | null = null;
    if (input.id_doc_type === 'passport') {
      mergedFront =
        newFrontPath ??
        (worker.id_doc_type === 'passport' ? worker.id_front_path || null : null);
      mergedBack = null;
      if (!mergedFront) {
        throw new Error('يرجى رفع صورة صفحة البيانات في جواز السفر.');
      }
    } else {
      mergedFront =
        newFrontPath ??
        (worker.id_doc_type === 'national_id' ? worker.id_front_path || null : null);
      mergedBack =
        newBackPath ??
        (worker.id_doc_type === 'national_id' ? worker.id_back_path || null : null);
      if (!mergedFront || !mergedBack) {
        throw new Error('يجب اكتمال صورتي البطاقة الشخصية (الأمامية والخلفية).');
      }
    }

    const resubmittedAt = new Date().toISOString();
    worker.id_doc_type = input.id_doc_type;
    worker.id_front_path = mergedFront;
    worker.id_back_path = mergedBack;
    worker.status = 'pending_review';
    worker.docs_resubmitted_at = resubmittedAt;
    // admin_notes تبقى دون لمس تماماً

    await saveState(state);
    return {
      ok: true,
      status: 'pending_review',
      docs_resubmitted_at: resubmittedAt,
    };
  },

  async getWorkerDashboardData(): Promise<WorkerDashboardData | null> {
    const state = await loadState();
    const current = state.session?.profile;
    if (!current) return null;

    const worker = state.workers.find((w) => w.auth_user_id === current.id);
    if (!worker) return null;

    const orders: WorkerOrderView[] = state.orders
      .filter((o) => o.assigned_worker_id === worker.id)
      .sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      )
      .map((o) => {
        const tradeName = o.trade_id
          ? state.trades.find((t) => t.id === o.trade_id)?.name ?? o.custom_trade_text ?? 'خدمة عامة'
          : o.custom_trade_text ?? 'خدمة عامة';
        return {
          id: o.id,
          order_code: o.order_code,
          service_name: tradeName,
          general_area: buildGeneralArea(
            state,
            o.governorate_id,
            o.district_id,
            o.custom_area_text
          ),
          preferred_time: o.preferred_time,
          scheduled_at_note: o.scheduled_at_note,
          is_emergency: o.is_emergency,
          worker_wage: o.worker_wage,
          status: o.status,
          worker_payout_status: o.worker_payout_status,
          payout_method: o.payout_method,
          payout_ref_number: o.payout_ref_number,
          payout_date: o.payout_date,
          transfer_fee_note: o.transfer_fee_note,
          cancellation_note: o.cancellation_note,
          worker_marked_done_at: o.worker_marked_done_at,
          created_at: o.created_at,
        };
      });

    const notifications = state.notifications
      .filter((n) => n.worker_id === worker.id)
      .sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );

    return {
      worker: {
        id: worker.id,
        full_name: worker.full_name,
        gender: worker.gender === 'female' ? 'female' : 'male',
        trade_ids: worker.trade_ids,
        trades_custom: worker.trades_custom,
        experience_years: worker.experience_years,
        governorate_id: worker.governorate_id,
        district_id: worker.district_id,
        custom_area_text: worker.custom_area_text,
        avatar_path: worker.avatar_path ?? null,
        bio: worker.bio ?? null,
        work_photo_paths: worker.work_photo_paths,
        status: worker.status,
        is_available_today: worker.is_available_today,
        profile_update_needs_review: worker.profile_update_needs_review,
        last_profile_update_at: worker.last_profile_update_at,
        completed_orders_count: worker.completed_orders_count,
        avg_rating: worker.avg_rating,
        created_at: worker.created_at,
      },
      orders,
      notifications,
    };
  },

  async updateWorkerOwnProfile(patch: WorkerSelfUpdateInput): Promise<boolean> {
    const state = await loadState();
    const current = state.session?.profile;
    if (!current) return false;

    const worker = state.workers.find((w) => w.auth_user_id === current.id);
    if (!worker) return false;

    const changedProfile =
      patch.trade_ids !== undefined ||
      patch.trades_custom !== undefined ||
      patch.work_photo_paths !== undefined ||
      patch.avatar_path !== undefined ||
      patch.bio !== undefined;

    if (patch.is_available_today !== undefined) {
      worker.is_available_today = patch.is_available_today;
    }
    if (patch.trade_ids !== undefined) {
      worker.trade_ids = patch.trade_ids;
    }
    if (patch.trades_custom !== undefined) {
      worker.trades_custom = patch.trades_custom;
    }
    if (patch.avatar_path !== undefined) {
      worker.avatar_path = patch.avatar_path;
    }
    if (patch.bio !== undefined) {
      worker.bio = patch.bio ? patch.bio.trim().slice(0, MAX_WORKER_BIO_LENGTH) : null;
    }
    if (patch.work_photo_paths !== undefined) {
      worker.work_photo_paths = patch.work_photo_paths.slice(0, 6);
    }
    if (patch.fcm_tokens !== undefined) {
      worker.fcm_tokens = patch.fcm_tokens;
    }
    if (changedProfile) {
      worker.profile_update_needs_review = true;
      worker.last_profile_update_at = new Date().toISOString();
    }

    await saveState(state);
    return true;
  },

  async uploadWorkerAvatar(file: File | Blob | string): Promise<string> {
    const state = await loadState();
    const path = await storeDemoFile(state, 'worker-docs', 'avatars', file);
    await saveState(state);
    return path ?? '';
  },

  async uploadWorkerWorkPhoto(file: File | Blob | string): Promise<string> {
    const state = await loadState();
    const path = await storeDemoFile(state, 'worker-docs', 'work-photos', file);
    await saveState(state);
    return path ?? '';
  },

  async workerMarkOrderDone(orderId: string): Promise<boolean> {
    const state = await loadState();
    const current = state.session?.profile;
    if (!current) return false;

    const worker = state.workers.find((w) => w.auth_user_id === current.id);
    if (!worker) return false;

    const order = state.orders.find(
      (o) => o.id === orderId && o.assigned_worker_id === worker.id
    );
    if (!order || order.status !== 'confirmed') {
      return false;
    }

    order.status = 'pending_admin_review';
    order.worker_marked_done_at = new Date().toISOString();
    await saveState(state);
    return true;
  },

  async markNotificationRead(notificationId: string): Promise<void> {
    const state = await loadState();
    const notif = state.notifications.find((n) => n.id === notificationId);
    if (notif) {
      notif.is_read = true;
      await saveState(state);
    }
  },

  subscribeToWorkerNotifications(
    workerId: string,
    onNotification: NotificationListener
  ): () => void {
    const existing = notificationListeners.get(workerId) ?? new Set<NotificationListener>();
    existing.add(onNotification);
    notificationListeners.set(workerId, existing);
    return () => {
      const set = notificationListeners.get(workerId);
      if (set) {
        set.delete(onNotification);
        if (set.size === 0) notificationListeners.delete(workerId);
      }
    };
  },

  // ---------------- Admin Operations ----------------
  async listAllWorkers(): Promise<WorkerRecord[]> {
    const state = await loadState();
    return [...state.workers].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  },

  async adminUpdateWorker(
    workerId: string,
    patch: AdminWorkerUpdateInput
  ): Promise<WorkerRecord> {
    const state = await loadState();
    const worker = state.workers.find((w) => w.id === workerId);
    if (!worker) throw new Error('مقدّم الخدمة غير موجود.');
    Object.assign(worker, patch);
    await saveState(state);
    return { ...worker };
  },

  async adminGetWorkerDashboardPreview(
    workerId: string
  ): Promise<WorkerDashboardData | null> {
    const state = await loadState();
    const current = state.session?.profile;
    if (!current || current.role !== 'admin' || !current.is_active) {
      throw new Error('غير مصرح: هذه العملية للمدير النشط فقط.');
    }

    const worker = state.workers.find((w) => w.id === workerId);
    if (!worker) return null;

    const orders: WorkerOrderView[] = state.orders
      .filter((o) => o.assigned_worker_id === worker.id)
      .sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      )
      .map((o) => {
        const tradeName = o.trade_id
          ? state.trades.find((t) => t.id === o.trade_id)?.name ?? o.custom_trade_text ?? 'خدمة عامة'
          : o.custom_trade_text ?? 'خدمة عامة';
        return {
          id: o.id,
          order_code: o.order_code,
          service_name: tradeName,
          general_area: buildGeneralArea(
            state,
            o.governorate_id,
            o.district_id,
            o.custom_area_text
          ),
          preferred_time: o.preferred_time,
          scheduled_at_note: o.scheduled_at_note,
          is_emergency: o.is_emergency,
          worker_wage: o.worker_wage,
          status: o.status,
          worker_payout_status: o.worker_payout_status,
          payout_method: o.payout_method,
          payout_ref_number: o.payout_ref_number,
          payout_date: o.payout_date,
          transfer_fee_note: o.transfer_fee_note,
          cancellation_note: o.cancellation_note,
          worker_marked_done_at: o.worker_marked_done_at,
          created_at: o.created_at,
        };
      });

    const notifications = state.notifications
      .filter((n) => n.worker_id === worker.id)
      .sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );

    return {
      worker: {
        id: worker.id,
        auth_user_id: worker.auth_user_id,
        has_auth_account: Boolean(worker.auth_user_id),
        phone: worker.phone,
        full_name: worker.full_name,
        gender: worker.gender === 'female' ? 'female' : 'male',
        trade_ids: worker.trade_ids,
        trades_custom: worker.trades_custom,
        experience_years: worker.experience_years,
        governorate_id: worker.governorate_id,
        district_id: worker.district_id,
        custom_area_text: worker.custom_area_text,
        avatar_path: worker.avatar_path ?? null,
        bio: worker.bio ?? null,
        work_photo_paths: worker.work_photo_paths,
        status: worker.status,
        is_available_today: worker.is_available_today,
        profile_update_needs_review: worker.profile_update_needs_review,
        last_profile_update_at: worker.last_profile_update_at,
        completed_orders_count: worker.completed_orders_count,
        avg_rating: worker.avg_rating,
        created_at: worker.created_at,
      },
      orders,
      notifications,
    };
  },

  async adminUpdateWorkerProfile(
    workerId: string,
    patch: AdminUpdateWorkerProfileInput
  ): Promise<boolean> {
    const state = await loadState();
    const current = state.session?.profile;
    if (!current || current.role !== 'admin' || !current.is_active) {
      throw new Error('غير مصرح: هذه العملية للمدير النشط فقط.');
    }

    const worker = state.workers.find((w) => w.id === workerId);
    if (!worker) throw new Error('ملف مقدّم الخدمة غير موجود.');

    if (patch.is_available_today !== undefined) {
      worker.is_available_today = patch.is_available_today;
    }
    if (patch.trade_ids !== undefined) {
      worker.trade_ids = patch.trade_ids;
    }
    if (patch.trades_custom !== undefined) {
      worker.trades_custom = patch.trades_custom;
    }
    if (patch.avatar_path !== undefined) {
      worker.avatar_path = patch.avatar_path;
    }
    if (patch.bio !== undefined) {
      worker.bio = patch.bio ? patch.bio.trim().slice(0, MAX_WORKER_BIO_LENGTH) : null;
    }
    if (patch.work_photo_paths !== undefined) {
      worker.work_photo_paths = patch.work_photo_paths.slice(0, 6);
    }
    // التعديل يتم من قِبل الإدارة مباشرةً فلا يُفعَّل تنبيه «تحديثات للمراجعة» بلا داعٍ
    worker.profile_update_needs_review = patch.profile_update_needs_review ?? false;
    worker.last_profile_update_at = new Date().toISOString();

    await saveState(state);
    return true;
  },

  async changeOwnPasswordWithCurrent(
    currentPassword: string,
    newPassword: string
  ): Promise<void> {
    const state = await loadState();
    const current = state.session?.profile;
    if (!current) {
      throw new Error('يرجى تسجيل الدخول أولاً.');
    }
    if (!currentPassword) {
      throw new Error('يرجى إدخال كلمة المرور الحالية.');
    }
    if (!newPassword || newPassword.length < 6 || !newPassword.trim()) {
      throw new Error('كلمة المرور الجديدة يجب أن تكون 6 خانات على الأقل.');
    }
    if (!state.demoPasswords || typeof state.demoPasswords !== 'object') {
      state.demoPasswords = {
        [DEMO_AGENT_ID]: DEMO_AGENT_PREVIEW_PASS,
        [DEMO_WORKER_USER_ID]: DEMO_WORKER_PREVIEW_PASS,
      };
    }
    const stored = state.demoPasswords[current.id];
    if (stored && stored !== currentPassword) {
      throw new Error('كلمة المرور الحالية غير صحيحة.');
    }
    if (!stored) {
      throw new Error('لم تُضبط كلمة مرور محلية لهذا الحساب التجريبي بعد.');
    }
    state.demoPasswords[current.id] = newPassword;
    await saveState(state);
  },

  async listAllOrders(): Promise<OrderRecord[]> {
    const state = await loadState();
    return [...state.orders].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  },

  async adminUpdateOrder(
    orderId: string,
    patch: AdminOrderUpdateInput
  ): Promise<OrderRecord> {
    const state = await loadState();
    const order = state.orders.find((o) => o.id === orderId);
    if (!order) throw new Error('الطلب غير موجود.');

    const prevStatus = order.status;
    const prevWorkerId = order.assigned_worker_id;
    Object.assign(order, patch);

    if (order.status !== prevStatus) {
      const nowIso = new Date().toISOString();
      if (order.status === 'quoted' && !order.quoted_at) order.quoted_at = nowIso;
      if (order.status === 'payment_submitted' && !order.payment_submitted_at) {
        order.payment_submitted_at = nowIso;
      }
      if (order.status === 'confirmed' && !order.confirmed_at) order.confirmed_at = nowIso;
      if (order.status === 'pending_admin_review' && !order.worker_marked_done_at) {
        order.worker_marked_done_at = nowIso;
      }
      if (order.status === 'completed' && !order.completed_at) order.completed_at = nowIso;
      if (order.status === 'cancelled' && !order.cancelled_at) order.cancelled_at = nowIso;
    }

    if (
      prevStatus === 'completed' &&
      (order.status !== 'completed' || order.assigned_worker_id !== prevWorkerId) &&
      prevWorkerId
    ) {
      const prevWorker = state.workers.find((w) => w.id === prevWorkerId);
      if (prevWorker) {
        prevWorker.completed_orders_count = Math.max(
          0,
          prevWorker.completed_orders_count - 1
        );
      }
    }

    if (
      order.status === 'completed' &&
      (prevStatus !== 'completed' || order.assigned_worker_id !== prevWorkerId) &&
      order.assigned_worker_id
    ) {
      const nextWorker = state.workers.find((w) => w.id === order.assigned_worker_id);
      if (nextWorker) {
        nextWorker.completed_orders_count += 1;
      }
    }

    await saveState(state);
    return { ...order };
  },

  async listProfiles(): Promise<Profile[]> {
    const state = await loadState();
    return [...state.profiles]
      .map((p) => ({ ...p }))
      .sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
  },

  async adminManageUser(
    payload: AdminManageUserAction
  ): Promise<AdminManageUserResult> {
    const state = await loadState();
    if (!state.demoPasswords || typeof state.demoPasswords !== 'object') {
      state.demoPasswords = { [DEMO_AGENT_ID]: DEMO_AGENT_PREVIEW_PASS };
    }

    if (payload.action === 'create_account') {
      const fullName = payload.full_name?.trim() ?? '';
      if (fullName.length < 2) {
        return { ok: false, message: 'يرجى إدخال الاسم الكامل.' };
      }

      const normalizedPhone = payload.phone ? canonicalYemeniPhone(payload.phone) : '';
      const normalizedUser = payload.username ? normalizeUsername(payload.username) : null;
      const gender = payload.gender === 'female' ? 'female' : 'male';

      if (normalizedPhone && !isValidCanonicalYemeniPhone(normalizedPhone)) {
        return { ok: false, message: 'رقم الهاتف اليمني غير صالح.' };
      }
      if (normalizedUser && !isValidUsername(normalizedUser)) {
        return {
          ok: false,
          message:
            'اسم المستخدم يجب أن يكون 3 إلى 32 حرفاً إنجليزياً صغيراً أو أرقاماً أو (_ . -) بدون مسافات.',
        };
      }
      if (payload.role === 'agent' && !normalizedPhone && !normalizedUser) {
        return {
          ok: false,
          message: 'يجب إدخال رقم الهاتف أو اسم المستخدم على الأقل للمندوب.',
        };
      }
      if (
        normalizedUser &&
        state.profiles.some(
          (p) => p.username && normalizeUsername(p.username) === normalizedUser
        )
      ) {
        return { ok: false, message: 'اسم المستخدم مستخدم بالفعل لحساب آخر.' };
      }
      if (payload.password !== undefined && payload.password !== '') {
        if (payload.password.length < 6 || !payload.password.trim()) {
          return {
            ok: false,
            message: 'كلمة السر يجب أن تكون 6 خانات على الأقل.',
          };
        }
      }

      const id = createId();
      const email =
        payload.email?.trim().toLowerCase() ||
        (payload.role === 'worker'
          ? `w_${normalizedPhone}@workers.awn-app.ye`
          : `ag_${id.replace(/-/g, '').slice(0, 16)}@agents.awn-app.ye`);
      const now = new Date().toISOString();
      const initialPassword =
        payload.password && payload.password.length >= 6
          ? payload.password
          : generateTemporaryPassword();

      const newProfile: Profile = {
        id,
        full_name: fullName,
        phone: normalizedPhone,
        username: normalizedUser,
        avatar_path: null,
        gender,
        role: payload.role,
        is_active: true,
        created_at: now,
        updated_at: now,
      };
      state.profiles = [newProfile, ...state.profiles];
      state.demoPasswords[id] = initialPassword;

      if (payload.role === 'worker' && payload.worker_id) {
        const worker = state.workers.find((w) => w.id === payload.worker_id);
        if (worker) worker.auth_user_id = id;
      }

      await saveState(state);
      return {
        ok: true,
        user_id: id,
        email,
        username: normalizedUser,
        phone: normalizedPhone,
        temp_password: initialPassword,
        message: 'تم إنشاء حساب معاينة تجريبي (في الإنتاج يتم التنفيذ عبر Edge Function المحمية).',
      };
    }

    if (payload.action === 'update_agent') {
      const profile = state.profiles.find(
        (p) => p.id === payload.user_id && p.role === 'agent'
      );
      if (!profile) {
        return { ok: false, message: 'حساب المندوب غير موجود.' };
      }

      const fullName = payload.full_name?.trim() ?? '';
      if (fullName.length < 2) {
        return { ok: false, message: 'يرجى إدخال الاسم الكامل للمندوب.' };
      }

      const normalizedPhone = payload.phone ? canonicalYemeniPhone(payload.phone) : '';
      const normalizedUser = payload.username ? normalizeUsername(payload.username) : null;
      const gender = payload.gender === 'female' ? 'female' : 'male';

      if (normalizedPhone && !isValidCanonicalYemeniPhone(normalizedPhone)) {
        return { ok: false, message: 'رقم الهاتف اليمني غير صالح.' };
      }
      if (normalizedUser && !isValidUsername(normalizedUser)) {
        return {
          ok: false,
          message:
            'اسم المستخدم يجب أن يكون 3 إلى 32 حرفاً إنجليزياً صغيراً أو أرقاماً أو (_ . -) بدون مسافات.',
        };
      }
      if (!normalizedPhone && !normalizedUser) {
        return {
          ok: false,
          message: 'يجب توفر رقم الهاتف أو اسم المستخدم على الأقل للمندوب.',
        };
      }
      if (
        normalizedUser &&
        state.profiles.some(
          (p) =>
            p.id !== profile.id &&
            p.username &&
            normalizeUsername(p.username) === normalizedUser
        )
      ) {
        return { ok: false, message: 'اسم المستخدم مستخدم بالفعل لحساب آخر.' };
      }

      profile.full_name = fullName;
      profile.phone = normalizedPhone;
      profile.username = normalizedUser;
      profile.gender = gender;
      profile.updated_at = new Date().toISOString();

      if (state.session?.userId === profile.id) {
        state.session = { ...state.session, profile: { ...profile } };
        notifyAuth(state.session);
      }

      await saveState(state);
      return {
        ok: true,
        user_id: profile.id,
        username: normalizedUser,
        phone: normalizedPhone,
        message: 'تم تحديث بيانات المندوب محلياً (في الإنتاج تتم المزامنة مع Supabase Auth عبر Edge Function).',
      };
    }

    if (payload.action === 'set_password') {
      const profile = state.profiles.find((p) => p.id === payload.user_id);
      if (!profile) {
        return { ok: false, message: 'المستخدم غير موجود.' };
      }
      if (!payload.new_password || payload.new_password.length < 6 || !payload.new_password.trim()) {
        return { ok: false, message: 'كلمة السر الجديدة يجب أن تكون 6 خانات على الأقل.' };
      }
      state.demoPasswords[profile.id] = payload.new_password;
      await saveState(state);
      return {
        ok: true,
        user_id: profile.id,
        message: 'تم تعيين كلمة السر الجديدة محلياً (في الإنتاج يتم التنفيذ عبر Edge Function المحمية).',
      };
    }

    if (payload.action === 'reset_random_password') {
      const profile = state.profiles.find((p) => p.id === payload.user_id);
      if (!profile) {
        return { ok: false, message: 'المستخدم غير موجود.' };
      }
      const nextPass = generateTemporaryPassword();
      state.demoPasswords[profile.id] = nextPass;
      await saveState(state);
      return {
        ok: true,
        user_id: profile.id,
        temp_password: nextPass,
        message: 'تم توليد كلمة سر مؤقتة تجريبية.',
      };
    }

    if (payload.action === 'toggle_active') {
      const profile = state.profiles.find((p) => p.id === payload.user_id);
      if (!profile) {
        return { ok: false, message: 'المستخدم غير موجود.' };
      }
      profile.is_active = payload.is_active;
      profile.updated_at = new Date().toISOString();
      if (!profile.is_active && state.session?.userId === profile.id) {
        state.session = null;
        notifyAuth(null);
      }
      await saveState(state);
      return {
        ok: true,
        user_id: profile.id,
        is_active: profile.is_active,
        message: profile.is_active ? 'تم تفعيل الحساب.' : 'تم تعطيل الحساب.',
      };
    }

    return { ok: false, message: 'إجراء غير مدعوم.' };
  },

  async createNotification(params: {
    worker_id: string;
    order_id?: string | null;
    title: string;
    body: string;
  }): Promise<WorkerNotification> {
    const state = await loadState();
    const notif: WorkerNotification = {
      id: createId(),
      worker_id: params.worker_id,
      order_id: params.order_id ?? null,
      title: params.title.trim(),
      body: params.body.trim(),
      is_read: false,
      created_at: new Date().toISOString(),
    };
    state.notifications = [notif, ...state.notifications];
    await saveState(state);

    notificationListeners.get(params.worker_id)?.forEach((cb) => cb(notif));
    return notif;
  },

  async createNotificationsBulk(params: {
    worker_ids: string[];
    order_id?: string | null;
    title: string;
    body: string;
  }): Promise<number> {
    if (params.worker_ids.length === 0) return 0;
    const state = await loadState();
    const uniqueIds = Array.from(new Set(params.worker_ids));
    const nowIso = new Date().toISOString();
    const created: WorkerNotification[] = uniqueIds.map((workerId) => ({
      id: createId(),
      worker_id: workerId,
      order_id: params.order_id ?? null,
      title: params.title.trim(),
      body: params.body.trim(),
      is_read: false,
      created_at: nowIso,
    }));
    state.notifications = [...created, ...state.notifications];
    await saveState(state);
    created.forEach((n) => {
      notificationListeners.get(n.worker_id)?.forEach((cb) => cb(n));
    });
    return created.length;
  },

  async sendWorkerPush(_params: {
    worker_id: string;
    title: string;
    body: string;
    order_id?: string | null;
  }): Promise<{ ok: boolean; sent?: number; pruned?: number; message?: string }> {
    return {
      ok: true,
      sent: 0,
      pruned: 0,
      message: 'تم حفظ الإشعار داخل التطبيق (معاينة محلية).',
    };
  },

  async sendWorkersPushBatch(_params: {
    worker_ids: string[];
    title: string;
    body: string;
    order_id?: string | null;
  }): Promise<{ ok: boolean; sent?: number; total?: number; pruned?: number; message?: string }> {
    return {
      ok: true,
      sent: 0,
      total: 0,
      pruned: 0,
      message: 'تم حفظ الإشعارات داخل التطبيق (معاينة محلية).',
    };
  },

  async updateOwnPassword(_newPassword: string): Promise<void> {
    throw new Error('تغيير كلمة المرور متاح بعد ربط Supabase Auth.');
  },

  async upsertGovernorate(input: {
    id?: string;
    name: string;
    is_active: boolean;
    sort_order: number;
  }): Promise<Governorate> {
    const state = await loadState();
    const existing = input.id
      ? state.governorates.find((g) => g.id === input.id)
      : undefined;
    if (existing) {
      existing.name = input.name.trim();
      existing.is_active = input.is_active;
      existing.sort_order = input.sort_order;
      await saveState(state);
      return { ...existing };
    }
    const created: Governorate = {
      id: createId(),
      name: input.name.trim(),
      is_active: input.is_active,
      sort_order: input.sort_order,
    };
    state.governorates.push(created);
    await saveState(state);
    return { ...created };
  },

  async upsertDistrict(input: {
    id?: string;
    governorate_id: string;
    name: string;
    is_active: boolean;
    sort_order: number;
  }): Promise<District> {
    const state = await loadState();
    const existing = input.id
      ? state.districts.find((d) => d.id === input.id)
      : undefined;
    if (existing) {
      existing.governorate_id = input.governorate_id;
      existing.name = input.name.trim();
      existing.is_active = input.is_active;
      existing.sort_order = input.sort_order;
      await saveState(state);
      return { ...existing };
    }
    const created: District = {
      id: createId(),
      governorate_id: input.governorate_id,
      name: input.name.trim(),
      is_active: input.is_active,
      sort_order: input.sort_order,
    };
    state.districts.push(created);
    await saveState(state);
    return { ...created };
  },

  async upsertTradeCategory(input: {
    id?: string;
    name: string;
    icon_name?: string;
    is_active?: boolean;
    sort_order: number;
  }): Promise<TradeCategory> {
    const state = await loadState();
    const trimmedName = input.name.trim();
    const iconName = input.icon_name?.trim() || 'briefcase';
    const isActive = input.is_active !== false;
    const existing = input.id
      ? state.tradeCategories.find((c) => c.id === input.id)
      : undefined;
    if (existing) {
      existing.name = trimmedName;
      existing.icon_name = iconName;
      existing.is_active = isActive;
      existing.sort_order = input.sort_order;
      await saveState(state);
      return { ...existing };
    }
    const created: TradeCategory = {
      id: createId(),
      name: trimmedName,
      icon_name: iconName,
      is_active: isActive,
      sort_order: input.sort_order,
    };
    state.tradeCategories.push(created);
    await saveState(state);
    return { ...created };
  },

  async deleteTradeCategory(categoryId: string): Promise<void> {
    const state = await loadState();
    const catTrades = state.trades.filter((t) => t.category_id === categoryId);
    const activeCount = catTrades.filter((t) => t.is_active !== false).length;
    if (activeCount > 0) {
      throw new Error(
        `لا يمكن حذف الفئة لأنها تحتوي على ${activeCount} مهنة نشطة. انقل المهن أو أخفِها أولاً.`
      );
    }
    const tradeIdSet = new Set(catTrades.map((t) => t.id));
    const hasLinkedOrders = state.orders.some(
      (o) => o.trade_id && tradeIdSet.has(o.trade_id)
    );
    if (hasLinkedOrders) {
      throw new Error(
        'لا يمكن حذف الفئة لوجود طلبات سابقة مرتبطة بإحدى مهنها. يمكنك إخفاؤها بدلاً من حذفها.'
      );
    }
    state.trades = state.trades.filter((t) => t.category_id !== categoryId);
    state.tradeCategories = state.tradeCategories.filter((c) => c.id !== categoryId);
    await saveState(state);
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
    const state = await loadState();
    const cleanedKeywords = Array.isArray(input.search_keywords)
      ? Array.from(new Set(input.search_keywords.map((k) => k.trim()).filter(Boolean)))
      : undefined;
    const existing = input.id ? state.trades.find((t) => t.id === input.id) : undefined;
    if (existing) {
      existing.category_id = input.category_id;
      existing.name = input.name.trim();
      if (cleanedKeywords !== undefined) {
        existing.search_keywords = cleanedKeywords;
      }
      existing.is_featured = input.is_featured;
      existing.is_active = input.is_active;
      existing.sort_order = input.sort_order;
      await saveState(state);
      return { ...existing };
    }
    const created: Trade = {
      id: createId(),
      category_id: input.category_id,
      name: input.name.trim(),
      search_keywords: cleanedKeywords ?? [],
      is_featured: input.is_featured,
      is_active: input.is_active,
      sort_order: input.sort_order,
    };
    state.trades.push(created);
    await saveState(state);
    return { ...created };
  },

  // ---------------- Storage Signed URLs ----------------
  async getSignedFileUrl(
    _bucket: StorageBucketName,
    path: string,
    _expiresInSeconds?: number
  ): Promise<string | null> {
    if (!path) return null;
    if (path.startsWith('data:') || path.startsWith('http://') || path.startsWith('https://')) {
      return path;
    }
    const state = await loadState();
    return state.files[path] ?? null;
  },

  // ---------------- Demo Reset ----------------
  async resetAllDemoData(): Promise<void> {
    const fresh = buildInitialState();
    await saveState(fresh);
    notifyAuth(null);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('awn-settings-updated', { detail: fresh.settings })
      );
    }
  },
};
