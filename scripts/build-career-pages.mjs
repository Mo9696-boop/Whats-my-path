// Builds the static career pages from content/careers/<id>.json and content/seed/careers.json.
// Writes public/metiers/<slug>.html, public/metiers/index.html, public/metiers/pages.json and public/sitemap.xml.
// Usage: node scripts/build-career-pages.mjs   (no dependency beyond Node)
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync, unlinkSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://apres-these.pages.dev';
const OG_IMAGE = `${SITE}/img/og.png`;
const NB = '\u00a0';

const readJson = (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));
const careers = readJson('content/seed/careers.json').filter((c) => c.published);
const byId = new Map(careers.map((c) => [c.id, c]));
const sectors = new Map(readJson('content/seed/sectors.json').map((s) => [s.id, s]));
const fieldOpts = readJson('content/seed/options.json').field;
const fieldLabel = new Map(fieldOpts.map((f) => [f.id, f.label]));

const contentDir = join(ROOT, 'content/careers');
const pages = readdirSync(contentDir)
  .filter((f) => f.endsWith('.json') && f !== 'career.schema.json')
  .map((f) => JSON.parse(readFileSync(join(contentDir, f), 'utf8')))
  .filter((p) => {
    // only published careers get a page; a content file left for an unpublished career is skipped
    if (!byId.has(p.id)) console.warn(`skipped ${p.id}: not a published career`);
    return byId.has(p.id);
  });
const pageById = new Map(pages.map((p) => [p.id, p]));

// ── helpers ─────────────────────────────────────────
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const jsonForScript = (v) => JSON.stringify(v).replace(/</g, '\\u003c');
const MONTHS = {
  fr: ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
};
const monthYear = (iso, l) => {
  const [y, m] = iso.split('-').map(Number);
  return `${MONTHS[l][m - 1]} ${y}`;
};
const sectorName = (id, l) => sectors.get(id)?.label?.[l] ?? id;
/** Lowercase, without accents: what the /metiers search box compares. */
const fold = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const fieldsText = (c, l) => {
  const f = c.fields ?? ['any'];
  if (f.includes('any')) return l === 'fr' ? 'toutes les disciplines' : 'all fields';
  return f.map((id) => fieldLabel.get(id)?.[l] ?? id).join(', ');
};

/** Prefilled job searches. ABG has no keyword parameter in its links: the reader types the title there. */
function jobLinks(p) {
  const q = encodeURIComponent(p.search);
  const links = [
    { name: 'APEC', url: `https://www.apec.fr/candidat/recherche-emploi.html/emploi?motsCles=${q}` },
    { name: 'France Travail', url: `https://candidat.francetravail.fr/offres/recherche?motsCles=${q}` },
    { name: 'Welcome to the Jungle', url: `https://www.welcometothejungle.com/fr/jobs?query=${q}` },
    { name: 'LinkedIn', url: `https://www.linkedin.com/jobs/search/?keywords=${q}&location=France` },
    { name: 'ABG', url: 'https://emploi.abg.asso.fr/fr/candidatOffres', abg: true },
  ];
  if (p.research) links.push({ name: 'EURAXESS', url: `https://euraxess.ec.europa.eu/jobs/search?f%5B0%5D=keywords%3A${q}` });
  return links;
}

// ── shared chrome ───────────────────────────────────
const CSS = `*{box-sizing:border-box;margin:0;padding:0}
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

function head({ title, description, canonical, type = 'article', jsonLd, extraCss = '' }) {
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

const topBar = (crumb) => `<div class="top">
  <div class="crumbs"><a class="back" href="/">&larr; L'Après-Thèse</a>${crumb ?? ''}</div>
  <div class="lang" id="lang-group" role="group" aria-label="Langue / Language">
    <button type="button" data-lang="fr" aria-pressed="true" lang="fr">FR</button>
    <button type="button" data-lang="en" aria-pressed="false" lang="en">EN</button>
  </div>
</div>`;

const footer = `<footer>
  <a href="/">L'Après-Thèse</a><span aria-hidden="true">·</span>
  <a href="https://www.linkedin.com/in/mohamad-alhajj/" target="_blank" rel="noopener">Mohamad AL HAJJ</a><span aria-hidden="true">·</span>
  <a href="/metiers/" data-fr="Métiers" data-en="Careers">Métiers</a><span aria-hidden="true">·</span>
  <a href="/methode" data-fr="Méthode et auteur" data-en="Method and author">Méthode et auteur</a><span aria-hidden="true">·</span>
  <a href="/privacy" data-fr="Confidentialité" data-en="Privacy">Confidentialité</a>
</footer>`;

/**
 * French by default; the choice is shared with the app and methode.html (localStorage key 'lang').
 * Without JavaScript both languages show. [data-fr]/[data-en] elements get their text swapped;
 * pages with #fr/#en sections show one of them; onLang(l) lets a page add its own updates.
 */
const langScript = (titles, extra = '') => `<script>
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

// ── labels ──────────────────────────────────────────
const L = {
  fr: {
    open: `Ouvert à${NB}:`,
    inShort: 'En bref',
    week: 'Une semaine type',
    skills: 'Compétences et outils',
    phd: 'acquis en thèse',
    titles: 'Intitulés à chercher',
    routes: 'Comment un docteur y entre',
    salary: "Salaire d'embauche",
    employers: 'Employeurs types en France',
    edge: 'Ce qui fait la différence au recrutement',
    pitfalls: 'Les pièges',
    notForYou: "Ce n'est pas pour vous si…",
    thisWeek: 'Cette semaine',
    jobs: 'Voir des offres',
    adOpen: 'Voir une fiche de poste type',
    adNote: `Fiche de poste type, rédigée à partir de plusieurs offres réelles consultées en {month}. Elle ne reproduit aucune offre et ne cite aucun employeur.`,
    adEmployer: "Type d'employeur",
    adContext: 'Contexte',
    adMissions: 'Missions',
    adProfile: 'Profil recherché',
    adConditions: 'Conditions',
    adSources: 'Offres consultées',
    adConsulted: 'consultée le',
    jobsHint: `Recherches préremplies avec «${NB}{q}${NB}». Elles s'ouvrent dans un nouvel onglet.`,
    abgHint: "ABG (tapez l'intitulé dans la recherche)",
    related: 'Métiers proches',
    soon: 'fiche bientôt',
    cta: 'Faire le diagnostic',
    ctaText: 'Vous hésitez entre plusieurs pistes ? Le diagnostic gratuit classe les métiers selon votre profil.'.replace(' ?', `${NB}?`),
    sources: 'Sources',
    updated: `Dernière mise à jour${NB}:`,
    all: 'Tous les métiers',
    ref: 'source',
  },
  en: {
    open: 'Open to:',
    inShort: 'In short',
    week: 'A typical week',
    skills: 'Skills and tools',
    phd: 'from your PhD',
    titles: 'Job titles to search for',
    routes: 'How a PhD gets in',
    salary: 'Starting salary',
    employers: 'Typical employers in France',
    edge: 'What makes the difference when hiring',
    pitfalls: 'Pitfalls',
    notForYou: 'Not for you if…',
    thisWeek: 'This week',
    jobs: 'See job offers',
    adOpen: 'See a typical job ad',
    adNote: 'A typical job ad, written from several real ads consulted in {month}. It copies no ad and names no employer.',
    adEmployer: 'Type of employer',
    adContext: 'Context',
    adMissions: 'Responsibilities',
    adProfile: 'What they look for',
    adConditions: 'Conditions',
    adSources: 'Ads consulted',
    adConsulted: 'consulted on',
    jobsHint: 'Searches prefilled with "{q}". They open in a new tab.',
    abgHint: 'ABG (type the job title in the search)',
    related: 'Related careers',
    soon: 'page coming soon',
    cta: 'Take the assessment',
    ctaText: 'Torn between several paths? The free assessment ranks the careers for your profile.',
    sources: 'Sources',
    updated: 'Last updated:',
    all: 'All careers',
    ref: 'source',
  },
};

// ── career page ─────────────────────────────────────
function relatedHTML(p, l) {
  return p.related
    .map((id) => {
      const c = byId.get(id);
      const rp = pageById.get(id);
      const t = esc(c.title[l]);
      return rp ? `<li><a href="/metiers/${rp.slug}">${t}</a></li>` : `<li>${t} <span class="soon">(${L[l].soon})</span></li>`;
    })
    .join('\n');
}

const dayMonthYear = (iso, l) => {
  const [y, m, d] = iso.split('-').map(Number);
  return l === 'fr' ? `${d === 1 ? '1er' : d} ${MONTHS.fr[m - 1]} ${y}` : `${d} ${MONTHS.en[m - 1]} ${y}`;
};

/** « Voir une fiche de poste type »: a collapsed, paraphrased typical ad with the real ads it comes from. */
function jobAdHTML(p, x, l) {
  const T = L[l];
  const a = x.jobAd;
  const ul = (items) => `<ul>\n${items.map((s) => `<li>${esc(s)}</li>`).join('\n')}\n</ul>`;
  const latest = p.jobAdSources.map((s) => s.consulted).sort().at(-1);
  return `<details class="ad">
<summary>${T.adOpen}</summary>
<div class="ad-body">
<p class="ad-note">${esc(T.adNote.replace('{month}', monthYear(latest, l)))}</p>
<h3 class="ad-title">${esc(a.title)}</h3>
<p><strong>${T.adEmployer}${l === 'fr' ? NB : ''}:</strong> ${esc(a.employer)}</p>
<h3>${T.adContext}</h3>
<p>${esc(a.context)}</p>
<h3>${T.adMissions}</h3>
${ul(a.missions)}
<h3>${T.adProfile}</h3>
${ul(a.profile)}
<h3>${T.adConditions}</h3>
${ul(a.conditions)}
<h3>${T.adSources}</h3>
<ul class="ad-src">
${p.jobAdSources.map((s) => `<li>${esc(s.name)}, ${T.adConsulted} ${dayMonthYear(s.consulted, l)}. <a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.url.replace(/^https:\/\//, '').split('/')[0])}</a></li>`).join('\n')}
</ul>
</div>
</details>`;
}

function section(p, c, l) {
  const x = p[l];
  const T = L[l];
  const ul = (items) => `<ul>\n${items.map((s) => `<li>${esc(s)}</li>`).join('\n')}\n</ul>`;
  const salaryItems = x.salary.items.length
    ? `<ul class="salary">\n${x.salary.items
        .map((it) => `<li>${esc(it.text)} <a class="ref" href="#src-${l}-${it.source + 1}" aria-label="${T.ref} ${it.source + 1}">[${it.source + 1}]</a></li>`)
        .join('\n')}\n</ul>\n`
    : '';
  const jobs = jobLinks(p)
    .map((j) => `<li><a href="${esc(j.url)}" target="_blank" rel="noopener">${esc(j.abg ? T.abgHint : j.name)}</a></li>`)
    .join('\n');
  return `<section id="${l}" lang="${l}">
<p class="kicker">${esc(sectorName(c.sector, l))}</p>
<h1>${esc(c.title[l])}</h1>
<p class="meta"><strong>${T.open}</strong> ${esc(fieldsText(c, l))}</p>
<p class="lead">${esc(c.description[l])}</p>

<h2>${T.inShort}</h2>
<p>${esc(x.summary)}</p>

<h2>${T.week}</h2>
${ul(x.week)}

<h2>${T.skills}</h2>
<ul>
${x.skills.map((s) => `<li>${esc(s.text)}${s.phd ? ` <span class="badge">${T.phd}</span>` : ''}</li>`).join('\n')}
</ul>

<h2>${T.titles}</h2>
<ul class="chips">
${p.titles.map((t) => `<li>${esc(t)}</li>`).join('\n')}
</ul>

<h2>${T.routes}</h2>
${ul(x.routes)}

<h2>${T.salary}</h2>
${salaryItems}<p class="note">${esc(x.salary.note)}</p>

<h2>${T.employers}</h2>
${ul(x.employers)}

<h2>${T.edge}</h2>
${ul(x.edge)}

<h2>${T.pitfalls}</h2>
${ul(x.pitfalls)}

<h2>${T.notForYou}</h2>
${ul(x.notForYou)}

<h2>${T.thisWeek}</h2>
<div class="week"><p>${esc(x.thisWeek)}</p></div>

${jobAdHTML(p, x, l)}

<h2>${T.jobs}</h2>
<p class="hint">${esc(T.jobsHint.replace('{q}', p.search))}</p>
<ul class="jobs">
${jobs}
</ul>

<h2>${T.related}</h2>
<ul>
${relatedHTML(p, l)}
</ul>
<p>${esc(T.ctaText)}</p>
<a class="cta" href="/">${T.cta}</a>

<h2>${T.sources}</h2>
${
  p.sources.length
    ? `<ol class="sources">\n${p.sources.map((s, i) => `<li id="src-${l}-${i + 1}">${esc(s.name)}, ${s.year}. <a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.url.replace(/^https:\/\//, '').split('/')[0])}</a></li>`).join('\n')}\n</ol>`
    : `<p class="note">${l === 'fr' ? 'Cette fiche ne cite aucun chiffre, donc aucune source chiffrée.' : 'This page quotes no figure, so it cites no figure source.'}</p>`
}
<p class="updated">${T.updated} ${monthYear(p.updated, l)}.</p>
</section>`;
}

function careerPage(p) {
  const c = byId.get(p.id);
  const canonical = `${SITE}/metiers/${p.slug}`;
  const titles = {
    fr: `${c.title.fr} : fiche métier pour docteurs · L'Après-Thèse`.replace(' :', `${NB}:`),
    en: `${c.title.en}: career guide for PhDs · L'Après-Thèse`,
  };
  const description = `${p.fr.summary.split(/(?<=\.)\s/)[0]} Comment y entrer après une thèse, salaire, offres et pièges.`;
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Occupation',
    name: c.title.fr,
    alternateName: [c.title.en, ...p.titles.filter((t) => t !== c.title.fr && t !== c.title.en)],
    description: c.description.fr,
    occupationLocation: { '@type': 'Country', name: 'France' },
    qualifications: 'Doctorat',
    skills: p.fr.skills.map((s) => s.text).join(' ; '.replace(' ;', `${NB};`)),
    url: canonical,
  };
  return `${head({ title: titles.fr, description, canonical, jsonLd })}
<body>
<main>
${topBar(`<span aria-hidden="true">/</span><a class="crumb" href="/metiers/" data-fr="${L.fr.all}" data-en="${L.en.all}">${L.fr.all}</a>`)}

${section(p, c, 'fr')}

${section(p, c, 'en')}
</main>
${footer}
${langScript(titles)}
</body>
</html>
`;
}

// ── index page with filters and comparator ──────────
function indexPage() {
  const withPage = careers.filter((c) => pageById.has(c.id));
  const rest = careers.filter((c) => !pageById.has(c.id));
  const ordered = [...withPage, ...rest];
  const usedSectors = [...new Set(careers.map((c) => c.sector))];
  const sectorOpts = usedSectors.map((id) => `<option value="${esc(id)}" data-fr="${esc(sectorName(id, 'fr'))}" data-en="${esc(sectorName(id, 'en'))}">${esc(sectorName(id, 'fr'))}</option>`).join('');
  const fieldOptsHTML = fieldOpts
    .filter((f) => f.id !== 'other')
    .map((f) => `<option value="${f.id}" data-fr="${esc(f.label.fr)}" data-en="${esc(f.label.en)}">${esc(f.label.fr)}</option>`)
    .join('');
  const both = (fr, en) => `<span data-l="fr" lang="fr">${esc(fr)}</span><span data-l="en" lang="en">${esc(en)}</span>`;
  const cards = ordered
    .map((c) => {
      const p = pageById.get(c.id);
      const title = p
        ? `<a href="/metiers/${p.slug}">${both(c.title.fr, c.title.en)}</a>`
        : `${both(c.title.fr, c.title.en)} <span class="soon">${both(L.fr.soon, L.en.soon)}</span>`;
      const cmp = p
        ? `<label class="cmp"><input type="checkbox" value="${c.id}" aria-describedby="t-${c.id}"> ${both('Comparer', 'Compare')}</label>`
        : '';
      const words = [c.title.fr, c.title.en, c.description.fr, c.description.en, ...(p ? p.titles : [])].join(' ');
      return `<li class="card${p ? ' has-page' : ''}" data-id="${c.id}" data-sector="${esc(c.sector)}" data-fields="${esc((c.fields ?? ['any']).join(' '))}" data-q="${esc(fold(words))}">
<h3 id="t-${c.id}">${title}</h3>
<p class="card-m">${both(sectorName(c.sector, 'fr'), sectorName(c.sector, 'en'))}</p>
<p class="card-d">${both(c.description.fr, c.description.en)}</p>
${cmp}
</li>`;
    })
    .join('\n');

  const cmpData = Object.fromEntries(
    withPage.map((c) => {
      const p = pageById.get(c.id);
      const lang = (l) => ({
        title: c.title[l],
        summary: p[l].summary,
        routes: p[l].routes,
        salary: p[l].salary.items.map((i) => i.text),
        salaryNote: p[l].salary.note,
        notForYou: p[l].notForYou,
      });
      return [c.id, { slug: p.slug, fr: lang('fr'), en: lang('en') }];
    }),
  );

  const titles = { fr: `Les métiers après une thèse · L'Après-Thèse`, en: `Careers after a PhD · L'Après-Thèse` };
  const n = careers.length;
  const k = withPage.length;
  const extraCss = `html.js[lang="fr"] [data-l="en"],html.js[lang="en"] [data-l="fr"]{display:none}
html:not(.js) [data-l="en"]::before{content:' / '}
.filters{display:flex;flex-wrap:wrap;gap:12px 16px;align-items:flex-end;margin:1.25rem 0 .5rem}
.filters label{display:flex;flex-direction:column;font-size:14px;font-weight:700;color:var(--ink);gap:4px}
.filters input{font:inherit;font-weight:400;min-height:44px;padding:0 12px;border:1px solid var(--line);border-radius:10px;background:#fff;color:var(--ink);width:260px;max-width:100%}
.filters select{font:inherit;font-weight:400;min-height:44px;padding:0 10px;border:1px solid var(--line);border-radius:10px;background:#fff;color:var(--ink);max-width:100%}
.count{font-size:14.5px;margin:.25rem 0 1rem}
.cards{list-style:none;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:12px}
.card{margin:0;padding:14px 16px;border:1px solid var(--line);border-radius:12px;background:#fff;display:flex;flex-direction:column}
.card.has-page{border-color:#9FC9AE;background:#FBFDF9}
.card h3 a{color:var(--ink);text-decoration-color:var(--route)}
.card-m{font-size:13px;font-weight:700;color:var(--route);margin:.1rem 0 .35rem}
.card-d{font-size:14.5px;margin-bottom:.5rem}
.cmp{display:inline-flex;align-items:center;gap:8px;min-height:44px;margin-top:auto;font-size:14.5px;font-weight:600;color:var(--ink);cursor:pointer}
.cmp input{width:20px;height:20px;accent-color:var(--route)}
.cmp-bar{position:sticky;bottom:0;z-index:2;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px 12px;margin:1rem -12px 0;padding:10px 12px;background:var(--ink);color:#fff;border-radius:12px}
.cmp-bar p{color:#fff;margin:0;font-size:14.5px}
.btn{font:600 15px/1 'DM Sans',system-ui,sans-serif;min-height:44px;padding:0 16px;border-radius:10px;border:1px solid var(--line);background:#fff;color:var(--ink);cursor:pointer}
.btn-go{background:var(--mark);border-color:var(--mark)}
.btn:disabled{opacity:.5;cursor:not-allowed}
.cmp-out{margin-top:1.25rem;padding-top:.25rem;border-top:1px solid var(--line)}
.cmp-scroll{overflow-x:auto;-webkit-overflow-scrolling:touch;padding-bottom:6px}
.cmp-grid{display:grid;gap:12px}
.cmp-col{border:1px solid var(--line);border-radius:12px;padding:14px 16px;background:#fff}
.cmp-col h4{font-size:12.5px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--route);margin:1rem 0 .25rem}
.cmp-col p,.cmp-col li{font-size:14.5px}
.cmp-head{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}`;

  const compareScript = `var CMP=JSON.parse(document.getElementById('cmp-data').textContent);
  var LBL=${jsonForScript({
    fr: { inShort: 'En bref', routes: 'Comment y entrer', salary: 'Salaire', notForYou: "Ce n'est pas pour vous si…", page: 'Voir la fiche', count: '{n} métiers affichés', one: '1 métier affiché', sel: '{n} sur 3 sélectionnés', pick: 'Cochez 2 ou 3 métiers pour les comparer.' },
    en: { inShort: 'In short', routes: 'How to get in', salary: 'Salary', notForYou: 'Not for you if…', page: 'See the page', count: '{n} careers shown', one: '1 career shown', sel: '{n} of 3 selected', pick: 'Tick 2 or 3 careers to compare them.' },
  })};
  var cur='fr',open=false;
  function esc(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
  function picked(){var r=[],bs=document.querySelectorAll('.cmp input:checked');for(var i=0;i<bs.length;i++)r.push(bs[i].value);return r;}
  function filter(){
    var s=document.getElementById('f-sector').value,f=document.getElementById('f-field').value,n=0;
    var q=document.getElementById('f-q').value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().split(/\s+/).filter(Boolean);
    var cs=document.querySelectorAll('.card');
    for(var i=0;i<cs.length;i++){var c=cs[i],fs=c.getAttribute('data-fields').split(' '),t=c.getAttribute('data-q');
      var ok=(!s||c.getAttribute('data-sector')===s)&&(!f||fs.indexOf('any')>=0||fs.indexOf(f)>=0)&&q.every(function(w){return t.indexOf(w)>=0;});c.hidden=!ok;if(ok)n++;}
    document.getElementById('count').textContent=n===1?LBL[cur].one:LBL[cur].count.replace('{n}',n);
  }
  function bar(){
    var p=picked(),bs=document.querySelectorAll('.cmp input');
    for(var i=0;i<bs.length;i++)bs[i].disabled=!bs[i].checked&&p.length>=3;
    document.getElementById('cmp-state').textContent=p.length?LBL[cur].sel.replace('{n}',p.length):LBL[cur].pick;
    document.getElementById('cmp-go').disabled=p.length<2;
    document.getElementById('cmp-bar').hidden=!p.length;
    if(open)render();
  }
  function render(){
    var p=picked(),out=document.getElementById('cmp-out');
    if(p.length<2){out.hidden=true;open=false;return;}
    var L=LBL[cur],cols=p.map(function(id){var d=CMP[id][cur];
      var list=function(a){return '<ul>'+a.map(function(x){return '<li>'+esc(x)+'</li>';}).join('')+'</ul>';};
      return '<div class="cmp-col"><h3><a href="/metiers/'+CMP[id].slug+'">'+esc(d.title)+'</a></h3>'+
        '<h4>'+L.inShort+'</h4><p>'+esc(d.summary)+'</p>'+
        '<h4>'+L.routes+'</h4>'+list(d.routes)+
        '<h4>'+L.salary+'</h4>'+(d.salary.length?list(d.salary):'')+'<p>'+esc(d.salaryNote)+'</p>'+
        '<h4>'+esc(L.notForYou)+'</h4>'+list(d.notForYou)+'</div>';});
    var g=document.getElementById('cmp-grid');g.style.gridTemplateColumns='repeat('+p.length+',minmax(200px,1fr))';g.innerHTML=cols.join('');
    out.hidden=false;open=true;
  }
  function onLang(l){cur=l;
    var os=document.querySelectorAll('option[data-fr]');for(var i=0;i<os.length;i++)os[i].textContent=os[i].getAttribute('data-'+l);
    var qi=document.getElementById('f-q');if(qi)qi.placeholder=qi.getAttribute('data-ph-'+l);
    if(document.getElementById('count'))filter();if(document.getElementById('cmp-state'))bar();}
  document.addEventListener('change',function(e){var t=e.target;if(t.id==='f-sector'||t.id==='f-field')filter();else if(t.closest&&t.closest('.cmp'))bar();});
  document.addEventListener('input',function(e){if(e.target.id==='f-q')filter();});
  document.addEventListener('click',function(e){var t=e.target.closest?e.target.closest('button'):null;if(!t)return;
    if(t.id==='cmp-go'){render();var o=document.getElementById('cmp-out');o.scrollIntoView({behavior:'smooth',block:'start'});o.focus({preventScroll:true});}
    if(t.id==='cmp-close'){document.getElementById('cmp-out').hidden=true;open=false;}
    if(t.id==='cmp-clear'){var bs=document.querySelectorAll('.cmp input');for(var i=0;i<bs.length;i++)bs[i].checked=false;document.getElementById('cmp-out').hidden=true;open=false;bar();}
  });
`;

  return `${head({
    title: titles.fr,
    description: `Les ${n} métiers hors du monde académique du catalogue de L'Après-Thèse, à filtrer par secteur, par discipline ou par mot-clé, avec des fiches détaillées${NB}: accès après la thèse, salaire sourcé, offres.`,
    canonical: `${SITE}/metiers/`,
    type: 'website',
    extraCss,
  })}
<body>
<main class="wide">
${topBar()}

<h1>${both('Les métiers après une thèse', 'Careers after a PhD')}</h1>
<p class="lead">${both(
    `Les ${n} métiers hors du monde académique du catalogue du diagnostic, en entreprise et dans l'industrie. ${k} ont déjà une fiche détaillée (accès après une thèse, salaire sourcé, fiche de poste type, offres, pièges)${NB}; les autres arrivent.`,
    `The ${n} careers outside academia in the assessment catalogue, in companies and industry. ${k} already have a detailed page (how a PhD gets in, sourced salary, typical job ad, job offers, pitfalls); the others are coming.`,
  )}</p>

<div class="filters" role="search">
  <label for="f-q">${both('Rechercher', 'Search')}<input type="search" id="f-q" autocomplete="off" data-ph-fr="Un intitulé, un mot-clé…" data-ph-en="A job title, a keyword…" placeholder="Un intitulé, un mot-clé…"></label>
  <label for="f-sector">${both('Secteur', 'Sector')}<select id="f-sector"><option value="" data-fr="Tous les secteurs" data-en="All sectors">Tous les secteurs</option>${sectorOpts}</select></label>
  <label for="f-field">${both('Discipline', 'Field')}<select id="f-field"><option value="" data-fr="Toutes les disciplines" data-en="All fields">Toutes les disciplines</option>${fieldOptsHTML}</select></label>
</div>
<p class="count"><span id="count" aria-live="polite"></span> ${both(`Cochez «${NB}Comparer${NB}» sur 2 ou 3 fiches pour les voir côte à côte.`, 'Tick "Compare" on 2 or 3 pages to see them side by side.')}</p>

<div class="cmp-out" id="cmp-out" tabindex="-1" hidden>
  <div class="cmp-head"><h2>${both('Comparaison', 'Comparison')}</h2><button type="button" class="btn" id="cmp-close">${both('Fermer', 'Close')}</button></div>
  <div class="cmp-scroll"><div class="cmp-grid" id="cmp-grid"></div></div>
</div>

<ul class="cards">
${cards}
</ul>

<div class="cmp-bar" id="cmp-bar" hidden>
  <p id="cmp-state" aria-live="polite"></p>
  <div><button type="button" class="btn" id="cmp-clear">${both('Effacer', 'Clear')}</button> <button type="button" class="btn btn-go" id="cmp-go" disabled>${both('Comparer', 'Compare')}</button></div>
</div>

<p>${both('Vous ne savez pas par où commencer ? Le diagnostic gratuit classe ces métiers selon votre profil.'.replace(' ?', `${NB}?`), 'Not sure where to start? The free assessment ranks these careers for your profile.')}</p>
<a class="cta" href="/">${both(L.fr.cta, L.en.cta)}</a>
</main>
${footer}
<script type="application/json" id="cmp-data">${jsonForScript(cmpData)}</script>
${langScript(titles, compareScript)}
</body>
</html>
`;
}

// ── sitemap ─────────────────────────────────────────
function sitemap() {
  const path = join(ROOT, 'public/sitemap.xml');
  const prev = existsSync(path) ? readFileSync(path, 'utf8') : '';
  const prevMod = new Map([...prev.matchAll(/<loc>([^<]+)<\/loc>\s*<lastmod>([^<]+)<\/lastmod>/g)].map((m) => [m[1], m[2]]));
  const latest = pages.map((p) => p.updated).sort().at(-1) ?? '2026-12-19';
  const urls = [
    [`${SITE}/`, prevMod.get(`${SITE}/`) ?? latest],
    [`${SITE}/methode`, prevMod.get(`${SITE}/methode`) ?? latest],
    [`${SITE}/privacy`, prevMod.get(`${SITE}/privacy`) ?? latest],
    [`${SITE}/metiers/`, latest],
    ...[...pages].sort((a, b) => a.slug.localeCompare(b.slug)).map((p) => [`${SITE}/metiers/${p.slug}`, p.updated]),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(([loc, mod]) => `  <url>\n    <loc>${loc}</loc>\n    <lastmod>${mod}</lastmod>\n  </url>`).join('\n')}
</urlset>
`;
}

// ── write ───────────────────────────────────────────
const outDir = join(ROOT, 'public/metiers');
mkdirSync(outDir, { recursive: true });
// pages of careers that left the catalogue (or lost their content file) are removed
const keep = new Set(['index.html', ...pages.map((p) => `${p.slug}.html`)]);
for (const f of readdirSync(outDir)) if (f.endsWith('.html') && !keep.has(f)) unlinkSync(join(outDir, f));
const slugs = new Set();
for (const p of pages) {
  if (slugs.has(p.slug)) throw new Error(`duplicate slug ${p.slug}`);
  slugs.add(p.slug);
  writeFileSync(join(outDir, `${p.slug}.html`), careerPage(p));
}
writeFileSync(join(outDir, 'index.html'), indexPage());
const map = Object.fromEntries([...pages].sort((a, b) => a.id.localeCompare(b.id)).map((p) => [p.id, p.slug]));
writeFileSync(join(outDir, 'pages.json'), JSON.stringify(map, null, 2) + '\n');
writeFileSync(join(ROOT, 'public/sitemap.xml'), sitemap());
console.log(`${pages.length} career pages, index of ${careers.length} careers, pages.json, sitemap.xml`);
