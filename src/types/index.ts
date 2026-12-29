// ============================================================================
// عون (Awn) v6.1 — Core Domain Types (Backwards compatible with v2.0 - v5.2 + P0/P1)
// ============================================================================

export type UserRole = 'admin' | 'agent' | 'worker';

export type CommissionType = 'percentage' | 'fixed';
export type WorkerCategory = 'craftsman' | 'employee';
export type WorkerProfileMode = 'with_dashboard' | 'no_dashboard';
export type WorkScheduleType = 'full_time' | 'part_time' | 'both';
export type EmployeeAvailabilityStatus = 'available' | 'hired';
export type CvMode = 'pdf' | 'form' | 'both';

export interface CvStatement {
  summary?: string;
  work_experiences: string[];
  courses: string[];
  languages: string[];
}
export type OrderType = 'daily' | 'employee';
export type OrderSource = 'web' | 'phone' | 'whatsapp' | 'admin';
export type PreferredTimeMode = 'preset' | 'manual';
export type MessageSenderRole = 'customer' | 'worker' | 'admin';
export type AccountDeletionRequesterType = 'worker' | 'web_visitor';
export type AccountDeletionStatus = 'pending' | 'processing' | 'completed' | 'rejected';

export interface WeeklyAvailabilityDay {
  enabled: boolean;
  from?: string;
  to?: string;
}

export type WeeklyAvailability = Record<string, WeeklyAvailabilityDay>;

export type WorkerBadgeTierId = 'verified' | 'reliable' | 'active' | 'pro' | 'elite';

export interface WorkerBadgeInfo {
  id: WorkerBadgeTierId;
  label: string;
}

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
  is_remote_allowed?: boolean;
  is_active: boolean;
  sort_order: number;
}

export interface Trade {
  id: string;
  category_id: string;
  name: string;
  search_keywords: string[];
  is_remote_allowed?: boolean;
  is_featured: boolean;
  is_active: boolean;
  sort_order: number;
}

export type AppUpdateMode = 'none' | 'optional' | 'force';
export type MaintenanceMode = 'off' | 'pause_orders' | 'full';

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
  customer_normal_commission_type?: CommissionType;
  customer_normal_commission_value?: number;
  worker_no_dashboard_commission_type?: CommissionType;
  worker_no_dashboard_commission_value?: number;
  customer_emergency_commission_type?: CommissionType;
  customer_emergency_commission_value?: number;
  employee_commission_type?: CommissionType;
  employee_commission_value?: number;
  emergency_enabled?: boolean;
  loyalty_orders_threshold?: number;
  loyalty_discount_cap?: number;
  inactivity_no_response_threshold?: number;
  app_latest_version?: string;
  app_latest_version_code?: number;
  app_min_supported_version_code?: number;
  app_update_mode?: AppUpdateMode;
  app_update_message?: string | null;
  app_update_url?: string;
  maintenance_mode?: MaintenanceMode;
  maintenance_message?: string | null;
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
  | 'suspended'
  | 'inactive';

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
  // v6.1 fields (optional for backwards compatibility with legacy rows)
  worker_category?: WorkerCategory;
  profile_mode?: WorkerProfileMode;
  is_read_only_mode?: boolean;
  weekly_availability?: WeeklyAvailability | null;
  accepts_emergency?: boolean;
  portfolio_pdf_paths?: string[];
  employee_code?: string | null;
  job_title?: string | null;
  specialization?: string | null;
  education_degree?: string | null;
  education_institution?: string | null;
  expected_salary?: number | null;
  work_schedule_type?: WorkScheduleType | null;
  employee_skills?: string[];
  cv_path?: string | null;
  cv_mode?: CvMode;
  cv_statement?: CvStatement | null;
  has_cv_pdf?: boolean;
  certificate_paths?: string[];
  employee_availability_status?: EmployeeAvailabilityStatus;
  warnings_count?: number;
  no_response_count?: number;
  reactivation_requested_at?: string | null;
  terms_accepted?: boolean;
  privacy_accepted?: boolean;
  policy_accepted_at?: string | null;
  created_at: string;
}

export interface WorkerWarningRecord {
  id: string;
  worker_id: string;
  order_id: string | null;
  reason: string;
  deduction_amount: number;
  is_active: boolean;
  created_by?: string | null;
  created_at: string;
  resolved_at: string | null;
}

/**
 * Restricted summary view exposed to agents for workers they registered
 * via safe RPC `get_agent_registered_workers`.
 * Explicitly excludes ID documents, phone numbers, alt phones, exact addresses, salaries, CVs, and admin_notes.
 */
export interface AgentWorkerSummary {
  id: string;
  full_name: string;
  gender: WorkerGender;
  worker_category?: WorkerCategory;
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
  inactive?: number;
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
  cv_file?: File | Blob | string | null;
  cv_mode?: CvMode;
  cv_statement?: CvStatement | null;
  certificate_files?: Array<File | Blob | string>;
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
  // v6.1 fields
  worker_category?: WorkerCategory;
  weekly_availability?: WeeklyAvailability | null;
  accepts_emergency?: boolean;
  portfolio_pdf_files?: Array<File | Blob | string>;
  job_title?: string | null;
  specialization?: string | null;
  education_degree?: string | null;
  education_institution?: string | null;
  expected_salary?: number | null;
  work_schedule_type?: WorkScheduleType | null;
  employee_skills?: string[];
  cv_file?: File | Blob | string | null;
  cv_mode?: CvMode;
  cv_statement?: CvStatement | null;
  certificate_files?: Array<File | Blob | string>;
  terms_accepted?: boolean;
  privacy_accepted?: boolean;
}

export interface WorkerSelfUpdateInput {
  is_available_today?: boolean;
  trade_ids?: string[];
  trades_custom?: string[];
  avatar_path?: string | null;
  bio?: string | null;
  work_photo_paths?: string[];
  portfolio_pdf_paths?: string[];
  cv_path?: string | null;
  cv_mode?: CvMode;
  cv_statement?: CvStatement | null;
  has_cv_pdf?: boolean;
  certificate_paths?: string[];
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
  worker_category?: WorkerCategory;
  profile_mode?: WorkerProfileMode;
  is_read_only_mode?: boolean;
  weekly_availability?: WeeklyAvailability | null;
  accepts_emergency?: boolean;
  no_response_count?: number;
  reactivation_requested_at?: string | null;
  employee_availability_status?: EmployeeAvailabilityStatus;
  expected_salary?: number | null;
  job_title?: string | null;
  specialization?: string | null;
  education_degree?: string | null;
  education_institution?: string | null;
  work_schedule_type?: WorkScheduleType | null;
  employee_skills?: string[];
}

// ---------------- Orders ----------------

export type OrderStatusV2 =
  | 'new'
  | 'awaiting_worker_quote'
  | 'worker_quoted'
  | 'quoted'
  | 'payment_submitted'
  | 'confirmed'
  | 'on_the_way'
  | 'arrived'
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
  payment_rejection_reason?: string | null;
  payment_rejected_at?: string | null;
  order_source?: OrderSource;
  preferred_worker_id?: string | null;
  awaiting_worker_quote_at?: string | null;
  worker_quoted_at?: string | null;
  quoted_at?: string | null;
  payment_submitted_at?: string | null;
  confirmed_at?: string | null;
  on_the_way_at?: string | null;
  arrived_at?: string | null;
  pending_admin_review_at?: string | null;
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
  // v6.1 fields
  order_type?: OrderType;
  preferred_time_mode?: PreferredTimeMode;
  preferred_date?: string | null;
  preferred_time_manual?: string | null;
  preferred_time_note?: string | null;
  is_remote_service?: boolean;
  customer_lat?: number | null;
  customer_lng?: number | null;
  show_gps_to_worker?: boolean;
  customer_budget_estimate?: number | null;
  proposed_worker_schedule?: string | null;
  declined_worker_ids?: string[];
  worker_quote_decline_reason?: string | null;
  worker_profile_mode_snapshot?: WorkerProfileMode | null;
  customer_commission_type_snapshot?: CommissionType | null;
  customer_commission_rate_snapshot?: number | null;
  customer_commission_base_snapshot?: number | null;
  customer_commission_snapshot?: number | null;
  worker_commission_type_snapshot?: CommissionType | null;
  worker_commission_rate_snapshot?: number | null;
  worker_commission_snapshot?: number | null;
  loyalty_discount_applied?: boolean;
  loyalty_discount_amount?: number;
  emergency_speed_bonus?: number;
  warning_deduction_amount?: number;
  transfer_fee_amount?: number;
  company_name?: string | null;
  company_contact_person?: string | null;
  requested_job_title?: string | null;
  requested_specialization?: string | null;
  requested_experience_years?: number | null;
  requested_education?: string | null;
  requested_work_schedule?: WorkScheduleType | null;
  proposed_salary?: number | null;
  agreed_salary?: number | null;
  work_location_text?: string | null;
  cv_unlocked_after_payment?: boolean;
  no_refund_policy_accepted?: boolean;
  terms_accepted?: boolean;
  privacy_accepted?: boolean;
  policy_accepted_at?: string | null;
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
  // v6.1 fields
  order_type?: OrderType;
  preferred_time_mode?: PreferredTimeMode;
  preferred_date?: string | null;
  preferred_time_manual?: string | null;
  preferred_time_note?: string | null;
  customer_lat?: number | null;
  customer_lng?: number | null;
  customer_budget_estimate?: number | null;
  terms_accepted?: boolean;
  privacy_accepted?: boolean;
  company_name?: string | null;
  company_contact_person?: string | null;
  requested_job_title?: string | null;
  requested_specialization?: string | null;
  requested_experience_years?: number | null;
  requested_education?: string | null;
  requested_work_schedule?: WorkScheduleType | null;
  proposed_salary?: number | null;
  work_location_text?: string | null;
  no_refund_policy_accepted?: boolean;
  assigned_worker_id?: string | null;
  order_source?: OrderSource;
  preferred_worker_id?: string | null;
}

export interface CreatedOrderReceipt {
  id: string;
  order_code: string;
  tracking_token: string;
  status: OrderStatusV2;
  created_at: string;
}

export interface EmployeeSummaryView {
  employee_code: string | null;
  job_title: string | null;
  specialization: string | null;
  experience_years: number;
  education_degree: string | null;
  education_institution: string | null;
  work_schedule_type: WorkScheduleType | null;
  employee_skills: string[];
  gender: WorkerGender;
  cv_mode?: CvMode;
  has_cv_pdf?: boolean;
  cv_statement?: CvStatement | null;
}

export interface EmployeeUnlockedProfileView {
  full_name: string;
  phone: string;
  general_area: string;
  cv_mode?: CvMode;
  has_cv_pdf?: boolean;
  cv_statement?: CvStatement | null;
  cv_ready_for_delivery: boolean;
}

/**
 * Customer-facing tracking payload returned by RPC `get_order_for_customer`.
 * Contains no tracking_token, no worker phone number (except unlocked B2B), no exact location, and no internal commission breakdown.
 */
export interface CustomerOrderTrackingView {
  order_code: string;
  order_type?: OrderType;
  status: OrderStatusV2;
  trade_id?: string | null;
  trade_name: string | null;
  custom_trade_text: string | null;
  governorate_id?: string | null;
  governorate_name: string | null;
  district_id?: string | null;
  district_name: string | null;
  custom_area_text: string | null;
  preferred_worker_id?: string | null;
  preferred_time: string;
  preferred_time_mode?: PreferredTimeMode;
  preferred_date?: string | null;
  preferred_time_manual?: string | null;
  preferred_time_note?: string | null;
  is_remote_service?: boolean;
  preferred_worker_gender: PreferredWorkerGender;
  is_emergency: boolean;
  final_price: number | null;
  scheduled_at_note: string | null;
  proposed_worker_schedule?: string | null;
  disclaimer_accepted: boolean;
  payment_verified: boolean;
  payment_rejection_reason?: string | null;
  payment_rejected_at?: string | null;
  loyalty_discount_applied?: boolean;
  loyalty_discount_amount?: number;
  worker_first_name: string | null;
  worker_general_area: string | null;
  worker_badge?: WorkerBadgeInfo | null;
  unread_messages_count?: number;
  company_name?: string | null;
  requested_job_title?: string | null;
  requested_specialization?: string | null;
  requested_work_schedule?: WorkScheduleType | null;
  agreed_salary?: number | null;
  work_location_text?: string | null;
  cv_unlocked_after_payment?: boolean;
  no_refund_policy_accepted?: boolean;
  cv_mode?: CvMode | null;
  has_cv_pdf?: boolean;
  cv_ready_for_delivery?: boolean;
  employee_summary?: EmployeeSummaryView | null;
  employee_unlocked_profile?: EmployeeUnlockedProfileView | null;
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
 * Explicitly excludes customer_phone, customer_address_notes, final_price, and customer commission breakdown.
 */
export interface WorkerOrderView {
  id: string;
  order_code: string;
  order_type?: OrderType;
  service_name: string;
  general_area: string;
  preferred_time: string;
  preferred_time_mode?: PreferredTimeMode;
  preferred_date?: string | null;
  preferred_time_manual?: string | null;
  preferred_time_note?: string | null;
  is_remote_service?: boolean;
  scheduled_at_note: string | null;
  proposed_worker_schedule?: string | null;
  worker_quoted_at?: string | null;
  is_emergency: boolean;
  details?: string | null;
  trade_extra_answers?: Record<string, unknown> | null;
  customer_budget_estimate?: number | null;
  worker_wage: number | null;
  worker_commission_snapshot?: number | null;
  emergency_speed_bonus?: number;
  warning_deduction_amount?: number;
  transfer_fee_amount?: number;
  status: OrderStatusV2;
  worker_payout_status: PayoutStatus;
  payout_method?: PayoutMethod | null;
  payout_ref_number?: string | null;
  payout_date?: string | null;
  transfer_fee_note: string | null;
  cancellation_note: string | null;
  worker_marked_done_at: string | null;
  show_gps_to_worker?: boolean;
  customer_lat?: number | null;
  customer_lng?: number | null;
  unread_messages_count?: number;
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
    worker_category?: WorkerCategory;
    profile_mode?: WorkerProfileMode;
    is_read_only_mode?: boolean;
    trade_ids: string[];
    trades_custom: string[];
    experience_years: number;
    governorate_id: string;
    district_id: string | null;
    custom_area_text: string | null;
    avatar_path: string | null;
    bio: string | null;
    work_photo_paths: string[];
    portfolio_pdf_paths?: string[];
    weekly_availability?: WeeklyAvailability | null;
    accepts_emergency?: boolean;
    employee_code?: string | null;
    job_title?: string | null;
    specialization?: string | null;
    education_degree?: string | null;
    education_institution?: string | null;
    expected_salary?: number | null;
    work_schedule_type?: WorkScheduleType | null;
    employee_skills?: string[];
    cv_path?: string | null;
    cv_mode?: CvMode;
    cv_statement?: CvStatement | null;
    has_cv_pdf?: boolean;
    certificate_paths?: string[];
    employee_availability_status?: EmployeeAvailabilityStatus;
    status: WorkerStatusV2;
    is_available_today: boolean;
    profile_update_needs_review: boolean;
    last_profile_update_at: string | null;
    completed_orders_count: number;
    avg_rating: number;
    warnings_count?: number;
    no_response_count?: number;
    reactivation_requested_at?: string | null;
    badge?: WorkerBadgeInfo | null;
    created_at: string;
  };
  orders: WorkerOrderView[];
  notifications: WorkerNotification[];
  warnings?: WorkerWarningRecord[];
}

export interface WorkerUpdateEmployeeProfileInput {
  job_title?: string | null;
  specialization?: string | null;
  education_degree?: string | null;
  education_institution?: string | null;
  expected_salary?: number | null;
  work_schedule_type?: WorkScheduleType | null;
  employee_skills?: string[];
  cv_mode?: CvMode;
  cv_statement?: CvStatement | null;
  cv_path?: string | null;
  certificate_paths?: string[];
}

export interface AdminUpdateWorkerProfileInput {
  is_available_today?: boolean;
  accepts_emergency?: boolean;
  weekly_availability?: WeeklyAvailability | null;
  trade_ids?: string[];
  trades_custom?: string[];
  avatar_path?: string | null;
  bio?: string | null;
  work_photo_paths?: string[];
  portfolio_pdf_paths?: string[];
  cv_path?: string | null;
  cv_mode?: CvMode;
  cv_statement?: CvStatement | null;
  has_cv_pdf?: boolean;
  certificate_paths?: string[];
  employee_availability_status?: EmployeeAvailabilityStatus;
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
  payment_rejection_reason?: string | null;
  payment_rejected_at?: string | null;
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
  // v6.1 fields
  show_gps_to_worker?: boolean;
  proposed_worker_schedule?: string | null;
  worker_quote_decline_reason?: string | null;
  worker_profile_mode_snapshot?: WorkerProfileMode | null;
  customer_commission_type_snapshot?: CommissionType | null;
  customer_commission_rate_snapshot?: number | null;
  customer_commission_base_snapshot?: number | null;
  customer_commission_snapshot?: number | null;
  worker_commission_type_snapshot?: CommissionType | null;
  worker_commission_rate_snapshot?: number | null;
  worker_commission_snapshot?: number | null;
  loyalty_discount_applied?: boolean;
  loyalty_discount_amount?: number;
  emergency_speed_bonus?: number;
  warning_deduction_amount?: number;
  transfer_fee_amount?: number;
  agreed_salary?: number | null;
  cv_unlocked_after_payment?: boolean;
}

// ---------------- Chat, Moderation, B2B & Deletion ----------------

export interface OrderMessageRecord {
  id: string;
  order_id: string;
  sender_role: MessageSenderRole;
  sender_profile_id?: string | null;
  body: string;
  is_read_by_customer?: boolean;
  is_read_by_worker?: boolean;
  is_read_by_admin?: boolean;
  created_at: string;
}

export interface SendOrderMessageResult {
  ok: boolean;
  blocked: boolean;
  violation_type?: string | null;
  reason?: string | null;
  warning?: string | null;
  message?: OrderMessageRecord;
}

export interface ChatViolationRecord {
  id: string;
  order_id: string;
  sender_role: Extract<MessageSenderRole, 'customer' | 'worker'>;
  sender_phone: string | null;
  sender_worker_id: string | null;
  attempted_body: string;
  violation_type: string;
  matched_reason: string;
  is_reviewed: boolean;
  reviewed_by: string | null;
  created_at: string;
}

export interface BlockedPhoneRecord {
  phone: string;
  reason: string;
  source_violation_id: string | null;
  blocked_by: string | null;
  is_active: boolean;
  created_at: string;
}

export interface AccountDeletionRequestRecord {
  id: string;
  requester_type: AccountDeletionRequesterType;
  worker_id: string | null;
  full_name: string;
  phone: string;
  reason: string | null;
  has_open_orders_snapshot: boolean;
  has_unpaid_balance_snapshot: boolean;
  status: AccountDeletionStatus;
  admin_notes: string | null;
  requested_at: string;
  processed_at: string | null;
}

export interface SubmitAccountDeletionInput {
  requester_type: AccountDeletionRequesterType;
  full_name: string;
  phone: string;
  reason?: string | null;
  worker_id?: string | null;
}

export interface SubmitAccountDeletionResult {
  id: string;
  status: AccountDeletionStatus;
  has_open_orders_snapshot: boolean;
  has_unpaid_balance_snapshot: boolean;
  requested_at: string;
}

export interface CandidateWorkerView {
  id: string;
  full_name: string;
  gender: WorkerGender;
  phone: string;
  worker_category: WorkerCategory;
  profile_mode: WorkerProfileMode;
  is_available_today: boolean;
  accepts_emergency: boolean;
  weekly_availability: WeeklyAvailability | null;
  previously_declined: boolean;
  is_preferred_worker?: boolean;
  worker_status?: WorkerStatusV2;
  has_matching_trade: boolean;
  location_match_level: 'district' | 'governorate' | 'remote' | 'other';
  completed_orders_count: number;
  avg_rating: number;
  warnings_count: number;
  no_response_count: number;
  employee_code: string | null;
  job_title: string | null;
  specialization: string | null;
  expected_salary: number | null;
  work_schedule_type: WorkScheduleType | null;
  employee_availability_status: EmployeeAvailabilityStatus;
}

export interface CustomerLoyaltyStatus {
  eligible: boolean;
  completed_since_last: number;
  threshold: number;
  discount_cap: number;
  locked_by_open_order_code: string | null;
}

export interface PublicEmployeeCatalogItem {
  id: string;
  employee_code: string | null;
  gender: WorkerGender;
  job_title: string | null;
  specialization: string | null;
  experience_years: number;
  education_degree: string | null;
  education_institution: string | null;
  expected_salary: number | null;
  work_schedule_type: WorkScheduleType | null;
  employee_skills: string[];
  employee_availability_status: EmployeeAvailabilityStatus;
  governorate_name: string | null;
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
  getPublicEmployeesCatalog(): Promise<PublicEmployeeCatalogItem[]>;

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
  getOrderMessagesCustomer(
    orderCode: string,
    trackingToken: string,
    phone?: string
  ): Promise<OrderMessageRecord[]>;
  sendOrderMessageCustomer(
    orderCode: string,
    trackingToken: string,
    body: string,
    phone?: string
  ): Promise<SendOrderMessageResult>;
  submitAccountDeletionRequest(
    input: SubmitAccountDeletionInput
  ): Promise<SubmitAccountDeletionResult>;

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
  saveWorkerFcmToken(token: string): Promise<string[]>;
  uploadWorkerAvatar(file: File | Blob | string): Promise<string>;
  uploadWorkerWorkPhoto(file: File | Blob | string): Promise<string>;
  uploadWorkerPortfolioPdf(file: File | Blob | string): Promise<string>;
  uploadWorkerCv(file: File | Blob | string): Promise<string>;
  uploadWorkerCertificate(file: File | Blob | string): Promise<string>;
  workerMarkOrderDone(orderId: string): Promise<boolean>;
  workerSubmitQuote(
    orderId: string,
    workerWage: number,
    proposedSchedule?: string | null
  ): Promise<boolean>;
  workerDeclineQuote(orderId: string, reason?: string | null): Promise<boolean>;
  workerAdvanceOrderStep(
    orderId: string,
    nextStep: 'on_the_way' | 'arrived' | 'pending_admin_review'
  ): Promise<boolean>;
  workerRequestReactivation(): Promise<{ ok: boolean; reactivation_requested_at: string }>;
  workerUpdateAvailabilitySchedule(
    weeklyAvailability: WeeklyAvailability | null,
    acceptsEmergency: boolean
  ): Promise<boolean>;
  workerUpdateEmployeeAvailability(
    status: EmployeeAvailabilityStatus
  ): Promise<boolean>;
  workerUpdateEmployeeProfile(
    patch: WorkerUpdateEmployeeProfileInput
  ): Promise<boolean>;
  getOrderMessagesWorker(orderId: string): Promise<OrderMessageRecord[]>;
  sendOrderMessageWorker(
    orderId: string,
    body: string
  ): Promise<SendOrderMessageResult>;
  markNotificationRead(notificationId: string): Promise<void>;
  subscribeToWorkerNotifications(
    workerId: string,
    onNotification: (notification: WorkerNotification) => void
  ): () => void;
  subscribeToWorkerProfile(
    workerId: string,
    onWorkerUpdate: (worker: Partial<WorkerRecord>) => void
  ): () => void;

  // Admin Operations
  listAllWorkers(): Promise<WorkerRecord[]>;
  adminUpdateWorker(workerId: string, patch: AdminWorkerUpdateInput): Promise<WorkerRecord>;
  adminGetWorkerDashboardPreview(workerId: string): Promise<WorkerDashboardData | null>;
  adminUpdateWorkerProfile(
    workerId: string,
    patch: AdminUpdateWorkerProfileInput
  ): Promise<boolean>;
  adminGetCandidateWorkers(orderId: string): Promise<CandidateWorkerView[]>;
  adminGetCustomerLoyaltyStatus(customerPhone: string): Promise<CustomerLoyaltyStatus>;
  adminIncrementWorkerNoResponse(workerId: string): Promise<{
    id: string;
    no_response_count: number;
    status: WorkerStatusV2;
    threshold: number;
  }>;
  adminResetWorkerNoResponse(workerId: string): Promise<{
    id: string;
    no_response_count: number;
    status: WorkerStatusV2;
  }>;
  adminConvertWorkerProfileMode(
    workerId: string,
    newMode: WorkerProfileMode
  ): Promise<{ id: string; profile_mode: WorkerProfileMode; is_read_only_mode: boolean }>;
  adminListWorkerWarnings(workerId?: string): Promise<WorkerWarningRecord[]>;
  adminAddWorkerWarning(params: {
    worker_id: string;
    order_id?: string | null;
    reason: string;
    deduction_amount?: number;
  }): Promise<{
    warning: WorkerWarningRecord;
    warnings_count: number;
    worker_status: WorkerStatusV2;
  }>;
  adminResolveWorkerWarning(warningId: string): Promise<{
    warning: WorkerWarningRecord;
    warnings_count: number;
    worker_status: WorkerStatusV2;
  }>;
  adminGetOrderMessages(orderId: string): Promise<OrderMessageRecord[]>;
  adminSendOrderMessage(orderId: string, body: string): Promise<OrderMessageRecord>;
  adminListChatViolations(): Promise<ChatViolationRecord[]>;
  adminMarkChatViolationReviewed(violationId: string): Promise<void>;
  adminListBlockedPhones(): Promise<BlockedPhoneRecord[]>;
  adminBlockPhone(params: {
    phone: string;
    reason: string;
    source_violation_id?: string | null;
  }): Promise<BlockedPhoneRecord>;
  adminUnblockPhone(phone: string): Promise<void>;
  adminListAccountDeletionRequests(): Promise<AccountDeletionRequestRecord[]>;
  adminUpdateAccountDeletionRequest(
    id: string,
    patch: { status: AccountDeletionStatus; admin_notes?: string | null }
  ): Promise<AccountDeletionRequestRecord>;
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
    is_remote_allowed?: boolean;
    is_active?: boolean;
    sort_order: number;
  }): Promise<TradeCategory>;
  deleteTradeCategory(categoryId: string): Promise<void>;
  upsertTrade(input: {
    id?: string;
    category_id: string;
    name: string;
    search_keywords?: string[];
    is_remote_allowed?: boolean;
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
