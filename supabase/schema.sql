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
  phone text not null default '',
  role text not null check (role in ('admin', 'agent', 'worker')),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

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

-- 1.3) تصنيفات المهن والمهن اليدوية اليمنية
create table if not exists public.trade_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  sort_order int not null default 0
);

create table if not exists public.trades (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.trade_categories(id) on delete cascade,
  name text not null,
  is_featured boolean not null default false,
  is_active boolean not null default true,
  sort_order int not null default 0,
  unique (category_id, name)
);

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
  work_photo_paths text[] not null default '{}',
  status text not null default 'pending_review'
    check (status in ('pending_review', 'approved', 'rejected', 'suspended')),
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

-- 1.6) تسلسل أرقام الطلبات + جدول الطلبات
create sequence if not exists public.order_code_seq start with 1001 increment by 1;

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_code text not null unique default ('AWN-' || nextval('public.order_code_seq')::text),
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
  worker_marked_done_at timestamptz,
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

create index if not exists idx_orders_status on public.orders(status);
create index if not exists idx_orders_code on public.orders(order_code);
create index if not exists idx_orders_worker on public.orders(assigned_worker_id);
create index if not exists idx_orders_created_at on public.orders(created_at desc);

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

create or replace function public.workers_before_insert_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.phone := public.normalize_ye_phone(new.phone);

  if not public.is_admin() then
    new.status := 'pending_review';
    new.admin_notes := null;
    new.completed_orders_count := 0;
    new.avg_rating := 0;
    new.profile_update_needs_review := false;

    if public.is_agent() then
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
        insert into public.profiles (id, full_name, phone, role, is_active)
        values (auth.uid(), new.full_name, new.phone, 'worker', true)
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
begin
  if not public.is_admin() then
    -- منع العامل من تعديل أي حقول حساسة أو إدارية
    if new.auth_user_id is distinct from old.auth_user_id
      or new.full_name is distinct from old.full_name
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
      or new.registered_by_agent_id is distinct from old.registered_by_agent_id
      or new.registered_by_agent_name is distinct from old.registered_by_agent_name
      or new.admin_notes is distinct from old.admin_notes
      or new.completed_orders_count is distinct from old.completed_orders_count
      or new.avg_rating is distinct from old.avg_rating
    then
      raise exception 'غير مسموح للعامل بتعديل البيانات الأساسية أو الإدارية.';
    end if;

    -- تفعيل المراجعة تلقائياً عند تغيير المهن أو صور الأعمال
    if new.trade_ids is distinct from old.trade_ids
      or new.trades_custom is distinct from old.trades_custom
      or new.work_photo_paths is distinct from old.work_photo_paths
    then
      new.profile_update_needs_review := true;
      new.last_profile_update_at := now();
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

-- ----------------------------------------------------------------------------
-- 4) Views آمنة ومحدودة الصلاحيات
-- ----------------------------------------------------------------------------

-- 4.1) ملخص محدود للمندوب (بدون هوية أو هاتف أو عنوان دقيق)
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
  w.created_at
from public.workers w
where
  public.is_admin()
  or (public.is_agent() and w.registered_by_agent_id = auth.uid());

revoke all on public.agent_workers_summary from public, anon;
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

-- profiles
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
  using (true);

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
  p_order_photo_path text default null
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
begin
  insert into public.orders (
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
    is_emergency,
    order_photo_path,
    status
  ) values (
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
    coalesce(p_is_emergency, false),
    nullif(btrim(coalesce(p_order_photo_path, '')), ''),
    'new'
  )
  returning * into v_row;

  return query select v_row.id, v_row.order_code, v_row.tracking_token, v_row.status, v_row.created_at;
end;
$$;

grant execute on function public.create_public_order(
  text, text, uuid, uuid, text, text, uuid, text, text, jsonb, text, boolean, text
) to anon, authenticated;

-- 6.1) استعلام العميل عن طلبه (بلا هاتف عامل وبلا عنوان دقيق وبلا تفصيل العمولة)
create or replace function public.get_order_for_customer(
  p_order_code text,
  p_tracking_token uuid default null,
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
  select jsonb_build_object(
    'order_code', o.order_code,
    'tracking_token', o.tracking_token,
    'status', o.status,
    'trade_name', t.name,
    'custom_trade_text', o.custom_trade_text,
    'governorate_name', g.name,
    'district_name', d.name,
    'custom_area_text', o.custom_area_text,
    'preferred_time', o.preferred_time,
    'is_emergency', o.is_emergency,
    'final_price', o.final_price,
    'scheduled_at_note', o.scheduled_at_note,
    'disclaimer_accepted', o.disclaimer_accepted,
    'payment_verified', o.payment_verified,
    'worker_first_name', case when w.id is not null then split_part(btrim(w.full_name), ' ', 1) else null end,
    'worker_general_area', case when w.id is not null then trim(both ' — ' from concat_ws(' — ', wg.name, coalesce(wd.name, w.custom_area_text))) else null end,
    'customer_rating', o.customer_rating,
    'customer_feedback', o.customer_feedback,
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
    and (p_tracking_token is null or o.tracking_token = p_tracking_token)
    and public.normalize_ye_phone(o.customer_phone) = public.normalize_ye_phone(p_phone)
  limit 1;

  return v_result;
end;
$$;

grant execute on function public.get_order_for_customer(text, uuid, text) to anon, authenticated;

-- 6.2) موافقة العميل على السعر وإرسال سند الدفع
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
begin
  if coalesce(p_disclaimer_accepted, false) is not true then
    raise exception 'يجب الموافقة على إخلاء المسؤولية والشروط قبل إرسال سند الدفع.';
  end if;

  if p_receipt_path is null or btrim(p_receipt_path) = '' then
    raise exception 'يجب إرفاق صورة سند التحويل.';
  end if;

  update public.orders o
  set
    disclaimer_accepted = true,
    payment_receipt_path = btrim(p_receipt_path),
    status = 'payment_submitted'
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

-- 6.4) تأكيد العميل للإنجاز وإرسال التقييم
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
    customer_feedback = nullif(btrim(coalesce(p_feedback, '')), '')
  where upper(o.order_code) = upper(btrim(p_order_code))
    and o.tracking_token = p_tracking_token
    and public.normalize_ye_phone(o.customer_phone) = public.normalize_ye_phone(p_phone)
    and o.status in ('confirmed', 'pending_admin_review', 'completed')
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
      'trade_ids', v_worker.trade_ids,
      'trades_custom', v_worker.trades_custom,
      'experience_years', v_worker.experience_years,
      'governorate_id', v_worker.governorate_id,
      'district_id', v_worker.district_id,
      'custom_area_text', v_worker.custom_area_text,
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

insert into storage.buckets (id, name, public)
values
  ('worker-docs', 'worker-docs', false),
  ('order-files', 'order-files', false)
on conflict (id) do update set public = false;

-- رفع ملفات التسجيل والطلبات دون منح قراءة عامة أو استعراض للمجلدات
drop policy if exists "worker_docs_upload_all" on storage.objects;
create policy "worker_docs_upload_all"
  on storage.objects for insert
  to anon, authenticated
  with check (
    bucket_id = 'worker-docs'
    and (storage.foldername(name))[1] in ('id-front', 'id-back', 'work-photos')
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
    )
  );

drop policy if exists "worker_docs_admin_delete" on storage.objects;
create policy "worker_docs_admin_delete"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'worker-docs' and public.is_admin());

drop policy if exists "order_files_upload_all" on storage.objects;
create policy "order_files_upload_all"
  on storage.objects for insert
  to anon, authenticated
  with check (
    bucket_id = 'order-files'
    and (storage.foldername(name))[1] in ('orders', 'receipts')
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

-- 9.3) المجموعات الأربع للمهن اليدوية اليمنية
insert into public.trade_categories (name, sort_order)
values
  ('النظافة واليومية', 1),
  ('البناء والتشطيبات', 2),
  ('التأسيسات والصيانة', 3),
  ('الحدائق والخارجية', 4)
on conflict (name) do nothing;

-- 9.4) المهن الكاملة لكل مجموعة
insert into public.trades (category_id, name, is_featured, is_active, sort_order)
select c.id, t.name, t.is_featured, true, t.sort_order
from public.trade_categories c
join (values
  -- النظافة واليومية
  ('النظافة واليومية', 'تنظيف خزانات مياه', true, 1),
  ('النظافة واليومية', 'تنظيف أحواش وأسطح', false, 2),
  ('النظافة واليومية', 'تنظيف نوافذ وزجاج', false, 3),
  ('النظافة واليومية', 'تنظيف شقق ومنازل وعمارات', true, 4),
  ('النظافة واليومية', 'إخراج مخلفات عمائر ومواد بناء', true, 5),
  ('النظافة واليومية', 'عامل حر / أعمال عامة وتحميل وتنزيل', false, 6),
  -- البناء والتشطيبات
  ('البناء والتشطيبات', 'معلم بناء (حجر/بلك)', true, 1),
  ('البناء والتشطيبات', 'مليّس (لبّاش/مساح)', false, 2),
  ('البناء والتشطيبات', 'مبلّط (سيراميك/بلاط/رخام)', true, 3),
  ('البناء والتشطيبات', 'مرنّج (دهان/ديكورات/ورق جدران)', true, 4),
  ('البناء والتشطيبات', 'جبس وبلاستر', false, 5),
  ('البناء والتشطيبات', 'عزل أسطح وخزانات', false, 6),
  ('البناء والتشطيبات', 'قرميد', false, 7),
  ('البناء والتشطيبات', 'لحّام وحدّاد', false, 8),
  ('البناء والتشطيبات', 'ألمنيوم وزجاج', false, 9),
  -- التأسيسات والصيانة
  ('التأسيسات والصيانة', 'سباك', true, 1),
  ('التأسيسات والصيانة', 'كهربائي منازل', true, 2),
  ('التأسيسات والصيانة', 'فني طاقة شمسية وبطاريات وإنفرترات', true, 3),
  ('التأسيسات والصيانة', 'فني تكييف وتبريد', false, 4),
  ('التأسيسات والصيانة', 'فني غسالات وثلاجات', false, 5),
  ('التأسيسات والصيانة', 'نجّار', false, 6),
  ('التأسيسات والصيانة', 'فني صيانة عامة', false, 7),
  -- الحدائق والخارجية
  ('الحدائق والخارجية', 'عامل حدائق وتشجير', false, 1),
  ('الحدائق والخارجية', 'حفّار', false, 2),
  ('الحدائق والخارجية', 'فني مجاري وتسليك', false, 3),
  ('الحدائق والخارجية', 'حمّال عفش وتغليف', false, 4)
) as t(category_name, name, is_featured, sort_order)
  on c.name = t.category_name
on conflict (category_id, name) do nothing;
