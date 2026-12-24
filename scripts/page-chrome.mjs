// Shared chrome of the static pages (career pages, /metiers, /dictionnaire): CSS, <head>, top bar, footer, language script.
export const SITE = 'https://apres-these.pages.dev';
export const OG_IMAGE = `${SITE}/img/og.png`;
export const NB = '\u00a0';
export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const jsonForScript = (v) => JSON.stringify(v).replace(/</g, '\\u003c');

// ── shared chrome ───────────────────────────────────
export const CSS = `*{box-sizing:border-box;margin:0;padding:0}
:root{--paper:#F6F8F3;--grid:#E2EADF;--ink:#12263A;--ink2:#4A5B6B;--route:#087A4D;--line:#CFD9CC;--mark:#FFE066;--soft:#EEF5EC}
body{background-color:var(--paper);background-image:linear-gradient(var(--grid) 1px,transparent 1px),linear-gradient(90deg,var(--grid) 1px,transparent 1px);background-size:28px 28px;color:var(--ink);font-family:'DM Sans',system-ui,-apple-system,sans-serif;line-height:1.7;font-size:16px}
main{max-width:760px;margin:24px auto 24px;padding:32px 40px 40px;background:#fff;border:1px solid var(--line);border-radius:16px}
main.wide{max-width:960px}
h1,h2,h3{font-family:'Fraunces',Georgia,serif;font-variation-settings:'opsz' 144,'SOFT' 50;color:var(--ink);letter-spacing:-.4px;line-height:1.2}
h1{font-size:36px;font-weight:560;margin:.5rem 0 .75rem}
h1::after{content:'';display:block;width:64px;height:8px;margin-top:8px;background:var(--mark);border-radius:2px}
h2{font-size:22px;font-weight:600;margin:1.9rem 0 .5rem}
h3{font-size:18px;font-weight:600;margin:0 0 .25rem}
p,li{color:var(--ink2);margin-bottom:.6rem}
ul,ol{padding-left:1.25rem;margin-bottom:.6rem}
a{color:var(--route);text-underline-offset:3px}
a:focus-visible,button:focus-visible,select:focus-visible,input:focus-visible{outline:3px solid var(--ink);outline-offset:2px;border-radius:4px}
strong{color:var(--ink);font-weight:700}
.top{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}
.crumbs{display:flex;flex-wrap:wrap;align-items:center;gap:0 10px}
.back{display:inline-flex;align-items:center;min-height:44px;font-family:'Fraunces',Georgia,serif;font-size:18px;font-weight:600;color:var(--ink);text-decoration:none}
.back:hover{text-decoration:underline}
.crumb{display:inline-flex;align-items:center;min-height:44px;font-weight:600;font-size:15px}
.lang{display:flex;border:1px solid var(--line);border-radius:999px;background:#fff;overflow:hidden;flex:none}
.lang button{font:600 13px/1 'DM Sans',system-ui,sans-serif;letter-spacing:.04em;padding:0 14px;min-height:44px;min-width:46px;border:0;background:none;color:var(--ink2);cursor:pointer}
.lang button[aria-pressed="true"]{background:var(--ink);color:#fff}
.lang button:focus-visible{outline-offset:-3px}
.kicker{font-size:13.5px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--route);margin:1.25rem 0 0}
.meta{font-size:14.5px}
.lead{font-size:17px;color:var(--ink)}
.badge{display:inline-block;font-size:12px;font-weight:700;line-height:1.4;padding:1px 8px;margin-left:6px;border-radius:999px;background:var(--soft);color:var(--route);border:1px solid #BFD8C5;white-space:nowrap}
.chips{list-style:none;padding:0;display:flex;flex-wrap:wrap;gap:8px}
.chips li{margin:0;padding:4px 12px;border:1px solid var(--line);border-radius:999px;background:var(--paper);color:var(--ink);font-size:15px}
.salary li{color:var(--ink)}
.ref{font-size:12.5px;vertical-align:super;line-height:0;margin-left:2px;text-decoration:none;font-weight:700}
.note{font-size:15px}
.week{background:#FFFBE6;border:1px solid #F2E3A0;border-radius:12px;padding:14px 18px}
.week p{color:var(--ink);margin:0}
.jobs{list-style:none;padding:0;display:flex;flex-wrap:wrap;gap:8px}
.jobs li{margin:0}
.jobs a{display:inline-flex;align-items:center;min-height:44px;padding:0 14px;border:1px solid var(--line);border-radius:10px;font-weight:600;text-decoration:none;background:#fff}
.jobs a:hover{border-color:var(--route)}
.hint{font-size:14px}
.soon{font-size:13px;font-weight:600;color:var(--ink2)}
.sources li{font-size:14.5px;overflow-wrap:anywhere}
.updated{font-size:14px;margin-top:2rem;padding-top:1rem;border-top:1px solid var(--line)}
.ad{margin-top:1.9rem;border:1px solid var(--line);border-radius:12px;background:var(--paper)}
.ad summary{display:flex;align-items:center;gap:10px;min-height:48px;padding:10px 18px;cursor:pointer;font-family:'Fraunces',Georgia,serif;font-size:19px;font-weight:600;color:var(--ink);list-style:none}
.ad summary::-webkit-details-marker{display:none}
.ad summary::before{content:'+';display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;flex:none;border-radius:50%;background:var(--route);color:#fff;font:700 16px/1 'DM Sans',system-ui,sans-serif}
.ad[open] summary::before{content:'–'}
.ad summary:focus-visible{outline:3px solid var(--ink);outline-offset:2px;border-radius:12px}
.ad-body{padding:4px 22px 18px;background:#fff;border-top:1px solid var(--line);border-radius:0 0 12px 12px}
.ad-body h3{margin-top:1.1rem}
.ad-title{font-size:20px;margin-top:.9rem}
.ad-note{font-size:14px;font-style:italic}
.ad-src li{font-size:14px;overflow-wrap:anywhere}
.cta{display:inline-flex;align-items:center;min-height:48px;margin-top:1.25rem;padding:12px 22px;border-radius:12px;background:var(--route);color:#fff;font-weight:600;text-decoration:none}
.cta:hover{background:#06603C}
section+section{border-top:1px solid var(--line);margin-top:2.75rem;padding-top:.5rem}
.js section+section{border-top:0;margin-top:0;padding-top:0}
footer{max-width:760px;margin:0 auto 40px;padding:0 24px;display:flex;flex-wrap:wrap;gap:0 12px;justify-content:center;align-items:center;font-size:13.5px;color:var(--ink2)}
footer a{display:inline-flex;align-items:center;min-height:44px;font-weight:600}
@media (max-width:560px){main{margin:0;border-radius:0;border-left:0;border-right:0;padding:20px 18px 32px}h1{font-size:30px}}`;

export function head({ title, description, canonical, type = 'article', jsonLd, extraCss = '' }) {
  return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="referrer" content="strict-origin-when-cross-origin">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:type" content="${type}">
<meta property="og:url" content="${canonical}">
<meta property="og:locale" content="fr_FR">
<meta property="og:locale:alternate" content="en_GB">
<meta property="og:image" content="${OG_IMAGE}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="L'Après-Thèse : le prisme du logo et la promesse du site, un diagnostic de carrière gratuit pour les chercheurs.">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="${OG_IMAGE}">
<link rel="canonical" href="${canonical}">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/fonts/fonts.css?v=2">
${jsonLd ? `<script type="application/ld+json">${jsonForScript(jsonLd)}</script>\n` : ''}<style>
${CSS}${extraCss ? `\n${extraCss}` : ''}
</style>
</head>`;
}

export const topBar = (crumb) => `<div class="top">
  <div class="crumbs"><a class="back" href="/">&larr; L'Après-Thèse</a>${crumb ?? ''}</div>
  <div class="lang" id="lang-group" role="group" aria-label="Langue / Language">
    <button type="button" data-lang="fr" aria-pressed="true" lang="fr">FR</button>
    <button type="button" data-lang="en" aria-pressed="false" lang="en">EN</button>
  </div>
</div>`;

export const footer = `<footer>
  <a href="/">L'Après-Thèse</a><span aria-hidden="true">·</span>
  <a href="https://www.linkedin.com/in/mohamad-alhajj/" target="_blank" rel="noopener">Mohamad AL HAJJ</a><span aria-hidden="true">·</span>
  <a href="/metiers/" data-fr="Métiers" data-en="Careers">Métiers</a><span aria-hidden="true">·</span>
  <a href="/offre" data-fr="Vérifier une offre" data-en="Check a job ad">Vérifier une offre</a><span aria-hidden="true">·</span>
  <a href="/cv" data-fr="Traduire mon CV" data-en="Translate my CV">Traduire mon CV</a><span aria-hidden="true">·</span>
  <a href="/entretien" data-fr="Entretien" data-en="Interview">Entretien</a><span aria-hidden="true">·</span>
  <a href="/dictionnaire" data-fr="Dictionnaire CV" data-en="CV dictionary">Dictionnaire CV</a><span aria-hidden="true">·</span>
  <a href="/suivi" data-fr="Mon suivi" data-en="My tracker">Mon suivi</a><span aria-hidden="true">·</span>
  <a href="/methode" data-fr="Méthode et auteur" data-en="Method and author">Méthode et auteur</a><span aria-hidden="true">·</span>
  <a href="/privacy" data-fr="Confidentialité" data-en="Privacy">Confidentialité</a>
</footer>`;

/**
 * French by default; the choice is shared with the app and methode.html (localStorage key 'lang').
 * Without JavaScript both languages show. [data-fr]/[data-en] elements get their text swapped;
 * pages with #fr/#en sections show one of them; onLang(l) lets a page add its own updates.
 */
export const langScript = (titles, extra = '') => `<script>
(function(){
  var lang='fr';try{if(localStorage.getItem('lang')==='en')lang='en';}catch(e){}
  document.documentElement.classList.add('js');
  var TITLES=${jsonForScript(titles)};
  ${extra}
  function show(l){
    lang=l;document.documentElement.lang=l;
    var fr=document.getElementById('fr'),en=document.getElementById('en');
    if(fr&&en){fr.hidden=l!=='fr';en.hidden=l!=='en';}
    document.title=TITLES[l];
    var ts=document.querySelectorAll('[data-fr]');for(var i=0;i<ts.length;i++)ts[i].textContent=ts[i].getAttribute('data-'+l);
    var bs=document.querySelectorAll('[data-lang]');for(var j=0;j<bs.length;j++)bs[j].setAttribute('aria-pressed',String(bs[j].getAttribute('data-lang')===l));
    if(typeof onLang==='function')onLang(l);
  }
  var bs=document.querySelectorAll('[data-lang]');
  for(var i=0;i<bs.length;i++)bs[i].addEventListener('click',function(){var l=this.getAttribute('data-lang');try{localStorage.setItem('lang',l);}catch(e){}show(l);});
  show(lang);
})();
</script>`;

