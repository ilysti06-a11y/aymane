/* =================== Outils =================== */
const $=id=>document.getElementById(id);
const CHECK='<svg viewBox="0 0 16 16" fill="none" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="m3.5 8.5 3 3 6-7"/></svg>';
const load=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))||d}catch(e){return d}};
const store=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}};
const pad=n=>String(n).padStart(2,'0');
const keyOf=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const parse=k=>{const [y,m,d]=k.split('-').map(Number);return new Date(y,m-1,d)};
const today=()=>{const d=new Date();d.setHours(0,0,0,0);return d};
const todayKey=()=>keyOf(new Date());
const shiftDay=(k,n)=>{const d=parse(k);d.setDate(d.getDate()+n);return keyOf(d)};
const fDay=new Intl.DateTimeFormat('fr-FR',{weekday:'long',day:'numeric',month:'long'});
const fLong=fDay;
const fWd=new Intl.DateTimeFormat('fr-FR',{weekday:'short'});
const cap=s=>s[0].toUpperCase()+s.slice(1);
const fmtMin=m=>m>=60?`${Math.floor(m/60)}h${m%60?pad(m%60):''}`:`${m} min`;
const r5=x=>Math.max(10,Math.round(x/5)*5);
const buzz=()=>{if(navigator.vibrate)navigator.vibrate(12)};
function burst(el,color){
  if(!el)return;const r=el.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2;
  for(let i=0;i<16;i++){const b=document.createElement('span'),z=4+Math.random()*12,a=Math.random()*6.283,d=36+Math.random()*70;
    b.className='pop';Object.assign(b.style,{width:z+'px',height:z+'px',left:cx-z/2+'px',top:cy-z/2+'px',background:`radial-gradient(circle at 30% 30%,#fff,${color})`});
    b.style.setProperty('--dx',Math.cos(a)*d+'px');b.style.setProperty('--dy',Math.sin(a)*d-20+'px');document.body.appendChild(b);setTimeout(()=>b.remove(),950)}
}
const COL={uro:'#1f8a5b',neph:'#6bbf59',derm:'#2fb38a',m:'#1f7f4f',r:'#6fae3a'};

/* =================== Données et état =================== */
const KEY='ayman.v1';
let st=load(KEY,{});
st.tour=st.tour||{};   // 'chapitre|r|tour' ou 'chapitre|q|tour' -> true
st.cards=st.cards||{}; st.mine=st.mine||{}; st.qcm=st.qcm||{}; st.srs=st.srs||{};
const save=()=>store(KEY,st);

// Unités de travail : pour chaque chapitre et chaque tour, la lecture + flashcards, puis le QCM (revêtement cutané)
const ORDER=Object.keys(CHAP);
const hasQcm=c=>!!(window.DERM&&DERM[c]&&DERM[c].qcm&&DERM[c].qcm.length);
const pagesOf=c=>{const m=(CHAP[c].p||'').match(/(\d+)\D+(\d+)/);return m?Math.max(1,+m[2]-+m[1]+1):AY.defaultPages};
function unitMin(c,k,t){return k==='r'?r5(pagesOf(c)*AY.readPerPage[t-1]):r5(DERM[c].qcm.length*AY.qcmPerQuestion)}
function allUnits(){
  const U=[];
  for(let t=1;t<=AY.tours;t++)ORDER.forEach(c=>{
    U.push({id:`${c}|r|${t}`,c,k:'r',t,m:unitMin(c,'r',t)});
    if(hasQcm(c))U.push({id:`${c}|q|${t}`,c,k:'q',t,m:unitMin(c,'q',t)});
  });
  return U;
}
const unitById=id=>allUnits().find(u=>u.id===id);
const unitDone=id=>!!st.tour[id];
function setUnit(id,v){if(v)st.tour[id]=true;else delete st.tour[id];save()}

// Planning : on range les unités non faites, dans l'ordre (tour 1 d'abord), sans travail le dimanche.
// Phase 1 : revêtement cutané, fini la veille du partiel de dermato. Phase 2 : uro-néphro, fini la veille du partiel.
const budgetOf=k=>parse(k).getDay()===0?0:AY.workMin;
const dayBefore=k=>shiftDay(k,-1);
function simPlan(from,queue,f,end){
  const days=[];let qi=0;
  for(let k=from,g=0;k<=end&&g<400;k=shiftDay(k,1),g++){
    const full=budgetOf(k);
    if(!full){days.push({d:k,tasks:[]});continue}
    let rem=k>=end?full:Math.round(full*f/5)*5;
    const ids=[];
    while(qi<queue.length&&queue[qi].m<=rem+15){ids.push(queue[qi].id);rem-=queue[qi].m;qi++}
    days.push({d:k,tasks:ids});
  }
  return {days,left:queue.length-qi,doneAt:qi>=queue.length};
}
function planPhase(from,queue,end){
  let r=simPlan(from,queue,1,end);
  if(r.doneAt){
    // on étale le travail pour finir la veille de l'examen, pas avant
    let lo=0,hi=1;
    for(let i=0;i<30;i++){const mid=(lo+hi)/2;if(simPlan(from,queue,mid,end).doneAt)hi=mid;else lo=mid}
    r=simPlan(from,queue,hi,end);
  }
  return r;
}
const planFrom=()=>{const t=todayKey();return t<AY.start?AY.start:t>AY.last?AY.last:t};
function makePlan(){
  const from=planFrom(),all=allUnits().filter(u=>!unitDone(u.id));
  // les jours passés ne gardent que les tâches faites ; le reste est replanifié
  const past=((st.aplan&&st.aplan.days)||[]).filter(d=>d.d<from).map(d=>({...d,tasks:d.tasks.filter(unitDone)}));
  const p1=planPhase(from,all.filter(u=>CHAP[u.c].s==='derm'),dayBefore(AY.examDerm));
  const p2=planPhase(shiftDay(dayBefore(AY.examDerm),1),all.filter(u=>CHAP[u.c].s!=='derm'),dayBefore(AY.examUro));
  st.aplan={v:3,days:[...past,...p1.days,...p2.days],left:p1.left+p2.left};save();
}
function ensurePlan(){if(!st.aplan||st.aplan.v!==3)makePlan()}
const planDay=k=>(st.aplan.days.find(d=>d.d===k)||{tasks:[]});
const lateTasks=()=>{const t=todayKey();return st.aplan.days.filter(d=>d.d<t).flatMap(d=>d.tasks).filter(id=>!unitDone(id))};
const remainingMin=()=>allUnits().filter(u=>!unitDone(u.id)).reduce((a,u)=>a+u.m,0);
function lastWorkDay(){
  let last=null;st.aplan.days.forEach(d=>{if(d.tasks.some(id=>!unitDone(id)))last=d.d});return last;
}

let psel=null, gsub='plan', iFilter='all';

/* =================== Planning (Grind) =================== */
function ptaskHTML(id){
  const u=unitById(id),done=unitDone(id);
  if(!u)return '';
  const what=u.k==='r'?(u.t===1?'Lecture + flashcards':`Révision n°${u.t} + flashcards`):`QCM n°${u.t}`;
  return `<div class="task${done?' on':''}" style="--c:${COL[CHAP[u.c].s]}" data-ptask="${id}" role="button" tabindex="0"><span class="ck">${CHECK}</span>
    <span class="t"><span>${CHAP[u.c].n}</span><small>${what} · tour ${u.t}/${AY.tours} · ${fmtMin(u.m)}</small></span></div>`;
}
function renderPlanBody(){
  ensurePlan();
  const tk=todayKey(),days=st.aplan.days,lastD=days[days.length-1].d;
  if(!psel)psel=tk<AY.start?AY.start:tk>lastD?lastD:tk;
  const rem=remainingMin(),late=lateTasks();
  const lastOf=sub=>{let l=null;st.aplan.days.forEach(d=>d.tasks.forEach(id=>{const u=unitById(id);if(u&&!unitDone(id)&&(sub==='derm'?CHAP[u.c].s==='derm':CHAP[u.c].s!=='derm'))l=d.d}));return l};
  const ld=lastOf('derm'),lu=lastOf('uro'),lim=dayBefore(AY.examDerm),limU=dayBefore(AY.examUro);
  const line=(lbl,l,lim,exam)=>l?`<span><b>${lbl}</b> : fini le ${fLong.format(parse(l))}${l<=lim?` · avant le partiel du ${fLong.format(parse(exam))} ✓`:` · en retard de ${Math.round((parse(l)-parse(lim))/864e5)} jour(s) sur le partiel`}</span>`:`<span><b>${lbl}</b> : fini</span>`;
  const info=rem===0?`<div class="pinfo good"><b>Tout est fait !</b><span>Les 3 tours sont terminés.</span></div>`:
    `<div class="pinfo${(ld&&ld>lim)||(lu&&lu>limU)?' warn':' good'}"><b>${fmtMin(rem)} de travail restant</b>${line('Revêtement cutané',ld,lim,AY.examDerm)}${line('Urologie-néphrologie',lu,limU,AY.examUro)}</div>`;
  const strip=days.map(d=>d.d);
  let h=`${info}<div class="days" id="pdays">${strip.map(k=>{const d=planDay(k),all=d.tasks.length,n=d.tasks.filter(unitDone).length,dt=parse(k),sun=dt.getDay()===0;
    return `<button class="dy${k===psel?' on':''}${k===tk?' today':''}${sun?' off':''}${all&&n===all?' done':n?' part':''}" data-pday="${k}">${fWd.format(dt).replace('.','')}<b>${dt.getDate()}</b><i></i></button>`}).join('')}</div>`;
  if(late.length){
    h+=`<div class="late"><div class="lh">Tâches en retard<small>${late.length} tâche${late.length>1?'s':''} non faite${late.length>1?'s':''}</small></div>
      <button class="rep" data-replan>Replanifier à partir d'aujourd'hui</button></div>`;
  }
  const day=planDay(psel),isSun=parse(psel).getDay()===0;
  if(!day.tasks.length){
    h+=`<div class="empty"><b>${isSun?'Dimanche : repos':'Rien au planning'}</b>${isSun?'Pas de travail aujourd\'hui. Profite de ta journée !':'Le programme est terminé ou ce jour est hors planning.'}</div>`;
  }else{
    const dn=day.tasks.filter(unitDone).length;
    h+=`<div class="dayprog"><div class="bar"><i style="width:${dn/day.tasks.length*100}%"></i></div><span>${dn} / ${day.tasks.length}</span></div>
      <p class="hint" style="text-align:left;margin:-4px 2px 0">${cap(fDay.format(parse(psel)))} · ${fmtMin(day.tasks.reduce((a,id)=>a+(unitById(id)?unitById(id).m:0),0))} prévues</p>`;
    ['uro','neph','derm'].forEach(s=>{
      const g=day.tasks.filter(id=>unitById(id)&&CHAP[unitById(id).c].s===s);if(!g.length)return;
      h+=`<div class="sec"><i style="background:${COL[s]}"></i>${SUBJ[s].n}</div>`+g.map(ptaskHTML).join('');
    });
  }
  return h;
}

/* =================== Entraînement (muscu & révisions) =================== */
const GKEY='ayman.grind.v1', KINDS=['m','r'];
let gd=load(GKEY,{});
const monday=d=>{const x=new Date(d);x.setHours(0,0,0,0);x.setDate(x.getDate()-((x.getDay()+6)%7));return x};
let gweek=monday(today());
const ghas=(k,x)=>!!(gd[k]&&gd[k][x]);
const GIC={
 m:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11"/></svg>',
 r:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H11v16H5.5A1.5 1.5 0 0 1 4 18.5z"/><path d="M20 5.5A1.5 1.5 0 0 0 18.5 4H13v16h5.5a1.5 1.5 0 0 0 1.5-1.5z"/></svg>',
 crown:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z"/></svg>'};
function gstreak(){const d=today();let n=0;const any=k=>gd[k]&&KINDS.some(x=>gd[k][x]);if(!any(keyOf(d)))d.setDate(d.getDate()-1);while(any(keyOf(d))){n++;d.setDate(d.getDate()-1)}return n}
function renderTrainBody(){
  const t=today(),tk=keyOf(t),ROW=84,H=7*ROW+20;
  const days=[...Array(7)].map((_,i)=>{const d=new Date(gweek);d.setDate(d.getDate()+i);return d});
  const isCur=keyOf(gweek)===keyOf(monday(t));
  const XS={m:44,r:62}, XC=80;
  let h='',crowns=0,cnt={m:0,r:0};
  // de lundi (haut) à dimanche (bas) : muscu, révisions et couronne alignées sur une même ligne
  days.forEach((d,i)=>{
    const k=keyOf(d),fut=d>t,y=20+i*ROW+ROW/2-22,on=KINDS.filter(x=>ghas(k,x)),full=ghas(k,'m')&&ghas(k,'r');
    on.forEach(x=>cnt[x]++);if(full)crowns++;
    const next=k===tk?KINDS.find(x=>!ghas(k,x)):null;
    KINDS.forEach(x=>h+=`<button class="gn${ghas(k,x)?' on':''}${x===next?' next':''}" style="--k:var(--${{m:'muscu',r:'revi'}[x]});left:${XS[x]}%;top:${y}px" ${fut?'disabled':''} data-gn="${k}|${x}" aria-label="${{m:'Muscu',r:'Révisions'}[x]} ${fDay.format(d)}">${GIC[x]}</button>`);
    h+=`<span class="gcrown${full?' on':''}" style="left:${XC}%;top:${y}px">${GIC.crown}</span>`;
    h+=`<span class="gdl${k===tk?' t':''}${fut?' fut':''}" style="left:9%;top:${y-6}px">${cap(fWd.format(d).replace('.',''))}<b>${d.getDate()}</b></span>`;
  });
  const end=new Date(gweek);end.setDate(end.getDate()+6);
  const fmt=new Intl.DateTimeFormat('fr-FR',{day:'numeric',month:'short'});
  return `<div class="month"><div><h2 style="text-transform:none">${isCur?'Cette semaine':'Semaine du '+fmt.format(gweek)}</h2><div class="sub">${fmt.format(gweek)} → ${fmt.format(end)} · ${crowns} couronne${crowns>1?'s':''}</div></div>
    <div class="nav"><button data-gw="-1" aria-label="Semaine précédente"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M10 3 5 8l5 5"/></svg></button>
     <button data-gw="1" ${isCur?'disabled':''} aria-label="Semaine suivante"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="m6 3 5 5-5 5"/></svg></button></div></div>
   <div class="gpath"><div class="gstage" style="height:${H}px">${h}</div></div>
   <div class="legend"><span><em style="background:var(--muscu)"></em>Muscu</span><span><em style="background:var(--revi)"></em>Révisions</span></div>
   <div class="stats"><div class="stat"><b style="color:var(--muscu)">${cnt.m}</b><span>muscu</span></div><div class="stat"><b style="color:var(--revi)">${cnt.r}</b><span>révisions</span></div><div class="stat"><b>${gstreak()}</b><span>jours d'affilée</span></div></div>
   <p class="hint">Touche une étape pour la cocher, même pour un jour passé.<br>Muscu + révisions = la couronne s'active.</p>`;
}
function renderGrindTab(){
  const t=today();
  const body=gsub==='plan'?renderPlanBody():renderTrainBody();
  $('v-grind').innerHTML=`<header class="hd"><div><small>${fDay.format(t)}</small><h1>Grind</h1></div><span class="pill">${gsub==='plan'?'Planning':'Entraînement'}</span></header>
    <div class="seg"><button class="${gsub==='plan'?'on':''}" data-gsub="plan">Planning</button><button class="${gsub==='train'?'on':''}" data-gsub="train">Muscu & révisions</button></div>
    ${body}`;
}

/* =================== Items =================== */
function renderItems(){
  const U=allUnits(),n=U.length,dn=U.filter(u=>unitDone(u.id)).length;
  let h=`<header class="hd"><div><small>Revêtement cutané, urologie, néphrologie</small><h1>Mes items</h1></div><span class="pill">${dn} / ${n}</span></header>
   <section class="items"><div class="ith0"><div><div class="big">${dn}<small style="display:inline;font-size:16px;color:var(--mu)"> / ${n}</small></div><span>tours validés</span></div>
     <div><div class="big">${Math.round(dn/n*100)} %</div><span>du programme</span></div></div>
    <div class="bar"><i style="width:${dn/n*100}%"></i></div>
    <span class="hint" style="text-align:left;margin:0">Les cases se cochent aussi depuis ton planning (onglet Grind).</span></section>`;
  ['uro','neph','derm'].forEach(s=>{
    const chs=ORDER.filter(c=>CHAP[c].s===s);
    const sub=U.filter(u=>CHAP[u.c].s===s),sd=sub.filter(u=>unitDone(u.id)).length;
    let body='';
    chs.forEach(c=>{
      const cu=U.filter(u=>u.c===c);
      const row=(k,label)=>{const us=cu.filter(u=>u.k===k);if(!us.length)return '';
        return `<div class="trow"><span class="tl">${label}</span>${us.map(u=>`<button class="tcb${unitDone(u.id)?' on':''}" style="--c:${COL[s]}" data-u="${u.id}" aria-label="${label} tour ${u.t}">${CHECK}<em>T${u.t}</em></button>`).join('')}</div>`};
      const q=row('q','QCM');
      body+=`<div class="ch"><div class="chn"><b>${CHAP[c].n.replace(/ \(\d+\)$/,'')}</b>${CHAP[c].p?`<small>${CHAP[c].p}</small>`:''}</div>${row('r','Lecture')}${q}</div>`;
    });
    h+=`<section class="mat" style="--c:${COL[s]}"><h3>${SUBJ[s].n}<span>${sd} / ${sub.length} tours</span></h3>${body}</section>`;
  });
  $('v-items').innerHTML=h;
}

/* ---------- Vue Flashcards ---------- */
let fSubj='uro', fChap=null, deck=[], di=0, adding=false, hist=[];
st.mine=st.mine||{};
const esc=x=>String(x).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
// Toutes les cartes d'un chapitre : celles de l'appli puis celles de Selma
// Texte enrichi : **gras** et retours à la ligne
const fmt=x=>esc(x).replace(/\*\*(.+?)\*\*/g,'<b>$1</b>').replace(/\n/g,'<br>');
function dermImg(x){const i=x[2]||'';return i.startsWith('imgBack:')?{back:i.slice(8)}:i?{front:i}:{}}
function allCards(c){
  const dc=(window.DERM&&DERM[c]&&DERM[c].cards)||[];
  return [...(CARDS[c]||[]).map((x,i)=>({id:`${c}#${i}`,q:esc(x[0]),a:esc(x[1])})),
          ...dc.map((x,i)=>({id:`${c}#${i}`,q:fmt(x[0]),a:fmt(x[1]),...dermImg(x),dm:1})),
          ...(st.mine[c]||[]).map(x=>({id:`${c}#u${x.k}`,q:esc(x.q),a:esc(x.a),mine:true}))];
}
const cstate=id=>st.cards[id]||0; // 0 nouvelle, 1 à revoir, 2 sue
function chapsWithCards(s){return Object.keys(CHAP).filter(c=>CHAP[c].s===s&&!CHAP[c].fin)}
function buildDeck(onlyReview){
  let ids=allCards(fChap).map(x=>x.id);
  if(onlyReview) ids=ids.filter(id=>cstate(id)!==2);
  ids.sort((a,b)=>({1:0,0:1,2:2}[cstate(a)])-({1:0,0:1,2:2}[cstate(b)]));
  deck=ids;di=0;hist=[];
}
function cardHTML(c,chap){
  const im=c.front?`<img class="cimg" src="${c.front}" alt="" loading="lazy">`:'',ib=c.back?`<img class="cimg" src="${c.back}" alt="" loading="lazy">`:'';
  return `<button class="card${c.dm?' dm':''}${c.front||c.back?' im':''}" data-card><div class="in">
      <div class="face"><small>${CHAP[chap].n}${c.mine?' · ma carte':''}</small>${im}<p>${c.q}</p><em>Touche pour voir la réponse</em></div>
      <div class="face back"><small>Réponse</small>${ib}<p>${c.a}</p><em>${c.mine?'Ma carte':CHAP[chap].p?'Pour revoir : '+CHAP[chap].p:''}</em></div></div></button>`}
function renderFlash(){
  const chs=chapsWithCards(fSubj);
  if(!fChap||CHAP[fChap].s!==fSubj){fChap=chs[0];buildDeck(true)}
  const cs=allCards(fChap);
  const known=cs.filter(x=>cstate(x.id)===2).length, rev=cs.filter(x=>cstate(x.id)===1).length, mine=cs.filter(x=>x.mine).length;
  let h=`<header class="hd"><div><small>${SUBJ[fSubj].n}</small><h1>Flashcards</h1></div><span class="pill">${known} / ${cs.length} sues</span></header>
   <div class="seg"><button class="${fSubj==='uro'?'on':''}" data-fs="uro">Urologie</button><button class="${fSubj==='neph'?'on':''}" data-fs="neph">Néphrologie</button><button class="${fSubj==='derm'?'on':''}" data-fs="derm">Dermato</button></div>
   <div class="chips" id="chips">${chs.map(c=>{const a=allCards(c),k=a.filter(x=>cstate(x.id)===2).length;
     return `<button class="chip${c===fChap?' on':''}" data-fc="${c}">${CHAP[c].n.replace(/ \(\d+\)$/,'')}<em>${k}/${a.length}</em></button>`}).join('')}</div>
   <div class="addrow"><span>${mine?`${mine} carte${mine>1?'s':''} à toi dans ce chapitre`:'Tu peux ajouter tes propres cartes'}</span><button class="addbtn" data-addtoggle>${adding?'Annuler':'+ Ajouter une carte'}</button></div>`;
  if(adding){
    h+=`<form class="addf" id="addf"><small>Nouvelle carte · ${CHAP[fChap].n}</small>
      <label for="nq">Question</label><textarea id="nq" rows="3" placeholder="Ex : Quel est le traitement de 1re intention de… ?" required></textarea>
      <label for="na">Réponse</label><textarea id="na" rows="4" placeholder="La réponse à retenir" required></textarea>
      <button class="btn" type="submit">Enregistrer la carte</button></form>`;
  }
  if(!cs.length){h+=`<div class="empty"><b>Aucune carte</b>Ajoute ta première carte pour ce chapitre.</div>`}
  else if(di>=deck.length){
    h+=(hist.length?`<button class="back" data-back>← Carte précédente</button>`:'')+`<div class="fin"><b>${rev?'Série terminée':'Bravo !'}</b><p>${known} carte${known>1?'s':''} sue${known>1?'s':''} sur ${cs.length}${rev?`, ${rev} à revoir`:''}.</p>
      <div class="btns">${rev?'<button class="btn" data-restart="rev">Revoir les cartes à revoir</button>':''}<button class="btn alt" data-restart="all">Tout recommencer</button></div></div>`;
  }else{
    const c=cs.find(x=>x.id===deck[di]);
    h+=`<div class="deck"><span>${hist.length&&di>0?`<button class="back" data-back>← Précédente</button>`:''}Carte ${di+1} / ${deck.length}</span><span class="mini">${cs.map(x=>`<i class="${cstate(x.id)===2?'k':cstate(x.id)===1?'r':''}"></i>`).join('')}</span></div>
     ${cardHTML(c,fChap)}
     <div class="ans"><button class="no" data-rate="1">À revoir</button><button class="ok" data-rate="2">Je savais</button></div>
     ${c.mine?`<button class="del" data-del="${c.id}">Supprimer cette carte</button>`:''}`;
  }
  h+=`<p class="hint">Les cartes « à revoir » reviennent en premier la prochaine fois.</p>`;
  $('v-flash').innerHTML=h;
  const on=$('chips')&&$('chips').querySelector('.on'); if(on) on.scrollIntoView({inline:'center',block:'nearest'});
  const f=$('addf'); if(f){f.onsubmit=ev=>{ev.preventDefault();const q=$('nq').value.trim(),a=$('na').value.trim();if(!q||!a)return;
    (st.mine[fChap]=st.mine[fChap]||[]).push({k:Date.now().toString(36),q,a});save();adding=false;buzz();
    const id=`${fChap}#u${st.mine[fChap][st.mine[fChap].length-1].k}`;deck=[id,...deck.slice(di).filter(x=>x!==id)];di=0;renderFlash();
    burst(document.querySelector('[data-card]'),'#f4bf3f')}}
}

/* ---------- Dermato : QCM + ancrages ---------- */
st.qcm=st.qcm||{}; st.srs=st.srs||{};
const DCH=()=>Object.keys(CHAP).filter(c=>CHAP[c].s==='derm'&&!CHAP[c].fin);
const dqs=c=>(window.DERM&&DERM[c]&&DERM[c].qcm)||[];
const qid=(c,i)=>`q:${c}:${i}`;
const qScore=e=>e===0?1:e===1?.5:e===2?.2:0;
const fmtPts=n=>String(n).replace('.',',');
const SRS_INT=[1,2,4,7,14,30];
function addDays(k,n){const d=new Date(k+'T12:00:00');d.setDate(d.getDate()+n);return keyOf(d)}
function srsSet(id,ok){const p=st.srs[id],b=ok?Math.min((p?p.b:0)+1,5):0;st.srs[id]={b,due:addDays(todayKey(),SRS_INT[b])}}
function srsItem(id){ // résout un identifiant d'ancrage en question ou carte
  if(id.startsWith('q:')){const [,c,i]=id.split(':');const q=dqs(c)[+i];return q?{t:'q',c,i:+i,q}:null}
  const c=id.split('#')[0];const card=allCards(c).find(x=>x.id===id);return card?{t:'c',c,card}:null}
const srsDue=()=>Object.keys(st.srs).filter(id=>st.srs[id].due<=todayKey()&&srsItem(id));
let qTab='qcm', qs=null;
function qOrder(c,wrongOnly){
  const n=dqs(c).length,ids=[...Array(n).keys()].map(i=>qid(c,i));
  const sc=id=>{const r=st.qcm[id];return r?r.s:-1};
  const l=wrongOnly?ids.filter(id=>st.qcm[id]&&st.qcm[id].s<1):ids;
  return l.map(id=>[id,sc(id)]).sort((a,b)=>a[1]-b[1]).map(x=>x[0]);
}
function renderQcm(){
  const due=srsDue().length;
  let h=`<header class="hd"><div><small>Revêtement cutané</small><h1>${qTab==='anc'?'Ancrages':'QCM'}</h1></div><span class="pill">${qTab==='anc'?due+' à revoir':DCH().reduce((a,c)=>a+dqs(c).length,0)+' questions'}</span></header>`;
  if(qs){$('v-qcm').innerHTML=h+qSession();return}
  h+=`<div class="seg"><button class="${qTab==='qcm'?'on':''}" data-qtab="qcm">QCM par chapitre</button><button class="${qTab==='anc'?'on':''}" data-qtab="anc">Ancrages${due?` (${due})`:''}</button></div>`;
  if(qTab==='qcm'){
    h+=`<p class="hint" style="margin:0">Coche les propositions <b>vraies</b>. Barème : 0 erreur = 1 pt · 1 erreur = 0,5 · 2 erreurs = 0,2 · plus = 0. La correction cite ton cours.</p><div class="qhome">`;
    h+=DCH().map(c=>{const n=dqs(c).length,ids=[...Array(n).keys()].map(i=>qid(c,i)),done=ids.filter(id=>st.qcm[id]).length,pts=ids.reduce((a,id)=>a+(st.qcm[id]?st.qcm[id].s:0),0),wr=ids.filter(id=>st.qcm[id]&&st.qcm[id].s<1).length;
      return `<div class="qc${n?'':' na'}"><div class="tt"><b>${CHAP[c].n}</b><small>${n?`${done}/${n} faites${done?` · moyenne ${fmtPts(Math.round(pts/done*100)/100)} / 1`:''}`:'Cours pas encore dans le dossier'}</small>${n?`<div class="bar"><i style="width:${Math.round(done/n*100)}%"></i></div>`:''}</div>
      ${n?`<div class="go"><button data-qstart="${c}">${done?'Continuer':'Commencer'}</button>${wr?`<button class="alt" data-qstart="${c}|w">Ratées (${wr})</button>`:''}</div>`:''}</div>`}).join('')+`</div>`;
  }else{
    const tot=Object.keys(st.srs).filter(srsItem).length,tm=Object.keys(st.srs).filter(id=>st.srs[id].due===addDays(todayKey(),1)&&srsItem(id)).length;
    h+=`<div class="ancbig"><div class="n">${due}</div><p>${due?`élément${due>1?'s':''} à ancrer aujourd'hui<br>(flashcards et QCM mélangés)`:tot?'Rien à revoir aujourd\'hui, bravo !':'Fais des flashcards ou des QCM de dermato : ils reviendront ici au bon moment.'}</p>${due?'<button class="btn" data-anc>Lancer les ancrages</button>':''}</div>
    <p class="hint" style="margin:0">${tot} élément${tot>1?'s':''} suivi${tot>1?'s':''} · ${tm} demain. Réussi : revient dans 2, 4, 7, 14 puis 30 jours. Raté : revient demain.</p>`;
  }
  $('v-qcm').innerHTML=h;
}
function qSession(){
  const id=qs.list[qs.i];
  if(!id)return qEnd();
  const it=srsItem(id),top=`<div class="qtop"><button class="back" data-qquit>← Quitter</button><span>${qs.i+1} / ${qs.list.length}</span></div>`;
  if(it.t==='c'){
    const c=it.card;
    return top+`${cardHTML(c,it.c)}<div class="ans"><button class="no" data-arate="1">À revoir</button><button class="ok" data-arate="2">Je savais</button></div>`;
  }
  const q=it.q,corr=qs.phase==='corr';
  const errs=q.p.reduce((a,p,k)=>a+((!!qs.sel[k])!==p[1]?1:0),0),sc=qScore(errs);
  let h=top+`<div class="qq"><div class="qm">${CHAP[it.c].n}</div><div class="qt">${fmt(q.q)}</div><div class="qhint">${corr?'Correction':'Coche les propositions vraies'}</div>`;
  h+=q.p.map((p,k)=>{
    const sel=!!qs.sel[k];
    if(!corr)return `<button class="qp${sel?' sel':''}" data-qp="${k}"><span class="bx">✓</span><span class="tx">${fmt(p[0])}</span></button>`;
    const right=sel===p[1];
    return `<div class="qp ${right?'ok':'bad'}"><span class="bx" style="${sel?'background:'+(right?'#3d9b6a':'#d4545a')+';border-color:transparent;color:#fff':''}">${sel?'✓':''}</span><span class="tx">${fmt(p[0])}<span class="yo ${p[1]?'v':'f'}">${p[1]?'VRAI':'FAUX'}</span><span class="vf"><b>${right?'Bien vu':'Erreur'}</b> · ${fmt(p[2])}</span></span></div>`}).join('');
  if(corr){
    const cls=sc===1?'s1':sc===.5?'s5':sc===.2?'s2':'s0';
    h+=`<div class="qscore ${cls}"><span>${errs===0?'Aucune erreur':errs+' erreur'+(errs>1?'s':'')}</span><span>${fmtPts(sc)} pt</span></div><button class="btn" data-qnext>${qs.i+1>=qs.list.length?'Voir le bilan':'Question suivante'}</button>`;
  }else h+=`<button class="btn" data-qval>Valider</button>`;
  return h+`</div>`;
}
function qEnd(){
  const r=qs.res,n=r.length,tot=r.reduce((a,x)=>a+x.s,0),wr=r.filter(x=>x.s<1);
  return `<div class="fin"><b>Bilan</b><p>${fmtPts(Math.round(tot*100)/100)} / ${n} point${n>1?'s':''}${n?` · ${Math.round(tot/n*100)} %`:''}</p>
   ${wr.length?`<div class="qlist">${wr.slice(0,12).map(x=>{const it=srsItem(x.id);return it&&it.t==='q'?`<div><span>${esc(it.q.q.slice(0,70))}${it.q.q.length>70?'…':''}</span><b>${fmtPts(x.s)}</b></div>`:''}).join('')}</div>`:'<p>Sans faute !</p>'}
   <div class="btns">${wr.length&&qs.mode==='chap'?'<button class="btn" data-qredo>Refaire les ratées</button>':''}${qs.mode==='anc'&&srsDue().length?'<button class="btn" data-anc>Continuer les ancrages</button>':''}<button class="btn alt" data-qquit>Terminer</button></div></div>`;
}
document.addEventListener('click',e=>{
  const t=e.target.closest.bind(e.target);
  const qt=t('[data-qtab]');if(qt){qTab=qt.dataset.qtab;renderQcm();return}
  const st0=t('[data-qstart]');
  if(st0){const [c,w]=st0.dataset.qstart.split('|');const l=qOrder(c,!!w);if(!l.length)return;qs={mode:'chap',list:l,i:0,sel:[],phase:'ask',res:[]};renderQcm();window.scrollTo(0,0);return}
  if(t('[data-anc]')){const l=srsDue().sort(()=>Math.random()-.5).slice(0,25);if(!l.length)return;qTab='anc';qs={mode:'anc',list:l,i:0,sel:[],phase:'ask',res:[]};renderQcm();window.scrollTo(0,0);return}
  if(t('[data-qquit]')){qs=null;renderQcm();badge();return}
  const qp=t('[data-qp]');if(qp&&qs){const k=+qp.dataset.qp;qs.sel[k]=!qs.sel[k];renderQcm();return}
  if(t('[data-qval]')&&qs){
    const id=qs.list[qs.i],q=srsItem(id).q;const errs=q.p.reduce((a,p,k)=>a+((!!qs.sel[k])!==p[1]?1:0),0),s=qScore(errs);
    const old=st.qcm[id];st.qcm[id]={e:errs,s,n:(old?old.n:0)+1,t:todayKey()};srsSet(id,errs<=1);save();
    qs.res.push({id,s,errs});qs.phase='corr';buzz();renderQcm();if(s===1)burst(document.querySelector('.qscore'),'#f4bf3f');return}
  if(t('[data-qnext]')&&qs){qs.i++;qs.sel=[];qs.phase='ask';renderQcm();window.scrollTo(0,0);return}
  const ar=t('[data-arate]');
  if(ar&&qs){const id=qs.list[qs.i],v=+ar.dataset.arate;srsSet(id,v===2);save();qs.res.push({id,s:v===2?1:0,errs:v===2?0:1});if(v===2){buzz();burst(ar,'#f4bf3f')}qs.i++;qs.sel=[];qs.phase='ask';renderQcm();window.scrollTo(0,0);return}
  if(t('[data-qredo]')&&qs){const l=qs.res.filter(x=>x.s<1).map(x=>x.id);qs={mode:'chap',list:l,i:0,sel:[],phase:'ask',res:[]};renderQcm();window.scrollTo(0,0);return}
});

/* =================== Navigation =================== */
const R={'v-grind':renderGrindTab,'v-items':renderItems,'v-qcm':()=>renderQcm(),'v-flash':()=>renderFlash()};
let view='v-grind';try{view=localStorage.getItem('ayman.view')||view}catch(e){}
function badge(){
  const q=document.querySelector('[data-go="v-qcm"]');if(!q)return;
  let y=q.querySelector('.badge2');const d=srsDue().length;
  if(!d){if(y)y.remove();return}
  if(!y){y=document.createElement('span');y.className='badge2';q.appendChild(y)}
  y.textContent=d>99?'99+':d;
}
function show(v){
  if(v!=='v-qcm')qs=null;
  view=v;
  document.querySelectorAll('main.wrap').forEach(m=>m.hidden=m.id!==v);
  document.querySelectorAll('[data-go]').forEach(b=>b.classList.toggle('on',b.dataset.go===v));
  try{localStorage.setItem('ayman.view',v)}catch(e){}
  R[v]();badge();window.scrollTo(0,0);
}
document.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>show(b.dataset.go));

document.addEventListener('click',e=>{
  const t=e.target,c=s=>t.closest(s);
  const gs=c('[data-gsub]');if(gs){gsub=gs.dataset.gsub;renderGrindTab();return}
  const pt=c('[data-ptask]');if(pt){const id=pt.dataset.ptask,was=unitDone(id);setUnit(id,!was);renderGrindTab();if(!was){buzz();burst(document.querySelector(`[data-ptask="${id}"] .ck`),COL[CHAP[unitById(id).c].s])}return}
  const pd=c('[data-pday]');if(pd){psel=pd.dataset.pday;renderGrindTab();return}
  if(c('[data-replan]')){makePlan();renderGrindTab();return}
  const tu=c('[data-u]');if(tu){const id=tu.dataset.u,was=unitDone(id);setUnit(id,!was);renderItems();if(!was){buzz();burst(tu,COL[CHAP[unitById(id).c].s])}return}
  const fl=c('[data-filt]');if(fl){iFilter=fl.dataset.filt;renderItems();return}
  const gn=c('[data-gn]');
  if(gn&&!gn.disabled){const [k,x]=gn.dataset.gn.split('|');gd[k]=gd[k]||{};gd[k][x]=!gd[k][x];if(!gd[k][x])delete gd[k][x];if(!Object.keys(gd[k]).length)delete gd[k];store(GKEY,gd);renderGrindTab();return}
  const gw=c('[data-gw]');if(gw){gweek.setDate(gweek.getDate()+7*(+gw.dataset.gw));renderGrindTab();return}
  // Flashcards
  const fs=c('[data-fs]');if(fs){fSubj=fs.dataset.fs;fChap=null;adding=false;renderFlash();return}
  const fc=c('[data-fc]');if(fc){fChap=fc.dataset.fc;adding=false;buildDeck(true);if(!deck.length)buildDeck(false);renderFlash();return}
  if(c('[data-addtoggle]')){adding=!adding;renderFlash();if(adding)$('nq').focus();return}
  const dl=c('[data-del]');if(dl){const id=dl.dataset.del,k=id.split('#u')[1];st.mine[fChap]=(st.mine[fChap]||[]).filter(x=>x.k!==k);delete st.cards[id];save();deck=deck.filter(x=>x!==id);renderFlash();return}
  const cd=c('[data-card]');if(cd){cd.classList.toggle('flip');return}
  const rt=c('[data-rate]');
  if(rt){const v=+rt.dataset.rate;const had=deck[di] in st.cards;hist.push({id:deck[di],had,prev:st.cards[deck[di]]});st.cards[deck[di]]=v;srsSet(deck[di],v===2);save();if(v===2){buzz();burst(rt,'#f4bf3f')}di++;renderFlash();return}
  if(c('[data-back]')){const h=hist.pop();if(h){if(h.had)st.cards[h.id]=h.prev;else delete st.cards[h.id];save();di=Math.max(0,di-1);deck[di]=h.id;renderFlash()}return}
  const rs=c('[data-restart]');if(rs){buildDeck(rs.dataset.restart==='rev');renderFlash();return}
});
document.addEventListener('submit',e=>{
  if(e.target.id!=='addf')return;e.preventDefault();
  const q=$('nq').value.trim(),a=$('na').value.trim();if(!q||!a)return;
  (st.mine[fChap]=st.mine[fChap]||[]).push({k:Date.now().toString(36),q,a});save();adding=false;buzz();
  const id=`${fChap}#u${st.mine[fChap][st.mine[fChap].length-1].k}`;deck=[id,...deck.slice(di).filter(x=>x!==id)];di=0;renderFlash();
  burst(document.querySelector('[data-card]'),'#f4bf3f');
});
document.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches('[data-ptask]')){e.preventDefault();e.target.click()}});
document.addEventListener('input',e=>{});

// Le planning se rafraîchit quand on revient sur l'app un autre jour
let lastDay=todayKey();
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&todayKey()!==lastDay){lastDay=todayKey();gweek=monday(today());psel=null;show(view)}});

window.__ready=true;
ensurePlan();
buildDeck(true);
show(view);
if('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(()=>{});
