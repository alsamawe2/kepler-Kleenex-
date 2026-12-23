-- إشعار تليغرام من السيرفر (التوكن يبقى داخل قاعدة البيانات فقط، مو بالموقع)
-- شغّله بمشروع كيبلر نفسه (اللي بيه جدول orders) من Supabase > SQL Editor،
-- بعد ما تسوي توكن جديد من BotFather (/revoke ثم /token). آمن تعيده أكثر من مرة.

do $$ begin
  if to_regclass('public.orders') is null then
    raise exception 'جدول orders غير موجود: هذا مو مشروع كيبلر. بدّل المشروع من أعلى الصفحة.';
  end if;
end $$;

create extension if not exists pg_net with schema extensions;

create table if not exists public.private_config(key text primary key, value text not null);
alter table public.private_config enable row level security;   -- بدون policies = ما أحد يقرأه من الموقع
revoke all on public.private_config from anon, authenticated;

-- بدّل القيمتين:
insert into public.private_config(key,value) values
  ('tg_token','ضع_التوكن_الجديد_هنا'),
  ('tg_chat','ضع_الشات_آيدي_هنا')
on conflict (key) do update set value = excluded.value;

create or replace function public.notify_order() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
declare j jsonb; tok text; chat text; msg text; items text;
begin
  select value into tok  from private_config where key = 'tg_token';
  select value into chat from private_config where key = 'tg_chat';
  if tok is null or chat is null then return null; end if;
  -- الـtrigger ينفّذ بنهاية العملية، فالأصناف والمجموع النهائي يكونون مسجلين
  select to_jsonb(o) into j from orders o where o.id = new.id;
  if j is null then return null; end if;
  select string_agg(coalesce(i.variant,'') || ': ' || i.qty, E'\n') into items from order_items i where i.order_id = new.id;
  msg := 'طلب جديد #' || (j->>'id') || E'\n'
      || 'المحل: '    || coalesce(j->>'shop_name','') || E'\n'
      || 'الهاتف: '   || coalesce(j->>'phone','') || E'\n'
      || 'العنوان: '  || coalesce(j->>'address','') || E'\n'
      || case when coalesce((j->>'fayf_qty')::int,0) > 0 then 'فايف: ' || (j->>'fayf_qty') || E'\n' else '' end
      || coalesce(items || E'\n','')
      || 'المجموع: '  || coalesce(j->>'total','0') || E' د.ع\n'
      || 'المندوب: '  || coalesce(nullif(j->>'rep_name',''),'—') || E'\n'
      || 'ملاحظات: '  || coalesce(nullif(j->>'note',''),'—');
  perform net.http_post(
    url  := 'https://api.telegram.org/bot' || tok || '/sendMessage',
    body := jsonb_build_object('chat_id', chat, 'text', msg));
  return null;
exception when others then
  raise warning 'notify_order: %', sqlerrm;  -- فشل الإشعار ما يوقف تسجيل الطلب
  return null;
end $$;

drop trigger if exists orders_notify on public.orders;
create constraint trigger orders_notify after insert on public.orders
deferrable initially deferred for each row execute function public.notify_order();
