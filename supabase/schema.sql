-- ============================================================================
-- منصة وتطبيق «عون» — النسخة 2.0
-- ملف قاعدة البيانات الكامل مع سياسات أمان الصفوف (RLS) الصارمة
-- Supabase / PostgreSQL
-- ============================================================================

create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- 1) الجداول الأساسية
-- ----------------------------------------------------------------------------

-- 1.1) الملفات الشخصية والأدوار
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  phone text default '',
  username text unique,
  avatar_path text,
  gender text not null default 'male' check (gender in ('male', 'female')),
  role text not null check (role in ('admin', 'agent', 'worker')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_username_format_check
    check (
      username is null
      or (username = lower(btrim(username)) and username ~ '^[a-z0-9._-]{3,32}$')
    ),
  -- لا يوجد أي عمود لتقييد مديريات المندوب (يتحرك في جميع المناطق بحرية).
  -- يُشترط توفر الهاتف أو اسم المستخدم لحسابات المناديب ومقدّمي الخدمة (مع استثناء حساب الإدارة بالبريد فقط).
  constraint profiles_phone_or_username_check
    check (
      role = 'admin'
      or coalesce(nullif(btrim(phone), ''), nullif(btrim(username), '')) is not null
    )
);

-- ترقية آمنة لجدول profiles في القواعد القائمة
alter table public.profiles alter column phone drop not null;
alter table public.profiles alter column phone set default '';
alter table public.profiles add column if not exists username text;
alter table public.profiles add column if not exists avatar_path text;
alter table public.profiles add column if not exists gender text not null default 'male';
alter table public.profiles add column if not exists updated_at timestamptz not null default now();

create unique index if not exists idx_profiles_username_unique
  on public.profiles(username)
  where username is not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'profiles_gender_check'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_gender_check check (gender in ('male', 'female'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'profiles_username_format_check'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_username_format_check
      check (
        username is null
        or (username = lower(btrim(username)) and username ~ '^[a-z0-9._-]{3,32}$')
      );
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'profiles_phone_or_username_check'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_phone_or_username_check
      check (
        role = 'admin'
        or coalesce(nullif(btrim(phone), ''), nullif(btrim(username), '')) is not null
      ) not valid;
  end if;
end $$;

-- 1.2) المحافظات والمديريات
create table if not exists public.governorates (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  is_active boolean not null default true,
  sort_order int not null default 0
);

create table if not exists public.districts (
  id uuid primary key default gen_random_uuid(),
  governorate_id uuid not null references public.governorates(id) on delete cascade,
  name text not null,
  is_active boolean not null default true,
  sort_order int not null default 0,
  unique (governorate_id, name)
);

-- 1.3) تصنيفات المهن والمهن اليدوية والخدمية والرقمية
create table if not exists public.trade_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  icon_name text not null default 'briefcase',
  is_remote_allowed boolean not null default false,
  is_active boolean not null default true,
  sort_order int not null default 0
);

-- ترقية آمنة للقواعد القائمة
alter table public.trade_categories
  add column if not exists icon_name text not null default 'briefcase';
alter table public.trade_categories
  add column if not exists is_remote_allowed boolean not null default false;
alter table public.trade_categories
  add column if not exists is_active boolean not null default true;
alter table public.trade_categories
  add column if not exists sort_order int not null default 0;

create table if not exists public.trades (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.trade_categories(id) on delete cascade,
  name text not null,
  search_keywords text[] not null default '{}',
  is_remote_allowed boolean not null default false,
  is_featured boolean not null default false,
  is_active boolean not null default true,
  sort_order int not null default 0,
  unique (category_id, name)
);

-- ترقية آمنة للقواعد القائمة
alter table public.trades
  add column if not exists search_keywords text[] not null default '{}';
alter table public.trades
  add column if not exists is_remote_allowed boolean not null default false;

-- 1.4) الإعدادات العامة (صف وحيد id = 1 — بيانات غير حساسة فقط)
create table if not exists public.settings (
  id int primary key check (id = 1),
  whatsapp_number text not null default '774347612',
  call_phone text not null default '774347612',
  working_hours_text text not null default 'يومياً من 5:00 صباحاً حتى 10:00 مساءً',
  emergency_hours_text text not null default 'خدمة الطوارئ متاحة 24 ساعة (وصول خلال ساعة إلى ساعتين)',
  payment_wallet_name text not null default '',
  payment_wallet_number text not null default '',
  payment_wallet_holder text not null default '',
  payment_instructions text not null default '',
  emergency_note text not null default '',
  apk_download_url text not null default '',
  customer_normal_commission_type text not null default 'percentage'
    check (customer_normal_commission_type in ('percentage', 'fixed')),
  customer_normal_commission_value numeric not null default 10
    check (customer_normal_commission_value >= 0),
  worker_no_dashboard_commission_type text not null default 'percentage'
    check (worker_no_dashboard_commission_type in ('percentage', 'fixed')),
  worker_no_dashboard_commission_value numeric not null default 10
    check (worker_no_dashboard_commission_value >= 0),
  customer_emergency_commission_type text not null default 'percentage'
    check (customer_emergency_commission_type in ('percentage', 'fixed')),
  customer_emergency_commission_value numeric not null default 25
    check (customer_emergency_commission_value >= 0),
  employee_commission_type text not null default 'fixed'
    check (employee_commission_type in ('percentage', 'fixed')),
  employee_commission_value numeric not null default 0
    check (employee_commission_value >= 0),
  emergency_enabled boolean not null default true,
  loyalty_orders_threshold int not null default 3
    check (loyalty_orders_threshold >= 1),
  loyalty_discount_cap numeric not null default 2500
    check (loyalty_discount_cap >= 0),
  inactivity_no_response_threshold int not null default 4
    check (inactivity_no_response_threshold >= 1),
  app_latest_version text not null default '1.0.0',
  app_latest_version_code int not null default 1
    check (app_latest_version_code >= 1),
  app_min_supported_version_code int not null default 1
    check (app_min_supported_version_code >= 1),
  app_update_mode text not null default 'none'
    check (app_update_mode in ('none', 'optional', 'force')),
  app_update_message text,
  app_update_url text not null default 'https://github.com/alsbrymjd8-lab/ymen-awn/releases/download/latest/awn.apk',
  maintenance_mode text not null default 'off'
    check (maintenance_mode in ('off', 'pause_orders', 'full')),
  maintenance_message text,
  updated_at timestamptz not null default now()
);

-- ترقية آمنة لجدول settings (v6.1 + تحديثات APK ووضع الصيانة)
alter table public.settings add column if not exists customer_normal_commission_type text not null default 'percentage';
alter table public.settings add column if not exists customer_normal_commission_value numeric not null default 10;
alter table public.settings add column if not exists worker_no_dashboard_commission_type text not null default 'percentage';
alter table public.settings add column if not exists worker_no_dashboard_commission_value numeric not null default 10;
alter table public.settings add column if not exists customer_emergency_commission_type text not null default 'percentage';
alter table public.settings add column if not exists customer_emergency_commission_value numeric not null default 25;
alter table public.settings add column if not exists employee_commission_type text not null default 'fixed';
alter table public.settings add column if not exists employee_commission_value numeric not null default 0;
alter table public.settings add column if not exists emergency_enabled boolean not null default true;
alter table public.settings add column if not exists loyalty_orders_threshold int not null default 3;
alter table public.settings add column if not exists loyalty_discount_cap numeric not null default 2500;
alter table public.settings add column if not exists inactivity_no_response_threshold int not null default 4;
alter table public.settings add column if not exists app_latest_version text default '1.0.0';
alter table public.settings add column if not exists app_latest_version_code int default 1;
alter table public.settings add column if not exists app_min_supported_version_code int default 1;
alter table public.settings add column if not exists app_update_mode text not null default 'none';
alter table public.settings add column if not exists app_update_message text;
alter table public.settings add column if not exists app_update_url text default 'https://github.com/alsbrymjd8-lab/ymen-awn/releases/download/latest/awn.apk';
alter table public.settings add column if not exists maintenance_mode text not null default 'off';
alter table public.settings add column if not exists maintenance_message text;

do $$
declare
  v_con record;
begin
  for v_con in
    select conname from pg_constraint
    where conrelid = 'public.settings'::regclass
      and contype = 'c'
      and (
        pg_get_constraintdef(oid) like '%customer_normal_commission_%'
        or pg_get_constraintdef(oid) like '%worker_no_dashboard_commission_%'
        or pg_get_constraintdef(oid) like '%customer_emergency_commission_%'
        or pg_get_constraintdef(oid) like '%employee_commission_%'
        or pg_get_constraintdef(oid) like '%loyalty_orders_threshold%'
        or pg_get_constraintdef(oid) like '%loyalty_discount_cap%'
        or pg_get_constraintdef(oid) like '%inactivity_no_response_threshold%'
        or pg_get_constraintdef(oid) like '%app_latest_version_code%'
        or pg_get_constraintdef(oid) like '%app_min_supported_version_code%'
        or pg_get_constraintdef(oid) like '%app_update_mode%'
        or pg_get_constraintdef(oid) like '%maintenance_mode%'
      )
  loop
    execute format('alter table public.settings drop constraint %I', v_con.conname);
  end loop;

  alter table public.settings
    add constraint settings_customer_normal_commission_type_check
      check (customer_normal_commission_type in ('percentage', 'fixed')),
    add constraint settings_customer_normal_commission_value_check
      check (customer_normal_commission_value >= 0),
    add constraint settings_worker_no_dashboard_commission_type_check
      check (worker_no_dashboard_commission_type in ('percentage', 'fixed')),
    add constraint settings_worker_no_dashboard_commission_value_check
      check (worker_no_dashboard_commission_value >= 0),
    add constraint settings_customer_emergency_commission_type_check
      check (customer_emergency_commission_type in ('percentage', 'fixed')),
    add constraint settings_customer_emergency_commission_value_check
      check (customer_emergency_commission_value >= 0),
    add constraint settings_employee_commission_type_check
      check (employee_commission_type in ('percentage', 'fixed')),
    add constraint settings_employee_commission_value_check
      check (employee_commission_value >= 0),
    add constraint settings_loyalty_orders_threshold_check
      check (loyalty_orders_threshold >= 1),
    add constraint settings_loyalty_discount_cap_check
      check (loyalty_discount_cap >= 0),
    add constraint settings_inactivity_no_response_threshold_check
      check (inactivity_no_response_threshold >= 1),
    add constraint settings_app_latest_version_code_check
      check (app_latest_version_code >= 1),
    add constraint settings_app_min_supported_version_code_check
      check (app_min_supported_version_code >= 1),
    add constraint settings_app_update_mode_check
      check (app_update_mode in ('none', 'optional', 'force')),
    add constraint settings_maintenance_mode_check
      check (maintenance_mode in ('off', 'pause_orders', 'full'));
end $$;

-- 1.5) مولّد كود الموظف الرسمي (EMP-XXXXXX) وجدول مقدّمي الخدمة والموظفين (بدون أي حقول GPS نهائياً)
create or replace function public.generate_employee_code()
returns text
language plpgsql
volatile
security definer
set search_path = public, extensions
as $$
declare
  v_alphabet constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  v_bytes bytea;
  v_code text;
  v_i int;
begin
  loop
    v_bytes := gen_random_bytes(6);
    v_code := 'EMP-';
    for v_i in 0..5 loop
      v_code := v_code || substr(v_alphabet, (get_byte(v_bytes, v_i) % length(v_alphabet)) + 1, 1);
    end loop;
    if not exists (select 1 from public.workers where employee_code = v_code) then
      return v_code;
    end if;
  end loop;
end;
$$;

create table if not exists public.workers (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique references auth.users(id) on delete set null,
  full_name text not null,
  gender text not null default 'male' check (gender in ('male', 'female')),
  trade_ids uuid[] not null default '{}',
  trades_custom text[] not null default '{}',
  experience_years int not null default 0 check (experience_years >= 0),
  phone text not null unique,
  alt_phones text[] not null default '{}',
  governorate_id uuid not null references public.governorates(id),
  district_id uuid references public.districts(id),
  custom_area_text text,
  exact_address_landmarks text not null default '',
  home_origin text not null default '',
  id_doc_type text not null check (id_doc_type in ('national_id', 'passport')),
  id_front_path text not null default '',
  id_back_path text,
  avatar_path text,
  bio text check (bio is null or char_length(bio) <= 300),
  work_photo_paths text[] not null default '{}',
  status text not null default 'pending_review'
    check (status in ('pending_review', 'needs_docs', 'approved', 'rejected', 'suspended', 'inactive')),
  review_note text,
  docs_resubmitted_at timestamptz,
  is_available_today boolean not null default true,
  profile_update_needs_review boolean not null default false,
  last_profile_update_at timestamptz,
  registered_by_agent_id uuid references auth.users(id) on delete set null,
  registered_by_agent_name text,
  admin_notes text,
  completed_orders_count int not null default 0 check (completed_orders_count >= 0),
  avg_rating numeric(3, 2) not null default 0 check (avg_rating >= 0 and avg_rating <= 5),
  fcm_tokens text[] not null default '{}',
  -- حقول النسخة 6.1
  worker_category text not null default 'craftsman'
    check (worker_category in ('craftsman', 'employee')),
  profile_mode text not null default 'no_dashboard'
    check (profile_mode in ('with_dashboard', 'no_dashboard')),
  is_read_only_mode boolean not null default false,
  weekly_availability jsonb,
  accepts_emergency boolean not null default false,
  portfolio_pdf_paths text[] not null default '{}',
  employee_code text unique,
  job_title text,
  specialization text,
  education_degree text,
  education_institution text,
  expected_salary numeric(12, 2),
  work_schedule_type text
    check (work_schedule_type is null or work_schedule_type in ('full_time', 'part_time', 'both')),
  employee_skills text[] not null default '{}',
  cv_path text,
  certificate_paths text[] not null default '{}',
  employee_availability_status text not null default 'available'
    check (employee_availability_status in ('available', 'hired')),
  warnings_count int not null default 0 check (warnings_count >= 0),
  no_response_count int not null default 0 check (no_response_count >= 0),
  reactivation_requested_at timestamptz,
  terms_accepted boolean not null default false,
  privacy_accepted boolean not null default false,
  policy_accepted_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_workers_status on public.workers(status);
create index if not exists idx_workers_governorate on public.workers(governorate_id);
create index if not exists idx_workers_district on public.workers(district_id);
create index if not exists idx_workers_agent on public.workers(registered_by_agent_id);
create index if not exists idx_workers_trade_ids on public.workers using gin(trade_ids);

-- ترقية آمنة للقواعد القائمة
alter table public.workers add column if not exists gender text not null default 'male';
alter table public.workers add column if not exists avatar_path text;
alter table public.workers add column if not exists bio text;
alter table public.workers add column if not exists review_note text;
alter table public.workers add column if not exists docs_resubmitted_at timestamptz;
alter table public.workers add column if not exists worker_category text not null default 'craftsman';
alter table public.workers add column if not exists profile_mode text not null default 'no_dashboard';
alter table public.workers add column if not exists is_read_only_mode boolean not null default false;
alter table public.workers add column if not exists weekly_availability jsonb;
alter table public.workers add column if not exists accepts_emergency boolean not null default false;
alter table public.workers add column if not exists portfolio_pdf_paths text[] not null default '{}';
alter table public.workers add column if not exists employee_code text;
alter table public.workers add column if not exists job_title text;
alter table public.workers add column if not exists specialization text;
alter table public.workers add column if not exists education_degree text;
alter table public.workers add column if not exists education_institution text;
alter table public.workers add column if not exists expected_salary numeric(12, 2);
alter table public.workers add column if not exists work_schedule_type text;
alter table public.workers add column if not exists employee_skills text[] not null default '{}';
alter table public.workers add column if not exists cv_path text;
alter table public.workers add column if not exists cv_mode text not null default 'pdf';
alter table public.workers add column if not exists cv_statement jsonb;
do $$
declare
  v_con text;
begin
  for v_con in
    select c.conname
    from pg_constraint c
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
    where c.conrelid = 'public.workers'::regclass
      and c.contype = 'c'
      and a.attname = 'cv_mode'
  loop
    execute format('alter table public.workers drop constraint if exists %I', v_con);
  end loop;
  alter table public.workers
    add constraint workers_cv_mode_check check (cv_mode in ('pdf', 'form', 'both'));
end $$;
alter table public.workers add column if not exists certificate_paths text[] not null default '{}';
alter table public.workers add column if not exists employee_availability_status text not null default 'available';
alter table public.workers add column if not exists warnings_count int not null default 0;
alter table public.workers add column if not exists no_response_count int not null default 0;
alter table public.workers add column if not exists reactivation_requested_at timestamptz;
alter table public.workers add column if not exists terms_accepted boolean not null default false;
alter table public.workers add column if not exists privacy_accepted boolean not null default false;
alter table public.workers add column if not exists policy_accepted_at timestamptz;

create unique index if not exists idx_workers_employee_code_unique
  on public.workers(employee_code)
  where employee_code is not null;
create index if not exists idx_workers_category_status
  on public.workers(worker_category, status);

do $$
declare
  v_con record;
begin
  -- إسقاط قيود CHECK القديمة على status و gender و bio و الحقول الجديدة ديناميكياً
  for v_con in
    select conname
    from pg_constraint
    where conrelid = 'public.workers'::regclass
      and contype = 'c'
      and (
        pg_get_constraintdef(oid) like '%pending_review%'
        or pg_get_constraintdef(oid) like '%gender%'
        or pg_get_constraintdef(oid) like '%char_length(bio)%'
        or pg_get_constraintdef(oid) like '%worker_category%'
        or pg_get_constraintdef(oid) like '%profile_mode%'
        or pg_get_constraintdef(oid) like '%work_schedule_type%'
        or pg_get_constraintdef(oid) like '%employee_availability_status%'
        or pg_get_constraintdef(oid) like '%warnings_count%'
        or pg_get_constraintdef(oid) like '%no_response_count%'
      )
  loop
    execute format('alter table public.workers drop constraint %I', v_con.conname);
  end loop;

  alter table public.workers
    add constraint workers_gender_check
      check (gender in ('male', 'female')),
    add constraint workers_bio_length_check
      check (bio is null or char_length(bio) <= 300),
    add constraint workers_status_check
      check (status in ('pending_review', 'needs_docs', 'approved', 'rejected', 'suspended', 'inactive')),
    add constraint workers_worker_category_check
      check (worker_category in ('craftsman', 'employee')),
    add constraint workers_profile_mode_check
      check (profile_mode in ('with_dashboard', 'no_dashboard')),
    add constraint workers_work_schedule_type_check
      check (work_schedule_type is null or work_schedule_type in ('full_time', 'part_time', 'both')),
    add constraint workers_employee_availability_status_check
      check (employee_availability_status in ('available', 'hired')),
    add constraint workers_warnings_count_check
      check (warnings_count >= 0),
    add constraint workers_no_response_count_check
      check (no_response_count >= 0);
end $$;

-- Backfill آمن للصفوف التاريخية: ربط auth_user_id => with_dashboard فقط إذا بقيت القيمة الافتراضية دون تحويل عكسي سابق
update public.workers
set profile_mode = 'with_dashboard'
where auth_user_id is not null
  and profile_mode = 'no_dashboard'
  and is_read_only_mode = false;

-- 1.6) مولّد كود طلب غير متسلسل (AWN-XXXXXX) + جدول الطلبات
create sequence if not exists public.order_code_seq start with 1001 increment by 1;

create or replace function public.generate_order_code()
returns text
language plpgsql
volatile
security definer
set search_path = public, extensions
as $$
declare
  v_alphabet constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  v_bytes bytea;
  v_code text;
  v_i int;
begin
  loop
    v_bytes := gen_random_bytes(6);
    v_code := 'AWN-';
    for v_i in 0..5 loop
      v_code := v_code || substr(v_alphabet, (get_byte(v_bytes, v_i) % length(v_alphabet)) + 1, 1);
    end loop;
    if not exists (select 1 from public.orders where order_code = v_code) then
      return v_code;
    end if;
  end loop;
end;
$$;

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_code text not null unique default public.generate_order_code(),
  tracking_token uuid not null default gen_random_uuid(),
  customer_name text not null,
  customer_phone text not null,
  governorate_id uuid not null references public.governorates(id),
  district_id uuid references public.districts(id),
  custom_area_text text,
  customer_address_notes text not null default '',
  trade_id uuid references public.trades(id),
  custom_trade_text text,
  details text not null default '',
  trade_extra_answers jsonb,
  preferred_time text not null default '',
  preferred_worker_gender text not null default 'any'
    check (preferred_worker_gender in ('any', 'male', 'female')),
  is_emergency boolean not null default false,
  order_photo_path text,
  status text not null default 'new'
    check (status in (
      'new',
      'awaiting_worker_quote',
      'worker_quoted',
      'quoted',
      'payment_submitted',
      'confirmed',
      'on_the_way',
      'arrived',
      'pending_admin_review',
      'completed',
      'cancelled'
    )),
  assigned_worker_id uuid references public.workers(id) on delete set null,
  worker_wage numeric(12, 2),
  commission_amount numeric(12, 2),
  final_price numeric(12, 2),
  scheduled_at_note text,
  disclaimer_accepted boolean not null default false,
  payment_receipt_path text,
  payment_verified boolean not null default false,
  awaiting_worker_quote_at timestamptz,
  worker_quoted_at timestamptz,
  quoted_at timestamptz,
  payment_submitted_at timestamptz,
  confirmed_at timestamptz,
  on_the_way_at timestamptz,
  arrived_at timestamptz,
  pending_admin_review_at timestamptz,
  worker_marked_done_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz,
  customer_confirmed_at timestamptz,
  rated_at timestamptz,
  customer_rating int check (customer_rating is null or (customer_rating >= 1 and customer_rating <= 5)),
  customer_feedback text,
  cancellation_fee numeric(12, 2),
  refund_amount numeric(12, 2),
  cancellation_note text,
  worker_payout_status text not null default 'unpaid'
    check (worker_payout_status in ('unpaid', 'paid')),
  payout_method text
    check (payout_method is null or payout_method in ('jaib', 'other_wallet', 'hawala')),
  payout_ref_number text,
  transfer_fee_note text,
  payout_date timestamptz,
  admin_notes text,
  -- حقول النسخة 6.1
  order_type text not null default 'daily'
    check (order_type in ('daily', 'employee')),
  preferred_time_mode text not null default 'preset'
    check (preferred_time_mode in ('preset', 'manual')),
  preferred_date date,
  preferred_time_manual text,
  preferred_time_note text,
  is_remote_service boolean not null default false,
  customer_lat double precision,
  customer_lng double precision,
  show_gps_to_worker boolean not null default false,
  customer_budget_estimate numeric(12, 2)
    check (customer_budget_estimate is null or customer_budget_estimate >= 0),
  proposed_worker_schedule text,
  declined_worker_ids uuid[] not null default '{}',
  worker_quote_decline_reason text,
  worker_profile_mode_snapshot text
    check (worker_profile_mode_snapshot is null or worker_profile_mode_snapshot in ('with_dashboard', 'no_dashboard')),
  customer_commission_type_snapshot text
    check (customer_commission_type_snapshot is null or customer_commission_type_snapshot in ('percentage', 'fixed')),
  customer_commission_rate_snapshot numeric(12, 2),
  customer_commission_base_snapshot numeric(12, 2),
  customer_commission_snapshot numeric(12, 2),
  worker_commission_type_snapshot text
    check (worker_commission_type_snapshot is null or worker_commission_type_snapshot in ('percentage', 'fixed')),
  worker_commission_rate_snapshot numeric(12, 2),
  worker_commission_snapshot numeric(12, 2),
  loyalty_discount_applied boolean not null default false,
  loyalty_discount_amount numeric(12, 2) not null default 0 check (loyalty_discount_amount >= 0),
  emergency_speed_bonus numeric(12, 2) not null default 0 check (emergency_speed_bonus >= 0),
  warning_deduction_amount numeric(12, 2) not null default 0 check (warning_deduction_amount >= 0),
  transfer_fee_amount numeric(12, 2) not null default 0 check (transfer_fee_amount >= 0),
  company_name text,
  company_contact_person text,
  requested_job_title text,
  requested_specialization text,
  requested_experience_years int,
  requested_education text,
  requested_work_schedule text
    check (requested_work_schedule is null or requested_work_schedule in ('full_time', 'part_time', 'both')),
  proposed_salary numeric(12, 2),
  agreed_salary numeric(12, 2),
  work_location_text text,
  cv_unlocked_after_payment boolean not null default false,
  no_refund_policy_accepted boolean not null default false,
  terms_accepted boolean not null default false,
  privacy_accepted boolean not null default false,
  policy_accepted_at timestamptz,
  payment_rejection_reason text,
  payment_rejected_at timestamptz,
  order_source text not null default 'web'
    check (order_source in ('web', 'phone', 'whatsapp', 'admin')),
  preferred_worker_id uuid references public.workers(id) on delete set null,
  created_at timestamptz not null default now()
);

-- ترقية آمنة للقواعد القائمة: أعمدة دورة حياة الطلب وكود غير متسلسل وحقول v6.1
alter table public.orders alter column order_code set default public.generate_order_code();
alter table public.orders add column if not exists preferred_worker_gender text not null default 'any';
alter table public.orders add column if not exists awaiting_worker_quote_at timestamptz;
alter table public.orders add column if not exists worker_quoted_at timestamptz;
alter table public.orders add column if not exists quoted_at timestamptz;
alter table public.orders add column if not exists payment_submitted_at timestamptz;
alter table public.orders add column if not exists confirmed_at timestamptz;
alter table public.orders add column if not exists on_the_way_at timestamptz;
alter table public.orders add column if not exists arrived_at timestamptz;
alter table public.orders add column if not exists pending_admin_review_at timestamptz;
alter table public.orders add column if not exists completed_at timestamptz;
alter table public.orders add column if not exists cancelled_at timestamptz;
alter table public.orders add column if not exists customer_confirmed_at timestamptz;
alter table public.orders add column if not exists rated_at timestamptz;

alter table public.orders add column if not exists order_type text not null default 'daily';
alter table public.orders add column if not exists preferred_time_mode text not null default 'preset';
alter table public.orders add column if not exists preferred_date date;
alter table public.orders add column if not exists preferred_time_manual text;
alter table public.orders add column if not exists preferred_time_note text;
alter table public.orders add column if not exists is_remote_service boolean not null default false;
alter table public.orders add column if not exists customer_lat double precision;
alter table public.orders add column if not exists customer_lng double precision;
alter table public.orders add column if not exists show_gps_to_worker boolean not null default false;
alter table public.orders add column if not exists customer_budget_estimate numeric(12, 2);
alter table public.orders add column if not exists proposed_worker_schedule text;
alter table public.orders add column if not exists declined_worker_ids uuid[] not null default '{}';
alter table public.orders add column if not exists worker_quote_decline_reason text;
alter table public.orders add column if not exists worker_profile_mode_snapshot text;
alter table public.orders add column if not exists customer_commission_type_snapshot text;
alter table public.orders add column if not exists customer_commission_rate_snapshot numeric(12, 2);
alter table public.orders add column if not exists customer_commission_base_snapshot numeric(12, 2);
alter table public.orders add column if not exists customer_commission_snapshot numeric(12, 2);
alter table public.orders add column if not exists worker_commission_type_snapshot text;
alter table public.orders add column if not exists worker_commission_rate_snapshot numeric(12, 2);
alter table public.orders add column if not exists worker_commission_snapshot numeric(12, 2);
alter table public.orders add column if not exists loyalty_discount_applied boolean not null default false;
alter table public.orders add column if not exists loyalty_discount_amount numeric(12, 2) not null default 0;
alter table public.orders add column if not exists emergency_speed_bonus numeric(12, 2) not null default 0;
alter table public.orders add column if not exists warning_deduction_amount numeric(12, 2) not null default 0;
alter table public.orders add column if not exists transfer_fee_amount numeric(12, 2) not null default 0;
alter table public.orders add column if not exists company_name text;
alter table public.orders add column if not exists company_contact_person text;
alter table public.orders add column if not exists requested_job_title text;
alter table public.orders add column if not exists requested_specialization text;
alter table public.orders add column if not exists requested_experience_years int;
alter table public.orders add column if not exists requested_education text;
alter table public.orders add column if not exists requested_work_schedule text;
alter table public.orders add column if not exists proposed_salary numeric(12, 2);
alter table public.orders add column if not exists agreed_salary numeric(12, 2);
alter table public.orders add column if not exists work_location_text text;
alter table public.orders add column if not exists cv_unlocked_after_payment boolean not null default false;
alter table public.orders add column if not exists no_refund_policy_accepted boolean not null default false;
alter table public.orders add column if not exists terms_accepted boolean not null default false;
alter table public.orders add column if not exists privacy_accepted boolean not null default false;
alter table public.orders add column if not exists policy_accepted_at timestamptz;
alter table public.orders add column if not exists payment_rejection_reason text;
alter table public.orders add column if not exists payment_rejected_at timestamptz;
alter table public.orders add column if not exists order_source text not null default 'web';
alter table public.orders add column if not exists preferred_worker_id uuid references public.workers(id) on delete set null;

create index if not exists idx_orders_status on public.orders(status);
create index if not exists idx_orders_code on public.orders(order_code);
create index if not exists idx_orders_worker on public.orders(assigned_worker_id);
create index if not exists idx_orders_created_at on public.orders(created_at desc);
create index if not exists idx_orders_customer_phone on public.orders(customer_phone);
create index if not exists idx_orders_order_type on public.orders(order_type);

do $$
declare
  v_con record;
begin
  for v_con in
    select conname
    from pg_constraint
    where conrelid = 'public.orders'::regclass
      and contype = 'c'
      and (
        pg_get_constraintdef(oid) like '%payment_submitted%'
        or pg_get_constraintdef(oid) like '%preferred_worker_gender%'
        or pg_get_constraintdef(oid) like '%order_type%'
        or pg_get_constraintdef(oid) like '%preferred_time_mode%'
        or pg_get_constraintdef(oid) like '%customer_budget_estimate%'
        or pg_get_constraintdef(oid) like '%worker_profile_mode_snapshot%'
        or pg_get_constraintdef(oid) like '%customer_commission_type_snapshot%'
        or pg_get_constraintdef(oid) like '%worker_commission_type_snapshot%'
        or pg_get_constraintdef(oid) like '%loyalty_discount_amount%'
        or pg_get_constraintdef(oid) like '%emergency_speed_bonus%'
        or pg_get_constraintdef(oid) like '%warning_deduction_amount%'
        or pg_get_constraintdef(oid) like '%transfer_fee_amount%'
        or pg_get_constraintdef(oid) like '%requested_work_schedule%'
        or pg_get_constraintdef(oid) like '%order_source%'
      )
  loop
    execute format('alter table public.orders drop constraint %I', v_con.conname);
  end loop;

  alter table public.orders
    add constraint orders_status_check
      check (status in (
        'new',
        'awaiting_worker_quote',
        'worker_quoted',
        'quoted',
        'payment_submitted',
        'confirmed',
        'on_the_way',
        'arrived',
        'pending_admin_review',
        'completed',
        'cancelled'
      )),
    add constraint orders_preferred_worker_gender_check
      check (preferred_worker_gender in ('any', 'male', 'female')),
    add constraint orders_order_type_check
      check (order_type in ('daily', 'employee')),
    add constraint orders_preferred_time_mode_check
      check (preferred_time_mode in ('preset', 'manual')),
    add constraint orders_customer_budget_estimate_check
      check (customer_budget_estimate is null or customer_budget_estimate >= 0),
    add constraint orders_worker_profile_mode_snapshot_check
      check (worker_profile_mode_snapshot is null or worker_profile_mode_snapshot in ('with_dashboard', 'no_dashboard')),
    add constraint orders_customer_commission_type_snapshot_check
      check (customer_commission_type_snapshot is null or customer_commission_type_snapshot in ('percentage', 'fixed')),
    add constraint orders_worker_commission_type_snapshot_check
      check (worker_commission_type_snapshot is null or worker_commission_type_snapshot in ('percentage', 'fixed')),
    add constraint orders_loyalty_discount_amount_check
      check (loyalty_discount_amount >= 0),
    add constraint orders_emergency_speed_bonus_check
      check (emergency_speed_bonus >= 0),
    add constraint orders_warning_deduction_amount_check
      check (warning_deduction_amount >= 0),
    add constraint orders_transfer_fee_amount_check
      check (transfer_fee_amount >= 0),
    add constraint orders_requested_work_schedule_check
      check (requested_work_schedule is null or requested_work_schedule in ('full_time', 'part_time', 'both')),
    add constraint orders_order_source_check
      check (order_source in ('web', 'phone', 'whatsapp', 'admin'));
end $$;

-- 1.7) إشعارات العمال (مع Realtime)
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  worker_id uuid not null references public.workers(id) on delete cascade,
  order_id uuid references public.orders(id) on delete set null,
  title text not null,
  body text not null,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_notifications_worker on public.notifications(worker_id, created_at desc);

-- 1.8) جدول إنذارات مقدّمي الخدمة (worker_warnings)
create table if not exists public.worker_warnings (
  id uuid primary key default gen_random_uuid(),
  worker_id uuid not null references public.workers(id) on delete cascade,
  order_id uuid references public.orders(id) on delete set null,
  reason text not null,
  deduction_amount numeric(12, 2) not null default 0 check (deduction_amount >= 0),
  is_active boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create index if not exists idx_worker_warnings_worker on public.worker_warnings(worker_id, is_active, created_at desc);
create index if not exists idx_worker_warnings_order on public.worker_warnings(order_id);

-- 1.9) جدول رسائل الدردشة داخل الطلب اليومي (order_messages)
create table if not exists public.order_messages (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  sender_role text not null check (sender_role in ('customer', 'worker', 'admin')),
  sender_profile_id uuid references public.profiles(id) on delete set null,
  body text not null check (char_length(body) between 1 and 1000),
  is_read_by_customer boolean not null default false,
  is_read_by_worker boolean not null default false,
  is_read_by_admin boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_order_messages_order on public.order_messages(order_id, created_at asc);

-- 1.10) جدول مخالفات الدردشة (chat_violations)
create table if not exists public.chat_violations (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  sender_role text not null check (sender_role in ('customer', 'worker')),
  sender_phone text,
  sender_worker_id uuid references public.workers(id) on delete set null,
  attempted_body text not null,
  violation_type text not null,
  matched_reason text not null,
  is_reviewed boolean not null default false,
  reviewed_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_chat_violations_order on public.chat_violations(order_id, created_at desc);
create index if not exists idx_chat_violations_reviewed on public.chat_violations(is_reviewed, created_at desc);

-- 1.11) جدول الأرقام المحظورة (blocked_phones)
create table if not exists public.blocked_phones (
  phone text primary key,
  reason text not null,
  source_violation_id uuid references public.chat_violations(id) on delete set null,
  blocked_by uuid references public.profiles(id) on delete set null,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists idx_blocked_phones_active on public.blocked_phones(is_active);

-- 1.12) جدول طلبات حذف الحساب والبيانات (account_deletion_requests)
create table if not exists public.account_deletion_requests (
  id uuid primary key default gen_random_uuid(),
  requester_type text not null check (requester_type in ('worker', 'web_visitor')),
  worker_id uuid references public.workers(id) on delete set null,
  full_name text not null,
  phone text not null,
  reason text,
  has_open_orders_snapshot boolean not null default false,
  has_unpaid_balance_snapshot boolean not null default false,
  status text not null default 'pending'
    check (status in ('pending', 'processing', 'completed', 'rejected')),
  admin_notes text,
  requested_at timestamptz not null default now(),
  processed_at timestamptz
);

create index if not exists idx_account_deletion_status on public.account_deletion_requests(status, requested_at desc);

-- ----------------------------------------------------------------------------
-- 2) دوال مساعدة لصلاحيات الأدوار وتنظيف أرقام الهواتف وفلتر الدردشة والشارات
-- ----------------------------------------------------------------------------

create or replace function public.normalize_yemen_phone(p_phone text)
returns text
language plpgsql
immutable
as $$
declare
  v_digits text;
begin
  v_digits := translate(
    coalesce(p_phone, ''),
    '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹',
    '01234567890123456789'
  );
  v_digits := regexp_replace(v_digits, '[^0-9]', '', 'g');
  if v_digits = '' then
    return '';
  end if;
  if left(v_digits, 5) = '00967' then
    v_digits := substr(v_digits, 6);
  elsif left(v_digits, 3) = '967' and length(v_digits) >= 12 then
    v_digits := substr(v_digits, 4);
  end if;
  if left(v_digits, 1) = '0' and length(v_digits) = 10 then
    v_digits := substr(v_digits, 2);
  end if;
  if length(v_digits) = 9 and left(v_digits, 1) = '7' then
    return '967' || v_digits;
  end if;
  return v_digits;
end;
$$;

-- إبقاء normalize_ye_phone متوافقة عكسياً وموحّدة مع normalize_yemen_phone
create or replace function public.normalize_ye_phone(p_raw text)
returns text
language sql
immutable
as $$
  select public.normalize_yemen_phone(p_raw);
$$;

create or replace function public.normalize_arabic_text(p_text text)
returns text
language plpgsql
immutable
as $$
declare
  v_out text;
begin
  v_out := lower(coalesce(p_text, ''));
  -- إزالة التشكيل والتطويل وعلامات العرض الصفرية
  v_out := regexp_replace(v_out, '[\u064B-\u065F\u0670\u06D6-\u06ED\u0640\u200B-\u200F\u202A-\u202E\u2060\uFEFF]', '', 'g');
  -- تحويل الأرقام العربية/الفارسية
  v_out := translate(v_out, '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789');
  -- توحيد الألف والتاء المربوطة والألف المقصورة
  v_out := regexp_replace(v_out, '[أإآٱ]', 'ا', 'g');
  v_out := replace(v_out, 'ة', 'ه');
  v_out := replace(v_out, 'ى', 'ي');
  v_out := regexp_replace(v_out, '\s+', ' ', 'g');
  return btrim(v_out);
end;
$$;

create or replace function public.check_chat_message_content(p_text text)
returns jsonb
language plpgsql
immutable
as $$
declare
  v_raw text;
  v_clean text;
  v_compact text;
  v_ar text;
  v_phrase text;
  v_phrases text[] := array[
    'رقمي',
    'واتس',
    'واتساب',
    'تيليجرام',
    'تلقرام',
    'تواصل بره',
    'خارج التطبيق',
    'انستا',
    'فيسبوك',
    'صفر سبعه',
    'سبعه سبعه',
    'سبعه ثلاثه',
    'سبعه واحد'
  ];
begin
  v_raw := coalesce(p_text, '');
  -- تحويل الأرقام العربية/الفارسية وإزالة التشكيل والتطويل وعلامات العرض الصفرية مع إبقاء المسافات والنقاط لفحص الروابط
  v_clean := lower(translate(v_raw, '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789'));
  v_clean := regexp_replace(v_clean, '[\u064B-\u065F\u0670\u06D6-\u06ED\u0640\u200B-\u200F\u202A-\u202E\u2060\uFEFF]', '', 'g');
  v_clean := regexp_replace(v_clean, '\s+', ' ', 'g');

  -- نسخة مضغوطة بلا مسافات أو فواصل لكشف الأرقام المموّهة
  v_compact := regexp_replace(v_clean, '[\s.\-_/+,\(\)،؛:]+', '', 'g');

  -- 1) فحص الرمز @
  if position('@' in v_clean) > 0 then
    return jsonb_build_object(
      'blocked', true,
      'violation_type', 'social_handle',
      'matched_reason', 'ممنوع إرسال معرفات أو علامة @ داخل الدردشة.'
    );
  end if;

  -- 2) فحص الروابط والنطاقات
  if v_clean ~ '(https?://|www\.|wa\.me|t\.me|bit\.ly|\.(com|ye|net|org|me|io)([^a-z0-9]|$))'
     or v_compact ~ '(https?://|www\.|wame/|tme/|bitly/)'
  then
    return jsonb_build_object(
      'blocked', true,
      'violation_type', 'external_link',
      'matched_reason', 'ممنوع إرسال الروابط أو النطاقات الخارجية داخل الدردشة.'
    );
  end if;

  -- 3) فحص البادئات الهاتفية اليمنية (967 متبوعاً بـ 70/71/73/77/78، أو 70/71/73/77/78 + 5 أرقام فأكثر)
  if v_compact ~ '9677[01378]' or v_compact ~ '7[01378][0-9]{5,}' then
    return jsonb_build_object(
      'blocked', true,
      'violation_type', 'phone_number',
      'matched_reason', 'ممنوع مشاركة أرقام الهواتف أو بادئات الاتصال داخل الدردشة.'
    );
  end if;

  -- 4) أي تسلسل من 8 أرقام متتالية فأكثر بعد التطبيع
  if v_compact ~ '[0-9]{8,}' then
    return jsonb_build_object(
      'blocked', true,
      'violation_type', 'digit_sequence',
      'matched_reason', 'ممنوع إرسال تسلسلات أرقام طويلة (8 أرقام فأكثر) داخل الدردشة.'
    );
  end if;

  -- 5) عبارات التحايل ومحاولة التواصل خارج التطبيق
  v_ar := public.normalize_arabic_text(v_raw);
  foreach v_phrase in array v_phrases loop
    if position(v_phrase in v_ar) > 0 then
      return jsonb_build_object(
        'blocked', true,
        'violation_type', 'evasion_phrase',
        'matched_reason', 'تم رصد عبارة تشير إلى التواصل خارج تطبيق عون.'
      );
    end if;
  end loop;

  return jsonb_build_object(
    'blocked', false,
    'violation_type', null,
    'matched_reason', null
  );
end;
$$;

create or replace function public.compute_worker_badge_json(
  p_status text,
  p_completed_count int,
  p_avg_rating numeric,
  p_has_active_warning boolean default false
)
returns jsonb
language plpgsql
immutable
as $$
declare
  v_count int := coalesce(p_completed_count, 0);
  v_rating numeric := coalesce(p_avg_rating, 0);
begin
  if coalesce(p_has_active_warning, false) or p_status <> 'approved' then
    return null;
  end if;

  if v_count >= 50 and v_rating >= 4.5 then
    return jsonb_build_object('id', 'elite', 'label', 'نخبة عون');
  elsif v_count >= 25 then
    return jsonb_build_object('id', 'pro', 'label', 'محترف عون');
  elsif v_count >= 10 then
    return jsonb_build_object('id', 'active', 'label', 'حرفي نشيط');
  elsif v_count >= 3 then
    return jsonb_build_object('id', 'reliable', 'label', 'مُنجِز موثوق');
  else
    return jsonb_build_object('id', 'verified', 'label', 'موثّق');
  end if;
end;
$$;

create or replace function public.current_user_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select p.role
  from public.profiles p
  where p.id = auth.uid()
    and p.is_active = true
  limit 1;
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.current_user_role() = 'admin', false);
$$;

create or replace function public.is_agent()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.current_user_role() = 'agent', false);
$$;

create or replace function public.is_worker()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.current_user_role() = 'worker', false);
$$;

-- ----------------------------------------------------------------------------
-- 3) Triggers لحماية بيانات العمال وتفعيل المراجعة التلقائية والإنذارات
-- ----------------------------------------------------------------------------

-- تنظيف وتوحيد بيانات profiles قبل الإدخال/التعديل
create or replace function public.profiles_before_write_normalize()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.username is not null then
    new.username := nullif(regexp_replace(lower(btrim(new.username)), '\s+', '', 'g'), '');
  end if;

  if new.phone is not null and btrim(new.phone) <> '' then
    new.phone := public.normalize_yemen_phone(new.phone);
  else
    new.phone := '';
  end if;

  if new.gender is null or new.gender not in ('male', 'female') then
    new.gender := 'male';
  end if;

  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_before_write_normalize on public.profiles;
create trigger trg_profiles_before_write_normalize
before insert or update on public.profiles
for each row execute function public.profiles_before_write_normalize();

-- توليد employee_code العشوائي تلقائياً للموظف الرسمي (B2B) عند غيابه
create or replace function public.workers_assign_employee_code()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.worker_category = 'employee' and nullif(btrim(coalesce(new.employee_code, '')), '') is null then
    new.employee_code := public.generate_employee_code();
  end if;
  return new;
end;
$$;

drop trigger if exists trg_workers_assign_employee_code on public.workers;
create trigger trg_workers_assign_employee_code
before insert or update on public.workers
for each row execute function public.workers_assign_employee_code();

create or replace function public.workers_before_insert_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prefix text;
  v_path text;
begin
  new.phone := public.normalize_yemen_phone(new.phone);

  if new.worker_category is null or new.worker_category not in ('craftsman', 'employee') then
    new.worker_category := 'craftsman';
  end if;

  if new.terms_accepted and new.privacy_accepted and new.policy_accepted_at is null then
    new.policy_accepted_at := now();
  end if;

  if not public.is_admin() then
    new.status := 'pending_review';
    new.review_note := null;
    new.docs_resubmitted_at := null;
    new.admin_notes := null;
    new.completed_orders_count := 0;
    new.avg_rating := 0;
    new.profile_update_needs_review := false;
    new.is_read_only_mode := false;
    new.warnings_count := 0;
    new.no_response_count := 0;
    new.reactivation_requested_at := null;
    new.employee_availability_status := 'available';

    if public.is_agent() then
      v_prefix := 'agent-uploads/' || auth.uid()::text || '/';
      if new.id_front_path is not null and btrim(new.id_front_path) <> '' then
        if position('..' in new.id_front_path) > 0 or left(new.id_front_path, length(v_prefix)) <> v_prefix then
          raise exception 'مسار صورة الوثيقة غير مصرح به لهذا المندوب.';
        end if;
      end if;
      if new.id_back_path is not null and btrim(new.id_back_path) <> '' then
        if position('..' in new.id_back_path) > 0 or left(new.id_back_path, length(v_prefix)) <> v_prefix then
          raise exception 'مسار صورة الوثيقة الخلفية غير مصرح به لهذا المندوب.';
        end if;
      end if;
      if new.cv_path is not null and btrim(new.cv_path) <> '' then
        if position('..' in new.cv_path) > 0 or left(new.cv_path, length(v_prefix)) <> v_prefix then
          raise exception 'مسار ملف السيرة الذاتية غير مصرح به لهذا المندوب.';
        end if;
      end if;
      foreach v_path in array coalesce(new.certificate_paths, '{}'::text[]) loop
        if btrim(v_path) <> '' and (position('..' in v_path) > 0 or left(v_path, length(v_prefix)) <> v_prefix) then
          raise exception 'أحد مسارات الشهادات غير مصرح به لهذا المندوب.';
        end if;
      end loop;
      foreach v_path in array coalesce(new.portfolio_pdf_paths, '{}'::text[]) loop
        if btrim(v_path) <> '' and (position('..' in v_path) > 0 or left(v_path, length(v_prefix)) <> v_prefix) then
          raise exception 'أحد مسارات ملفات الأعمال غير مصرح به لهذا المندوب.';
        end if;
      end loop;

      new.auth_user_id := null;
      new.profile_mode := 'no_dashboard';
      new.registered_by_agent_id := auth.uid();
      if new.registered_by_agent_name is null or btrim(new.registered_by_agent_name) = '' then
        select p.full_name into new.registered_by_agent_name
        from public.profiles p
        where p.id = auth.uid();
      end if;
    else
      -- التسجيل الذاتي: لا يُربط إلا بحساب الموقّع نفسه إن وجد
      if auth.uid() is not null then
        new.auth_user_id := auth.uid();
        new.profile_mode := 'with_dashboard';

        v_prefix := auth.uid()::text || '/';
        if new.id_front_path is not null and btrim(new.id_front_path) <> '' then
          if position('..' in new.id_front_path) > 0 or position('//' in new.id_front_path) > 0 or left(new.id_front_path, length('id-front/' || v_prefix)) <> 'id-front/' || v_prefix then
            raise exception 'مسار صورة الوثيقة غير مصرح به.';
          end if;
        end if;
        if new.id_back_path is not null and btrim(new.id_back_path) <> '' then
          if position('..' in new.id_back_path) > 0 or position('//' in new.id_back_path) > 0 or left(new.id_back_path, length('id-back/' || v_prefix)) <> 'id-back/' || v_prefix then
            raise exception 'مسار صورة الوثيقة الخلفية غير مصرح به.';
          end if;
        end if;
        if new.avatar_path is not null and btrim(new.avatar_path) <> '' then
          if position('..' in new.avatar_path) > 0 or position('//' in new.avatar_path) > 0 or left(new.avatar_path, length('avatars/' || v_prefix)) <> 'avatars/' || v_prefix then
            raise exception 'مسار الصورة الشخصية غير مصرح به.';
          end if;
        end if;
        if new.cv_path is not null and btrim(new.cv_path) <> '' then
          if position('..' in new.cv_path) > 0 or position('//' in new.cv_path) > 0 or left(new.cv_path, length('cv/' || v_prefix)) <> 'cv/' || v_prefix then
            raise exception 'مسار ملف السيرة الذاتية غير مصرح به.';
          end if;
        end if;
        foreach v_path in array coalesce(new.work_photo_paths, '{}'::text[]) loop
          if btrim(v_path) <> '' and (position('..' in v_path) > 0 or position('//' in v_path) > 0 or left(v_path, length('work-photos/' || v_prefix)) <> 'work-photos/' || v_prefix) then
            raise exception 'أحد مسارات صور الأعمال غير مصرح به.';
          end if;
        end loop;
        foreach v_path in array coalesce(new.portfolio_pdf_paths, '{}'::text[]) loop
          if btrim(v_path) <> '' and (position('..' in v_path) > 0 or position('//' in v_path) > 0 or left(v_path, length('portfolio-pdfs/' || v_prefix)) <> 'portfolio-pdfs/' || v_prefix) then
            raise exception 'أحد مسارات ملفات الأعمال غير مصرح به.';
          end if;
        end loop;
        foreach v_path in array coalesce(new.certificate_paths, '{}'::text[]) loop
          if btrim(v_path) <> '' and (position('..' in v_path) > 0 or position('//' in v_path) > 0 or left(v_path, length('certificates/' || v_prefix)) <> 'certificates/' || v_prefix) then
            raise exception 'أحد مسارات الشهادات غير مصرح به.';
          end if;
        end loop;

        insert into public.profiles (id, full_name, phone, gender, role, is_active)
        values (auth.uid(), new.full_name, new.phone, new.gender, 'worker', true)
        on conflict (id) do nothing;
      else
        new.auth_user_id := null;
        new.profile_mode := 'no_dashboard';
      end if;
      new.registered_by_agent_id := null;
      new.registered_by_agent_name := null;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_workers_before_insert_guard on public.workers;
create trigger trg_workers_before_insert_guard
before insert on public.workers
for each row execute function public.workers_before_insert_guard();

create or replace function public.workers_before_update_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_allow_agent_resubmit boolean := false;
  v_allow_worker_rpc boolean := false;
  v_allow_worker_doc_update boolean := false;
  v_allow_system boolean := false;
begin
  if not public.is_admin() then
    v_allow_system := current_setting('awn.allow_system_worker_update', true) = '1';
    if v_allow_system then
      return new;
    end if;

    v_allow_worker_doc_update := current_setting('awn.allow_worker_doc_update', true) = 'true';

    -- استثناء RPC إعادة رفع الوثائق من المندوب النشط صاحب السجل فقط
    v_allow_agent_resubmit :=
      current_setting('awn.allow_agent_doc_resubmit', true) = '1'
      and public.is_agent()
      and old.registered_by_agent_id = auth.uid()
      and old.status in ('needs_docs', 'rejected')
      and new.status = 'pending_review';

    if v_allow_agent_resubmit then
      if new.auth_user_id is distinct from old.auth_user_id
        or new.full_name is distinct from old.full_name
        or new.gender is distinct from old.gender
        or new.trade_ids is distinct from old.trade_ids
        or new.trades_custom is distinct from old.trades_custom
        or new.experience_years is distinct from old.experience_years
        or new.phone is distinct from old.phone
        or new.alt_phones is distinct from old.alt_phones
        or new.governorate_id is distinct from old.governorate_id
        or new.district_id is distinct from old.district_id
        or new.custom_area_text is distinct from old.custom_area_text
        or new.exact_address_landmarks is distinct from old.exact_address_landmarks
        or new.home_origin is distinct from old.home_origin
        or new.avatar_path is distinct from old.avatar_path
        or new.bio is distinct from old.bio
        or new.work_photo_paths is distinct from old.work_photo_paths
        or new.portfolio_pdf_paths is distinct from old.portfolio_pdf_paths
        or new.review_note is distinct from old.review_note
        or new.registered_by_agent_id is distinct from old.registered_by_agent_id
        or new.registered_by_agent_name is distinct from old.registered_by_agent_name
        or new.admin_notes is distinct from old.admin_notes
        or new.completed_orders_count is distinct from old.completed_orders_count
        or new.avg_rating is distinct from old.avg_rating
        or new.fcm_tokens is distinct from old.fcm_tokens
        or new.worker_category is distinct from old.worker_category
        or new.profile_mode is distinct from old.profile_mode
        or new.is_read_only_mode is distinct from old.is_read_only_mode
        or new.employee_code is distinct from old.employee_code
        or new.expected_salary is distinct from old.expected_salary
        or new.warnings_count is distinct from old.warnings_count
        or new.no_response_count is distinct from old.no_response_count
      then
        raise exception 'غير مسموح للمندوب بتعديل أي حقول خارج الوثائق المصرّح بها.';
      end if;
      return new;
    end if;

    -- استثناء RPCs العامل الآمنة (طلب إعادة التفعيل، تحديث جدول التوفر، تحديث جاهزية الموظف، تحديث الملف/السيرة)
    v_allow_worker_rpc := current_setting('awn.allow_worker_rpc', true) = '1'
      and old.auth_user_id = auth.uid();

    if v_allow_worker_rpc then
      if new.auth_user_id is distinct from old.auth_user_id
        or new.full_name is distinct from old.full_name
        or new.phone is distinct from old.phone
        or new.status is distinct from old.status
        or new.profile_mode is distinct from old.profile_mode
        or new.is_read_only_mode is distinct from old.is_read_only_mode
        or new.warnings_count is distinct from old.warnings_count
        or new.no_response_count is distinct from old.no_response_count
        or new.completed_orders_count is distinct from old.completed_orders_count
        or new.avg_rating is distinct from old.avg_rating
        or new.admin_notes is distinct from old.admin_notes
        or new.review_note is distinct from old.review_note
        or new.employee_code is distinct from old.employee_code
        or new.worker_category is distinct from old.worker_category
        or new.id_doc_type is distinct from old.id_doc_type
        or new.id_front_path is distinct from old.id_front_path
        or new.id_back_path is distinct from old.id_back_path
        or new.registered_by_agent_id is distinct from old.registered_by_agent_id
        or new.registered_by_agent_name is distinct from old.registered_by_agent_name
      then
        raise exception 'غير مسموح بتعديل الحقول المحمية.';
      end if;

      if not v_allow_worker_doc_update and (
        new.work_photo_paths is distinct from old.work_photo_paths
        or new.avatar_path is distinct from old.avatar_path
        or new.portfolio_pdf_paths is distinct from old.portfolio_pdf_paths
        or new.cv_path is distinct from old.cv_path
        or new.certificate_paths is distinct from old.certificate_paths
      ) then
        raise exception 'غير مسموح بتعديل مسارات الملفات إلا عبر الدوال المعتمدة.';
      end if;
      return new;
    end if;

    -- منع أي تعديل في وضع القراءة فقط أو الإيقاف
    if old.is_read_only_mode = true or old.status = 'suspended' then
      raise exception 'الحساب في وضع القراءة فقط أو موقوف حالياً ولا يمكن تعديله.';
    end if;

    -- منع العامل من تعديل أي حقول حساسة أو إدارية أو مسارات ملفات مباشرة
    if new.auth_user_id is distinct from old.auth_user_id
      or new.full_name is distinct from old.full_name
      or new.gender is distinct from old.gender
      or new.experience_years is distinct from old.experience_years
      or new.phone is distinct from old.phone
      or new.alt_phones is distinct from old.alt_phones
      or new.governorate_id is distinct from old.governorate_id
      or new.district_id is distinct from old.district_id
      or new.custom_area_text is distinct from old.custom_area_text
      or new.exact_address_landmarks is distinct from old.exact_address_landmarks
      or new.home_origin is distinct from old.home_origin
      or new.id_doc_type is distinct from old.id_doc_type
      or new.id_front_path is distinct from old.id_front_path
      or new.id_back_path is distinct from old.id_back_path
      or new.status is distinct from old.status
      or new.review_note is distinct from old.review_note
      or new.docs_resubmitted_at is distinct from old.docs_resubmitted_at
      or new.registered_by_agent_id is distinct from old.registered_by_agent_id
      or new.registered_by_agent_name is distinct from old.registered_by_agent_name
      or new.admin_notes is distinct from old.admin_notes
      or new.completed_orders_count is distinct from old.completed_orders_count
      or new.avg_rating is distinct from old.avg_rating
      or new.worker_category is distinct from old.worker_category
      or new.profile_mode is distinct from old.profile_mode
      or new.is_read_only_mode is distinct from old.is_read_only_mode
      or new.employee_code is distinct from old.employee_code
      or new.warnings_count is distinct from old.warnings_count
      or new.no_response_count is distinct from old.no_response_count
      or new.reactivation_requested_at is distinct from old.reactivation_requested_at
      or new.employee_availability_status is distinct from old.employee_availability_status
    then
      raise exception 'غير مسموح للعامل بتعديل البيانات الأساسية أو الإدارية.';
    end if;

    if not v_allow_worker_doc_update and (
      new.work_photo_paths is distinct from old.work_photo_paths
      or new.avatar_path is distinct from old.avatar_path
      or new.portfolio_pdf_paths is distinct from old.portfolio_pdf_paths
      or new.cv_path is distinct from old.cv_path
      or new.certificate_paths is distinct from old.certificate_paths
    ) then
      raise exception 'غير مسموح بتعديل مسارات الملفات والوثائق مباشرة.';
    end if;

    -- تفعيل المراجعة تلقائياً عند تغيير المهن أو صور/ملفات الأعمال أو الصورة الشخصية أو النبذة أو السيرة
    if new.trade_ids is distinct from old.trade_ids
      or new.trades_custom is distinct from old.trades_custom
      or new.work_photo_paths is distinct from old.work_photo_paths
      or new.portfolio_pdf_paths is distinct from old.portfolio_pdf_paths
      or new.avatar_path is distinct from old.avatar_path
      or new.bio is distinct from old.bio
      or new.cv_path is distinct from old.cv_path
      or new.certificate_paths is distinct from old.certificate_paths
    then
      new.profile_update_needs_review := true;
      new.last_profile_update_at := now();
    else
      new.profile_update_needs_review := old.profile_update_needs_review;
      new.last_profile_update_at := old.last_profile_update_at;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_workers_before_update_guard on public.workers;
create trigger trg_workers_before_update_guard
before update on public.workers
for each row execute function public.workers_before_update_guard();

-- مزامنة عداد الإنذارات النشطة ذرياً وإيقاف الحساب عند بلوغ 3 إنذارات نشطة فأكثر
create or replace function public.worker_warnings_sync_count()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_target_worker_id uuid;
  v_active_count int;
begin
  v_target_worker_id := case when tg_op = 'DELETE' then old.worker_id else new.worker_id end;
  if v_target_worker_id is null then
    return coalesce(new, old);
  end if;

  select count(*)::int into v_active_count
  from public.worker_warnings ww
  where ww.worker_id = v_target_worker_id
    and ww.is_active = true;

  perform set_config('awn.allow_system_worker_update', '1', true);
  update public.workers w
  set
    warnings_count = v_active_count,
    status = case
      when v_active_count >= 3 then 'suspended'
      else w.status
    end
  where w.id = v_target_worker_id;

  return coalesce(new, old);
end;
$$;

drop trigger if exists trg_worker_warnings_sync_count on public.worker_warnings;
create trigger trg_worker_warnings_sync_count
after insert or update or delete on public.worker_warnings
for each row execute function public.worker_warnings_sync_count();

-- تنظيف رقم هاتف العميل قبل إدخال الطلب وحماية الحقول الإدارية
create or replace function public.orders_before_insert_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.customer_phone := public.normalize_yemen_phone(new.customer_phone);

  if new.terms_accepted and new.privacy_accepted and new.policy_accepted_at is null then
    new.policy_accepted_at := now();
  end if;

  if not public.is_admin() then
    new.status := 'new';
    -- للطلبات اليومية لا يُسند عامل مباشرة عند الإنشاء؛ أما طلب الشركات فيسمح فقط بمعرف موظف معتمد
    if coalesce(new.order_type, 'daily') <> 'employee' then
      new.assigned_worker_id := null;
    elsif new.assigned_worker_id is not null and not exists (
      select 1 from public.workers w
      where w.id = new.assigned_worker_id
        and w.worker_category = 'employee'
        and w.status = 'approved'
    ) then
      new.assigned_worker_id := null;
    end if;

    new.worker_wage := null;
    new.commission_amount := null;
    new.final_price := null;
    new.payment_verified := false;
    new.disclaimer_accepted := false;
    new.worker_payout_status := 'unpaid';
    new.payout_method := null;
    new.payout_ref_number := null;
    new.payout_date := null;
    new.admin_notes := null;
    new.show_gps_to_worker := false;
    new.cv_unlocked_after_payment := false;
    new.loyalty_discount_applied := false;
    new.loyalty_discount_amount := 0;
    new.emergency_speed_bonus := 0;
    new.warning_deduction_amount := 0;
    new.transfer_fee_amount := 0;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_orders_before_insert_guard on public.orders;
create trigger trg_orders_before_insert_guard
before insert on public.orders
for each row execute function public.orders_before_insert_guard();

-- ضبط طوابع دورة حياة الطلب تلقائياً عند تغيير status (مع الحفاظ على كل الطوابع القديمة)
create or replace function public.orders_before_update_lifecycle()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status is distinct from old.status then
    if new.status = 'awaiting_worker_quote' and new.awaiting_worker_quote_at is null then
      new.awaiting_worker_quote_at := now();
    elsif new.status = 'worker_quoted' and new.worker_quoted_at is null then
      new.worker_quoted_at := now();
    elsif new.status = 'quoted' and new.quoted_at is null then
      new.quoted_at := now();
    elsif new.status = 'payment_submitted' and new.payment_submitted_at is null then
      new.payment_submitted_at := now();
    elsif new.status = 'confirmed' and new.confirmed_at is null then
      new.confirmed_at := now();
    elsif new.status = 'on_the_way' and new.on_the_way_at is null then
      new.on_the_way_at := now();
    elsif new.status = 'arrived' and new.arrived_at is null then
      new.arrived_at := now();
    elsif new.status = 'pending_admin_review' then
      if new.pending_admin_review_at is null then
        new.pending_admin_review_at := now();
      end if;
      if new.worker_marked_done_at is null then
        new.worker_marked_done_at := now();
      end if;
    elsif new.status = 'completed' and new.completed_at is null then
      new.completed_at := now();
    elsif new.status = 'cancelled' and new.cancelled_at is null then
      new.cancelled_at := now();
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_orders_before_update_lifecycle on public.orders;
create trigger trg_orders_before_update_lifecycle
before update on public.orders
for each row execute function public.orders_before_update_lifecycle();

-- تحديث عداد الطلبات المكتملة لدى مقدّم الخدمة بشكل ذرّي (atomic) للطلبات اليومية (order_type = 'daily')
create or replace function public.orders_sync_worker_completed_count()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_old_counted boolean;
  v_new_counted boolean;
begin
  if tg_op = 'INSERT' then
    if new.status = 'completed' and new.assigned_worker_id is not null and coalesce(new.order_type, 'daily') = 'daily' then
      perform set_config('awn.allow_system_worker_update', '1', true);
      update public.workers
      set completed_orders_count = completed_orders_count + 1
      where id = new.assigned_worker_id;
    end if;
    return new;
  end if;

  if tg_op = 'DELETE' then
    if old.status = 'completed' and old.assigned_worker_id is not null and coalesce(old.order_type, 'daily') = 'daily' then
      perform set_config('awn.allow_system_worker_update', '1', true);
      update public.workers
      set completed_orders_count = greatest(0, completed_orders_count - 1)
      where id = old.assigned_worker_id;
    end if;
    return old;
  end if;

  v_old_counted := (old.status = 'completed' and old.assigned_worker_id is not null and coalesce(old.order_type, 'daily') = 'daily');
  v_new_counted := (new.status = 'completed' and new.assigned_worker_id is not null and coalesce(new.order_type, 'daily') = 'daily');

  if v_old_counted and (
    not v_new_counted
    or new.assigned_worker_id is distinct from old.assigned_worker_id
  ) then
    perform set_config('awn.allow_system_worker_update', '1', true);
    update public.workers
    set completed_orders_count = greatest(0, completed_orders_count - 1)
    where id = old.assigned_worker_id;
  end if;

  if v_new_counted and (
    not v_old_counted
    or new.assigned_worker_id is distinct from old.assigned_worker_id
  ) then
    perform set_config('awn.allow_system_worker_update', '1', true);
    update public.workers
    set completed_orders_count = completed_orders_count + 1
    where id = new.assigned_worker_id;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_orders_sync_worker_completed_count on public.orders;
create trigger trg_orders_sync_worker_completed_count
after insert or update or delete on public.orders
for each row execute function public.orders_sync_worker_completed_count();

-- ----------------------------------------------------------------------------
-- 4) Views آمنة ومحدودة الصلاحيات
-- ----------------------------------------------------------------------------

-- 4.1) ملخص داخلي للمدير فقط (المناديب يستخدمون RPC الآمنة get_agent_registered_workers)
create or replace view public.agent_workers_summary
with (security_invoker = false)
as
select
  w.id,
  w.full_name,
  w.trade_ids,
  w.trades_custom,
  w.governorate_id,
  w.district_id,
  w.custom_area_text,
  w.status,
  w.created_at,
  w.gender
from public.workers w
where public.is_admin();

revoke all on public.agent_workers_summary from public, anon, authenticated;
grant select on public.agent_workers_summary to authenticated;

-- 4.2) عرض آمن لطلبات العامل المسندة (بدون هاتف أو عنوان أو سعر نهائي أو عمولة)
create or replace view public.worker_assigned_orders_view
with (security_invoker = false)
as
select
  o.id,
  o.order_code,
  coalesce(t.name, o.custom_trade_text, 'خدمة عامة') as service_name,
  trim(both ' — ' from concat_ws(' — ', g.name, coalesce(d.name, o.custom_area_text))) as general_area,
  o.preferred_time,
  o.scheduled_at_note,
  o.is_emergency,
  o.worker_wage,
  o.status,
  o.worker_payout_status,
  o.transfer_fee_note,
  o.cancellation_note,
  o.worker_marked_done_at,
  o.created_at
from public.orders o
join public.workers w on w.id = o.assigned_worker_id
left join public.trades t on t.id = o.trade_id
left join public.governorates g on g.id = o.governorate_id
left join public.districts d on d.id = o.district_id
where w.auth_user_id = auth.uid() or public.is_admin();

revoke all on public.worker_assigned_orders_view from public, anon;
grant select on public.worker_assigned_orders_view to authenticated;

-- ----------------------------------------------------------------------------
-- 5) تفعيل سياسات Row Level Security (RLS)
-- ----------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.governorates enable row level security;
alter table public.districts enable row level security;
alter table public.trade_categories enable row level security;
alter table public.trades enable row level security;
alter table public.settings enable row level security;
alter table public.workers enable row level security;
alter table public.orders enable row level security;
alter table public.notifications enable row level security;
alter table public.worker_warnings enable row level security;
alter table public.order_messages enable row level security;
alter table public.chat_violations enable row level security;
alter table public.blocked_phones enable row level security;
alter table public.account_deletion_requests enable row level security;

-- profiles (منع أي قراءة مباشرة لغير المسجّلين anon)
revoke all on table public.profiles from anon;

drop policy if exists "profiles_select_self_or_admin" on public.profiles;
create policy "profiles_select_self_or_admin"
  on public.profiles for select
  to authenticated
  using (id = auth.uid() or public.is_admin());

drop policy if exists "profiles_admin_all" on public.profiles;
create policy "profiles_admin_all"
  on public.profiles for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- governorates
drop policy if exists "governorates_public_read" on public.governorates;
create policy "governorates_public_read"
  on public.governorates for select
  to anon, authenticated
  using (is_active = true or public.is_admin());

drop policy if exists "governorates_admin_write" on public.governorates;
create policy "governorates_admin_write"
  on public.governorates for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- districts
drop policy if exists "districts_public_read" on public.districts;
create policy "districts_public_read"
  on public.districts for select
  to anon, authenticated
  using (is_active = true or public.is_admin());

drop policy if exists "districts_admin_write" on public.districts;
create policy "districts_admin_write"
  on public.districts for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- trade_categories
drop policy if exists "trade_categories_public_read" on public.trade_categories;
create policy "trade_categories_public_read"
  on public.trade_categories for select
  to anon, authenticated
  using (is_active = true or public.is_admin());

drop policy if exists "trade_categories_admin_write" on public.trade_categories;
create policy "trade_categories_admin_write"
  on public.trade_categories for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- trades
drop policy if exists "trades_public_read" on public.trades;
create policy "trades_public_read"
  on public.trades for select
  to anon, authenticated
  using (is_active = true or public.is_admin());

drop policy if exists "trades_admin_write" on public.trades;
create policy "trades_admin_write"
  on public.trades for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- settings
drop policy if exists "settings_public_read" on public.settings;
create policy "settings_public_read"
  on public.settings for select
  to anon, authenticated
  using (true);

drop policy if exists "settings_admin_update" on public.settings;
create policy "settings_admin_update"
  on public.settings for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- workers (لا قراءة عامة أبداً!)
drop policy if exists "workers_insert_pending" on public.workers;
create policy "workers_insert_pending"
  on public.workers for insert
  to anon, authenticated
  with check (status = 'pending_review');

drop policy if exists "workers_select_self_or_admin" on public.workers;
create policy "workers_select_self_or_admin"
  on public.workers for select
  to authenticated
  using (auth_user_id = auth.uid() or public.is_admin());

drop policy if exists "workers_update_self_limited" on public.workers;
create policy "workers_update_self_limited"
  on public.workers for update
  to authenticated
  using (auth_user_id = auth.uid())
  with check (auth_user_id = auth.uid());

drop policy if exists "workers_admin_all" on public.workers;
create policy "workers_admin_all"
  on public.workers for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- orders (لا SELECT ولا INSERT مباشر للعموم ولا للعمال — إنشاء الطلبات يتم عبر create_public_order فقط، والإدارة عبر orders_admin_all)
drop policy if exists "orders_insert_new_only" on public.orders;

drop policy if exists "orders_admin_all" on public.orders;
create policy "orders_admin_all"
  on public.orders for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- notifications
drop policy if exists "notifications_worker_select" on public.notifications;
create policy "notifications_worker_select"
  on public.notifications for select
  to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.workers w
      where w.id = notifications.worker_id
        and w.auth_user_id = auth.uid()
    )
  );

drop policy if exists "notifications_worker_mark_read" on public.notifications;
create policy "notifications_worker_mark_read"
  on public.notifications for update
  to authenticated
  using (
    exists (
      select 1 from public.workers w
      where w.id = notifications.worker_id
        and w.auth_user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.workers w
      where w.id = notifications.worker_id
        and w.auth_user_id = auth.uid()
    )
  );

drop policy if exists "notifications_admin_all" on public.notifications;
create policy "notifications_admin_all"
  on public.notifications for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- worker_warnings (admin فقط؛ مقدّم الخدمة يقرأ إنذاراته عبر RPC بدون created_by)
revoke all on table public.worker_warnings from anon;
drop policy if exists "worker_warnings_admin_all" on public.worker_warnings;
create policy "worker_warnings_admin_all"
  on public.worker_warnings for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- order_messages (admin فقط؛ العميل والعامل عبر RPC حصراً)
revoke all on table public.order_messages from anon;
drop policy if exists "order_messages_admin_all" on public.order_messages;
create policy "order_messages_admin_all"
  on public.order_messages for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- chat_violations (admin فقط)
revoke all on table public.chat_violations from anon;
drop policy if exists "chat_violations_admin_all" on public.chat_violations;
create policy "chat_violations_admin_all"
  on public.chat_violations for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- blocked_phones (admin فقط)
revoke all on table public.blocked_phones from anon;
drop policy if exists "blocked_phones_admin_all" on public.blocked_phones;
create policy "blocked_phones_admin_all"
  on public.blocked_phones for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- account_deletion_requests (admin فقط؛ الإنشاء عبر submit_account_deletion_request)
revoke all on table public.account_deletion_requests from anon;
drop policy if exists "account_deletion_requests_admin_all" on public.account_deletion_requests;
create policy "account_deletion_requests_admin_all"
  on public.account_deletion_requests for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ----------------------------------------------------------------------------
-- 6) دوال RPC الآمنة (SECURITY DEFINER)
-- ----------------------------------------------------------------------------

-- 6.0) إنشاء طلب جديد وإرجاع كود الطلب والتوكن فقط (بلا منح SELECT عام)
drop function if exists public.create_public_order(
  text, text, uuid, uuid, text, text, uuid, text, text, jsonb, text, boolean, text
);
drop function if exists public.create_public_order(
  text, text, uuid, uuid, text, text, uuid, text, text, jsonb, text, boolean, text, text
);
drop function if exists public.create_public_order(
  text, text, uuid, uuid, text, text, uuid, text, text, jsonb, text, boolean, text, text,
  text, text, date, text, text, double precision, double precision, numeric, boolean, boolean,
  text, text, text, text, int, text, text, numeric, text, boolean, uuid
);
drop function if exists public.create_public_order(
  text, text, uuid, uuid, text, text, uuid, text, text, jsonb, text, boolean, text, text,
  text, text, date, text, text, double precision, double precision, numeric, boolean, boolean,
  text, text, text, text, int, text, text, numeric, text, boolean, uuid, text
);

create or replace function public.create_public_order(
  p_customer_name text,
  p_customer_phone text,
  p_governorate_id uuid,
  p_district_id uuid default null,
  p_custom_area_text text default null,
  p_customer_address_notes text default '',
  p_trade_id uuid default null,
  p_custom_trade_text text default null,
  p_details text default '',
  p_trade_extra_answers jsonb default null,
  p_preferred_time text default '',
  p_is_emergency boolean default false,
  p_order_photo_path text default null,
  p_preferred_worker_gender text default 'any',
  p_order_type text default 'daily',
  p_preferred_time_mode text default 'preset',
  p_preferred_date date default null,
  p_preferred_time_manual text default null,
  p_preferred_time_note text default null,
  p_customer_lat double precision default null,
  p_customer_lng double precision default null,
  p_customer_budget_estimate numeric default null,
  p_terms_accepted boolean default false,
  p_privacy_accepted boolean default false,
  p_company_name text default null,
  p_company_contact_person text default null,
  p_requested_job_title text default null,
  p_requested_specialization text default null,
  p_requested_experience_years int default null,
  p_requested_education text default null,
  p_requested_work_schedule text default null,
  p_proposed_salary numeric default null,
  p_work_location_text text default null,
  p_no_refund_policy_accepted boolean default false,
  p_assigned_worker_id uuid default null,
  p_order_source text default 'web',
  p_preferred_worker_id uuid default null
)
returns table (
  id uuid,
  order_code text,
  tracking_token uuid,
  status text,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.orders;
  v_norm_phone text;
  v_preferred_gender text;
  v_photo_clean text;
  v_order_type text;
  v_time_mode text;
  v_is_remote boolean := false;
  v_emergency_enabled boolean := true;
  v_maintenance_mode text := 'off';
  v_order_source text := 'web';
  v_schedule text;
  v_assigned_worker uuid := null;
  v_preferred_worker uuid := null;
begin
  v_norm_phone := public.normalize_yemen_phone(p_customer_phone);

  v_order_source := case
    when p_order_source in ('phone', 'whatsapp', 'admin') and public.is_admin() then p_order_source
    else 'web'
  end;

  if exists (
    select 1 from public.blocked_phones bp
    where bp.phone = v_norm_phone and bp.is_active = true
  ) then
    raise exception 'عذراً، هذا الرقم محظور من إرسال طلبات جديدة. للاستفسار يرجى التواصل مع إدارة عون.';
  end if;

  select
    coalesce(s.emergency_enabled, true),
    coalesce(s.maintenance_mode, 'off')
  into v_emergency_enabled, v_maintenance_mode
  from public.settings s where s.id = 1;

  if v_maintenance_mode in ('pause_orders', 'full') and v_order_source = 'web' then
    raise exception 'استقبال الطلبات الجديدة متوقف مؤقتاً في الوقت الحالي.';
  end if;

  if coalesce(p_is_emergency, false) = true and v_emergency_enabled is not true and v_order_source = 'web' then
    raise exception 'خدمة الطوارئ متوقفة مؤقتاً في الوقت الحالي.';
  end if;

  v_order_type := case when p_order_type = 'employee' then 'employee' else 'daily' end;
  v_time_mode := case when p_preferred_time_mode = 'manual' then 'manual' else 'preset' end;
  v_preferred_gender := case
    when p_preferred_worker_gender in ('any', 'male', 'female') then p_preferred_worker_gender
    else 'any'
  end;
  v_schedule := case
    when p_requested_work_schedule in ('full_time', 'part_time', 'both') then p_requested_work_schedule
    else null
  end;

  v_photo_clean := nullif(btrim(coalesce(p_order_photo_path, '')), '');
  if v_photo_clean is not null and (
    position('..' in v_photo_clean) > 0
    or position('//' in v_photo_clean) > 0
    or left(v_photo_clean, 1) = '/'
    or left(v_photo_clean, 7) <> 'orders/'
  ) then
    raise exception 'مسار صورة الطلب غير مصرح به.';
  end if;

  -- استخراج إمكانية العمل عن بُعد من المهنة نفسها حصراً (وليس من الفئة فقط)
  if v_order_type = 'daily' and p_trade_id is not null then
    select coalesce(t.is_remote_allowed, false) into v_is_remote
    from public.trades t
    where t.id = p_trade_id;
    v_is_remote := coalesce(v_is_remote, false);
  end if;

  if v_order_type = 'employee' and p_assigned_worker_id is not null then
    select w.id into v_assigned_worker
    from public.workers w
    where w.id = p_assigned_worker_id
      and w.worker_category = 'employee'
      and w.status = 'approved'
    limit 1;
  end if;

  if v_order_type = 'daily' and p_preferred_worker_id is not null then
    select w.id into v_preferred_worker
    from public.workers w
    where w.id = p_preferred_worker_id
    limit 1;
  end if;

  insert into public.orders (
    order_code,
    customer_name,
    customer_phone,
    governorate_id,
    district_id,
    custom_area_text,
    customer_address_notes,
    trade_id,
    custom_trade_text,
    details,
    trade_extra_answers,
    preferred_time,
    preferred_worker_gender,
    is_emergency,
    order_photo_path,
    order_type,
    preferred_time_mode,
    preferred_date,
    preferred_time_manual,
    preferred_time_note,
    is_remote_service,
    customer_lat,
    customer_lng,
    customer_budget_estimate,
    terms_accepted,
    privacy_accepted,
    policy_accepted_at,
    company_name,
    company_contact_person,
    requested_job_title,
    requested_specialization,
    requested_experience_years,
    requested_education,
    requested_work_schedule,
    proposed_salary,
    work_location_text,
    no_refund_policy_accepted,
    assigned_worker_id,
    preferred_worker_id,
    order_source,
    status
  ) values (
    public.generate_order_code(),
    btrim(p_customer_name),
    v_norm_phone,
    p_governorate_id,
    p_district_id,
    nullif(btrim(coalesce(p_custom_area_text, '')), ''),
    btrim(coalesce(p_customer_address_notes, '')),
    p_trade_id,
    nullif(btrim(coalesce(p_custom_trade_text, '')), ''),
    btrim(coalesce(p_details, '')),
    p_trade_extra_answers,
    btrim(coalesce(p_preferred_time, '')),
    v_preferred_gender,
    case when v_order_type = 'employee' then false else coalesce(p_is_emergency, false) end,
    v_photo_clean,
    v_order_type,
    v_time_mode,
    p_preferred_date,
    nullif(btrim(coalesce(p_preferred_time_manual, '')), ''),
    nullif(btrim(coalesce(p_preferred_time_note, '')), ''),
    v_is_remote,
    case when v_is_remote or v_order_type = 'employee' then null else p_customer_lat end,
    case when v_is_remote or v_order_type = 'employee' then null else p_customer_lng end,
    case when p_customer_budget_estimate is not null and p_customer_budget_estimate >= 0 then p_customer_budget_estimate else null end,
    coalesce(p_terms_accepted, false),
    coalesce(p_privacy_accepted, false),
    case when coalesce(p_terms_accepted, false) and coalesce(p_privacy_accepted, false) then now() else null end,
    nullif(btrim(coalesce(p_company_name, '')), ''),
    nullif(btrim(coalesce(p_company_contact_person, '')), ''),
    nullif(btrim(coalesce(p_requested_job_title, '')), ''),
    nullif(btrim(coalesce(p_requested_specialization, '')), ''),
    p_requested_experience_years,
    nullif(btrim(coalesce(p_requested_education, '')), ''),
    v_schedule,
    p_proposed_salary,
    nullif(btrim(coalesce(p_work_location_text, '')), ''),
    coalesce(p_no_refund_policy_accepted, false),
    v_assigned_worker,
    v_preferred_worker,
    v_order_source,
    'new'
  )
  returning * into v_row;

  return query select v_row.id, v_row.order_code, v_row.tracking_token, v_row.status, v_row.created_at;
end;
$$;

revoke all on function public.create_public_order(
  text, text, uuid, uuid, text, text, uuid, text, text, jsonb, text, boolean, text, text,
  text, text, date, text, text, double precision, double precision, numeric, boolean, boolean,
  text, text, text, text, int, text, text, numeric, text, boolean, uuid, text, uuid
) from public;
grant execute on function public.create_public_order(
  text, text, uuid, uuid, text, text, uuid, text, text, jsonb, text, boolean, text, text,
  text, text, date, text, text, double precision, double precision, numeric, boolean, boolean,
  text, text, text, text, int, text, text, numeric, text, boolean, uuid, text, uuid
) to anon, authenticated;

-- 6.1) استعلام العميل عن طلبه (بلا tracking_token في النتيجة وبلا تجاوز للتوكن، وبلا هاتف عامل أو عنوان دقيق أو عمولة)
drop function if exists public.get_order_for_customer(text, uuid, text);
create or replace function public.get_order_for_customer(
  p_order_code text,
  p_tracking_token uuid,
  p_phone text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_result jsonb;
begin
  if p_tracking_token is null or btrim(coalesce(p_order_code, '')) = '' or btrim(coalesce(p_phone, '')) = '' then
    return null;
  end if;

  select (
    jsonb_build_object(
      'order_code', o.order_code,
      'order_type', o.order_type,
      'status', o.status,
      'trade_id', o.trade_id,
      'trade_name', t.name,
      'custom_trade_text', o.custom_trade_text,
      'governorate_id', o.governorate_id,
      'governorate_name', g.name,
      'district_id', o.district_id,
      'district_name', d.name,
      'custom_area_text', o.custom_area_text,
      'preferred_worker_id', case
        when o.order_type = 'daily' and o.status = 'completed' and o.assigned_worker_id is not null then o.assigned_worker_id
        else null
      end,
      'preferred_time', o.preferred_time,
      'preferred_time_mode', o.preferred_time_mode,
      'preferred_date', o.preferred_date,
      'preferred_time_manual', o.preferred_time_manual,
      'preferred_time_note', o.preferred_time_note,
      'is_remote_service', o.is_remote_service,
      'preferred_worker_gender', o.preferred_worker_gender,
      'is_emergency', o.is_emergency,
      'final_price', o.final_price,
      'scheduled_at_note', o.scheduled_at_note,
      'proposed_worker_schedule', o.proposed_worker_schedule,
      'disclaimer_accepted', o.disclaimer_accepted,
      'payment_verified', o.payment_verified,
      'payment_rejection_reason', o.payment_rejection_reason,
      'payment_rejected_at', o.payment_rejected_at,
      'loyalty_discount_applied', o.loyalty_discount_applied,
      'loyalty_discount_amount', o.loyalty_discount_amount
    )
    || jsonb_build_object(
      'worker_first_name', case
        when o.order_type = 'employee' and not (o.payment_verified = true and o.cv_unlocked_after_payment = true) then null
        when w.id is not null then split_part(btrim(w.full_name), ' ', 1)
        else null
      end,
      'worker_general_area', case
        when o.order_type = 'employee' and not (o.payment_verified = true and o.cv_unlocked_after_payment = true) then null
        when w.id is not null then trim(both ' — ' from concat_ws(' — ', wg.name, coalesce(wd.name, w.custom_area_text)))
        else null
      end,
      'worker_badge', case
        when o.order_type = 'daily' and w.id is not null then
          public.compute_worker_badge_json(
            w.status,
            w.completed_orders_count,
            w.avg_rating,
            exists (
              select 1 from public.worker_warnings ww
              where ww.order_id = o.id and ww.is_active = true
            )
          )
        else null
      end,
      'unread_messages_count', case
        when o.order_type = 'daily' then (
          select count(*)::int
          from public.order_messages m
          where m.order_id = o.id
            and m.is_read_by_customer = false
            and m.sender_role <> 'customer'
        )
        else 0
      end,
      'company_name', o.company_name,
      'requested_job_title', o.requested_job_title,
      'requested_specialization', o.requested_specialization,
      'requested_work_schedule', o.requested_work_schedule,
      'agreed_salary', o.agreed_salary,
      'work_location_text', o.work_location_text,
      'cv_unlocked_after_payment', o.cv_unlocked_after_payment,
      'no_refund_policy_accepted', o.no_refund_policy_accepted,
      'cv_mode', case when o.order_type = 'employee' and w.id is not null then w.cv_mode else null end,
      'has_cv_pdf', (o.order_type = 'employee' and w.id is not null and nullif(btrim(coalesce(w.cv_path, '')), '') is not null),
      'cv_ready_for_delivery', (o.order_type = 'employee' and o.payment_verified = true and o.cv_unlocked_after_payment = true),
      'employee_summary', case
        when o.order_type = 'employee' and w.id is not null then
          jsonb_build_object(
            'employee_code', w.employee_code,
            'job_title', w.job_title,
            'specialization', w.specialization,
            'experience_years', w.experience_years,
            'education_degree', w.education_degree,
            'education_institution', w.education_institution,
            'work_schedule_type', w.work_schedule_type,
            'employee_skills', w.employee_skills,
            'gender', w.gender,
            'cv_mode', w.cv_mode,
            'has_cv_pdf', (nullif(btrim(coalesce(w.cv_path, '')), '') is not null),
            'cv_statement', case
              when w.cv_statement is null then null
              else jsonb_build_object(
                'summary', w.cv_statement->'summary',
                'work_experiences', coalesce(w.cv_statement->'work_experiences', '[]'::jsonb),
                'courses', coalesce(w.cv_statement->'courses', '[]'::jsonb),
                'languages', coalesce(w.cv_statement->'languages', '[]'::jsonb)
              )
            end
          )
        else null
      end,
      'employee_unlocked_profile', case
        when o.order_type = 'employee' and w.id is not null and o.payment_verified = true and o.cv_unlocked_after_payment = true then
          jsonb_build_object(
            'full_name', w.full_name,
            'phone', w.phone,
            'general_area', trim(both ' — ' from concat_ws(' — ', wg.name, coalesce(wd.name, w.custom_area_text))),
            'cv_mode', w.cv_mode,
            'has_cv_pdf', (nullif(btrim(coalesce(w.cv_path, '')), '') is not null),
            'cv_statement', w.cv_statement,
            'cv_ready_for_delivery', true
          )
        else null
      end,
      'customer_rating', o.customer_rating,
      'customer_feedback', o.customer_feedback,
      'customer_confirmed_at', o.customer_confirmed_at,
      'rated_at', o.rated_at,
      'cancellation_fee', o.cancellation_fee,
      'refund_amount', o.refund_amount,
      'cancellation_note', o.cancellation_note,
      'created_at', o.created_at
    )
  )
  into v_result
  from public.orders o
  left join public.trades t on t.id = o.trade_id
  left join public.governorates g on g.id = o.governorate_id
  left join public.districts d on d.id = o.district_id
  left join public.workers w on w.id = o.assigned_worker_id
  left join public.governorates wg on wg.id = w.governorate_id
  left join public.districts wd on wd.id = w.district_id
  where upper(o.order_code) = upper(btrim(p_order_code))
    and o.tracking_token = p_tracking_token
    and public.normalize_yemen_phone(o.customer_phone) = public.normalize_yemen_phone(p_phone)
  limit 1;

  return v_result;
end;
$$;

revoke all on function public.get_order_for_customer(text, uuid, text) from public;
grant execute on function public.get_order_for_customer(text, uuid, text) to anon, authenticated;

-- 6.2) موافقة العميل على السعر وإرسال سند الدفع (مع فحص مسار السند بصرامة)
create or replace function public.accept_quote_and_submit_payment(
  p_order_code text,
  p_tracking_token uuid,
  p_phone text,
  p_disclaimer_accepted boolean,
  p_receipt_path text
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_updated_count int;
  v_receipt_clean text;
begin
  if coalesce(p_disclaimer_accepted, false) is not true then
    raise exception 'يجب الموافقة على إخلاء المسؤولية والشروط قبل إرسال سند الدفع.';
  end if;

  v_receipt_clean := nullif(btrim(coalesce(p_receipt_path, '')), '');
  if v_receipt_clean is null then
    raise exception 'يجب إرفاق صورة سند التحويل.';
  end if;

  if position('..' in v_receipt_clean) > 0
    or position('//' in v_receipt_clean) > 0
    or left(v_receipt_clean, 1) = '/'
    or left(v_receipt_clean, 9) <> 'receipts/'
  then
    raise exception 'مسار صورة سند التحويل غير مصرح به.';
  end if;

  update public.orders o
  set
    disclaimer_accepted = true,
    payment_receipt_path = v_receipt_clean,
    payment_verified = false,
    payment_rejection_reason = null,
    payment_rejected_at = null,
    status = 'payment_submitted',
    payment_submitted_at = now()
  where upper(o.order_code) = upper(btrim(p_order_code))
    and o.tracking_token = p_tracking_token
    and public.normalize_yemen_phone(o.customer_phone) = public.normalize_yemen_phone(p_phone)
    and o.status = 'quoted';

  get diagnostics v_updated_count = row_count;
  return v_updated_count > 0;
end;
$$;

revoke all on function public.accept_quote_and_submit_payment(text, uuid, text, boolean, text) from public;
grant execute on function public.accept_quote_and_submit_payment(text, uuid, text, boolean, text) to anon, authenticated;

-- 6.3) رفض العرض أو إلغاء الطلب قبل الدفع
create or replace function public.reject_quote_or_cancel_before_payment(
  p_order_code text,
  p_tracking_token uuid,
  p_phone text,
  p_reason text default null
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_updated_count int;
begin
  update public.orders o
  set
    status = 'cancelled',
    cancelled_at = coalesce(o.cancelled_at, now()),
    cancellation_note = coalesce(nullif(btrim(p_reason), ''), 'تم الإلغاء من قبل العميل قبل الدفع.')
  where upper(o.order_code) = upper(btrim(p_order_code))
    and o.tracking_token = p_tracking_token
    and public.normalize_yemen_phone(o.customer_phone) = public.normalize_yemen_phone(p_phone)
    and o.status in ('new', 'awaiting_worker_quote', 'worker_quoted', 'quoted');

  get diagnostics v_updated_count = row_count;
  return v_updated_count > 0;
end;
$$;

revoke all on function public.reject_quote_or_cancel_before_payment(text, uuid, text, text) from public;
grant execute on function public.reject_quote_or_cancel_before_payment(text, uuid, text, text) to anon, authenticated;

-- 6.4) تأكيد العميل للإنجاز وإرسال التقييم (مرة واحدة فقط في pending_admin_review أو completed وللطلب اليومي فقط)
create or replace function public.submit_customer_completion_and_rating(
  p_order_code text,
  p_tracking_token uuid,
  p_phone text,
  p_rating int,
  p_feedback text default null
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders;
begin
  if p_rating is null or p_rating < 1 or p_rating > 5 then
    raise exception 'التقييم يجب أن يكون بين 1 و 5 نجوم.';
  end if;

  update public.orders o
  set
    customer_rating = p_rating,
    customer_feedback = nullif(btrim(coalesce(p_feedback, '')), ''),
    customer_confirmed_at = coalesce(o.customer_confirmed_at, now()),
    rated_at = now()
  where upper(o.order_code) = upper(btrim(p_order_code))
    and o.tracking_token = p_tracking_token
    and public.normalize_yemen_phone(o.customer_phone) = public.normalize_yemen_phone(p_phone)
    and o.order_type = 'daily'
    and o.status in ('pending_admin_review', 'completed')
    and o.rated_at is null
  returning * into v_order;

  if v_order.id is null then
    return false;
  end if;

  if v_order.assigned_worker_id is not null then
    perform set_config('awn.allow_system_worker_update', '1', true);
    update public.workers w
    set avg_rating = coalesce((
      select round(avg(o2.customer_rating)::numeric, 2)
      from public.orders o2
      where o2.assigned_worker_id = w.id
        and o2.order_type = 'daily'
        and o2.customer_rating is not null
    ), 0)
    where w.id = v_order.assigned_worker_id;
  end if;

  return true;
end;
$$;

revoke all on function public.submit_customer_completion_and_rating(text, uuid, text, int, text) from public;
grant execute on function public.submit_customer_completion_and_rating(text, uuid, text, int, text) to anon, authenticated;

-- 6.5) إعلان العامل إنجاز الطلب (متوافق عكسياً مع confirmed/on_the_way/arrived -> pending_admin_review)
create or replace function public.worker_mark_order_done(p_order_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_worker public.workers;
  v_updated_count int;
begin
  select * into v_worker
  from public.workers w
  where w.auth_user_id = auth.uid()
  limit 1;

  if v_worker.id is null or v_worker.is_read_only_mode = true or v_worker.status = 'suspended' then
    return false;
  end if;

  update public.orders o
  set
    status = 'pending_admin_review',
    worker_marked_done_at = coalesce(o.worker_marked_done_at, now()),
    pending_admin_review_at = coalesce(o.pending_admin_review_at, now())
  where o.id = p_order_id
    and o.assigned_worker_id = v_worker.id
    and o.order_type = 'daily'
    and o.status in ('confirmed', 'on_the_way', 'arrived');

  get diagnostics v_updated_count = row_count;
  return v_updated_count > 0;
end;
$$;

revoke all on function public.worker_mark_order_done(uuid) from public, anon;
grant execute on function public.worker_mark_order_done(uuid) to authenticated;

-- 6.5.1) تقديم تسعيرة الحرفي لطلب في حالة awaiting_worker_quote
create or replace function public.worker_submit_quote(
  p_order_id uuid,
  p_worker_wage numeric,
  p_proposed_schedule text default null
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_worker public.workers;
  v_updated int;
begin
  select * into v_worker
  from public.workers w
  where w.auth_user_id = auth.uid()
  limit 1;

  if v_worker.id is null
    or v_worker.status <> 'approved'
    or v_worker.is_read_only_mode = true
    or v_worker.profile_mode <> 'with_dashboard'
  then
    raise exception 'حسابك غير مفعّل أو في وضع القراءة فقط.';
  end if;

  if p_worker_wage is null or p_worker_wage <= 0 then
    raise exception 'يرجى إدخال أجر صالح أكبر من صفر.';
  end if;

  update public.orders o
  set
    worker_wage = round(p_worker_wage, 2),
    proposed_worker_schedule = nullif(btrim(coalesce(p_proposed_schedule, '')), ''),
    status = 'worker_quoted',
    worker_quoted_at = coalesce(o.worker_quoted_at, now())
  where o.id = p_order_id
    and o.assigned_worker_id = v_worker.id
    and o.order_type = 'daily'
    and o.status = 'awaiting_worker_quote';

  get diagnostics v_updated = row_count;
  return v_updated > 0;
end;
$$;

revoke all on function public.worker_submit_quote(uuid, numeric, text) from public, anon;
grant execute on function public.worker_submit_quote(uuid, numeric, text) to authenticated;

-- 6.5.2) اعتذار الحرفي عن تسعير الطلب
create or replace function public.worker_decline_quote(
  p_order_id uuid,
  p_reason text default null
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_worker public.workers;
  v_updated int;
begin
  select * into v_worker
  from public.workers w
  where w.auth_user_id = auth.uid()
  limit 1;

  if v_worker.id is null
    or v_worker.status <> 'approved'
    or v_worker.is_read_only_mode = true
  then
    raise exception 'حسابك غير مفعّل أو في وضع القراءة فقط.';
  end if;

  update public.orders o
  set
    declined_worker_ids = case
      when v_worker.id = any(o.declined_worker_ids) then o.declined_worker_ids
      else array_append(o.declined_worker_ids, v_worker.id)
    end,
    worker_quote_decline_reason = nullif(btrim(coalesce(p_reason, '')), ''),
    assigned_worker_id = null,
    status = 'new'
  where o.id = p_order_id
    and o.assigned_worker_id = v_worker.id
    and o.order_type = 'daily'
    and o.status = 'awaiting_worker_quote';

  get diagnostics v_updated = row_count;
  return v_updated > 0;
end;
$$;

revoke all on function public.worker_decline_quote(uuid, text) from public, anon;
grant execute on function public.worker_decline_quote(uuid, text) to authenticated;

-- 6.5.3) تقدّم الحرفي اليومي في مراحل التنفيذ (confirmed -> on_the_way -> arrived -> pending_admin_review)
create or replace function public.worker_advance_order_step(
  p_order_id uuid,
  p_next_step text
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_worker public.workers;
  v_order public.orders;
  v_updated int := 0;
begin
  select * into v_worker
  from public.workers w
  where w.auth_user_id = auth.uid()
  limit 1;

  if v_worker.id is null
    or v_worker.status <> 'approved'
    or v_worker.is_read_only_mode = true
  then
    raise exception 'حسابك غير مفعّل أو في وضع القراءة فقط.';
  end if;

  if p_next_step not in ('on_the_way', 'arrived', 'pending_admin_review') then
    raise exception 'الخطوة المطلوبة غير صالحة.';
  end if;

  select * into v_order
  from public.orders o
  where o.id = p_order_id
    and o.assigned_worker_id = v_worker.id
    and o.order_type = 'daily'
  limit 1;

  if v_order.id is null then
    return false;
  end if;

  if p_next_step = 'on_the_way' and v_order.status = 'confirmed' then
    update public.orders
    set status = 'on_the_way', on_the_way_at = coalesce(on_the_way_at, now())
    where id = v_order.id;
    get diagnostics v_updated = row_count;
  elsif p_next_step = 'arrived' and v_order.status = 'on_the_way' then
    update public.orders
    set status = 'arrived', arrived_at = coalesce(arrived_at, now())
    where id = v_order.id;
    get diagnostics v_updated = row_count;
  elsif p_next_step = 'pending_admin_review' and (
    v_order.status = 'arrived'
    or (v_order.is_remote_service = true and v_order.status = 'confirmed')
  ) then
    update public.orders
    set
      status = 'pending_admin_review',
      pending_admin_review_at = coalesce(pending_admin_review_at, now()),
      worker_marked_done_at = coalesce(worker_marked_done_at, now())
    where id = v_order.id;
    get diagnostics v_updated = row_count;
  end if;

  return v_updated > 0;
end;
$$;

revoke all on function public.worker_advance_order_step(uuid, text) from public, anon;
grant execute on function public.worker_advance_order_step(uuid, text) to authenticated;

-- 6.5.4) طلب إعادة تفعيل الحساب الخامل (inactive فقط)
create or replace function public.worker_request_reactivation()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_worker public.workers;
  v_now timestamptz := now();
begin
  select * into v_worker
  from public.workers w
  where w.auth_user_id = auth.uid()
  limit 1;

  if v_worker.id is null or v_worker.is_read_only_mode = true then
    raise exception 'الحساب غير مؤهل لإرسال طلب إعادة التفعيل.';
  end if;

  if v_worker.status <> 'inactive' then
    raise exception 'طلب إعادة التفعيل متاح للحسابات الخاملة فقط.';
  end if;

  perform set_config('awn.allow_worker_rpc', '1', true);
  update public.workers
  set reactivation_requested_at = v_now
  where id = v_worker.id;

  return jsonb_build_object(
    'ok', true,
    'reactivation_requested_at', v_now
  );
end;
$$;

revoke all on function public.worker_request_reactivation() from public, anon;
grant execute on function public.worker_request_reactivation() to authenticated;

-- 6.5.5) تحديث جدول التوفر الأسبوعي وقبول الطوارئ للحرفي
create or replace function public.worker_update_availability_schedule(
  p_weekly_availability jsonb,
  p_accepts_emergency boolean
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_worker public.workers;
begin
  select * into v_worker
  from public.workers w
  where w.auth_user_id = auth.uid()
  limit 1;

  if v_worker.id is null or v_worker.is_read_only_mode = true or v_worker.status in ('suspended', 'rejected') then
    raise exception 'لا يمكن تحديث التوفر لهذا الحساب حالياً.';
  end if;

  perform set_config('awn.allow_worker_rpc', '1', true);
  update public.workers
  set
    weekly_availability = p_weekly_availability,
    accepts_emergency = coalesce(p_accepts_emergency, false)
  where id = v_worker.id;

  return true;
end;
$$;

revoke all on function public.worker_update_availability_schedule(jsonb, boolean) from public, anon;
grant execute on function public.worker_update_availability_schedule(jsonb, boolean) to authenticated;

-- 6.5.6) تحديث حالة توفر الموظف الرسمي (available | hired)
create or replace function public.worker_update_employee_availability(p_status text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_worker public.workers;
begin
  if p_status not in ('available', 'hired') then
    raise exception 'حالة التوفر غير صالحة.';
  end if;

  select * into v_worker
  from public.workers w
  where w.auth_user_id = auth.uid()
  limit 1;

  if v_worker.id is null
    or v_worker.worker_category <> 'employee'
    or v_worker.status <> 'approved'
    or v_worker.is_read_only_mode = true
  then
    raise exception 'هذه العملية متاحة للموظف الرسمي المعتمد والنشط فقط.';
  end if;

  perform set_config('awn.allow_worker_rpc', '1', true);
  update public.workers
  set employee_availability_status = p_status
  where id = v_worker.id;

  return true;
end;
$$;

revoke all on function public.worker_update_employee_availability(text) from public, anon;
grant execute on function public.worker_update_employee_availability(text) to authenticated;

-- 6.5.7) تحديث ملف وسيرة الموظف الرسمي (cv_mode + cv_statement + cv_path + certificate_paths)
create or replace function public.worker_update_employee_profile(
  p_job_title text default null,
  p_specialization text default null,
  p_education_degree text default null,
  p_education_institution text default null,
  p_expected_salary numeric default null,
  p_work_schedule_type text default null,
  p_employee_skills text[] default null,
  p_cv_mode text default null,
  p_cv_statement jsonb default null,
  p_cv_path text default null,
  p_certificate_paths text[] default null
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_worker public.workers;
  v_uid uuid := auth.uid();
  v_cv_path_clean text;
  v_cert_paths text[];
  v_path text;
begin
  select * into v_worker
  from public.workers w
  where w.auth_user_id = v_uid
  limit 1;

  if v_worker.id is null
    or v_worker.worker_category <> 'employee'
    or v_worker.status in ('suspended', 'rejected')
    or v_worker.is_read_only_mode = true
  then
    raise exception 'هذه العملية متاحة للموظف الرسمي النشط فقط.';
  end if;

  if p_cv_mode is not null and p_cv_mode not in ('pdf', 'form', 'both') then
    raise exception 'وضع السيرة الذاتية غير صالح.';
  end if;

  if p_work_schedule_type is not null and p_work_schedule_type not in ('full_time', 'part_time', 'both') then
    raise exception 'نوع الدوام غير صالح.';
  end if;

  if p_cv_path is not null then
    v_cv_path_clean := nullif(btrim(p_cv_path), '');
    if v_cv_path_clean is not null and v_cv_path_clean is distinct from v_worker.cv_path and (
      position('..' in v_cv_path_clean) > 0
      or position('//' in v_cv_path_clean) > 0
      or left(v_cv_path_clean, 1) = '/'
      or left(v_cv_path_clean, length('cv/' || v_uid::text || '/')) <> 'cv/' || v_uid::text || '/'
    ) then
      raise exception 'مسار ملف السيرة الذاتية غير مصرح به.';
    end if;
  else
    v_cv_path_clean := v_worker.cv_path;
  end if;

  if p_certificate_paths is not null then
    select coalesce(array_agg(btrim(x)), '{}'::text[])
    into v_cert_paths
    from unnest(p_certificate_paths) as x
    where btrim(x) <> '';

    foreach v_path in array v_cert_paths loop
      if not (v_path = any(coalesce(v_worker.certificate_paths, '{}'::text[]))) and (
        position('..' in v_path) > 0
        or position('//' in v_path) > 0
        or left(v_path, 1) = '/'
        or left(v_path, length('certificates/' || v_uid::text || '/')) <> 'certificates/' || v_uid::text || '/'
      ) then
        raise exception 'أحد مسارات الشهادات غير مصرح به.';
      end if;
    end loop;
  else
    v_cert_paths := v_worker.certificate_paths;
  end if;

  perform set_config('awn.allow_worker_rpc', '1', true);
  perform set_config('awn.allow_worker_doc_update', 'true', true);
  update public.workers
  set
    job_title = coalesce(nullif(btrim(p_job_title), ''), job_title),
    specialization = coalesce(nullif(btrim(p_specialization), ''), specialization),
    education_degree = coalesce(nullif(btrim(p_education_degree), ''), education_degree),
    education_institution = coalesce(nullif(btrim(p_education_institution), ''), education_institution),
    expected_salary = case when p_expected_salary is not null and p_expected_salary >= 0 then p_expected_salary else expected_salary end,
    work_schedule_type = coalesce(p_work_schedule_type, work_schedule_type),
    employee_skills = coalesce(p_employee_skills, employee_skills),
    cv_mode = coalesce(p_cv_mode, cv_mode),
    cv_statement = case when p_cv_statement is not null then p_cv_statement else cv_statement end,
    cv_path = v_cv_path_clean,
    certificate_paths = v_cert_paths,
    profile_update_needs_review = true,
    last_profile_update_at = now()
  where id = v_worker.id;

  return true;
end;
$$;

revoke all on function public.worker_update_employee_profile(text, text, text, text, numeric, text, text[], text, jsonb, text, text[]) from public, anon;
grant execute on function public.worker_update_employee_profile(text, text, text, text, numeric, text, text[], text, jsonb, text, text[]) to authenticated;

-- 6.5.8) تحديث الملف المهني الذاتي للعامل بأمان (مع التحقق من ملكية المسارات الجديدة أو الإبقاء على المسارات القديمة كما هي)
create or replace function public.worker_update_own_profile(p_payload jsonb)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_worker public.workers;
  v_next_available boolean;
  v_next_trade_ids uuid[];
  v_next_trades_custom text[];
  v_next_bio text;
  v_next_avatar text;
  v_next_work_paths text[];
  v_next_portfolio_pdfs text[];
  v_next_cv_path text;
  v_next_cert_paths text[];
  v_path text;
  v_profile_changed boolean := false;
begin
  if v_uid is null then
    raise exception 'يرجى تسجيل الدخول أولاً.';
  end if;

  select * into v_worker
  from public.workers w
  where w.auth_user_id = v_uid
  limit 1;

  if v_worker.id is null or v_worker.is_read_only_mode = true or v_worker.status = 'suspended' then
    raise exception 'الحساب في وضع القراءة فقط أو موقوف حالياً ولا يمكن تعديله.';
  end if;

  v_next_available := case
    when p_payload ? 'is_available_today' then coalesce((p_payload->>'is_available_today')::boolean, v_worker.is_available_today)
    else v_worker.is_available_today
  end;

  if p_payload ? 'trade_ids' and jsonb_typeof(p_payload->'trade_ids') = 'array' then
    select coalesce(array_agg(elem::uuid), '{}'::uuid[])
    into v_next_trade_ids
    from jsonb_array_elements_text(p_payload->'trade_ids') as elem
    where btrim(elem) <> '';
  else
    v_next_trade_ids := v_worker.trade_ids;
  end if;

  if p_payload ? 'trades_custom' and jsonb_typeof(p_payload->'trades_custom') = 'array' then
    select coalesce(array_agg(btrim(elem)), '{}'::text[])
    into v_next_trades_custom
    from jsonb_array_elements_text(p_payload->'trades_custom') as elem
    where btrim(elem) <> '';
  else
    v_next_trades_custom := v_worker.trades_custom;
  end if;

  v_next_bio := case
    when p_payload ? 'bio' then left(nullif(btrim(coalesce(p_payload->>'bio', '')), ''), 300)
    else v_worker.bio
  end;

  if p_payload ? 'avatar_path' then
    v_next_avatar := nullif(btrim(coalesce(p_payload->>'avatar_path', '')), '');
    if v_next_avatar is not null and v_next_avatar is distinct from v_worker.avatar_path and (
      position('..' in v_next_avatar) > 0
      or position('//' in v_next_avatar) > 0
      or left(v_next_avatar, 1) = '/'
      or left(v_next_avatar, length('avatars/' || v_uid::text || '/')) <> 'avatars/' || v_uid::text || '/'
    ) then
      raise exception 'مسار الصورة الشخصية غير مصرح به.';
    end if;
  else
    v_next_avatar := v_worker.avatar_path;
  end if;

  if p_payload ? 'work_photo_paths' and jsonb_typeof(p_payload->'work_photo_paths') = 'array' then
    select coalesce(array_agg(clean_path), '{}'::text[])
    into v_next_work_paths
    from (
      select btrim(elem) as clean_path
      from jsonb_array_elements_text(p_payload->'work_photo_paths') as elem
      where btrim(elem) <> ''
      limit 6
    ) s;

    foreach v_path in array v_next_work_paths loop
      if not (v_path = any(coalesce(v_worker.work_photo_paths, '{}'::text[]))) and (
        position('..' in v_path) > 0
        or position('//' in v_path) > 0
        or left(v_path, 1) = '/'
        or left(v_path, length('work-photos/' || v_uid::text || '/')) <> 'work-photos/' || v_uid::text || '/'
      ) then
        raise exception 'أحد مسارات صور الأعمال غير مصرح به.';
      end if;
    end loop;
  else
    v_next_work_paths := v_worker.work_photo_paths;
  end if;

  if p_payload ? 'portfolio_pdf_paths' and jsonb_typeof(p_payload->'portfolio_pdf_paths') = 'array' then
    select coalesce(array_agg(clean_path), '{}'::text[])
    into v_next_portfolio_pdfs
    from (
      select btrim(elem) as clean_path
      from jsonb_array_elements_text(p_payload->'portfolio_pdf_paths') as elem
      where btrim(elem) <> ''
      limit 6
    ) s;

    foreach v_path in array v_next_portfolio_pdfs loop
      if not (v_path = any(coalesce(v_worker.portfolio_pdf_paths, '{}'::text[]))) and (
        position('..' in v_path) > 0
        or position('//' in v_path) > 0
        or left(v_path, 1) = '/'
        or left(v_path, length('portfolio-pdfs/' || v_uid::text || '/')) <> 'portfolio-pdfs/' || v_uid::text || '/'
      ) then
        raise exception 'أحد مسارات ملفات الأعمال غير مصرح به.';
      end if;
    end loop;
  else
    v_next_portfolio_pdfs := v_worker.portfolio_pdf_paths;
  end if;

  if p_payload ? 'cv_path' then
    v_next_cv_path := nullif(btrim(coalesce(p_payload->>'cv_path', '')), '');
    if v_next_cv_path is not null and v_next_cv_path is distinct from v_worker.cv_path and (
      position('..' in v_next_cv_path) > 0
      or position('//' in v_next_cv_path) > 0
      or left(v_next_cv_path, 1) = '/'
      or left(v_next_cv_path, length('cv/' || v_uid::text || '/')) <> 'cv/' || v_uid::text || '/'
    ) then
      raise exception 'مسار ملف السيرة الذاتية غير مصرح به.';
    end if;
  else
    v_next_cv_path := v_worker.cv_path;
  end if;

  if p_payload ? 'certificate_paths' and jsonb_typeof(p_payload->'certificate_paths') = 'array' then
    select coalesce(array_agg(clean_path), '{}'::text[])
    into v_next_cert_paths
    from (
      select btrim(elem) as clean_path
      from jsonb_array_elements_text(p_payload->'certificate_paths') as elem
      where btrim(elem) <> ''
      limit 10
    ) s;

    foreach v_path in array v_next_cert_paths loop
      if not (v_path = any(coalesce(v_worker.certificate_paths, '{}'::text[]))) and (
        position('..' in v_path) > 0
        or position('//' in v_path) > 0
        or left(v_path, 1) = '/'
        or left(v_path, length('certificates/' || v_uid::text || '/')) <> 'certificates/' || v_uid::text || '/'
      ) then
        raise exception 'أحد مسارات الشهادات غير مصرح به.';
      end if;
    end loop;
  else
    v_next_cert_paths := v_worker.certificate_paths;
  end if;

  v_profile_changed := (
    v_next_trade_ids is distinct from v_worker.trade_ids
    or v_next_trades_custom is distinct from v_worker.trades_custom
    or v_next_work_paths is distinct from v_worker.work_photo_paths
    or v_next_portfolio_pdfs is distinct from v_worker.portfolio_pdf_paths
    or v_next_avatar is distinct from v_worker.avatar_path
    or v_next_bio is distinct from v_worker.bio
    or v_next_cv_path is distinct from v_worker.cv_path
    or v_next_cert_paths is distinct from v_worker.certificate_paths
  );

  perform set_config('awn.allow_worker_rpc', '1', true);
  perform set_config('awn.allow_worker_doc_update', 'true', true);
  update public.workers
  set
    is_available_today = v_next_available,
    trade_ids = v_next_trade_ids,
    trades_custom = v_next_trades_custom,
    bio = v_next_bio,
    avatar_path = v_next_avatar,
    work_photo_paths = v_next_work_paths,
    portfolio_pdf_paths = v_next_portfolio_pdfs,
    cv_path = v_next_cv_path,
    certificate_paths = v_next_cert_paths,
    profile_update_needs_review = case when v_profile_changed then true else profile_update_needs_review end,
    last_profile_update_at = case when v_profile_changed then now() else last_profile_update_at end
  where id = v_worker.id;

  return true;
end;
$$;

revoke all on function public.worker_update_own_profile(jsonb) from public, anon;
grant execute on function public.worker_update_own_profile(jsonb) to authenticated;

-- 6.6) بيانات لوحة العامل الآمنة (بلا هويات الآخرين أو بيانات العميل الحساسة؛ وGPS فقط عند التأكيد والتفعيل)
create or replace function public.get_worker_dashboard_data()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_worker public.workers;
  v_orders jsonb;
  v_notifications jsonb;
  v_warnings jsonb;
begin
  select * into v_worker
  from public.workers w
  where w.auth_user_id = auth.uid()
  limit 1;

  if v_worker.id is null then
    return null;
  end if;

  select coalesce(jsonb_agg(row_to_json(q)), '[]'::jsonb)
  into v_orders
  from (
    select
      o.id,
      o.order_code,
      o.order_type,
      coalesce(t.name, o.custom_trade_text, 'خدمة عامة') as service_name,
      trim(both ' — ' from concat_ws(' — ', g.name, coalesce(d.name, o.custom_area_text))) as general_area,
      o.preferred_time,
      o.preferred_time_mode,
      o.preferred_date,
      o.preferred_time_manual,
      o.preferred_time_note,
      o.is_remote_service,
      o.scheduled_at_note,
      o.proposed_worker_schedule,
      o.is_emergency,
      case when o.status = 'awaiting_worker_quote' then o.details else null end as details,
      case when o.status = 'awaiting_worker_quote' then o.trade_extra_answers else null end as trade_extra_answers,
      case when o.status = 'awaiting_worker_quote' then o.customer_budget_estimate else null end as customer_budget_estimate,
      o.worker_wage,
      o.worker_commission_snapshot,
      o.emergency_speed_bonus,
      o.warning_deduction_amount,
      o.transfer_fee_amount,
      o.status,
      o.worker_payout_status,
      o.payout_method,
      o.payout_ref_number,
      o.payout_date,
      o.transfer_fee_note,
      o.cancellation_note,
      o.worker_marked_done_at,
      o.show_gps_to_worker,
      case
        when o.show_gps_to_worker = true and o.status in ('confirmed', 'on_the_way', 'arrived') then o.customer_lat
        else null
      end as customer_lat,
      case
        when o.show_gps_to_worker = true and o.status in ('confirmed', 'on_the_way', 'arrived') then o.customer_lng
        else null
      end as customer_lng,
      case
        when o.order_type = 'daily' then (
          select count(*)::int from public.order_messages m
          where m.order_id = o.id
            and m.is_read_by_worker = false
            and m.sender_role <> 'worker'
        )
        else 0
      end as unread_messages_count,
      o.created_at
    from public.orders o
    left join public.trades t on t.id = o.trade_id
    left join public.governorates g on g.id = o.governorate_id
    left join public.districts d on d.id = o.district_id
    where o.assigned_worker_id = v_worker.id
      and not (v_worker.id = any(o.declined_worker_ids))
    order by o.created_at desc
  ) q;

  select coalesce(jsonb_agg(row_to_json(n)), '[]'::jsonb)
  into v_notifications
  from (
    select id, worker_id, order_id, title, body, is_read, created_at
    from public.notifications
    where worker_id = v_worker.id
    order by created_at desc
    limit 50
  ) n;

  -- إنذارات مقدّم الخدمة بدون created_by
  select coalesce(jsonb_agg(row_to_json(wr)), '[]'::jsonb)
  into v_warnings
  from (
    select id, worker_id, order_id, reason, deduction_amount, is_active, created_at, resolved_at
    from public.worker_warnings
    where worker_id = v_worker.id
    order by created_at desc
    limit 30
  ) wr;

  return jsonb_build_object(
    'worker', (
      jsonb_build_object(
        'id', v_worker.id,
        'full_name', v_worker.full_name,
        'gender', v_worker.gender,
        'worker_category', v_worker.worker_category,
        'profile_mode', v_worker.profile_mode,
        'is_read_only_mode', v_worker.is_read_only_mode,
        'trade_ids', v_worker.trade_ids,
        'trades_custom', v_worker.trades_custom,
        'experience_years', v_worker.experience_years,
        'governorate_id', v_worker.governorate_id,
        'district_id', v_worker.district_id,
        'custom_area_text', v_worker.custom_area_text,
        'avatar_path', v_worker.avatar_path,
        'bio', v_worker.bio,
        'work_photo_paths', v_worker.work_photo_paths,
        'portfolio_pdf_paths', v_worker.portfolio_pdf_paths,
        'weekly_availability', v_worker.weekly_availability,
        'accepts_emergency', v_worker.accepts_emergency,
        'employee_code', v_worker.employee_code,
        'job_title', v_worker.job_title,
        'specialization', v_worker.specialization,
        'education_degree', v_worker.education_degree
      )
      || jsonb_build_object(
        'education_institution', v_worker.education_institution,
        'expected_salary', v_worker.expected_salary,
        'work_schedule_type', v_worker.work_schedule_type,
        'employee_skills', v_worker.employee_skills,
        'cv_path', v_worker.cv_path,
        'cv_mode', v_worker.cv_mode,
        'cv_statement', v_worker.cv_statement,
        'has_cv_pdf', (nullif(btrim(coalesce(v_worker.cv_path, '')), '') is not null),
        'certificate_paths', v_worker.certificate_paths,
        'employee_availability_status', v_worker.employee_availability_status,
        'status', v_worker.status,
        'is_available_today', v_worker.is_available_today,
        'profile_update_needs_review', v_worker.profile_update_needs_review,
        'last_profile_update_at', v_worker.last_profile_update_at,
        'completed_orders_count', v_worker.completed_orders_count,
        'avg_rating', v_worker.avg_rating,
        'warnings_count', v_worker.warnings_count,
        'no_response_count', v_worker.no_response_count,
        'reactivation_requested_at', v_worker.reactivation_requested_at,
        'badge', public.compute_worker_badge_json(
          v_worker.status,
          v_worker.completed_orders_count,
          v_worker.avg_rating,
          false
        ),
        'created_at', v_worker.created_at
      )
    ),
    'orders', v_orders,
    'notifications', v_notifications,
    'warnings', v_warnings
  );
end;
$$;

revoke all on function public.get_worker_dashboard_data() from public, anon;
grant execute on function public.get_worker_dashboard_data() to authenticated;

-- 6.6.1) دوال الدردشة النصية الآمنة (ممنوعة تماماً على order_type = 'employee')
create or replace function public.get_order_messages_customer(
  p_order_code text,
  p_tracking_token uuid,
  p_phone text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders;
  v_msgs jsonb;
begin
  if p_tracking_token is null or btrim(coalesce(p_order_code, '')) = '' then
    return '[]'::jsonb;
  end if;

  select * into v_order
  from public.orders o
  where upper(o.order_code) = upper(btrim(p_order_code))
    and o.tracking_token = p_tracking_token
    and (
      btrim(coalesce(p_phone, '')) = ''
      or public.normalize_yemen_phone(o.customer_phone) = public.normalize_yemen_phone(p_phone)
    )
  limit 1;

  if v_order.id is null or v_order.order_type = 'employee' then
    return '[]'::jsonb;
  end if;

  if exists (
    select 1
    from public.order_messages
    where order_id = v_order.id
      and sender_role <> 'customer'
      and is_read_by_customer = false
  ) then
    update public.order_messages
    set is_read_by_customer = true
    where order_id = v_order.id
      and sender_role <> 'customer'
      and is_read_by_customer = false;
  end if;

  select coalesce(jsonb_agg(row_to_json(q)), '[]'::jsonb)
  into v_msgs
  from (
    select id, order_id, sender_role, body, created_at
    from public.order_messages
    where order_id = v_order.id
    order by created_at asc
  ) q;

  return v_msgs;
end;
$$;

revoke all on function public.get_order_messages_customer(text, uuid, text) from public;
grant execute on function public.get_order_messages_customer(text, uuid, text) to anon, authenticated;

create or replace function public.send_order_message_customer(
  p_order_code text,
  p_tracking_token uuid,
  p_body text,
  p_phone text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders;
  v_clean_body text;
  v_check jsonb;
  v_msg public.order_messages;
begin
  if p_tracking_token is null or btrim(coalesce(p_order_code, '')) = '' then
    return jsonb_build_object('ok', false, 'blocked', false, 'reason', 'بيانات تتبع الطلب غير صالحة.');
  end if;

  select * into v_order
  from public.orders o
  where upper(o.order_code) = upper(btrim(p_order_code))
    and o.tracking_token = p_tracking_token
    and (
      btrim(coalesce(p_phone, '')) = ''
      or public.normalize_yemen_phone(o.customer_phone) = public.normalize_yemen_phone(p_phone)
    )
  limit 1;

  if v_order.id is null then
    return jsonb_build_object('ok', false, 'blocked', false, 'reason', 'الطلب غير موجود.');
  end if;

  if v_order.order_type = 'employee' then
    return jsonb_build_object('ok', false, 'blocked', false, 'reason', 'الدردشة غير متاحة لطلبات توظيف الشركات.');
  end if;

  if v_order.status not in ('confirmed', 'on_the_way', 'arrived', 'pending_admin_review') then
    return jsonb_build_object('ok', false, 'blocked', false, 'reason', 'الدردشة متاحة فقط للطلبات المؤكدة الجارية.');
  end if;

  v_clean_body := btrim(coalesce(p_body, ''));
  if char_length(v_clean_body) < 1 or char_length(v_clean_body) > 1000 then
    return jsonb_build_object('ok', false, 'blocked', false, 'reason', 'طول الرسالة يجب أن يكون بين 1 و 1000 حرف.');
  end if;

  v_check := public.check_chat_message_content(v_clean_body);
  if coalesce((v_check->>'blocked')::boolean, false) = true then
    -- قاعدة حاسمة: إدراج المخالفة وإرجاع JSON دون RAISE EXCEPTION حتى لا يُتراجع عن صف المخالفة
    insert into public.chat_violations (
      order_id, sender_role, sender_phone, sender_worker_id,
      attempted_body, violation_type, matched_reason
    ) values (
      v_order.id, 'customer', v_order.customer_phone, null,
      v_clean_body, v_check->>'violation_type', v_check->>'matched_reason'
    );

    return jsonb_build_object(
      'ok', false,
      'blocked', true,
      'violation_type', v_check->>'violation_type',
      'reason', v_check->>'matched_reason',
      'warning', 'يُمنع تبادل أرقام الهواتف أو الروابط أو محاولة التواصل خارج تطبيق عون، وقد تم تسجيل هذه المحاولة.'
    );
  end if;

  insert into public.order_messages (
    order_id, sender_role, sender_profile_id, body, is_read_by_customer
  ) values (
    v_order.id, 'customer', null, v_clean_body, true
  )
  returning * into v_msg;

  return jsonb_build_object(
    'ok', true,
    'blocked', false,
    'message', jsonb_build_object(
      'id', v_msg.id,
      'order_id', v_msg.order_id,
      'sender_role', v_msg.sender_role,
      'body', v_msg.body,
      'created_at', v_msg.created_at
    )
  );
end;
$$;

revoke all on function public.send_order_message_customer(text, uuid, text, text) from public;
grant execute on function public.send_order_message_customer(text, uuid, text, text) to anon, authenticated;

create or replace function public.get_order_messages_worker(p_order_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_worker public.workers;
  v_order public.orders;
  v_msgs jsonb;
begin
  select * into v_worker
  from public.workers w
  where w.auth_user_id = auth.uid()
  limit 1;

  if v_worker.id is null or v_worker.is_read_only_mode = true or v_worker.status = 'suspended' then
    return '[]'::jsonb;
  end if;

  select * into v_order
  from public.orders o
  where o.id = p_order_id
    and o.assigned_worker_id = v_worker.id
    and o.order_type = 'daily'
  limit 1;

  if v_order.id is null then
    return '[]'::jsonb;
  end if;

  if exists (
    select 1
    from public.order_messages
    where order_id = v_order.id
      and sender_role <> 'worker'
      and is_read_by_worker = false
  ) then
    update public.order_messages
    set is_read_by_worker = true
    where order_id = v_order.id
      and sender_role <> 'worker'
      and is_read_by_worker = false;
  end if;

  select coalesce(jsonb_agg(row_to_json(q)), '[]'::jsonb)
  into v_msgs
  from (
    select id, order_id, sender_role, body, created_at
    from public.order_messages
    where order_id = v_order.id
    order by created_at asc
  ) q;

  return v_msgs;
end;
$$;

revoke all on function public.get_order_messages_worker(uuid) from public, anon;
grant execute on function public.get_order_messages_worker(uuid) to authenticated;

create or replace function public.send_order_message_worker(
  p_order_id uuid,
  p_body text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_worker public.workers;
  v_order public.orders;
  v_clean_body text;
  v_check jsonb;
  v_msg public.order_messages;
begin
  select * into v_worker
  from public.workers w
  where w.auth_user_id = auth.uid()
  limit 1;

  if v_worker.id is null or v_worker.is_read_only_mode = true or v_worker.status = 'suspended' then
    return jsonb_build_object('ok', false, 'blocked', false, 'reason', 'حسابك في وضع القراءة فقط أو موقوف حالياً.');
  end if;

  select * into v_order
  from public.orders o
  where o.id = p_order_id
    and o.assigned_worker_id = v_worker.id
  limit 1;

  if v_order.id is null then
    return jsonb_build_object('ok', false, 'blocked', false, 'reason', 'الطلب غير مسند لحسابك.');
  end if;

  if v_order.order_type = 'employee' then
    return jsonb_build_object('ok', false, 'blocked', false, 'reason', 'الدردشة غير متاحة لطلبات الشركات.');
  end if;

  if v_order.status not in ('confirmed', 'on_the_way', 'arrived', 'pending_admin_review') then
    return jsonb_build_object('ok', false, 'blocked', false, 'reason', 'الدردشة متاحة فقط للطلبات المؤكدة الجارية.');
  end if;

  v_clean_body := btrim(coalesce(p_body, ''));
  if char_length(v_clean_body) < 1 or char_length(v_clean_body) > 1000 then
    return jsonb_build_object('ok', false, 'blocked', false, 'reason', 'طول الرسالة يجب أن يكون بين 1 و 1000 حرف.');
  end if;

  v_check := public.check_chat_message_content(v_clean_body);
  if coalesce((v_check->>'blocked')::boolean, false) = true then
    -- قاعدة حاسمة: إدراج المخالفة وإرجاع JSON دون RAISE EXCEPTION
    insert into public.chat_violations (
      order_id, sender_role, sender_phone, sender_worker_id,
      attempted_body, violation_type, matched_reason
    ) values (
      v_order.id, 'worker', v_worker.phone, v_worker.id,
      v_clean_body, v_check->>'violation_type', v_check->>'matched_reason'
    );

    return jsonb_build_object(
      'ok', false,
      'blocked', true,
      'violation_type', v_check->>'violation_type',
      'reason', v_check->>'matched_reason',
      'warning', 'يُمنع تبادل أرقام الهواتف أو الروابط أو محاولة التواصل خارج تطبيق عون، وقد تم تسجيل هذه المحاولة.'
    );
  end if;

  insert into public.order_messages (
    order_id, sender_role, sender_profile_id, body, is_read_by_worker
  ) values (
    v_order.id, 'worker', auth.uid(), v_clean_body, true
  )
  returning * into v_msg;

  return jsonb_build_object(
    'ok', true,
    'blocked', false,
    'message', jsonb_build_object(
      'id', v_msg.id,
      'order_id', v_msg.order_id,
      'sender_role', v_msg.sender_role,
      'body', v_msg.body,
      'created_at', v_msg.created_at
    )
  );
end;
$$;

revoke all on function public.send_order_message_worker(uuid, text) from public, anon;
grant execute on function public.send_order_message_worker(uuid, text) to authenticated;

-- 6.7) حل معرّف دخول المندوب (اسم المستخدم أو رقم الهاتف) إلى بريد المصادقة الداخلي فقط
-- مقتصر على المناديب النشطين (role = 'agent' AND is_active = true)؛ دخول الإدارة محصور في /admin/login.
create or replace function public.resolve_agent_login_email(p_identifier text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_raw text;
  v_norm_username text;
  v_norm_phone text;
  v_email text;
begin
  v_raw := lower(btrim(coalesce(p_identifier, '')));
  if v_raw = '' or position('@' in v_raw) > 0 then
    return null;
  end if;

  v_norm_username := regexp_replace(v_raw, '\s+', '', 'g');
  if v_norm_username = '' then
    return null;
  end if;

  v_norm_phone := public.normalize_yemen_phone(v_raw);

  -- مطابقة تامة (=) للمناديب النشطين فقط وإرجاع البريد الاصطناعي اللازم للدخول أو null فقط
  select u.email into v_email
  from public.profiles p
  join auth.users u on u.id = p.id
  where p.is_active = true
    and p.role = 'agent'
    and (
      (
        v_norm_username ~ '^[a-z0-9._-]{3,32}$'
        and p.username is not null
        and p.username = v_norm_username
      )
      or (
        v_norm_phone ~ '^9677[01378][0-9]{7}$'
        and p.phone is not null
        and btrim(p.phone) <> ''
        and public.normalize_yemen_phone(p.phone) = v_norm_phone
      )
    )
  limit 1;

  return v_email;
end;
$$;

revoke all on function public.resolve_agent_login_email(text) from public;
grant execute on function public.resolve_agent_login_email(text) to anon, authenticated;

-- 6.7.1) فحص توفر رقم الهاتف قبل إنشاء حساب auth.users لتجنّب الحسابات اليتيمة (يرجع boolean فقط)
create or replace function public.check_worker_phone_available(p_phone text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_norm text;
begin
  v_norm := public.normalize_yemen_phone(p_phone);
  if v_norm !~ '^9677[01378][0-9]{7}$' then
    return false;
  end if;
  return not exists (
    select 1 from public.workers w where w.phone = v_norm
  );
end;
$$;

revoke all on function public.check_worker_phone_available(text) from public;
grant execute on function public.check_worker_phone_available(text) to anon, authenticated;

-- 6.7.2) إرسال إشعارات مجمّعة (Bulk Insert) للمدير النشط فقط
create or replace function public.admin_bulk_create_notifications(
  p_worker_ids uuid[],
  p_order_id uuid default null,
  p_title text default '',
  p_body text default ''
)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_inserted int := 0;
begin
  if not public.is_admin() then
    raise exception 'Unauthorized: admin access required.';
  end if;

  if p_worker_ids is null or coalesce(array_length(p_worker_ids, 1), 0) = 0 then
    return 0;
  end if;

  if btrim(coalesce(p_title, '')) = '' or btrim(coalesce(p_body, '')) = '' then
    raise exception 'Title and body are required.';
  end if;

  insert into public.notifications (worker_id, order_id, title, body)
  select distinct w.id, p_order_id, btrim(p_title), btrim(p_body)
  from public.workers w
  where w.id = any(p_worker_ids);

  get diagnostics v_inserted = row_count;
  return v_inserted;
end;
$$;

revoke all on function public.admin_bulk_create_notifications(uuid[], uuid, text, text) from public, anon;
grant execute on function public.admin_bulk_create_notifications(uuid[], uuid, text, text) to authenticated;

-- 6.8) قائمة مقدّمي الخدمة المسجّلين بواسطة المندوب النشط + إحصاءات الأعداد والحالات فقط (بلا أي بيانات حساسة أو مالية أو رواتب/CV)
create or replace function public.get_agent_registered_workers()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles;
  v_workers jsonb;
  v_stats jsonb;
begin
  if v_uid is null then
    raise exception 'يرجى تسجيل الدخول أولاً.';
  end if;

  select * into v_profile
  from public.profiles p
  where p.id = v_uid
  limit 1;

  if v_profile.id is null or v_profile.is_active is not true then
    raise exception 'هذا الحساب موقوف حالياً، يرجى التواصل مع إدارة عون.';
  end if;

  if v_profile.role not in ('agent', 'admin') then
    raise exception 'هذا الحساب غير مصرح له بدخول بوابة المناديب.';
  end if;

  select coalesce(jsonb_agg(row_to_json(q)), '[]'::jsonb)
  into v_workers
  from (
    select
      w.id,
      w.full_name,
      w.gender,
      w.worker_category,
      coalesce(
        (
          select array_agg(t.name order by t.sort_order, t.name)
          from public.trades t
          where t.id = any(w.trade_ids)
        ),
        '{}'::text[]
      ) || coalesce(w.trades_custom, '{}'::text[]) as trades,
      trim(both ' — ' from concat_ws(' — ', g.name, coalesce(d.name, w.custom_area_text))) as area,
      w.id_doc_type,
      w.status,
      w.review_note,
      w.docs_resubmitted_at,
      w.created_at
    from public.workers w
    left join public.governorates g on g.id = w.governorate_id
    left join public.districts d on d.id = w.district_id
    where w.registered_by_agent_id = v_uid
    order by w.created_at desc
  ) q;

  select jsonb_build_object(
    'total', count(*)::int,
    'today', count(*) filter (where w.created_at >= date_trunc('day', now()))::int,
    'this_month', count(*) filter (where w.created_at >= date_trunc('month', now()))::int,
    'pending_review', count(*) filter (where w.status = 'pending_review')::int,
    'needs_docs', count(*) filter (where w.status = 'needs_docs')::int,
    'approved', count(*) filter (where w.status = 'approved')::int,
    'rejected', count(*) filter (where w.status = 'rejected')::int,
    'suspended', count(*) filter (where w.status = 'suspended')::int,
    'inactive', count(*) filter (where w.status = 'inactive')::int
  )
  into v_stats
  from public.workers w
  where w.registered_by_agent_id = v_uid;

  return jsonb_build_object(
    'workers', v_workers,
    'stats', v_stats
  );
end;
$$;

revoke all on function public.get_agent_registered_workers() from public, anon;
grant execute on function public.get_agent_registered_workers() to authenticated;

-- 6.9) إعادة رفع الوثائق الناقصة/المرفوضة لنفس السجل من قِبل المندوب النشط فقط (بأمان ودون كشف الملفات القديمة)
drop function if exists public.agent_resubmit_worker_docs(uuid, text, text, text);
drop function if exists public.agent_resubmit_worker_docs(uuid, text, text, text, text, text[]);
create or replace function public.agent_resubmit_worker_docs(
  p_worker_id uuid,
  p_id_doc_type text,
  p_id_front_path text default null,
  p_id_back_path text default null,
  p_cv_path text default null,
  p_certificate_paths text[] default null,
  p_cv_mode text default null,
  p_cv_statement jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles;
  v_worker public.workers;
  v_prefix text;
  v_front_clean text;
  v_back_clean text;
  v_cv_clean text;
  v_cert_paths text[];
  v_new_front text;
  v_new_back text;
  v_new_cv text;
  v_new_certs text[];
  v_path text;
  v_now timestamptz := now();
begin
  if v_uid is null then
    raise exception 'يرجى تسجيل الدخول أولاً.';
  end if;

  select * into v_profile
  from public.profiles p
  where p.id = v_uid
  limit 1;

  if v_profile.id is null or v_profile.is_active is not true then
    raise exception 'هذا الحساب موقوف حالياً، يرجى التواصل مع إدارة عون.';
  end if;

  if v_profile.role <> 'agent' then
    raise exception 'هذه العملية متاحة للمناديب النشطين فقط.';
  end if;

  if p_id_doc_type not in ('national_id', 'passport') then
    raise exception 'نوع الوثيقة غير صالح.';
  end if;

  select * into v_worker
  from public.workers w
  where w.id = p_worker_id
  limit 1;

  if v_worker.id is null or v_worker.registered_by_agent_id is distinct from v_uid then
    raise exception 'السجل غير موجود أو غير مرتبط بحسابك كمندوب.';
  end if;

  if v_worker.status not in ('needs_docs', 'rejected') then
    raise exception 'يمكن إعادة رفع الوثائق فقط للسجلات بحالة ناقص وثائق أو مرفوض.';
  end if;

  v_prefix := 'agent-uploads/' || v_uid::text || '/';
  v_front_clean := nullif(btrim(coalesce(p_id_front_path, '')), '');
  v_back_clean := nullif(btrim(coalesce(p_id_back_path, '')), '');
  v_cv_clean := nullif(btrim(coalesce(p_cv_path, '')), '');

  if p_certificate_paths is not null then
    select coalesce(array_agg(btrim(x)), '{}'::text[])
    into v_cert_paths
    from unnest(p_certificate_paths) as x
    where btrim(x) <> '';
  else
    v_cert_paths := null;
  end if;

  if v_front_clean is null and v_back_clean is null and v_cv_clean is null and (v_cert_paths is null or cardinality(v_cert_paths) = 0) and p_cv_statement is null then
    raise exception 'يرجى رفع وثيقة أو ملف أو تحديث البيان الرقمي قبل الإرسال.';
  end if;

  if v_front_clean is not null and (
    position('..' in v_front_clean) > 0
    or position('//' in v_front_clean) > 0
    or left(v_front_clean, length(v_prefix)) <> v_prefix
  ) then
    raise exception 'مسار الصورة الأمامية غير مصرح به.';
  end if;

  if v_back_clean is not null and (
    position('..' in v_back_clean) > 0
    or position('//' in v_back_clean) > 0
    or left(v_back_clean, length(v_prefix)) <> v_prefix
  ) then
    raise exception 'مسار الصورة الخلفية غير مصرح به.';
  end if;

  if v_cv_clean is not null then
    if v_worker.worker_category <> 'employee' then
      raise exception 'ملف السيرة الذاتية متاح للموظف الرسمي فقط.';
    end if;
    if position('..' in v_cv_clean) > 0 or position('//' in v_cv_clean) > 0 or left(v_cv_clean, length(v_prefix)) <> v_prefix then
      raise exception 'مسار ملف السيرة الذاتية غير مصرح به.';
    end if;
  end if;

  if v_cert_paths is not null and cardinality(v_cert_paths) > 0 then
    if v_worker.worker_category <> 'employee' then
      raise exception 'ملفات الشهادات متاحة للموظف الرسمي فقط.';
    end if;
    foreach v_path in array v_cert_paths loop
      if position('..' in v_path) > 0 or position('//' in v_path) > 0 or left(v_path, length(v_prefix)) <> v_prefix then
        raise exception 'أحد مسارات الشهادات غير مصرح به.';
      end if;
    end loop;
  end if;

  if p_id_doc_type = 'passport' then
    v_new_front := coalesce(
      v_front_clean,
      case when v_worker.id_doc_type = 'passport' then nullif(btrim(v_worker.id_front_path), '') else null end
    );
    v_new_back := null;
    if v_new_front is null then
      raise exception 'يرجى رفع صورة صفحة البيانات في جواز السفر.';
    end if;
  else
    v_new_front := coalesce(
      v_front_clean,
      case when v_worker.id_doc_type = 'national_id' then nullif(btrim(v_worker.id_front_path), '') else null end
    );
    v_new_back := coalesce(
      v_back_clean,
      case when v_worker.id_doc_type = 'national_id' then nullif(btrim(v_worker.id_back_path), '') else null end
    );
    if v_new_front is null or v_new_back is null then
      raise exception 'يجب اكتمال صورتي البطاقة الشخصية (الأمامية والخلفية).';
    end if;
  end if;

  v_new_cv := coalesce(v_cv_clean, v_worker.cv_path);
  v_new_certs := case
    when v_cert_paths is not null and cardinality(v_cert_paths) > 0 then v_cert_paths
    else v_worker.certificate_paths
  end;

  perform set_config('awn.allow_agent_doc_resubmit', '1', true);

  if p_cv_mode is not null and p_cv_mode not in ('pdf', 'form', 'both') then
    raise exception 'وضع السيرة الذاتية غير صالح.';
  end if;

  update public.workers
  set
    id_doc_type = p_id_doc_type,
    id_front_path = v_new_front,
    id_back_path = v_new_back,
    cv_path = v_new_cv,
    cv_mode = case when v_worker.worker_category = 'employee' and p_cv_mode is not null then p_cv_mode else cv_mode end,
    cv_statement = case when v_worker.worker_category = 'employee' and p_cv_statement is not null then p_cv_statement else cv_statement end,
    certificate_paths = v_new_certs,
    status = 'pending_review',
    docs_resubmitted_at = v_now
  where id = v_worker.id
    and registered_by_agent_id = v_uid
    and status in ('needs_docs', 'rejected');

  return jsonb_build_object(
    'ok', true,
    'status', 'pending_review',
    'docs_resubmitted_at', v_now
  );
end;
$$;

revoke all on function public.agent_resubmit_worker_docs(uuid, text, text, text, text, text[], text, jsonb) from public, anon;
grant execute on function public.agent_resubmit_worker_docs(uuid, text, text, text, text, text[], text, jsonb) to authenticated;

-- 6.10) معاينة لوحة مقدّم الخدمة عن بُعد بصلاحية المدير النشط فقط (دون تسجيل خروج الأدمن أو كشف كلمات المرور)
create or replace function public.admin_get_worker_dashboard_preview(p_worker_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_caller public.profiles;
  v_worker public.workers;
  v_orders jsonb;
  v_notifications jsonb;
  v_warnings jsonb;
begin
  if v_uid is null then
    raise exception 'Unauthorized: login required.';
  end if;

  select * into v_caller
  from public.profiles p
  where p.id = v_uid
  limit 1;

  if v_caller.id is null or v_caller.role <> 'admin' or v_caller.is_active is not true then
    raise exception 'Unauthorized: admin access required.';
  end if;

  select * into v_worker
  from public.workers w
  where w.id = p_worker_id
  limit 1;

  if v_worker.id is null then
    return null;
  end if;

  select coalesce(jsonb_agg(row_to_json(q)), '[]'::jsonb)
  into v_orders
  from (
    select
      o.id,
      o.order_code,
      o.order_type,
      coalesce(t.name, o.custom_trade_text, 'خدمة عامة') as service_name,
      trim(both ' — ' from concat_ws(' — ', g.name, coalesce(d.name, o.custom_area_text))) as general_area,
      o.preferred_time,
      o.preferred_time_mode,
      o.preferred_date,
      o.preferred_time_manual,
      o.preferred_time_note,
      o.is_remote_service,
      o.scheduled_at_note,
      o.proposed_worker_schedule,
      o.is_emergency,
      case when o.status = 'awaiting_worker_quote' then o.details else null end as details,
      case when o.status = 'awaiting_worker_quote' then o.trade_extra_answers else null end as trade_extra_answers,
      case when o.status = 'awaiting_worker_quote' then o.customer_budget_estimate else null end as customer_budget_estimate,
      o.worker_wage,
      o.worker_commission_snapshot,
      o.emergency_speed_bonus,
      o.warning_deduction_amount,
      o.transfer_fee_amount,
      o.status,
      o.worker_payout_status,
      o.payout_method,
      o.payout_ref_number,
      o.payout_date,
      o.transfer_fee_note,
      o.cancellation_note,
      o.worker_marked_done_at,
      o.show_gps_to_worker,
      case
        when o.show_gps_to_worker = true and o.status in ('confirmed', 'on_the_way', 'arrived') then o.customer_lat
        else null
      end as customer_lat,
      case
        when o.show_gps_to_worker = true and o.status in ('confirmed', 'on_the_way', 'arrived') then o.customer_lng
        else null
      end as customer_lng,
      case
        when o.order_type = 'daily' then (
          select count(*)::int from public.order_messages m
          where m.order_id = o.id
            and m.is_read_by_worker = false
            and m.sender_role <> 'worker'
        )
        else 0
      end as unread_messages_count,
      o.created_at
    from public.orders o
    left join public.trades t on t.id = o.trade_id
    left join public.governorates g on g.id = o.governorate_id
    left join public.districts d on d.id = o.district_id
    where o.assigned_worker_id = v_worker.id
      and not (v_worker.id = any(o.declined_worker_ids))
    order by o.created_at desc
  ) q;

  select coalesce(jsonb_agg(row_to_json(n)), '[]'::jsonb)
  into v_notifications
  from (
    select id, worker_id, order_id, title, body, is_read, created_at
    from public.notifications
    where worker_id = v_worker.id
    order by created_at desc
    limit 50
  ) n;

  select coalesce(jsonb_agg(row_to_json(wr)), '[]'::jsonb)
  into v_warnings
  from (
    select id, worker_id, order_id, reason, deduction_amount, is_active, created_at, resolved_at
    from public.worker_warnings
    where worker_id = v_worker.id
    order by created_at desc
    limit 30
  ) wr;

  return jsonb_build_object(
    'worker', (
      jsonb_build_object(
        'id', v_worker.id,
        'auth_user_id', v_worker.auth_user_id,
        'has_auth_account', (v_worker.auth_user_id is not null),
        'phone', v_worker.phone,
        'full_name', v_worker.full_name,
        'gender', v_worker.gender,
        'worker_category', v_worker.worker_category,
        'profile_mode', v_worker.profile_mode,
        'is_read_only_mode', v_worker.is_read_only_mode,
        'trade_ids', v_worker.trade_ids,
        'trades_custom', v_worker.trades_custom,
        'experience_years', v_worker.experience_years,
        'governorate_id', v_worker.governorate_id,
        'district_id', v_worker.district_id,
        'custom_area_text', v_worker.custom_area_text,
        'avatar_path', v_worker.avatar_path,
        'bio', v_worker.bio,
        'work_photo_paths', v_worker.work_photo_paths,
        'portfolio_pdf_paths', v_worker.portfolio_pdf_paths,
        'weekly_availability', v_worker.weekly_availability,
        'accepts_emergency', v_worker.accepts_emergency,
        'employee_code', v_worker.employee_code,
        'job_title', v_worker.job_title
      )
      || jsonb_build_object(
        'specialization', v_worker.specialization,
        'education_degree', v_worker.education_degree,
        'education_institution', v_worker.education_institution,
        'expected_salary', v_worker.expected_salary,
        'work_schedule_type', v_worker.work_schedule_type,
        'employee_skills', v_worker.employee_skills,
        'cv_path', v_worker.cv_path,
        'cv_mode', v_worker.cv_mode,
        'cv_statement', v_worker.cv_statement,
        'has_cv_pdf', (nullif(btrim(coalesce(v_worker.cv_path, '')), '') is not null),
        'certificate_paths', v_worker.certificate_paths,
        'employee_availability_status', v_worker.employee_availability_status,
        'status', v_worker.status,
        'is_available_today', v_worker.is_available_today,
        'profile_update_needs_review', v_worker.profile_update_needs_review,
        'last_profile_update_at', v_worker.last_profile_update_at,
        'completed_orders_count', v_worker.completed_orders_count,
        'avg_rating', v_worker.avg_rating,
        'warnings_count', v_worker.warnings_count,
        'no_response_count', v_worker.no_response_count,
        'reactivation_requested_at', v_worker.reactivation_requested_at,
        'badge', public.compute_worker_badge_json(
          v_worker.status,
          v_worker.completed_orders_count,
          v_worker.avg_rating,
          false
        ),
        'created_at', v_worker.created_at
      )
    ),
    'orders', v_orders,
    'notifications', v_notifications,
    'warnings', v_warnings
  );
end;
$$;

revoke all on function public.admin_get_worker_dashboard_preview(uuid) from public, anon;
grant execute on function public.admin_get_worker_dashboard_preview(uuid) to authenticated;

-- 6.11) تعديل الملف المهني لمقدّم الخدمة نيابةً عنه بصلاحية المدير النشط فقط
create or replace function public.admin_update_worker_profile(
  p_worker_id uuid,
  p_payload jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_caller public.profiles;
  v_worker public.workers;
  v_next_bio text;
  v_next_trade_ids uuid[];
  v_next_trades_custom text[];
  v_next_available boolean;
  v_next_accepts_emergency boolean;
  v_next_weekly_availability jsonb;
  v_next_avatar text;
  v_next_work_paths text[];
  v_next_portfolio_pdfs text[];
  v_next_cv_path text;
  v_next_cert_paths text[];
  v_next_emp_avail text;
  v_next_needs_review boolean;
  v_path text;
begin
  if v_uid is null then
    raise exception 'Unauthorized: login required.';
  end if;

  select * into v_caller
  from public.profiles p
  where p.id = v_uid
  limit 1;

  if v_caller.id is null or v_caller.role <> 'admin' or v_caller.is_active is not true then
    raise exception 'Unauthorized: admin access required.';
  end if;

  select * into v_worker
  from public.workers w
  where w.id = p_worker_id
  limit 1;

  if v_worker.id is null then
    raise exception 'ملف مقدّم الخدمة غير موجود.';
  end if;

  -- النبذة المهنية
  v_next_bio := case
    when p_payload ? 'bio' then left(nullif(btrim(coalesce(p_payload->>'bio', '')), ''), 300)
    else v_worker.bio
  end;

  -- التوفر اليومي وقبول الطوارئ
  v_next_available := case
    when p_payload ? 'is_available_today' then coalesce((p_payload->>'is_available_today')::boolean, v_worker.is_available_today)
    else v_worker.is_available_today
  end;

  v_next_accepts_emergency := case
    when p_payload ? 'accepts_emergency' then coalesce((p_payload->>'accepts_emergency')::boolean, v_worker.accepts_emergency)
    else v_worker.accepts_emergency
  end;

  v_next_weekly_availability := case
    when p_payload ? 'weekly_availability' then p_payload->'weekly_availability'
    else v_worker.weekly_availability
  end;

  -- المهن المختارة
  if p_payload ? 'trade_ids' and jsonb_typeof(p_payload->'trade_ids') = 'array' then
    select coalesce(array_agg(elem::uuid), '{}'::uuid[])
    into v_next_trade_ids
    from jsonb_array_elements_text(p_payload->'trade_ids') as elem
    where btrim(elem) <> '';
  else
    v_next_trade_ids := v_worker.trade_ids;
  end if;

  -- المهن المخصصة
  if p_payload ? 'trades_custom' and jsonb_typeof(p_payload->'trades_custom') = 'array' then
    select coalesce(array_agg(btrim(elem)), '{}'::text[])
    into v_next_trades_custom
    from jsonb_array_elements_text(p_payload->'trades_custom') as elem
    where btrim(elem) <> '';
  else
    v_next_trades_custom := v_worker.trades_custom;
  end if;

  -- الصورة الشخصية (تحقق من سلامة المسار داخل worker-docs)
  if p_payload ? 'avatar_path' then
    v_next_avatar := nullif(btrim(coalesce(p_payload->>'avatar_path', '')), '');
    if v_next_avatar is not null and (
      position('..' in v_next_avatar) > 0
      or position('//' in v_next_avatar) > 0
      or left(v_next_avatar, 1) = '/'
    ) then
      raise exception 'مسار الصورة الشخصية غير صالح.';
    end if;
  else
    v_next_avatar := v_worker.avatar_path;
  end if;

  -- معرض صور الأعمال (حد أقصى 6 صور + تحقق من سلامة المسارات)
  if p_payload ? 'work_photo_paths' and jsonb_typeof(p_payload->'work_photo_paths') = 'array' then
    select coalesce(array_agg(clean_path), '{}'::text[])
    into v_next_work_paths
    from (
      select btrim(elem) as clean_path
      from jsonb_array_elements_text(p_payload->'work_photo_paths') as elem
      where btrim(elem) <> ''
      limit 6
    ) s;

    foreach v_path in array v_next_work_paths loop
      if position('..' in v_path) > 0
        or position('//' in v_path) > 0
        or left(v_path, 1) = '/'
      then
        raise exception 'أحد مسارات صور الأعمال غير صالح.';
      end if;
    end loop;
  else
    v_next_work_paths := v_worker.work_photo_paths;
  end if;

  -- ملفات الأعمال PDF
  if p_payload ? 'portfolio_pdf_paths' and jsonb_typeof(p_payload->'portfolio_pdf_paths') = 'array' then
    select coalesce(array_agg(clean_path), '{}'::text[])
    into v_next_portfolio_pdfs
    from (
      select btrim(elem) as clean_path
      from jsonb_array_elements_text(p_payload->'portfolio_pdf_paths') as elem
      where btrim(elem) <> ''
      limit 6
    ) s;

    foreach v_path in array v_next_portfolio_pdfs loop
      if position('..' in v_path) > 0 or position('//' in v_path) > 0 or left(v_path, 1) = '/' then
        raise exception 'أحد مسارات ملفات PDF غير صالح.';
      end if;
    end loop;
  else
    v_next_portfolio_pdfs := v_worker.portfolio_pdf_paths;
  end if;

  -- السيرة الذاتية والشهادات للموظف
  if p_payload ? 'cv_path' then
    v_next_cv_path := nullif(btrim(coalesce(p_payload->>'cv_path', '')), '');
    if v_next_cv_path is not null and (
      position('..' in v_next_cv_path) > 0 or position('//' in v_next_cv_path) > 0 or left(v_next_cv_path, 1) = '/'
    ) then
      raise exception 'مسار السيرة الذاتية غير صالح.';
    end if;
  else
    v_next_cv_path := v_worker.cv_path;
  end if;

  if p_payload ? 'certificate_paths' and jsonb_typeof(p_payload->'certificate_paths') = 'array' then
    select coalesce(array_agg(clean_path), '{}'::text[])
    into v_next_cert_paths
    from (
      select btrim(elem) as clean_path
      from jsonb_array_elements_text(p_payload->'certificate_paths') as elem
      where btrim(elem) <> ''
      limit 10
    ) s;
    foreach v_path in array v_next_cert_paths loop
      if position('..' in v_path) > 0 or position('//' in v_path) > 0 or left(v_path, 1) = '/' then
        raise exception 'أحد مسارات الشهادات غير صالح.';
      end if;
    end loop;
  else
    v_next_cert_paths := v_worker.certificate_paths;
  end if;

  if p_payload ? 'employee_availability_status' and (p_payload->>'employee_availability_status') in ('available', 'hired') then
    v_next_emp_avail := p_payload->>'employee_availability_status';
  else
    v_next_emp_avail := v_worker.employee_availability_status;
  end if;

  -- بما أن التعديل يتم مباشرةً من قِبل الإدارة، تُضبط علامة المراجعة على false افتراضياً
  v_next_needs_review := case
    when p_payload ? 'profile_update_needs_review' then coalesce((p_payload->>'profile_update_needs_review')::boolean, false)
    else false
  end;

  update public.workers
  set
    bio = v_next_bio,
    trade_ids = v_next_trade_ids,
    trades_custom = v_next_trades_custom,
    is_available_today = v_next_available,
    accepts_emergency = v_next_accepts_emergency,
    weekly_availability = v_next_weekly_availability,
    avatar_path = v_next_avatar,
    work_photo_paths = v_next_work_paths,
    portfolio_pdf_paths = v_next_portfolio_pdfs,
    cv_path = v_next_cv_path,
    certificate_paths = v_next_cert_paths,
    employee_availability_status = v_next_emp_avail,
    profile_update_needs_review = v_next_needs_review,
    last_profile_update_at = now()
  where id = v_worker.id;

  return jsonb_build_object(
    'ok', true,
    'worker_id', v_worker.id,
    'profile_update_needs_review', v_next_needs_review
  );
end;
$$;

revoke all on function public.admin_update_worker_profile(uuid, jsonb) from public, anon;
grant execute on function public.admin_update_worker_profile(uuid, jsonb) to authenticated;

-- 6.12) ترشيح مقدّمي الخدمة للإدارة (استبعاد كل غير approved، والترتيب بمعيارَين فقط: المهنة ثم الموقع)
create or replace function public.admin_get_candidate_workers(p_order_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders;
  v_candidates jsonb;
begin
  if not public.is_admin() then
    raise exception 'Unauthorized: admin access required.';
  end if;

  select * into v_order
  from public.orders o
  where o.id = p_order_id
  limit 1;

  if v_order.id is null then
    return '[]'::jsonb;
  end if;

  select coalesce(jsonb_agg(row_to_json(q)), '[]'::jsonb)
  into v_candidates
  from (
    select
      w.id,
      w.full_name,
      w.gender,
      w.phone,
      w.worker_category,
      w.profile_mode,
      w.is_available_today,
      w.accepts_emergency,
      w.weekly_availability,
      (w.id = any(v_order.declined_worker_ids)) as previously_declined,
      (v_order.preferred_worker_id is not null and w.id = v_order.preferred_worker_id) as is_preferred_worker,
      w.status as worker_status,
      (v_order.trade_id is not null and v_order.trade_id = any(w.trade_ids)) as has_matching_trade,
      case
        when v_order.is_remote_service = true then 'remote'
        when v_order.district_id is not null and w.district_id = v_order.district_id then 'district'
        when w.governorate_id = v_order.governorate_id then 'governorate'
        else 'other'
      end as location_match_level,
      w.completed_orders_count,
      w.avg_rating,
      w.warnings_count,
      w.no_response_count,
      w.employee_code,
      w.job_title,
      w.specialization,
      w.expected_salary,
      w.work_schedule_type,
      w.employee_availability_status
    from public.workers w
    where w.status = 'approved'
      and (
        (v_order.order_type = 'employee' and w.worker_category = 'employee' and w.employee_availability_status = 'available')
        or (v_order.order_type = 'daily' and w.worker_category = 'craftsman')
      )
    order by
      -- المعيار 0: مقدّم الخدمة المفضّل من العميل (إن كان معتمداً ونشطاً اليوم)
      (case
        when v_order.preferred_worker_id is not null
          and w.id = v_order.preferred_worker_id
          and w.status = 'approved'
          and w.is_available_today = true
        then 1 else 0
      end) desc,
      -- المعيار 1: المهنة المطابقة
      (case when v_order.trade_id is not null and v_order.trade_id = any(w.trade_ids) then 1 else 0 end) desc,
      -- المعيار 2: الأقرب بالموقع (وللخدمات عن بُعد = 0 حتى لا يؤثر الموقع)
      (case
        when v_order.is_remote_service = true or v_order.order_type = 'employee' then 0
        when v_order.district_id is not null and w.district_id = v_order.district_id then 2
        when w.governorate_id = v_order.governorate_id then 1
        else 0
      end) desc,
      w.created_at desc
  ) q;

  return v_candidates;
end;
$$;

revoke all on function public.admin_get_candidate_workers(uuid) from public, anon;
grant execute on function public.admin_get_candidate_workers(uuid) to authenticated;

-- 6.13) فحص استحقاق ولاء العميل (الطلب الرابع العادي بعد 3 طلبات يومية عادية مكتملة ومدفوعة، مع منع الحجز المزدوج)
create or replace function public.admin_get_customer_loyalty_status(p_customer_phone text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_norm_phone text;
  v_threshold int := 3;
  v_cap numeric := 2500;
  v_last_loyalty_at timestamptz;
  v_completed_since_last int := 0;
  v_locked_order_code text;
begin
  if not public.is_admin() then
    raise exception 'Unauthorized: admin access required.';
  end if;

  v_norm_phone := public.normalize_yemen_phone(p_customer_phone);

  select
    coalesce(s.loyalty_orders_threshold, 3),
    coalesce(s.loyalty_discount_cap, 2500)
  into v_threshold, v_cap
  from public.settings s
  where s.id = 1;

  if v_norm_phone = '' then
    return jsonb_build_object(
      'eligible', false,
      'completed_since_last', 0,
      'threshold', v_threshold,
      'discount_cap', v_cap,
      'locked_by_open_order_code', null
    );
  end if;

  select max(coalesce(o.completed_at, o.created_at))
  into v_last_loyalty_at
  from public.orders o
  where public.normalize_yemen_phone(o.customer_phone) = v_norm_phone
    and o.order_type = 'daily'
    and o.is_emergency = false
    and o.status = 'completed'
    and o.loyalty_discount_applied = true;

  select count(*)::int
  into v_completed_since_last
  from public.orders o
  where public.normalize_yemen_phone(o.customer_phone) = v_norm_phone
    and o.order_type = 'daily'
    and o.is_emergency = false
    and o.status = 'completed'
    and o.payment_verified = true
    and (v_last_loyalty_at is null or coalesce(o.completed_at, o.created_at) > v_last_loyalty_at);

  select o.order_code
  into v_locked_order_code
  from public.orders o
  where public.normalize_yemen_phone(o.customer_phone) = v_norm_phone
    and o.loyalty_discount_applied = true
    and o.status not in ('completed', 'cancelled')
  order by o.created_at desc
  limit 1;

  return jsonb_build_object(
    'eligible', (v_completed_since_last >= v_threshold and v_locked_order_code is null),
    'completed_since_last', v_completed_since_last,
    'threshold', v_threshold,
    'discount_cap', v_cap,
    'locked_by_open_order_code', v_locked_order_code
  );
end;
$$;

revoke all on function public.admin_get_customer_loyalty_status(text) from public, anon;
grant execute on function public.admin_get_customer_loyalty_status(text) to authenticated;

-- 6.14) زيادة / تصفير عدّاد عدم الاستجابة والخمول للمدير
create or replace function public.admin_increment_worker_no_response(p_worker_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_threshold int := 4;
  v_worker public.workers;
begin
  if not public.is_admin() then
    raise exception 'Unauthorized: admin access required.';
  end if;

  select coalesce(s.inactivity_no_response_threshold, 4) into v_threshold
  from public.settings s where s.id = 1;

  update public.workers w
  set
    no_response_count = w.no_response_count + 1,
    status = case
      when (w.no_response_count + 1) >= v_threshold and w.status = 'approved' then 'inactive'
      else w.status
    end
  where w.id = p_worker_id
  returning * into v_worker;

  if v_worker.id is null then
    raise exception 'مقدّم الخدمة غير موجود.';
  end if;

  return jsonb_build_object(
    'id', v_worker.id,
    'no_response_count', v_worker.no_response_count,
    'status', v_worker.status,
    'threshold', v_threshold
  );
end;
$$;

revoke all on function public.admin_increment_worker_no_response(uuid) from public, anon;
grant execute on function public.admin_increment_worker_no_response(uuid) to authenticated;

create or replace function public.admin_reset_worker_no_response(p_worker_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_worker public.workers;
begin
  if not public.is_admin() then
    raise exception 'Unauthorized: admin access required.';
  end if;

  update public.workers w
  set
    no_response_count = 0,
    reactivation_requested_at = null,
    status = case when w.status = 'inactive' then 'approved' else w.status end
  where w.id = p_worker_id
  returning * into v_worker;

  if v_worker.id is null then
    raise exception 'مقدّم الخدمة غير موجود.';
  end if;

  return jsonb_build_object(
    'id', v_worker.id,
    'no_response_count', v_worker.no_response_count,
    'status', v_worker.status
  );
end;
$$;

revoke all on function public.admin_reset_worker_no_response(uuid) from public, anon;
grant execute on function public.admin_reset_worker_no_response(uuid) to authenticated;

-- 6.15) تحويل وضع ملف مقدّم الخدمة (مع لوحة <-> بدون لوحة) مع تفعيل وضع القراءة فقط عند التحويل العكسي
create or replace function public.admin_convert_worker_profile_mode(
  p_worker_id uuid,
  p_new_mode text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_worker public.workers;
begin
  if not public.is_admin() then
    raise exception 'Unauthorized: admin access required.';
  end if;

  if p_new_mode not in ('with_dashboard', 'no_dashboard') then
    raise exception 'وضع الملف غير صالح.';
  end if;

  update public.workers w
  set
    profile_mode = p_new_mode,
    is_read_only_mode = case
      when p_new_mode = 'no_dashboard' then (w.profile_mode = 'with_dashboard' or w.auth_user_id is not null or w.is_read_only_mode)
      else false
    end
  where w.id = p_worker_id
  returning * into v_worker;

  if v_worker.id is null then
    raise exception 'مقدّم الخدمة غير موجود.';
  end if;

  return jsonb_build_object(
    'id', v_worker.id,
    'profile_mode', v_worker.profile_mode,
    'is_read_only_mode', v_worker.is_read_only_mode
  );
end;
$$;

revoke all on function public.admin_convert_worker_profile_mode(uuid, text) from public, anon;
grant execute on function public.admin_convert_worker_profile_mode(uuid, text) to authenticated;

-- 6.16) إضافة وحل إنذارات مقدّم الخدمة (مع Trigger الإيقاف عند 3 إنذارات نشطة)
create or replace function public.admin_add_worker_warning(
  p_worker_id uuid,
  p_order_id uuid default null,
  p_reason text default '',
  p_deduction_amount numeric default 0
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_warning public.worker_warnings;
  v_worker public.workers;
  v_clean_reason text;
begin
  if not public.is_admin() then
    raise exception 'Unauthorized: admin access required.';
  end if;

  v_clean_reason := btrim(coalesce(p_reason, ''));
  if v_clean_reason = '' then
    raise exception 'يرجى كتابة سبب الإنذار.';
  end if;

  insert into public.worker_warnings (
    worker_id, order_id, reason, deduction_amount, is_active, created_by
  ) values (
    p_worker_id, p_order_id, v_clean_reason, greatest(0, coalesce(p_deduction_amount, 0)), true, auth.uid()
  )
  returning * into v_warning;

  select * into v_worker from public.workers where id = p_worker_id limit 1;

  return jsonb_build_object(
    'warning', row_to_json(v_warning),
    'warnings_count', coalesce(v_worker.warnings_count, 0),
    'worker_status', v_worker.status
  );
end;
$$;

revoke all on function public.admin_add_worker_warning(uuid, uuid, text, numeric) from public, anon;
grant execute on function public.admin_add_worker_warning(uuid, uuid, text, numeric) to authenticated;

create or replace function public.admin_resolve_worker_warning(p_warning_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_warning public.worker_warnings;
  v_worker public.workers;
begin
  if not public.is_admin() then
    raise exception 'Unauthorized: admin access required.';
  end if;

  update public.worker_warnings
  set
    is_active = false,
    resolved_at = coalesce(resolved_at, now())
  where id = p_warning_id
  returning * into v_warning;

  if v_warning.id is null then
    raise exception 'الإنذار غير موجود.';
  end if;

  select * into v_worker from public.workers where id = v_warning.worker_id limit 1;

  return jsonb_build_object(
    'warning', row_to_json(v_warning),
    'warnings_count', coalesce(v_worker.warnings_count, 0),
    'worker_status', v_worker.status
  );
end;
$$;

revoke all on function public.admin_resolve_worker_warning(uuid) from public, anon;
grant execute on function public.admin_resolve_worker_warning(uuid) to authenticated;

-- 6.17) دليل الموظفين الرسميين منزوع الهوية للشركات (B2B)
create or replace function public.get_public_employees_catalog()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_list jsonb;
begin
  select coalesce(jsonb_agg(row_to_json(q)), '[]'::jsonb)
  into v_list
  from (
    select
      w.id,
      w.employee_code,
      w.gender,
      w.job_title,
      w.specialization,
      w.experience_years,
      w.education_degree,
      w.education_institution,
      w.expected_salary,
      w.work_schedule_type,
      w.employee_skills,
      w.employee_availability_status,
      g.name as governorate_name
    from public.workers w
    left join public.governorates g on g.id = w.governorate_id
    where w.worker_category = 'employee'
      and w.status = 'approved'
      and w.employee_availability_status = 'available'
    order by w.created_at desc
  ) q;

  return v_list;
end;
$$;

revoke all on function public.get_public_employees_catalog() from public;
grant execute on function public.get_public_employees_catalog() to anon, authenticated;

-- 6.18) تقديم طلب حذف الحساب والبيانات (يفرض status = 'pending' ويلتقط حالة الطلبات والمستحقات)
create or replace function public.submit_account_deletion_request(
  p_requester_type text,
  p_full_name text,
  p_phone text,
  p_reason text default null,
  p_worker_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_norm_phone text;
  v_clean_name text;
  v_worker_id uuid := null;
  v_has_open_orders boolean := false;
  v_has_unpaid_balance boolean := false;
  v_row public.account_deletion_requests;
begin
  if p_requester_type not in ('worker', 'web_visitor') then
    raise exception 'نوع مقدم الطلب غير صالح.';
  end if;

  v_clean_name := btrim(coalesce(p_full_name, ''));
  if char_length(v_clean_name) < 2 then
    raise exception 'يرجى إدخال الاسم الكامل.';
  end if;

  v_norm_phone := public.normalize_yemen_phone(p_phone);
  if v_norm_phone !~ '^9677[01378][0-9]{7}$' then
    raise exception 'يرجى إدخال رقم هاتف يمني صالح.';
  end if;

  if auth.uid() is not null then
    select w.id into v_worker_id
    from public.workers w
    where w.auth_user_id = auth.uid()
    limit 1;
  end if;

  if v_worker_id is null and p_requester_type = 'worker' then
    select w.id into v_worker_id
    from public.workers w
    where (p_worker_id is not null and w.id = p_worker_id)
       or w.phone = v_norm_phone
    limit 1;
  end if;

  if v_worker_id is not null then
    select exists (
      select 1 from public.orders o
      where o.assigned_worker_id = v_worker_id
        and o.status not in ('completed', 'cancelled')
    ) into v_has_open_orders;

    select exists (
      select 1 from public.orders o
      where o.assigned_worker_id = v_worker_id
        and o.status in ('pending_admin_review', 'completed')
        and o.worker_payout_status = 'unpaid'
        and coalesce(o.worker_wage, 0) > 0
    ) into v_has_unpaid_balance;
  else
    select exists (
      select 1 from public.orders o
      where public.normalize_yemen_phone(o.customer_phone) = v_norm_phone
        and o.status not in ('completed', 'cancelled')
    ) into v_has_open_orders;
  end if;

  insert into public.account_deletion_requests (
    requester_type,
    worker_id,
    full_name,
    phone,
    reason,
    has_open_orders_snapshot,
    has_unpaid_balance_snapshot,
    status
  ) values (
    p_requester_type,
    v_worker_id,
    v_clean_name,
    v_norm_phone,
    nullif(btrim(coalesce(p_reason, '')), ''),
    v_has_open_orders,
    v_has_unpaid_balance,
    'pending'
  )
  returning * into v_row;

  return jsonb_build_object(
    'id', v_row.id,
    'status', v_row.status,
    'has_open_orders_snapshot', v_row.has_open_orders_snapshot,
    'has_unpaid_balance_snapshot', v_row.has_unpaid_balance_snapshot,
    'requested_at', v_row.requested_at
  );
end;
$$;

revoke all on function public.submit_account_deletion_request(text, text, text, text, uuid) from public;
grant execute on function public.submit_account_deletion_request(text, text, text, text, uuid) to anon, authenticated;

-- ----------------------------------------------------------------------------
-- 7) تفعيل Realtime على جدول الإشعارات وجداول الإدارة المحمية بـ RLS
-- ----------------------------------------------------------------------------

do $$
declare
  v_tbl text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach v_tbl in array array[
      'notifications',
      'orders',
      'workers',
      'chat_violations',
      'order_messages',
      'account_deletion_requests'
    ]
    loop
      if not exists (
        select 1
        from pg_publication_tables
        where pubname = 'supabase_realtime'
          and schemaname = 'public'
          and tablename = v_tbl
      ) then
        execute format('alter publication supabase_realtime add table public.%I', v_tbl);
      end if;
    end loop;
  end if;
end $$;

-- ----------------------------------------------------------------------------
-- 8) Storage Buckets الخاصة (Public = false) وسياسات Signed URLs وفصل الصور عن PDF
-- ----------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('worker-docs', 'worker-docs', false, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
  ('order-files', 'order-files', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set
  public = false,
  file_size_limit = 5242880,
  allowed_mime_types = excluded.allowed_mime_types;

-- رفع صور الهوية والصور الشخصية وصور الأعمال في worker-docs (يُمنع PDF هنا تماماً)
drop policy if exists "worker_docs_upload_all" on storage.objects;
create policy "worker_docs_upload_all"
  on storage.objects for insert
  to anon, authenticated
  with check (
    bucket_id = 'worker-docs'
    and not public.is_agent()
    and (storage.foldername(name))[1] in ('id-front', 'id-back', 'work-photos', 'avatars')
    and (
      auth.uid() is null
      or public.is_admin()
      or (storage.foldername(name))[2] = auth.uid()::text
    )
    and lower(storage.extension(name)) in ('jpg', 'jpeg', 'png', 'webp')
    and coalesce((metadata->>'size')::bigint, 0) <= 5242880
  );

-- رفع ملفات PDF (والشهادات) تحت مسارات cv / certificates / portfolio-pdfs فقط لغير المناديب
drop policy if exists "worker_docs_upload_pdfs" on storage.objects;
create policy "worker_docs_upload_pdfs"
  on storage.objects for insert
  to anon, authenticated
  with check (
    bucket_id = 'worker-docs'
    and not public.is_agent()
    and (
      auth.uid() is null
      or public.is_admin()
      or (storage.foldername(name))[2] = auth.uid()::text
    )
    and (
      (
        (storage.foldername(name))[1] in ('cv', 'portfolio-pdfs')
        and lower(storage.extension(name)) = 'pdf'
      )
      or (
        (storage.foldername(name))[1] = 'certificates'
        and lower(storage.extension(name)) in ('pdf', 'jpg', 'jpeg', 'png', 'webp')
      )
    )
    and coalesce((metadata->>'size')::bigint, 0) <= 5242880
  );

-- سياسة INSERT فقط للمندوب النشط (مقيّدة بمساره الخاص agent-uploads/<auth.uid()>/*)
-- بدون أي صلاحية SELECT أو UPDATE أو DELETE أو قراءة ملفات قديمة، ومع فصل الصور عن ملفات PDF
drop policy if exists "worker_docs_agent_insert_own_prefix" on storage.objects;
create policy "worker_docs_agent_insert_own_prefix"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'worker-docs'
    and (public.is_agent() or public.is_admin())
    and (storage.foldername(name))[1] = 'agent-uploads'
    and (storage.foldername(name))[2] = auth.uid()::text
    and coalesce((metadata->>'size')::bigint, 0) <= 5242880
    and (
      (
        (storage.foldername(name))[3] in ('cv', 'portfolio-pdfs')
        and lower(storage.extension(name)) = 'pdf'
      )
      or (
        (storage.foldername(name))[3] = 'certificates'
        and lower(storage.extension(name)) in ('pdf', 'jpg', 'jpeg', 'png', 'webp')
      )
      or (
        (storage.foldername(name))[3] not in ('cv', 'certificates', 'portfolio-pdfs')
        and lower(storage.extension(name)) in ('jpg', 'jpeg', 'png', 'webp')
      )
    )
  );

drop policy if exists "worker_docs_select_admin_or_own_work_photos" on storage.objects;
create policy "worker_docs_select_admin_or_own_work_photos"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'worker-docs'
    and (
      public.is_admin()
      or (
        (storage.foldername(name))[1] = 'work-photos'
        and (storage.foldername(name))[2] = auth.uid()::text
        and exists (
          select 1 from public.workers w
          where w.auth_user_id = auth.uid()
            and name = any(w.work_photo_paths)
        )
      )
      or (
        (storage.foldername(name))[1] = 'avatars'
        and (storage.foldername(name))[2] = auth.uid()::text
        and exists (
          select 1 from public.workers w
          where w.auth_user_id = auth.uid()
            and w.avatar_path = name
        )
      )
      or (
        (storage.foldername(name))[1] = 'portfolio-pdfs'
        and (storage.foldername(name))[2] = auth.uid()::text
        and exists (
          select 1 from public.workers w
          where w.auth_user_id = auth.uid()
            and name = any(w.portfolio_pdf_paths)
        )
      )
      or (
        (storage.foldername(name))[1] = 'cv'
        and (storage.foldername(name))[2] = auth.uid()::text
        and exists (
          select 1 from public.workers w
          where w.auth_user_id = auth.uid()
            and w.cv_path = name
        )
      )
      or (
        (storage.foldername(name))[1] = 'certificates'
        and (storage.foldername(name))[2] = auth.uid()::text
        and exists (
          select 1 from public.workers w
          where w.auth_user_id = auth.uid()
            and name = any(w.certificate_paths)
        )
      )
    )
  );

drop policy if exists "worker_docs_admin_delete" on storage.objects;
create policy "worker_docs_admin_delete"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'worker-docs' and public.is_admin());

drop policy if exists "worker_docs_admin_insert" on storage.objects;
create policy "worker_docs_admin_insert"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'worker-docs' and public.is_admin());

drop policy if exists "worker_docs_admin_update" on storage.objects;
create policy "worker_docs_admin_update"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'worker-docs' and public.is_admin())
  with check (bucket_id = 'worker-docs' and public.is_admin());

drop policy if exists "order_files_upload_all" on storage.objects;
create policy "order_files_upload_all"
  on storage.objects for insert
  to anon, authenticated
  with check (
    bucket_id = 'order-files'
    and (storage.foldername(name))[1] in ('orders', 'receipts')
    and lower(storage.extension(name)) in ('jpg', 'jpeg', 'png', 'webp')
    and coalesce((metadata->>'size')::bigint, 0) <= 5242880
  );

drop policy if exists "order_files_select_admin_only" on storage.objects;
create policy "order_files_select_admin_only"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'order-files' and public.is_admin());

drop policy if exists "order_files_admin_delete" on storage.objects;
create policy "order_files_admin_delete"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'order-files' and public.is_admin());

-- ----------------------------------------------------------------------------
-- 9) البيانات الابتدائية (Seed Data) — آمنة 100% لإعادة التشغيل (Idempotent)
-- ----------------------------------------------------------------------------

-- 9.1) الإعدادات الافتراضية
insert into public.settings (
  id,
  whatsapp_number,
  call_phone,
  working_hours_text,
  emergency_hours_text,
  payment_wallet_name,
  payment_wallet_number,
  payment_wallet_holder,
  payment_instructions,
  emergency_note,
  apk_download_url
) values (
  1,
  '774347612',
  '774347612',
  'يومياً من 5:00 صباحاً حتى 10:00 مساءً',
  'خدمة الطوارئ متاحة 24 ساعة (وصول خلال ساعة إلى ساعتين)',
  '',
  '',
  '',
  '',
  '',
  'https://github.com/alsbrymjd8-lab/ymen-awn/releases/download/latest/awn.apk'
) on conflict (id) do nothing;

-- 9.2) أمانة العاصمة (صنعاء) والمديريات العشر
insert into public.governorates (name, is_active, sort_order)
values ('أمانة العاصمة (صنعاء)', true, 1)
on conflict (name) do nothing;

with gov as (
  select id from public.governorates where name = 'أمانة العاصمة (صنعاء)' limit 1
)
insert into public.districts (governorate_id, name, is_active, sort_order)
select gov.id, d.name, true, d.sort_order
from gov
cross join (values
  ('صنعاء القديمة', 1),
  ('شعوب', 2),
  ('أزال', 3),
  ('الصافية', 4),
  ('السبعين', 5),
  ('الوحدة', 6),
  ('التحرير', 7),
  ('معين', 8),
  ('الثورة', 9),
  ('بني الحارث', 10)
) as d(name, sort_order)
on conflict (governorate_id, name) do nothing;

-- 9.3) المجموعات السبع الأساسية (تبقى كما هي دون تغيير معرّفات أو حذف، مع is_remote_allowed = false)
insert into public.trade_categories (name, icon_name, is_remote_allowed, is_active, sort_order)
values
  ('النظافة واليومية', 'sparkles', false, true, 1),
  ('البناء والتشطيبات', 'building-2', false, true, 2),
  ('التأسيسات والصيانة', 'wrench', false, true, 3),
  ('الحدائق والخارجية', 'trees', false, true, 4),
  ('التصوير والفنون والإبداع', 'camera', false, true, 5),
  ('التعليم والتدريس الخصوصي', 'graduation-cap', false, true, 6),
  ('المناسبات والخدمات الخاصة', 'party-popper', false, true, 7)
on conflict (name) do update set
  icon_name = case
    when public.trade_categories.icon_name = 'briefcase' then excluded.icon_name
    else public.trade_categories.icon_name
  end,
  sort_order = excluded.sort_order;

-- 9.4) المهن الكاملة للمجموعات السبع (مع كلمات ومرادفات البحث المحلية)
insert into public.trades (category_id, name, search_keywords, is_remote_allowed, is_featured, is_active, sort_order)
select c.id, t.name, t.search_keywords, false, t.is_featured, true, t.sort_order
from public.trade_categories c
join (values
  -- النظافة واليومية
  ('النظافة واليومية', 'تنظيف خزانات مياه', array['خزان','تانكي','مياه','غسيل خزان','تعقيم','ماء'], true, 1),
  ('النظافة واليومية', 'تنظيف أحواش وأسطح', array['حوش','سطح','غسيل','فناء','كنس','نظافه'], false, 2),
  ('النظافة واليومية', 'تنظيف نوافذ وزجاج', array['شباك','شبابيك','قزاز','زجاج','واجهات','تلميع'], false, 3),
  ('النظافة واليومية', 'تنظيف شقق ومنازل وعمارات', array['شقه','بيت','منزل','عماره','فيلا','تلميع','بعد التشطيب','نظافه'], true, 4),
  ('النظافة واليومية', 'إخراج مخلفات عمائر ومواد بناء', array['مخلفات','ردم','انقاض','تنظيف بناء','تنزيل ردم','دينا','قلاب'], true, 5),
  ('النظافة واليومية', 'عامل حر / أعمال عامة وتحميل وتنزيل', array['شقي','يومي','عامل','تحميل','تنزيل','مساعد','نقل'], false, 6),
  -- البناء والتشطيبات
  ('البناء والتشطيبات', 'معلم بناء (حجر/بلك)', array['بنا','بناء','حجر','بلك','طوب','جدار','عظم','ترميم','مقاول'], true, 1),
  ('البناء والتشطيبات', 'مليّس (لبّاش/مساح)', array['لياسه','تلبيس','لبش','مساح','مليس','اسمنت','طرطشه'], false, 2),
  ('البناء والتشطيبات', 'مبلّط (سيراميك/بلاط/رخام)', array['بلاط','سيراميك','بورسلين','رخام','ارضيات','جرانيت','مبلط'], true, 3),
  ('البناء والتشطيبات', 'مرنّج (دهان/ديكورات/ورق جدران)', array['دهان','بوية','بويه','رنج','معجون','ورق جدران','طلاء','ديكور','صباغ','مرنج'], true, 4),
  ('البناء والتشطيبات', 'جبس وبلاستر', array['جبسمبورد','ديكور سقف','اسقف مستعاره','كرانيش','بلاستر','جبس'], false, 5),
  ('البناء والتشطيبات', 'عزل أسطح وخزانات', array['عازل','رطوبه','تسرب','ترشح','قار','زفت','ابوكسي','عزل مائي','عزل حراري'], false, 6),
  ('البناء والتشطيبات', 'قرميد', array['قرميد','سقف','برجوله','مظله','حجر سقف'], false, 7),
  ('البناء والتشطيبات', 'لحّام وحدّاد', array['لحام','حداد','حديد','ابواب حديد','شبابيك حديد','هناجر','مظلات','سياج'], false, 8),
  ('البناء والتشطيبات', 'ألمنيوم وزجاج', array['المنيوم','الومنيوم','زجاج','قزاز','مطابخ','شبابيك','دبل جلاس','ابواب'], false, 9),
  -- التأسيسات والصيانة
  ('التأسيسات والصيانة', 'سباك', array['سباكه','مواسير','ماء','تسرب','مضخه','حمام','مغسله','محبس','خلاط','دينمو','خزان'], true, 1),
  ('التأسيسات والصيانة', 'كهربائي منازل', array['كهربا','كهرباء','تمديد','التماس','قاطع','اناره','لمبات','افياش','طبلون','اسلاك'], true, 2),
  ('التأسيسات والصيانة', 'فني طاقة شمسية وبطاريات وإنفرترات', array['طاقه','شمسيه','الواح','بطاريه','انفرتر','منظومه','محول','منظم'], true, 3),
  ('التأسيسات والصيانة', 'فني تكييف وتبريد', array['مكيف','تكييف','تبريد','فريون','سبلت','تنظيف مكيف','صيانه مكيف'], false, 4),
  ('التأسيسات والصيانة', 'فني غسالات وثلاجات', array['غساله','ثلاجه','فريزر','براد','اجهزه منزليه','تصليح'], false, 5),
  ('التأسيسات والصيانة', 'نجّار', array['نجاره','خشب','ابواب خشب','دولاب','غرفه نوم','مطبخ خشب','اثاث','كوالين'], false, 6),
  ('التأسيسات والصيانة', 'فني صيانة عامة', array['صيانه','تصليح','تركيب رفوف','ستائر','اعطال منزلية','يدوي'], false, 7),
  -- الحدائق والخارجية
  ('الحدائق والخارجية', 'عامل حدائق وتشجير', array['حديقه','تشجير','زراعه','بستاني','تقليم','ثيل','عشب','اشجار','مزارع'], false, 1),
  ('الحدائق والخارجية', 'حفّار', array['حفر','بياره','خندق','تاسيس','ارض','تراب','قواعد'], false, 2),
  ('الحدائق والخارجية', 'فني مجاري وتسليك', array['مجاري','تسليك','انسداد','بالوعه','صرف صحي','بياره','شفط'], false, 3),
  ('الحدائق والخارجية', 'حمّال عفش وتغليف', array['نقل اثاث','عفش','تغليف','ترحيل','فك وتركيب','شيل','حمال'], false, 4),
  -- التصوير والفنون والإبداع
  ('التصوير والفنون والإبداع', 'مصوّر فوتوغرافي (مناسبات ومنتجات)', array['مصور','تصوير','كاميرا','فوتو','صور','اعراس','حفلات','تخرج','منتجات','بورتريه','جلسه تصوير'], false, 1),
  ('التصوير والفنون والإبداع', 'مصوّر فيديو ومونتاج', array['فيديو','مونتاج','مونتير','مونتير فيديو','تحرير فيديو','مصور','تصوير','كاميرا','ريلز','اعلان','يوتيوب','تغطيه','مناسبات','درون'], false, 2),
  ('التصوير والفنون والإبداع', 'رسّام (لوحات وبورتريه)', array['رسام','رسم','لوحات','بورتريه','فن','فنان','الوان','زيت','اكريليك','فحم','هديه'], false, 3),
  ('التصوير والفنون والإبداع', 'رسّام جداريات ومدارس', array['جداريات','رسام','رسم جدران','مدارس','روضات','ديكور رسم','لوحات جداريه','فنان'], false, 4),
  ('التصوير والفنون والإبداع', 'خطّاط ولوحات إعلانية', array['خطاط','خط عربي','لوحات','يفط','يافطه','اعلانات','كتابه','لوحه محل','بنر'], false, 5),
  -- التعليم والتدريس الخصوصي
  ('التعليم والتدريس الخصوصي', 'معلّم/معلّمة خصوصي (تأسيس ومتابعة)', array['معلم','معلمه','مدرس','مدرسه','تدريس','خصوصي','تاسيس','متابعه','مذاكره','واجبات','ابتدائي','اطفال','تعليم'], false, 1),
  ('التعليم والتدريس الخصوصي', 'مدرّس مواد علمية (رياضيات/فيزياء/كيمياء)', array['مدرس','تدريس','رياضيات','فيزياء','كيمياء','ثانويه','علمي','استاذ','معلم','دروس خصوصيه','منهج','اختبارات'], false, 2),
  ('التعليم والتدريس الخصوصي', 'مدرّس لغة إنجليزية', array['انجليزي','لغة انجليزية','english','مدرس','معلم','محادثه','قواعد','تدريس','ترجمه','كورس'], false, 3),
  ('التعليم والتدريس الخصوصي', 'محفّظ/محفّظة قرآن كريم', array['قران','تحفيظ','محفظ','محفظه','تجويد','تلاوه','حفظ القران','قاعده نورانيه','شيخ','معلمه قران'], false, 4),
  ('التعليم والتدريس الخصوصي', 'مدرّب حاسوب ومهارات', array['حاسوب','كمبيوتر','برمجه','اوفيس','اكسل','وورد','تصميم','فوتوشوب','تدريب','دوره','مهارات','لابتوب'], false, 5),
  -- المناسبات والخدمات الخاصة
  ('المناسبات والخدمات الخاصة', 'تنسيق حفلات ومناسبات', array['حفلات','مناسبات','اعراس','زواج','كوشه','تزيين','بالونات','عيد ميلاد','تخرج','خطوبه','ضيافه','ديكور'], false, 1),
  ('المناسبات والخدمات الخاصة', 'طبّاخ/طبّاخة ولائم ومناسبات', array['طباخ','طباخه','طبخ','ولائم','عزائم','مناسبات','اعراس','ماكولات','حلويات','معجنات','اكل بيتي','بوفيه'], false, 2),
  ('المناسبات والخدمات الخاصة', 'خيّاط/خيّاطة وتفصيل', array['خياط','خياطه','تفصيل','ملابس','ثياب','فساتين','تعديل','تضييق','عبايات','ستائر'], false, 3),
  ('المناسبات والخدمات الخاصة', 'سائق/توصيل مشاوير وأغراض', array['سائق','سواق','توصيل','مشاوير','اغراض','طلبات','دليفري','سياره','نقل','باص'], false, 4)
) as t(category_name, name, search_keywords, is_featured, sort_order)
  on c.name = t.category_name
on conflict (category_id, name) do update set
  search_keywords = case
    when coalesce(array_length(public.trades.search_keywords, 1), 0) = 0 then excluded.search_keywords
    else public.trades.search_keywords
  end;

-- إثراء مرادفات البحث لمهنة «مصوّر فيديو ومونتاج» في الفئة 5 دون تكرار (عند الترقية على قواعد قائمة)
update public.trades t
set search_keywords = (
  select array_agg(distinct kw)
  from unnest(coalesce(t.search_keywords, '{}'::text[]) || array['مونتاج', 'مونتير', 'مونتير فيديو', 'تحرير فيديو']) as kw
)
where public.normalize_arabic_text(t.name) = public.normalize_arabic_text('مصوّر فيديو ومونتاج');

-- 9.5) إدراج الفئات الثلاث الجديدة (8 و9 و10) ومهنها بـ Idempotency مع فحص التطبيع العربي ومنع التكرار
do $$
declare
  v_cat8_id uuid;
  v_cat9_id uuid;
  v_cat10_id uuid;
  v_trade record;
begin
  -- الفئة 8: التسويق والمبيعات والترويج
  select id into v_cat8_id
  from public.trade_categories
  where public.normalize_arabic_text(name) = public.normalize_arabic_text('التسويق والمبيعات والترويج')
  limit 1;

  if v_cat8_id is null then
    insert into public.trade_categories (name, icon_name, is_remote_allowed, is_active, sort_order)
    values ('التسويق والمبيعات والترويج', 'megaphone', true, true, 8)
    returning id into v_cat8_id;
  else
    update public.trade_categories
    set is_remote_allowed = true, sort_order = 8
    where id = v_cat8_id;
  end if;

  -- الفئة 9: التصميم والإنتاج والمونتاج
  select id into v_cat9_id
  from public.trade_categories
  where public.normalize_arabic_text(name) = public.normalize_arabic_text('التصميم والإنتاج والمونتاج')
  limit 1;

  if v_cat9_id is null then
    insert into public.trade_categories (name, icon_name, is_remote_allowed, is_active, sort_order)
    values ('التصميم والإنتاج والمونتاج', 'palette', true, true, 9)
    returning id into v_cat9_id;
  else
    update public.trade_categories
    set is_remote_allowed = true, sort_order = 9
    where id = v_cat9_id;
  end if;

  -- الفئة 10: البرمجة والتقنية والعمل الرقمي
  select id into v_cat10_id
  from public.trade_categories
  where public.normalize_arabic_text(name) = public.normalize_arabic_text('البرمجة والتقنية والعمل الرقمي')
  limit 1;

  if v_cat10_id is null then
    insert into public.trade_categories (name, icon_name, is_remote_allowed, is_active, sort_order)
    values ('البرمجة والتقنية والعمل الرقمي', 'laptop', true, true, 10)
    returning id into v_cat10_id;
  else
    update public.trade_categories
    set is_remote_allowed = true, sort_order = 10
    where id = v_cat10_id;
  end if;

  -- إدراج مهن الفئات 8 و9 و10 مع التحقق عبر التطبيع العربي من عدم التكرار مع أي فئة قائمة
  for v_trade in
    select * from (values
      -- الفئة 8 (ملاحظة: مسوّق ميداني = false إلزامياً)
      (v_cat8_id, 'مسوّق رقمي وإعلانات ممولة', array['تسويق رقمي','اعلانات ممولة','سوشيال ميديا','فيسبوك','انستقرام','تيك توك','ممول','حملات'], true, true, 1),
      (v_cat8_id, 'مدير حسابات سوشيال ميديا', array['سوشيال ميديا','ادارة حسابات','محتوى','صفحات','انستقرام','فيسبوك','نشر'], true, false, 2),
      (v_cat8_id, 'كاتب محتوى تسويقي', array['كتابة محتوى','مقالات','اعلانات','سيناريو','نصوص','كوبي رايتر'], true, false, 3),
      (v_cat8_id, 'مسوّق ميداني', array['تسويق ميداني','مندوب مبيعات','توزيع','ميداني','زيارات'], false, false, 4),
      (v_cat8_id, 'متخصص مبيعات', array['مبيعات','اقناع','صفقات','خدمة عملاء','ترويج','بائع'], true, false, 5),
      (v_cat8_id, 'تحسين محركات البحث (SEO)', array['سيو','seo','محركات البحث','جوجل','تصدر','مقالات'], true, false, 6),
      -- الفئة 9 (بلا تكرار للتصوير الفوتوغرافي أو تصوير الفيديو أو مونتير فيديو الموجودين في الفئة 5)
      (v_cat9_id, 'مصمم جرافيك وهوية بصرية', array['جرافيك','تصميم','شعار','لوجو','هوية بصرية','فوتوشوب','اليستريتور','بوستر'], true, true, 1),
      (v_cat9_id, 'مصمم سوشيال ميديا وإعلانات', array['تصميم سوشيال','بوستات','اعلانات','بنرات','فوتوشوب','كانفا','تصاميم'], true, false, 2),
      (v_cat9_id, 'مصمم واجهات (UI/UX)', array['واجهات','ui','ux','فيجما','figma','تصميم تطبيقات','تصميم مواقع'], true, false, 3),
      (v_cat9_id, 'موشن جرافيك وتحريك فيديو', array['موشن جرافيك','تحريك','افتر افكت','فيديو كرتوني','انيميشن','تصميم فيديو'], true, false, 4),
      -- الفئة 10
      (v_cat10_id, 'مطوّر مواقع وتطبيقات', array['برمجة','مطور','مواقع','تطبيقات','ويب','اندرويد','ايفون','متجر','كود'], true, true, 1),
      (v_cat10_id, 'فني دعم تقني وشبكات', array['دعم فني','شبكات','راوتر','واي فاي','صيانة حاسوب','انترنت','ويندوز','سيرفر'], true, false, 2),
      (v_cat10_id, 'مدخل بيانات ومساعد افتراضي', array['ادخال بيانات','مساعد افتراضي','اكسل','وورد','تنظيم ملفات','سكرتارية عن بعد'], true, false, 3),
      (v_cat10_id, 'إدارة متاجر إلكترونية', array['متجر الكتروني','سلة','زد','شوبفاي','ووكومرس','اضافة منتجات','ادارة متجر'], true, false, 4)
    ) as t(category_id, name, search_keywords, is_remote_allowed, is_featured, sort_order)
  loop
    if not exists (
      select 1 from public.trades existing_t
      where public.normalize_arabic_text(existing_t.name) = public.normalize_arabic_text(v_trade.name)
    ) then
      insert into public.trades (
        category_id, name, search_keywords, is_remote_allowed, is_featured, is_active, sort_order
      ) values (
        v_trade.category_id, v_trade.name, v_trade.search_keywords, v_trade.is_remote_allowed, v_trade.is_featured, true, v_trade.sort_order
      );
    else
      update public.trades existing_t
      set is_remote_allowed = v_trade.is_remote_allowed
      where existing_t.category_id = v_trade.category_id
        and public.normalize_arabic_text(existing_t.name) = public.normalize_arabic_text(v_trade.name);
    end if;
  end loop;
end $$;

-- تحديث مخطط PostgREST تلقائياً بعد الترقية
notify pgrst, 'reload schema';
