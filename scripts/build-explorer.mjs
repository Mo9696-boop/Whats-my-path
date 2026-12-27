// Builds /explorer (skills, regions, employers, offers and training for one career) and /publications, with their data:
//   public/ref/metiers/<career id>.json, public/ref/bmo/<family>.json, and content/referentiels/offers.json (read by /api/offers)
// Sources: content/referentiels/ (written by scripts/refresh-data.mjs, except mapping.txt and naf.json, written by hand).
// Behaviour: public/app/explorer.js and public/app/publications.js. Usage: node scripts/build-explorer.mjs
import { readFileSync, writeFileSync, mkdirSync, readdirSync, unlinkSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { esc, jsonForScript } from './page-chrome.mjs';
import { both, otherTitles, page, nb } from './build-apply.mjs';
import { readMapping } from './refresh-data.mjs';
import { adWords, jobLinks } from './job-links.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const readJson = (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));
const REF = 'content/referentiels';

export function references() {
  return { mapping: readMapping(readFileSync(join(ROOT, REF, 'mapping.txt'), 'utf8')), naf: readJson(`${REF}/naf.json`), employers: readJson(`${REF}/employers.json`), rome: readJson(`${REF}/rome.json`), esco: readJson(`${REF}/esco.json`), bmo: readJson(`${REF}/bmo.json`) };
}
const careers = () => readJson('content/seed/careers.json').filter((c) => c.published);

/** The file runs sentences together (« … ces données Développe des… »): puts back the full stop before a verb that opens one. */
export const sentences = (s) => (s.replace(/(?<=[a-zà-ÿ)]) (?=(?:Peut [a-z]|(?!Environnement|Science|Responsable|Intermédiaire|Recherche|Développement)[A-ZÉ][a-zà-ÿ]+[etd] (?:(?:à|aux?|avec|en|et|les?|la|des|ses|son|une?|ainsi)(?= )|l'|d')))/g, '. ') + '.').replace(/\.\.$/, '.');

/** What /explorer loads for one career. A European occupation marked « r » in mapping.txt is not shown. */
export function careerRef(m, r, asks) {
  const p = readJson(`content/careers/${m.id}.json`), s = r.rome.sheets[m.rome];
  const near = s.near.map((n) => ({ title: n.title, careers: r.mapping.filter((x) => x.rome === n.code && x.romeLevel !== 'r').map((x) => x.id).slice(0, 3) }));
  return {
    id: m.id, slug: p.slug, titles: p.titles, training: m.training, fap: m.fap, asks,
    rome: { code: m.rome, level: m.romeLevel, title: s.title, definition: sentences(s.definition), names: s.names, core: s.core, other: s.other, know: s.know, near },
    esco: m.esco && m.escoLevel !== 'r' ? { level: m.escoLevel, ...r.esco.occupations[m.esco] } : null,
    employers: m.employers.map((g) => ({ id: g, ...r.naf[g] })),
    checked: (r.employers[m.id]?.employers ?? []).map(({ name, fr, en, url, closed }) => ({ name, fr, en, ...(closed ? {} : { url }) })),
    links: jobLinks(p).map(({ name, url, abg }) => ({ name, url, ...(abg ? { abg } : {}) })),
  };
}

/** Words /api/offers sends to France Travail for each career. */
export const offerWords = (r) => Object.fromEntries(r.mapping.map((m) => [m.id, adWords(readJson(`content/careers/${m.id}.json`))]));

const select = (id, label, options, attr = '') => `<div class="field"><label for="${id}">${label}</label><select id="${id}"${attr}>${options}</select></div>`;
const opt = (v, fr, en, attr = '') => `<option value="${esc(v)}" data-fr="${esc(nb(fr))}" data-en="${esc(en)}"${attr}>${esc(nb(fr))}</option>`;

const CSS = `<style>
.x-top{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:0 20px}
.x{border-top:1px solid var(--line)}
.x:last-of-type{border-bottom:1px solid var(--line)}
.x>summary{cursor:pointer;padding:14px 0;list-style:none;display:grid;grid-template-columns:1fr auto;gap:0 12px;align-items:center}
.x>summary::-webkit-details-marker{display:none}
.x>summary::after{content:'+';grid-row:1/3;grid-column:2;font:600 24px/1 'DM Sans',system-ui,sans-serif;color:var(--route)}
.x[open]>summary::after{content:'–'}
.x>summary:focus-visible{outline:3px solid var(--ink);outline-offset:2px;border-radius:6px}
.x>summary h2{margin:0;grid-column:1}
.x>summary p{margin:0;grid-column:1;font-size:15px}
.x-b{padding:0 0 22px}
.x-b h3{margin:1.3rem 0 .3rem}
.src{font-size:14px;margin:1rem 0 0}
.box{background:#FFFBE6;border:1px solid #F2E3A0;border-radius:10px;padding:10px 14px;color:var(--ink)}
.sk{list-style:none;padding:0;margin:0}
.sk li{display:flex;flex-wrap:wrap;gap:6px 14px;align-items:center;justify-content:space-between;padding:10px 0;margin:0;border-top:1px solid var(--line);color:var(--ink)}
.sk li>span{flex:1 1 280px}
.sk-b{display:flex;gap:6px}
.sk-b button{font:600 14px/1.1 'DM Sans',system-ui,sans-serif;min-height:44px;padding:0 11px;border:1px solid #8A9A8C;border-radius:10px;background:#fff;color:var(--ink);cursor:pointer}
.sk-b button[aria-pressed="true"]{background:var(--route);border-color:var(--route);color:#fff}
.x-scroll{overflow-x:auto}
.reg{border-collapse:collapse;width:100%}
.reg th,.reg td{text-align:left;padding:8px 10px 8px 0;border-top:1px solid var(--line);color:var(--ink);font-weight:400;font-size:15px}
.reg thead th{font-weight:700;border-top:0}
.reg .n{text-align:right;font-variant-numeric:tabular-nums}.reg td.n{white-space:nowrap}
.reg tr.me th,.reg tr.me td{font-weight:700;background:var(--soft)}
.reg .bar{display:block;height:6px;border-radius:3px;background:var(--route);margin-top:4px;min-width:2px}
.x-f{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:0 16px}
.x-f .field{margin:.6rem 0}
.act{display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center;margin-top:.5rem!important}
.act a{display:inline-flex;align-items:center;min-height:44px;font-weight:600}
.mail{white-space:pre-wrap;background:var(--paper);border:1px solid var(--line);border-radius:10px;padding:12px 14px;color:var(--ink)}
.pub{display:flex;gap:12px;align-items:flex-start;color:var(--ink);cursor:pointer;min-height:44px}
.pub input{flex:none;width:20px;height:20px;margin-top:4px;accent-color:var(--route)}
.pub b{display:block}
.go[disabled]{opacity:.55}
</style>`;
const block = (id, fr, en, dfr, den) => `<details class="x" id="${id}"><summary><h2>${both(fr, en)}</h2><p>${both(dfr, den)}</p></summary><div class="x-b" id="${id}-b"></div></details>`;

export function explorerPage(r) {
  const list = careers(), sectors = readJson('content/seed/sectors.json');
  const groups = sectors.map((s) => [s, list.filter((c) => c.sector === s.id).sort((a, b) => a.title.fr.localeCompare(b.title.fr, 'fr'))]).filter(([, l]) => l.length)
    .map(([s, l]) => `<optgroup label="${esc(s.label.fr)}" data-lfr="${esc(s.label.fr)}" data-len="${esc(s.label.en)}">${l.map((c) => opt(c.id, c.title.fr, c.title.en, otherTitles(c.id))).join('')}</optgroup>`).join('\n');
  const deps = Object.entries(r.bmo.departments).sort(([, a], [, b]) => a.name.localeCompare(b.name, 'fr'));
  return page({
    key: 'explorer',
    scripts: ['/app/store.js', '/app/sources.js', '/app/explorer.js', '/app/combo.js'],
    title: { fr: "Passer à l'action sur un métier · L'Après-Thèse", en: "Take action on a career · L'Après-Thèse" },
    description: "Pour chaque métier : compétences officielles, régions qui recrutent, employeurs à contacter, offres et formations. Données publiques, sources datées, sans compte.",
    body: `${CSS}
<h1>${both("Passer à l'action sur un métier", 'Take action on a career')}</h1>
<p class="lead">${both('Choisissez un métier, puis ouvrez ce qui vous sert aujourd\'hui. Le reste peut attendre.', 'Choose a career, then open what helps you today. The rest can wait.')}</p>
<div class="x-top">${select('career', both('Le métier', 'The career'), `${opt('', 'Choisir un métier', 'Choose a career')}\n${groups}`, ' data-combo')}
${select('dep', both('Votre département', 'Your département'), `${opt('', 'Toute la France', 'All of France')}${deps.map(([code, d]) => `<option value="${code}" data-region="${esc(d.region)}">${esc(d.name)} (${code})</option>`).join('')}`, ' data-combo')}</div>
<div id="x-all" hidden>
<p id="x-links" class="act"></p>
${block('competences', 'Mes compétences', 'My skills', 'Ce que le métier demande, et ce que vous pouvez déjà prouver.', 'What the job requires, and what you can already prove.')}
${block('regions', 'Où travailler ?', 'Where to work?', 'Les régions où les employeurs prévoient de recruter.', 'The regions where employers plan to hire.')}
${block('entreprises', 'Entreprises à explorer', 'Employers to explore', 'Des employeurs possibles près de chez vous, à contacter.', 'Possible employers near you, to contact.')}
${block('offres', 'Offres pour vous', 'Job offers for you', "Les postes ouverts aujourd'hui.", 'Positions open today.')}
${block('formations', 'Trouver une formation', 'Find training', 'Pour combler un manque.', 'To fill a gap.')}
<h2>${both('Préparer la candidature', 'Prepare your application')}</h2>
<p class="act" id="x-next"></p>
</div>
<noscript><p>Cette page a besoin de JavaScript. / This page needs JavaScript.</p></noscript>
<script type="application/json" id="x-naf">${jsonForScript(r.naf)}</script>
<script type="application/json" id="x-know">${jsonForScript(Object.fromEntries(readJson('content/seed/options.json').know.map((o) => [o.id, o.label])))}</script>
<script type="application/json" id="x-src">${jsonForScript({ rome: { version: r.rome.version, date: r.rome.published }, esco: { version: r.esco.version, date: r.esco.fetched }, bmo: { year: r.bmo.year, method: r.bmo.method } })}</script>`,
  });
}

export function publicationsPage() {
  return page({
    key: 'publications',
    scripts: ['/app/store.js', '/app/sources.js', '/app/publications.js'],
    title: { fr: "Importer mes publications dans mon CV · L'Après-Thèse", en: "Import my publications into my CV · L'Après-Thèse" },
    description: 'Retrouvez vos publications par idHAL, ORCID ou DOI, choisissez les vôtres et copiez une liste prête pour votre CV.',
    body: `${CSS}
<h1>${both('Importer mes publications', 'Import my publications')}</h1>
<p class="lead">${both('Vos articles sont déjà quelque part en ligne. Retrouvez-les, cochez, copiez : la liste est prête pour votre CV.', 'Your papers are already online somewhere. Find them, tick, copy: the list is ready for your CV.')}</p>
<form id="p-form" novalidate>
<div class="field"><label for="p-id">${both('Votre idHAL, votre identifiant ORCID ou un DOI', 'Your idHAL, your ORCID iD or a DOI')}</label>
<p class="hint" id="p-h">${both('Par exemple prenom-nom, 0000-0002-1825-0097 ou 10.1038/nature12373. Un nom seul ne suffit pas : deux chercheurs peuvent porter le même, et ça arrive.', 'For example first-last, 0000-0002-1825-0097 or 10.1038/nature12373. A name alone is not enough: two researchers can share it, and it happens.')}</p>
<input type="text" id="p-id" maxlength="200" autocomplete="off" spellcheck="false" aria-describedby="p-h"></div>
<button type="submit" class="go" id="p-go">${both('Chercher', 'Search')}</button>
</form>
<p class="status" id="p-msg" role="status"></p>
<p class="priv">${both("Votre navigateur interroge directement HAL, ORCID ou Crossref avec l'identifiant saisi. Je ne le reçois pas. ORCID n'est jamais obligatoire.", 'Your browser asks HAL, ORCID or Crossref directly, with the identifier you typed. I do not receive it. ORCID is never required.')}</p>
<div id="p-list"></div>
<section id="p-mine" hidden><h2>${both('Ma liste pour le CV', 'My list for the CV')}</h2>
${select('p-style', both('Présentation', 'Format'), opt('short', 'Courte, pour un CV en entreprise', 'Short, for an industry CV') + opt('full', 'Complète, avec tous les auteurs', 'Full, with all authors'))}
<div id="p-out"></div></section>
<h2>${both("Combien en garder pour l'entreprise ?", 'How many to keep for industry?')}</h2>
<p>${both("Mon conseil : deux ou trois, les plus proches du poste. Oui, ça fait mal. Mais un titre d'article ne prouve pas une compétence, alors dites aussi ce que vous avez fait vous-même.", 'My advice: two or three, the closest to the job. Yes, it hurts. But a paper title does not prove a skill, so also say what you did yourself.')} <a href="/cv">${both('Traduire une ligne de CV', 'Translate a CV line')}</a></p>
<noscript><p>Cette page a besoin de JavaScript. / This page needs JavaScript.</p></noscript>`,
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const r = references();
  const write = (dir, files) => {
    const d = join(ROOT, 'public/ref', dir);
    mkdirSync(d, { recursive: true });
    for (const f of readdirSync(d)) if (f.endsWith('.json') && !files.has(f.slice(0, -5))) unlinkSync(join(d, f));
    for (const [k, v] of files) writeFileSync(join(d, `${k}.json`), JSON.stringify(v) + '\n');
  };
  const match = readJson('content/seed/career-match.json');
  write('metiers', new Map(r.mapping.map((m) => [m.id, careerRef(m, r, match[m.id].skills.map((s) => s.id))])));
  write('bmo', new Map(Object.entries(r.bmo.families)));
  writeFileSync(join(ROOT, REF, 'offers.json'), JSON.stringify(offerWords(r), null, 1) + '\n');
  writeFileSync(join(ROOT, 'public/explorer.html'), explorerPage(r));
  writeFileSync(join(ROOT, 'public/publications.html'), publicationsPage());
  console.log(`explorer.html, publications.html, ${r.mapping.length} careers and ${Object.keys(r.bmo.families).length} job families in public/ref`);
}
