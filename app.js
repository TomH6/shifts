// סידור עבודה – אפליקציה לעובדי החנות
const DAYS=['ראשון','שני','שלישי','רביעי','חמישי','שישי','שבת'];
const SH=['א׳','ב׳','ג׳','ד׳','ה׳','ו׳','ש׳'];
const ALL=[0,1,2,3,4,5];
const AV={ok:'יכול',am:'רק בוקר',pm:'רק צהריים',off:'לא יכול'};
const DEF={showSat:false,employees:['חאלד','מאיר','שליו','שירה','עידו','ניקו','לילי','יובל','שלו','לטיסיה','תמר'],shifts:[
 {id:'open',name:'פתיחה ותעודת משלוח',start:'06:00',end:'',days:ALL},
 {id:'ns',name:'אריזת דרום/צפון',start:'',end:'',days:ALL},
 {id:'ta',name:'אריזת ת״א',start:'07:00',end:'11:00',days:ALL},
 {id:'jr',name:'אריזת ירושלים/חוצה',start:'07:00',end:'11:00',days:[2,4,5]},
 {id:'sm',name:'עובד חנות בוקר',start:'07:00',end:'15:00',days:ALL},
 {id:'se',name:'עובד חנות צהריים',start:'14:00',end:'20:00',days:[0,1,2,3,4]}]};

const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ls={get(k,d){try{const v=localStorage.getItem(k);return v==null?d:JSON.parse(v)}catch(e){return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
function sunday(d){d=new Date(d);d.setHours(12,0,0,0);d.setDate(d.getDate()-d.getDay());return d}
function key(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
function addD(d,n){d=new Date(d);d.setDate(d.getDate()+n);return d}
const dm=d=>d.getDate()+'.'+(d.getMonth()+1);
function hue(n){let h=0;for(const ch of String(n))h=(h*31+ch.charCodeAt(0))%360;return 'hsl('+h+' 60% 48%)'}
const mins=t=>{if(!t)return null;const[a,b]=t.split(':');return +a*60+ +b};
function span(s){const a=mins(s.start);let b=mins(s.end);if(a==null)return null;if(b==null)b=a+60;return[a,b]}
const tm=s=>s.start&&s.end?s.start+'–'+s.end:(s.start||s.end||'');
const isAM=s=>{const a=mins(s.start);return a==null||a<720};
function toast(m){const t=$('toast');t.textContent=m;t.classList.add('on');clearTimeout(toast.h);toast.h=setTimeout(()=>t.classList.remove('on'),2000)}
function cleanCfg(v){if(!v||!Array.isArray(v.shifts)||!Array.isArray(v.employees))return null;
  return{showSat:!!v.showSat,employees:v.employees.map(String),shifts:v.shifts.map(s=>({id:String(s.id),name:String(s.name||''),start:String(s.start||''),end:String(s.end||''),days:(s.days||[]).map(Number)}))}}
function cleanCells(v){const o={};if(v&&v.cells&&typeof v.cells==='object')for(const[k,c]of Object.entries(v.cells))if(c&&c.n)o[k]=c.d?{n:String(c.n),t:String(c.t||''),d:1}:{n:String(c.n),t:String(c.t||'')};return o}

// ---------------- state ----------------
const S={cfg:JSON.parse(JSON.stringify(DEF)),cells:{},avail:{},availW:{},mgrs:[],codes:{},phones:{},user:null,mgr:false,
  ws:sunday(new Date()),aw:addD(sunday(new Date()),7),sel:new Date().getDay(),tab:'sched',me:ls.get('me','')};
const days=()=>S.cfg.showSat?[0,1,2,3,4,5,6]:[0,1,2,3,4,5];

// ---------------- store (Firebase or local demo) ----------------
let store;
async function makeFirebase(conf){
  const V='10.12.2',B='https://www.gstatic.com/firebasejs/'+V+'/';
  const [{initializeApp},A,F]=await Promise.all([import(B+'firebase-app.js'),import(B+'firebase-auth.js'),import(B+'firebase-firestore.js')]);
  const app=initializeApp(conf),auth=A.getAuth(app),db=F.getFirestore(app);
  const d=p=>F.doc(db,...p.split('/'));
  try{await A.getRedirectResult(auth)}catch(e){}
  return{
    onUser(cb){A.onAuthStateChanged(auth,u=>{if(!u){A.signInAnonymously(auth).catch(e=>{console.warn(e);authErr(e);cb(null)});return}cb({email:u.isAnonymous?null:u.email,name:u.displayName,anon:u.isAnonymous})})},
    async login(){const p=new A.GoogleAuthProvider();p.setCustomParameters({prompt:'select_account'});
      try{await A.signInWithPopup(auth,p)}catch(e){const c=String(e&&e.code||'');
        if(/popup-closed-by-user|cancelled-popup-request/.test(c))return;
        if(/popup-blocked|operation-not-supported|web-storage-unsupported/.test(c)){await A.signInWithRedirect(auth,p);return}
        throw e}},
    logout(){return A.signOut(auth)},
    watch(p,cb){return F.onSnapshot(d(p),s=>cb(s.exists()?s.data():null),e=>{console.warn(e);cb(null,e)})},
    get:async p=>{const s=await F.getDoc(d(p));return s.exists()?s.data():null},
    set:(p,v)=>F.setDoc(d(p),v),
    setCell:(p,k,v)=>F.setDoc(d(p),{cells:{[k]:v==null?F.deleteField():v},at:F.serverTimestamp()},{merge:true}),
    del:p=>F.deleteDoc(d(p)),
    watchCol(col,field,val,cb){const q=val==null?F.collection(db,col):F.query(F.collection(db,col),F.where(field,'==',val));
      return F.onSnapshot(q,s=>cb(s.docs.map(x=>({id:x.id,...x.data()}))),e=>{console.warn(e);cb([])})}
  };
}
function makeLocal(){
  const subs={},emit=p=>(subs[p]||[]).forEach(f=>f(ls.get('db:'+p,null)));
  const colSubs=[];const emitCol=()=>colSubs.forEach(f=>f());
  let userCb=null;
  const all=col=>{const out=[];for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k.startsWith('db:'+col+'/'))out.push({id:k.slice(col.length+4),...ls.get(k,{})})}return out};
  return{
    onUser(cb){userCb=cb;cb(ls.get('demoMgr',false)?{email:'demo@local',name:'מנהל (הדגמה)'}:{email:null,anon:true})},
    async login(){ls.set('demoMgr',true);userCb(ls.get('demoMgr')?{email:'demo@local',name:'מנהל (הדגמה)'}:null)},
    async logout(){ls.set('demoMgr',false);userCb({email:null,anon:true})},
    watch(p,cb){(subs[p]=subs[p]||[]).push(cb);setTimeout(()=>cb(ls.get('db:'+p,null)),0);return()=>{subs[p]=subs[p].filter(f=>f!==cb)}},
    get:async p=>ls.get('db:'+p,null),
    set:async(p,v)=>{if(p.startsWith('avail/')){const c=ls.get('db:codes/'+v.name,null);if(!c||String(c.code)!==String(v.code))throw{code:'permission-denied'}}
      ls.set('db:'+p,v);emit(p);emitCol()},
    setCell:async(p,k,v)=>{const o=ls.get('db:'+p,{cells:{}})||{cells:{}};o.cells=o.cells||{};if(v==null)delete o.cells[k];else o.cells[k]=v;ls.set('db:'+p,o);emit(p)},
    del:async p=>{try{localStorage.removeItem('db:'+p)}catch(e){}emit(p);emitCol()},
    watchCol(col,field,val,cb){const f=()=>cb(all(col).filter(x=>val==null||x[field]===val));colSubs.push(f);setTimeout(f,0);return()=>colSubs.splice(colSubs.indexOf(f),1)}
  };
}
function fail(e){console.warn(e);toast(/permission/i.test(String(e&&e.code||e))?'אין לך הרשאה לשמור':'השמירה נכשלה, נסה שוב')}

// ---------------- conflicts ----------------
function avOf(name,d){const a=S.avail[name];return a&&a.days?a.days[d]:null}
function clash(name,d,s){
  const v=avOf(name,d);
  if(v==='off')return{bad:true,txt:'אילוץ: לא יכול'};
  if(v==='am'&&!isAM(s))return{bad:true,txt:'אילוץ: רק בוקר'};
  if(v==='pm'&&isAM(s))return{bad:true,txt:'אילוץ: רק צהריים'};
  const others=S.cfg.shifts.filter(o=>o.id!==s.id&&S.cells[o.id+'_'+d]?.n===name);
  if(!others.length)return v&&v!=='ok'?{bad:false,txt:'אילוץ: '+AV[v]}:null;
  const a=span(s),hit=others.find(o=>{const b=span(o);return a&&b&&a[0]<b[1]&&b[0]<a[1]});
  return hit?{bad:true,txt:'חופף ל'+hit.name}:{bad:false,txt:'גם ב'+others.map(o=>o.name).join(', ')};
}
function stats(){let gap=0,bad=0;for(const d of days())for(const s of S.cfg.shifts){const c=S.cells[s.id+'_'+d];
  if(!c?.n){if(s.days.includes(d))gap++}else if(clash(c.n,d,s)?.bad)bad++}return{gap,bad}}

// ---------------- render: schedule ----------------
function cellHTML(s,d){
  const c=S.cells[s.id+'_'+d],need=s.days.includes(d);let cls='c',x='';
  if(c?.n){if(S.mgr){const k=clash(c.n,d,s);if(k?.bad){cls+=' bad';x=k.txt}}if(/\?/.test(c.t||''))cls+=' tent';if(c.d&&S.mgr){cls+=' draft';if(!x)x='טיוטה'}if(!S.mgr&&S.me&&c.n===S.me)cls+=' mine'}
  else if(need){cls+=' gap';x='חסר עובד'}else{cls+=' off';x='—'}
  const inner=c?.n?'<span class="n"><i class="dot" style="background:'+hue(c.n)+'"></i>'+esc(c.n)+'</span>'+(c.t?'<span class="x">'+esc(c.t)+'</span>':'')+(x?'<span class="x">'+esc(x)+'</span>':''):'<span class="x">'+esc(x)+'</span>';
  return '<button class="'+cls+'" data-s="'+esc(s.id)+'" data-d="'+d+'"'+(S.mgr?'':' disabled')+'>'+inner+'</button>';
}
function optNames(sel){return '<option value="">— בחר —</option>'+S.cfg.employees.map(e=>'<option'+(e===sel?' selected':'')+'>'+esc(e)+'</option>').join('')}
function renderSched(){
  const ds=days(),tk=key(new Date()),last=addD(S.ws,ds.length-1);
  $('wlabel').textContent=dm(S.ws)+' – '+dm(last)+'.'+last.getFullYear();
  const st=stats();
  $('stat').innerHTML=S.mgr?(st.gap?'<span class="pill w">'+st.gap+' משבצות חסרות</span>':'<span class="pill">כל המשמרות מאוישות</span>')+(st.bad?'<span class="pill r">'+st.bad+' התנגשויות</span>':''):'';
  $('tbl').className=S.mgr?'edit':'';
  $('tbl').innerHTML='<thead><tr><th style="width:200px">משמרת</th>'+ds.map(d=>{const dt=addD(S.ws,d);return'<th class="'+(key(dt)===tk?'today':'')+'">'+DAYS[d]+'<small>'+dm(dt)+'</small></th>'}).join('')+'</tr></thead><tbody>'+
    S.cfg.shifts.map(s=>'<tr><th>'+esc(s.name)+(tm(s)?'<span class="tm">'+esc(tm(s))+'</span>':'')+'</th>'+ds.map(d=>'<td>'+cellHTML(s,d)+'</td>').join('')+'</tr>').join('')+'</tbody>';
  if(!ds.includes(S.sel))S.sel=0;
  $('days').innerHTML=ds.map(d=>{const g=S.mgr&&S.cfg.shifts.some(s=>s.days.includes(d)&&!S.cells[s.id+'_'+d]?.n);
    const m=!S.mgr&&S.me&&S.cfg.shifts.some(s=>S.cells[s.id+'_'+d]?.n===S.me);
    return '<button class="'+(d===S.sel?'on':'')+'" data-day="'+d+'">'+SH[d]+'<small>'+dm(addD(S.ws,d))+'</small>'+(g||m?'<i style="'+(m?'background:#3b8ed8':'')+'"></i>':'')+'</button>'}).join('');
  $('list').className='list'+(S.mgr?' edit':'');
  $('list').innerHTML=S.cfg.shifts.map(s=>'<div class="row"><div class="lb">'+esc(s.name)+(tm(s)?'<span class="tm">'+esc(tm(s))+'</span>':'')+'</div>'+cellHTML(s,S.sel)+'</div>').join('');
  // me
  $('meBar').hidden=S.mgr;
  $('me').innerHTML=optNames(S.me);
  const mine=[];if(S.me&&!S.mgr)for(const d of ds)for(const s of S.cfg.shifts){const c=S.cells[s.id+'_'+d];if(c?.n===S.me)mine.push({d,s,c})}
  $('mine').hidden=!S.me||S.mgr;
  $('mineT').textContent='המשמרות של '+S.me+' השבוע';
  $('mineL').innerHTML=mine.length?mine.map(({d,s,c})=>'<li><span><b>'+DAYS[d]+' '+dm(addD(S.ws,d))+'</b> · '+esc(s.name)+(c.t?' ('+esc(c.t)+')':'')+'</span><span class="tm">'+esc(tm(s))+'</span></li>').join(''):'<li>אין לך משמרות בשבוע הזה.</li>';
  // bars
  if(S.mgr){const cnt={};for(const e of S.cfg.employees)cnt[e]=0;
    for(const d of ds)for(const s of S.cfg.shifts){const n=S.cells[s.id+'_'+d]?.n;if(n)cnt[n]=(cnt[n]||0)+1}
    const mx=Math.max(1,...Object.values(cnt));
    $('bars').innerHTML=Object.entries(cnt).sort((a,b)=>b[1]-a[1]).map(([n,v])=>'<div class="br"><span>'+esc(n)+'</span><div class="trk"><div style="width:'+(v/mx*100)+'%;background:'+hue(n)+'"></div></div><span>'+v+'</span></div>').join('')}
  renderDraftBar();
  refreshShot();
}

// ---------------- render: constraints ----------------
let avDraft=null;
function renderAvail(){
  const ds=days(),last=addD(S.aw,ds.length-1);
  $('alabel').textContent=dm(S.aw)+' – '+dm(last)+'.'+last.getFullYear();
  $('avWorker').hidden=false;$('avMgr').hidden=!S.mgr;
  if(S.mgr){
    const names=S.cfg.employees,got=names.filter(n=>S.availW[n]);
    const miss=names.filter(n=>!S.availW[n]);
    $('avStat').innerHTML='<span class="pill">'+got.length+' מתוך '+names.length+' הגישו</span>';
    $('avRem').innerHTML=miss.length?'<h2 style="margin-top:0">תזכורת למי שלא הגיש</h2><div class="panel"><div class="rem">'+
      miss.map(n=>'<div class="er"><span class="en"><i class="dot" style="background:'+hue(n)+'"></i>'+esc(n)+'</span>'+
        (waNum(S.phones[n])?'':'<span class="note" style="margin:0">אין מספר – תבחר איש קשר</span>')+
        '<a class="btn p" target="_blank" rel="noopener" href="'+esc(waLink(n))+'">שלח תזכורת בוואטסאפ</a></div>').join('')+
      '</div><div class="acts"><a class="btn" target="_blank" rel="noopener" href="'+esc(waGroup(miss))+'">הודעה אחת לקבוצה עם כל השמות</a></div></div>':
      '<p class="pill" style="display:inline-block">כולם הגישו</p>';
    $('avTbl').innerHTML='<thead><tr><th>עובד</th>'+ds.map(d=>'<th>'+SH[d]+'<small style="display:block;color:var(--mute);font-weight:400">'+dm(addD(S.aw,d))+'</small></th>').join('')+'</tr></thead><tbody>'+
      names.map(n=>{const a=S.availW[n];return '<tr class="'+(a?'':'none')+'"><th>'+esc(n)+'</th>'+ds.map(d=>{const v=a?.days?.[d];return a?'<td class="'+(v||'')+'">'+(v&&v!=='ok'?AV[v]:'✓')+'</td>':'<td>—</td>'}).join('')+'</tr>'}).join('')+'</tbody>';
    const notes=names.filter(n=>S.availW[n]?.note);
    $('avNotes').innerHTML=notes.length?'<h2>הערות</h2><div class="panel"><ul class="mylist">'+notes.map(n=>'<li><span><b>'+esc(n)+':</b> '+esc(S.availW[n].note)+'</span></li>').join('')+'</ul></div>':'';
  }
  $('avFormT').hidden=!S.mgr;
  $('avMe').innerHTML=optNames(S.me);
  const mine=S.me?ls.get('sent:'+key(S.aw)+':'+S.me,null):null;
  if(!avDraft||avDraft.week!==key(S.aw)||avDraft.name!==S.me)avDraft={week:key(S.aw),name:S.me,days:Object.assign({},mine?.days||{}),note:mine?.note||'',code:S.me?ls.get('code:'+S.me,''):''};
  if(document.activeElement!==$('avCode'))$('avCode').value=avDraft.code;
  $('avCodeRow').hidden=!S.me;
  $('avDays').innerHTML=S.me?ds.map(d=>'<div class="avd"><b>'+DAYS[d]+' '+dm(addD(S.aw,d))+'</b><div class="seg" data-d="'+d+'">'+
    Object.entries(AV).map(([v,t])=>'<button type="button" data-v="'+v+'" class="'+((avDraft.days[d]||'ok')===v?'on':'')+'" aria-pressed="'+((avDraft.days[d]||'ok')===v)+'">'+t+'</button>').join('')+'</div></div>').join(''):'<p class="note">קודם בחר את השם שלך.</p>';
  if(document.activeElement!==$('avNote'))$('avNote').value=avDraft.note;
  $('avSend').disabled=!S.me;
  {const dl=deadline(S.aw);$('avIntro').textContent='סמן לכל יום אם אתה יכול לעבוד, ולחץ "שלח". יש להגיש עד יום רביעי '+dm(dl)+' בשעה 13:00.'}
  $('avState').innerHTML=mine?'<span class="ok">✓ האילוצים שלך לשבוע הזה נשלחו</span>':'עוד לא נשלחו אילוצים לשבוע הזה';
}

// ---------------- render: settings ----------------
function renderSet(){
  $('emps').innerHTML=S.cfg.employees.map((e,i)=>{const c=S.codes[e]||'';return '<div class="er"><span class="en"><i class="dot" style="background:'+hue(e)+'"></i>'+esc(e)+'</span>'+
    '<span class="ec'+(c?'':' none')+'" dir="ltr">'+(c?esc(c):'אין קוד')+'</span>'+
    '<input class="ph" type="tel" dir="ltr" inputmode="tel" placeholder="050-0000000" aria-label="טלפון של '+esc(e)+'" data-ph="'+i+'" value="'+esc(S.phones[e]||'')+'">'+
    '<button class="btn" data-gen="'+i+'">'+(c?'קוד חדש':'צור קוד')+'</button><button class="btn d" data-rm="'+i+'" aria-label="הסר '+esc(e)+'">הסר</button></div>'}).join('');
  $('shifts').innerHTML=S.cfg.shifts.map((s,i)=>'<div class="sh" data-i="'+i+'"><div class="l1"><input type="text" data-f="name" value="'+esc(s.name)+'" aria-label="שם משמרת">'+
    '<input type="time" data-f="start" value="'+esc(s.start)+'" aria-label="התחלה"><span>עד</span><input type="time" data-f="end" value="'+esc(s.end)+'" aria-label="סיום">'+
    '<button class="btn" data-mv="-1" aria-label="הזז למעלה">↑</button><button class="btn" data-mv="1" aria-label="הזז למטה">↓</button><button class="btn d" data-del="'+i+'">מחק</button></div>'+
    '<div class="dz">'+[0,1,2,3,4,5,6].map(d=>'<label><input type="checkbox" data-day="'+d+'"'+(s.days.includes(d)?' checked':'')+'>'+SH[d]+'</label>').join('')+'</div></div>').join('');
  $('sat').checked=!!S.cfg.showSat;
  const owner=(window.OWNER_EMAIL||'').toLowerCase();
  $('mgrs').innerHTML=(owner?'<span class="chip" style="padding-inline-end:12px" dir="ltr">'+esc(owner)+' (ראשי)</span>':'')+
    S.mgrs.filter(m=>m!==owner).map(m=>'<span class="chip" dir="ltr">'+esc(m)+'<button data-rmm="'+esc(m)+'" aria-label="הסר מנהל">✕</button></span>').join('');
}
function render(){
  renderSched();if(S.tab==='avail')renderAvail();if(S.tab==='set'&&S.mgr)renderSet();
  $('setTab').hidden=!S.mgr;document.querySelectorAll('.mgr').forEach(e=>e.hidden=!S.mgr);
  $('login').textContent=S.mgr||S.user?.email?'יציאה':'כניסת מנהל';
  $('whoTxt').textContent=S.mgr?(S.user?.name||S.user?.email||'מנהל'):(S.user?.email?'אין הרשאת מנהל':'');
}
function setTab(t){S.tab=t;document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('on',b.dataset.tab===t));
  for(const id of['sched','avail','set'])$(id).hidden=id!==t;render();window.scrollTo(0,0)}

// ---------------- data wiring ----------------
let unW=null,unA=null,unAW=null,unM=null,unC=null;
function watchWeek(){if(unW)unW();S.cells={};const k=key(S.ws);
  S.wLoaded=false;S.aLoaded=false;
  unW=store.watch('weeks/'+k,v=>{if(key(S.ws)!==k)return;S.cells=cleanCells(v);S.drafted=!!(v&&v.drafted);S.wLoaded=true;maybeAutoDraft();render()});
  if(unA){unA();unA=null}S.avail={};
  if(S.mgr)unA=store.watchCol('avail','week',k,list=>{if(key(S.ws)!==k)return;S.avail=toMap(list);S.aLoaded=true;maybeAutoDraft();render()});
  render()}
function watchAvailWeek(){if(unAW){unAW();unAW=null}S.availW={};avDraft=null;const k=key(S.aw);
  if(S.mgr)unAW=store.watchCol('avail','week',k,list=>{if(key(S.aw)!==k)return;S.availW=toMap(list);render()});render()}
// one-time seed: the week from the paper schedule, written on the first manager login
const SEED_WEEK='2026-11-29',SEED={open_0:'חאלד',open_1:'חאלד',open_2:'חאלד',open_3:'חאלד',open_4:'חאלד',open_5:'מאיר',
 ns_0:'שליו',ns_1:'שליו',ns_2:'שליו',ns_3:'עידו',ns_4:'שירה',ns_5:'שירה',ta_0:'ניקו',ta_1:'לילי',ta_2:'יובל',ta_3:'יובל',ta_4:'יובל',ta_5:'שלו',
 jr_2:['שירה','?'],jr_4:'שליו',jr_5:['עידו','11 עד 14'],sm_0:'מאיר',sm_1:'מאיר',sm_2:'מאיר',sm_3:'מאיר',sm_4:'מאיר',sm_5:'מאיר',
 se_0:'לטיסיה',se_1:'שלו',se_2:'תמר',se_3:'לטיסיה',se_4:'תמר'};
let seeded=false;
async function seedOnce(){if(seeded)return;seeded=true;
  try{if(!(await store.get('config/main')))await store.set('config/main',JSON.parse(JSON.stringify(DEF)));
    if(!(await store.get('weeks/'+SEED_WEEK))){const cells={};for(const[k,v]of Object.entries(SEED))cells[k]=Array.isArray(v)?{n:v[0],t:v[1]}:{n:v,t:''};
      await store.set('weeks/'+SEED_WEEK,{cells,at:Date.now()})}}catch(e){console.warn('seed',e);seeded=false}}
let wasMgr=null;
function mgrChanged(){if(wasMgr===S.mgr)return;wasMgr=S.mgr;if(S.mgr&&store&&$('demo').hidden)seedOnce();
  if(unC){unC();unC=null}S.codes={};
  if(S.mgr)unC=store.watchCol('codes',null,null,list=>{const m={},ph={};for(const x of list){m[String(x.id)]=String(x.code||'');ph[String(x.id)]=String(x.phone||'')}S.codes=m;S.phones=ph;render()});
  watchWeek();watchAvailWeek()}
function toMap(list){const m={};for(const a of list)if(a&&a.name)m[String(a.name)]={days:a.days&&typeof a.days==='object'?a.days:{},note:String(a.note||'')};return m}
let cfgT;const saveCfg=(now)=>{clearTimeout(cfgT);const go=()=>store.set('config/main',JSON.parse(JSON.stringify(S.cfg))).catch(fail);if(now===false)cfgT=setTimeout(go,600);else go();render()};

// ---------------- draft engine ----------------
// deadline for submitting constraints: Wednesday 13:00 of the week before
function deadline(ws){const d=addD(ws,-4);d.setHours(13,0,0,0);return d}
function allSubmitted(){return S.cfg.employees.length>0&&S.cfg.employees.every(n=>S.avail[n])}
async function buildDraft(auto){
  const k=key(S.ws);let prev={};try{prev=cleanCells(await store.get('weeks/'+key(addD(S.ws,-7))))}catch(e){}
  const cells=JSON.parse(JSON.stringify(S.cells)),ds=days(),emps=S.cfg.employees;
  const cnt={};for(const e of emps)cnt[e]=0;for(const c of Object.values(cells))if(c.n in cnt)cnt[c.n]++;
  const save=S.cells;S.cells=cells; // clash() reads S.cells
  const slots=[];for(const d of ds)for(const s of S.cfg.shifts)if(s.days.includes(d)&&!cells[s.id+'_'+d])slots.push({s,d});
  const cands=sl=>emps.filter(e=>!clash(e,sl.d,sl.s)?.bad);
  slots.sort((a,b)=>cands(a).length-cands(b).length);
  let filled=0,empty=0;
  for(const sl of slots){
    const list=cands(sl);if(!list.length){empty++;continue}
    const score=e=>{let v=cnt[e]*10;
      if(prev[sl.s.id+'_'+sl.d]?.n===e)v-=25;                         // same slot as last week
      if(Object.values(prev).some((c,i)=>c.n===e)&&Object.keys(prev).some(kk=>kk.startsWith(sl.s.id+'_')&&prev[kk].n===e))v-=8; // did this shift last week
      if(S.cfg.shifts.some(o=>o.id!==sl.s.id&&cells[o.id+'_'+sl.d]?.n===e))v+=30; // already working that day
      if(!S.avail[e])v+=20;                                             // didn't submit constraints
      return v};
    list.sort((a,b)=>score(a)-score(b)||emps.indexOf(a)-emps.indexOf(b));
    const e=list[0];cells[sl.s.id+'_'+sl.d]={n:e,t:'',d:1};cnt[e]++;filled++}
  S.cells=save;
  if(!filled&&!auto){toast(empty?'לא נמצאו עובדים פנויים למשבצות החסרות':'אין משבצות ריקות');return}
  S.cells=cells;S.drafted=true;render();
  try{await store.set('weeks/'+k,{cells,drafted:true,at:Date.now()})}catch(e){fail(e)}
  toast((auto?(allSubmitted()?'כולם הגישו – נבנתה טיוטה: ':'עבר המועד (רביעי 13:00) – נבנתה טיוטה: '):'נבנתה טיוטה: ')+filled+' שיבוצים'+(empty?', '+empty+' משבצות בלי מועמד':''));
}
let autoBusy=false;
function maybeAutoDraft(){
  if(!S.mgr||!S.wLoaded||!S.aLoaded||S.drafted||autoBusy)return;
  if(Object.keys(S.cells).length)return;
  if(S.ws<sunday(new Date()))return; // never for past weeks
  if(!allSubmitted()&&Date.now()<deadline(S.ws).getTime())return;
  autoBusy=true;buildDraft(true).finally(()=>{autoBusy=false});
}
async function approveDraft(){const cells={};for(const[k,c]of Object.entries(S.cells))cells[k]={n:c.n,t:c.t||''};
  S.cells=cells;render();try{await store.set('weeks/'+key(S.ws),{cells,drafted:true,at:Date.now()})}catch(e){fail(e)}toast('הטיוטה אושרה')}
async function dropDraft(){const cells={};for(const[k,c]of Object.entries(S.cells))if(!c.d)cells[k]=c;
  S.cells=cells;render();try{await store.set('weeks/'+key(S.ws),{cells,drafted:true,at:Date.now()})}catch(e){fail(e)}toast('הטיוטה בוטלה')}
function renderDraftBar(){
  const el=$('draftBar');if(!S.mgr){el.hidden=true;return}el.hidden=false;
  const n=S.cfg.employees.length,got=S.cfg.employees.filter(e=>S.avail[e]).length,dr=Object.values(S.cells).filter(c=>c.d).length;
  if(!dr)S.editDraft=false;
  document.body.classList.toggle('editing',!!S.editDraft);
  if(S.editDraft){el.innerHTML='<span><b>מצב עריכה:</b> לחץ על משבצת כדי להחליף או לרוקן אותה. משבצת שערכת מסומנת כמאושרת.</span><span class="acts" style="margin:0"><button class="btn p" id="drDone">סיום עריכה</button></span>';return}
  const dl=deadline(S.ws),dlTxt=Date.now()<dl.getTime()&&got<n?' טיוטה תיבנה אוטומטית כשכולם יגישו, או ביום רביעי '+dm(dl)+' ב-13:00.':'';
  el.innerHTML='<span>'+(got===n?'<b>כולם הגישו אילוצים לשבוע הזה.</b>':got+' מתוך '+n+' הגישו אילוצים לשבוע הזה.')+(dr?'':dlTxt)+(dr?' בטיוטה '+dr+' שיבוצים מוצעים.':'')+'</span>'+
    '<span class="acts" style="margin:0">'+(dr?'<button class="btn p" id="drOk">אשר טיוטה</button><button class="btn" id="drEdit">ערוך טיוטה</button><button class="btn" id="drRe">בנה מחדש</button><button class="btn d" id="drNo">בטל טיוטה</button>':'<button class="btn'+(got===n?' p':'')+'" id="drMake">בנה טיוטת סידור</button>')+'</span>';
}
$('draftBar').addEventListener('click',e=>{const id=e.target.id;
  if(id==='drMake')buildDraft(false);else if(id==='drOk'){S.editDraft=false;approveDraft()}else if(id==='drNo'){S.editDraft=false;dropDraft()}
  else if(id==='drEdit'){S.editDraft=true;render();(window.innerWidth<=760?$('days'):$('tbl')).scrollIntoView({behavior:'smooth',block:'start'})}
  else if(id==='drDone'){S.editDraft=false;render()}
  else if(id==='drRe')rebuildDraft()});
async function rebuildDraft(){const keep={};for(const[k,c]of Object.entries(S.cells))if(!c.d)keep[k]=c;S.cells=keep;await buildDraft(false)}

// ---------------- picker ----------------
let cur=null,pick='';
function openPk(sid,d){
  if(!S.mgr)return;const s=S.cfg.shifts.find(x=>x.id===sid);if(!s)return;cur={s,d};
  const c=S.cells[sid+'_'+d];pick=c?.n||'';$('pkN').value=c?.t||'';
  $('pkT').textContent=s.name+' · '+DAYS[d]+' '+dm(addD(S.ws,d));
  $('pkS').textContent=(tm(s)?tm(s)+' · ':'')+(s.days.includes(d)?'משמרת נדרשת':'לא נדרש ביום הזה');
  drawPk();$('ov').classList.add('open');setTimeout(()=>$('pkE').querySelector('button')?.focus(),30);
}
function drawPk(){
  const{s,d}=cur;const wk={};
  for(const dd of days())for(const x of S.cfg.shifts){const n=S.cells[x.id+'_'+dd]?.n;if(n)wk[n]=(wk[n]||0)+1}
  const list=[...S.cfg.employees].sort((a,b)=>(clash(a,d,s)?.bad?1:0)-(clash(b,d,s)?.bad?1:0));
  $('pkE').innerHTML=list.map(e=>{const k=clash(e,d,s);
    return '<button class="emp'+(e===pick?' sel':'')+(k?(k.bad?' bad':' warn'):'')+'" data-e="'+esc(e)+'"><span class="n"><i class="dot" style="background:'+hue(e)+'"></i>'+esc(e)+'</span><small>'+esc(k?k.txt:(wk[e]||0)+' משמרות השבוע')+'</small></button>'}).join('');
}
const closePk=()=>{$('ov').classList.remove('open');cur=null};
$('pkE').addEventListener('click',e=>{const b=e.target.closest('[data-e]');if(!b)return;pick=b.dataset.e;drawPk()});
$('pkOk').onclick=()=>{if(!cur)return;const k=cur.s.id+'_'+cur.d,v=pick?{n:pick,t:$('pkN').value.trim().slice(0,60)}:null;
  if(v)S.cells[k]=v;else delete S.cells[k];store.setCell('weeks/'+key(S.ws),k,v).catch(fail);closePk();render()};
$('pkClr').onclick=()=>{if(!cur)return;const k=cur.s.id+'_'+cur.d;delete S.cells[k];store.setCell('weeks/'+key(S.ws),k,null).catch(fail);closePk();render()};
$('pkX').onclick=closePk;
$('ov').addEventListener('click',e=>{if(e.target.id==='ov')closePk()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&cur)closePk()});

// ---------------- events ----------------
document.querySelector('nav').addEventListener('click',e=>{const b=e.target.closest('[data-tab]');if(b)setTab(b.dataset.tab)});
document.addEventListener('click',e=>{const c=e.target.closest('.c');if(c&&!c.disabled)openPk(c.dataset.s,+c.dataset.d)});
$('days').addEventListener('click',e=>{const b=e.target.closest('[data-day]');if(b){S.sel=+b.dataset.day;render()}});
$('prev').onclick=()=>{S.ws=addD(S.ws,-7);watchWeek()};
$('next').onclick=()=>{S.ws=addD(S.ws,7);watchWeek()};
$('today').onclick=()=>{S.ws=sunday(new Date());S.sel=new Date().getDay();watchWeek()};
$('aprev').onclick=()=>{S.aw=addD(S.aw,-7);watchAvailWeek()};
$('anext').onclick=()=>{S.aw=addD(S.aw,7);watchAvailWeek()};
function setMe(v){S.me=v;ls.set('me',v);avDraft=null;render()}
$('me').onchange=e=>setMe(e.target.value);
$('avMe').onchange=e=>setMe(e.target.value);
$('avDays').addEventListener('click',e=>{const b=e.target.closest('[data-v]');if(!b)return;const d=b.parentElement.dataset.d;avDraft.days[d]=b.dataset.v;renderAvail()});
$('avNote').addEventListener('input',e=>{if(avDraft)avDraft.note=e.target.value});
$('avCode').addEventListener('input',e=>{if(avDraft)avDraft.code=e.target.value.replace(/\D/g,'')});
$('avSend').onclick=async()=>{
  if(!S.me||!avDraft)return;if(!S.user){toast('אין חיבור לשרת – רענן את הדף');return}const code=$('avCode').value.trim();
  if(!/^\d{4}$/.test(code)){toast('הקלד את הקוד האישי (4 ספרות)');$('avCode').focus();return}const w=key(S.aw),dd={};for(const d of days())dd[d]=avDraft.days[d]||'ok';
  const id=(w+'_'+S.me).replace(/[\/]/g,'-');
  $('avSend').disabled=true;
  const data={week:w,name:S.me,days:dd,note:$('avNote').value.trim().slice(0,280),code,at:Date.now()};
  try{await store.set('avail/'+id,data);ls.set('code:'+S.me,code);ls.set('sent:'+w+':'+S.me,{days:dd,note:data.note});toast('האילוצים נשלחו, תודה!');render()}
  catch(e){console.warn(e);const m=/permission/i.test(String(e&&e.code||e))?'הקוד שגוי או שעוד לא נוצר לך קוד – בדוק עם המנהל':'השליחה נכשלה ('+String(e&&e.code||'')+')';toast(m);$('avState').textContent=m}
  $('avSend').disabled=false};
const AUTH_ERR={'auth/unauthorized-domain':'הדומיין לא מאושר – הוסף tomh6.github.io ב-Authorized domains',
 'auth/operation-not-allowed':'כניסה עם Google לא מופעלת ב-Firebase (Sign-in method)',
 'auth/admin-restricted-operation':'כניסה אנונימית לא מופעלת ב-Firebase (Sign-in method)',
 'auth/configuration-not-found':'Authentication לא הופעל בפרויקט Firebase',
 'auth/network-request-failed':'אין חיבור לאינטרנט'};
function authErr(e){const c=String(e&&e.code||e||'');const t=AUTH_ERR[c]||('הכניסה נכשלה ('+c+')');toast(t);const el=$('authErr');if(el){el.textContent=t;el.hidden=false}}
$('login').onclick=async()=>{try{if(S.mgr||S.user?.email)await store.logout();else await store.login()}catch(e){console.warn(e);authErr(e)}};
const newCode=()=>String(Math.floor(1000+Math.random()*9000));
function setCode(n){const c=newCode();S.codes[n]=c;store.set('codes/'+n,{code:c,phone:S.phones[n]||'',at:Date.now()}).catch(fail);render();return c}
$('addEmp').addEventListener('submit',e=>{e.preventDefault();const n=$('empName').value.trim().replace(/\//g,'-').slice(0,38);if(!n)return;
  if(!S.cfg.employees.includes(n)){S.cfg.employees.push(n);saveCfg();const c=setCode(n);toast('הקוד של '+n+': '+c)}$('empName').value=''});
function waNum(p){p=String(p||'').replace(/\D/g,'');if(p.startsWith('0'))p='972'+p.slice(1);return p.length>=11?p:''}
const APP_URL='https://tomh6.github.io/shifts/#avail';
function waLink(name){const ds=days(),last=addD(S.aw,ds.length-1);
  const t='היי '+name+', תזכורת להגיש אילוצים לשבוע '+dm(S.aw)+'–'+dm(last)+' באפליקציית סידור העבודה:\n'+APP_URL;
  const n=waNum(S.phones[name]);return 'https://wa.me/'+n+'?text='+encodeURIComponent(t)}
function waGroup(names){const ds=days(),last=addD(S.aw,ds.length-1);
  const t='תזכורת: עוד לא הגישו אילוצים לשבוע '+dm(S.aw)+'–'+dm(last)+':\n'+names.join(', ')+'\n\nלהגשה: '+APP_URL;
  return 'https://wa.me/?text='+encodeURIComponent(t)}
$('emps').addEventListener('change',e=>{const i=e.target.dataset.ph;if(i==null)return;const n=S.cfg.employees[+i],ph=e.target.value.trim().slice(0,20);
  S.phones[n]=ph;if(!S.codes[n])S.codes[n]=newCode();store.set('codes/'+n,{code:S.codes[n],phone:ph,at:Date.now()}).then(()=>toast('נשמר'),fail)});
$('genAll').onclick=()=>{const miss=S.cfg.employees.filter(n=>!S.codes[n]);if(!miss.length){toast('לכל העובדים כבר יש קוד');return}miss.forEach(setCode);toast('נוצרו '+miss.length+' קודים')};
$('emps').addEventListener('click',e=>{
  const g=e.target.closest('[data-gen]');if(g){const n=S.cfg.employees[+g.dataset.gen];
    if(S.codes[n]&&g.dataset.sure!=='1'){g.dataset.sure='1';g.textContent='להחליף?';setTimeout(()=>{g.dataset.sure='';g.textContent='קוד חדש'},2500);return}
    const c=setCode(n);toast('הקוד של '+n+': '+c);return}
  const b=e.target.closest('[data-rm]');if(!b)return;const n=S.cfg.employees[+b.dataset.rm];
  if(b.dataset.sure!=='1'){b.dataset.sure='1';b.textContent='בטוח?';setTimeout(()=>{b.dataset.sure='';b.textContent='הסר'},2500);return}
  S.cfg.employees.splice(+b.dataset.rm,1);saveCfg();delete S.codes[n];store.del('codes/'+n).catch(()=>{});toast(n+' הוסר/ה מהרשימה')});
$('shifts').addEventListener('input',e=>{const w=e.target.closest('.sh');if(!w)return;const f=e.target.dataset.f;if(!f)return;
  S.cfg.shifts[+w.dataset.i][f]=e.target.value;clearTimeout(cfgT);cfgT=setTimeout(()=>store.set('config/main',JSON.parse(JSON.stringify(S.cfg))).catch(fail),700)});
$('shifts').addEventListener('change',e=>{const w=e.target.closest('.sh');if(!w)return;const s=S.cfg.shifts[+w.dataset.i];
  if(e.target.dataset.day!=null){const d=+e.target.dataset.day;s.days=e.target.checked?[...new Set([...s.days,d])].sort():s.days.filter(x=>x!==d)}
  saveCfg()});
$('shifts').addEventListener('click',e=>{const w=e.target.closest('.sh');if(!w)return;const i=+w.dataset.i;
  const mv=e.target.closest('[data-mv]');if(mv){const j=i+ +mv.dataset.mv;if(j<0||j>=S.cfg.shifts.length)return;[S.cfg.shifts[i],S.cfg.shifts[j]]=[S.cfg.shifts[j],S.cfg.shifts[i]];saveCfg();return}
  const del=e.target.closest('[data-del]');if(del){if(del.dataset.sure!=='1'){del.dataset.sure='1';del.textContent='בטוח?';setTimeout(()=>{del.dataset.sure='';del.textContent='מחק'},2500);return}
    S.cfg.shifts.splice(i,1);saveCfg()}});
$('addShift').onclick=()=>{S.cfg.shifts.push({id:'s'+Date.now().toString(36),name:'משמרת חדשה',start:'',end:'',days:[0,1,2,3,4,5]});saveCfg()};
$('sat').onchange=e=>{S.cfg.showSat=e.target.checked;saveCfg()};
$('addMgr').addEventListener('submit',async e=>{e.preventDefault();const m=$('mgrEmail').value.trim().toLowerCase();if(!/^[^@\s\/]+@[^@\s\/]+\.[^@\s\/]+$/.test(m)){toast('כתובת מייל לא תקינה');return}
  try{await store.set('managers/'+m,{email:m,at:Date.now()});$('mgrEmail').value='';toast('נוסף מנהל')}catch(err){fail(err)}});
$('mgrs').addEventListener('click',async e=>{const b=e.target.closest('[data-rmm]');if(!b)return;
  if(b.dataset.sure!=='1'){b.dataset.sure='1';b.textContent='?';setTimeout(()=>{b.dataset.sure='';b.textContent='✕'},2500);return}
  try{await store.del('managers/'+b.dataset.rmm)}catch(err){fail(err)}});
$('copyPrev').onclick=async()=>{
  let prev=null;try{prev=cleanCells(await store.get('weeks/'+key(addD(S.ws,-7))))}catch(e){}
  if(!prev||!Object.keys(prev).length){toast('אין סידור בשבוע הקודם');return}
  S.cells=prev;try{await store.set('weeks/'+key(S.ws),{cells:prev,at:Date.now()})}catch(e){fail(e)}render();toast('הועתק מהשבוע הקודם')};
$('clear').onclick=async e=>{const b=e.currentTarget;if(b.dataset.sure!=='1'){b.dataset.sure='1';b.textContent='לחץ שוב לאישור';setTimeout(()=>{b.dataset.sure='';b.textContent='נקה שבוע'},2500);return}
  b.dataset.sure='';b.textContent='נקה שבוע';S.cells={};try{await store.set('weeks/'+key(S.ws),{cells:{},at:Date.now()})}catch(err){fail(err)}render();toast('השבוע נוקה')};

// ---------------- image ----------------
let shotBlob=null,shotT;
function rr(c,x,y,w,h,r){c.beginPath();c.roundRect?c.roundRect(x,y,w,h,r):c.rect(x,y,w,h)}
function fit(c,t,max,size,wt){let f=size;do{c.font=wt+' '+f+'px Rubik,sans-serif';if(c.measureText(t).width<=max)break;f--}while(f>11)}
async function buildShot(){
  try{await document.fonts.ready}catch(e){}
  const ds=days(),SC=2,SW=250,DW=ds.length>6?150:170,W=SW+DW*ds.length+48,TH=96,HH=64,RH=72,R=S.cfg.shifts.length;
  const H=TH+HH+RH*R+56;
  const cv=document.createElement('canvas');cv.width=W*SC;cv.height=H*SC;const c=cv.getContext('2d');c.scale(SC,SC);
  c.direction='rtl';c.textBaseline='middle';
  c.fillStyle='#f4f7f2';c.fillRect(0,0,W,H);c.fillStyle='#1f5a32';c.fillRect(0,0,W,TH);
  c.fillStyle='#fff';c.textAlign='right';c.font='700 34px Rubik,sans-serif';c.fillText('סידור עבודה',W-24,TH/2-12);
  const last=addD(S.ws,ds.length-1);c.font='400 20px Rubik,sans-serif';c.fillStyle='#d6e8da';c.direction='ltr';
  c.fillText(dm(S.ws)+' – '+dm(last)+'.'+last.getFullYear(),W-24,TH/2+22);c.direction='rtl';
  const x0=24,y0=TH+16,tw=W-48,colX=i=>W-24-SW-DW*(i+1);
  c.save();rr(c,x0,y0,tw,HH+RH*R,14);c.fillStyle='#fff';c.fill();c.clip();
  c.fillStyle='#e3efe5';c.fillRect(x0,y0,tw,HH);c.textAlign='center';
  ds.forEach((d,i)=>{const cx=colX(i)+DW/2;c.fillStyle='#14231a';c.font='500 19px Rubik,sans-serif';c.fillText(DAYS[d],cx,y0+24);
    c.fillStyle='#5d6f63';c.font='400 15px Rubik,sans-serif';c.fillText(dm(addD(S.ws,d)),cx,y0+46)});
  c.textAlign='right';c.fillStyle='#14231a';c.font='500 19px Rubik,sans-serif';c.fillText('משמרת',W-40,y0+HH/2);
  S.cfg.shifts.forEach((s,r)=>{const y=y0+HH+RH*r;
    c.textAlign='right';c.fillStyle='#14231a';fit(c,s.name,SW-32,18,'500');c.fillText(s.name,W-40,y+(tm(s)?RH/2-11:RH/2));
    if(tm(s)){c.fillStyle='#5d6f63';c.font='400 15px Rubik,sans-serif';c.direction='ltr';c.fillText(tm(s),W-40,y+RH/2+13);c.direction='rtl'}
    ds.forEach((d,i)=>{const cl=S.cells[s.id+'_'+d],need=s.days.includes(d),x=colX(i),cx=x+DW/2;c.textAlign='center';
      if(!cl?.n){if(need){c.fillStyle='#fff6d6';c.fillRect(x,y,DW,RH);c.fillStyle='#7a5c00';c.font='400 15px Rubik,sans-serif';c.fillText('חסר',cx,y+RH/2)}
        else{c.fillStyle='#f0f3f0';c.fillRect(x,y,DW,RH);c.fillStyle='#a9b5ac';c.font='400 18px Rubik,sans-serif';c.fillText('—',cx,y+RH/2)}return}
      c.fillStyle='#14231a';fit(c,cl.n,DW-16,20,'500');c.fillText(cl.n,cx,y+(cl.t?RH/2-10:RH/2));
      if(cl.t){c.fillStyle='#5d6f63';fit(c,cl.t,DW-16,14,'400');c.fillText(cl.t,cx,y+RH/2+14)}})});
  c.strokeStyle='#dfe7e0';c.lineWidth=1;
  for(let r=0;r<=R;r++){const y=y0+HH+RH*r+.5;c.beginPath();c.moveTo(x0,y);c.lineTo(x0+tw,y);c.stroke()}
  for(let i=0;i<ds.length;i++){const x=colX(i)+DW+.5;c.beginPath();c.moveTo(x,y0);c.lineTo(x,y0+HH+RH*R);c.stroke()}
  c.restore();rr(c,x0+.5,y0+.5,tw-1,HH+RH*R-1,14);c.strokeStyle='#cfdad1';c.stroke();
  shotBlob=await new Promise(r=>cv.toBlob(r,'image/png'));
  const u=$('shot').src;if(u&&u.startsWith('blob:'))URL.revokeObjectURL(u);
  $('shot').src=URL.createObjectURL(shotBlob);
  return shotBlob;
}
let shotDirty=true;
function refreshShot(){shotDirty=true;clearTimeout(shotT);shotT=setTimeout(()=>buildShot().then(()=>{shotDirty=false}),300)}
// iPhone Safari only opens the share sheet if share() is called right away in the tap,
// so the image is kept ready in the background and shared without waiting.
function shareNow(blob){
  const file=new File([blob],'סידור-עבודה-'+key(S.ws)+'.png',{type:'image/png'});
  if(navigator.canShare&&navigator.canShare({files:[file]})){
    navigator.share({files:[file],title:'סידור עבודה'}).catch(e=>{if(e&&e.name!=='AbortError')toast('לחיצה ארוכה על התמונה כדי לשתף')});
  }else{const a=document.createElement('a');a.href=$('shot').src;a.download=file.name;document.body.appendChild(a);a.click();a.remove();toast('התמונה נשמרה')}
}
$('share').onclick=()=>{
  $('shot').hidden=false;
  if(shotBlob&&!shotDirty){shareNow(shotBlob);return}
  clearTimeout(shotT);buildShot().then(b=>{shotDirty=false;toast('התמונה מוכנה – לחץ שוב לשיתוף')});
};

// ---------------- boot ----------------
(async()=>{
  const conf=window.FIREBASE_CONFIG;
  if(conf&&conf.apiKey){try{store=await makeFirebase(conf)}catch(e){console.error(e);toast('בעיה בחיבור לשרת');store=makeLocal();$('demo').hidden=false}}
  else{store=makeLocal();$('demo').hidden=false}
  store.watch('config/main',v=>{const c=cleanCfg(v);if(c){S.cfg=c;render()}});
  store.onUser(u=>{
    S.user=u;
    const owner=(window.OWNER_EMAIL||'').toLowerCase(),em=(u?.email||'').toLowerCase();
    if(unM){unM();unM=null}
    if(em==='demo@local'){S.mgr=true;mgrChanged();render();return}
    S.mgr=!!em&&em===owner;
    if(em)unM=store.watchCol('managers',null,null,list=>{S.mgrs=list.map(x=>String(x.email||x.id).toLowerCase());S.mgr=em===owner||S.mgrs.includes(em);mgrChanged();if(!S.mgr&&S.tab==='set')setTab('sched');render()});
    mgrChanged();
    if(!S.mgr&&S.tab==='set')setTab('sched');
    render();
  });
  if(location.hash==='#avail')setTab('avail');
  if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
})();
render();
