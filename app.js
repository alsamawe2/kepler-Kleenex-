const SUPABASE_URL = 'https://yuxfdjovcxhjcsxojvcw.supabase.co';
const SUPABASE_KEY = 'sb_publishable_yzzLYjI8qEdjXUROB4GCEQ_uIEtwnaW'; // anon public key فقط
const $ = id => document.getElementById(id);
const fmt = n => Math.round(n||0).toLocaleString('en-US');
const nz=t=>String(t==null?'':t).toLowerCase().replace(/[أإآ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي').replace(/[\u064B-\u0652]/g,'');
const esc=t=>String(t==null?'':t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const LBL = {new:'جديد', delivered:'تم التسليم', canceled:'ملغي'};
// مفتاح منع التكرار للطلب: يعتمد على crypto دائماً
const newKey=()=>crypto.randomUUID?crypto.randomUUID():[...crypto.getRandomValues(new Uint8Array(16))].map(b=>b.toString(16).padStart(2,'0')).join('');
// التخزين المحلي قد يكون مقفول (تصفح خاص): نرجع قيمة بدل ما نكسر الصفحة
const LS={
  get(k){ try{ return localStorage.getItem(k); }catch(e){ return null; } },
  set(k,v){ try{ localStorage.setItem(k,v); return true; }catch(e){ return false; } },
  del(k){ try{ localStorage.removeItem(k); return true; }catch(e){ return false; } }
};
if('serviceWorker' in navigator) addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));
if(top!==self){ try{ top.location=self.location; }catch(e){ document.documentElement.innerHTML=''; } }
const Guard={
  read(k){ try{ return JSON.parse(LS.get('g_'+k)||'{}'); }catch(e){ return {}; } },
  left(k){ const o=Guard.read(k); return Math.max(0,Math.ceil(((o.u||0)-Date.now())/1000)); },
  fail(k){ const o=Guard.read(k); o.n=(o.n||0)+1; if(o.n>=5) o.u=Date.now()+60000*Math.min(30,2**(o.n-5)); LS.set('g_'+k,JSON.stringify(o)); },
  ok(k){ LS.del('g_'+k); },
  msg(k){ const s=Guard.left(k); return s?'محاولات كثيرة غلط. انتظر '+(s>90?Math.ceil(s/60)+' دقيقة':s+' ثانية'):''; }
};
// خروج تلقائي للإدارة بعد 30 دقيقة بدون نشاط
if(/admin\.html$/.test(location.pathname)){ let t; const idle=()=>{ clearTimeout(t); t=setTimeout(()=>{ LS.del('kk_sess'); location.reload(); },30*60000); };
  ['click','keydown','touchstart'].forEach(e=>addEventListener(e,idle,{passive:true})); idle(); }

// زر الرجوع بالموبايل: كل نافذة/خطوة/قسم يفتح يضيف خطوة بالتاريخ، والرجوع يسكره بدل ما يطلع من الموقع
const Back=(()=>{ const st=[]; let skip=0;
  addEventListener('popstate',()=>{ if(skip){ skip--; return; } const f=st.pop(); if(f) f(); });
  return {
    open(f){ st.push(f); history.pushState({kk:st.length},''); return f; },
    close(f){ const i=st.lastIndexOf(f); if(i<0) return; const k=st.length-i; st.length=i; skip++; history.go(-k); },
    has:f=>st.includes(f)
  };
})();
// سحب للتحديث داخل التطبيق المثبّت (المتصفح ما يوفره بوضع standalone)
(()=>{ if(!(matchMedia('(display-mode: standalone)').matches||navigator.standalone)) return;
  const ui=document.createElement('div'); ui.setAttribute('aria-hidden','true');
  ui.style.cssText='position:fixed;top:0;left:50%;z-index:99;width:40px;height:40px;margin-left:-20px;border-radius:50%;background:#121926;border:1px solid #1f2b3d;display:grid;place-items:center;transform:translateY(-60px);pointer-events:none;box-shadow:0 6px 16px rgba(0,0,0,.4)';
  ui.innerHTML='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#2fd392" stroke-width="2.5" stroke-linecap="round"><path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5"/></svg>';
  addEventListener('DOMContentLoaded',()=>document.body.appendChild(ui));
  let y0=null, d=0, busy=false; const MAX=90, GO=64;
  const blocked=t=>t.closest('.sheet:not([hidden]),#lb.on,.rl,.tabs,.chips,input,textarea,select');
  addEventListener('touchstart',e=>{ if(busy||scrollY>0||blocked(e.target)) return; y0=e.touches[0].clientY; d=0; ui.style.transition='none'; },{passive:true});
  addEventListener('touchmove',e=>{ if(y0==null) return; d=Math.max(0,e.touches[0].clientY-y0)*.5; if(scrollY>0){ y0=null; d=0; }
    const p=Math.min(d,MAX); ui.style.transform=`translateY(${p-50}px) rotate(${p*4}deg)`; ui.style.opacity=Math.min(1,p/GO); },{passive:true});
  addEventListener('touchend',async()=>{ if(y0==null) return; y0=null; ui.style.transition='transform .25s cubic-bezier(.23,1,.32,1),opacity .2s';
    if(d<GO){ ui.style.transform='translateY(-60px)'; return; }
    busy=true; ui.style.transform='translateY(20px)'; ui.animate([{rotate:'0deg'},{rotate:'360deg'}],{duration:700,iterations:Infinity});
    try{ if(typeof window.kkPull==='function') await window.kkPull(); else location.reload(); }catch(e){ console.warn('refresh failed',e); }
    ui.getAnimations().forEach(a=>a.cancel()); ui.style.transform='translateY(-60px)'; busy=false; });
})();
