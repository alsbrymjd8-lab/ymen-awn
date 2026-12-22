// ============================================================================
// عون (Awn) v2.0 — Core Domain Types
// ============================================================================

export type UserRole = 'admin' | 'agent' | 'worker';

export interface Profile {
  id: string;
  full_name: string;
  phone: string;
  username?: string | null;
  avatar_path?: string | null;
  gender?: WorkerGender;
  role: UserRole;
  is_active: boolean;
  created_at: string;
  updated_at?: string;
}

export interface AuthSession {
  userId: string;
  email: string;
  profile: Profile;
  isDemoSession: boolean;
}

// ---------------- Reference Catalogs ----------------

export interface Governorate {
  id: string;
  name: string;
  is_active: boolean;
  sort_order: number;
}

export interface District {
  id: string;
  governorate_id: string;
  name: string;
  is_active: boolean;
  sort_order: number;
}

export type WorkerGender = 'male' | 'female';
export type PreferredWorkerGender = 'any' | 'male' | 'female';

export interface TradeCategory {
  id: string;
  name: string;
  icon_name: string;
  is_active: boolean;
  sort_order: number;
}

export interface Trade {
  id: string;
  category_id: string;
  name: string;
  search_keywords: string[];
  is_featured: boolean;
  is_active: boolean;
  sort_order: number;
}

// ---------------- Settings (singleton id=1) ----------------

export interface AppSettings {
  id: 1;
  whatsapp_number: string;
  call_phone: string;
  working_hours_text: string;
  emergency_hours_text: string;
  payment_wallet_name: string;
  payment_wallet_number: string;
  payment_wallet_holder: string;
  payment_instructions: string;
  emergency_note: string;
  apk_download_url: string;
  updated_at: string;
}

export type UpdateAppSettingsInput = Partial<Omit<AppSettings, 'id' | 'updated_at'>>;

// ---------------- Workers ----------------

export type WorkerIdDocType = 'national_id' | 'passport';

export type WorkerStatusV2 =
  | 'pending_review'
  | 'needs_docs'
  | 'approved'
  | 'rejected'
  | 'suspended';

export interface WorkerRecord {
  id: string;
  auth_user_id: string | null;
  full_name: string;
  gender: WorkerGender;
  trade_ids: string[];
  trades_custom: string[];
  experience_years: number;
  phone: string;
  alt_phones: string[];
  governorate_id: string;
  district_id: string | null;
  custom_area_text: string | null;
  exact_address_landmarks: string;
  home_origin: string;
  id_doc_type: WorkerIdDocType;
  id_front_path: string;
  id_back_path: string | null;
  avatar_path: string | null;
  bio: string | null;
  work_photo_paths: string[];
  status: WorkerStatusV2;
  /** سبب الرفض أو ملاحظة الوثائق الناقصة الظاهرة للمندوب فقط (منفصل تماماً عن admin_notes). */
  review_note: string | null;
  /** تاريخ آخر إعادة رفع للوثائق من قِبل المندوب. */
  docs_resubmitted_at: string | null;
  is_available_today: boolean;
  profile_update_needs_review: boolean;
  last_profile_update_at: string | null;
  registered_by_agent_id: string | null;
  registered_by_agent_name: string | null;
  admin_notes: string | null;
  completed_orders_count: number;
  avg_rating: number;
  fcm_tokens: string[];
  created_at: string;
}

/**
 * Restricted summary view exposed to agents for workers they registered
 * via safe RPC `get_agent_registered_workers`.
 * Explicitly excludes ID documents, phone numbers, alt phones, exact addresses, and admin_notes.
 */
export interface AgentWorkerSummary {
  id: string;
  full_name: string;
  gender: WorkerGender;
  trades: string[];
  area: string;
  id_doc_type: WorkerIdDocType;
  status: WorkerStatusV2;
  review_note: string | null;
  docs_resubmitted_at: string | null;
  created_at: string;
}

export interface AgentPortalStats {
  total: number;
  today: number;
  this_month: number;
  pending_review: number;
  needs_docs: number;
  approved: number;
  rejected: number;
  suspended: number;
}

export interface AgentRegisteredWorkersPayload {
  workers: AgentWorkerSummary[];
  stats: AgentPortalStats;
}

export interface AgentResubmitDocsInput {
  worker_id: string;
  id_doc_type: WorkerIdDocType;
  id_front_file?: File | Blob | string | null;
  id_back_file?: File | Blob | string | null;
}

export interface AgentResubmitDocsResult {
  ok: boolean;
  status: WorkerStatusV2;
  docs_resubmitted_at: string;
}

export interface RegisterWorkerV2Input {
  full_name: string;
  gender: WorkerGender;
  trade_ids: string[];
  trades_custom?: string[];
  experience_years: number;
  phone: string;
  alt_phones?: string[];
  governorate_id: string;
  district_id?: string | null;
  custom_area_text?: string | null;
  exact_address_landmarks: string;
  home_origin: string;
  id_doc_type: WorkerIdDocType;
  id_front_file?: File | Blob | string | null;
  id_back_file?: File | Blob | string | null;
  avatar_file?: File | Blob | string | null;
  bio?: string | null;
  work_photo_files?: Array<File | Blob | string>;
  password?: string;
  registered_by_agent_id?: string | null;
  registered_by_agent_name?: string | null;
}

export interface WorkerSelfUpdateInput {
  is_available_today?: boolean;
  trade_ids?: string[];
  trades_custom?: string[];
  avatar_path?: string | null;
  bio?: string | null;
  work_photo_paths?: string[];
  fcm_tokens?: string[];
}

export interface AdminWorkerUpdateInput {
  status?: WorkerStatusV2;
  review_note?: string | null;
  docs_resubmitted_at?: string | null;
  admin_notes?: string | null;
  profile_update_needs_review?: boolean;
  auth_user_id?: string | null;
  is_available_today?: boolean;
}

// ---------------- Orders ----------------

export type OrderStatusV2 =
  | 'new'
  | 'quoted'
  | 'payment_submitted'
  | 'confirmed'
  | 'pending_admin_review'
  | 'completed'
  | 'cancelled';

export type PayoutStatus = 'unpaid' | 'paid';
export type PayoutMethod = 'jaib' | 'other_wallet' | 'hawala';

export interface OrderRecord {
  id: string;
  order_code: string;
  tracking_token: string;
  customer_name: string;
  customer_phone: string;
  governorate_id: string;
  district_id: string | null;
  custom_area_text: string | null;
  customer_address_notes: string;
  trade_id: string | null;
  custom_trade_text: string | null;
  details: string;
  trade_extra_answers: Record<string, unknown> | null;
  preferred_time: string;
  preferred_worker_gender: PreferredWorkerGender;
  is_emergency: boolean;
  order_photo_path: string | null;
  status: OrderStatusV2;
  assigned_worker_id: string | null;
  worker_wage: number | null;
  commission_amount: number | null;
  final_price: number | null;
  scheduled_at_note: string | null;
  disclaimer_accepted: boolean;
  payment_receipt_path: string | null;
  payment_verified: boolean;
  quoted_at?: string | null;
  payment_submitted_at?: string | null;
  confirmed_at?: string | null;
  worker_marked_done_at: string | null;
  completed_at?: string | null;
  cancelled_at?: string | null;
  customer_confirmed_at?: string | null;
  rated_at?: string | null;
  customer_rating: number | null;
  customer_feedback: string | null;
  cancellation_fee: number | null;
  refund_amount: number | null;
  cancellation_note: string | null;
  worker_payout_status: PayoutStatus;
  payout_method: PayoutMethod | null;
  payout_ref_number: string | null;
  transfer_fee_note: string | null;
  payout_date: string | null;
  admin_notes: string | null;
  created_at: string;
}

export interface CreateOrderV2Input {
  customer_name: string;
  customer_phone: string;
  governorate_id: string;
  district_id?: string | null;
  custom_area_text?: string | null;
  customer_address_notes: string;
  trade_id?: string | null;
  custom_trade_text?: string | null;
  details: string;
  trade_extra_answers?: Record<string, unknown> | null;
  preferred_time: string;
  preferred_worker_gender?: PreferredWorkerGender;
  is_emergency?: boolean;
  order_photo_file?: File | Blob | string | null;
}

export interface CreatedOrderReceipt {
  id: string;
  order_code: string;
  tracking_token: string;
  status: OrderStatusV2;
  created_at: string;
}

/**
 * Customer-facing tracking payload returned by RPC `get_order_for_customer`.
 * Contains no worker phone number, no exact location, and no internal commission breakdown.
 */
export interface CustomerOrderTrackingView {
  order_code: string;
  status: OrderStatusV2;
  trade_name: string | null;
  custom_trade_text: string | null;
  governorate_name: string | null;
  district_name: string | null;
  custom_area_text: string | null;
  preferred_time: string;
  preferred_worker_gender: PreferredWorkerGender;
  is_emergency: boolean;
  final_price: number | null;
  scheduled_at_note: string | null;
  disclaimer_accepted: boolean;
  payment_verified: boolean;
  worker_first_name: string | null;
  worker_general_area: string | null;
  customer_rating: number | null;
  customer_feedback: string | null;
  customer_confirmed_at?: string | null;
  rated_at?: string | null;
  cancellation_fee: number | null;
  refund_amount: number | null;
  cancellation_note: string | null;
  created_at: string;
}

/**
 * Worker-facing assigned order view returned by RPC `get_worker_dashboard_data`.
 * Explicitly excludes customer_phone, customer_address_notes, final_price, and commission_amount.
 */
export interface WorkerOrderView {
  id: string;
  order_code: string;
  service_name: string;
  general_area: string;
  preferred_time: string;
  scheduled_at_note: string | null;
  is_emergency: boolean;
  worker_wage: number | null;
  status: OrderStatusV2;
  worker_payout_status: PayoutStatus;
  payout_method?: PayoutMethod | null;
  payout_ref_number?: string | null;
  payout_date?: string | null;
  transfer_fee_note: string | null;
  cancellation_note: string | null;
  worker_marked_done_at: string | null;
  created_at: string;
}

export interface WorkerNotification {
  id: string;
  worker_id: string;
  order_id: string | null;
  title: string;
  body: string;
  is_read: boolean;
  created_at: string;
}

export interface WorkerDashboardData {
  worker: {
    id: string;
    auth_user_id?: string | null;
    has_auth_account?: boolean;
    phone?: string;
    full_name: string;
    gender?: WorkerGender;
    trade_ids: string[];
    trades_custom: string[];
    experience_years: number;
    governorate_id: string;
    district_id: string | null;
    custom_area_text: string | null;
    avatar_path: string | null;
    bio: string | null;
    work_photo_paths: string[];
    status: WorkerStatusV2;
    is_available_today: boolean;
    profile_update_needs_review: boolean;
    last_profile_update_at: string | null;
    completed_orders_count: number;
    avg_rating: number;
    created_at: string;
  };
  orders: WorkerOrderView[];
  notifications: WorkerNotification[];
}

export interface AdminUpdateWorkerProfileInput {
  is_available_today?: boolean;
  trade_ids?: string[];
  trades_custom?: string[];
  avatar_path?: string | null;
  bio?: string | null;
  work_photo_paths?: string[];
  profile_update_needs_review?: boolean;
}

export interface AdminOrderUpdateInput {
  status?: OrderStatusV2;
  assigned_worker_id?: string | null;
  worker_wage?: number | null;
  commission_amount?: number | null;
  final_price?: number | null;
  scheduled_at_note?: string | null;
  payment_verified?: boolean;
  worker_marked_done_at?: string | null;
  cancellation_fee?: number | null;
  refund_amount?: number | null;
  cancellation_note?: string | null;
  worker_payout_status?: PayoutStatus;
  payout_method?: PayoutMethod | null;
  payout_ref_number?: string | null;
  transfer_fee_note?: string | null;
  payout_date?: string | null;
  admin_notes?: string | null;
}

// ---------------- Storage & Admin Edge Function Contracts ----------------

export type StorageBucketName = 'worker-docs' | 'order-files';

export type AdminManageUserAction =
  | {
      action: 'create_account';
      role: Extract<UserRole, 'agent' | 'worker'>;
      full_name: string;
      phone?: string;
      username?: string;
      gender?: WorkerGender;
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
      gender?: WorkerGender;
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

export interface AdminManageUserResult {
  ok: boolean;
  user_id?: string;
  email?: string;
  username?: string | null;
  phone?: string;
  temp_password?: string;
  is_active?: boolean;
  message?: string;
}

// ---------------- Data Adapter Interface ----------------

export interface DataAdapter {
  readonly mode: 'supabase' | 'demo';

  // Auth
  getSession(): Promise<AuthSession | null>;
  signInWithIdentifier(
    identifier: string,
    password: string,
    roleHint?: UserRole
  ): Promise<AuthSession>;
  signInDemoRole?(role: UserRole): Promise<AuthSession>;
  signOut(): Promise<void>;
  onAuthStateChange(callback: (session: AuthSession | null) => void): () => void;

  // Catalogs & Settings
  getGovernorates(includeInactive?: boolean): Promise<Governorate[]>;
  getDistricts(governorateId?: string, includeInactive?: boolean): Promise<District[]>;
  getTradeCategories(includeInactive?: boolean): Promise<TradeCategory[]>;
  getTrades(categoryId?: string, includeInactive?: boolean): Promise<Trade[]>;
  getSettings(): Promise<AppSettings>;
  updateSettings(patch: UpdateAppSettingsInput): Promise<AppSettings>;

  // Public / Customer Orders & RPCs
  createOrder(input: CreateOrderV2Input): Promise<CreatedOrderReceipt>;
  getOrderForCustomer(
    orderCode: string,
    trackingToken: string | null,
    phone: string
  ): Promise<CustomerOrderTrackingView | null>;
  acceptQuoteAndSubmitPayment(params: {
    orderCode: string;
    trackingToken: string;
    phone: string;
    disclaimerAccepted: boolean;
    receiptFile: File | Blob | string;
  }): Promise<boolean>;
  rejectQuoteOrCancelBeforePayment(params: {
    orderCode: string;
    trackingToken: string;
    phone: string;
    reason: string;
  }): Promise<boolean>;
  submitCustomerCompletionAndRating(params: {
    orderCode: string;
    trackingToken: string;
    phone: string;
    rating: number;
    feedback?: string;
  }): Promise<boolean>;

  // Workers (Public / Agent / Worker / Admin)
  registerWorker(
    input: RegisterWorkerV2Input
  ): Promise<{ id: string; status: WorkerStatusV2; autoSignedIn?: boolean }>;
  getAgentRegisteredWorkers(): Promise<AgentRegisteredWorkersPayload>;
  agentResubmitWorkerDocs(
    input: AgentResubmitDocsInput
  ): Promise<AgentResubmitDocsResult>;
  getWorkerDashboardData(): Promise<WorkerDashboardData | null>;
  updateWorkerOwnProfile(patch: WorkerSelfUpdateInput): Promise<boolean>;
  uploadWorkerAvatar(file: File | Blob | string): Promise<string>;
  uploadWorkerWorkPhoto(file: File | Blob | string): Promise<string>;
  workerMarkOrderDone(orderId: string): Promise<boolean>;
  markNotificationRead(notificationId: string): Promise<void>;
  subscribeToWorkerNotifications(
    workerId: string,
    onNotification: (notification: WorkerNotification) => void
  ): () => void;

  // Admin Operations
  listAllWorkers(): Promise<WorkerRecord[]>;
  adminUpdateWorker(workerId: string, patch: AdminWorkerUpdateInput): Promise<WorkerRecord>;
  adminGetWorkerDashboardPreview(workerId: string): Promise<WorkerDashboardData | null>;
  adminUpdateWorkerProfile(
    workerId: string,
    patch: AdminUpdateWorkerProfileInput
  ): Promise<boolean>;
  changeOwnPasswordWithCurrent(
    currentPassword: string,
    newPassword: string
  ): Promise<void>;
  listAllOrders(): Promise<OrderRecord[]>;
  adminUpdateOrder(orderId: string, patch: AdminOrderUpdateInput): Promise<OrderRecord>;
  listProfiles(): Promise<Profile[]>;
  adminManageUser(payload: AdminManageUserAction): Promise<AdminManageUserResult>;
  createNotification(params: {
    worker_id: string;
    order_id?: string | null;
    title: string;
    body: string;
  }): Promise<WorkerNotification>;
  createNotificationsBulk(params: {
    worker_ids: string[];
    order_id?: string | null;
    title: string;
    body: string;
  }): Promise<number>;
  sendWorkerPush(params: {
    worker_id: string;
    title: string;
    body: string;
    order_id?: string | null;
  }): Promise<{ ok: boolean; sent?: number; pruned?: number; message?: string }>;
  sendWorkersPushBatch(params: {
    worker_ids: string[];
    title: string;
    body: string;
    order_id?: string | null;
  }): Promise<{ ok: boolean; sent?: number; total?: number; pruned?: number; message?: string }>;
  updateOwnPassword(newPassword: string): Promise<void>;

  // Admin Catalog Management
  upsertGovernorate(input: {
    id?: string;
    name: string;
    is_active: boolean;
    sort_order: number;
  }): Promise<Governorate>;
  upsertDistrict(input: {
    id?: string;
    governorate_id: string;
    name: string;
    is_active: boolean;
    sort_order: number;
  }): Promise<District>;
  upsertTradeCategory(input: {
    id?: string;
    name: string;
    icon_name?: string;
    is_active?: boolean;
    sort_order: number;
  }): Promise<TradeCategory>;
  deleteTradeCategory(categoryId: string): Promise<void>;
  upsertTrade(input: {
    id?: string;
    category_id: string;
    name: string;
    search_keywords?: string[];
    is_featured: boolean;
    is_active: boolean;
    sort_order: number;
  }): Promise<Trade>;

  // Storage Signed URLs
  getSignedFileUrl(
    bucket: StorageBucketName,
    path: string,
    expiresInSeconds?: number
  ): Promise<string | null>;
}

// ============================================================================
// @deprecated v1 Legacy Compatibility Types
// Kept temporarily so Phase-0 UI pages continue compiling until Phase 2.
// ============================================================================

/** @deprecated Use Trade & TradeCategory in v2.0 */
export type ServiceCategoryId =
  | 'painter'
  | 'tiler'
  | 'cleaner'
  | 'glass_aluminum'
  | 'debris_removal'
  | 'contractor'
  | 'plumber'
  | 'electrician'
  | 'other';

/** @deprecated Use Trade in v2.0 */
export interface ServiceCategory {
  id: ServiceCategoryId;
  label: string;
  shortLabel: string;
  description: string;
  iconName:
    | 'Paintbrush'
    | 'Grid2x2'
    | 'Sparkles'
    | 'PanelTop'
    | 'Trash2'
    | 'HardHat'
    | 'Wrench'
    | 'Zap'
    | 'MoreHorizontal';
}

/** @deprecated Use OrderStatusV2 in v2.0 */
export type OrderStatus = 'new' | 'assigned' | 'completed' | 'cancelled';

/** @deprecated Use string preferred_time in v2.0 */
export type PreferredTime = 'اليوم' | 'غداً' | 'خلال هذا الأسبوع';

/** @deprecated Use OrderRecord in v2.0 */
export interface ServiceOrder {
  id: string;
  profession: ServiceCategoryId;
  location: string;
  description: string;
  image?: string;
  preferredTime: PreferredTime;
  customerName: string;
  customerWhatsapp: string;
  status: OrderStatus;
  assignedWorkerId?: string;
  commissionAmount?: number;
  commissionPaid: boolean;
  createdAt: string;
}

/** @deprecated Use WorkerStatusV2 in v2.0 */
export type WorkerStatus = 'pending' | 'verified' | 'suspended';

/** @deprecated Use WorkerRecord in v2.0 */
export interface Worker {
  id: string;
  fullName: string;
  profession: ServiceCategoryId;
  extraSkills?: string;
  experienceYears: number;
  location: string;
  whatsapp: string;
  idCardImage?: string;
  portfolioImages: string[];
  status: WorkerStatus;
  internalNotes?: string;
  internalRating?: number;
  createdAt: string;
}

/** @deprecated Use AppSettings in v2.0 (adminPassword removed for security) */
export interface PlatformSettings {
  adminWhatsapp: string;
  apkDownloadUrl: string;
}

/** @deprecated Use CreateOrderV2Input in v2.0 */
export interface CreateOrderInput {
  profession: ServiceCategoryId;
  location: string;
  description: string;
  image?: string;
  preferredTime: PreferredTime;
  customerName: string;
  customerWhatsapp: string;
}

/** @deprecated Use RegisterWorkerV2Input in v2.0 */
export interface CreateWorkerInput {
  fullName: string;
  profession: ServiceCategoryId;
  extraSkills?: string;
  experienceYears: number;
  location: string;
  whatsapp: string;
  idCardImage?: string;
  portfolioImages: string[];
}
