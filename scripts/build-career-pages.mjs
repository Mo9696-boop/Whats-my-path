// Builds the static career pages from content/careers/<id>.json and content/seed/careers.json.
// Writes public/metiers/<slug>.html, public/metiers/index.html, public/metiers/pages.json and public/sitemap.xml.
// Usage: node scripts/build-career-pages.mjs   (no dependency beyond Node)
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync, unlinkSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SITE, NB, esc, jsonForScript, head, topBar, footer, langScript } from './page-chrome.mjs';

/** Current offers from Adzuna on career pages. Switch on once ADZUNA_APP_ID and ADZUNA_APP_KEY are set on Cloudflare. */
const LIVE_JOBS = false;

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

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
const access = readJson('content/seed/career-access.json');

// ── helpers ─────────────────────────────────────────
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

// ── labels ──────────────────────────────────────────
const L = {
  fr: {
    open: `Ouvert à${NB}:`,
    inShort: 'En bref',
    week: 'Une semaine type',
    skills: 'Compétences et outils',
    phd: 'acquis en recherche',
    entry: "Ce qu'il faut pour entrer",
    entryNote: "D'après l'annonce la plus accessible parmi celles que j'ai lues.",
    degree: { label: 'Diplôme', bachelor: 'dès la licence (bac +3)', master: "master ou diplôme d'ingénieur (bac +5)", phd: 'doctorat', unstated: 'aucun niveau précis dans les annonces lues' },
    phdSome: 'certaines annonces exigent un doctorat',
    withMaster: `Avec un master, regardez plutôt${NB}:`,
    exp: { label: 'Expérience', open: 'débutant accepté', years: (n) => `environ ${n} an${n > 1 ? 's' : ''} hors recherche universitaire`, mixed: 'davantage dans d’autres annonces'.replace('’', "'") },
    withPhd: (e) => `${e} avec un doctorat`,
    withMasterExp: (e) => `avec un master, ${e}`,
    first: `Étape possible avant${NB}:`,
    special: 'Titre particulier',
    specialSome: 'demandé dans des annonces lues',
    card: { bachelor: 'Dès la licence', master: 'Dès le master', phd: 'Doctorat demandé', unstated: 'Diplôme non précisé', open: 'débutant accepté', some: 'première expérience', senior: 'poste confirmé' },
    titles: 'Intitulés à chercher',
    routes: 'Comment y entrer',
    salary: "Salaire d'embauche",
    employers: 'Employeurs types en France',
    edge: 'Ce qui fait la différence au recrutement',
    pitfalls: 'Les pièges',
    notForYou: "Ce n'est pas pour vous si…",
    thisWeek: 'Cette semaine',
    jobs: 'Voir des offres',
    adOpen: 'Voir une fiche de poste type',
    adNote: `Fiche de poste type, rédigée à partir de plusieurs offres réelles consultées en {month}.`,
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
    prep: "Préparer l'entretien pour ce métier",
    check: "Vérifier une offre avec mon profil",
    live: 'Afficher les offres du moment',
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
    phd: 'from research',
    entry: 'What it takes to get in',
    entryNote: 'Based on the most accessible of the ads I read.',
    degree: { label: 'Degree', bachelor: "from a bachelor's degree", master: "master's or engineering degree", phd: 'doctorate', unstated: 'no clear level in the ads read' },
    phdSome: 'some ads require a doctorate',
    withMaster: "With a master's, look instead at:",
    exp: { label: 'Experience', open: 'beginners accepted', years: (n) => `about ${n} year${n > 1 ? 's' : ''} outside academic research`, mixed: 'more in other ads' },
    withPhd: (e) => `${e} with a doctorate`,
    withMasterExp: (e) => `with a master's degree, ${e}`,
    first: 'Possible step before:',
    special: 'Specific qualification',
    specialSome: 'asked for in ads I read',
    card: { bachelor: "From a bachelor's", master: "From a master's", phd: 'Doctorate required', unstated: 'Degree not stated', open: 'beginners accepted', some: 'some experience', senior: 'experienced post' },
    titles: 'Job titles to search for',
    routes: 'How to get in',
    salary: 'Starting salary',
    employers: 'Typical employers in France',
    edge: 'What makes the difference when hiring',
    pitfalls: 'Pitfalls',
    notForYou: 'Not for you if…',
    thisWeek: 'This week',
    jobs: 'See job offers',
    adOpen: 'See a typical job ad',
    adNote: 'A typical job ad, written from several real ads consulted in {month}.',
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
    prep: 'Prepare the interview for this career',
    check: 'Check a job ad against my profile',
    live: 'Show current offers',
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

/** « débutant accepté », or both answers when a doctorate opens the career sooner than a master's degree. */
function experience(a, T, l) {
  const own = a.entry === 'open' ? T.exp.open : T.exp.years(a.years);
  if (!a.masterYears) return own;
  return `${T.withPhd(own)}${l === 'fr' ? `${NB};` : ';'} ${T.withMasterExp(T.exp.years(a.masterYears))}`;
}

/** Degree and experience asked, from career-access.json: the same facts the assessment uses. */
function entryHTML(id, l) {
  const a = access[id];
  const T = L[l];
  const col = l === 'fr' ? `${NB}:` : ':';
  const links = a.bridge
    .filter((b) => a.degree !== 'phd' || access[b].degree !== 'phd')
    .map((b) => (pageById.has(b) ? `<a href="/metiers/${pageById.get(b).slug}">${esc(byId.get(b).title[l])}</a>` : esc(byId.get(b).title[l])))
    .join(', ');
  const rows = [
    `<strong>${T.degree.label}${col}</strong> ${esc(T.degree[a.degree])}${a.phdSome ? ` (${T.phdSome})` : ''}`,
    `<strong>${T.exp.label}${col}</strong> ${esc(experience(a, T, l))}${a.mixed && !a.phdSome && !a.masterYears ? ` (${esc(T.exp.mixed)})` : ''}`,
  ];
  if (a.credential) rows.push(`<strong>${T.special}${col}</strong> ${esc(a.credential.label[l])}${a.credential.always ? '' : ` (${T.specialSome})`}`);
  if (a.degree === 'phd') rows.push(`<strong>${T.withMaster}</strong> ${links}`);
  else if (a.entry === 'senior') rows.push(`<strong>${T.first}</strong> ${links}`);
  return `<h2>${T.entry}</h2>
<ul class="entry">
${rows.map((r) => `<li>${r}</li>`).join('\n')}
</ul>
<p class="note">${T.entryNote}</p>`;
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

${entryHTML(p.id, l)}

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
${LIVE_JOBS ? `<div class="live" data-career="${p.id}"><button type="button" class="live-go">${T.live}</button><div class="live-out" role="status"></div></div>
` : ''}<ul class="jobs apply">
<li><a href="/offre">${T.check}</a></li>
<li><a href="/entretien?metier=${p.id}">${T.prep}</a></li>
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

const LIVE_CSS = `.live{margin:0 0 1rem}
.live-go{font:600 16px/1.2 'DM Sans',system-ui,sans-serif;min-height:48px;padding:12px 20px;border:0;border-radius:12px;background:var(--route);color:#fff;cursor:pointer}
.live-out ul{list-style:none;padding:0;margin:.5rem 0}
.live-out li{padding:12px 0;border-top:1px solid var(--line);margin:0}
.live-out p{margin:0;font-size:15px}
.adz{display:inline-flex;align-items:center;min-width:116px;min-height:24px;font-size:15px;font-weight:700}`;
/** Offers are fetched on click only: Adzuna's free plan has a monthly quota. Its terms ask for a linked label on each ad. */
const LIVE_SCRIPT = `var LV={fr:{wait:'Recherche des offres…',none:'Aucune offre récente trouvée pour ce métier. Essayez les liens ci-dessus.',err:'Les offres ne sont pas disponibles pour le moment. Essayez les liens ci-dessus.',on:'publiée le'},en:{wait:'Looking for offers…',none:'No recent offer found for this career. Try the links above.',err:'Offers are not available right now. Try the links above.',on:'posted on'}};
  document.addEventListener('click',function(e){
    var b=e.target.closest?e.target.closest('.live-go'):null;if(!b)return;
    var box=b.parentNode,out=box.querySelector('.live-out'),l=lang;b.hidden=true;out.textContent=LV[l].wait;
    function node(tag,text){var n=document.createElement(tag);if(text)n.textContent=text;return n;}
    function link(href,text){var a=node('a',text);a.href=href;a.target='_blank';a.rel='noopener';return a;}
    fetch('/api/jobs/'+box.getAttribute('data-career')).then(function(r){if(!r.ok)throw 0;return r.json();}).then(function(d){
      if(!d.jobs.length){out.textContent=LV[l].none;return;}
      var ul=node('ul');
      d.jobs.forEach(function(j){var li=node('li'),p=node('p');p.appendChild(link(j.url,j.title));li.appendChild(p);
        li.appendChild(node('p',[j.company,j.place,LV[l].on+' '+new Date(j.created+'T12:00:00').toLocaleDateString(l==='fr'?'fr-FR':'en-GB')].filter(Boolean).join(', ')));
        var a=link('https://www.adzuna.fr','Adzuna');a.className='adz';li.appendChild(a);ul.appendChild(li);});
      out.textContent='';out.appendChild(ul);
    }).catch(function(){out.textContent=LV[l].err;b.hidden=false;});
  });
`;

function careerPage(p) {
  const c = byId.get(p.id);
  const canonical = `${SITE}/metiers/${p.slug}`;
  const titles = {
    fr: `${c.title.fr} : fiche métier après un master ou une thèse · L'Après-Thèse`.replace(' :', `${NB}:`),
    en: `${c.title.en}: career guide after a master's or a PhD · L'Après-Thèse`,
  };
  const description = `${p.fr.summary.split(/(?<=\.)\s/)[0]} Comment y entrer après un master ou une thèse, salaire, offres et pièges.`;
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Occupation',
    name: c.title.fr,
    alternateName: [c.title.en, ...p.titles.filter((t) => t !== c.title.fr && t !== c.title.en)],
    description: c.description.fr,
    occupationLocation: { '@type': 'Country', name: 'France' },
    qualifications: L.fr.degree[access[p.id].degree],
    skills: p.fr.skills.map((s) => s.text).join(' ; '.replace(' ;', `${NB};`)),
    url: canonical,
  };
  return `${head({ title: titles.fr, description, canonical, jsonLd, extraCss: LIVE_JOBS ? LIVE_CSS : '' })}
<body>
<main>
${topBar(`<span aria-hidden="true">/</span><a class="crumb" href="/metiers/" data-fr="${L.fr.all}" data-en="${L.en.all}">${L.fr.all}</a>`)}

${section(p, c, 'fr')}

${section(p, c, 'en')}
</main>
${footer}
${langScript(titles, LIVE_JOBS ? LIVE_SCRIPT : '')}
</body>
</html>
`;
}

/** public/metiers/data/<id>.json: the career page's content for the comparison, /entretien and the interview AI. */
function careerData(p) {
  const text = (l) => {
    const x = p[l];
    return {
      title: byId.get(p.id).title[l],
      summary: x.summary,
      week: x.week,
      skills: x.skills.map((k) => ({ text: k.text, phd: !!k.phd })),
      routes: x.routes,
      salary: x.salary.items.map((i) => i.text),
      salaryNote: x.salary.note,
      employers: x.employers,
      edge: x.edge,
      pitfalls: x.pitfalls,
      notForYou: x.notForYou,
      missions: x.jobAd.missions,
      profile: x.jobAd.profile,
    };
  };
  return { id: p.id, slug: p.slug, search: p.search, fr: text('fr'), en: text('en') };
}

/** Filter « Mon niveau »: m = open to a master's degree, m0 and d0 = first posts for a master's or a doctorate. */
function levels(id) {
  const a = access[id];
  const m = a.degree !== 'phd' && !a.credential?.always;
  const open = a.entry === 'open' && !a.credential?.always;
  return [m && 'm', m && open && !a.masterYears && 'm0', open && 'd0'].filter(Boolean).join(' ');
}
const cardEntry = (id, l) => {
  const a = access[id];
  const T = L[l];
  return `${T.card[a.degree]}, ${a.masterYears && a.entry === 'open' ? T.withPhd(T.card.open) : T.card[a.entry]}`;
};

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
      return `<li class="card${p ? ' has-page' : ''}" data-id="${c.id}" data-sector="${esc(c.sector)}" data-fields="${esc((c.fields ?? ['any']).join(' '))}" data-q="${esc(fold(words))}" data-lv="${levels(c.id)}">
<h3 id="t-${c.id}">${title}</h3>
<p class="card-m">${both(sectorName(c.sector, 'fr'), sectorName(c.sector, 'en'))}</p>
<p class="card-e">${both(cardEntry(c.id, 'fr'), cardEntry(c.id, 'en'))}</p>
<p class="card-d">${both(c.description.fr, c.description.en)}</p>
${cmp}
</li>`;
    })
    .join('\n');

  const comparable = withPage.map((c) => c.id);

  const titles = { fr: `Les métiers après un master ou une thèse · L'Après-Thèse`, en: `Careers after a master's or a PhD · L'Après-Thèse` };
  const n = careers.length;
  const extraCss = `html.js[lang="fr"] [data-l="en"],html.js[lang="en"] [data-l="fr"]{display:none}
html:not(.js) [data-l="en"]::before{content:' / '}
.filters{display:flex;flex-wrap:wrap;gap:12px 16px;align-items:flex-end;margin:1.25rem 0 .5rem}
.filters label{max-width:100%;min-width:0;display:flex;flex-direction:column;font-size:14px;font-weight:700;color:var(--ink);gap:4px}
.filters input{font:inherit;font-weight:400;min-height:44px;padding:0 12px;border:1px solid var(--line);border-radius:10px;background:#fff;color:var(--ink);width:260px;max-width:100%}
.filters label span{max-width:100%}
.filters select{font:inherit;font-weight:400;min-height:44px;padding:0 10px;border:1px solid var(--line);border-radius:10px;background:#fff;color:var(--ink);max-width:100%}
.count{font-size:14.5px;margin:.25rem 0 1rem}
.cards{list-style:none;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:12px}
.card{margin:0;padding:14px 16px;border:1px solid var(--line);border-radius:12px;background:#fff;display:flex;flex-direction:column}
.card[hidden]{display:none}
.card.has-page{border-color:#9FC9AE;background:#FBFDF9}
.card h3 a{color:var(--ink);text-decoration-color:var(--route)}
.card-m{font-size:13px;font-weight:700;color:var(--route);margin:.1rem 0 .35rem}
.card-e{font-size:13.5px;color:var(--ink);margin:0 0 .35rem}
.card-d{font-size:14.5px;margin-bottom:.5rem}
.cmp{display:inline-flex;align-items:center;gap:8px;min-height:44px;margin-top:auto;font-size:14.5px;font-weight:600;color:var(--ink);cursor:pointer}
.cmp input{width:20px;height:20px;accent-color:var(--route)}
.cmp-bar{position:sticky;bottom:0;z-index:2;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px 12px;margin:1rem -12px 0;padding:10px 12px;background:var(--ink);color:#fff;border-radius:12px}
.cmp-bar[hidden]{display:none}
.cmp-bar p{color:#fff;margin:0;font-size:14.5px}
.btn{font:600 15px/1 'DM Sans',system-ui,sans-serif;min-height:44px;padding:0 16px;border-radius:10px;border:1px solid var(--line);background:#fff;color:var(--ink);cursor:pointer}
.btn-go{background:var(--mark);border-color:var(--mark)}
.btn:disabled{opacity:.5;cursor:not-allowed}
.cmp-out{margin-top:1.25rem;padding-top:.25rem;border-top:1px solid var(--line)}
.cmp-scroll{overflow-x:auto;-webkit-overflow-scrolling:touch;padding-bottom:6px}
.cmp-t{border-collapse:collapse;width:100%;table-layout:fixed}
.cmp-t th,.cmp-t td{vertical-align:top;text-align:left;padding:12px 14px;border-top:1px solid var(--line)}
.cmp-t thead th{border-top:0;font:600 18px/1.25 'Fraunces',Georgia,serif}
.cmp-t tbody th{font-size:14px;font-weight:700;color:var(--ink)}
.cmp-t .c0{width:132px}
.cmp-t p,.cmp-t li{font-size:14.5px;line-height:1.55;margin-bottom:.4rem}
.cmp-t ul{padding-left:1.1rem;margin:0}
.cmp-share{display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center;margin-top:1rem}
@media (max-width:700px){.cmp-t .c0{width:96px}.cmp-t th,.cmp-t td{padding:10px 8px}}
.cmp-head{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}`;

  const compareScript = `var SHEETS={},KNOWN=${jsonForScript(comparable)};
  var LBL=${jsonForScript({
    fr: { rows: { summary: 'En bref', week: 'Une semaine type', has: 'Déjà acquis en recherche', learn: 'À apprendre', routes: 'Comment y entrer', salary: 'Salaire', employers: 'Employeurs', pitfalls: 'Les pièges', notForYou: "Ce n'est pas pour vous si…" }, topic: 'Critère', load: 'Chargement…', err: "La comparaison n'a pas pu être chargée. Réessayez.", link: 'Copier le lien de cette comparaison', copied: 'Lien copié', manual: `Copiez l'adresse affichée dans la barre du navigateur.`, count: '{n} métiers affichés.', one: '1 métier affiché.', sel: '{n} sur 3 sélectionnés', pick: 'Cochez 2 ou 3 métiers pour les comparer.' },
    en: { rows: { summary: 'In short', week: 'A typical week', has: 'Already from research', learn: 'To learn', routes: 'How to get in', salary: 'Salary', employers: 'Employers', pitfalls: 'Pitfalls', notForYou: 'Not for you if…' }, topic: 'Topic', load: 'Loading…', err: 'The comparison could not be loaded. Try again.', link: 'Copy the link to this comparison', copied: 'Link copied', manual: 'Copy the address shown in the browser bar.', count: '{n} careers shown.', one: '1 career shown.', sel: '{n} of 3 selected', pick: 'Tick 2 or 3 careers to compare them.' },
  })};
  var cur='fr',open=false,asked=false,jump=false;
  function esc(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
  function picked(){var r=[],bs=document.querySelectorAll('.cmp input:checked');for(var i=0;i<bs.length;i++)r.push(bs[i].value);return r;}
  function filter(){
    var s=document.getElementById('f-sector').value,f=document.getElementById('f-field').value,v=document.getElementById('f-level').value,n=0;
    var q=document.getElementById('f-q').value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().split(/\\s+/).filter(Boolean);
    var cs=document.querySelectorAll('.card');
    for(var i=0;i<cs.length;i++){var c=cs[i],fs=c.getAttribute('data-fields').split(' '),t=c.getAttribute('data-q'),lv=c.getAttribute('data-lv').split(' ');
      var ok=(!s||c.getAttribute('data-sector')===s)&&(!f||fs.indexOf('any')>=0||fs.indexOf(f)>=0)&&(!v||lv.indexOf(v)>=0)&&q.every(function(w){return t.indexOf(w)>=0;});c.hidden=!ok;if(ok)n++;}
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
  function setUrl(ids){try{history.replaceState(null,'',ids.length?'?comparer='+ids.join(','):location.pathname);}catch(e){}}
  function shut(){document.getElementById('cmp-out').hidden=true;open=false;setUrl([]);}
  function render(){
    var p=picked(),out=document.getElementById('cmp-out'),g=document.getElementById('cmp-grid'),L=LBL[cur];
    if(p.length<2){shut();return;}
    out.hidden=false;open=true;setUrl(p);document.getElementById('cmp-msg').textContent='';document.getElementById('cmp-link').textContent=L.link;
    var miss=p.filter(function(id){return !SHEETS[id];});
    if(miss.length){
      g.textContent=L.load;
      Promise.all(miss.map(function(id){return fetch('/metiers/data/'+id+'.json').then(function(r){if(!r.ok)throw 0;return r.json();}).then(function(d){SHEETS[id]=d;});}))
        .then(function(){if(open)render();},function(){g.textContent=LBL[cur].err;});
      return;
    }
    var list=function(a){return a.length?'<ul>'+a.map(function(x){return '<li>'+esc(x)+'</li>';}).join('')+'</ul>':'';};
    var names=function(a,phd){return list(a.filter(function(x){return x.phd===phd;}).map(function(x){return x.text;}));};
    var cell={summary:function(d){return '<p>'+esc(d.summary)+'</p>';},has:function(d){return names(d.skills,true);},learn:function(d){return names(d.skills,false);},
      salary:function(d){return list(d.salary)+'<p>'+esc(d.salaryNote)+'</p>';}};
    var cols=p.map(function(id){return SHEETS[id];});
    g.innerHTML='<table class="cmp-t" style="min-width:'+(p.length*170+110)+'px"><thead><tr><th scope="col" class="c0">'+L.topic+'</th>'+
      cols.map(function(c){return '<th scope="col"><a href="/metiers/'+c.slug+'">'+esc(c[cur].title)+'</a></th>';}).join('')+'</tr></thead><tbody>'+
      Object.keys(L.rows).map(function(k){return '<tr><th scope="row">'+esc(L.rows[k])+'</th>'+cols.map(function(c){return '<td>'+(cell[k]?cell[k](c[cur]):list(c[cur][k]))+'</td>';}).join('')+'</tr>';}).join('')+'</tbody></table>';
    if(jump){jump=false;out.scrollIntoView({block:'start'});}
  }
  function onLang(l){cur=l;
    var os=document.querySelectorAll('option[data-fr]');for(var i=0;i<os.length;i++)os[i].textContent=os[i].getAttribute('data-'+l);
    var qi=document.getElementById('f-q');if(qi)qi.placeholder=qi.getAttribute('data-ph-'+l);
    if(!asked){asked=true;
      var ids=(new URLSearchParams(location.search).get('comparer')||'').split(',').filter(function(x,i,a){return KNOWN.indexOf(x)>=0&&a.indexOf(x)===i;}).slice(0,3);
      if(ids.length>1){ids.forEach(function(x){document.querySelector('.cmp input[value="'+x+'"]').checked=true;});open=true;jump=true;}}
    if(document.getElementById('count'))filter();if(document.getElementById('cmp-state'))bar();}
  document.addEventListener('change',function(e){var t=e.target;if(t.id==='f-sector'||t.id==='f-field'||t.id==='f-level')filter();else if(t.closest&&t.closest('.cmp'))bar();});
  document.addEventListener('input',function(e){if(e.target.id==='f-q')filter();});
  document.addEventListener('click',function(e){var t=e.target.closest?e.target.closest('button'):null;if(!t)return;
    if(t.id==='cmp-go'){render();var o=document.getElementById('cmp-out');o.scrollIntoView({behavior:'smooth',block:'start'});o.focus({preventScroll:true});}
    if(t.id==='cmp-close')shut();
    if(t.id==='cmp-link'){var m=document.getElementById('cmp-msg');if(navigator.clipboard)navigator.clipboard.writeText(location.href).then(function(){m.textContent=LBL[cur].copied;},function(){m.textContent=LBL[cur].manual;});else m.textContent=LBL[cur].manual;}
    if(t.id==='cmp-clear'){var bs=document.querySelectorAll('.cmp input');for(var i=0;i<bs.length;i++)bs[i].checked=false;shut();bar();}
  });
`;

  return `${head({
    title: titles.fr,
    description: `Les ${n} métiers hors du monde académique du catalogue de L'Après-Thèse, à filtrer par secteur, par discipline ou par mot-clé, avec des fiches détaillées${NB}: diplôme et expérience demandés, salaire sourcé, offres.`,
    canonical: `${SITE}/metiers/`,
    type: 'website',
    extraCss,
  })}
<body>
<main class="wide">
${topBar()}

<h1>${both('Les métiers après un master ou une thèse', "Careers after a master's or a PhD")}</h1>
<p class="lead">${both(
    `Les ${n} métiers hors du monde académique du catalogue du diagnostic, en entreprise et dans l'industrie. Chaque fiche indique le diplôme et l'expérience demandés, le salaire quand une source fiable existe, une fiche de poste type, les offres et les pièges.`,
    `The ${n} careers outside academia in the assessment catalogue, in companies and industry. Each page covers the degree and experience asked for, the salary when a reliable source exists, a typical job ad, job offers and pitfalls.`,
  )}</p>

<div class="filters" role="search">
  <label for="f-q">${both('Rechercher', 'Search')}<input type="search" id="f-q" autocomplete="off" data-ph-fr="Un intitulé, un mot-clé…" data-ph-en="A job title, a keyword…" placeholder="Un intitulé, un mot-clé…"></label>
  <label for="f-level">${both('Mon niveau', 'My level')}<select id="f-level">${[['', 'Tous les niveaux', 'All levels'], ['m', 'Master', "Master's"], ['m0', 'Master, sans expérience', "Master's, no experience"], ['d0', 'Doctorat, sans expérience', 'Doctorate, no experience']].map(([v, fr, en]) => `<option value="${v}" data-fr="${esc(fr)}" data-en="${esc(en)}">${esc(fr)}</option>`).join('')}</select></label>
  <label for="f-sector">${both('Secteur', 'Sector')}<select id="f-sector"><option value="" data-fr="Tous les secteurs" data-en="All sectors">Tous les secteurs</option>${sectorOpts}</select></label>
  <label for="f-field">${both('Discipline', 'Field')}<select id="f-field"><option value="" data-fr="Toutes les disciplines" data-en="All fields">Toutes les disciplines</option>${fieldOptsHTML}</select></label>
</div>
<p class="count"><span id="count" aria-live="polite"></span> ${both(`Cochez «${NB}Comparer${NB}» sur 2 ou 3 fiches pour les voir côte à côte.`, 'Tick "Compare" on 2 or 3 pages to see them side by side.')}</p>

<div class="cmp-out" id="cmp-out" tabindex="-1" hidden>
  <div class="cmp-head"><h2>${both('Comparaison', 'Comparison')}</h2><button type="button" class="btn" id="cmp-close">${both('Fermer', 'Close')}</button></div>
  <div class="cmp-scroll" id="cmp-grid" tabindex="0"></div>
  <div class="cmp-share"><button type="button" class="btn" id="cmp-link"></button><span id="cmp-msg" role="status"></span></div>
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
    [`${SITE}/dictionnaire`, prevMod.get(`${SITE}/dictionnaire`) ?? '2026-12-20'],
    ...['offre', 'cv', 'entretien'].map((k) => [`${SITE}/${k}`, prevMod.get(`${SITE}/${k}`) ?? '2026-12-23']),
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

// Retired careers: Cloudflare keeps serving deleted pages from its cache for up to a week, and old links may exist.
const retired = readdirSync(join(ROOT, 'content/careers-retired')).filter((f) => f.endsWith('.json')).map((f) => readJson(`content/careers-retired/${f}`)).sort((a, b) => (a.slug < b.slug ? -1 : 1));
writeFileSync(join(ROOT, 'public/_redirects'), retired.map((r) => `/metiers/${r.slug} /metiers/${r.replacedBy ? readJson(`content/careers/${r.replacedBy}.json`).slug : ''} 302\n`).join(''));
const slugs = new Set();
for (const p of pages) {
  if (slugs.has(p.slug)) throw new Error(`duplicate slug ${p.slug}`);
  slugs.add(p.slug);
  writeFileSync(join(outDir, `${p.slug}.html`), careerPage(p));
}
const dataDir = join(outDir, 'data');
mkdirSync(dataDir, { recursive: true });
for (const f of readdirSync(dataDir)) if (f.endsWith('.json') && !pageById.has(f.slice(0, -5))) unlinkSync(join(dataDir, f));
for (const p of pages) writeFileSync(join(dataDir, `${p.id}.json`), JSON.stringify(careerData(p)) + '\n');
writeFileSync(join(outDir, 'index.html'), indexPage());
const map = Object.fromEntries([...pages].sort((a, b) => a.id.localeCompare(b.id)).map((p) => [p.id, p.slug]));
writeFileSync(join(outDir, 'pages.json'), JSON.stringify(map, null, 2) + '\n');
writeFileSync(join(ROOT, 'public/sitemap.xml'), sitemap());
console.log(`${pages.length} career pages, index of ${careers.length} careers, pages.json, sitemap.xml`);
