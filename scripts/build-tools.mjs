// Builds the CV tools from content/seed/{skills,dictionary}.json and content/text/{fr,en}/{skills,dictionary}.json.
// Writes public/outils/outils.json (loaded by the results page on demand) and public/dictionnaire.html (static, indexable).
// Usage: node scripts/build-tools.mjs   (no dependency beyond Node). Run scripts/build-career-pages.mjs for the sitemap.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SITE, NB, esc, jsonForScript, head, topBar, footer, langScript } from './page-chrome.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const readJson = (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));

/** Everything the results page needs, in both languages. Same content as the files, nothing computed. */
export function toolsData() {
  return {
    skills: { map: readJson('content/seed/skills.json'), fr: readJson('content/text/fr/skills.json'), en: readJson('content/text/en/skills.json') },
    dictionary: { map: readJson('content/seed/dictionary.json'), fr: readJson('content/text/fr/dictionary.json'), en: readJson('content/text/en/dictionary.json') },
  };
}

/** Lowercase, without accents: what the search box compares. */
const fold = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const L = {
  fr: {
    h1: `Dictionnaire CV${NB}: de la recherche à l'entreprise`,
    lead: (n) => `Les recruteurs d'entreprise ne parlent pas la langue des laboratoires. J'ai réuni ici ${n} expressions qui reviennent dans les CV de chercheurs, avec leur équivalent en entreprise et un conseil pour bien les utiliser.`,
    diag: `Pour une version adaptée à votre profil (discipline, métiers visés) et une liste de vos compétences transférables prête à copier, faites le diagnostic gratuit${NB}: les deux outils se trouvent sur votre page de résultats.`,
    howH: "Comment s'en servir",
    how: [
      "Partez de l'offre d'emploi. Repérez ses mots-clés, puis cherchez ici comment décrire votre expérience avec ces mots.",
      `Remplacez les [crochets] des exemples par vos propres éléments${NB}: un nombre de personnes, une durée, un budget, un résultat.`,
      "N'inventez rien. Chaque ligne de votre CV doit pouvoir être racontée en entretien, exemple à l'appui.",
    ],
    search: 'Rechercher',
    searchPh: 'thèse, congrès, encadrement…',
    cat: 'Thème',
    all: 'Tous les thèmes',
    acad: 'Dans la recherche',
    ind: 'En entreprise',
    remove: 'à retirer',
    count: '{n} termes affichés.',
    one: '1 terme affiché.',
    none: 'Aucun terme ne correspond. Essayez un autre mot.',
    exH: `Avant, après${NB}: des lignes de CV réécrites`,
    exLead: 'Le même fait, écrit pour un jury de thèse puis pour un recruteur.',
    before: 'Avant',
    after: 'Après',
    cta: 'Faire le diagnostic',
    updated: `Dernière mise à jour${NB}: décembre 2026.`,
    title: `Dictionnaire CV${NB}: les mots de la recherche traduits pour l'entreprise · L'Après-Thèse`,
    desc: (n) => `${n} expressions de la recherche (thèse, contrat doctoral, publications, congrès, encadrement…) et leur équivalent en entreprise, avec un conseil pour chacune et des exemples de lignes de CV réécrites.`,
  },
  en: {
    h1: 'CV dictionary: from research to industry',
    lead: (n) => `Company recruiters do not speak the language of labs. I gathered here ${n} expressions that keep coming up in researchers' CVs, with their industry equivalent and a tip on how to use them.`,
    diag: 'For a version tailored to your profile (field, target careers) and a ready-to-copy list of your transferable skills, take the free assessment: both tools are on your results page.',
    howH: 'How to use it',
    how: [
      'Start from the job ad. Spot its keywords, then look here for how to describe your experience with those words.',
      'Replace the [brackets] in the examples with your own details: a number of people, a duration, a budget, a result.',
      'Do not make anything up. You should be able to tell the story behind every line of your CV in an interview, with an example.',
    ],
    search: 'Search',
    searchPh: 'thesis, conference, supervision…',
    cat: 'Topic',
    all: 'All topics',
    acad: 'In research',
    ind: 'In industry',
    remove: 'remove',
    count: '{n} terms shown.',
    one: '1 term shown.',
    none: 'No term matches. Try another word.',
    exH: 'Before and after: rewritten CV lines',
    exLead: 'The same fact, written for a PhD jury, then for a recruiter.',
    before: 'Before',
    after: 'After',
    cta: 'Take the assessment',
    updated: 'Last updated: December 2026.',
    title: "CV dictionary: research vocabulary translated for industry · L'Après-Thèse",
    desc: (n) => `${n} research expressions (PhD, doctoral contract, publications, conferences, supervision…) and their industry equivalent, with a tip for each and rewritten CV lines.`,
  },
};

function langSection(data, l) {
  const T = L[l];
  const { map } = data.dictionary;
  const txt = data.dictionary[l];
  const n = map.entries.length;
  const cats = map.categories
    .map((c) => {
      const rows = map.entries
        .filter((e) => e.cat === c)
        .map((e) => {
          const t = txt.entries[e.id];
          const q = fold([t.academic, t.industry, t.tip].join(' '));
          return `<li class="term${e.avoid ? ' avoid' : ''}" data-cat="${c}" data-q="${esc(q)}">
<p class="term-a"><span class="lbl">${T.acad}</span>${esc(t.academic)}</p>
<p class="term-i"><span class="lbl">${T.ind}</span>${e.avoid ? `<span class="rm">${T.remove}</span>` : `<strong>${esc(t.industry)}</strong>`}</p>
<p class="term-tip">${esc(t.tip)}</p>
</li>`;
        })
        .join('\n');
      return `<section class="dcat" data-cat="${c}">
<h2>${esc(txt.categories[c])}</h2>
<ul class="terms">
${rows}
</ul>
</section>`;
    })
    .join('\n');
  const opts = map.categories.map((c) => `<option value="${c}">${esc(txt.categories[c])}</option>`).join('');
  const examples = map.examples
    .map((x) => {
      const t = txt.examples[x.id];
      return `<li class="ba"><h3>${esc(t.context)}</h3>
<p class="ba-b"><span class="lbl">${T.before}</span>${esc(t.before)}</p>
<p class="ba-a"><span class="lbl">${T.after}</span>${esc(t.after)}</p></li>`;
    })
    .join('\n');
  return `<div id="${l}" lang="${l}">
<h1>${esc(T.h1)}</h1>
<p class="lead">${esc(T.lead(n))}</p>
<p>${esc(T.diag)}</p>
<a class="cta" href="/">${esc(T.cta)}</a>

<h2>${esc(T.howH)}</h2>
<ul>${T.how.map((h) => `<li>${esc(h)}</li>`).join('')}</ul>

<div class="filters" role="search">
  <label for="q-${l}">${T.search}<input type="search" id="q-${l}" class="dq" autocomplete="off" placeholder="${esc(T.searchPh)}"></label>
  <label for="c-${l}">${T.cat}<select id="c-${l}" class="dc"><option value="">${T.all}</option>${opts}</select></label>
</div>
<p class="count" id="n-${l}" aria-live="polite"></p>
<p class="none" id="z-${l}" hidden>${esc(T.none)}</p>

${cats}

<section class="examples">
<h2>${esc(T.exH)}</h2>
<p>${esc(T.exLead)}</p>
<ul class="bas">
${examples}
</ul>
</section>
<p class="updated">${esc(T.updated)}</p>
</div>`;
}

export function dictionaryPage(data) {
  const n = data.dictionary.map.entries.length;
  const titles = { fr: L.fr.title, en: L.en.title };
  const canonical = `${SITE}/dictionnaire`;
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'DefinedTermSet',
    name: L.fr.h1,
    inLanguage: 'fr',
    url: canonical,
    hasDefinedTerm: data.dictionary.map.entries.map((e) => {
      const t = data.dictionary.fr.entries[e.id];
      return { '@type': 'DefinedTerm', name: t.academic, description: `${e.avoid ? 'À retirer du CV' : t.industry}. ${t.tip}` };
    }),
  };
  const extraCss = `.filters{display:flex;flex-wrap:wrap;gap:12px 16px;align-items:flex-end;margin:1.75rem 0 .5rem}
.filters label{display:flex;flex-direction:column;font-size:14px;font-weight:700;color:var(--ink);gap:4px}
.filters input,.filters select{font:inherit;font-weight:400;min-height:44px;padding:0 12px;border:1px solid var(--line);border-radius:10px;background:#fff;color:var(--ink);max-width:100%}
.filters input{width:280px}
.count{font-size:14.5px;margin:.25rem 0 .5rem}
.dcat[hidden],.term[hidden]{display:none}
.terms{list-style:none;padding:0;margin:0}
.term{display:grid;grid-template-columns:1fr 1fr;gap:2px 20px;margin:0;padding:12px 0;border-top:1px solid var(--line)}
.term p{margin:0}
.term-a{color:var(--ink)}
.term-tip{grid-column:1/-1;font-size:15px;margin-top:4px!important}
.lbl{display:block;font-size:12px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--route)}
.term-a .lbl{color:var(--ink2)}
.rm{display:inline-block;font-size:13px;font-weight:700;padding:1px 10px;border-radius:999px;background:#FAECE7;color:#4A1B0C;border:1px solid #F5C4B3}
.bas{list-style:none;padding:0;display:grid;gap:12px}
.ba{margin:0;padding:14px 16px;border:1px solid var(--line);border-radius:12px;background:#fff}
.ba p{margin:.4rem 0 0}
.ba-b{text-decoration:line-through;text-decoration-color:#C9B8B0}
.ba-a{color:var(--ink)}
.none{font-weight:600}
@media (max-width:560px){.term{grid-template-columns:1fr}.filters input{width:100%}.filters label{width:100%}}`;
  const script = `function fold(s){return String(s).normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').toLowerCase();}
  var CNT=${jsonForScript({ fr: { count: L.fr.count, one: L.fr.one }, en: { count: L.en.count, one: L.en.one } })};
  function filter(l){
    var root=document.getElementById(l);if(!root)return;
    var q=fold(document.getElementById('q-'+l).value).split(/\\s+/).filter(Boolean),c=document.getElementById('c-'+l).value,n=0;
    var rows=root.querySelectorAll('.term');
    for(var i=0;i<rows.length;i++){var r=rows[i],t=r.getAttribute('data-q');
      var ok=(!c||r.getAttribute('data-cat')===c)&&q.every(function(w){return t.indexOf(w)>=0;});r.hidden=!ok;if(ok)n++;}
    var secs=root.querySelectorAll('.dcat');
    for(var j=0;j<secs.length;j++)secs[j].hidden=!secs[j].querySelector('.term:not([hidden])');
    document.getElementById('n-'+l).textContent=n===1?CNT[l].one:CNT[l].count.replace('{n}',n);
    document.getElementById('z-'+l).hidden=n>0;
  }
  function onLang(l){filter(l);}
  document.addEventListener('input',function(e){if(e.target.classList&&e.target.classList.contains('dq'))filter(e.target.id.slice(2));});
  document.addEventListener('change',function(e){if(e.target.classList&&e.target.classList.contains('dc'))filter(e.target.id.slice(2));});
`;
  return `${head({ title: titles.fr, description: L.fr.desc(n), canonical, type: 'website', jsonLd, extraCss })}
<body>
<main>
${topBar()}

${langSection(data, 'fr')}

${langSection(data, 'en')}
</main>
${footer}
${langScript(titles, script)}
</body>
</html>
`;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const data = toolsData();
  mkdirSync(join(ROOT, 'public/outils'), { recursive: true });
  writeFileSync(join(ROOT, 'public/outils/outils.json'), JSON.stringify(data) + '\n');
  writeFileSync(join(ROOT, 'public/dictionnaire.html'), dictionaryPage(data));
  console.log(`outils.json (${data.skills.map.skills.length} skills, ${data.dictionary.map.entries.length} terms), dictionnaire.html`);
}
