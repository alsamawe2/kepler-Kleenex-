const SUPABASE_URL = 'https://yuxfdjovcxhjcsxojvcw.supabase.co';
const SUPABASE_KEY = 'sb_publishable_yzzLYjI8qEdjXUROB4GCEQ_uIEtwnaW'; // anon public key فقط
const $ = id => document.getElementById(id);
const fmt = n => Math.round(n||0).toLocaleString('en-US');
const nz=t=>String(t==null?'':t).toLowerCase().replace(/[أإآ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي').replace(/[\u064B-\u0652]/g,'');
const esc=t=>String(t==null?'':t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const LBL = {new:'جديد', delivered:'تم التسليم', canceled:'ملغي'};
const newKey=()=>(window.crypto&&crypto.randomUUID)?crypto.randomUUID():Date.now()+'-'+Math.random().toString(36).slice(2);
if('serviceWorker' in navigator) addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));
