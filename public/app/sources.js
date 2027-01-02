// Open services read directly by the visitor's browser: addresses to call and what is kept of each answer. No DOM here.
//   employers    recherche-entreprises.api.gouv.fr, bodacc-datadila.opendatasoft.com
//   training     opendata.caissedesdepots.fr (Mon Compte Formation)
//   publications api.hal.science, pub.orcid.org, api.crossref.org
// A value the service does not give stays null, and the pages say so. Limits and terms: docs/integrations.md.
const Sources=(()=>{
  const WAIT=20000;
  async function get(url){
    const c=new AbortController(),timer=setTimeout(()=>c.abort(),WAIT);
    try{
      const r=await fetch(url,{signal:c.signal,headers:{accept:'application/json'},credentials:'omit',referrerPolicy:'no-referrer'});
      if(!r.ok)throw Object.assign(new Error('http'),{status:r.status});
      return await r.json();
    }finally{clearTimeout(timer);}
  }
  const text=v=>{const s=String(v??'').replace(/<[^>]*>/g,'').replace(/\s+/g,' ').trim();return s&&s!=='-1'?s:null;};
  const web=u=>/^https?:\/\/\S+$/i.test(u||'')?u:null;
  const plain=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  const words=q=>plain(q).toUpperCase().match(/[A-Z0-9]+/g)||[];

  // ── employers ──
  // The register filters on the company, not on its local site: a company still open can have closed its site here years
  // ago. So every result is checked: an open site, in the département asked, with staff. The Bodacc (official gazette)
  // then removes companies in liquidation and flags the other insolvency procedures.
  const PER_PAGE=25,ENOUGH=10,MAX_PAGES=4,TEN_OR_MORE='11,12,21,22,31,32,41,42,51,52,53',ONE_TO_NINE='01,02,03,';
  const SIZES={'01':[1,2],'02':[3,5],'03':[6,9],'11':[10,19],'12':[20,49],'21':[50,99],'22':[100,199],'31':[200,249],'32':[250,499],'41':[500,999],'42':[1000,1999],'51':[2000,4999],'52':[5000,9999],'53':[10000,null]};
  // universities, and the public bodies whose jobs are academic research: this site is about careers outside it
  const ACADEMIC=['7383','7384'],ACADEMIC_SIREN=['180089013','180036048','180070039','180089047','180037020','331596270','330715368'];
  const employersUrl=({codes,dep,small,page})=>'https://recherche-entreprises.api.gouv.fr/search?'+new URLSearchParams({activite_principale:codes.join(','),etat_administratif:'A',...(dep?{departement:dep}:{}),tranche_effectif_salarie:(small?ONE_TO_NINE:'')+TEN_OR_MORE,limite_matching_etablissements:'10',per_page:String(PER_PAGE),page:String(page||1)});
  const open=e=>e&&e.etat_administratif==='A'&&!e.date_fermeture&&e.tranche_effectif_salarie!=='00';
  /** The register masks some names and addresses: « [NON-DIFFUSIBLE] », « [PROTÉGÉ] ». */
  const clear=v=>{const s=text(v);return s&&!/^\[.*\]$/.test(s)?s:null;};
  const staff=e=>SIZES[e.tranche_effectif_salarie]?.[0]||0;
  function employer(r,dep){
    const hq=r.siege||{},siren=/^\d{9}$/.test(r.siren||'')?r.siren:null;
    if(!siren||r.etat_administratif!=='A'||ACADEMIC.includes(r.nature_juridique)||ACADEMIC_SIREN.includes(siren))return null;
    const here=dep?(r.matching_etablissements||[]).filter(open):[hq].filter(open);
    const e=here.find(x=>x.est_siege)||here.sort((a,b)=>!!clear(b.libelle_commune)-!!clear(a.libelle_commune)||staff(b)-staff(a))[0];
    if(!e)return null;
    const away=!!dep&&!e.est_siege;
    return{siren,name:clear(r.nom_raison_sociale)||clear(r.nom_complet),city:clear(e.libelle_commune),postcode:clear(e.code_postal),naf:text(r.activite_principale),
      size:SIZES[r.tranche_effectif_salarie]||null,sizeYear:text(r.annee_tranche_effectif_salarie),
      hq:away?clear(hq.libelle_commune):null,siteSize:away?SIZES[e.tranche_effectif_salarie]||null:null,
      since:text(r.date_creation),notice:null,url:`https://annuaire-entreprises.data.gouv.fr/entreprise/${siren}`};
  }
  const NOTICE_YEARS=5,GONE=/liquidation judiciaire|insuffisance d.actif|plan de cession/i,PERSONAL=/interdiction|faillite personnelle/i;
  function noticesUrl(sirens,today){
    const from=new Date(today);from.setFullYear(from.getFullYear()-NOTICE_YEARS);
    return'https://bodacc-datadila.opendatasoft.com/api/explore/v2.1/catalog/datasets/annonces-commerciales/records?'+new URLSearchParams({where:`familleavis="collective" and dateparution>=date'${from.toISOString().slice(0,10)}' and (${sirens.map(s=>`registre="${s}"`).join(' or ')})`,select:'registre,dateparution,jugement,url_complete',order_by:'dateparution desc',limit:'100'});
  }
  /** Per company: « gone » once a liquidation or a sale of the business was published, otherwise the latest notice. */
  function notices(records){
    const out={};
    for(const r of records){
      let j;try{j=JSON.parse(r.jugement||'{}');}catch{continue;}
      const siren=(r.registre||[]).find(x=>/^\d{9}$/.test(x)),what=text(j.nature)||text(j.famille);
      if(!siren||!what||PERSONAL.test(what))continue;
      const n=out[siren]||={gone:false,what,date:text(r.dateparution),url:web(r.url_complete)};
      if(GONE.test(what+' '+(j.complementJugement||'')))n.gone=true;
    }
    return out;
  }
  /** At least ten checked companies when there are that many. « next » is the page to ask for afterwards, null at the end. */
  async function employers(o){
    const items=[];let page=o.page||1,pages=1,checked=true;
    for(let n=0;n<MAX_PAGES&&items.length<ENOUGH&&(!n||page<=pages);n++,page++){
      const d=await get(employersUrl({...o,page}));pages=d.total_pages||0;
      const kept=(d.results||[]).map(r=>employer(r,o.dep)).filter(x=>x&&x.name);
      if(!kept.length)continue;
      try{
        const found=notices((await get(noticesUrl(kept.map(c=>c.siren),Date.now()))).results||[]);
        for(const c of kept){c.notice=found[c.siren]||null;if(!c.notice?.gone)items.push(c);}
      }catch{checked=false;items.push(...kept);}
    }
    return{items,next:page<=pages?page:null,checked};
  }

  // ── training ──
  const MCF='https://opendata.caissedesdepots.fr/api/explore/v2.1/catalog/datasets/moncompteformation_catalogueformation/records?';
  const MCF_FIELDS='intitule_formation,nom_of,intitule_certification,libelle_niveau_sortie_formation,type_referentiel,code_rncp,code_inventaire,nom_departement,nb_session_a_distance,nombre_heures_total_mean,frais_ttc_tot_min,frais_ttc_tot_max,date_extract';
  const rncp=c=>/^\d+$/.test(c||'')?`https://www.francecompetences.fr/recherche/rncp/${c}/`:null;
  const rs=c=>/^\d+$/.test(c||'')?`https://www.francecompetences.fr/recherche/rs/${c}/`:null;
  // levels under bac +3 and bac +5 university degrees are left out: the readers have more. Short courses give no level.
  const DEGREES=['BAC+3 ou 4 : licence, master 1, maîtrise (NIVEAU 6)','BAC+5 : grade master, DEA, DESS, ingénieur... (NIVEAU 7)','BAC+8 : doctorat... (NIVEAU 8)'];
  function continuingUrl({q,dep,short}){
    const s=String(q).replace(/["\\]/g,' ').trim();
    return MCF+new URLSearchParams({where:`(search(intitule_formation,"${s}") or search(intitule_certification,"${s}")) and nb_session_active>0 and `+(short?'libelle_niveau_sortie_formation is null':`libelle_niveau_sortie_formation in (${DEGREES.map(x=>`"${x}"`).join(',')}) and not search(intitule_certification,"master")`)+(/^(\d{2,3}|2[AB])$/.test(dep||'')?` and (code_departement="${dep}" or nb_session_a_distance>0)`:''),select:MCF_FIELDS,limit:'60'});
  }
  const course=r=>({title:text(r.intitule_formation),provider:text(r.nom_of),place:text(r.nom_departement),remote:r.nb_session_a_distance>0,level:text(String(r.libelle_niveau_sortie_formation||'').split(' :')[0]),certificate:text(r.intitule_certification),
    hours:r.nombre_heures_total_mean>0?Math.round(r.nombre_heures_total_mean):null,min:r.frais_ttc_tot_min>0?Math.round(r.frais_ttc_tot_min):null,max:r.frais_ttc_tot_max>0?Math.round(r.frais_ttc_tot_max):null,url:rncp(r.code_rncp)||rs(r.code_inventaire),date:text(r.date_extract)});
  async function continuing(o){const d=await get(continuingUrl(o));return{total:d.total_count||0,items:(d.results||[]).map(course).filter(x=>x.title)};}

  // ── publications ──
  /** What the reader typed: a DOI, an ORCID iD, a HAL document or an idHAL. A name is refused: two people can share it. */
  function identify(raw){
    const s=String(raw).trim().replace(/^https?:\/\/(dx\.)?doi\.org\//i,'').replace(/^doi:\s*/i,'').replace(/^https?:\/\/orcid\.org\//i,'').replace(/^https?:\/\/hal\.science\//i,'').replace(/\/+$/,'');
    if(/^10\.\d{4,9}\/\S+$/.test(s))return{kind:'doi',id:s};
    if(/^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/i.test(s))return orcidOk(s)?{kind:'orcid',id:s.toUpperCase()}:null;
    if(/^[a-z]+-\d{8}(v\d+)?$/i.test(s))return{kind:'hal',id:s.replace(/v\d+$/i,'').toLowerCase()};
    if(/^[a-z0-9]+(-[a-z0-9]+)+$/i.test(s))return{kind:'idhal',id:s.toLowerCase()};
    return null;
  }
  /** Last character of an ORCID iD: ISO 7064 checksum, catches a typing mistake before any call. */
  function orcidOk(s){const d=s.toUpperCase().replace(/-/g,'');let n=0;for(const c of d.slice(0,15))n=(n+ +c)*2;const k=(12-n%11)%11;return(k===10?'X':String(k))===d[15];}
  const HAL_FIELDS='title_s,authFullName_s,journalTitle_s,conferenceTitle_s,bookTitle_s,producedDateY_i,uri_s,doiId_s,volume_s,issue_s,page_s';
  const quote=s=>`"${s.replace(/["\\]/g,'')}"`;
  const HAL_Q={idhal:i=>`authIdHal_s:${quote(i)}`,hal:i=>`halId_s:${quote(i)}`,doi:i=>`doiId_s:(${quote(i)} OR ${quote(i.toLowerCase())})`};
  const HAL_ROWS=300;
  const halUrl=(kind,id)=>'https://api.hal.science/search/?'+new URLSearchParams({q:HAL_Q[kind](id),fl:HAL_FIELDS,rows:String(HAL_ROWS),sort:'producedDateY_i desc',wt:'json'});
  const one=v=>text(Array.isArray(v)?v[0]:v);
  const halDoc=d=>({title:one(d.title_s),authors:(d.authFullName_s||[]).map(text).filter(Boolean),year:d.producedDateY_i||null,where:one(d.journalTitle_s)||one(d.conferenceTitle_s)||one(d.bookTitle_s),volume:one(d.volume_s),issue:one(d.issue_s),pages:one(d.page_s),doi:one(d.doiId_s),url:web(d.uri_s),from:'HAL'});
  const crossrefDoc=m=>({title:one(m.title),authors:(m.author||[]).map(a=>text(a.name||[a.given,a.family].filter(Boolean).join(' '))).filter(Boolean),year:m.issued?.['date-parts']?.[0]?.[0]||null,where:one(m['container-title']),volume:one(m.volume),issue:one(m.issue),pages:one(m.page),doi:one(m.DOI),url:null,from:'Crossref'});
  function orcidDoc(g){
    const w=(g['work-summary']||[])[0];if(!w)return null;
    const ids=(w['external-ids']?.['external-id']||[]).filter(x=>x['external-id-relationship']==='self'),doi=ids.find(x=>x['external-id-type']==='doi')?.['external-id-value'];
    return{title:text(w.title?.title?.value),authors:[],year:Number(w['publication-date']?.year?.value)||null,where:text(w['journal-title']?.value),volume:null,issue:null,pages:null,doi:doi?String(doi).replace(/^https?:\/\/(dx\.)?doi\.org\//i,''):null,url:web(w.url?.value),from:'ORCID'};
  }
  const crossref=async doi=>crossrefDoc((await get('https://api.crossref.org/works/'+encodeURIComponent(doi))).message);
  async function publications({kind,id}){
    if(kind==='orcid'){
      const d=await get(`https://pub.orcid.org/v3.0/${id}/works`);
      return{total:(d.group||[]).length,items:(d.group||[]).map(orcidDoc).filter(x=>x&&x.title).sort((a,b)=>(b.year||0)-(a.year||0))};
    }
    const r=(await get(halUrl(kind,id))).response,items=(r.docs||[]).map(halDoc).filter(x=>x.title);
    if(items.length||kind!=='doi')return{total:r.numFound||0,items};
    try{const x=await crossref(id);return x.title?{total:1,items:[x]}:{total:0,items:[]};}
    catch(e){if(e.status===404)return{total:0,items:[]};throw e;}
  }
  /** At most two results of the same provider: one school can fill the whole list. */
  const varied=(items,max)=>{const n={};return items.filter(x=>(n[x.provider]=(n[x.provider]||0)+1)<3).slice(0,max);};
  /** One line for a CV. Only what the service gave: a missing year or journal is left out, never guessed. */
  function cite(p,style){
    const at=[p.where,style==='full'&&p.volume?p.volume+(p.issue?`(${p.issue})`:''):null,style==='full'?p.pages:null].filter(Boolean).join(', ');
    const link=p.doi?`https://doi.org/${p.doi}`:p.url,title=p.title.replace(/[.\s]+$/,'');
    const dot=s=>/[.?!]$/.test(s)?s:s+'.';
    return style==='full'
      ?[p.authors.length?p.authors.join(', ')+(p.year?` (${p.year}).`:'.'):p.year?`(${p.year}).`:null,dot(title),at?at+'.':null,link].filter(Boolean).join(' ')
      :[dot(title),[p.where,p.year].filter(Boolean).join(', ')+(p.where||p.year?'.':''),link].filter(Boolean).join(' ');
  }
  return{employersUrl,employer,noticesUrl,notices,employers,continuingUrl,course,continuing,identify,halUrl,halDoc,crossrefDoc,orcidDoc,crossref,publications,varied,cite,HAL_ROWS,PER_PAGE};
})();
