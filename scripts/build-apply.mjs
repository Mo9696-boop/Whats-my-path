// Builds the application tools (public/offre.html, public/cv.html, public/entretien.html) and the follow-up page (public/suivi.html).
// Behaviour: public/outils/postuler.js. Common interview questions: content/text/{fr,en}/interview.json.
// Usage: node scripts/build-apply.mjs (after scripts/build-career-pages.mjs, which writes the career data they load).
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SITE, esc, head, header, footer, langScript, scriptTag } from './page-chrome.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const readJson = (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));
/** French typography: no-break space before ; : ! ? » and after «. */
export const nb = (s) => String(s).replace(/ ([;:!?»])/g, '\u00a0$1').replace(/« /g, '«\u00a0');

/** The other titles of a career, found by the suggestions of public/app/combo.js. */
export const otherTitles = (id) => ` data-t="${esc(readJson(`content/careers/${id}.json`).titles.join('|'))}"`;

/** One text in both languages; CSS shows the current one. */
export const both = (fr, en) => `<span data-l="fr" lang="fr">${esc(nb(fr))}</span><span data-l="en" lang="en">${esc(en)}</span>`;

const CSS = `html.js[lang="fr"] [data-l="en"],html.js[lang="en"] [data-l="fr"]{display:none}
html:not(.js) [data-l="en"]::before{content:' / '}
.field{margin:1.25rem 0}
.field label{display:block;font-weight:700;color:var(--ink);margin-bottom:.2rem}
.field .hint{margin:0 0 .4rem}
.field textarea,.field input,.field select{display:block;width:100%;font:inherit;color:var(--ink);background:#fff;border:1px solid #8A9A8C;border-radius:10px;padding:10px 12px;min-height:48px}
.field textarea{line-height:1.55;resize:vertical}
.field textarea:focus-visible{outline:3px solid var(--ink);outline-offset:2px}
.field [aria-invalid="true"]{border-color:#A32D2D}
.meter{font-size:14px;margin:.25rem 0 0;text-align:right;font-variant-numeric:tabular-nums}
.go{font:600 16px/1.2 'DM Sans',system-ui,sans-serif;min-height:48px;padding:12px 22px;border:0;border-radius:12px;background:var(--route);color:#fff;cursor:pointer}
.go:hover{background:#06603C}
.go[aria-disabled="true"]{opacity:.65;cursor:progress}
.small{font:600 14.5px/1 'DM Sans',system-ui,sans-serif;min-height:44px;padding:0 14px;border-radius:10px;border:1px solid var(--line);background:#fff;color:var(--ink);cursor:pointer}
.small:hover{border-color:var(--route)}
.priv{font-size:14px;margin:.9rem 0}
.status{min-height:1.7em;margin:.75rem 0 0;color:var(--ink);font-weight:600}
.status.bad{color:#8E2323}
.out:focus{outline:none}
.out h2:first-child{margin-top:1rem}
.verdict{border-left:6px solid var(--route);padding:4px 0 4px 16px;margin:1rem 0}
.verdict.possible{border-color:#C99700}.verdict.stretch{border-color:#A35A2D}
.verdict h2{margin:0 0 .25rem}
.verdict p{color:var(--ink);margin:0}
.rows{list-style:none;padding:0;margin:0}
.rows>li{padding:12px 0;border-top:1px solid var(--line);margin:0}
.rows p{margin:.2rem 0 0}
.rows .t{color:var(--ink);font-weight:700;margin:0}
.rows q{color:var(--ink);font-style:italic}
.tag{display:inline-block;font-size:14px;font-weight:700;padding:1px 9px;border-radius:999px;border:1px solid #E2C46A;background:#FFF8DC;color:#5A4300;margin-left:6px}
.tag.must{border-color:#E3B7A6;background:#FAECE7;color:#6B260F}
.line{font-size:18px;color:var(--ink);margin:.2rem 0 .5rem!important}
.next{display:flex;flex-wrap:wrap;gap:8px 20px;margin-top:1.5rem;padding-top:1rem;border-top:1px solid var(--line)}
.next a{display:inline-flex;align-items:center;min-height:44px;font-weight:600}
details.q{border-top:1px solid var(--line)}
details.q summary{cursor:pointer;min-height:48px;padding:12px 0;font-weight:700;color:var(--ink)}
details.q summary:focus-visible{outline:3px solid var(--ink);outline-offset:2px;border-radius:4px}
details.q p{margin-bottom:.7rem}
.tl{list-style:none;padding:0;margin:1rem 0}
.tl li{margin:0;border-top:1px solid var(--line)}
.tl a{display:block;padding:20px 0;text-decoration:none}
.tl h2{margin:0 0 .2rem;font-size:20px}
.tl a:hover h2{color:var(--route)}
.tl p{margin:0}
@media print{form,.next,.small,.cta{display:none}}`;

const PRIVACY = both(
  "Rien de ce que vous écrivez ici n'est enregistré. Votre texte est traité par une IA hébergée par Groq ou, en secours, par Cloudflare ; jamais par Google. Les adresses e-mail, numéros de téléphone et liens sont retirés avant l'envoi. Ne mettez ni nom ni information confidentielle.",
  'Nothing you write here is stored. Your text is processed by an AI hosted by Groq or, as a backup, by Cloudflare; never by Google. Email addresses, phone numbers and links are removed before it is sent. Leave out names and confidential details.',
);
const LINKS = {
  offre: ['/offre', "Vérifier une offre d'emploi", 'Check a job ad'],
  cv: ['/cv', 'Traduire une ligne de CV', 'Translate a CV line'],
  entretien: ['/entretien', 'Préparer un entretien', 'Prepare an interview'],
};
const next = (me) =>
  `<nav class="next" aria-label="Outils / Tools">${Object.entries(LINKS)
    .filter(([k]) => k !== me)
    .map(([, [href, fr, en]]) => `<a href="${href}">${both(fr, en)}</a>`)
    .join('')}<a href="/dictionnaire">${both('Dictionnaire CV', 'CV dictionary')}</a>${me === 'cv' ? `<a href="/publications">${both('Importer mes publications', 'Import my publications')}</a>` : ''}<a href="/">${both('Faire le diagnostic', 'Take the assessment')}</a></nav>`;

function area({ id, name, rows, max, fr, en, hintFr, hintEn, optional }) {
  return `<div class="field">
<label for="${id}">${both(fr, en)}</label>
<p class="hint" id="${id}-h">${both(hintFr, hintEn)}</p>
<textarea id="${id}" name="${name}" rows="${rows}" maxlength="${max}" aria-describedby="${id}-h ${id}-n"${optional ? '' : ' required'}></textarea>
<p class="meter" id="${id}-n"></p>
</div>`;
}

export function page({ key, title, description, body, css = '', scripts = ['/outils/postuler.js'] }) {
  const titles = { fr: nb(title.fr), en: title.en };
  return `${head({ title: titles.fr, description: nb(description), canonical: `${SITE}/${key}`, type: 'website', extraCss: css ? `${CSS}\n${css}` : CSS })}
<body>
${header('/outils/')}
<main>
${body}
${['outils/', 'bilan', 'explorer', 'publications'].includes(key) ? '' : next(key)}
</main>
${footer}
${scripts.map(scriptTag).join('\n')}
${langScript(titles)}
</body>
</html>
`;
}

const submit = (fr, en) => `<p class="priv">${PRIVACY}</p>
<button type="submit" class="go">${both(fr, en)}</button>
<p class="status" id="status" role="status"></p>`;
const OUT = `<div class="out" id="out" tabindex="-1" hidden></div>`;

/** The file field and the dashboard of /offre. */
const OFFER_CSS = `#file-s:empty{display:none}
.field input[type=file]{padding:9px 12px}
.warn{border:1px solid #E3B7A6;background:#FAECE7;color:#6B260F;border-radius:10px;padding:12px 16px;margin:1rem 0}
.score{display:flex;flex-wrap:wrap;align-items:center;gap:4px 18px;margin:1rem 0 .25rem}
.score b{font:700 60px/1 'DM Sans',system-ui,sans-serif;color:var(--ink);letter-spacing:-2px}
.score p{flex:1 1 220px;margin:0;color:var(--ink);font-size:18px;line-height:1.45}
.bars{width:100%;border-collapse:collapse;margin:1rem 0 .5rem}
.bars caption{text-align:left}
.bars th,.bars td{padding:7px 0;text-align:left;font-size:16px;vertical-align:middle;border:0}
.bars th{font-weight:600;color:var(--ink);width:7.5rem;padding-right:10px}
.bars td:last-child{width:4.2rem;text-align:right;color:var(--ink);font-variant-numeric:tabular-nums}
.bars tr.cut th,.bars tr.cut td{border-top:1px solid var(--line)}
.blocks{display:flex;gap:2px}
.blocks i{flex:1;height:14px;border-radius:3px;background:#E3E7DE;border:1px solid #8A9A8C}
.blocks i.covered,.key i.covered{background:var(--route);border-color:var(--route)}
.blocks i.partial,.key i.partial{background:linear-gradient(to top,#E0A800 50%,#FFF3CC 50%);border-color:#9A7300}
.key{display:flex;flex-wrap:wrap;gap:4px 18px;list-style:none;padding:0;margin:.25rem 0 1rem}
.key li{display:flex;align-items:center;gap:7px;margin:0;font-size:15px;color:var(--ink)}
.key i{width:14px;height:14px;border-radius:3px;background:#E3E7DE;border:1px solid #8A9A8C}
.req{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:4px 14px}
.req .t{flex:1 1 240px}
.req select{font:600 15px/1.2 'DM Sans',system-ui,sans-serif;color:var(--ink);min-height:44px;border:1px solid #8A9A8C;border-radius:10px;background:#fff;padding:6px 8px}`;

export function offerPage() {
  return page({
    key: 'offre',
    css: OFFER_CSS,
    scripts: ['/outils/score.js', '/outils/cv-file.js', '/outils/postuler.js'],
    title: { fr: "Comparer mon CV à une offre d'emploi · L'Après-Thèse", en: "Compare my CV with a job ad · L'Après-Thèse" },
    description: "Collez une annonce et votre CV : voyez quelle part des exigences votre CV montre, avec la preuve pour chacune, ce qui manque et les mots à ajouter. Gratuit, sans compte, du master au postdoc.",
    body: `<h1>${both('Cette offre est-elle pour vous ?', 'Is this job for you?')}</h1>
<p class="lead">${both(
      "Donnez l'annonce et votre CV. Vous verrez, exigence par exigence, ce que votre CV montre et ce qui manque.",
      'Give the ad and your CV. You will see, requirement by requirement, what your CV shows and what is missing.',
    )}</p>
<form id="tool" data-tool="offre" novalidate>
${area({ id: 'ad', name: 'ad', rows: 8, max: 6000, fr: "Le texte de l'annonce", en: 'The job ad', hintFr: "Copiez les missions et le profil recherché. L'adresse de la page ne suffit pas.", hintEn: 'Copy the responsibilities and the profile wanted. The page address is not enough.' })}
<div class="field"><label for="file">${both('Votre CV en PDF ou Word', 'Your CV as a PDF or Word file')}</label>
<p class="hint" id="file-h">${both("Le fichier est lu dans votre navigateur et n'est pas envoyé. Vous pouvez aussi coller le texte plus bas.", 'The file is read in your browser and is not sent. You can also paste the text below.')}</p>
<input type="file" id="file" accept=".pdf,.docx,.txt" aria-describedby="file-h file-s">
<p class="status" id="file-s" role="status"></p></div>
${area({ id: 'cv', name: 'cv', rows: 9, max: 10000, fr: 'Le texte de votre CV', en: 'The text of your CV', hintFr: "C'est ce texte qui sera comparé. Relisez-le, puis effacez votre nom et votre adresse.", hintEn: 'This is the text that will be compared. Read it through, then remove your name and address.' })}
${submit('Comparer mon CV à cette offre', 'Compare my CV with this ad')}
</form>
${OUT}`,
  });
}

export function cvPage() {
  return page({
    key: 'cv',
    title: { fr: "Traduire une ligne de CV académique pour l'entreprise · L'Après-Thèse", en: "Translate an academic CV line for industry · L'Après-Thèse" },
    description: "Collez une ligne de votre CV de chercheur et recevez plusieurs versions lisibles par un recruteur d'entreprise, sans fait ni chiffre inventé. Gratuit et sans compte.",
    body: `<h1>${both("Votre ligne de CV, dite pour l'entreprise", 'Your CV line, written for industry')}</h1>
<p class="lead">${both(
      "Collez une ligne de votre CV telle qu'elle est. Vous recevez deux ou trois versions qu'un recruteur hors recherche comprend. Les chiffres absents de votre texte restent entre [crochets] : à vous de les compléter.",
      'Paste a line of your CV as it is. You get two or three versions a recruiter outside research will understand. Figures missing from your text stay in [brackets] for you to fill in.',
    )}</p>
<form id="tool" data-tool="cv" novalidate>
${area({ id: 'line', name: 'line', rows: 4, max: 800, fr: 'La ligne à traduire', en: 'The line to translate', hintFr: "Par exemple : « Stage de master de six mois sur la résistance aux antibiotiques, analyse des données sous R », ou « Postdoctorat de deux ans sur la résistance aux antibiotiques, encadrement d'un étudiant de master ».", hintEn: "For example: 'Six-month master\'s placement on antibiotic resistance, data analysis in R', or 'Two-year postdoc on antibiotic resistance, supervision of one master's student'." })}
<div class="field"><label for="target">${both('Le poste visé (facultatif)', 'The job you are aiming for (optional)')}</label>
<input type="text" id="target" name="target" maxlength="120" autocomplete="off"></div>
${submit('Traduire cette ligne', 'Translate this line')}
</form>
${OUT}`,
  });
}

export function interviewPage() {
  const slugs = readJson('public/metiers/pages.json');
  const careers = readJson('content/seed/careers.json').filter((c) => c.published && slugs[c.id]);
  const sectors = readJson('content/seed/sectors.json');
  const groups = sectors
    .map((s) => [s, careers.filter((c) => c.sector === s.id).sort((a, b) => a.title.fr.localeCompare(b.title.fr, 'fr'))])
    .filter(([, list]) => list.length)
    .map(([s, list]) => `<optgroup label="${esc(s.label.fr)}" data-lfr="${esc(s.label.fr)}" data-len="${esc(s.label.en)}">${list.map((c) => `<option value="${c.id}" data-fr="${esc(c.title.fr)}" data-en="${esc(c.title.en)}"${otherTitles(c.id)}>${esc(c.title.fr)}</option>`).join('')}</optgroup>`)
    .join('\n');
  const fr = readJson('content/text/fr/interview.json');
  const en = readJson('content/text/en/interview.json');
  const common = fr
    .map((x, i) => `<details class="q"><summary>${both(x.q, en[i].q)}</summary>
<p><strong>${both('Ce qui est vérifié :', 'What they check:')}</strong> ${both(x.why, en[i].why)}</p>
<p><strong>${both('Comment répondre :', 'How to answer:')}</strong> ${both(x.how, en[i].how)}</p>
<p><strong>${both('À éviter :', 'Avoid:')}</strong> ${both(x.avoid, en[i].avoid)}</p></details>`)
    .join('\n');
  return page({
    key: 'entretien',
    scripts: ['/outils/postuler.js', '/app/combo.js'],
    title: { fr: "Préparer un entretien d'embauche après un master ou une thèse · L'Après-Thèse", en: "Prepare a job interview after a master's or a PhD · L'Après-Thèse" },
    description: `Préparez votre entretien hors recherche : les questions les plus posées, ce qu'elles vérifient, et une préparation pour chacun des ${careers.length} métiers du catalogue, tirée de vraies offres.`,
    body: `<h1>${both("Préparer l'entretien", 'Prepare the interview')}</h1>
<p class="lead">${both(
      'Choisissez le métier : la préparation part de ce que demandent de vraies offres. Les questions posées à presque tous ceux qui sortent de la recherche sont plus bas.',
      'Choose the career: the preparation starts from what real job ads ask for. The questions nearly everyone coming from research gets are further down.',
    )}</p>
<div class="field"><label for="career">${both('Le métier', 'The career')}</label>
<select id="career" name="career" data-combo><option value="" data-fr="Choisir un métier" data-en="Choose a career">Choisir un métier</option>
${groups}</select></div>
<div id="sheet" aria-live="polite"></div>
<form id="tool" data-tool="entretien" novalidate hidden>
<h2>${both("S'entraîner sur des questions précises", 'Practise with specific questions')}</h2>
${area({ id: 'profile', name: 'profile', rows: 5, max: 2000, optional: true, fr: 'Votre expérience (facultatif)', en: 'Your experience (optional)', hintFr: 'Avec quelques lignes de votre CV, les conseils partent de ce que vous avez vraiment fait.', hintEn: 'With a few lines from your CV, the advice starts from what you have really done.' })}
${submit('Proposer des questions pour ce métier', 'Suggest questions for this career')}
</form>
${OUT}
<h2>${both('Les questions qui reviennent toujours', 'Questions that always come up')}</h2>
${common}`,
  });
}

/** The tools, one line each: where the « Outils » entry of the menu leads. */
export function toolsPage() {
  const rows = [
    ['/explorer', "Passer à l'action sur un métier", 'Take action on a career', 'Compétences officielles, régions qui recrutent, employeurs, offres et formations.', 'Official skills, regions that hire, employers, job ads and training.'],
    ['/offre', "Vérifier une offre d'emploi", 'Check a job ad', 'Comparez votre CV à une annonce : la part couverte, les preuves et ce qui manque.', 'Compare your CV with an ad: the share covered, the proof and what is missing.'],
    ['/cv', 'Traduire une ligne de CV', 'Translate a CV line', 'Une phrase de laboratoire devient une phrase de recruteur.', 'A sentence from the lab becomes a sentence for a recruiter.'],
    ['/entretien', 'Préparer un entretien', 'Prepare an interview', "Les questions les plus posées pour le métier visé, et ce qu'elles vérifient.", 'The most common questions for the job you want, and what they check.'],
    ['/dictionnaire', 'Dictionnaire CV', 'CV dictionary', "Les mots de la recherche et leur équivalent en entreprise.", 'Academic words and what companies say instead.'],
    ['/publications', 'Importer mes publications', 'Import my publications', 'Depuis HAL, ORCID ou un DOI, vers une liste prête pour votre CV.', 'From HAL, ORCID or a DOI, to a list ready for your CV.'],
    ['/suivi', 'Mon suivi', 'My tracker', 'Vos métiers gardés, vos compétences et vos candidatures, dans ce navigateur seulement.', 'The careers you kept, your skills and your applications, in this browser only.'],
  ];
  return page({
    key: 'outils/',
    title: { fr: "Outils pour candidater après un master ou une thèse · L'Après-Thèse", en: "Tools to apply after a master's or a PhD · L'Après-Thèse" },
    description: 'Sept outils gratuits pour passer de la recherche à la candidature : explorer un métier, vérifier une offre, traduire son CV, préparer un entretien, trouver le bon mot, suivre ses démarches.',
    scripts: [],
    body: `<h1>${both('Outils', 'Tools')}</h1>
<p class="lead">${both('Gratuits, sans compte, du master au postdoc.', "Free, no account, from master's to postdoc.")}</p>
<ul class="tl">${rows.map(([href, fr, en, dfr, den]) => `<li><a href="${href}"><h2>${both(fr, en)}</h2><p>${both(dfr, den)}</p></a></li>`).join('')}</ul>`,
  });
}

/** « Mon suivi »: everything on it is read from the browser by public/app/suivi.js. */
export function trackerPage() {
  const know = Object.fromEntries(readJson('content/seed/options.json').know.map((o) => [o.id, o.label]));
  const input = (id, max, fr, en, type = 'text') => `<div class="field"><label for="${id}">${both(fr, en)}</label><input type="${type}" id="${id}" maxlength="${max}" autocomplete="off"></div>`;
  return page({
    key: 'suivi',
    scripts: ['/app/store.js', '/app/suivi.js'],
    title: { fr: "Mon suivi · L'Après-Thèse", en: "My tracker · L'Après-Thèse" },
    description: 'Vos pistes gardées, les compétences acquises et vos candidatures, dans votre navigateur.',
    body: `<style>.rows>li{padding:10px 0}.app{display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center}.app select{font:inherit;min-height:44px;border:1px solid #8A9A8C;border-radius:10px;padding:0 10px;background:#fff;color:var(--ink)}.chk{display:flex;gap:10px;align-items:center;min-height:44px;color:var(--ink)}.chk input{width:20px;height:20px;accent-color:var(--route)}progress{width:100%;height:12px;accent-color:var(--route)}.small:disabled,.go:disabled{opacity:.55}</style>
<h1>${both('Mon suivi', 'My tracker')}</h1>
<h2>${both('Mon résultat', 'My result')}</h2><div id="s-result"></div>
<h2>${both('Mes pistes', 'My paths')}</h2><div id="s-careers"></div>
<section id="sec-skills" hidden><h2>${both('Compétences acquises depuis', 'Skills gained since')}</h2>
<p>${both('Cochez ce que vous savez faire maintenant, puis recalculez votre résultat.', 'Tick what you can do now, then recalculate your result.')}</p>
<div id="s-skills"></div><button type="button" class="go" id="s-update"></button></section>
<p class="status" id="s-msg" role="status"></p>
<h2>${both('Mes candidatures', 'My applications')}</h2><div id="s-apps"></div>
<details class="q"><summary>${both('Ajouter une candidature', 'Add an application')}</summary>
<form id="app-form" novalidate>
${input('app-t', 120, 'Le poste', 'The job')}
${input('app-c', 120, "L'entreprise", 'The company')}
${input('app-u', 500, "L'adresse de l'annonce", 'The address of the ad', 'url')}
<button type="submit" class="go">${both('Ajouter', 'Add')}</button></form></details>
<p class="status" id="app-msg" role="status"></p>
<h2>${both('Où sont ces données', 'Where this data is')}</h2>
<p>${both(
      "Les pistes, compétences, candidatures et actions cochées restent dans ce navigateur : je ne les reçois pas. Elles disparaissent si vous effacez les données du navigateur, et ne suivent pas sur un autre appareil. Seul votre résultat est sur le serveur, avec vos réponses.",
      'Paths, skills, applications and ticked actions stay in this browser: I do not receive them. They are lost if you clear the browser data, and do not follow you to another device. Only your result is on the server, with your answers.',
    )} <a href="/privacy">${both('Confidentialité', 'Privacy')}</a></p>
<button type="button" class="small" id="s-clear">${both('Tout effacer sur ce navigateur', 'Erase everything on this browser')}</button>
<p class="status" id="s-cleared" role="status"></p>
<noscript><p>Cette page a besoin de JavaScript. / This page needs JavaScript.</p></noscript>
<script type="application/json" id="titles">${JSON.stringify(Object.fromEntries(readJson('content/seed/careers.json').filter((c) => c.published).map((c) => [c.id, [c.title.fr, c.title.en]]))).replace(/</g, '\\u003c')}</script>
<script type="application/json" id="know">${JSON.stringify(know).replace(/</g, '\\u003c')}</script>`,
  });
}

/** Three anonymous questions 90 days after the result, reached from the calendar reminder or « Mon suivi ». */
export function ninetyPage() {
  const group = (legend, type, name, rows) => `<fieldset class="ask"><legend>${legend}</legend>${rows.map(([v, fr, en]) => `<label class="chk"><input type="${type}" name="${name}" value="${v}"> <span>${both(fr, en)}</span></label>`).join('')}</fieldset>`;
  return page({
    key: 'bilan',
    scripts: ['/app/store.js', '/app/bilan.js'],
    title: { fr: "Où en êtes-vous ? · L'Après-Thèse", en: "Where are you now? · L'Après-Thèse" },
    description: 'Trois questions anonymes, 90 jours après votre diagnostic.',
    body: `<style>.ask{border:0;margin:1.75rem 0}.ask legend{font-weight:700;color:var(--ink);margin-bottom:.4rem}.chk{display:flex;gap:12px;align-items:center;min-height:44px;color:var(--ink);cursor:pointer}.chk input{flex:none;width:20px;height:20px;accent-color:var(--route)}</style>
<h1>${both('Où en êtes-vous ?', 'Where are you now?')}</h1>
<p class="lead">${both('Trois questions, sans nom ni e-mail. Une mauvaise nouvelle compte autant qu\'une bonne.', 'Three questions, no name, no email. Bad news counts as much as good news.')}</p>
<form id="bilan" novalidate>
${group(both('Depuis votre diagnostic, vous avez…', 'Since your assessment, you have…'), 'checkbox', 'did', [
      ['b_talk', "parlé à quelqu'un qui exerce un de ces métiers", 'talked to someone who does one of these jobs'],
      ['b_apply', 'envoyé au moins une candidature', 'sent at least one application'],
      ['b_interview', 'passé au moins un entretien', 'had at least one interview'],
      ['b_none', 'rien de tout cela', 'none of these'],
    ])}
${group(both("Aujourd'hui, votre situation", 'Your situation today'), 'radio', 'now', [
      ['b_job', "J'ai un poste hors de la recherche académique", 'I have a job outside academic research'],
      ['b_search', 'Je cherche un poste', 'I am looking for a job'],
      ['b_study', 'Je suis encore en master, en thèse ou en postdoc', "I am still in my master's, PhD or postdoc"],
      ['b_academia', 'Je reste dans la recherche académique', 'I am staying in academic research'],
      ['b_other', 'Autre situation', 'Something else'],
    ])}
${group(both('Le métier que vous exercez ou visez était-il dans votre résultat ?', 'Was the job you do or aim for in your result?'), 'radio', 'match', [
      ['b_in', 'Oui', 'Yes'],
      ['b_near', 'Non, mais un métier proche', 'No, but a similar one'],
      ['b_out', 'Non', 'No'],
      ['b_unsure', 'Je ne sais pas encore', 'I do not know yet'],
    ])}
<button type="submit" class="go">${both('Envoyer mes réponses', 'Send my answers')}</button>
</form>
<p class="status" id="b-msg" role="status" tabindex="-1"></p>
<p class="priv">${both('Seuls des compteurs sont gardés : rien ne relie vos réponses à vous ou à votre résultat. Les totaux sont publiés dans la page Méthode, bons ou mauvais.', 'Only counters are kept: nothing links your answers to you or to your result. The totals are published on the Method page, good or bad.')} <a href="/methode">${both('Méthode', 'Method')}</a></p>
<p><a href="/suivi">${both('Retrouver mon résultat', 'Find my result')}</a></p>
<noscript><p>Cette page a besoin de JavaScript. / This page needs JavaScript.</p></noscript>`,
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  writeFileSync(join(ROOT, 'public/offre.html'), offerPage());
  writeFileSync(join(ROOT, 'public/cv.html'), cvPage());
  writeFileSync(join(ROOT, 'public/entretien.html'), interviewPage());
  writeFileSync(join(ROOT, 'public/suivi.html'), trackerPage());
  writeFileSync(join(ROOT, 'public/bilan.html'), ninetyPage());
  writeFileSync(join(ROOT, 'public/outils/index.html'), toolsPage());
  console.log('offre.html, cv.html, entretien.html, suivi.html, bilan.html, outils/index.html');
}
