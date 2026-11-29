-- إشعار تليغرام من السيرفر (التوكن يبقى داخل قاعدة البيانات فقط، مو بالموقع)
-- شغّله مرة وحدة بـ Supabase > SQL Editor، بعد ما تسوي توكن جديد من BotFather (/revoke ثم /token)

create extension if not exists pg_net with schema extensions;

create table if not exists private_config(key text primary key, value text not null);
alter table private_config enable row level security;   -- بدون policies = ما أحد يقرأه من الموقع

-- بدّل القيمتين:
insert into private_config(key,value) values
  ('tg_token','ضع_التوكن_الجديد_هنا'),
  ('tg_chat','ضع_الشات_آيدي_هنا')
on conflict (key) do update set value = excluded.value;

create or replace function notify_order() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
declare j jsonb := to_jsonb(new); tok text; chat text; msg text;
begin
  select value into tok  from private_config where key = 'tg_token';
  select value into chat from private_config where key = 'tg_chat';
  if tok is null or chat is null then return new; end if;
  msg := 'طلب جديد #' || coalesce(j->>'id','') || E'\n'
      || 'المحل: '    || coalesce(j->>'shop_name','') || E'\n'
      || 'الهاتف: '   || coalesce(j->>'phone','') || E'\n'
      || 'العنوان: '  || coalesce(j->>'address','') || E'\n'
      || 'فايف: '     || coalesce(j->>'fayf_qty','0') || E'\n'
      || 'المجموع: '  || coalesce(j->>'total','0') || E' د.ع\n'
      || 'المندوب: '  || coalesce(j->>'rep_name','—') || E'\n'
      || 'ملاحظات: '  || coalesce(j->>'note','—');
  perform net.http_post(
    url  := 'https://api.telegram.org/bot' || tok || '/sendMessage',
    body := jsonb_build_object('chat_id', chat, 'text', msg));
  return new;
end $$;

drop trigger if exists orders_notify on orders;
create trigger orders_notify after insert on orders
for each row execute function notify_order();
