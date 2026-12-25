// The result cards: three paths, why, what stands in the way, one next step; opinion, comparison, details panel, links.
// Classic script: it shares the global scope of index.html (state, t, tt, tx, esc, optLabel…). The server sends codes
// (src/engine/fit.ts), this file turns them into sentences. Every data string goes through esc().
const FIRST=3;
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const feedbackOf=id=>Store.read().careers[id]?.s;
const isAside=id=>['rejected','known'].includes(feedbackOf(id));
const pageOf=id=>own(careerPages,id)?`/metiers/${encodeURIComponent(careerPages[id])}`:null;
const tk=(key,id)=>esc(tx(t(key)[id]));
const lbl=(set,id)=>tx(optLabel(set,id,[]));
const low=s=>{s=String(s);return/^[A-ZÉÈÀÊ][a-zéèêàôîûç']/.test(s)?s[0].toLowerCase()+s.slice(1):s;};
const careerTitle=id=>tx(content?.careers?.find(c=>c.id===id)?.title||shownSnap()?.careers?.find(c=>c.id===id)?.title||'');

function whyText(code){
  const[k,v,w]=String(code).split(':');
  if(k==='cat')return t(w==='3'?'whyCatCore':'whyCat',low(tx(catInfo(v).label)));
  if(k==='skill')return t('whySkill',v.split('+').map(id=>low(lbl('know',id))).join(', '));
  if(k==='goal')return t('whyGoal',low(lbl('goals',v)));
  if(k==='field')return t('whyField');
  if(k==='style')return t('whyStyle',low(lbl('workstyle',v)));
  return t('whyRisk');
}
const WHY_MAX=3;
/** A reason every card gives says nothing about any of them: it is said once above, each card keeps its own. */
const sharedWhy=js=>js.length<2?[]:js[0].fit.why.filter(c=>js.every(j=>j.fit.why.includes(c)));
/** One requirement as a sentence. */
function reqText(r){
  const label=r.label&&(r.label[LANG]||r.label.fr);
  if(r.kind==='exp')return r.ok?t('rExpOk'):t('rExp',r.years)+(r.mixed?t('rMixed'):'');
  if(r.kind==='team')return t('rTeam');
  if(r.kind==='degree')return t(r.degree==='phd'?'rPhd':'rMaster');
  if(r.kind==='credential')return t(r.always?'rCred':r.title?'rCredTitle':'rCredSome',tx(label),r.legal);
  if(r.kind==='field')return t(r.ok?'rFieldOk':'rFieldNo');
  if(r.kind==='specialty')return t('rSpec',r.ids.map(id=>low(lbl('spec',id))).join(t('or')));
  if(r.kind==='skills')return r.ok===null?t('rSkillsNo'):r.missing.length?t(r.ok?'rSkillsAlmost':'rSkills',r.missing.map(id=>low(lbl('know',id))).join(', ')):t('rSkillsOk');
  return t('rFrench');
}
const LIMITS={remote:'limRemote',risk:'limRisk',style:'limStyle',region:'limRegion',mixed:'limMixed',ads:'limAds'};
function limitText(f){
  if(own(LIMITS,f.limit))return t(LIMITS[f.limit]);
  const r=f.requirements.find(x=>x.kind===f.limit&&x.ok===false)||f.requirements.find(x=>x.kind===f.limit&&x.ok===null)||f.requirements.find(x=>x.kind===f.limit);
  return r?reqText(r):t('limAds');
}
function nextHTML(j){
  const[k,v]=String(j.fit.next).split(':'),page=pageOf(j.id);
  const link=(href,text)=>href?`<a class="btn btn-sm" href="${esc(href)}">${esc(text)}</a>`:`<span>${esc(text)}</span>`;
  if(k==='offer')return link('/offre',t('nOffer'));
  if(k==='answer')return state.deleteToken?`<button type="button" class="btn btn-sm" data-refine>${tt('nAnswer')}</button>`:link(page,t('nCheck'));
  if(k==='skill')return link(page,t('nSkill',low(lbl('know',v))));
  if(k==='career')return link(pageOf(v),t('nCareer',careerTitle(v)));
  return link(page,t(k==='firstjob'?'nFirst':'nCheck'));
}
const reqHTML=r=>`<li class="rq ${r.ok===true?'ok':r.ok===false?'no':'q'}"><span aria-hidden="true">${r.ok===true?'✓':r.ok===false?'✗':'?'}</span>${esc(reqText(r))}</li>`;
function detailHTML(j){
  const f=j.fit,plus=j.skills?.missing||[];
  return`<p class="fit-sw">${tk('statusWhy',f.status)}</p>
  ${f.requirements.length?`<p class="jb-lbl">${tt('reqH')}</p><ul class="rqs">${f.requirements.map(reqHTML).join('')}</ul><p class="fit-n">${tt('reqNote')}</p>`:''}
  ${j.skills?.have?.length?`<p class="jb-lbl">${tt('skHave')}</p><p>${j.skills.have.map(knowName).join(', ')}</p>`:''}
  ${plus.length?`<p class="jb-lbl">${tt('skMiss')}</p><p>${plus.map(knowName).join(', ')}</p>`:''}
  <p>${esc(tx(j.description))}</p>`;
}
function feedbackHTML(j){
  const cur=feedbackOf(j.id);
  return`<div class="fb" role="group" aria-label="${tt('fbH')}">${['fits','explore','known','rejected'].map(k=>`<button type="button" class="fb-b" data-fb="${k}" data-id="${esc(j.id)}" data-focus="fb-${k}-${esc(j.id)}" aria-pressed="${cur===k}">${tk('fb',k)}</button>`).join('')}</div>`;
}
function fitCardHTML(j,n,shared){
  const f=j.fit,why=f.why.filter(c=>!shared.includes(c)).slice(0,WHY_MAX),task=f.task&&(f.task[LANG]||f.task.fr),page=pageOf(j.id),target=planTarget()===j.id;
  return`<article class="fit st-${f.status}" aria-labelledby="ft-${n}">
    <p class="fit-tags"><span class="st">${tk('status',f.status)}</span><span class="in">${tk('interest',f.interest)}</span></p>
    <h2 class="fit-t" id="ft-${n}">${page?`<a href="${esc(page)}">${esc(tx(j.title))}</a>`:esc(tx(j.title))}</h2>
    <p class="fit-e">${esc(tx(sectorLabel(j.sector)))}<br>${tk('effort',f.effort)}</p>
    ${task?`<h3>${tt('taskH')}</h3><p class="fit-lim">${esc(tx(task))}</p>`:''}
    ${why.length?`<h3>${tt('whyH')}</h3><ul class="fit-why">${why.map(c=>`<li>${esc(whyText(c))}</li>`).join('')}</ul>`:''}
    <h3>${tt('limitH')}</h3><p class="fit-lim">${esc(limitText(f))}</p>
    <h3>${tt('nextH')}</h3><p class="fit-next">${nextHTML(j)}</p>
    <details><summary>${tt('detail')}</summary>${detailHTML(j)}</details>
    ${target?`<p class="fit-aim on">✓ ${tt('aimed')}</p>`:`<button type="button" class="link-btn fit-aim" data-aim="${esc(j.id)}">${tt('aim')}</button>`}
    ${feedbackHTML(j)}
  </article>`;
}
/** Paths beyond the first three: one line each, with the reason they rank lower. */
function fitRowHTML(j,i){
  const f=j.fit,page=pageOf(j.id);
  return`<article class="career">
    <button type="button" class="career-head" aria-expanded="false" aria-controls="jb-${i}" data-tog="jb-${i}">
      <span class="career-main"><span class="career-t">${esc(tx(j.title))}</span>${f.lower?`<span class="career-m">${tt('lowerH')} ${tk('lower',f.lower)}</span>`:`<span class="career-m">${esc(tx(sectorLabel(j.sector)))}</span>`}</span>
      <span class="st st-${f.status}">${tk('status',f.status)}</span><span class="chv" aria-hidden="true"></span></button>
    <div class="jb" id="jb-${i}" hidden><p class="fit-lim"><strong>${tt('limitH')} :</strong> ${esc(limitText(f))}</p>${detailHTML(j)}
      ${page?`<p class="jb-page"><a href="${esc(page)}">${tt('seePage')} →</a></p>`:''}<button type="button" class="link-btn" data-aim="${esc(j.id)}">${tt('aim')}</button>${feedbackHTML(j)}</div>
  </article>`;
}
const splitCareers=all=>{const kept=all.filter(j=>!isAside(j.id));return{first:kept.slice(0,FIRST),rest:kept.slice(FIRST),aside:all.filter(j=>isAside(j.id))};};
function compareHTML(js){
  const miss=j=>(j.fit.requirements.find(r=>r.kind==='skills')?.missing||[]).map(knowName).join(', ')||tt('cmpNone');
  const row=(k,f)=>`<tr><th scope="row">${tt(k)}</th>${js.map(j=>`<td>${f(j)}</td>`).join('')}</tr>`;
  return`<div class="cmp-w" tabindex="0" role="region" aria-label="${tt('cmpH')}"><table class="cmp"><thead><tr><td></td>${js.map(j=>`<th scope="col">${esc(tx(j.title))}</th>`).join('')}</tr></thead><tbody>
  ${row('cmpInterest',j=>tk('interest',j.fit.interest))}${row('cmpStatus',j=>tk('status',j.fit.status))}${row('cmpEffort',j=>esc(tx(t('effort')[j.fit.effort]).replace(/^.*?:\s*/,'')))}
  ${row('cmpMiss',miss)}${row('limitH',j=>esc(limitText(j.fit)))}</tbody></table></div>`;
}
function pathsHTML(all){
  const{first,aside}=splitCareers(all),shared=sharedWhy(first);
  return`${shared.length?`<p class="fit-shared"><strong>${tt('sharedH')}</strong> ${shared.slice(0,WHY_MAX).map(c=>esc(whyText(c))).join('. ')}.</p>`:''}<div class="fits n${first.length}">${first.map((j,n)=>fitCardHTML(j,n,shared)).join('')}</div>
  <p class="fb-msg" id="fb-msg" role="status">${state.fbMsg?tk('fbSaved',state.fbMsg):''}</p>
  ${aside.length?`<p class="aside"><strong>${tt('fbAside')} :</strong> ${aside.map(j=>`${esc(tx(j.title))} <button type="button" class="link-btn" data-undo="${esc(j.id)}">${tt('undo')}<span class="sr-only"> ${esc(tx(j.title))}</span></button>`).join(' ')}</p>`:''}
  ${first.length>1?`<button type="button" class="btn btn-ghost btn-sm" id="cmp-btn" aria-expanded="${!!state.cmpOpen}" aria-controls="cmp">${tt(state.cmpOpen?'cmpHide':'cmpShow')}</button><div id="cmp"${state.cmpOpen?'':' hidden'}>${compareHTML(first)}</div>`:''}`;
}
function setFeedback(id,s){
  const st=Store.read(),j=shownSnap().careers.find(c=>c.id===id),careers={...st.careers};
  if(!s||careers[id]?.s===s){delete careers[id];state.fbMsg='';}
  else{
    careers[id]={s,t:j.title,...(own(careerPages,id)?{slug:careerPages[id]}:{}),m:(j.skills?.missing||j.asks||[])};
    state.fbMsg=s;if(s!=='explore')ev(s);
  }
  Store.write({careers});render();
}

// ── DETAILS PANEL ── optional questions asked after a first result; the server computes the same result again.
const REFINE=['exp','lead','prep','french','mobility','creds','spec'];
function refineItems(id,careers){
  const items=opts(id,[]);
  if(id!=='spec')return items;
  // only the specialities that one of the careers shown asks for
  const asked=new Set(careers.flatMap(j=>(j.fit?.requirements||[]).filter(r=>r.kind==='specialty').flatMap(r=>r.ids)));
  return asked.size?items.filter(o=>asked.has(o.id)||o.id==='none'):[];
}
function refineHTML(careers){
  if(!state.deleteToken||!content)return'';
  const a=state.answers||{};
  const field=id=>{
    const items=refineItems(id,careers);if(!items.length||(id==='french'&&a.location!=='FR'))return'';
    const multi=id==='creds'||id==='spec',cur=[].concat(a[id]||[]);
    return`<fieldset class="rf"><legend>${esc(tx(qText(id,'p')))}</legend>${items.map(o=>`<label><input type="${multi?'checkbox':'radio'}" name="rf-${id}" value="${esc(o.id)}"${cur.includes(o.id)?' checked':''}><span>${esc(o.l)}</span></label>`).join('')}</fieldset>`;};
  return`<details class="refine" id="refine"${state.refineOpen?' open':''}><summary>${tt('refH')}</summary><p class="map-sub">${tt('refSub')}</p>
  <form id="refine-form">${REFINE.map(field).join('')}<button class="btn" type="submit" id="refine-btn">${tt('refBtn')}</button></form></details>
  <p class="fb-msg" id="refine-msg" role="status">${esc(state.refineMsg||'')}</p>`;
}
const topKey=r=>(r?.careers||[]).slice(0,FIRST).map(c=>`${c.id}:${c.fit?.status}`);
async function submitRefine(e){
  e.preventDefault();
  const form=e.target,btn=document.getElementById('refine-btn'),msg=document.getElementById('refine-msg');
  const a={...state.answers};
  REFINE.forEach(id=>{
    let v=[...form.querySelectorAll(`[name="rf-${id}"]:checked`)].map(x=>x.value);if(!form.querySelector(`[name="rf-${id}"]`))return;
    if(v.length>1)v=v.filter(x=>x!=='none');
    if(!v.length)delete a[id];else a[id]=id==='creds'||id==='spec'?v:v[0];
  });
  btn.disabled=true;btn.textContent=t('refBusy');msg.textContent='';
  const before=topKey(state.result);
  const r=await api('POST','/api/owner',{key:state.deleteToken,action:'refine',lang:LANG,answers:a},30000);
  if(r.status===200&&r.data?.result){
    takeResult(r.data);state.answers=a;state.refineOpen=false;
    const after=topKey(r.data.result);state.refineMsg=t('refDone',after.filter(k=>!before.includes(k)).length);
    ev('refine');render();document.getElementById('refine-msg')?.scrollIntoView({block:'center'});return;
  }
  btn.disabled=false;btn.textContent=t('refBtn');msg.textContent=t(r.status===400?'refOld':'refFail');
}

// ── RESULT OF THE SERVER, OWNER LINK ─────────────────────
function takeResult(d){
  state.result=d.result;if(typeof d.public_token==='string')state.publicToken=d.public_token;
  state.texts={};state.analysis=null;state.analysisSource='template';state.aiMsg='';
  if(isAnalysis(d.analysis)){state.analysis=d.analysis;state.analysisSource=d.analysis_source==='ai'?'ai':'template';}
  state.aiAvailable=d.ai_available===true;keepTexts(d);
}
/** Kept in this browser so that a refresh or another visit does not lose the result. */
function rememberResult(){
  if(!state.deleteToken||!state.result)return;
  Store.write({key:state.deleteToken,first:state.result.careers?.[0]?.title,date:Store.read().key===state.deleteToken?Store.read().date:new Date().toISOString().slice(0,10)});
}
async function openOwner(key,refine){
  if(!isResultToken(key)){state.view='missing';render();return;}
  state.view='fetching';render();
  const target=Store.read().key===key?Store.read().target:undefined;
  const[r]=await Promise.all([api('POST','/api/owner',{key,action:'open',lang:LANG,...(target?{target}:{})}),loadContent()]);
  if(r.status===200&&r.data?.result){
    const again=Store.read();if(again.key===key&&again.date!==new Date().toISOString().slice(0,10))ev('return');
    state.view=null;state.deleteToken=key;state.answers=r.data.answers;state.target=target||null;state.step=RESULT_STEP;state.refineOpen=!!refine;
    restoreAnswers(r.data.answers);takeResult(r.data);rememberResult();
  }else{
    state.view=r.status===404?'missing':'loadError';
    if(r.status===404&&Store.read().key===key)Store.write({key:null,first:null,date:null,target:null});
  }
  render();
  if(refine)document.getElementById('refine')?.scrollIntoView({block:'start'});
}
function restoreAnswers(a){
  const loc=Object.entries(LOC_CODES).find(([,c])=>c===a.location);
  Object.assign(state,{location:loc?loc[0]:'other',country:loc?null:a.location,edu:a.edu,timeline:a.timeline||null,field:a.field,know:new Set(a.know||[]),exp:a.exp||null,goals:new Set(a.goals),cats:new Set(a.cats),values:new Set(a.values),workstyle:a.workstyle,risk:a.risk});
}
const ownerLink=()=>`${location.origin}/#k=${state.deleteToken}`;
function linkBoxHTML(){
  if(!state.publicToken)return'';
  const mine=!!state.deleteToken;
  return`<section class="linkbox" aria-labelledby="linkbox-h">
    <h2 class="linkbox-lbl" id="linkbox-h">${tt(mine?'own':'readH')}</h2>
    ${mine?`<p>${tt('ownKept')} ${tt('ownWarn')}</p>
    <div class="linkbox-row"><button type="button" class="btn btn-sm" id="own-copy">${tt('ownCopy')}</button><a class="btn btn-ghost btn-sm" href="/suivi">${tt('track')}</a><button type="button" class="btn btn-ghost btn-sm" id="forget-btn">${tt('forget')}</button><button type="button" class="btn btn-ghost btn-sm danger-btn" id="delete-btn">${tt('del')}</button></div>
    <h3 class="linkbox-lbl read">${tt('readH')}</h3>`:''}
    <div class="linkbox-row"><code id="private-link">${esc(privateLink())}</code><button type="button" class="btn btn-ghost btn-sm" id="copy-btn">${tt('copy')}</button>${mine?`<button type="button" class="btn btn-ghost btn-sm" id="relink-btn">${tt('relink')}</button>`:''}</div>
    <p>${tt('readNote')} ${tt('keepNote')}</p><p id="link-msg" role="status"></p>
  </section>`;
}
/** Forgets the ticks of every plan of this result; returns them as [what follows the token in the key, value]. */
function clearPlans(){
  const p='plan:'+String(state.publicToken||'').slice(0,8),out=[];
  try{Object.keys(localStorage).filter(k=>k.startsWith(p)).forEach(k=>{out.push([k.slice(p.length),localStorage.getItem(k)]);localStorage.removeItem(k);});}catch{}
  return out;
}
async function relink(){
  const msg=document.getElementById('link-msg'),r=await api('POST','/api/owner',{key:state.deleteToken,action:'relink'});
  if(r.status===200&&isResultToken(r.data?.public_token)){
    // the ticks of the plan are filed under the start of the old link
    const kept=clearPlans();state.publicToken=r.data.public_token;
    try{kept.forEach(([rest,v])=>localStorage.setItem('plan:'+state.publicToken.slice(0,8)+rest,v));}catch{}
    document.getElementById('private-link').textContent=privateLink();msg.textContent=t('relinked');
  }else msg.textContent=t('relinkFail');
}
function forgetResult(){
  if(!confirm(t('confirmForget')))return;
  Store.write({key:null,first:null,date:null,target:null});state.deleteToken=null;render();
  const m=document.getElementById('link-msg');if(m)m.textContent=t('forgotten');
}
async function deleteMyResult(){
  if(!state.deleteToken||!confirm(t('confirmDelete')))return;
  const btn=document.getElementById('delete-btn');if(btn){btn.disabled=true;btn.textContent=t('deleting');}
  const r=await api('POST','/api/owner',{key:state.deleteToken,action:'delete'});
  if(r.status===200||r.status===404){ // 404: already deleted
    clearPlans();
    if(Store.read().key===state.deleteToken)Store.write({key:null,first:null,date:null,target:null,plan:null});
    clearResultParam();state=freshState();state.view='deleted';render();return;
  }
  if(btn){btn.disabled=false;btn.textContent=t('del');}
  document.getElementById('link-msg').textContent=t('deleteFail');
}

// ── PLAN FOR ONE CAREER ──────────────────────────────────
const planTarget=()=>state.target||shownSnap()?.careers?.[0]?.id;
async function aimAt(id){
  const mine=!!state.deleteToken;
  const r=mine?await api('POST','/api/owner',{key:state.deleteToken,action:'open',lang:LANG,target:id}):await api('GET',`/api/results/${encodeURIComponent(state.publicToken)}?lang=${LANG}&target=${encodeURIComponent(id)}`);
  if(r.status!==200){const m=document.getElementById('plan-msg');if(m)m.textContent=t('planFail');return;}
  state.target=id;state.texts={};keepTexts(r.data);if(mine)Store.write({target:id});
  render();document.getElementById('aim-sel')?.focus({preventScroll:true});document.getElementById('roadmap-box')?.scrollIntoView({behavior:reduceMotion()?'auto':'smooth',block:'start'});
}
function planHeadHTML(careers){
  const cur=planTarget();
  return`<label class="aim"><span>${tt('planFor')}</span><select id="aim-sel">${careers.map(j=>`<option value="${esc(j.id)}"${j.id===cur?' selected':''}>${esc(tx(j.title))}</option>`).join('')}</select></label><p id="plan-msg" role="status"></p>`;
}

document.addEventListener('click',e=>{
  const b=e.target instanceof Element?e.target.closest('button'):null;if(!b)return;
  if(b.dataset.fb)setFeedback(b.dataset.id,b.dataset.fb);
  else if(b.dataset.undo)setFeedback(b.dataset.undo,null);
  else if(b.dataset.aim)aimAt(b.dataset.aim);
  else if(b.dataset.refine!==undefined){const d=document.getElementById('refine');if(d){d.open=true;d.scrollIntoView({block:'start'});d.querySelector('input')?.focus({preventScroll:true});}}
  else if(b.id==='cmp-btn'){state.cmpOpen=!state.cmpOpen;if(state.cmpOpen)ev('compare');render();document.getElementById('cmp-btn')?.focus({preventScroll:true});}
  else if(b.dataset.useful){ev(b.dataset.useful==='yes'?'useful_yes':'useful_no');state.useful=true;document.getElementById('useful').textContent=t('useThanks');}
  else if(b.id==='own-copy')navigator.clipboard.writeText(ownerLink()).then(()=>{b.textContent=t('copied');setTimeout(()=>{b.textContent=t('ownCopy');},2000);},()=>{const m=document.getElementById('link-msg');m.textContent=ownerLink();getSelection().selectAllChildren(m);});
  else if(b.id==='relink-btn')relink();
  else if(b.id==='forget-btn')forgetResult();
});
document.addEventListener('submit',e=>{if(e.target?.id==='refine-form')submitRefine(e);});
document.addEventListener('change',e=>{if(e.target?.id==='aim-sel')aimAt(e.target.value);});
