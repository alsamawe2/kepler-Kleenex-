-- قاعدة بيانات كيبلر للتجارة العامة. شغّلها مرة وحدة بـ Supabase ← SQL Editor ← Run. آمن تعيدها.
-- قبلها: Authentication ← Users ← Add user ← Create new user، وسوّي حساب الإدارة (مع Auto Confirm User).

do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'orders' and column_name = 'fayf_qty')
     and exists (select 1 from information_schema.tables where table_schema = 'public' and table_name in
       ('admins','reps','products','customers','orders','order_items','visits','payments','expenses','stock_in')) then
    raise exception 'هذا المشروع بيه جداول تطبيق ثاني. ما تغيّر شي.'; end if;
  if not exists (select 1 from auth.users where encode(sha256(convert_to(lower(email), 'UTF8')), 'hex') = '83f990be05d9376b663010baee6f658cd5ddd91243d346f785f827971a311a93') then
    raise exception 'حساب الإدارة غير موجود. سوّيه أول من Authentication ← Users، وبعدها شغّل الملف مرة ثانية.'; end if;
end $$;

-- ===== الجداول =====
create table if not exists public.admins (email text primary key);

create table if not exists public.reps (
  id bigint generated always as identity primary key,
  user_id uuid unique references auth.users on delete cascade,
  name text not null unique, phone text unique, email text,
  active boolean not null default false, approved boolean not null default false,
  commission int not null default 500 check (commission >= 0), target int not null default 1000,
  created_at timestamptz not null default now());

create table if not exists public.products (
  id text primary key, name text not null, price int not null check (price >= 0),
  cost int not null default 0, min_stock int not null default 0, sort int not null default 0);

create table if not exists public.customers (
  id bigint generated always as identity primary key,
  shop_name text not null, phone text not null unique check (phone ~ '^07\d{9}$'), address text not null, area text,
  rep_id bigint references public.reps on delete set null, route_day smallint check (route_day between 0 and 6),
  lat double precision, lng double precision, notes text, active boolean not null default true,
  created_at timestamptz not null default now());

create table if not exists public.orders (
  id bigint generated always as identity primary key,
  key text not null unique,   -- نفس الطلب إذا انرسل مرتين ينسجل مرة وحدة
  customer_id bigint references public.customers on delete set null,
  shop_name text not null, phone text not null, address text not null,
  lona_qty int not null default 0, fayf_qty int not null default 0,
  lona_price int not null default 0, fayf_price int not null default 0, total int not null,
  status text not null default 'new' check (status in ('new','delivered','canceled')),
  rep_id bigint references public.reps on delete set null, rep_name text, note text,
  created_at timestamptz not null default now(), delivered_at timestamptz);

create table if not exists public.order_items (
  id bigint generated always as identity primary key,
  order_id bigint not null references public.orders on delete cascade,
  product_id text not null references public.products, variant text not null,
  qty int not null check (qty > 0), price int not null);

create table if not exists public.visits (
  id bigint generated always as identity primary key,
  customer_id bigint not null references public.customers on delete cascade,
  rep_id bigint not null references public.reps on delete cascade,
  result text not null check (result in ('no_order','closed')), created_at timestamptz not null default now());

create table if not exists public.payments (
  id bigint generated always as identity primary key,
  customer_id bigint not null references public.customers, order_id bigint references public.orders on delete set null,
  amount int not null check (amount > 0), created_at timestamptz not null default now());

create table if not exists public.expenses (
  id bigint generated always as identity primary key,
  kind text not null, amount int not null check (amount > 0), note text, created_at timestamptz not null default now());

create table if not exists public.stock_in (
  id bigint generated always as identity primary key,
  product_id text not null references public.products, qty int not null check (qty <> 0),
  unit_cost int check (unit_cost > 0), note text, created_at timestamptz not null default now());

create index if not exists orders_created on public.orders (created_at desc);
create index if not exists orders_rep on public.orders (rep_id);
create index if not exists orders_phone on public.orders (phone, created_at);
create index if not exists items_order on public.order_items (order_id);
create index if not exists customers_rep on public.customers (rep_id);

insert into public.products (id, name, price, sort) values
  ('fayf','فايف ستار',22500,1), ('bag','كيس جينيفر',5000,2), ('pharm','علاگة صيدلية',99000,3),
  ('sponge','إسفنج',6000,4), ('big','علاگة كبير',55000,5),
  ('ts1000','علاگة صيدلية تيشيرت — 1000 قطعة',16500,6), ('ts2000','علاگة صيدلية تيشيرت — 2000 قطعة',32000,7),
  ('tote','توت باگ',1000,8)
on conflict (id) do nothing;

-- active: يظهر بالموقع. commission: عمولة المندوب للوحدة (فايف ستار عمولته من حساب المندوب)
do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'products' and column_name = 'commission') then
    alter table public.products add column active boolean not null default true, add column commission int not null default 0 check (commission >= 0);
    update public.products set commission = 50 where id = 'tote';
  end if;
end $$;

-- المخزون: وارد، مسلّم، محجوز للطلبات الجديدة
create or replace view public.stock_levels with (security_invoker = true) as
with sold as (
  select 'fayf' as product_id, fayf_qty as qty, status from public.orders
  union all
  select i.product_id, i.qty, o.status from public.order_items i join public.orders o on o.id = i.order_id)
select p.id as product_id, p.name, p.min_stock,
  coalesce((select sum(s.qty) from public.stock_in s where s.product_id = p.id), 0)::int as qty_in,
  coalesce((select sum(s.qty) from sold s where s.product_id = p.id and s.status = 'delivered'), 0)::int as qty_out,
  coalesce((select sum(s.qty) from sold s where s.product_id = p.id and s.status = 'new'), 0)::int as qty_reserved
from public.products p order by p.sort;

-- ===== منو يشوف شنو =====
create or replace function public.is_admin() returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.admins where email = lower(auth.jwt() ->> 'email')) $$;
create or replace function public.my_rep() returns bigint language sql stable security definer set search_path = '' as
$$ select id from public.reps where user_id = auth.uid() and active and approved $$;

do $$ declare t text; begin
  foreach t in array array['admins','reps','products','customers','orders','order_items','visits','payments','expenses','stock_in'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('drop policy if exists admin_all on public.%I', t);
    if t <> 'admins' then
      execute format('grant select, insert, update, delete on public.%I to authenticated', t);
      execute format('create policy admin_all on public.%I for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()))', t);
    end if;
  end loop;
end $$;
revoke all on public.stock_levels from anon, authenticated;
grant select on public.stock_levels to authenticated;

drop policy if exists rep_self on public.reps;
create policy rep_self on public.reps for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists rep_read on public.customers;
create policy rep_read on public.customers for select to authenticated using (rep_id = (select public.my_rep()));
drop policy if exists rep_add on public.customers;
create policy rep_add on public.customers for insert to authenticated with check (rep_id = (select public.my_rep()));
drop policy if exists rep_read on public.orders;
create policy rep_read on public.orders for select to authenticated using (rep_id = (select public.my_rep()));
drop policy if exists rep_read on public.order_items;
create policy rep_read on public.order_items for select to authenticated using (order_id in (select id from public.orders));
drop policy if exists rep_read on public.visits;
create policy rep_read on public.visits for select to authenticated using (rep_id = (select public.my_rep()));
drop policy if exists rep_add on public.visits;
create policy rep_add on public.visits for insert to authenticated
  with check (rep_id = (select public.my_rep()) and customer_id in (select id from public.customers));

-- ===== تلقائي =====
-- تسجيل مندوب جديد من rep.html ينتظر موافقة الإدارة
create or replace function public.on_signup() returns trigger language plpgsql security definer set search_path = '' as $$
declare n text := trim(new.raw_user_meta_data ->> 'name'); p text := new.raw_user_meta_data ->> 'phone';
begin
  if length(n) between 3 and 60 and p ~ '^07\d{9}$' then
    if exists (select 1 from public.reps where name = n) then n := n || ' ' || right(p, 4); end if;
    insert into public.reps (user_id, name, phone, email) values (new.id, n, p, lower(new.email));
  end if;
  return new;
end $$;
drop trigger if exists kk_signup on auth.users;
create trigger kk_signup after insert on auth.users for each row execute function public.on_signup();

create or replace function public.on_status() returns trigger language plpgsql set search_path = '' as $$
begin new.delivered_at := case when new.status = 'delivered' then coalesce(old.delivered_at, now()) end; return new; end $$;
drop trigger if exists kk_status on public.orders;
create trigger kk_status before update of status on public.orders for each row execute function public.on_status();

-- سعر الشراء المكتوب بالوارد يصير كلفة المنتج لحساب الأرباح
create or replace function public.on_stock() returns trigger language plpgsql set search_path = '' as $$
begin if new.unit_cost is not null then update public.products set cost = new.unit_cost where id = new.product_id; end if; return null; end $$;
drop trigger if exists kk_stock on public.stock_in;
create trigger kk_stock after insert on public.stock_in for each row execute function public.on_stock();

-- ===== الطلبات (الأسعار من جدول المنتجات، مو من المتصفح) =====
create or replace function public._save_order(c public.customers, shop text, addr text, r bigint, rname text, p_note text, fayf int, items jsonb, p_key text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare o public.orders; fp int; bad int; extra int;
begin
  if length(p_key) not between 16 and 80 or p_key is null then raise exception 'bad key'; end if;
  fayf := coalesce(fayf, 0); items := coalesce(nullif(items, 'null'), '[]');
  select count(*) filter (where p.id is null or p.id = 'fayf' or not coalesce(e ->> 'q' ~ '^[1-9]\d{0,2}$', false)
           or (p.id = 'tote' and not coalesce(e ->> 'v' in ('بنفسجي','أخضر','بيج'), false)))
    into bad from jsonb_array_elements(items) e left join public.products p on p.id = e ->> 'p';
  if bad > 0 or fayf not between 0 and 999 or jsonb_array_length(items) > 30 or (fayf = 0 and jsonb_array_length(items) = 0) then
    raise exception 'bad items'; end if;
  select price into fp from public.products where id = 'fayf';
  select coalesce(sum((e ->> 'q')::int * p.price), 0) into extra from jsonb_array_elements(items) e join public.products p on p.id = e ->> 'p';
  insert into public.orders (key, customer_id, shop_name, phone, address, fayf_qty, fayf_price, total, rep_id, rep_name, note)
    values (p_key, c.id, shop, c.phone, addr, fayf, fp, fayf * fp + extra, r, rname, nullif(left(p_note, 1000), ''))
    on conflict (key) do nothing returning * into o;
  if o.id is null then select * into o from public.orders where key = p_key;
  else insert into public.order_items (order_id, product_id, variant, qty, price)
    select o.id, p.id, coalesce(case when p.id = 'tote' then e ->> 'v' end, p.name), (e ->> 'q')::int, p.price
      from jsonb_array_elements(items) e join public.products p on p.id = e ->> 'p';
  end if;
  return jsonb_build_object('id', o.id, 'total', o.total);
end $$;

create or replace function public.place_order(p_shop text, p_phone text, p_addr text, p_rep text default null, p_note text default null,
  p_lona int default 0, p_fayf int default 0, p_key text default null, p_items jsonb default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare c public.customers; r public.reps;
begin
  p_shop := trim(p_shop); p_addr := trim(p_addr);
  if not coalesce(length(p_shop) between 1 and 120 and p_phone ~ '^07\d{9}$' and length(p_addr) between 5 and 300, false) then raise exception 'bad customer'; end if;
  if (select count(*) from public.orders where phone = p_phone and created_at > now() - interval '10 minutes' and key <> coalesce(p_key, '')) >= 10 then
    raise exception 'too many orders'; end if;
  insert into public.customers (shop_name, phone, address) values (p_shop, p_phone, p_addr) on conflict (phone) do nothing;
  select * into c from public.customers where phone = p_phone;
  select * into r from public.reps where active and approved and (name = trim(p_rep) or id = c.rep_id) order by (name = trim(p_rep)) desc limit 1;
  return public._save_order(c, p_shop, p_addr, r.id, coalesce(r.name, nullif(left(trim(p_rep), 60), '')), p_note, p_fayf, p_items, p_key);
end $$;

create or replace function public.rep_place_order(p_customer bigint, p_lona int default 0, p_fayf int default 0, p_note text default null,
  p_key text default null, p_items jsonb default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare c public.customers; r public.reps;
begin
  select * into r from public.reps where id = public.my_rep();
  select * into c from public.customers where id = p_customer and rep_id = r.id and active;
  if c.id is null then raise exception 'not your customer'; end if;
  return public._save_order(c, c.shop_name, concat_ws(' - ', nullif(c.area, ''), c.address), r.id, r.name, p_note, p_fayf, p_items, p_key);
end $$;

-- نفس الدالتين، ومعاهم المنتجات الإضافية
create or replace function public.place_order_v2(a jsonb, p_extra jsonb default null) returns jsonb language sql security definer set search_path = '' as $$
  select public.place_order(a ->> 'p_shop', a ->> 'p_phone', a ->> 'p_addr', a ->> 'p_rep', a ->> 'p_note', 0, (a ->> 'p_fayf')::int, a ->> 'p_key',
    coalesce(nullif(a -> 'p_items', 'null'), '[]') || coalesce(p_extra, '[]')) $$;
create or replace function public.rep_place_order_v2(a jsonb, p_extra jsonb default null) returns jsonb language sql security definer set search_path = '' as $$
  select public.rep_place_order((a ->> 'p_customer')::bigint, 0, (a ->> 'p_fayf')::int, a ->> 'p_note', a ->> 'p_key',
    coalesce(nullif(a -> 'p_items', 'null'), '[]') || coalesce(p_extra, '[]')) $$;

create or replace function public.rep_cancel_order(p_id bigint) returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.orders set status = 'canceled' where id = p_id and rep_id = public.my_rep() and status = 'new';
  if not found then raise exception 'cannot cancel'; end if;
end $$;

drop function if exists public.rep_products();
create function public.rep_products() returns table (id text, name text, price int, active boolean, commission int) language sql stable security definer set search_path = '' as
$$ select p.id, p.name, p.price, p.active, p.commission from public.products p where public.my_rep() is not null order by p.sort $$;
create or replace function public.catalog() returns table (id text, price int, active boolean) language sql stable security definer set search_path = '' as
$$ select p.id, p.price, p.active from public.products p $$;
-- يرجّع اسم المحل بس. العنوان ما ينكشف لأي شخص يكتب رقم الهاتف
create or replace function public.get_customer(p_phone text) returns table (shop_name text) language sql stable security definer set search_path = '' as
$$ select c.shop_name from public.customers c where c.phone = p_phone and c.active $$;
create or replace function public.login_email(p_phone text) returns text language sql stable security definer set search_path = '' as
$$ select r.email from public.reps r where r.phone = p_phone $$;

revoke all on function public.is_admin(), public.my_rep(), public.on_signup(), public.on_status(), public.on_stock(),
  public._save_order(public.customers,text,text,bigint,text,text,int,jsonb,text), public.place_order(text,text,text,text,text,int,int,text,jsonb),
  public.rep_place_order(bigint,int,int,text,text,jsonb), public.place_order_v2(jsonb,jsonb), public.rep_place_order_v2(jsonb,jsonb),
  public.rep_cancel_order(bigint), public.rep_products(), public.catalog(), public.get_customer(text), public.login_email(text) from public, anon, authenticated;
grant execute on function public.is_admin(), public.my_rep(), public.rep_place_order(bigint,int,int,text,text,jsonb),
  public.rep_place_order_v2(jsonb,jsonb), public.rep_cancel_order(bigint), public.rep_products() to authenticated;
grant execute on function public.place_order(text,text,text,text,text,int,int,text,jsonb), public.place_order_v2(jsonb,jsonb),
  public.catalog(), public.get_customer(text), public.login_email(text) to anon, authenticated;

-- ===== إشعارات الطلبات على جهاز الإدارة (Web Push) =====
-- المفاتيح تنولد داخل دالة push أول مرة. الجدول بدون policies، فما يقراه إلا السيرفر
create extension if not exists pg_net with schema extensions;
create table if not exists public.push_subs (endpoint text primary key, p256dh text not null, auth text not null, created_at timestamptz not null default now());
create table if not exists public.push_keys (id int primary key default 1 check (id = 1), public_key text, private_key text, secret text not null default gen_random_uuid()::text);
insert into public.push_keys (id) values (1) on conflict do nothing;
alter table public.push_keys enable row level security;
revoke all on public.push_keys from anon, authenticated;
alter table public.push_subs enable row level security;
drop policy if exists admin_all on public.push_subs;
create policy admin_all on public.push_subs for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
grant select, insert, update, delete on public.push_subs to authenticated;

create or replace function public.notify_push() returns trigger language plpgsql security definer set search_path = '' as $$
declare s text;
begin
  select secret into s from public.push_keys where id = 1;
  perform net.http_post(url := 'https://tfcbluygxnoatulvaivq.supabase.co/functions/v1/push',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-kk-secret', s),
    body := jsonb_build_object('id', new.id));
  return null;
exception when others then raise warning 'notify_push: %', sqlerrm; return null;
end $$;
drop trigger if exists kk_push on public.orders;
create trigger kk_push after insert on public.orders for each row execute function public.notify_push();

-- تيليجرام انتهى: نشيل الـ trigger القديم وجدول التوكن
drop trigger if exists orders_notify on public.orders;
drop function if exists public.notify_order();
drop table if exists public.private_config;

-- حساب الإدارة ينعرف ببصمة الإيميل (نفس ADMINS بـ index.html)
insert into public.admins select lower(email) from auth.users
  where encode(sha256(convert_to(lower(email), 'UTF8')), 'hex') = '83f990be05d9376b663010baee6f658cd5ddd91243d346f785f827971a311a93' on conflict do nothing;
notify pgrst, 'reload schema';
