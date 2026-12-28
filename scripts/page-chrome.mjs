// Shared chrome of the static pages (career pages, /metiers, /dictionnaire): CSS, <head>, top bar, footer, language script.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

export const SITE = 'https://www.xn--laprs-thse-26ae.fr';
export const OG_IMAGE = `${SITE}/img/og.png`;
export const NB = '\u00a0';
export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const jsonForScript = (v) => JSON.stringify(v).replace(/</g, '\\u003c');

// ── shared chrome ───────────────────────────────────
export const CSS = `*{box-sizing:border-box;margin:0;padding:0}
body{color:var(--ink);font-family:'DM Sans',system-ui,-apple-system,sans-serif;line-height:1.7;font-size:16px}
main{width:100%;max-width:var(--wrap);margin:0 auto;padding:44px var(--pad) 72px}
main:not(.wide)>*{max-width:760px}
h1,h2,h3{font-family:'Fraunces',Georgia,serif;font-variation-settings:'opsz' 144,'SOFT' 50;color:var(--ink);letter-spacing:-.4px;line-height:1.2}
h1{font-size:clamp(30px,4.4vw,40px);font-weight:600;margin:0 0 1rem;max-width:24ch;text-wrap:balance}
h2{font-size:20px;font-weight:600;margin:1.9rem 0 .5rem}
h3{font-size:18px;font-weight:600;margin:0 0 .25rem}
p,li{color:var(--ink2);margin-bottom:.6rem}
ul,ol{padding-left:1.25rem;margin-bottom:.6rem}
a{color:var(--route);text-underline-offset:3px}
a:focus-visible,button:focus-visible,select:focus-visible,input:focus-visible{outline:3px solid var(--ink);outline-offset:2px;border-radius:4px}
strong{color:var(--ink);font-weight:700}
.kicker{font-size:16px;font-weight:600;color:var(--route);margin:0 0 .5rem}
.meta{font-size:14px}
.lead{font-size:18px;color:var(--ink)}
.badge{display:inline-block;font-size:14px;font-weight:700;line-height:1.4;padding:1px 8px;margin-left:6px;border-radius:999px;background:var(--soft);color:var(--route);border:1px solid #BFD8C5;white-space:nowrap}
.chips{list-style:none;padding:0;display:flex;flex-wrap:wrap;gap:8px}
.chips li{margin:0;padding:4px 12px;border:1px solid var(--line);border-radius:999px;background:var(--paper);color:var(--ink);font-size:16px}
.salary li{color:var(--ink)}
.ref{font-size:14px;vertical-align:super;line-height:0;margin-left:2px;text-decoration:none;font-weight:700}
.note{font-size:16px}
.week{background:#FFFBE6;border:1px solid #F2E3A0;border-radius:12px;padding:14px 18px}
.week p{color:var(--ink);margin:0}
.jobs{list-style:none;padding:0;display:flex;flex-wrap:wrap;gap:8px}
.jobs li{margin:0}
.jobs a{display:inline-flex;align-items:center;min-height:44px;padding:0 14px;border:1px solid var(--line);border-radius:10px;font-weight:600;text-decoration:none;background:#fff}
.jobs a:hover{border-color:var(--route)}
.hint{font-size:14px}
.soon{font-size:14px;font-weight:600;color:var(--ink2)}
.sources li{font-size:14px;overflow-wrap:anywhere}
.updated{font-size:14px;margin-top:2rem;padding-top:1rem;border-top:1px solid var(--line)}
.ad{margin-top:1.9rem;border:1px solid var(--line);border-radius:12px;background:var(--paper)}
.ad summary{display:flex;align-items:center;gap:10px;min-height:48px;padding:10px 18px;cursor:pointer;font-family:'Fraunces',Georgia,serif;font-size:18px;font-weight:600;color:var(--ink);list-style:none}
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
@media (max-width:560px){main{padding-top:28px;padding-bottom:48px}}`;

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
<meta property="og:image:alt" content="L'Après-Thèse : le prisme du logo et la promesse du site, un diagnostic de carrière gratuit, du doctorat au postdoc.">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="${OG_IMAGE}">
<link rel="canonical" href="${canonical}">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/fonts/fonts.css?v=2">
<link rel="stylesheet" href="/app/site.css">
${jsonLd ? `<script type="application/ld+json">${jsonForScript(jsonLd)}</script>\n` : ''}<style>
${CSS}${extraCss ? `\n${extraCss}` : ''}
</style>
</head>`;
}

const MENU = [['/', 'Diagnostic', 'Assessment'], ['/metiers/', 'Métiers', 'Careers'], ['/outils/', 'Outils', 'Tools'], ['/methode', 'Méthode', 'Method']];
const link = ([href, fr, en], attrs = '') => `<a href="${href}" data-fr="${esc(fr)}" data-en="${esc(en)}"${attrs}>${esc(fr)}</a>`;

/** Header of every page. `current` is the menu entry the page belongs to. */
export const header = (current) => `<header class="hd"><div class="hd-in">
  <a class="brand" href="/"><img src="/img/logo.svg" alt="" width="40" height="25"><span>L'Après-Thèse<span class="tld">.fr</span></span></a>
  <nav class="nav" aria-label="Menu">${MENU.map((m) => link(m, m[0] === current ? ' aria-current="true"' : '')).join('')}</nav>
  <div class="lang" id="lang-group" role="group" aria-label="Langue / Language">
    <button type="button" data-lang="fr" aria-pressed="true" lang="fr">FR</button>
    <button type="button" data-lang="en" aria-pressed="false" lang="en">EN</button>
  </div>
</div></header>`;

const FOOT = [
  ['Outils', 'Tools', [['/explorer', "Passer à l'action", 'Take action'], ['/offre', 'Vérifier une offre', 'Check a job ad'], ['/cv', 'Traduire mon CV', 'Translate my CV'], ['/entretien', 'Préparer un entretien', 'Prepare an interview'], ['/publications', 'Mes publications', 'My publications'], ['/dictionnaire', 'Dictionnaire CV', 'CV dictionary']]],
  ['Le site', 'This site', [['/suivi', 'Mon suivi', 'My tracker'], ['/metiers/', 'Métiers', 'Careers'], ['/methode', 'Méthode et auteur', 'Method and author'], ['/privacy', 'Confidentialité', 'Privacy'], ['/conditions', "Conditions d'utilisation", 'Terms of use'], ['/mentions-legales', 'Mentions légales', 'Legal notice']]],
  ['Du même auteur', 'By the same author', [['https://www.linkedin.com/newsletters/phd-to-industry-how-to-win%3F-7349495949863346176/', 'Academia to Industry', 'Academia to Industry'], ['https://lavalorisation.com/', 'La Valorisation', 'La Valorisation'], ['https://lavalorisation.com/cvlab', 'CVLab', 'CVLab']]],
];
const outside = (href) => (href.startsWith('https:') ? ' target="_blank" rel="noopener"' : '');

/** Footer of every page, with the visit counter. */
export const footer = `<footer class="ft"><div class="ft-in">
  <div><p><span data-fr="Un outil gratuit conçu par" data-en="A free tool by">Un outil gratuit conçu par</span> <a href="https://www.linkedin.com/in/mohamad-alhajj/" target="_blank" rel="noopener">Mohamad AL HAJJ</a>, <span data-fr="docteur en oncologie" data-en="PhD in oncology">docteur en oncologie</span></p>
    <a class="li-btn" href="https://www.linkedin.com/in/mohamad-alhajj/" target="_blank" rel="noopener" data-fr="Une question${NB}? Écrivez-moi sur LinkedIn" data-en="A question? Message me on LinkedIn">Une question${NB}? Écrivez-moi sur LinkedIn</a></div>
${FOOT.map(([fr, en, links]) => `  <div><h2 data-fr="${fr}" data-en="${en}">${fr}</h2><ul>${links.map((l) => `<li>${link(l, outside(l[0]))}</li>`).join('')}</ul></div>`).join('\n')}
</div></footer>
<script src="/app/visits.js" defer></script>`;

/**
 * French by default; the choice is shared with the app and methode.html (localStorage key 'lang').
 * Without JavaScript both languages show. [data-fr]/[data-en] elements get their text swapped;
 * pages with #fr/#en sections show one of them; onLang(l) lets a page add its own updates.
 */
/** A script of public/, with a version that changes when the file does. */
export const scriptTag = (f) => `<script src="${f}?v=${createHash('sha256').update(readFileSync(new URL(`../public${f}`, import.meta.url))).digest('hex').slice(0, 8)}"></script>`;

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

