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

-- 1.3) تصنيفات المهن والمهن اليدوية والخدمية
create table if not exists public.trade_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  icon_name text not null default 'briefcase',
  is_active boolean not null default true,
  sort_order int not null default 0
);

-- ترقية آمنة للقواعد القائمة
alter table public.trade_categories
  add column if not exists icon_name text not null default 'briefcase';
alter table public.trade_categories
  add column if not exists is_active boolean not null default true;
alter table public.trade_categories
  add column if not exists sort_order int not null default 0;

create table if not exists public.trades (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.trade_categories(id) on delete cascade,
  name text not null,
  search_keywords text[] not null default '{}',
  is_featured boolean not null default false,
  is_active boolean not null default true,
  sort_order int not null default 0,
  unique (category_id, name)
);

-- ترقية آمنة للقواعد القائمة
alter table public.trades
  add column if not exists search_keywords text[] not null default '{}';

-- 1.4) الإعدادات العامة (صف وحيد id = 1)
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
  updated_at timestamptz not null default now()
);

-- 1.5) جدول العمال والحرفيين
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
    check (status in ('pending_review', 'needs_docs', 'approved', 'rejected', 'suspended')),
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
  created_at timestamptz not null default now()
);

create index if not exists idx_workers_status on public.workers(status);
create index if not exists idx_workers_governorate on public.workers(governorate_id);
create index if not exists idx_workers_district on public.workers(district_id);
create index if not exists idx_workers_agent on public.workers(registered_by_agent_id);
create index if not exists idx_workers_trade_ids on public.workers using gin(trade_ids);

-- ترقية آمنة للقواعد القائمة
alter table public.workers
  add column if not exists gender text not null default 'male';
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'workers_gender_check'
      and conrelid = 'public.workers'::regclass
  ) then
    alter table public.workers
      add constraint workers_gender_check check (gender in ('male', 'female'));
  end if;
end $$;

alter table public.workers
  add column if not exists avatar_path text;
alter table public.workers
  add column if not exists bio text;
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'workers_bio_length_check'
      and conrelid = 'public.workers'::regclass
  ) then
    alter table public.workers
      add constraint workers_bio_length_check check (bio is null or char_length(bio) <= 300);
  end if;
end $$;

-- ترقية آمنة لحالة «ناقص وثائق» وسبب الرفض وتتبع إعادة الرفع في جدول workers
alter table public.workers
  add column if not exists review_note text;
alter table public.workers
  add column if not exists docs_resubmitted_at timestamptz;

do $$
declare
  v_con record;
begin
  -- إزالة قيد status القديم بأمان إن لم يكن يتضمن 'needs_docs'
  for v_con in
    select conname, pg_get_constraintdef(oid) as def
    from pg_constraint
    where conrelid = 'public.workers'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) like '%pending_review%'
      and pg_get_constraintdef(oid) not like '%needs_docs%'
  loop
    execute format('alter table public.workers drop constraint %I', v_con.conname);
  end loop;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.workers'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) like '%needs_docs%'
  ) then
    alter table public.workers
      add constraint workers_status_check
      check (status in ('pending_review', 'needs_docs', 'approved', 'rejected', 'suspended'));
  end if;
end $$;

-- 1.6) مولّد كود طلب غير متسلسل (AWN-XXXXXX) + جدول الطلبات
create sequence if not exists public.order_code_seq start with 1001 increment by 1;

create or replace function public.generate_order_code()
returns text
language plpgsql
volatile
security definer
set search_path = public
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
      'quoted',
      'payment_submitted',
      'confirmed',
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
  quoted_at timestamptz,
  payment_submitted_at timestamptz,
  confirmed_at timestamptz,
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
  created_at timestamptz not null default now()
);

-- ترقية آمنة للقواعد القائمة: أعمدة دورة حياة الطلب وكود غير متسلسل
alter table public.orders alter column order_code set default public.generate_order_code();
alter table public.orders add column if not exists quoted_at timestamptz;
alter table public.orders add column if not exists payment_submitted_at timestamptz;
alter table public.orders add column if not exists confirmed_at timestamptz;
alter table public.orders add column if not exists completed_at timestamptz;
alter table public.orders add column if not exists cancelled_at timestamptz;
alter table public.orders add column if not exists customer_confirmed_at timestamptz;
alter table public.orders add column if not exists rated_at timestamptz;

create index if not exists idx_orders_status on public.orders(status);
create index if not exists idx_orders_code on public.orders(order_code);
create index if not exists idx_orders_worker on public.orders(assigned_worker_id);
create index if not exists idx_orders_created_at on public.orders(created_at desc);

-- ترقية آمنة للقواعد القائمة
alter table public.orders
  add column if not exists preferred_worker_gender text not null default 'any';
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'orders_preferred_worker_gender_check'
      and conrelid = 'public.orders'::regclass
  ) then
    alter table public.orders
      add constraint orders_preferred_worker_gender_check
      check (preferred_worker_gender in ('any', 'male', 'female'));
  end if;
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

-- ----------------------------------------------------------------------------
-- 2) دوال مساعدة لصلاحيات الأدوار وتنظيف أرقام الهواتف
-- ----------------------------------------------------------------------------

create or replace function public.normalize_ye_phone(p_raw text)
returns text
language plpgsql
immutable
as $$
declare
  v_digits text;
begin
  v_digits := regexp_replace(coalesce(p_raw, ''), '[^0-9]', '', 'g');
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
-- 3) Triggers لحماية بيانات العمال وتفعيل المراجعة التلقائية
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
    new.phone := public.normalize_ye_phone(new.phone);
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

create or replace function public.workers_before_insert_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prefix text;
begin
  new.phone := public.normalize_ye_phone(new.phone);

  if not public.is_admin() then
    new.status := 'pending_review';
    new.review_note := null;
    new.docs_resubmitted_at := null;
    new.admin_notes := null;
    new.completed_orders_count := 0;
    new.avg_rating := 0;
    new.profile_update_needs_review := false;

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

      new.auth_user_id := null;
      new.registered_by_agent_id := auth.uid();
      if new.registered_by_agent_name is null or btrim(new.registered_by_agent_name) = '' then
        select p.full_name into new.registered_by_agent_name
        from public.profiles p
        where p.id = auth.uid();
      end if;
    else
      -- يُسمح للعامل المسجل ذاتياً بربط حسابه الخاص فقط (ولا يمكنه ربط حساب شخص آخر)
      if auth.uid() is not null then
        new.auth_user_id := auth.uid();
        insert into public.profiles (id, full_name, phone, gender, role, is_active)
        values (auth.uid(), new.full_name, new.phone, new.gender, 'worker', true)
        on conflict (id) do nothing;
      else
        new.auth_user_id := null;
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
begin
  if not public.is_admin() then
    -- استثناء وحيد محصور بدالة RPC الآمنة agent_resubmit_worker_docs:
    -- يسمح للمندوب النشط صاحب السجل فقط بتحديث مسارات الوثائق وإعادة الحالة إلى pending_review
    -- مع منع لمس admin_notes أو review_note أو أي بيانات حساب/كلمة مرور أو حقول أخرى.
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
        or new.review_note is distinct from old.review_note
        or new.registered_by_agent_id is distinct from old.registered_by_agent_id
        or new.registered_by_agent_name is distinct from old.registered_by_agent_name
        or new.admin_notes is distinct from old.admin_notes
        or new.completed_orders_count is distinct from old.completed_orders_count
        or new.avg_rating is distinct from old.avg_rating
        or new.fcm_tokens is distinct from old.fcm_tokens
      then
        raise exception 'غير مسموح للمندوب بتعديل أي حقول خارج صور الوثائق.';
      end if;
      return new;
    end if;

    -- منع العامل من تعديل أي حقول حساسة أو إدارية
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
    then
      raise exception 'غير مسموح للعامل بتعديل البيانات الأساسية أو الإدارية.';
    end if;

    -- تفعيل المراجعة تلقائياً عند تغيير المهن أو صور الأعمال أو الصورة الشخصية أو النبذة
    if new.trade_ids is distinct from old.trade_ids
      or new.trades_custom is distinct from old.trades_custom
      or new.work_photo_paths is distinct from old.work_photo_paths
      or new.avatar_path is distinct from old.avatar_path
      or new.bio is distinct from old.bio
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

-- تنظيف رقم هاتف العميل قبل إدخال الطلب
create or replace function public.orders_before_insert_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.customer_phone := public.normalize_ye_phone(new.customer_phone);

  if not public.is_admin() then
    new.status := 'new';
    new.assigned_worker_id := null;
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
  end if;

  return new;
end;
$$;

drop trigger if exists trg_orders_before_insert_guard on public.orders;
create trigger trg_orders_before_insert_guard
before insert on public.orders
for each row execute function public.orders_before_insert_guard();

-- ضبط طوابع دورة حياة الطلب تلقائياً عند تغيير status
create or replace function public.orders_before_update_lifecycle()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status is distinct from old.status then
    if new.status = 'quoted' and new.quoted_at is null then
      new.quoted_at := now();
    elsif new.status = 'payment_submitted' and new.payment_submitted_at is null then
      new.payment_submitted_at := now();
    elsif new.status = 'confirmed' and new.confirmed_at is null then
      new.confirmed_at := now();
    elsif new.status = 'pending_admin_review' and new.worker_marked_done_at is null then
      new.worker_marked_done_at := now();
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

-- تحديث عداد الطلبات المكتملة لدى مقدّم الخدمة بشكل ذرّي (atomic)
create or replace function public.orders_sync_worker_completed_count()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    if new.status = 'completed' and new.assigned_worker_id is not null then
      update public.workers
      set completed_orders_count = completed_orders_count + 1
      where id = new.assigned_worker_id;
    end if;
    return new;
  end if;

  if tg_op = 'DELETE' then
    if old.status = 'completed' and old.assigned_worker_id is not null then
      update public.workers
      set completed_orders_count = greatest(0, completed_orders_count - 1)
      where id = old.assigned_worker_id;
    end if;
    return old;
  end if;

  -- UPDATE: التعامل مع تغيّر الحالة أو تغيير العامل المسند
  if old.status = 'completed' and (
    new.status <> 'completed'
    or new.assigned_worker_id is distinct from old.assigned_worker_id
  ) then
    if old.assigned_worker_id is not null then
      update public.workers
      set completed_orders_count = greatest(0, completed_orders_count - 1)
      where id = old.assigned_worker_id;
    end if;
  end if;

  if new.status = 'completed' and (
    old.status <> 'completed'
    or new.assigned_worker_id is distinct from old.assigned_worker_id
  ) then
    if new.assigned_worker_id is not null then
      update public.workers
      set completed_orders_count = completed_orders_count + 1
      where id = new.assigned_worker_id;
    end if;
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

-- orders (لا SELECT مباشر للعموم ولا للعمال!)
drop policy if exists "orders_insert_new_only" on public.orders;
create policy "orders_insert_new_only"
  on public.orders for insert
  to anon, authenticated
  with check (status = 'new');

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

-- ----------------------------------------------------------------------------
-- 6) دوال RPC الآمنة (SECURITY DEFINER)
-- ----------------------------------------------------------------------------

-- 6.0) إنشاء طلب جديد وإرجاع كود الطلب والتوكن فقط (بلا منح SELECT عام)
drop function if exists public.create_public_order(
  text, text, uuid, uuid, text, text, uuid, text, text, jsonb, text, boolean, text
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
  p_preferred_worker_gender text default 'any'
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
  v_preferred_gender text;
  v_photo_clean text;
begin
  v_preferred_gender := case
    when p_preferred_worker_gender in ('any', 'male', 'female') then p_preferred_worker_gender
    else 'any'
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
    status
  ) values (
    public.generate_order_code(),
    btrim(p_customer_name),
    public.normalize_ye_phone(p_customer_phone),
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
    coalesce(p_is_emergency, false),
    v_photo_clean,
    'new'
  )
  returning * into v_row;

  return query select v_row.id, v_row.order_code, v_row.tracking_token, v_row.status, v_row.created_at;
end;
$$;

grant execute on function public.create_public_order(
  text, text, uuid, uuid, text, text, uuid, text, text, jsonb, text, boolean, text, text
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

  select jsonb_build_object(
    'order_code', o.order_code,
    'status', o.status,
    'trade_name', t.name,
    'custom_trade_text', o.custom_trade_text,
    'governorate_name', g.name,
    'district_name', d.name,
    'custom_area_text', o.custom_area_text,
    'preferred_time', o.preferred_time,
    'preferred_worker_gender', o.preferred_worker_gender,
    'is_emergency', o.is_emergency,
    'final_price', o.final_price,
    'scheduled_at_note', o.scheduled_at_note,
    'disclaimer_accepted', o.disclaimer_accepted,
    'payment_verified', o.payment_verified,
    'worker_first_name', case when w.id is not null then split_part(btrim(w.full_name), ' ', 1) else null end,
    'worker_general_area', case when w.id is not null then trim(both ' — ' from concat_ws(' — ', wg.name, coalesce(wd.name, w.custom_area_text))) else null end,
    'customer_rating', o.customer_rating,
    'customer_feedback', o.customer_feedback,
    'customer_confirmed_at', o.customer_confirmed_at,
    'rated_at', o.rated_at,
    'cancellation_fee', o.cancellation_fee,
    'refund_amount', o.refund_amount,
    'cancellation_note', o.cancellation_note,
    'created_at', o.created_at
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
    and public.normalize_ye_phone(o.customer_phone) = public.normalize_ye_phone(p_phone)
  limit 1;

  return v_result;
end;
$$;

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
    status = 'payment_submitted',
    payment_submitted_at = coalesce(o.payment_submitted_at, now())
  where upper(o.order_code) = upper(btrim(p_order_code))
    and o.tracking_token = p_tracking_token
    and public.normalize_ye_phone(o.customer_phone) = public.normalize_ye_phone(p_phone)
    and o.status = 'quoted';

  get diagnostics v_updated_count = row_count;
  return v_updated_count > 0;
end;
$$;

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
    cancellation_note = coalesce(nullif(btrim(p_reason), ''), 'تم الإلغاء من قبل العميل قبل الدفع.')
  where upper(o.order_code) = upper(btrim(p_order_code))
    and o.tracking_token = p_tracking_token
    and public.normalize_ye_phone(o.customer_phone) = public.normalize_ye_phone(p_phone)
    and o.status in ('new', 'quoted');

  get diagnostics v_updated_count = row_count;
  return v_updated_count > 0;
end;
$$;

grant execute on function public.reject_quote_or_cancel_before_payment(text, uuid, text, text) to anon, authenticated;

-- 6.4) تأكيد العميل للإنجاز وإرسال التقييم (مرة واحدة فقط في pending_admin_review أو completed)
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
    and public.normalize_ye_phone(o.customer_phone) = public.normalize_ye_phone(p_phone)
    and o.status in ('pending_admin_review', 'completed')
    and o.rated_at is null
  returning * into v_order;

  if v_order.id is null then
    return false;
  end if;

  if v_order.assigned_worker_id is not null then
    update public.workers w
    set avg_rating = coalesce((
      select round(avg(o2.customer_rating)::numeric, 2)
      from public.orders o2
      where o2.assigned_worker_id = w.id
        and o2.customer_rating is not null
    ), 0)
    where w.id = v_order.assigned_worker_id;
  end if;

  return true;
end;
$$;

grant execute on function public.submit_customer_completion_and_rating(text, uuid, text, int, text) to anon, authenticated;

-- 6.5) إعلان العامل إنجاز الطلب (تحويل confirmed -> pending_admin_review فقط)
create or replace function public.worker_mark_order_done(p_order_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_worker_id uuid;
  v_updated_count int;
begin
  select w.id into v_worker_id
  from public.workers w
  where w.auth_user_id = auth.uid()
  limit 1;

  if v_worker_id is null then
    return false;
  end if;

  update public.orders o
  set
    status = 'pending_admin_review',
    worker_marked_done_at = now()
  where o.id = p_order_id
    and o.assigned_worker_id = v_worker_id
    and o.status = 'confirmed';

  get diagnostics v_updated_count = row_count;
  return v_updated_count > 0;
end;
$$;

revoke all on function public.worker_mark_order_done(uuid) from public, anon;
grant execute on function public.worker_mark_order_done(uuid) to authenticated;

-- 6.6) بيانات لوحة العامل الآمنة (بلا هويات الآخرين أو بيانات العميل الحساسة)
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
      coalesce(t.name, o.custom_trade_text, 'خدمة عامة') as service_name,
      trim(both ' — ' from concat_ws(' — ', g.name, coalesce(d.name, o.custom_area_text))) as general_area,
      o.preferred_time,
      o.scheduled_at_note,
      o.is_emergency,
      o.worker_wage,
      o.status,
      o.worker_payout_status,
      o.payout_method,
      o.payout_ref_number,
      o.payout_date,
      o.transfer_fee_note,
      o.cancellation_note,
      o.worker_marked_done_at,
      o.created_at
    from public.orders o
    left join public.trades t on t.id = o.trade_id
    left join public.governorates g on g.id = o.governorate_id
    left join public.districts d on d.id = o.district_id
    where o.assigned_worker_id = v_worker.id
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

  return jsonb_build_object(
    'worker', jsonb_build_object(
      'id', v_worker.id,
      'full_name', v_worker.full_name,
      'gender', v_worker.gender,
      'trade_ids', v_worker.trade_ids,
      'trades_custom', v_worker.trades_custom,
      'experience_years', v_worker.experience_years,
      'governorate_id', v_worker.governorate_id,
      'district_id', v_worker.district_id,
      'custom_area_text', v_worker.custom_area_text,
      'avatar_path', v_worker.avatar_path,
      'bio', v_worker.bio,
      'work_photo_paths', v_worker.work_photo_paths,
      'status', v_worker.status,
      'is_available_today', v_worker.is_available_today,
      'profile_update_needs_review', v_worker.profile_update_needs_review,
      'last_profile_update_at', v_worker.last_profile_update_at,
      'completed_orders_count', v_worker.completed_orders_count,
      'avg_rating', v_worker.avg_rating,
      'created_at', v_worker.created_at
    ),
    'orders', v_orders,
    'notifications', v_notifications
  );
end;
$$;

revoke all on function public.get_worker_dashboard_data() from public, anon;
grant execute on function public.get_worker_dashboard_data() to authenticated;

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

  v_norm_phone := public.normalize_ye_phone(v_raw);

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
        and public.normalize_ye_phone(p.phone) = v_norm_phone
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
  v_norm := public.normalize_ye_phone(p_phone);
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

-- 6.8) قائمة مقدّمي الخدمة المسجّلين بواسطة المندوب النشط + إحصاءات الأعداد والحالات فقط (بلا أي بيانات حساسة أو مالية)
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
    'suspended', count(*) filter (where w.status = 'suspended')::int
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

-- 6.9) إعادة رفع صور الوثائق الناقصة/المرفوضة لنفس السجل من قِبل المندوب النشط فقط (بأمان ودون كشف الصور القديمة)
create or replace function public.agent_resubmit_worker_docs(
  p_worker_id uuid,
  p_id_doc_type text,
  p_id_front_path text default null,
  p_id_back_path text default null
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
  v_new_front text;
  v_new_back text;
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

  if v_front_clean is null and v_back_clean is null then
    raise exception 'يرجى رفع صورة واحدة جديدة على الأقل قبل الإرسال.';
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

  -- دمج المسارات بأمان دون كشف المسارات القديمة للمندوب:
  -- عند البقاء على نفس نوع الوثيقة يُسمح باستبدال وجه واحد فقط مع الاحتفاظ بالآخر كما هو.
  -- عند تبديل نوع الوثيقة (بطاقة <-> جواز) يجب رفع الصور المطلوبة للنوع الجديد.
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

  perform set_config('awn.allow_agent_doc_resubmit', '1', true);

  update public.workers
  set
    id_doc_type = p_id_doc_type,
    id_front_path = v_new_front,
    id_back_path = v_new_back,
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

revoke all on function public.agent_resubmit_worker_docs(uuid, text, text, text) from public, anon;
grant execute on function public.agent_resubmit_worker_docs(uuid, text, text, text) to authenticated;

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
      coalesce(t.name, o.custom_trade_text, 'خدمة عامة') as service_name,
      trim(both ' — ' from concat_ws(' — ', g.name, coalesce(d.name, o.custom_area_text))) as general_area,
      o.preferred_time,
      o.scheduled_at_note,
      o.is_emergency,
      o.worker_wage,
      o.status,
      o.worker_payout_status,
      o.payout_method,
      o.payout_ref_number,
      o.payout_date,
      o.transfer_fee_note,
      o.cancellation_note,
      o.worker_marked_done_at,
      o.created_at
    from public.orders o
    left join public.trades t on t.id = o.trade_id
    left join public.governorates g on g.id = o.governorate_id
    left join public.districts d on d.id = o.district_id
    where o.assigned_worker_id = v_worker.id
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

  return jsonb_build_object(
    'worker', jsonb_build_object(
      'id', v_worker.id,
      'auth_user_id', v_worker.auth_user_id,
      'has_auth_account', (v_worker.auth_user_id is not null),
      'phone', v_worker.phone,
      'full_name', v_worker.full_name,
      'gender', v_worker.gender,
      'trade_ids', v_worker.trade_ids,
      'trades_custom', v_worker.trades_custom,
      'experience_years', v_worker.experience_years,
      'governorate_id', v_worker.governorate_id,
      'district_id', v_worker.district_id,
      'custom_area_text', v_worker.custom_area_text,
      'avatar_path', v_worker.avatar_path,
      'bio', v_worker.bio,
      'work_photo_paths', v_worker.work_photo_paths,
      'status', v_worker.status,
      'is_available_today', v_worker.is_available_today,
      'profile_update_needs_review', v_worker.profile_update_needs_review,
      'last_profile_update_at', v_worker.last_profile_update_at,
      'completed_orders_count', v_worker.completed_orders_count,
      'avg_rating', v_worker.avg_rating,
      'created_at', v_worker.created_at
    ),
    'orders', v_orders,
    'notifications', v_notifications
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
  v_next_avatar text;
  v_next_work_paths text[];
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

  -- التوفر اليومي
  v_next_available := case
    when p_payload ? 'is_available_today' then coalesce((p_payload->>'is_available_today')::boolean, v_worker.is_available_today)
    else v_worker.is_available_today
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
    avatar_path = v_next_avatar,
    work_photo_paths = v_next_work_paths,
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

-- ----------------------------------------------------------------------------
-- 7) تفعيل Realtime على جدول الإشعارات
-- ----------------------------------------------------------------------------

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'notifications'
    ) then
      alter publication supabase_realtime add table public.notifications;
    end if;
  end if;
end $$;

-- ----------------------------------------------------------------------------
-- 8) Storage Buckets الخاصة (Public = false) وسياسات Signed URLs
-- ----------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('worker-docs', 'worker-docs', false, 5242880, array['image/jpeg', 'image/png', 'image/webp']),
  ('order-files', 'order-files', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set
  public = false,
  file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

-- رفع ملفات التسجيل والطلبات دون منح قراءة عامة أو استعراض للمجلدات (مع فرض نوع وحجم الصورة)
drop policy if exists "worker_docs_upload_all" on storage.objects;
create policy "worker_docs_upload_all"
  on storage.objects for insert
  to anon, authenticated
  with check (
    bucket_id = 'worker-docs'
    and not public.is_agent()
    and (storage.foldername(name))[1] in ('id-front', 'id-back', 'work-photos', 'avatars')
    and lower(storage.extension(name)) in ('jpg', 'jpeg', 'png', 'webp')
    and coalesce((metadata->>'size')::bigint, 0) <= 5242880
  );

-- سياسة INSERT فقط للمندوب النشط (مقيّدة بمساره الخاص agent-uploads/<auth.uid()>/*)
-- بدون أي صلاحية SELECT أو UPDATE أو DELETE أو قراءة صور قديمة أو الكتابة فوق ملفات غيره
drop policy if exists "worker_docs_agent_insert_own_prefix" on storage.objects;
create policy "worker_docs_agent_insert_own_prefix"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'worker-docs'
    and (public.is_agent() or public.is_admin())
    and (storage.foldername(name))[1] = 'agent-uploads'
    and (storage.foldername(name))[2] = auth.uid()::text
    and lower(storage.extension(name)) in ('jpg', 'jpeg', 'png', 'webp')
    and coalesce((metadata->>'size')::bigint, 0) <= 5242880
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
        and exists (
          select 1 from public.workers w
          where w.auth_user_id = auth.uid()
            and name = any(w.work_photo_paths)
        )
      )
      or (
        (storage.foldername(name))[1] = 'avatars'
        and exists (
          select 1 from public.workers w
          where w.auth_user_id = auth.uid()
            and w.avatar_path = name
        )
      )
    )
  );

drop policy if exists "worker_docs_admin_delete" on storage.objects;
create policy "worker_docs_admin_delete"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'worker-docs' and public.is_admin());

-- صلاحيات كاملة للمدير النشط (INSERT / UPDATE) لرفع وتحديث الصور الشخصية وصور الأعمال نيابةً عن أي مقدّم خدمة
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
-- 9) البيانات الابتدائية (Seed Data)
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

-- 9.3) المجموعات السبع للفئات والمهن والخدمات
insert into public.trade_categories (name, icon_name, is_active, sort_order)
values
  ('النظافة واليومية', 'sparkles', true, 1),
  ('البناء والتشطيبات', 'building-2', true, 2),
  ('التأسيسات والصيانة', 'wrench', true, 3),
  ('الحدائق والخارجية', 'trees', true, 4),
  ('التصوير والفنون والإبداع', 'camera', true, 5),
  ('التعليم والتدريس الخصوصي', 'graduation-cap', true, 6),
  ('المناسبات والخدمات الخاصة', 'party-popper', true, 7)
on conflict (name) do update set
  icon_name = case
    when public.trade_categories.icon_name = 'briefcase' then excluded.icon_name
    else public.trade_categories.icon_name
  end,
  sort_order = excluded.sort_order;

-- 9.4) المهن الكاملة لكل مجموعة (مع كلمات ومرادفات البحث المحلية)
insert into public.trades (category_id, name, search_keywords, is_featured, is_active, sort_order)
select c.id, t.name, t.search_keywords, t.is_featured, true, t.sort_order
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
  ('التصوير والفنون والإبداع', 'مصوّر فيديو ومونتاج', array['فيديو','مونتاج','مصور','تصوير','كاميرا','ريلز','اعلان','يوتيوب','تغطيه','مناسبات','درون'], false, 2),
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
