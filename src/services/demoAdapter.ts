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
  WorkerOrderView,
  WorkerProfileMode,
  WorkerRecord,
  WorkerSelfUpdateInput,
  WorkerStatusV2,
  WorkerWarningRecord,
} from '../types';
import { normalizeArabic } from '../utils/arabicSearch';
import {
  canonicalYemeniPhone,
  isValidCanonicalYemeniPhone,
  isValidUsername,
  normalizeUsername,
} from '../utils/authIdentity';
import { checkChatMessageContent } from '../utils/chatFilter';
import { mergeUniqueFcmToken } from '../utils/fcmTokens';
import {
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
  MAX_WORKER_BIO_LENGTH,
} from '../utils/constants';
import { getWorkerBadge } from '../utils/workerBadges';
import { idbGet, idbSet } from './demoDb';
import {
  DEMO_ACCOUNT_DELETION_REQUESTS,
  DEMO_ADMIN_ID,
  DEMO_AGENT_ID,
  DEMO_BLOCKED_PHONES,
  DEMO_CHAT_VIOLATIONS,
  DEMO_DISTRICTS,
  DEMO_FILES,
  DEMO_GOVERNORATES,
  DEMO_INACTIVE_WORKER_USER_ID,
  DEMO_NOTIFICATIONS,
  DEMO_ORDER_MESSAGES,
  DEMO_ORDERS,
  DEMO_PROFILES,
  DEMO_SETTINGS,
  DEMO_TRADE_CATEGORIES,
  DEMO_TRADES,
  DEMO_WORKER_USER_ID,
  DEMO_WORKER_WARNINGS,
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
  workerWarnings: WorkerWarningRecord[];
  orderMessages: OrderMessageRecord[];
  chatViolations: ChatViolationRecord[];
  blockedPhones: BlockedPhoneRecord[];
  accountDeletionRequests: AccountDeletionRequestRecord[];
  files: Record<string, string>;
  session: AuthSession | null;
}

const DEMO_STATE_KEY = 'state_v2';
const CURRENT_DEMO_SCHEMA_VERSION = 5;
const DEMO_INACTIVE_ACCOUNT_MSG = 'هذا الحساب موقوف حالياً، يرجى التواصل مع إدارة عون.';
const DEMO_AGENT_PREVIEW_PASS = 'demo1234';
const DEMO_WORKER_PREVIEW_PASS = 'worker1234';

type AuthListener = (session: AuthSession | null) => void;
type NotificationListener = (notification: WorkerNotification) => void;
type WorkerProfileListener = (worker: Partial<WorkerRecord>) => void;

const authListeners = new Set<AuthListener>();
const notificationListeners = new Map<string, Set<NotificationListener>>();
const workerProfileListeners = new Map<string, Set<WorkerProfileListener>>();

function emitWorkerProfileUpdate(worker: WorkerRecord): void {
  workerProfileListeners.get(worker.id)?.forEach((cb) => cb({ ...worker }));
}

function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `demo-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
}

function generateEmployeeCode(workers: WorkerRecord[]): string {
  const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  const existing = new Set(
    workers.map((w) => w.employee_code?.toUpperCase()).filter(Boolean)
  );
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const bytes = new Uint8Array(6);
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < 6; i += 1) bytes[i] = Math.floor(Math.random() * 256);
    }
    const suffix = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
    const candidate = `EMP-${suffix}`;
    if (!existing.has(candidate)) return candidate;
  }
  return `EMP-${Date.now().toString(36).slice(-6).toUpperCase()}`;
}

function buildInitialState(): DemoDatabaseState {
  return {
    schemaVersion: CURRENT_DEMO_SCHEMA_VERSION,
    profiles: structuredClone(DEMO_PROFILES),
    demoPasswords: {
      [DEMO_AGENT_ID]: DEMO_AGENT_PREVIEW_PASS,
      [DEMO_WORKER_USER_ID]: DEMO_WORKER_PREVIEW_PASS,
      [DEMO_INACTIVE_WORKER_USER_ID]: DEMO_WORKER_PREVIEW_PASS,
    },
    governorates: structuredClone(DEMO_GOVERNORATES),
    districts: structuredClone(DEMO_DISTRICTS),
    tradeCategories: structuredClone(DEMO_TRADE_CATEGORIES),
    trades: structuredClone(DEMO_TRADES),
    settings: structuredClone(DEMO_SETTINGS),
    workers: structuredClone(DEMO_WORKERS),
    orders: structuredClone(DEMO_ORDERS),
    notifications: structuredClone(DEMO_NOTIFICATIONS),
    workerWarnings: structuredClone(DEMO_WORKER_WARNINGS),
    orderMessages: structuredClone(DEMO_ORDER_MESSAGES),
    chatViolations: structuredClone(DEMO_CHAT_VIOLATIONS),
    blockedPhones: structuredClone(DEMO_BLOCKED_PHONES),
    accountDeletionRequests: structuredClone(DEMO_ACCOUNT_DELETION_REQUESTS),
    files: { ...DEMO_FILES },
    session: null,
  };
}

function migrateDemoState(state: DemoDatabaseState): boolean {
  let changed = false;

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
    if (cat.is_remote_allowed === undefined) {
      cat.is_remote_allowed = seed?.is_remote_allowed ?? false;
      changed = true;
    }
  }

  for (const trade of state.trades) {
    const seed = seedTradeByNormName.get(normalizeArabic(trade.name));
    if (!Array.isArray(trade.search_keywords)) {
      trade.search_keywords = seed ? [...seed.search_keywords] : [];
      changed = true;
    } else if (
      trade.search_keywords.length === 0 &&
      seed &&
      seed.search_keywords.length > 0 &&
      (state.schemaVersion ?? 1) < CURRENT_DEMO_SCHEMA_VERSION
    ) {
      trade.search_keywords = [...seed.search_keywords];
      changed = true;
    }
    if (trade.is_remote_allowed === undefined) {
      trade.is_remote_allowed = seed?.is_remote_allowed ?? false;
      changed = true;
    }
    // إثراء مرادفات البحث لمهنة «مصوّر فيديو ومونتاج» في الفئة 5 دون تكرار
    if (normalizeArabic(trade.name) === normalizeArabic('مصوّر فيديو ومونتاج')) {
      const extra = ['مونتاج', 'مونتير', 'مونتير فيديو', 'تحرير فيديو'];
      const existing = new Set(trade.search_keywords.map((k) => normalizeArabic(k)));
      for (const kw of extra) {
        if (!existing.has(normalizeArabic(kw))) {
          trade.search_keywords.push(kw);
          existing.add(normalizeArabic(kw));
          changed = true;
        }
      }
    }
  }

  // تأمين إعدادات العمولات والولاء والخمول
  const s = state.settings;
  if (!s.customer_normal_commission_type) {
    s.customer_normal_commission_type = DEFAULT_CUSTOMER_NORMAL_COMMISSION_TYPE;
    changed = true;
  }
  if (s.customer_normal_commission_value === undefined) {
    s.customer_normal_commission_value = DEFAULT_CUSTOMER_NORMAL_COMMISSION_VALUE;
    changed = true;
  }
  if (!s.worker_no_dashboard_commission_type) {
    s.worker_no_dashboard_commission_type = DEFAULT_WORKER_NO_DASHBOARD_COMMISSION_TYPE;
    changed = true;
  }
  if (s.worker_no_dashboard_commission_value === undefined) {
    s.worker_no_dashboard_commission_value = DEFAULT_WORKER_NO_DASHBOARD_COMMISSION_VALUE;
    changed = true;
  }
  if (!s.customer_emergency_commission_type) {
    s.customer_emergency_commission_type = DEFAULT_CUSTOMER_EMERGENCY_COMMISSION_TYPE;
    changed = true;
  }
  if (s.customer_emergency_commission_value === undefined) {
    s.customer_emergency_commission_value = DEFAULT_CUSTOMER_EMERGENCY_COMMISSION_VALUE;
    changed = true;
  }
  if (!s.employee_commission_type) {
    s.employee_commission_type = DEFAULT_EMPLOYEE_COMMISSION_TYPE;
    changed = true;
  }
  if (s.employee_commission_value === undefined) {
    s.employee_commission_value = DEFAULT_EMPLOYEE_COMMISSION_VALUE;
    changed = true;
  }
  if (s.emergency_enabled === undefined) {
    s.emergency_enabled = true;
    changed = true;
  }
  if (s.loyalty_orders_threshold === undefined) {
    s.loyalty_orders_threshold = DEFAULT_LOYALTY_ORDERS_THRESHOLD;
    changed = true;
  }
  if (s.loyalty_discount_cap === undefined) {
    s.loyalty_discount_cap = DEFAULT_LOYALTY_DISCOUNT_CAP;
    changed = true;
  }
  if (s.inactivity_no_response_threshold === undefined) {
    s.inactivity_no_response_threshold = DEFAULT_INACTIVITY_NO_RESPONSE_THRESHOLD;
    changed = true;
  }
  if (!s.app_latest_version) {
    s.app_latest_version = DEFAULT_APP_LATEST_VERSION;
    changed = true;
  }
  if (s.app_latest_version_code === undefined) {
    s.app_latest_version_code = DEFAULT_APP_LATEST_VERSION_CODE;
    changed = true;
  }
  if (s.app_min_supported_version_code === undefined) {
    s.app_min_supported_version_code = DEFAULT_APP_MIN_SUPPORTED_VERSION_CODE;
    changed = true;
  }
  if (!s.app_update_mode) {
    s.app_update_mode = DEFAULT_APP_UPDATE_MODE;
    changed = true;
  }
  if (s.app_update_message === undefined) {
    s.app_update_message = null;
    changed = true;
  }
  if (!s.app_update_url) {
    s.app_update_url = DEFAULT_APK_DOWNLOAD_URL;
    changed = true;
  }
  if (!s.maintenance_mode) {
    s.maintenance_mode = DEFAULT_MAINTENANCE_MODE;
    changed = true;
  }
  if (s.maintenance_message === undefined) {
    s.maintenance_message = null;
    changed = true;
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
    if (!worker.worker_category) {
      worker.worker_category = 'craftsman';
      changed = true;
    }
    if (!worker.profile_mode) {
      worker.profile_mode =
        worker.auth_user_id && !worker.is_read_only_mode ? 'with_dashboard' : 'no_dashboard';
      changed = true;
    }
    if (worker.is_read_only_mode === undefined) {
      worker.is_read_only_mode = false;
      changed = true;
    }
    if (worker.accepts_emergency === undefined) {
      worker.accepts_emergency = false;
      changed = true;
    }
    if (!Array.isArray(worker.portfolio_pdf_paths)) {
      worker.portfolio_pdf_paths = [];
      changed = true;
    }
    if (!Array.isArray(worker.employee_skills)) {
      worker.employee_skills = [];
      changed = true;
    }
    if (!Array.isArray(worker.certificate_paths)) {
      worker.certificate_paths = [];
      changed = true;
    }
    if (!worker.employee_availability_status) {
      worker.employee_availability_status = 'available';
      changed = true;
    }
    if (worker.warnings_count === undefined) {
      worker.warnings_count = 0;
      changed = true;
    }
    if (worker.no_response_count === undefined) {
      worker.no_response_count = 0;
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
      [DEMO_INACTIVE_WORKER_USER_ID]: DEMO_WORKER_PREVIEW_PASS,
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
    if (!state.demoPasswords[DEMO_INACTIVE_WORKER_USER_ID]) {
      state.demoPasswords[DEMO_INACTIVE_WORKER_USER_ID] = DEMO_WORKER_PREVIEW_PASS;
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
    if (!order.order_type) {
      order.order_type = 'daily';
      changed = true;
    }
    if (!order.preferred_time_mode) {
      order.preferred_time_mode = 'preset';
      changed = true;
    }
    if (!Array.isArray(order.declined_worker_ids)) {
      order.declined_worker_ids = [];
      changed = true;
    }
  }

  if (!Array.isArray(state.workerWarnings)) {
    state.workerWarnings = structuredClone(DEMO_WORKER_WARNINGS);
    changed = true;
  }
  if (!Array.isArray(state.orderMessages)) {
    state.orderMessages = structuredClone(DEMO_ORDER_MESSAGES);
    changed = true;
  }
  if (!Array.isArray(state.chatViolations)) {
    state.chatViolations = structuredClone(DEMO_CHAT_VIOLATIONS);
    changed = true;
  }
  if (!Array.isArray(state.blockedPhones)) {
    state.blockedPhones = structuredClone(DEMO_BLOCKED_PHONES);
    changed = true;
  }
  if (!Array.isArray(state.accountDeletionRequests)) {
    state.accountDeletionRequests = structuredClone(DEMO_ACCOUNT_DELETION_REQUESTS);
    changed = true;
  }

  // ترقية لمرة واحدة للفئات الجديدة والمهن وعينات v6.1 دون مساس بتعديلات الإدارة اللاحقة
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

    for (const seedProfile of DEMO_PROFILES) {
      if (!state.profiles.some((p) => p.id === seedProfile.id)) {
        state.profiles.push(structuredClone(seedProfile));
      }
    }

    for (const seedWorker of DEMO_WORKERS) {
      if (!state.workers.some((w) => w.id === seedWorker.id)) {
        state.workers.push(structuredClone(seedWorker));
      }
    }

    for (const seedOrder of DEMO_ORDERS) {
      if (!state.orders.some((o) => o.id === seedOrder.id)) {
        state.orders.push(structuredClone(seedOrder));
      }
    }

    for (const [k, v] of Object.entries(DEMO_FILES)) {
      if (!state.files[k]) state.files[k] = v;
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
  const tokenMatch = order.tracking_token.trim() === cleanToken;
  if (!codeMatch || !tokenMatch) return false;
  if (!phone.trim()) return true;
  return canonicalYemeniPhone(order.customer_phone) === canonicalYemeniPhone(phone);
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

function buildWorkerDashboardPayload(
  state: DemoDatabaseState,
  worker: WorkerRecord,
  isAdminPreview: boolean
): WorkerDashboardData {
  const orders: WorkerOrderView[] = state.orders
    .filter(
      (o) =>
        o.assigned_worker_id === worker.id &&
        !(o.declined_worker_ids ?? []).includes(worker.id)
    )
    .sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    )
    .map((o) => {
      const tradeName = o.trade_id
        ? state.trades.find((t) => t.id === o.trade_id)?.name ?? o.custom_trade_text ?? 'خدمة عامة'
        : o.custom_trade_text ?? 'خدمة عامة';
      const canSeeGps =
        Boolean(o.show_gps_to_worker) &&
        (o.status === 'confirmed' || o.status === 'on_the_way' || o.status === 'arrived');
      const unreadMessagesCount =
        o.order_type !== 'employee'
          ? state.orderMessages.filter(
              (m) =>
                m.order_id === o.id &&
                !m.is_read_by_worker &&
                m.sender_role !== 'worker'
            ).length
          : 0;

      return {
        id: o.id,
        order_code: o.order_code,
        order_type: o.order_type ?? 'daily',
        service_name: tradeName,
        general_area: buildGeneralArea(
          state,
          o.governorate_id,
          o.district_id,
          o.custom_area_text
        ),
        preferred_time: o.preferred_time,
        preferred_time_mode: o.preferred_time_mode ?? 'preset',
        preferred_date: o.preferred_date ?? null,
        preferred_time_manual: o.preferred_time_manual ?? null,
        preferred_time_note: o.preferred_time_note ?? null,
        is_remote_service: Boolean(o.is_remote_service),
        scheduled_at_note: o.scheduled_at_note,
        proposed_worker_schedule: o.proposed_worker_schedule ?? null,
        is_emergency: o.is_emergency,
        details: o.status === 'awaiting_worker_quote' ? o.details : null,
        trade_extra_answers:
          o.status === 'awaiting_worker_quote' ? o.trade_extra_answers : null,
        customer_budget_estimate:
          o.status === 'awaiting_worker_quote'
            ? o.customer_budget_estimate ?? null
            : null,
        worker_wage: o.worker_wage,
        worker_commission_snapshot: o.worker_commission_snapshot ?? null,
        emergency_speed_bonus: o.emergency_speed_bonus ?? 0,
        warning_deduction_amount: o.warning_deduction_amount ?? 0,
        transfer_fee_amount: o.transfer_fee_amount ?? 0,
        status: o.status,
        worker_payout_status: o.worker_payout_status,
        payout_method: o.payout_method,
        payout_ref_number: o.payout_ref_number,
        payout_date: o.payout_date,
        transfer_fee_note: o.transfer_fee_note,
        cancellation_note: o.cancellation_note,
        worker_marked_done_at: o.worker_marked_done_at,
        show_gps_to_worker: Boolean(o.show_gps_to_worker),
        customer_lat: canSeeGps ? o.customer_lat ?? null : null,
        customer_lng: canSeeGps ? o.customer_lng ?? null : null,
        unread_messages_count: unreadMessagesCount,
        created_at: o.created_at,
      };
    });

  const notifications = state.notifications
    .filter((n) => n.worker_id === worker.id)
    .sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );

  const warnings: WorkerWarningRecord[] = state.workerWarnings
    .filter((w) => w.worker_id === worker.id)
    .sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    )
    .map((w) => ({
      id: w.id,
      worker_id: w.worker_id,
      order_id: w.order_id,
      reason: w.reason,
      deduction_amount: w.deduction_amount,
      is_active: w.is_active,
      created_at: w.created_at,
      resolved_at: w.resolved_at,
    }));

  const badgeMeta = getWorkerBadge({
    status: worker.status,
    completedOrdersCount: worker.completed_orders_count,
    avgRating: worker.avg_rating,
  });

  return {
    worker: {
      id: worker.id,
      ...(isAdminPreview
        ? {
            auth_user_id: worker.auth_user_id,
            has_auth_account: Boolean(worker.auth_user_id),
            phone: worker.phone,
          }
        : {}),
      full_name: worker.full_name,
      gender: worker.gender === 'female' ? 'female' : 'male',
      worker_category: worker.worker_category ?? 'craftsman',
      profile_mode:
        worker.profile_mode ?? (worker.auth_user_id ? 'with_dashboard' : 'no_dashboard'),
      is_read_only_mode: Boolean(worker.is_read_only_mode),
      trade_ids: worker.trade_ids,
      trades_custom: worker.trades_custom,
      experience_years: worker.experience_years,
      governorate_id: worker.governorate_id,
      district_id: worker.district_id,
      custom_area_text: worker.custom_area_text,
      avatar_path: worker.avatar_path ?? null,
      bio: worker.bio ?? null,
      work_photo_paths: worker.work_photo_paths,
      portfolio_pdf_paths: worker.portfolio_pdf_paths ?? [],
      weekly_availability: worker.weekly_availability ?? null,
      accepts_emergency: Boolean(worker.accepts_emergency),
      employee_code: worker.employee_code ?? null,
      job_title: worker.job_title ?? null,
      specialization: worker.specialization ?? null,
      education_degree: worker.education_degree ?? null,
      education_institution: worker.education_institution ?? null,
      expected_salary: worker.expected_salary ?? null,
      work_schedule_type: worker.work_schedule_type ?? null,
      employee_skills: worker.employee_skills ?? [],
      cv_path: worker.cv_path ?? null,
      cv_mode: worker.cv_mode ?? (worker.cv_path ? 'pdf' : worker.cv_statement ? 'form' : 'pdf'),
      cv_statement: worker.cv_statement ?? null,
      has_cv_pdf: Boolean(worker.cv_path),
      certificate_paths: worker.certificate_paths ?? [],
      employee_availability_status: worker.employee_availability_status ?? 'available',
      status: worker.status,
      is_available_today: worker.is_available_today,
      profile_update_needs_review: worker.profile_update_needs_review,
      last_profile_update_at: worker.last_profile_update_at,
      completed_orders_count: worker.completed_orders_count,
      avg_rating: worker.avg_rating,
      warnings_count: worker.warnings_count ?? 0,
      no_response_count: worker.no_response_count ?? 0,
      reactivation_requested_at: worker.reactivation_requested_at ?? null,
      badge: badgeMeta ? { id: badgeMeta.id, label: badgeMeta.label } : null,
      created_at: worker.created_at,
    },
    orders,
    notifications,
    warnings,
  };
}

/**
 * Local IndexedDB-backed adapter used strictly when Supabase keys are not configured.
 * Provides full v6.1 preview functionality without risking QuotaExceededError or localStorage Base64 leaks.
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
        is_remote_allowed: Boolean(c.is_remote_allowed),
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
        is_remote_allowed: Boolean(t.is_remote_allowed),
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

  async getPublicEmployeesCatalog(): Promise<PublicEmployeeCatalogItem[]> {
    const state = await loadState();
    const govMap = new Map(state.governorates.map((g) => [g.id, g.name]));
    return state.workers
      .filter(
        (w) =>
          w.worker_category === 'employee' &&
          w.status === 'approved' &&
          (w.employee_availability_status ?? 'available') === 'available'
      )
      .sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      )
      .map((w) => ({
        id: w.id,
        employee_code: w.employee_code ?? null,
        gender: w.gender,
        job_title: w.job_title ?? null,
        specialization: w.specialization ?? null,
        experience_years: w.experience_years,
        education_degree: w.education_degree ?? null,
        education_institution: w.education_institution ?? null,
        expected_salary: w.expected_salary ?? null,
        work_schedule_type: w.work_schedule_type ?? null,
        employee_skills: w.employee_skills ?? [],
        employee_availability_status: w.employee_availability_status ?? 'available',
        governorate_name: govMap.get(w.governorate_id) ?? null,
      }));
  },

  // ---------------- Public / Customer Orders & RPCs ----------------
  async createOrder(input: CreateOrderV2Input): Promise<CreatedOrderReceipt> {
    const state = await loadState();
    const normPhone = canonicalYemeniPhone(input.customer_phone);

    if (
      state.blockedPhones.some(
        (b) => b.is_active && canonicalYemeniPhone(b.phone) === normPhone
      )
    ) {
      throw new Error(
        'عذراً، هذا الرقم محظور من إرسال طلبات جديدة. للاستفسار يرجى التواصل مع إدارة عون.'
      );
    }

    const orderSource =
      input.order_source === 'phone' ||
      input.order_source === 'whatsapp' ||
      input.order_source === 'admin'
        ? input.order_source
        : 'web';

    if (
      orderSource === 'web' &&
      (state.settings.maintenance_mode === 'pause_orders' ||
        state.settings.maintenance_mode === 'full')
    ) {
      throw new Error(
        state.settings.maintenance_message?.trim() || DEFAULT_PAUSE_ORDERS_MESSAGE
      );
    }

    if (orderSource === 'web' && input.is_emergency && state.settings.emergency_enabled === false) {
      throw new Error('خدمة الطوارئ متوقفة مؤقتاً في الوقت الحالي.');
    }

    const orderType = input.order_type === 'employee' ? 'employee' : 'daily';
    const trade = input.trade_id
      ? state.trades.find((t) => t.id === input.trade_id)
      : undefined;
    const isRemoteService =
      orderType === 'daily' ? Boolean(trade?.is_remote_allowed) : false;

    let assignedEmployeeId: string | null = null;
    if (orderType === 'employee' && input.assigned_worker_id) {
      const emp = state.workers.find(
        (w) =>
          w.id === input.assigned_worker_id &&
          w.worker_category === 'employee' &&
          w.status === 'approved'
      );
      if (emp) assignedEmployeeId = emp.id;
    }

    const photoPath = await storeDemoFile(
      state,
      'order-files',
      'orders',
      input.order_photo_file
    );

    const now = new Date().toISOString();
    const newOrder: OrderRecord = {
      id: createId(),
      order_code: generateNextOrderCode(state.orders),
      tracking_token: createId(),
      customer_name: input.customer_name.trim(),
      customer_phone: normPhone,
      governorate_id: input.governorate_id,
      district_id: input.district_id ?? null,
      custom_area_text: input.custom_area_text?.trim() || null,
      customer_address_notes: input.customer_address_notes.trim(),
      trade_id: input.trade_id ?? null,
      custom_trade_text: input.custom_trade_text?.trim() || null,
      details: input.details.trim(),
      trade_extra_answers: input.trade_extra_answers ?? null,
      preferred_time: input.preferred_time.trim(),
      preferred_time_mode: input.preferred_time_mode === 'manual' ? 'manual' : 'preset',
      preferred_date: input.preferred_date ?? null,
      preferred_time_manual: input.preferred_time_manual?.trim() || null,
      preferred_time_note: input.preferred_time_note?.trim() || null,
      is_remote_service: isRemoteService,
      customer_lat:
        isRemoteService || orderType === 'employee' ? null : input.customer_lat ?? null,
      customer_lng:
        isRemoteService || orderType === 'employee' ? null : input.customer_lng ?? null,
      show_gps_to_worker: false,
      customer_budget_estimate: input.customer_budget_estimate ?? null,
      preferred_worker_gender:
        input.preferred_worker_gender === 'male' || input.preferred_worker_gender === 'female'
          ? input.preferred_worker_gender
          : 'any',
      is_emergency: orderType === 'employee' ? false : Boolean(input.is_emergency),
      order_source:
        input.order_source === 'phone' ||
        input.order_source === 'whatsapp' ||
        input.order_source === 'admin'
          ? input.order_source
          : 'web',
      order_photo_path: photoPath,
      status: 'new',
      assigned_worker_id: assignedEmployeeId,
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
      order_type: orderType,
      preferred_worker_id:
        orderType === 'daily' && input.preferred_worker_id
          ? input.preferred_worker_id
          : null,
      declined_worker_ids: [],
      loyalty_discount_applied: false,
      loyalty_discount_amount: 0,
      emergency_speed_bonus: 0,
      warning_deduction_amount: 0,
      transfer_fee_amount: 0,
      company_name: input.company_name?.trim() || null,
      company_contact_person: input.company_contact_person?.trim() || null,
      requested_job_title: input.requested_job_title?.trim() || null,
      requested_specialization: input.requested_specialization?.trim() || null,
      requested_experience_years: input.requested_experience_years ?? null,
      requested_education: input.requested_education?.trim() || null,
      requested_work_schedule: input.requested_work_schedule ?? null,
      proposed_salary: input.proposed_salary ?? null,
      agreed_salary: null,
      work_location_text: input.work_location_text?.trim() || null,
      cv_unlocked_after_payment: false,
      no_refund_policy_accepted: Boolean(input.no_refund_policy_accepted),
      terms_accepted: Boolean(input.terms_accepted),
      privacy_accepted: Boolean(input.privacy_accepted),
      policy_accepted_at:
        input.terms_accepted && input.privacy_accepted ? now : null,
      created_at: now,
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
    if (!phone.trim()) return null;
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

    const isEmployeeOrder = order.order_type === 'employee';
    const isB2bUnlocked = Boolean(order.payment_verified && order.cv_unlocked_after_payment);

    const hasActiveOrderWarning = state.workerWarnings.some(
      (w) => w.order_id === order.id && w.is_active
    );
    const badgeMeta =
      !isEmployeeOrder && worker
        ? getWorkerBadge({
            status: worker.status,
            completedOrdersCount: worker.completed_orders_count,
            avgRating: worker.avg_rating,
            hasActiveOrderWarning,
          })
        : null;

    const unreadMessagesCount = !isEmployeeOrder
      ? state.orderMessages.filter(
          (m) =>
            m.order_id === order.id &&
            !m.is_read_by_customer &&
            m.sender_role !== 'customer'
        ).length
      : 0;

    return {
      order_code: order.order_code,
      order_type: order.order_type ?? 'daily',
      status: order.status,
      trade_id: order.trade_id,
      trade_name: tradeName,
      custom_trade_text: order.custom_trade_text,
      governorate_id: order.governorate_id,
      governorate_name: govName,
      district_id: order.district_id,
      district_name: distName,
      custom_area_text: order.custom_area_text,
      preferred_worker_id:
        (order.order_type ?? 'daily') === 'daily' &&
        order.status === 'completed' &&
        order.assigned_worker_id
          ? order.assigned_worker_id
          : null,
      preferred_time: order.preferred_time,
      preferred_time_mode: order.preferred_time_mode ?? 'preset',
      preferred_date: order.preferred_date ?? null,
      preferred_time_manual: order.preferred_time_manual ?? null,
      preferred_time_note: order.preferred_time_note ?? null,
      is_remote_service: Boolean(order.is_remote_service),
      preferred_worker_gender: order.preferred_worker_gender ?? 'any',
      is_emergency: order.is_emergency,
      final_price: order.final_price,
      scheduled_at_note: order.scheduled_at_note,
      proposed_worker_schedule: order.proposed_worker_schedule ?? null,
      disclaimer_accepted: order.disclaimer_accepted,
      payment_verified: order.payment_verified,
      payment_rejection_reason: order.payment_rejection_reason ?? null,
      payment_rejected_at: order.payment_rejected_at ?? null,
      loyalty_discount_applied: Boolean(order.loyalty_discount_applied),
      loyalty_discount_amount: order.loyalty_discount_amount ?? 0,
      worker_first_name:
        isEmployeeOrder && !isB2bUnlocked
          ? null
          : worker
            ? firstNameOnly(worker.full_name)
            : null,
      worker_general_area:
        isEmployeeOrder && !isB2bUnlocked
          ? null
          : worker
            ? buildGeneralArea(
                state,
                worker.governorate_id,
                worker.district_id,
                worker.custom_area_text
              )
            : null,
      worker_badge: badgeMeta ? { id: badgeMeta.id, label: badgeMeta.label } : null,
      unread_messages_count: unreadMessagesCount,
      company_name: order.company_name ?? null,
      requested_job_title: order.requested_job_title ?? null,
      requested_specialization: order.requested_specialization ?? null,
      requested_work_schedule: order.requested_work_schedule ?? null,
      agreed_salary: order.agreed_salary ?? null,
      work_location_text: order.work_location_text ?? null,
      cv_unlocked_after_payment: Boolean(order.cv_unlocked_after_payment),
      no_refund_policy_accepted: Boolean(order.no_refund_policy_accepted),
      cv_mode: isEmployeeOrder && worker ? (worker.cv_mode ?? 'pdf') : null,
      has_cv_pdf: Boolean(isEmployeeOrder && worker && worker.cv_path),
      cv_ready_for_delivery: isEmployeeOrder && isB2bUnlocked,
      employee_summary:
        isEmployeeOrder && worker
          ? {
              employee_code: worker.employee_code ?? null,
              job_title: worker.job_title ?? null,
              specialization: worker.specialization ?? null,
              experience_years: worker.experience_years,
              education_degree: worker.education_degree ?? null,
              education_institution: worker.education_institution ?? null,
              work_schedule_type: worker.work_schedule_type ?? null,
              employee_skills: worker.employee_skills ?? [],
              gender: worker.gender,
              cv_mode: worker.cv_mode ?? 'pdf',
              has_cv_pdf: Boolean(worker.cv_path),
              cv_statement: worker.cv_statement ?? null,
            }
          : null,
      employee_unlocked_profile:
        isEmployeeOrder && worker && isB2bUnlocked
          ? {
              full_name: worker.full_name,
              phone: worker.phone,
              general_area: buildGeneralArea(
                state,
                worker.governorate_id,
                worker.district_id,
                worker.custom_area_text
              ),
              cv_mode: worker.cv_mode ?? 'pdf',
              has_cv_pdf: Boolean(worker.cv_path),
              cv_statement: worker.cv_statement ?? null,
              cv_ready_for_delivery: true,
            }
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
    order.payment_verified = false;
    order.payment_rejection_reason = null;
    order.payment_rejected_at = null;
    order.status = 'payment_submitted';
    order.payment_submitted_at = new Date().toISOString();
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
    if (
      !order ||
      (order.status !== 'new' &&
        order.status !== 'awaiting_worker_quote' &&
        order.status !== 'worker_quoted' &&
        order.status !== 'quoted')
    ) {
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
      order.order_type === 'employee' ||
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
          (o) =>
            o.assigned_worker_id === worker.id &&
            o.order_type !== 'employee' &&
            o.customer_rating !== null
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

  async getOrderMessagesCustomer(
    orderCode: string,
    trackingToken: string,
    phone = ''
  ): Promise<OrderMessageRecord[]> {
    const state = await loadState();
    const order = state.orders.find((o) =>
      matchOrderAccess(o, orderCode, trackingToken, phone)
    );
    if (!order || order.order_type === 'employee') return [];

    let changed = false;
    for (const msg of state.orderMessages) {
      if (msg.order_id === order.id && msg.sender_role !== 'customer' && !msg.is_read_by_customer) {
        msg.is_read_by_customer = true;
        changed = true;
      }
    }
    if (changed) await saveState(state);

    return state.orderMessages
      .filter((m) => m.order_id === order.id)
      .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())
      .map(({ id, order_id, sender_role, body, created_at }) => ({
        id,
        order_id,
        sender_role,
        body,
        created_at,
      }));
  },

  async sendOrderMessageCustomer(
    orderCode: string,
    trackingToken: string,
    body: string,
    phone = ''
  ): Promise<SendOrderMessageResult> {
    const state = await loadState();
    const order = state.orders.find((o) =>
      matchOrderAccess(o, orderCode, trackingToken, phone)
    );
    if (!order) {
      return { ok: false, blocked: false, reason: 'الطلب غير موجود.' };
    }
    if (order.order_type === 'employee') {
      return { ok: false, blocked: false, reason: 'الدردشة غير متاحة لطلبات توظيف الشركات.' };
    }
    if (
      order.status !== 'confirmed' &&
      order.status !== 'on_the_way' &&
      order.status !== 'arrived' &&
      order.status !== 'pending_admin_review'
    ) {
      return { ok: false, blocked: false, reason: 'الدردشة متاحة فقط للطلبات المؤكدة الجارية.' };
    }

    const cleanBody = body.trim();
    if (cleanBody.length < 1 || cleanBody.length > 1000) {
      return { ok: false, blocked: false, reason: 'طول الرسالة يجب أن يكون بين 1 و 1000 حرف.' };
    }

    const filterRes = checkChatMessageContent(cleanBody);
    if (filterRes.blocked) {
      const violation: ChatViolationRecord = {
        id: createId(),
        order_id: order.id,
        sender_role: 'customer',
        sender_phone: order.customer_phone,
        sender_worker_id: null,
        attempted_body: cleanBody,
        violation_type: filterRes.violation_type ?? 'unknown',
        matched_reason: filterRes.matched_reason ?? 'محتوى مخالف',
        is_reviewed: false,
        reviewed_by: null,
        created_at: new Date().toISOString(),
      };
      state.chatViolations = [violation, ...state.chatViolations];
      await saveState(state);
      return {
        ok: false,
        blocked: true,
        violation_type: violation.violation_type,
        reason: violation.matched_reason,
        warning:
          'يُمنع تبادل أرقام الهواتف أو الروابط أو محاولة التواصل خارج تطبيق عون، وقد تم تسجيل هذه المحاولة.',
      };
    }

    const msg: OrderMessageRecord = {
      id: createId(),
      order_id: order.id,
      sender_role: 'customer',
      sender_profile_id: null,
      body: cleanBody,
      is_read_by_customer: true,
      is_read_by_worker: false,
      is_read_by_admin: false,
      created_at: new Date().toISOString(),
    };
    state.orderMessages = [...state.orderMessages, msg];
    await saveState(state);
    return {
      ok: true,
      blocked: false,
      message: {
        id: msg.id,
        order_id: msg.order_id,
        sender_role: msg.sender_role,
        body: msg.body,
        created_at: msg.created_at,
      },
    };
  },

  async submitAccountDeletionRequest(
    input: SubmitAccountDeletionInput
  ): Promise<SubmitAccountDeletionResult> {
    const state = await loadState();
    const normPhone = canonicalYemeniPhone(input.phone);
    if (!isValidCanonicalYemeniPhone(normPhone)) {
      throw new Error('يرجى إدخال رقم هاتف يمني صالح.');
    }
    const cleanName = input.full_name.trim();
    if (cleanName.length < 2) {
      throw new Error('يرجى إدخال الاسم الكامل.');
    }

    const currentUid = state.session?.userId ?? null;
    let worker: WorkerRecord | undefined = currentUid
      ? state.workers.find((w) => w.auth_user_id === currentUid)
      : undefined;
    if (!worker && input.requester_type === 'worker') {
      worker = state.workers.find(
        (w) => (input.worker_id && w.id === input.worker_id) || w.phone === normPhone
      );
    }

    const hasOpenOrders = worker
      ? state.orders.some(
          (o) =>
            o.assigned_worker_id === worker.id &&
            o.status !== 'completed' &&
            o.status !== 'cancelled'
        )
      : state.orders.some(
          (o) =>
            canonicalYemeniPhone(o.customer_phone) === normPhone &&
            o.status !== 'completed' &&
            o.status !== 'cancelled'
        );

    const hasUnpaidBalance = worker
      ? state.orders.some(
          (o) =>
            o.assigned_worker_id === worker.id &&
            (o.status === 'pending_admin_review' || o.status === 'completed') &&
            o.worker_payout_status === 'unpaid' &&
            (o.worker_wage ?? 0) > 0
        )
      : false;

    const record: AccountDeletionRequestRecord = {
      id: createId(),
      requester_type: input.requester_type,
      worker_id: worker?.id ?? null,
      full_name: cleanName,
      phone: normPhone,
      reason: input.reason?.trim() || null,
      has_open_orders_snapshot: hasOpenOrders,
      has_unpaid_balance_snapshot: hasUnpaidBalance,
      status: 'pending',
      admin_notes: null,
      requested_at: new Date().toISOString(),
      processed_at: null,
    };
    state.accountDeletionRequests = [record, ...state.accountDeletionRequests];
    await saveState(state);

    return {
      id: record.id,
      status: record.status,
      has_open_orders_snapshot: record.has_open_orders_snapshot,
      has_unpaid_balance_snapshot: record.has_unpaid_balance_snapshot,
      requested_at: record.requested_at,
    };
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

    const portfolioPdfPaths: string[] = [];
    for (const item of (input.portfolio_pdf_files ?? []).slice(0, 6)) {
      const path = await storeDemoFile(
        state,
        'worker-docs',
        uploadPrefix ? `${uploadPrefix}/portfolio-pdfs` : 'portfolio-pdfs',
        item
      );
      if (path) portfolioPdfPaths.push(path);
    }

    const cvPath = await storeDemoFile(
      state,
      'worker-docs',
      uploadPrefix ? `${uploadPrefix}/cv` : 'cv',
      input.cv_file
    );

    const certificatePaths: string[] = [];
    for (const item of (input.certificate_files ?? []).slice(0, 10)) {
      const path = await storeDemoFile(
        state,
        'worker-docs',
        uploadPrefix ? `${uploadPrefix}/certificates` : 'certificates',
        item
      );
      if (path) certificatePaths.push(path);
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

    const trimmedBio = isAgentRegistration
      ? null
      : input.bio?.trim().slice(0, MAX_WORKER_BIO_LENGTH) || null;
    const workerCategory = input.worker_category === 'employee' ? 'employee' : 'craftsman';
    const now = new Date().toISOString();

    const newWorker: WorkerRecord = {
      id: createId(),
      auth_user_id: linkedUserId,
      full_name: input.full_name.trim(),
      gender: input.gender === 'female' ? 'female' : 'male',
      worker_category: workerCategory,
      profile_mode:
        !isAgentRegistration && linkedUserId ? 'with_dashboard' : 'no_dashboard',
      is_read_only_mode: false,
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
      portfolio_pdf_paths: portfolioPdfPaths,
      weekly_availability: input.weekly_availability ?? null,
      accepts_emergency: Boolean(input.accepts_emergency),
      employee_code:
        workerCategory === 'employee' ? generateEmployeeCode(state.workers) : null,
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
      employee_availability_status: 'available',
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
      warnings_count: 0,
      no_response_count: 0,
      reactivation_requested_at: null,
      terms_accepted: Boolean(input.terms_accepted),
      privacy_accepted: Boolean(input.privacy_accepted),
      policy_accepted_at:
        input.terms_accepted && input.privacy_accepted ? now : null,
      fcm_tokens: [],
      created_at: now,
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
      inactive: 0,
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
      else if (w.status === 'inactive') stats.inactive = (stats.inactive ?? 0) + 1;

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
        worker_category: w.worker_category ?? 'craftsman',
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
    if (
      !input.id_front_file &&
      !input.id_back_file &&
      !input.cv_file &&
      !input.cv_statement &&
      (!input.certificate_files || input.certificate_files.length === 0)
    ) {
      throw new Error('يرجى رفع وثيقة أو ملف أو تحديث البيان الرقمي قبل الإرسال.');
    }

    const prefix = `agent-uploads/${current.id}`;
    const newFrontPath = input.id_front_file
      ? await storeDemoFile(state, 'worker-docs', `${prefix}/resubmit-front`, input.id_front_file)
      : null;
    const newBackPath =
      input.id_doc_type === 'national_id' && input.id_back_file
        ? await storeDemoFile(state, 'worker-docs', `${prefix}/resubmit-back`, input.id_back_file)
        : null;
    const newCvPath = input.cv_file
      ? await storeDemoFile(state, 'worker-docs', `${prefix}/cv`, input.cv_file)
      : null;

    const newCertPaths: string[] = [];
    for (const item of (input.certificate_files ?? []).slice(0, 10)) {
      const p = await storeDemoFile(state, 'worker-docs', `${prefix}/certificates`, item);
      if (p) newCertPaths.push(p);
    }

    if ((newCvPath || newCertPaths.length > 0) && worker.worker_category !== 'employee') {
      throw new Error('ملفات السيرة الذاتية والشهادات متاحة للموظف الرسمي فقط.');
    }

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
    if (newCvPath) worker.cv_path = newCvPath;
    if (input.cv_mode && worker.worker_category === 'employee') worker.cv_mode = input.cv_mode;
    if (input.cv_statement !== undefined && worker.worker_category === 'employee') {
      worker.cv_statement = input.cv_statement;
    }
    if (newCertPaths.length > 0) worker.certificate_paths = newCertPaths;
    worker.status = 'pending_review';
    worker.docs_resubmitted_at = resubmittedAt;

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

    return buildWorkerDashboardPayload(state, worker, false);
  },

  async updateWorkerOwnProfile(patch: WorkerSelfUpdateInput): Promise<boolean> {
    const state = await loadState();
    const current = state.session?.profile;
    if (!current) return false;

    const worker = state.workers.find((w) => w.auth_user_id === current.id);
    if (!worker) return false;
    if (worker.is_read_only_mode || worker.status === 'suspended') {
      throw new Error('الحساب في وضع القراءة فقط أو موقوف حالياً ولا يمكن تعديله.');
    }

    const changedProfile =
      patch.trade_ids !== undefined ||
      patch.trades_custom !== undefined ||
      patch.work_photo_paths !== undefined ||
      patch.portfolio_pdf_paths !== undefined ||
      patch.avatar_path !== undefined ||
      patch.bio !== undefined ||
      patch.cv_path !== undefined ||
      patch.certificate_paths !== undefined;

    if (patch.is_available_today !== undefined) {
      worker.is_available_today = patch.is_available_today;
    }
    if (patch.trade_ids !== undefined) worker.trade_ids = patch.trade_ids;
    if (patch.trades_custom !== undefined) worker.trades_custom = patch.trades_custom;
    if (patch.avatar_path !== undefined) worker.avatar_path = patch.avatar_path;
    if (patch.bio !== undefined) {
      worker.bio = patch.bio ? patch.bio.trim().slice(0, MAX_WORKER_BIO_LENGTH) : null;
    }
    if (patch.work_photo_paths !== undefined) {
      worker.work_photo_paths = patch.work_photo_paths.slice(0, 6);
    }
    if (patch.portfolio_pdf_paths !== undefined) {
      worker.portfolio_pdf_paths = patch.portfolio_pdf_paths.slice(0, 6);
    }
    if (patch.cv_path !== undefined) worker.cv_path = patch.cv_path;
    if (patch.certificate_paths !== undefined) {
      worker.certificate_paths = patch.certificate_paths.slice(0, 10);
    }
    if (patch.fcm_tokens !== undefined) worker.fcm_tokens = patch.fcm_tokens;
    if (changedProfile) {
      worker.profile_update_needs_review = true;
      worker.last_profile_update_at = new Date().toISOString();
    }

    await saveState(state);
    return true;
  },

  async saveWorkerFcmToken(token: string): Promise<string[]> {
    const cleanToken = token.trim();
    if (!cleanToken) {
      throw new Error('رمز الإشعارات المستلم فارغ.');
    }
    const state = await loadState();
    const current = state.session?.profile;
    if (!current) {
      throw new Error('انتهت جلسة الدخول؛ أعد تسجيل الدخول لحفظ رمز الإشعارات.');
    }
    const worker = state.workers.find((w) => w.auth_user_id === current.id);
    if (!worker) {
      throw new Error('لم يتم العثور على ملف مقدّم الخدمة المرتبط بالحساب.');
    }
    if (worker.is_read_only_mode || worker.status === 'suspended') {
      throw new Error('الحساب في وضع القراءة فقط أو موقوف حالياً ولا يمكن تعديله.');
    }

    worker.fcm_tokens = mergeUniqueFcmToken(worker.fcm_tokens, cleanToken);
    await saveState(state);
    return worker.fcm_tokens;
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

  async uploadWorkerPortfolioPdf(file: File | Blob | string): Promise<string> {
    const state = await loadState();
    const path = await storeDemoFile(state, 'worker-docs', 'portfolio-pdfs', file);
    await saveState(state);
    return path ?? '';
  },

  async uploadWorkerCv(file: File | Blob | string): Promise<string> {
    const state = await loadState();
    const path = await storeDemoFile(state, 'worker-docs', 'cv', file);
    await saveState(state);
    return path ?? '';
  },

  async uploadWorkerCertificate(file: File | Blob | string): Promise<string> {
    const state = await loadState();
    const path = await storeDemoFile(state, 'worker-docs', 'certificates', file);
    await saveState(state);
    return path ?? '';
  },

  async workerMarkOrderDone(orderId: string): Promise<boolean> {
    const state = await loadState();
    const current = state.session?.profile;
    if (!current) return false;

    const worker = state.workers.find((w) => w.auth_user_id === current.id);
    if (!worker || worker.is_read_only_mode || worker.status === 'suspended') {
      return false;
    }

    const order = state.orders.find(
      (o) =>
        o.id === orderId &&
        o.assigned_worker_id === worker.id &&
        o.order_type !== 'employee'
    );
    if (
      !order ||
      (order.status !== 'confirmed' &&
        order.status !== 'on_the_way' &&
        order.status !== 'arrived')
    ) {
      return false;
    }

    const nowIso = new Date().toISOString();
    order.status = 'pending_admin_review';
    order.worker_marked_done_at = order.worker_marked_done_at ?? nowIso;
    order.pending_admin_review_at = order.pending_admin_review_at ?? nowIso;
    await saveState(state);
    return true;
  },

  async workerSubmitQuote(
    orderId: string,
    workerWage: number,
    proposedSchedule?: string | null
  ): Promise<boolean> {
    const state = await loadState();
    const current = state.session?.profile;
    if (!current) return false;
    const worker = state.workers.find((w) => w.auth_user_id === current.id);
    if (
      !worker ||
      worker.status !== 'approved' ||
      worker.is_read_only_mode ||
      worker.profile_mode !== 'with_dashboard'
    ) {
      throw new Error('حسابك غير مفعّل أو في وضع القراءة فقط.');
    }
    if (!Number.isFinite(workerWage) || workerWage <= 0) {
      throw new Error('يرجى إدخال أجر صالح أكبر من صفر.');
    }
    const order = state.orders.find(
      (o) =>
        o.id === orderId &&
        o.assigned_worker_id === worker.id &&
        o.order_type !== 'employee' &&
        o.status === 'awaiting_worker_quote'
    );
    if (!order) return false;

    order.worker_wage = Math.round(workerWage);
    order.proposed_worker_schedule = proposedSchedule?.trim() || null;
    order.status = 'worker_quoted';
    order.worker_quoted_at = order.worker_quoted_at ?? new Date().toISOString();
    await saveState(state);
    return true;
  },

  async workerDeclineQuote(orderId: string, reason?: string | null): Promise<boolean> {
    const state = await loadState();
    const current = state.session?.profile;
    if (!current) return false;
    const worker = state.workers.find((w) => w.auth_user_id === current.id);
    if (!worker || worker.status !== 'approved' || worker.is_read_only_mode) {
      throw new Error('حسابك غير مفعّل أو في وضع القراءة فقط.');
    }
    const order = state.orders.find(
      (o) =>
        o.id === orderId &&
        o.assigned_worker_id === worker.id &&
        o.order_type !== 'employee' &&
        o.status === 'awaiting_worker_quote'
    );
    if (!order) return false;

    const declined = order.declined_worker_ids ?? [];
    if (!declined.includes(worker.id)) {
      order.declined_worker_ids = [...declined, worker.id];
    }
    order.worker_quote_decline_reason = reason?.trim() || null;
    order.assigned_worker_id = null;
    order.status = 'new';
    await saveState(state);
    return true;
  },

  async workerAdvanceOrderStep(
    orderId: string,
    nextStep: 'on_the_way' | 'arrived' | 'pending_admin_review'
  ): Promise<boolean> {
    const state = await loadState();
    const current = state.session?.profile;
    if (!current) return false;
    const worker = state.workers.find((w) => w.auth_user_id === current.id);
    if (!worker || worker.status !== 'approved' || worker.is_read_only_mode) {
      throw new Error('حسابك غير مفعّل أو في وضع القراءة فقط.');
    }
    const order = state.orders.find(
      (o) =>
        o.id === orderId &&
        o.assigned_worker_id === worker.id &&
        o.order_type !== 'employee'
    );
    if (!order) return false;

    const nowIso = new Date().toISOString();
    if (nextStep === 'on_the_way' && order.status === 'confirmed') {
      order.status = 'on_the_way';
      order.on_the_way_at = order.on_the_way_at ?? nowIso;
    } else if (nextStep === 'arrived' && order.status === 'on_the_way') {
      order.status = 'arrived';
      order.arrived_at = order.arrived_at ?? nowIso;
    } else if (
      nextStep === 'pending_admin_review' &&
      (order.status === 'arrived' ||
        (order.is_remote_service && order.status === 'confirmed'))
    ) {
      order.status = 'pending_admin_review';
      order.pending_admin_review_at = order.pending_admin_review_at ?? nowIso;
      order.worker_marked_done_at = order.worker_marked_done_at ?? nowIso;
    } else {
      return false;
    }

    await saveState(state);
    return true;
  },

  async workerRequestReactivation(): Promise<{
    ok: boolean;
    reactivation_requested_at: string;
  }> {
    const state = await loadState();
    const current = state.session?.profile;
    if (!current) throw new Error('يرجى تسجيل الدخول أولاً.');
    const worker = state.workers.find((w) => w.auth_user_id === current.id);
    if (!worker || worker.is_read_only_mode) {
      throw new Error('الحساب غير مؤهل لإرسال طلب إعادة التفعيل.');
    }
    if (worker.status !== 'inactive') {
      throw new Error('طلب إعادة التفعيل متاح للحسابات الخاملة فقط.');
    }
    const nowIso = new Date().toISOString();
    worker.reactivation_requested_at = nowIso;
    await saveState(state);
    return { ok: true, reactivation_requested_at: nowIso };
  },

  async workerUpdateAvailabilitySchedule(
    weeklyAvailability: WeeklyAvailability | null,
    acceptsEmergency: boolean
  ): Promise<boolean> {
    const state = await loadState();
    const current = state.session?.profile;
    if (!current) return false;
    const worker = state.workers.find((w) => w.auth_user_id === current.id);
    if (
      !worker ||
      worker.is_read_only_mode ||
      worker.status === 'suspended' ||
      worker.status === 'rejected'
    ) {
      throw new Error('لا يمكن تحديث التوفر لهذا الحساب حالياً.');
    }
    worker.weekly_availability = weeklyAvailability;
    worker.accepts_emergency = acceptsEmergency;
    await saveState(state);
    return true;
  },

  async workerUpdateEmployeeAvailability(
    status: EmployeeAvailabilityStatus
  ): Promise<boolean> {
    const state = await loadState();
    const current = state.session?.profile;
    if (!current) return false;
    const worker = state.workers.find((w) => w.auth_user_id === current.id);
    if (
      !worker ||
      worker.worker_category !== 'employee' ||
      worker.status !== 'approved' ||
      worker.is_read_only_mode
    ) {
      throw new Error('هذه العملية متاحة للموظف الرسمي المعتمد والنشط فقط.');
    }
    worker.employee_availability_status = status;
    await saveState(state);
    return true;
  },

  async workerUpdateEmployeeProfile(
    patch: Parameters<import('../types').DataAdapter['workerUpdateEmployeeProfile']>[0]
  ): Promise<boolean> {
    const state = await loadState();
    const current = state.session?.profile;
    if (!current) return false;
    const worker = state.workers.find((w) => w.auth_user_id === current.id);
    if (
      !worker ||
      worker.worker_category !== 'employee' ||
      worker.status === 'suspended' ||
      worker.status === 'rejected' ||
      worker.is_read_only_mode
    ) {
      throw new Error('هذه العملية متاحة للموظف الرسمي النشط فقط.');
    }
    if (patch.job_title !== undefined) worker.job_title = patch.job_title;
    if (patch.specialization !== undefined) worker.specialization = patch.specialization;
    if (patch.education_degree !== undefined) worker.education_degree = patch.education_degree;
    if (patch.education_institution !== undefined) {
      worker.education_institution = patch.education_institution;
    }
    if (patch.expected_salary !== undefined) worker.expected_salary = patch.expected_salary;
    if (patch.work_schedule_type !== undefined) {
      worker.work_schedule_type = patch.work_schedule_type;
    }
    if (patch.employee_skills !== undefined) worker.employee_skills = patch.employee_skills;
    if (patch.cv_mode !== undefined) worker.cv_mode = patch.cv_mode;
    if (patch.cv_statement !== undefined) worker.cv_statement = patch.cv_statement;
    if (patch.cv_path !== undefined) worker.cv_path = patch.cv_path;
    if (patch.certificate_paths !== undefined) worker.certificate_paths = patch.certificate_paths;
    worker.profile_update_needs_review = true;
    worker.last_profile_update_at = new Date().toISOString();
    await saveState(state);
    return true;
  },

  async getOrderMessagesWorker(orderId: string): Promise<OrderMessageRecord[]> {
    const state = await loadState();
    const current = state.session?.profile;
    if (!current) return [];
    const worker = state.workers.find((w) => w.auth_user_id === current.id);
    if (!worker || worker.is_read_only_mode || worker.status === 'suspended') {
      return [];
    }
    const order = state.orders.find(
      (o) =>
        o.id === orderId &&
        o.assigned_worker_id === worker.id &&
        o.order_type !== 'employee'
    );
    if (!order) return [];

    let changed = false;
    for (const msg of state.orderMessages) {
      if (msg.order_id === order.id && msg.sender_role !== 'worker' && !msg.is_read_by_worker) {
        msg.is_read_by_worker = true;
        changed = true;
      }
    }
    if (changed) await saveState(state);

    return state.orderMessages
      .filter((m) => m.order_id === order.id)
      .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())
      .map(({ id, order_id, sender_role, body, created_at }) => ({
        id,
        order_id,
        sender_role,
        body,
        created_at,
      }));
  },

  async sendOrderMessageWorker(
    orderId: string,
    body: string
  ): Promise<SendOrderMessageResult> {
    const state = await loadState();
    const current = state.session?.profile;
    if (!current) {
      return { ok: false, blocked: false, reason: 'يرجى تسجيل الدخول أولاً.' };
    }
    const worker = state.workers.find((w) => w.auth_user_id === current.id);
    if (!worker || worker.is_read_only_mode || worker.status === 'suspended') {
      return { ok: false, blocked: false, reason: 'حسابك في وضع القراءة فقط أو موقوف حالياً.' };
    }
    const order = state.orders.find(
      (o) => o.id === orderId && o.assigned_worker_id === worker.id
    );
    if (!order) {
      return { ok: false, blocked: false, reason: 'الطلب غير مسند لحسابك.' };
    }
    if (order.order_type === 'employee') {
      return { ok: false, blocked: false, reason: 'الدردشة غير متاحة لطلبات الشركات.' };
    }
    if (
      order.status !== 'confirmed' &&
      order.status !== 'on_the_way' &&
      order.status !== 'arrived' &&
      order.status !== 'pending_admin_review'
    ) {
      return { ok: false, blocked: false, reason: 'الدردشة متاحة فقط للطلبات المؤكدة الجارية.' };
    }

    const cleanBody = body.trim();
    if (cleanBody.length < 1 || cleanBody.length > 1000) {
      return { ok: false, blocked: false, reason: 'طول الرسالة يجب أن يكون بين 1 و 1000 حرف.' };
    }

    const filterRes = checkChatMessageContent(cleanBody);
    if (filterRes.blocked) {
      const violation: ChatViolationRecord = {
        id: createId(),
        order_id: order.id,
        sender_role: 'worker',
        sender_phone: worker.phone,
        sender_worker_id: worker.id,
        attempted_body: cleanBody,
        violation_type: filterRes.violation_type ?? 'unknown',
        matched_reason: filterRes.matched_reason ?? 'محتوى مخالف',
        is_reviewed: false,
        reviewed_by: null,
        created_at: new Date().toISOString(),
      };
      state.chatViolations = [violation, ...state.chatViolations];
      await saveState(state);
      return {
        ok: false,
        blocked: true,
        violation_type: violation.violation_type,
        reason: violation.matched_reason,
        warning:
          'يُمنع تبادل أرقام الهواتف أو الروابط أو محاولة التواصل خارج تطبيق عون، وقد تم تسجيل هذه المحاولة.',
      };
    }

    const msg: OrderMessageRecord = {
      id: createId(),
      order_id: order.id,
      sender_role: 'worker',
      sender_profile_id: current.id,
      body: cleanBody,
      is_read_by_customer: false,
      is_read_by_worker: true,
      is_read_by_admin: false,
      created_at: new Date().toISOString(),
    };
    state.orderMessages = [...state.orderMessages, msg];
    await saveState(state);
    return {
      ok: true,
      blocked: false,
      message: {
        id: msg.id,
        order_id: msg.order_id,
        sender_role: msg.sender_role,
        body: msg.body,
        created_at: msg.created_at,
      },
    };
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

  subscribeToWorkerProfile(
    workerId: string,
    onWorkerUpdate: WorkerProfileListener
  ): () => void {
    const existing = workerProfileListeners.get(workerId) ?? new Set<WorkerProfileListener>();
    existing.add(onWorkerUpdate);
    workerProfileListeners.set(workerId, existing);
    return () => {
      const set = workerProfileListeners.get(workerId);
      if (set) {
        set.delete(onWorkerUpdate);
        if (set.size === 0) workerProfileListeners.delete(workerId);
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
    emitWorkerProfileUpdate(worker);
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

    return buildWorkerDashboardPayload(state, worker, true);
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
    if (patch.accepts_emergency !== undefined) {
      worker.accepts_emergency = patch.accepts_emergency;
    }
    if (patch.weekly_availability !== undefined) {
      worker.weekly_availability = patch.weekly_availability;
    }
    if (patch.trade_ids !== undefined) worker.trade_ids = patch.trade_ids;
    if (patch.trades_custom !== undefined) worker.trades_custom = patch.trades_custom;
    if (patch.avatar_path !== undefined) worker.avatar_path = patch.avatar_path;
    if (patch.bio !== undefined) {
      worker.bio = patch.bio ? patch.bio.trim().slice(0, MAX_WORKER_BIO_LENGTH) : null;
    }
    if (patch.work_photo_paths !== undefined) {
      worker.work_photo_paths = patch.work_photo_paths.slice(0, 6);
    }
    if (patch.portfolio_pdf_paths !== undefined) {
      worker.portfolio_pdf_paths = patch.portfolio_pdf_paths.slice(0, 6);
    }
    if (patch.cv_path !== undefined) worker.cv_path = patch.cv_path;
    if (patch.certificate_paths !== undefined) {
      worker.certificate_paths = patch.certificate_paths.slice(0, 10);
    }
    if (patch.employee_availability_status !== undefined) {
      worker.employee_availability_status = patch.employee_availability_status;
    }
    worker.profile_update_needs_review = patch.profile_update_needs_review ?? false;
    worker.last_profile_update_at = new Date().toISOString();

    await saveState(state);
    return true;
  },

  async adminGetCandidateWorkers(orderId: string): Promise<CandidateWorkerView[]> {
    const state = await loadState();
    const order = state.orders.find((o) => o.id === orderId);
    if (!order) return [];

    const isEmpOrder = order.order_type === 'employee';
    const declinedSet = new Set(order.declined_worker_ids ?? []);

    const filtered = state.workers.filter((w) => {
      if (w.status !== 'approved') return false;
      if (isEmpOrder) {
        return (
          w.worker_category === 'employee' &&
          (w.employee_availability_status ?? 'available') === 'available'
        );
      }
      return (w.worker_category ?? 'craftsman') === 'craftsman';
    });

    const tradeScore = (w: WorkerRecord) =>
      order.trade_id && w.trade_ids.includes(order.trade_id) ? 1 : 0;

    const preferredActiveScore = (w: WorkerRecord) =>
      order.preferred_worker_id &&
      w.id === order.preferred_worker_id &&
      w.status === 'approved' &&
      w.is_available_today
        ? 1
        : 0;

    const locationScore = (w: WorkerRecord) => {
      if (order.is_remote_service || isEmpOrder) return 0;
      if (order.district_id && w.district_id === order.district_id) return 2;
      if (w.governorate_id === order.governorate_id) return 1;
      return 0;
    };

    return filtered
      .sort((a, b) => {
        const prefDiff = preferredActiveScore(b) - preferredActiveScore(a);
        if (prefDiff !== 0) return prefDiff;
        const tsDiff = tradeScore(b) - tradeScore(a);
        if (tsDiff !== 0) return tsDiff;
        const lsDiff = locationScore(b) - locationScore(a);
        if (lsDiff !== 0) return lsDiff;
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      })
      .map((w) => {
        const locLevel: CandidateWorkerView['location_match_level'] =
          order.is_remote_service
            ? 'remote'
            : order.district_id && w.district_id === order.district_id
              ? 'district'
              : w.governorate_id === order.governorate_id
                ? 'governorate'
                : 'other';
        return {
          id: w.id,
          full_name: w.full_name,
          gender: w.gender,
          phone: w.phone,
          worker_category: w.worker_category ?? 'craftsman',
          profile_mode:
            w.profile_mode ?? (w.auth_user_id ? 'with_dashboard' : 'no_dashboard'),
          is_available_today: w.is_available_today,
          accepts_emergency: Boolean(w.accepts_emergency),
          weekly_availability: w.weekly_availability ?? null,
          previously_declined: declinedSet.has(w.id),
          is_preferred_worker: Boolean(
            order.preferred_worker_id && w.id === order.preferred_worker_id
          ),
          worker_status: w.status,
          has_matching_trade: tradeScore(w) === 1,
          location_match_level: locLevel,
          completed_orders_count: w.completed_orders_count,
          avg_rating: w.avg_rating,
          warnings_count: w.warnings_count ?? 0,
          no_response_count: w.no_response_count ?? 0,
          employee_code: w.employee_code ?? null,
          job_title: w.job_title ?? null,
          specialization: w.specialization ?? null,
          expected_salary: w.expected_salary ?? null,
          work_schedule_type: w.work_schedule_type ?? null,
          employee_availability_status: w.employee_availability_status ?? 'available',
        };
      });
  },

  async adminGetCustomerLoyaltyStatus(
    customerPhone: string
  ): Promise<CustomerLoyaltyStatus> {
    const state = await loadState();
    const normPhone = canonicalYemeniPhone(customerPhone);
    const threshold =
      state.settings.loyalty_orders_threshold ?? DEFAULT_LOYALTY_ORDERS_THRESHOLD;
    const discountCap =
      state.settings.loyalty_discount_cap ?? DEFAULT_LOYALTY_DISCOUNT_CAP;

    if (!normPhone) {
      return {
        eligible: false,
        completed_since_last: 0,
        threshold,
        discount_cap: discountCap,
        locked_by_open_order_code: null,
      };
    }

    const customerDailyNormalOrders = state.orders.filter(
      (o) =>
        canonicalYemeniPhone(o.customer_phone) === normPhone &&
        (o.order_type ?? 'daily') === 'daily' &&
        !o.is_emergency
    );

    const loyaltyTimes = customerDailyNormalOrders
      .filter((o) => o.status === 'completed' && o.loyalty_discount_applied)
      .map((o) => new Date(o.completed_at ?? o.created_at).getTime());

    const lastLoyaltyMs = loyaltyTimes.length > 0 ? Math.max(...loyaltyTimes) : null;

    const completedSinceLast = customerDailyNormalOrders.filter((o) => {
      if (o.status !== 'completed' || !o.payment_verified) return false;
      if (lastLoyaltyMs === null) return true;
      return new Date(o.completed_at ?? o.created_at).getTime() > lastLoyaltyMs;
    }).length;

    const lockedOrder = state.orders.find(
      (o) =>
        canonicalYemeniPhone(o.customer_phone) === normPhone &&
        Boolean(o.loyalty_discount_applied) &&
        o.status !== 'completed' &&
        o.status !== 'cancelled'
    );

    return {
      eligible: completedSinceLast >= threshold && !lockedOrder,
      completed_since_last: completedSinceLast,
      threshold,
      discount_cap: discountCap,
      locked_by_open_order_code: lockedOrder?.order_code ?? null,
    };
  },

  async adminIncrementWorkerNoResponse(workerId: string): Promise<{
    id: string;
    no_response_count: number;
    status: WorkerStatusV2;
    threshold: number;
  }> {
    const state = await loadState();
    const worker = state.workers.find((w) => w.id === workerId);
    if (!worker) throw new Error('مقدّم الخدمة غير موجود.');
    const threshold =
      state.settings.inactivity_no_response_threshold ??
      DEFAULT_INACTIVITY_NO_RESPONSE_THRESHOLD;
    worker.no_response_count = (worker.no_response_count ?? 0) + 1;
    if (worker.no_response_count >= threshold && worker.status === 'approved') {
      worker.status = 'inactive';
    }
    await saveState(state);
    emitWorkerProfileUpdate(worker);
    return {
      id: worker.id,
      no_response_count: worker.no_response_count,
      status: worker.status,
      threshold,
    };
  },

  async adminResetWorkerNoResponse(workerId: string): Promise<{
    id: string;
    no_response_count: number;
    status: WorkerStatusV2;
  }> {
    const state = await loadState();
    const worker = state.workers.find((w) => w.id === workerId);
    if (!worker) throw new Error('مقدّم الخدمة غير موجود.');
    worker.no_response_count = 0;
    worker.reactivation_requested_at = null;
    if (worker.status === 'inactive') {
      worker.status = 'approved';
    }
    await saveState(state);
    emitWorkerProfileUpdate(worker);
    return {
      id: worker.id,
      no_response_count: worker.no_response_count,
      status: worker.status,
    };
  },

  async adminConvertWorkerProfileMode(
    workerId: string,
    newMode: WorkerProfileMode
  ): Promise<{ id: string; profile_mode: WorkerProfileMode; is_read_only_mode: boolean }> {
    const state = await loadState();
    const worker = state.workers.find((w) => w.id === workerId);
    if (!worker) throw new Error('مقدّم الخدمة غير موجود.');

    const hadDashboard =
      worker.profile_mode === 'with_dashboard' ||
      Boolean(worker.auth_user_id) ||
      Boolean(worker.is_read_only_mode);
    worker.profile_mode = newMode;
    worker.is_read_only_mode = newMode === 'no_dashboard' ? hadDashboard : false;
    await saveState(state);
    emitWorkerProfileUpdate(worker);
    return {
      id: worker.id,
      profile_mode: worker.profile_mode,
      is_read_only_mode: worker.is_read_only_mode,
    };
  },

  async adminListWorkerWarnings(workerId?: string): Promise<WorkerWarningRecord[]> {
    const state = await loadState();
    return state.workerWarnings
      .filter((w) => (workerId ? w.worker_id === workerId : true))
      .sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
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
    const state = await loadState();
    const worker = state.workers.find((w) => w.id === params.worker_id);
    if (!worker) throw new Error('مقدّم الخدمة غير موجود.');
    const cleanReason = params.reason.trim();
    if (!cleanReason) throw new Error('يرجى كتابة سبب الإنذار.');

    const warning: WorkerWarningRecord = {
      id: createId(),
      worker_id: worker.id,
      order_id: params.order_id ?? null,
      reason: cleanReason,
      deduction_amount: Math.max(0, Number(params.deduction_amount ?? 0)),
      is_active: true,
      created_by: state.session?.userId ?? DEMO_ADMIN_ID,
      created_at: new Date().toISOString(),
      resolved_at: null,
    };
    state.workerWarnings = [warning, ...state.workerWarnings];

    const activeCount = state.workerWarnings.filter(
      (w) => w.worker_id === worker.id && w.is_active
    ).length;
    worker.warnings_count = activeCount;
    if (activeCount >= 3) {
      worker.status = 'suspended';
    }

    await saveState(state);
    emitWorkerProfileUpdate(worker);
    return {
      warning,
      warnings_count: worker.warnings_count,
      worker_status: worker.status,
    };
  },

  async adminResolveWorkerWarning(warningId: string): Promise<{
    warning: WorkerWarningRecord;
    warnings_count: number;
    worker_status: WorkerStatusV2;
  }> {
    const state = await loadState();
    const warning = state.workerWarnings.find((w) => w.id === warningId);
    if (!warning) throw new Error('الإنذار غير موجود.');

    warning.is_active = false;
    warning.resolved_at = warning.resolved_at ?? new Date().toISOString();

    const worker = state.workers.find((w) => w.id === warning.worker_id);
    const activeCount = state.workerWarnings.filter(
      (w) => w.worker_id === warning.worker_id && w.is_active
    ).length;
    if (worker) {
      worker.warnings_count = activeCount;
      // التفعيل بعد الإيقاف قرار يدوي للإدارة فقط
    }

    await saveState(state);
    if (worker) emitWorkerProfileUpdate(worker);
    return {
      warning: { ...warning },
      warnings_count: worker?.warnings_count ?? activeCount,
      worker_status: worker?.status ?? 'suspended',
    };
  },

  async adminGetOrderMessages(orderId: string): Promise<OrderMessageRecord[]> {
    const state = await loadState();
    let changed = false;
    for (const msg of state.orderMessages) {
      if (msg.order_id === orderId && !msg.is_read_by_admin) {
        msg.is_read_by_admin = true;
        changed = true;
      }
    }
    if (changed) await saveState(state);

    return state.orderMessages
      .filter((m) => m.order_id === orderId)
      .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
  },

  async adminSendOrderMessage(
    orderId: string,
    body: string
  ): Promise<OrderMessageRecord> {
    const state = await loadState();
    const msg: OrderMessageRecord = {
      id: createId(),
      order_id: orderId,
      sender_role: 'admin',
      sender_profile_id: state.session?.userId ?? DEMO_ADMIN_ID,
      body: body.trim(),
      is_read_by_customer: false,
      is_read_by_worker: false,
      is_read_by_admin: true,
      created_at: new Date().toISOString(),
    };
    state.orderMessages = [...state.orderMessages, msg];
    await saveState(state);
    return msg;
  },

  async adminListChatViolations(): Promise<ChatViolationRecord[]> {
    const state = await loadState();
    return [...state.chatViolations].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  },

  async adminMarkChatViolationReviewed(violationId: string): Promise<void> {
    const state = await loadState();
    const item = state.chatViolations.find((v) => v.id === violationId);
    if (item) {
      item.is_reviewed = true;
      item.reviewed_by = state.session?.userId ?? DEMO_ADMIN_ID;
      await saveState(state);
    }
  },

  async adminListBlockedPhones(): Promise<BlockedPhoneRecord[]> {
    const state = await loadState();
    return [...state.blockedPhones].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  },

  async adminBlockPhone(params: {
    phone: string;
    reason: string;
    source_violation_id?: string | null;
  }): Promise<BlockedPhoneRecord> {
    const state = await loadState();
    const normPhone = canonicalYemeniPhone(params.phone);
    const existing = state.blockedPhones.find((b) => b.phone === normPhone);
    if (existing) {
      existing.reason = params.reason.trim();
      existing.source_violation_id = params.source_violation_id ?? existing.source_violation_id;
      existing.is_active = true;
      await saveState(state);
      return { ...existing };
    }
    const created: BlockedPhoneRecord = {
      phone: normPhone,
      reason: params.reason.trim(),
      source_violation_id: params.source_violation_id ?? null,
      blocked_by: state.session?.userId ?? DEMO_ADMIN_ID,
      is_active: true,
      created_at: new Date().toISOString(),
    };
    state.blockedPhones = [created, ...state.blockedPhones];
    await saveState(state);
    return { ...created };
  },

  async adminUnblockPhone(phone: string): Promise<void> {
    const state = await loadState();
    const normPhone = canonicalYemeniPhone(phone);
    const existing = state.blockedPhones.find((b) => b.phone === normPhone);
    if (existing) {
      existing.is_active = false;
      await saveState(state);
    }
  },

  async adminListAccountDeletionRequests(): Promise<AccountDeletionRequestRecord[]> {
    const state = await loadState();
    return [...state.accountDeletionRequests].sort(
      (a, b) =>
        new Date(b.requested_at).getTime() - new Date(a.requested_at).getTime()
    );
  },

  async adminUpdateAccountDeletionRequest(
    id: string,
    patch: { status: AccountDeletionStatus; admin_notes?: string | null }
  ): Promise<AccountDeletionRequestRecord> {
    const state = await loadState();
    const req = state.accountDeletionRequests.find((r) => r.id === id);
    if (!req) throw new Error('طلب حذف الحساب غير موجود.');
    req.status = patch.status;
    req.admin_notes = patch.admin_notes ?? null;
    req.processed_at =
      patch.status === 'completed' || patch.status === 'rejected'
        ? new Date().toISOString()
        : null;
    await saveState(state);
    return { ...req };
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
      if (order.status === 'awaiting_worker_quote' && !order.awaiting_worker_quote_at) {
        order.awaiting_worker_quote_at = nowIso;
      }
      if (order.status === 'worker_quoted' && !order.worker_quoted_at) {
        order.worker_quoted_at = nowIso;
      }
      if (order.status === 'quoted' && !order.quoted_at) order.quoted_at = nowIso;
      if (order.status === 'payment_submitted' && !order.payment_submitted_at) {
        order.payment_submitted_at = nowIso;
      }
      if (order.status === 'confirmed' && !order.confirmed_at) order.confirmed_at = nowIso;
      if (order.status === 'on_the_way' && !order.on_the_way_at) {
        order.on_the_way_at = nowIso;
      }
      if (order.status === 'arrived' && !order.arrived_at) order.arrived_at = nowIso;
      if (order.status === 'pending_admin_review') {
        if (!order.pending_admin_review_at) order.pending_admin_review_at = nowIso;
        if (!order.worker_marked_done_at) order.worker_marked_done_at = nowIso;
      }
      if (order.status === 'completed' && !order.completed_at) order.completed_at = nowIso;
      if (order.status === 'cancelled' && !order.cancelled_at) order.cancelled_at = nowIso;
    }

    const isDaily = (order.order_type ?? 'daily') === 'daily';
    if (
      isDaily &&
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
      isDaily &&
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
        if (worker) {
          worker.auth_user_id = id;
          worker.profile_mode = 'with_dashboard';
          worker.is_read_only_mode = false;
        }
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
    is_remote_allowed?: boolean;
    is_active?: boolean;
    sort_order: number;
  }): Promise<TradeCategory> {
    const state = await loadState();
    const trimmedName = input.name.trim();
    const iconName = input.icon_name?.trim() || 'briefcase';
    const isRemote = Boolean(input.is_remote_allowed);
    const isActive = input.is_active !== false;
    const existing = input.id
      ? state.tradeCategories.find((c) => c.id === input.id)
      : undefined;
    if (existing) {
      existing.name = trimmedName;
      existing.icon_name = iconName;
      existing.is_remote_allowed = isRemote;
      existing.is_active = isActive;
      existing.sort_order = input.sort_order;
      await saveState(state);
      return { ...existing };
    }
    const created: TradeCategory = {
      id: createId(),
      name: trimmedName,
      icon_name: iconName,
      is_remote_allowed: isRemote,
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
    is_remote_allowed?: boolean;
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
      if (input.is_remote_allowed !== undefined) {
        existing.is_remote_allowed = Boolean(input.is_remote_allowed);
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
      is_remote_allowed: Boolean(input.is_remote_allowed),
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
