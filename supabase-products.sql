-- كيبلر: إضافة المنتجات الجديدة لقاعدة البيانات + احتسابها بالطلبات
-- شغّله مرة وحدة بـ Supabase ← SQL Editor ← Run. آمن تعيده أكثر من مرة.

-- 1) المنتجات (الأسعار تنحسب من هنا بالسيرفر، مو من المتصفح)
insert into public.products (id, name, price) values
  ('bag',    'كيس جينيفر',                     5000),
  ('pharm',  'علاگة صيدلية',                   99000),
  ('sponge', 'إسفنج',                           6000),
  ('big',    'علاگة كبير',                     55000),
  ('ts1000', 'علاگة صيدلية تيشيرت — 1000 قطعة', 16500),
  ('ts2000', 'علاگة صيدلية تيشيرت — 2000 قطعة', 32000)
on conflict (id) do update set name = excluded.name, price = excluded.price;

-- 2) عمود يميّز عناصر الطلب (فارغ = توت باگ مثل قبل)
alter table public.order_items add column if not exists product_id text;

-- 3) مساعد داخلي: يستدعي دالة الطلب الموجودة بأسماء معاملاتها وأنواعها الحقيقية
create or replace function public._kk_call(fn text, a jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare f oid; args text; r jsonb;
begin
  select p.oid into f from pg_proc p
   where p.proname = fn and p.pronamespace = 'public'::regnamespace
   order by p.pronargs desc limit 1;
  if f is null then raise exception 'function % not found', fn; end if;
  select string_agg(format('%I => ($1->%s%L)::%s', x.n,
           case when x.t in ('json'::regtype, 'jsonb'::regtype) then '' else '>' end,
           x.n, format_type(x.t, null)), ', ')
    into args
    from pg_proc p,
         unnest(p.proargnames[1:p.pronargs], p.proargtypes::oid[]) as x(n, t)
   where p.oid = f and a ? x.n and a->x.n <> 'null'::jsonb;
  execute format('select to_jsonb(x) from public.%I(%s) x', fn, coalesce(args, '')) into r using a;
  return r;
end $$;
revoke all on function public._kk_call(text, jsonb) from public, anon, authenticated;

-- 4) يضيف المنتجات الجديدة للطلب ويحدّث المجموع (مرة وحدة لكل طلب)
create or replace function public._kk_extras(r jsonb, p_extra jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare added numeric; nt numeric;
begin
  if r is null or p_extra is null or jsonb_typeof(p_extra) <> 'array' then return r; end if;
  if exists (select 1 from order_items i where i.order_id::text = r->>'id'
              and i.product_id is not null and i.product_id <> 'tote') then return r; end if;
  with ins as (
    insert into order_items (order_id, product_id, variant, qty, price)
    select o.id, pr.id, pr.name, least((e->>'q')::int, 999), pr.price
      from jsonb_array_elements(p_extra) e
      join products pr on pr.id = e->>'p'
      join orders o on o.id::text = r->>'id'
     where (e->>'q') ~ '^[0-9]+$' and (e->>'q')::int > 0
       and pr.id not in ('lona', 'fayf', 'tote')
    returning qty * price as v)
  select coalesce(sum(v), 0) into added from ins;
  if added > 0 then
    update orders set total = total + added where id::text = r->>'id' returning total into nt;
    r := jsonb_set(r, '{total}', to_jsonb(nt));
  end if;
  return r;
end $$;
revoke all on function public._kk_extras(jsonb, jsonb) from public, anon, authenticated;

-- 5) دوال الطلب الجديدة (تلف على القديمة بدون تغييرها)
create or replace function public.place_order_v2(a jsonb, p_extra jsonb default null)
returns jsonb language plpgsql security definer set search_path = public as $$
begin return public._kk_extras(public._kk_call('place_order', a), p_extra); end $$;

create or replace function public.rep_place_order_v2(a jsonb, p_extra jsonb default null)
returns jsonb language plpgsql security definer set search_path = public as $$
begin return public._kk_extras(public._kk_call('rep_place_order', a), p_extra); end $$;

revoke all on function public.place_order_v2(jsonb, jsonb) from public;
revoke all on function public.rep_place_order_v2(jsonb, jsonb) from public, anon;
grant execute on function public.place_order_v2(jsonb, jsonb) to anon, authenticated;
grant execute on function public.rep_place_order_v2(jsonb, jsonb) to authenticated;

notify pgrst, 'reload schema';
