import type {
  AdminManageUserAction,
  AdminManageUserResult,
  AdminOrderUpdateInput,
  AdminWorkerUpdateInput,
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
import { canonicalYemeniPhone } from '../utils/authIdentity';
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
  profiles: Profile[];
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
    profiles: structuredClone(DEMO_PROFILES),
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

let cachedState: DemoDatabaseState | null = null;

async function loadState(): Promise<DemoDatabaseState> {
  if (cachedState) return cachedState;
  const persisted = await idbGet<DemoDatabaseState>(DEMO_STATE_KEY);
  if (persisted && persisted.settings && Array.isArray(persisted.orders)) {
    cachedState = persisted;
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
  const maxNum = orders.reduce((max, order) => {
    const match = order.order_code.match(/AWN-(\d+)/);
    const num = match ? Number(match[1]) : 1000;
    return num > max ? num : max;
  }, 1000);
  return `AWN-${maxNum + 1}`;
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
  const codeMatch = order.order_code.trim().toUpperCase() === orderCode.trim().toUpperCase();
  const phoneMatch =
    canonicalYemeniPhone(order.customer_phone) === canonicalYemeniPhone(phone);
  if (!trackingToken || !trackingToken.trim()) {
    return codeMatch && phoneMatch;
  }
  const tokenMatch = order.tracking_token.trim() === trackingToken.trim();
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
    _identifier: string,
    _password: string,
    _roleHint?: UserRole
  ): Promise<AuthSession> {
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

  async getTradeCategories(): Promise<TradeCategory[]> {
    const state = await loadState();
    return [...state.tradeCategories].sort((a, b) => a.sort_order - b.sort_order);
  },

  async getTrades(categoryId?: string, includeInactive = false): Promise<Trade[]> {
    const state = await loadState();
    return state.trades
      .filter((t) => (categoryId ? t.category_id === categoryId : true))
      .filter((t) => includeInactive || t.is_active)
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
      tracking_token: order.tracking_token,
      status: order.status,
      trade_name: tradeName,
      custom_trade_text: order.custom_trade_text,
      governorate_name: govName,
      district_name: distName,
      custom_area_text: order.custom_area_text,
      preferred_time: order.preferred_time,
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
      (order.status !== 'confirmed' &&
        order.status !== 'pending_admin_review' &&
        order.status !== 'completed')
    ) {
      return false;
    }

    const safeRating = Math.min(5, Math.max(1, Math.round(rating)));
    order.customer_rating = safeRating;
    order.customer_feedback = feedback?.trim() || null;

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
  ): Promise<{ id: string; status: WorkerStatusV2 }> {
    const state = await loadState();
    const normalizedPhone = canonicalYemeniPhone(input.phone);
    if (state.workers.some((w) => w.phone === normalizedPhone)) {
      throw new Error('رقم الهاتف مسجل مسبقاً في النظام.');
    }

    const idFrontPath =
      (await storeDemoFile(state, 'worker-docs', 'id-front', input.id_front_file)) ??
      '';
    const idBackPath = await storeDemoFile(
      state,
      'worker-docs',
      'id-back',
      input.id_back_file
    );

    const workPhotoPaths: string[] = [];
    for (const item of input.work_photo_files ?? []) {
      const path = await storeDemoFile(state, 'worker-docs', 'work-photos', item);
      if (path) workPhotoPaths.push(path);
    }

    const activeAgent =
      state.session?.profile.role === 'agent' ? state.session.profile : null;

    let linkedUserId: string | null = null;
    if (input.password && input.password.trim().length >= 6 && !activeAgent) {
      linkedUserId = createId();
      const workerProfile: Profile = {
        id: linkedUserId,
        full_name: input.full_name.trim(),
        phone: normalizedPhone,
        role: 'worker',
        is_active: true,
        created_at: new Date().toISOString(),
      };
      state.profiles = [workerProfile, ...state.profiles];
    }

    const newWorker: WorkerRecord = {
      id: createId(),
      auth_user_id: linkedUserId,
      full_name: input.full_name.trim(),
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
      work_photo_paths: workPhotoPaths,
      // Always enforce pending_review on self/agent registration.
      status: 'pending_review',
      is_available_today: true,
      profile_update_needs_review: false,
      last_profile_update_at: null,
      registered_by_agent_id:
        input.registered_by_agent_id ?? activeAgent?.id ?? null,
      registered_by_agent_name:
        input.registered_by_agent_name ?? activeAgent?.full_name ?? null,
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
        return { id: newWorker.id, status: newWorker.status };
      }
    }

    await saveState(state);
    return { id: newWorker.id, status: newWorker.status };
  },

  async getAgentWorkersSummary(): Promise<AgentWorkerSummary[]> {
    const state = await loadState();
    const current = state.session?.profile;
    if (!current || (current.role !== 'agent' && current.role !== 'admin')) {
      return [];
    }

    return state.workers
      .filter((w) =>
        current.role === 'admin' ? true : w.registered_by_agent_id === current.id
      )
      .map((w) => ({
        id: w.id,
        full_name: w.full_name,
        trade_ids: w.trade_ids,
        trades_custom: w.trades_custom,
        governorate_id: w.governorate_id,
        district_id: w.district_id,
        custom_area_text: w.custom_area_text,
        status: w.status,
        created_at: w.created_at,
      }));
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
        trade_ids: worker.trade_ids,
        trades_custom: worker.trades_custom,
        experience_years: worker.experience_years,
        governorate_id: worker.governorate_id,
        district_id: worker.district_id,
        custom_area_text: worker.custom_area_text,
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

    const changedTradesOrPhotos =
      patch.trade_ids !== undefined ||
      patch.trades_custom !== undefined ||
      patch.work_photo_paths !== undefined;

    if (patch.is_available_today !== undefined) {
      worker.is_available_today = patch.is_available_today;
    }
    if (patch.trade_ids !== undefined) {
      worker.trade_ids = patch.trade_ids;
    }
    if (patch.trades_custom !== undefined) {
      worker.trades_custom = patch.trades_custom;
    }
    if (patch.work_photo_paths !== undefined) {
      worker.work_photo_paths = patch.work_photo_paths;
    }
    if (patch.fcm_tokens !== undefined) {
      worker.fcm_tokens = patch.fcm_tokens;
    }
    if (changedTradesOrPhotos) {
      worker.profile_update_needs_review = true;
      worker.last_profile_update_at = new Date().toISOString();
    }

    await saveState(state);
    return true;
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

    const wasCompleted = order.status === 'completed';
    Object.assign(order, patch);

    if (!wasCompleted && order.status === 'completed' && order.assigned_worker_id) {
      const worker = state.workers.find((w) => w.id === order.assigned_worker_id);
      if (worker) {
        worker.completed_orders_count += 1;
      }
    }

    await saveState(state);
    return { ...order };
  },

  async listProfiles(): Promise<Profile[]> {
    const state = await loadState();
    return [...state.profiles].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  },

  async adminManageUser(
    payload: AdminManageUserAction
  ): Promise<AdminManageUserResult> {
    const state = await loadState();

    if (payload.action === 'create_account') {
      const id = createId();
      const normalizedPhone = canonicalYemeniPhone(payload.phone);
      const email =
        payload.email?.trim().toLowerCase() ||
        (payload.role === 'worker'
          ? `w_${normalizedPhone}@workers.awn-app.ye`
          : `a_${normalizedPhone}@agents.awn-app.ye`);

      const newProfile: Profile = {
        id,
        full_name: payload.full_name.trim(),
        phone: normalizedPhone,
        role: payload.role,
        is_active: true,
        created_at: new Date().toISOString(),
      };
      state.profiles = [newProfile, ...state.profiles];

      if (payload.role === 'worker' && payload.worker_id) {
        const worker = state.workers.find((w) => w.id === payload.worker_id);
        if (worker) worker.auth_user_id = id;
      }

      await saveState(state);
      return {
        ok: true,
        user_id: id,
        email,
        temp_password: generateTemporaryPassword(),
        message: 'تم إنشاء حساب معاينة تجريبي (سيُربط بـ Edge Function بعد تفعيل Supabase).',
      };
    }

    if (payload.action === 'reset_random_password') {
      const profile = state.profiles.find((p) => p.id === payload.user_id);
      if (!profile) {
        return { ok: false, message: 'المستخدم غير موجود.' };
      }
      return {
        ok: true,
        user_id: profile.id,
        temp_password: generateTemporaryPassword(),
        message: 'تم توليد كلمة سر مؤقتة تجريبية.',
      };
    }

    if (payload.action === 'toggle_active') {
      const profile = state.profiles.find((p) => p.id === payload.user_id);
      if (!profile) {
        return { ok: false, message: 'المستخدم غير موجود.' };
      }
      profile.is_active = payload.is_active;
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

  async sendWorkerPush(_params: {
    worker_id: string;
    title: string;
    body: string;
    order_id?: string | null;
  }): Promise<{ ok: boolean; sent?: number; message?: string }> {
    return {
      ok: true,
      sent: 0,
      message: 'تم حفظ الإشعار داخل التطبيق (إرسال FCM الفعلي يتفعل بعد ربط Firebase و Supabase).',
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
    sort_order: number;
  }): Promise<TradeCategory> {
    const state = await loadState();
    const existing = input.id
      ? state.tradeCategories.find((c) => c.id === input.id)
      : undefined;
    if (existing) {
      existing.name = input.name.trim();
      existing.sort_order = input.sort_order;
      await saveState(state);
      return { ...existing };
    }
    const created: TradeCategory = {
      id: createId(),
      name: input.name.trim(),
      sort_order: input.sort_order,
    };
    state.tradeCategories.push(created);
    await saveState(state);
    return { ...created };
  },

  async upsertTrade(input: {
    id?: string;
    category_id: string;
    name: string;
    is_featured: boolean;
    is_active: boolean;
    sort_order: number;
  }): Promise<Trade> {
    const state = await loadState();
    const existing = input.id ? state.trades.find((t) => t.id === input.id) : undefined;
    if (existing) {
      existing.category_id = input.category_id;
      existing.name = input.name.trim();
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
