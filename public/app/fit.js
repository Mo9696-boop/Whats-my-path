// The result: one path in full, two alternatives, why, what stands in the way, one next step; opinion, comparison, details panel, links.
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
const colon=()=>LANG==='fr'?'\u00a0:':':';
/** A skill without its examples in brackets, where there is little room. */
const knowShort=id=>lbl('know',id).replace(/\s*\(.*\)$/,'');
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
const WHY_MAX=4;
/** One requirement as a sentence. */
function reqText(r){
  const label=r.label&&(r.label[LANG]||r.label.fr);
  if(r.kind==='exp')return r.ok?t('rExpOk'):t('rExp',r.years)+(r.mixed?t('rMixed'):'');
  if(r.kind==='team')return t('rTeam');
  if(r.kind==='degree')return t('rPhd');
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
  if(r?.kind==='skills'&&r.missing?.length)return t(r.ok?'rSkillsAlmost':'rSkills',r.missing.slice(0,2).map(id=>low(knowShort(id))).join(t('and'))); // the whole list is in the details
  return r?reqText(r):t('limAds');
}
/** What to show as status: missing experience is gained in a first post, not by preparation. */
const statusOf=f=>f.status==='prepare'&&f.requirements.some(r=>r.kind==='exp'&&r.ok===false)?'firstpost':f.status;
/** Beginner ads on Apec for the first post to look for (France only; results saved before 25 December 2026 have no `first`). */
function firstAdsHTML(f){
  if(!f.first?.q||(state.answers?.location&&state.answers.location!=='FR'))return'';
  return`<a href="https://www.apec.fr/candidat/recherche-emploi.html/emploi?q=${encodeURIComponent(f.first.q)}&amp;experience=debutant" target="_blank" rel="noopener">${tt('nAds',f.first.q)}</a>`;
}
function nextHTML(j){
  const[k,v]=String(j.fit.next).split(':'),page=pageOf(j.id);
  const link=(href,text)=>href?`<a href="${esc(href)}">${esc(text)}</a>`:`<span>${esc(text)}</span>`;
  if(k==='offer')return link('/offre',t('nOffer'));
  if(k==='answer')return state.deleteToken?`<button type="button" class="link-btn" data-refine>${tt('nAnswer')}</button>`:link(page,t('nCheck'));
  const ads=firstAdsHTML(j.fit);
  if(k==='career')return link(pageOf(v),t('nCareer',careerTitle(v)))+ads;
  if(k==='firstjob'&&ads)return ads;
  return link(page,t(k==='firstjob'?'nFirst':'nCheck'));
}
const reqHTML=r=>`<li class="rq ${r.ok===true?'ok':r.ok===false?'no':'q'}"><span aria-hidden="true">${r.ok===true?'✓':r.ok===false?'✗':'?'}</span>${esc(reqText(r))}</li>`;
function detailHTML(j){
  const f=j.fit,plus=j.skills?.missing||[];
  return`<p>${tk('statusWhy',statusOf(f))}</p>
  ${f.requirements.length?`<p class="jb-lbl">${tt('reqH')}</p><ul class="rqs">${f.requirements.map(reqHTML).join('')}</ul><p>${tt('reqNote')}</p>`:''}
  ${j.skills?.have?.length?`<p class="jb-lbl">${tt('skHave')}</p><p>${j.skills.have.map(knowName).join(', ')}</p>`:''}
  ${plus.length?`<p class="jb-lbl">${tt('skMiss')}</p><p>${plus.map(knowName).join(', ')}</p>`:''}
  <p>${esc(tx(j.description))}</p>`;
}
function feedbackHTML(j){
  const cur=feedbackOf(j.id);
  return`<div class="fb" role="group" aria-label="${tt('fbH')}">${['fits','explore','known','rejected'].map(k=>`<button type="button" class="fb-b" data-fb="${k}" data-id="${esc(j.id)}" data-focus="fb-${k}-${esc(j.id)}" aria-pressed="${cur===k}">${tk('fb',k)}</button>`).join('')}</div>`;
}
/** The skills of a career as stations: those the reader has, then the ones the ads insist on, then the others. */
function wayOf(j){
  const have=j.skills?.have||[],key=j.fit.requirements.find(r=>r.kind==='skills')?.missing||[],miss=lacks(j);
  return{have,miss:[...miss.filter(id=>key.includes(id)),...miss.filter(id=>!key.includes(id))]};
}
function wayHTML(j){
  const{have,miss}=wayOf(j),n=have.length+miss.length;if(!n)return'';
  return`<div class="way"><p>${j.skills?`<b>${tt('wayHave',have.length,n)}</b> ${miss.length?tt('wayNext',low(knowShort(miss[0]))):tt('wayAll')}`:tt('wayAsk',n)}</p>
    <ol>${[...have,...miss].map((id,i)=>`<li${i<have.length?' class="h"':j.skills&&i===have.length?' class="n"':''}>${esc(knowShort(id))}</li>`).join('')}<li class="end" aria-hidden="true"><span>${esc(tx(j.title))}</span></li></ol></div>`;
}
/** What to do about this career, one page further: closed by default so that the first screen stays simple. */
const ACTS=[['competences','actSkills'],['regions','actRegions'],['entreprises','actEmployers'],['offres','actOffers'],['formations','actTraining']];
function actHTML(j){
  if(!pageOf(j.id))return'';
  const id=encodeURIComponent(j.id);
  return`<details class="fold act"><summary>${tt('actH')}</summary><ul class="act-l">${ACTS.map(([h,k])=>`<li><a href="/explorer?metier=${id}#${h}">${tt(k)}</a></li>`).join('')}<li><a href="/cv">${tt('actCv')}</a></li><li><a href="/entretien?metier=${id}">${tt('actTalk')}</a></li></ul></details>`;
}
/** Nothing within reach among the careers shown: say so, rather than « look at this one first ». */
const allFar=all=>all.length>0&&all.every(j=>j.fit?.status==='longer');
/** The path being looked at: the first one, or the alternative the reader opened. */
function leadHTML(j,first,far){
  const f=j.fit,task=f.task&&(f.task[LANG]||f.task.fr),page=pageOf(j.id),next=nextHTML(j);
  return`<article class="lead" aria-labelledby="lead-t">
    <div class="lead-g"><div>
      <p class="lead-k">${tt(!first?'leadOther':far?'leadFar':'leadFirst')}</p>
      <h2 class="lead-t" id="lead-t">${esc(tx(j.title))}</h2>
      <ul class="lead-f"><li>${tk('status',statusOf(f))}</li><li>${tk('interest',f.interest)}</li></ul>
      ${task?`<p class="lead-task">${esc(tx(task))}</p>`:''}
      <div class="lead-act"><button type="button" class="btn" data-aim="${esc(j.id)}">${tt('seePlan')}</button>${next}${page&&!next.includes(`"${esc(page)}"`)?`<a href="${esc(page)}">${tt('seePage')}</a>`:''}</div>
    </div><div>
      ${f.why.length?`<h3>${tt('whyH')}</h3><ul class="lead-l">${f.why.slice(0,WHY_MAX).map(c=>`<li>${esc(whyText(c))}</li>`).join('')}</ul>`:''}
      <h3>${tt('limitH')}</h3><ul class="lead-l no"><li>${esc(limitText(f))}</li><li>${tk('effort',f.effort)}</li></ul>
    </div></div>
    ${wayHTML(j)}
    ${actHTML(j)}
    ${feedbackHTML(j)}
  </article>`;
}
function altHTML(j){
  const f=j.fit,task=f.task&&(f.task[LANG]||f.task.fr),{have,miss}=wayOf(j),n=have.length+miss.length;
  return`<article class="alt"><h3>${esc(tx(j.title))}</h3><p class="alt-s">${tk('status',statusOf(f))}</p>
    ${task?`<p>${esc(tx(task))}</p>`:''}<p><b>${tt('limitH')}${colon()}</b> ${esc(LANG==='fr'?low(limitText(f)):limitText(f))}</p>
    ${j.skills&&n?`<p class="dotline"><span class="sr-only">${tt('skHead',have.length,n)}</span>${'<i class="h" aria-hidden="true"></i>'.repeat(have.length)}${'<i aria-hidden="true"></i>'.repeat(miss.length)}<span aria-hidden="true">${tt('skHead',have.length,n)}</span></p>`:''}
    <button type="button" class="link-btn go-btn" data-lead="${esc(j.id)}">${tt('look')}<span class="sr-only">${colon()} ${esc(tx(j.title))}</span></button></article>`;
}
/** Paths beyond the first three: one line each, with the reason they rank lower. */
function fitRowHTML(j,i){
  const f=j.fit,page=pageOf(j.id);
  return`<article class="career">
    <button type="button" class="career-head" aria-expanded="false" aria-controls="jb-${i}" data-tog="jb-${i}">
      <span class="career-main"><span class="career-t">${esc(tx(j.title))}</span>${f.lower?`<span class="career-m">${tt('lowerH')} ${tk('lower',f.lower)}</span>`:`<span class="career-m">${esc(tx(sectorLabel(j.sector)))}</span>`}</span>
      <span class="st st-${f.status}">${tk('status',statusOf(f))}</span><span class="chv" aria-hidden="true"></span></button>
    <div class="jb" id="jb-${i}" hidden><p class="fit-lim"><strong>${tt('limitH')}${colon()}</strong> ${esc(limitText(f))}</p>${detailHTML(j)}
      ${page?`<p class="jb-page"><a href="${esc(page)}">${tt('seePage')}</a></p>`:''}<button type="button" class="link-btn" data-aim="${esc(j.id)}">${tt('aim')}</button>${feedbackHTML(j)}</div>
  </article>`;
}
const splitCareers=all=>{const kept=all.filter(j=>!isAside(j.id));return{first:kept.slice(0,FIRST),rest:kept.slice(FIRST),aside:all.filter(j=>isAside(j.id))};};
function compareHTML(js){
  const miss=j=>(j.fit.requirements.find(r=>r.kind==='skills')?.missing||[]).map(knowName).join(', ')||tt('cmpNone');
  const row=(k,f)=>`<tr><th scope="row">${tt(k)}</th>${js.map(j=>`<td>${f(j)}</td>`).join('')}</tr>`;
  return`<div class="cmp-w" tabindex="0" role="region" aria-label="${tt('cmpH')}"><table class="cmp"><thead><tr><td></td>${js.map(j=>`<th scope="col">${esc(tx(j.title))}</th>`).join('')}</tr></thead><tbody>
  ${row('cmpInterest',j=>tk('interest',j.fit.interest))}${row('cmpStatus',j=>tk('status',statusOf(j.fit)))}${row('cmpEffort',j=>esc(tx(t('effort')[j.fit.effort]).replace(/^.*?:\s*/,'')))}
  ${row('cmpMiss',miss)}${row('limitH',j=>esc(limitText(j.fit)))}</tbody></table></div>`;
}
function pathsHTML(all){
  const{first,aside}=splitCareers(all),lead=first.find(j=>j.id===state.lead)||first[0],alts=first.filter(j=>j!==lead),far=allFar(all);
  return`${far?`<p class="notice info" id="far">${tt('farNote')} <button type="button" class="link-btn" data-restart>${tt('restart')}</button></p>`:''}${lead?leadHTML(lead,lead===first[0],far):''}
  <p class="fb-msg" id="fb-msg" role="status">${state.fbMsg?tk('fbSaved',state.fbMsg):''}</p>
  ${aside.length?`<p class="aside"><strong>${tt('fbAside')}${colon()}</strong> ${aside.map(j=>`${esc(tx(j.title))} <button type="button" class="link-btn" data-undo="${esc(j.id)}">${tt('undo')}<span class="sr-only"> ${esc(tx(j.title))}</span></button>`).join(' ')}</p>`:''}
  ${lead?`<details class="fold"><summary>${tt('detail')}</summary>${detailHTML(lead)}</details>`:''}
  ${alts.length?`<section class="alts" aria-labelledby="alt-h"><h2 id="alt-h">${tt('altH',alts.length)}</h2><div class="alts-g">${alts.map(altHTML).join('')}</div>
  <details class="fold" id="cmp"${state.cmpOpen?' open':''}><summary>${tt('cmpShow')}</summary>${compareHTML(first)}</details></section>`:''}
  <div class="now" id="today"></div>`;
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
  return`<details class="fold" id="refine"${state.refineOpen?' open':''}><summary>${tt('refH')}</summary><p>${tt('refSub')}</p>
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
  Store.write({know:state.answers?.know||null,key:state.deleteToken,first:state.result.careers?.[0]?.title,date:Store.read().key===state.deleteToken?Store.read().date:new Date().toISOString().slice(0,10)});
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
  Object.assign(state,{location:loc?loc[0]:'other',country:loc?null:a.location,edu:EDU.some(e=>e.id===a.edu)?a.edu:null,timeline:a.timeline||null,field:a.field,know:new Set(a.know||[]),exp:a.exp||null,goals:new Set(a.goals),cats:new Set(a.cats),values:new Set(a.values),workstyle:a.workstyle,risk:a.risk,follow:{french:a.french,prep:a.prep,spec:a.spec,lead:a.lead}});
}
const ownerLink=()=>`${location.origin}/#k=${state.deleteToken}`;
function linkBoxHTML(){
  if(!state.publicToken)return'';
  const mine=!!state.deleteToken;
  return`<details class="fold linkbox"><summary>${tt(mine?'own':'readH')}</summary>
    ${mine?`<p>${tt('ownKept')} ${tt('ownWarn')}</p>
    <div class="linkbox-row"><button type="button" class="btn btn-sm" id="own-copy">${tt('ownCopy')}</button><a class="btn btn-ghost btn-sm" href="/suivi">${tt('track')}</a><button type="button" class="btn btn-ghost btn-sm" id="forget-btn">${tt('forget')}</button><button type="button" class="btn btn-ghost btn-sm danger-btn" id="delete-btn">${tt('del')}</button></div>
    <h3 class="linkbox-lbl read">${tt('readH')}</h3>`:''}
    <div class="linkbox-row"><code id="private-link">${esc(privateLink())}</code><button type="button" class="btn btn-ghost btn-sm" id="copy-btn">${tt('copy')}</button>${mine?`<button type="button" class="btn btn-ghost btn-sm" id="relink-btn">${tt('relink')}</button>`:''}</div>
    <p>${tt('readNote')} ${tt('keepNote')}</p><p id="link-msg" role="status"></p>
  </details>`;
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
  Store.write({key:null,first:null,date:null,target:null,know:null});state.deleteToken=null;render();
  const m=document.getElementById('link-msg');if(m)m.textContent=t('forgotten');
}
async function deleteMyResult(){
  if(!state.deleteToken||!confirm(t('confirmDelete')))return;
  const btn=document.getElementById('delete-btn');if(btn){btn.disabled=true;btn.textContent=t('deleting');}
  const r=await api('POST','/api/owner',{key:state.deleteToken,action:'delete'});
  if(r.status===200||r.status===404){ // 404: already deleted
    clearPlans();
    if(Store.read().key===state.deleteToken)Store.write({key:null,first:null,date:null,target:null,plan:null,measure:null,know:null});
    clearResultParam();state=freshState();state.view='deleted';render();return;
  }
  if(btn){btn.disabled=false;btn.textContent=t('del');}
  document.getElementById('link-msg').textContent=t('deleteFail');
}

// ── DOES IT HELP? ── one question before the result, the same one after, then /bilan at 90 days. Only counters leave the
// browser (docs/metrics.md); nothing is asked when the browser refuses to be counted.
const LEVEL_NAMES={before:['before_one','before_two','before_three','before_four','before_five'],after:['after_one','after_two','after_three','after_four','after_five']};
function scaleHTML(when,cur){
  return`<div class="scale" role="group" aria-labelledby="sc-${when}"><p class="scale-q" id="sc-${when}">${tt('clarQ')}</p>
    <div class="scale-r"><span>${tt('clarLow')}</span>${[1,2,3,4,5].map(n=>`<button type="button" class="scale-b" data-${when}="${n}" aria-label="${tt('clarN',n)}"${when==='before'?` aria-pressed="${cur===n}"`:''}>${n}</button>`).join('')}<span>${tt('clarHigh')}</span></div></div>`;
}
function afterHTML(){
  const s=Store.read(),m=s.measure||{};
  if(!state.deleteToken||s.key!==state.deleteToken||!canCount())return'';
  return`<section class="after" id="after"><h2>${tt('afterH')}</h2>
    ${m.b&&!m.a?scaleHTML('after'):''}
    ${m.n?'':`<p class="after-n">${tt('newQ')} <button type="button" class="btn btn-ghost btn-sm" data-new="yes">${tt('yes')}</button> <button type="button" class="btn btn-ghost btn-sm" data-new="no">${tt('no')}</button></p>`}
    <p class="after-m" id="after-msg" role="status" tabindex="-1">${m.a||m.n?tt('useThanks'):''}</p>
    <p class="after-r">${tt('remindWhy')} <button type="button" class="link-btn" id="remind-btn">${tt('remindBtn')}</button></p></section>`;
}
function measured(patch){
  Store.write({measure:{...Store.read().measure,...patch}});
  const box=document.getElementById('after');if(box)box.outerHTML=afterHTML();
  document.getElementById('after-msg')?.focus({preventScroll:true});
}
function answerAfter(n){
  const b=Store.read().measure?.b;if(!b||Store.read().measure.a)return;
  ev([LEVEL_NAMES.before[b-1],LEVEL_NAMES.after[n-1],n>b?'clear_up':n<b?'clear_down':'clear_same']);measured({a:n});
}
function answerNew(v){if(Store.read().measure?.n)return;ev(v==='yes'?'new_yes':'new_no');measured({n:v});}
/** Calendar event of one day, 90 days ahead, with an alert at 9 am. It names nobody and holds no link to the result. */
function reminderICS(now){
  const p=n=>String(n).padStart(2,'0'),day=k=>{const d=new Date(now.getFullYear(),now.getMonth(),now.getDate()+k);return`${d.getFullYear()}${p(d.getMonth()+1)}${p(d.getDate())}`;};
  const txt=s=>t(s).replace(/[\\;,]/g,'\\$&'),url=`${location.origin}/bilan`,stamp=now.toISOString().replace(/[-:]|\.\d+/g,'');
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Apres-These//Bilan//FR','BEGIN:VEVENT',`UID:${stamp}-${Math.random().toString(36).slice(2,10)}@apres-these`,`DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${day(90)}`,`DTEND;VALUE=DATE:${day(91)}`,`SUMMARY:${txt('remindT')}`,`DESCRIPTION:${txt('remindD')} ${url}`,`URL:${url}`,'TRANSP:TRANSPARENT',
    'BEGIN:VALARM','ACTION:DISPLAY',`DESCRIPTION:${txt('remindT')}`,'TRIGGER:PT9H','END:VALARM','END:VEVENT','END:VCALENDAR'];
  // lines of 75 bytes at most (RFC 5545), counted large: an accented letter is two bytes
  return lines.map(l=>{const out=[];while(l.length>36){out.push(l.slice(0,36));l=l.slice(36);}out.push(l);return out.join('\r\n ');}).join('\r\n')+'\r\n';
}
function downloadReminder(){
  const a=document.createElement('a'),u=URL.createObjectURL(new Blob([reminderICS(new Date())],{type:'text/calendar;charset=utf-8'}));
  a.href=u;a.download='apres-these-90-jours.ics';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),10000);
  ev('reminder');const m=document.getElementById('after-msg');if(m)m.textContent=t('remindOk');
}

// ── PLAN FOR ONE CAREER ──────────────────────────────────
const planTarget=()=>state.target||shownSnap()?.careers?.[0]?.id;
async function aimAt(id){
  if(id===planTarget()){pushTab('plan');setTab('plan',true);return;}
  const mine=!!state.deleteToken;
  const r=mine?await api('POST','/api/owner',{key:state.deleteToken,action:'open',lang:LANG,target:id}):await api('GET',`/api/results/${encodeURIComponent(state.publicToken)}?lang=${LANG}&target=${encodeURIComponent(id)}`);
  if(r.status!==200){const m=document.getElementById(state.tab==='plan'?'plan-msg':'fb-msg');if(m)m.textContent=t('planFail');return;}
  pushTab('plan');state.target=id;state.texts={};state.plan={week:0,done:null};state.tab='plan';keepTexts(r.data);if(mine)Store.write({target:id});
  render();document.getElementById('aim-sel')?.focus({preventScroll:true});showTabs();
}
function planHeadHTML(careers){
  const cur=planTarget();
  return`<label class="aim"><span>${tt('planFor')}</span><select id="aim-sel">${careers.map(j=>`<option value="${esc(j.id)}"${j.id===cur?' selected':''}>${esc(tx(j.title))}</option>`).join('')}</select></label>${pageOf(cur)?`<p class="plan-act"><a href="/explorer?metier=${encodeURIComponent(cur)}">${tt('planAct')}</a></p>`:''}<p id="plan-msg" role="status"></p>`;
}

document.addEventListener('click',e=>{
  const b=e.target instanceof Element?e.target.closest('button'):null;if(!b)return;
  if(b.dataset.fb)setFeedback(b.dataset.id,b.dataset.fb);
  else if(b.dataset.undo)setFeedback(b.dataset.undo,null);
  else if(b.dataset.aim)aimAt(b.dataset.aim);
  else if(b.dataset.refine!==undefined){const d=document.getElementById('refine');if(d){d.open=true;d.scrollIntoView({block:'start'});d.querySelector('input')?.focus({preventScroll:true});}}
  else if(b.dataset.lead){state.lead=b.dataset.lead;state.fbMsg='';render();document.getElementById('lead-t')?.scrollIntoView({behavior:reduceMotion()?'auto':'smooth',block:'center'});}
  else if(b.dataset.before){state.clarity=+b.dataset.before;document.querySelectorAll('[data-before]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));}
  else if(b.dataset.after)answerAfter(+b.dataset.after);
  else if(b.dataset.new)answerNew(b.dataset.new);
  else if(b.id==='remind-btn')downloadReminder();
  else if(b.id==='own-copy')navigator.clipboard.writeText(ownerLink()).then(()=>{b.textContent=t('copied');setTimeout(()=>{b.textContent=t('ownCopy');},2000);},()=>{const m=document.getElementById('link-msg');m.textContent=ownerLink();getSelection().selectAllChildren(m);});
  else if(b.id==='relink-btn')relink();
  else if(b.id==='forget-btn')forgetResult();
});
document.addEventListener('toggle',e=>{if(e.target?.id==='cmp'&&e.target.open!==!!state.cmpOpen){state.cmpOpen=e.target.open;if(state.cmpOpen)ev('compare');}},true);
document.addEventListener('submit',e=>{if(e.target?.id==='refine-form')submitRefine(e);});
document.addEventListener('change',e=>{if(e.target?.id==='aim-sel')aimAt(e.target.value);});
