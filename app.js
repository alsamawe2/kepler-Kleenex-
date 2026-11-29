const SUPABASE_URL = 'https://yuxfdjovcxhjcsxojvcw.supabase.co';
const SUPABASE_KEY = 'sb_publishable_yzzLYjI8qEdjXUROB4GCEQ_uIEtwnaW'; // anon public key فقط
const $ = id => document.getElementById(id);
const fmt = n => Math.round(n||0).toLocaleString('en-US');
const nz=t=>String(t==null?'':t).toLowerCase().replace(/[أإآ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي').replace(/[\u064B-\u0652]/g,'');
const esc=t=>String(t==null?'':t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const LBL = {new:'جديد', delivered:'تم التسليم', canceled:'ملغي'};
const newKey=()=>(window.crypto&&crypto.randomUUID)?crypto.randomUUID():Date.now()+'-'+Math.random().toString(36).slice(2);
if('serviceWorker' in navigator) addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));
if(top!==self){ try{ top.location=self.location; }catch(e){ document.documentElement.innerHTML=''; } }
const Guard={
  left(k){ try{ const o=JSON.parse(localStorage.getItem('g_'+k)||'{}'); return Math.max(0,Math.ceil(((o.u||0)-Date.now())/1000)); }catch(e){ return 0; } },
  fail(k){ try{ const o=JSON.parse(localStorage.getItem('g_'+k)||'{}'); o.n=(o.n||0)+1; if(o.n>=5) o.u=Date.now()+60000*Math.min(30,2**(o.n-5)); localStorage.setItem('g_'+k,JSON.stringify(o)); }catch(e){} },
  ok(k){ try{ localStorage.removeItem('g_'+k); }catch(e){} },
  msg(k){ const s=Guard.left(k); return s?'محاولات كثيرة غلط. انتظر '+(s>90?Math.ceil(s/60)+' دقيقة':s+' ثانية'):''; }
};
// خروج تلقائي للإدارة بعد 30 دقيقة بدون نشاط
if(/admin\.html$/.test(location.pathname)){ let t; const idle=()=>{ clearTimeout(t); t=setTimeout(()=>{ try{ localStorage.removeItem('kk_sess'); }catch(e){} location.reload(); },30*60000); };
  ['click','keydown','touchstart'].forEach(e=>addEventListener(e,idle,{passive:true})); idle(); }
