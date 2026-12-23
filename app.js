const SUPABASE_URL = 'https://tfcbluygxnoatulvaivq.supabase.co';
const SUPABASE_KEY = 'sb_publishable_c3n5VopJH7uni4Fjk2hoBg_DG6IjpBP'; // anon public key فقط
const $ = id => document.getElementById(id);
const fmt = n => Math.round(n||0).toLocaleString('en-US');
const nz=t=>digits(t).toLowerCase().replace(/[أإآ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي').replace(/[\u064B-\u0652]/g,'');
const esc=t=>String(t==null?'':t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const AREAS=['مركز المدينة','باب بغداد','باب النجف','باب الخان','باب طويريج','العباسية الشرقية','العباسية الغربية','حي العباس','حي الحسين','حي الموظفين','حي الإسكان','حي الصحة','حي المعلمين','حي الغدير','المخيم','الحسينية','الجدول الغربي','الخيرات','الهندية (طويريج)','عين التمر','حي النقيب','حي الثورة','حي رمضان','حي الإمام علي','حي القزوينية','حي العدالة','حي البنوك','حي الأنصار','حي البلدية','حي العروبة','حي السعدية','حي العلماء','حي الملحق','حي التعليب','حي الإصلاح الزراعي','حي العامل','حي البهادلية','حي التحدي','حي الرسالة','حي المهندسين','حي فريحة','حي الانتصار','حي السلام','حي الفارس','حي ضباط الأسرة','حي الجمعية','حي المدراء','حي التعاون','حي الحر'];
const DAYS=['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];
const fillAreas=(extra=[])=>{ $('areas').innerHTML=[...new Set(AREAS.concat(extra.map(a=>(a||'').trim()).filter(Boolean)))].map(a=>`<option value="${esc(a)}">`).join(''); };
const LBL = {new:'جديد', delivered:'تم التسليم', canceled:'ملغي'};
const TOTE_RATE = 50; // عمولة التوت باگ: 500 لكل 10 قطع
const isTote=i=>!i.product_id||i.product_id==='tote';
// عمولة صنف من جدول المنتجات. الاحتياط للقواعد اللي بعدها ما بيها عمود commission
const itemComm=(i,P)=>{ const p=P.find(x=>(x.pid||x.id)===(i.product_id||'tote')); return i.qty*(p&&p.commission!=null?p.commission:isTote(i)?TOTE_RATE:0); };
const itemsText=list=>list.map(i=>(isTote(i)?'توت ':'')+i.variant+' '+i.qty).join(' · ');
const stamp=d=>{ d=new Date(d); return d.toLocaleDateString('en-GB')+' '+d.toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'}); };
const isToday=d=>new Date(d).toDateString()===new Date().toDateString();
// لوحة المفاتيح العربية تكتب ٠١٢ بدل 012
const digits=t=>String(t==null?'':t).replace(/[٠-٩۰-۹]/g,d=>d.charCodeAt(0)&15);
const phoneOf=t=>digits(t).replace(/[\s-]/g,'').replace(/^(\+|00)?964(?=7)/,'0');
const okPhone=p=>/^07\d{9}$/.test(p);
const qtyOf=t=>Math.min(999,parseInt(digits(t).replace(/\D/g,''),10)||0);
const onEnter=(ids,btn)=>ids.forEach(i=>$(i).addEventListener('keydown',e=>{ if(e.key==='Enter') $(btn).click(); }));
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

// ===== الاتصال بـ Supabase =====
// TypeError = مشكلة شبكة، وغيرها خطأ من السيرفر ومعه status
async function http(path,opt={},tok){
  let r,j;
  try{
    r=await fetch(SUPABASE_URL+path,{signal:AbortSignal.timeout?AbortSignal.timeout(20000):undefined,...opt,
      headers:{apikey:SUPABASE_KEY,'Content-Type':'application/json',...(tok&&{Authorization:'Bearer '+tok}),...opt.headers}});
    j=await r.text(); if(r.ok) return j?JSON.parse(j):null;
  }catch(e){ throw new TypeError('net'); }
  throw Object.assign(new Error(j),{status:r.status});
}
const post=(path,body,tok)=>http(path,{method:'POST',body:JSON.stringify(body)},tok);
const anon=(fn,args)=>post('/rest/v1/rpc/'+fn,args);
const canRetry=e=>e instanceof TypeError||e.message==='auth'||e.status===401||e.status===429||e.status>=500;
const netMsg=()=>navigator.onLine?'السيرفر ما يرد.':'ما كو إنترنت.';
const errMsg=e=>e instanceof TypeError?netMsg()+' جرب مرة ثانية.':e.status||e.message==='auth'?'صار خطأ، جرب مرة ثانية.':e.message;
async function toEmail(v){
  const p=phoneOf(v); if(!okPhone(p)) return v.trim().toLowerCase();
  const e=await anon('login_email',{p_phone:p}); if(!e) throw new Error('الرقم غير مسجل'); return e.toLowerCase();
}
async function signIn(email,password,guard){
  try{ const t=await post('/auth/v1/token?grant_type=password',{email,password}); Guard.ok(guard); return t; }
  catch(e){ if(e.status===429) throw new Error('محاولات كثيرة. انتظر شوي.'); if(canRetry(e)) throw e;
    if(/not.confirmed/i.test(e.message)) throw new Error('فعّل إيميلك من الرسالة اللي وصلتك أولاً.');
    Guard.fail(guard); throw new Error('بيانات الدخول غلط'); }
}
function session(key,onOut){
  const read=()=>{ try{ return JSON.parse(LS.get(key)); }catch(e){ return null; } };
  let s=read(), job=null;
  const o={
    get on(){ return !!s; },
    get claims(){ try{ return JSON.parse(atob(s.access_token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))); }catch(e){ return {}; } },
    set(t){ s={access_token:t.access_token,refresh_token:t.refresh_token}; LS.set(key,JSON.stringify(s)); },
    clear(){ s=null; LS.del(key); },
    out(){ if(s) post('/auth/v1/logout?scope=local',{},s.access_token).catch(()=>{}); o.clear(); onOut(); },
    async api(path,opt){
      if(!s) throw new Error('auth');
      const used=s.access_token;
      try{ return await http(path,opt,used); }catch(e){ if(e.status!==401) throw e; }
      const kept=read(); if(kept&&kept.access_token!==used) s=kept; // تبويب ثاني جدّد الجلسة
      else await (job=job||renew().finally(()=>job=null));
      if(!s) throw new Error('auth');
      return http(path,opt,s.access_token);
    },
    rpc:(fn,a)=>o.api('/rest/v1/rpc/'+fn,{method:'POST',body:JSON.stringify(a)}),
    write:(method,path,body)=>o.api('/rest/v1/'+path,{method,headers:{Prefer:'return=minimal'},body:body&&JSON.stringify(body)}),
    // السيرفر يرجّع 1000 صف كحد أعلى بالطلب الواحد
    async all(path){ const out=[]; for(;;){ const r=await o.api('/rest/v1/'+path+'&limit=1000&offset='+out.length); out.push(...r); if(r.length<1000) return out; } }
  };
  async function renew(){
    try{ o.set(await post('/auth/v1/token?grant_type=refresh_token',{refresh_token:s.refresh_token})); }
    catch(e){ if(canRetry(e)&&e.status!==401) throw e; o.clear(); onOut(); throw new Error('auth'); }
  }
  return o;
}
let toastT;
function toast(t,bad){ const x=$('toast'); x.textContent=t; x.className='toast'+(bad?' bad':''); x.hidden=false; clearTimeout(toastT); toastT=setTimeout(()=>x.hidden=true,bad?6000:3000); }
// ===== إرسال الطلبات =====
// _v2 تسجل المنتجات الجديدة؛ إذا ما موجودة بالقاعدة نرجع للدالة القديمة
async function placeOrder(rpc,fn,a,extra){
  if(extra&&extra.length) try{ return {...await rpc(fn+'_v2',{a,p_extra:extra}),v2:1}; }catch(e){ if(canRetry(e)) throw e; }
  return rpc(fn,a);
}
// طلبات بانتظار النت. نفس المفتاح يمنع التكرار، وما ينمسح طلب إلا إذا وصل أو رفضه السيرفر
function outbox(key,send,changed,rejected){
  let q=[], busy=false; try{ q=JSON.parse(LS.get(key))||[]; }catch(e){}
  const save=()=>{ LS.set(key,JSON.stringify(q)); changed(q.length); };
  return {
    get size(){ return q.length; },
    add(j){ q.push(j); save(); },
    async flush(){
      if(busy||!q.length) return 0; busy=true; let sent=0;
      while(q.length){ const j=q[0];
        try{ await send(j); sent++; }catch(e){ if(canRetry(e)) break; rejected(j); }
        q.shift(); save(); }
      busy=false; return sent;
    }
  };
}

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
  ui.style.cssText='position:fixed;top:0;left:50%;z-index:99;width:40px;height:40px;margin-left:-20px;border-radius:50%;background:#121926;border:1px solid #1f2b3d;display:grid;place-items:center;transform:translateY(-60px);pointer-events:none;box-shadow:0 1px 3px rgba(0,0,0,.12)';
  ui.innerHTML='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#4f8cff" stroke-width="2.5" stroke-linecap="round"><path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5"/></svg>';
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
