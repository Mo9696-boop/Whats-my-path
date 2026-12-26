// What this browser remembers between visits, shared by the result page and /suivi. Never sent to the server.
// localStorage key « suivi »: { v, key (owner key of the result), first, date, careers: { id: { s, t, slug, m } },
// skills: [ids acquired since], apps: [applications], target, plan: { d (done), n (total) },
// know: [skills declared in the assessment], marks: { official skill: y (can prove) | p (to prove) | l (to learn) },
// pubs: [publications chosen on /publications], dep: département chosen on /explorer,
// measure: { b (answer 1-5 before the result), a, n (answered since) }, bilan: day the 90-day questions were answered }
const Store=(()=>{
  const KEY='suivi',EMPTY={v:1,careers:{},skills:[],apps:[]};
  function read(){
    try{const x=JSON.parse(localStorage.getItem(KEY)||'null');
      if(x&&typeof x==='object'&&!Array.isArray(x))return{...EMPTY,...x,careers:x.careers&&typeof x.careers==='object'?x.careers:{},skills:Array.isArray(x.skills)?x.skills:[],apps:Array.isArray(x.apps)?x.apps:[]};
    }catch{}
    return{...EMPTY,careers:{},skills:[],apps:[]};
  }
  function write(patch){
    const next={...read(),...patch};
    for(const k of Object.keys(next))if(next[k]===null||next[k]===undefined)delete next[k];
    try{localStorage.setItem(KEY,JSON.stringify(next));return true;}catch{return false;}
  }
  function clear(){try{localStorage.removeItem(KEY);Object.keys(localStorage).filter(k=>k.startsWith('plan:')).forEach(k=>localStorage.removeItem(k));}catch{}}
  return{read,write,clear};
})();
// Anonymous counters (docs/metrics.md): a name out of a fixed list, no identifier. Nothing is sent when the browser asks not to be tracked.
// Answers given together go together, as a list. Resolves to whether the server took them.
const canCount=()=>!(navigator.globalPrivacyControl||navigator.doNotTrack==='1');
function ev(name){
  if(!canCount())return Promise.resolve(false);
  try{return fetch('/api/event',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name}),keepalive:true}).then(r=>r.ok,()=>false);}catch{return Promise.resolve(false);}
}
