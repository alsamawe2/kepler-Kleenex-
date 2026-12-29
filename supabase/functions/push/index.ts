// إشعار الطلبات (Web Push). تنشر بالـ Supabase Dashboard بإسم push، وتطفي Verify JWT.
// المفاتيح تنولد أول مرة وتنحفظ بجدول push_keys (ما يقراه إلا السيرفر).
import webpush from "npm:web-push@3.6.7";

const URL = Deno.env.get("SUPABASE_URL")!, KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const rest = (p: string, init: RequestInit = {}) => fetch(`${URL}/rest/v1/${p}`, {
  ...init,
  headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json", ...(init.headers as Record<string, string>) },
});
const unb = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const b64u = (u: Uint8Array) => btoa(String.fromCharCode(...u)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const row = async () => (await (await rest("push_keys?id=eq.1&select=*")).json())[0];

async function keys() {
  const r = await row();
  if (r.public_key) return r;
  const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const jwk = await crypto.subtle.exportKey("jwk", pair.privateKey);
  const pub = b64u(new Uint8Array([4, ...unb(jwk.x!), ...unb(jwk.y!)]));
  // أول طلب يفوز، لو فيه طلبين بنفس الوقت
  await rest("push_keys?id=eq.1&public_key=is.null", { method: "PATCH", body: JSON.stringify({ public_key: pub, private_key: jwk.d }) });
  return row();
}

Deno.serve(async (req) => {
  const k = await keys();
  if (req.method === "GET") return Response.json({ key: k.public_key });
  if (req.headers.get("x-kk-secret") !== k.secret) return new Response("forbidden", { status: 403 });
  const { id } = await req.json();
  const [o] = await (await rest(`orders?id=eq.${Number(id)}&select=id,shop_name,total`)).json();
  if (!o) return new Response("no order", { status: 404 });
  const subs = await (await rest("push_subs?select=*")).json();
  webpush.setVapidDetails("https://alsamawe2.github.io/kepler-Kleenex-/", k.public_key, k.private_key);
  const msg = JSON.stringify({ title: `طلب جديد #${o.id}`, body: `${o.shop_name} · ${Number(o.total).toLocaleString("en-US")} د.ع`, url: "./admin.html" });
  await Promise.all(subs.map((s: any) =>
    webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, msg).catch((e: any) =>
      [404, 410].includes(e.statusCode) && rest(`push_subs?endpoint=eq.${encodeURIComponent(s.endpoint)}`, { method: "DELETE" }))));
  return Response.json({ sent: subs.length });
});
