// /explorer (built by scripts/build-explorer.mjs): one career, five blocks opened on demand. Skills and regions come from
// this site (/ref); employers and training from public services asked by the browser (sources.js); offers from /api/offers.
// Everything received is inserted as text, never as HTML.
(function () {
  'use strict';
  var T = {
    fr: {
      sheet: 'Voir la fiche du métier', load: "Ces informations n'ont pas pu être chargées. Vérifiez votre connexion et réessayez.", retry: 'Réessayer', wait: 'Recherche en cours…', none: 'non précisé', more: 'Voir la suite', allFrance: 'toute la France',
      rome: 'Fiche officielle : ', romeC: 'Métier proche : la fiche officielle porte un autre nom.', romeR: "Aucune fiche officielle ne correspond exactement. Celle-ci est la plus proche que j'ai trouvée, à prendre avec prudence.",
      markH: 'Où en êtes-vous ?', markP: 'Pour chaque compétence, dites où vous en êtes. Vos réponses restent dans ce navigateur et ne changent pas votre résultat.',
      y: 'Acquis', p: 'À prouver', l: 'À apprendre', sumY: ' acquises, ', sumP: ' à prouver, ', sumL: ' à apprendre.',
      toProve: 'Trouver les mots pour le prouver dans mon CV', toLearn: 'Chercher une formation',
      said: 'Déjà déclaré dans votre diagnostic : ', notSaid: 'Demandé dans les offres que j\'ai lues, et non déclaré : ', other: 'Autres compétences de la fiche', know: 'Connaissances', names: 'Autres noms de ce métier', near: 'Métiers voisins selon France Travail',
      esco: 'Vocabulaire européen, pour un CV en anglais', escoC: 'Métier européen le plus proche : ', escoE: 'Métier européen : ', escoAlso: 'Aussi appelé : ', escoKw: 'Mots-clés de compétences', escoTip: 'Reprenez seulement ce qui est vrai pour vous.', copy: 'Copier la liste', copyText: 'Copier le texte', few: 'trop peu de projets', copied: 'Copié',
      srcRome: 'Source : France Travail, ROME 4.0, version ', srcOf: ' du ', srcEsco: "Ce service utilise la classification ESCO de la Commission européenne, version ", srcEsco2: '. Le rapprochement avec ce métier est mon choix.', srcMap: ' Le rapprochement avec ce métier est mon choix.',
      fam: 'Famille de métiers de l\'enquête : ', famNote: 'Cette famille est plus large que votre métier : les chiffres montrent où le secteur recrute, pas le nombre de postes pour vous.', regH: ['Région', 'Projets de recrutement', 'Jugés difficiles'], depH: ['Département', 'Projets de recrutement', 'Jugés difficiles'], hiddenN: 'non publié', tot: 'France entière',
      regNote: ' est une enquête annuelle : des intentions d\'embauche déclarées par les employeurs, pas des postes ouverts aujourd\'hui.', regHide: 'Les petits nombres sont masqués par France Travail : les totaux sont donc des minimums. « Jugés difficiles » : part des projets que les employeurs pensent avoir du mal à pourvoir ; une chance pour vous. Hors administrations de l\'État.', srcBmo: "Source : France Travail, enquête Besoins en Main-d'Œuvre ", method: 'Méthode', regMine: 'Votre département : ', regHires: [' projet de recrutement déclaré', ' projets de recrutement déclarés'], regHard: ' % jugés difficiles', regNone: 'Aucun chiffre publié ici pour cette famille de métiers.', regDeps: 'Les départements de votre région : ',
      empNote: "Cette recherche se fait par activité officielle : certaines entreprises n'auront aucun rapport avec le métier. Vérifiez sur leur site qu'elles ont ce type de poste. Rien ne dit qu'elles recrutent en ce moment.", chkH: 'Employeurs vérifiés pour ce métier', chkNote: "Chacun a ce type de poste, d'après une page consultée en décembre 2026. Cela ne veut pas dire qu'une offre est ouverte aujourd'hui.", chkMore: 'Chercher près de chez vous', group: "Type d'employeur", groupMine: 'Pour ce métier', groupAll: 'Autres', small: 'Inclure les entreprises de 1 à 9 salariés', find: 'Chercher', found: [' entreprise : ', ' entreprises : '], foundMore: [' première entreprise : ', ' premières entreprises : '], onSite: ' sur ce site', inAll: ' au total', inYear: ' en ', hq: 'siège à ', notice: 'Procédure collective. Dernier avis publié le ', noticeSee: "Lire l'avis officiel", noBodacc: "Je n'ai pas pu vérifier au Bodacc si ces entreprises sont en difficulté. Regardez leur fiche officielle avant d'écrire.", empNone: "Aucune entreprise trouvée. Essayez un autre type d'employeur ou un département voisin.",
      size: ' salariés', sizeOne: ' salarié', sizeUp: ' salariés et plus', sizeNo: 'effectif non précisé', since: 'créée en ', record: 'Fiche officielle', track: 'Ajouter à mon suivi', tracked: 'Ajouté à votre suivi', noStore: "Votre navigateur refuse d'enregistrer. Rien n'a été ajouté.", spont: 'Candidature spontanée : ', write: 'Écrire une candidature spontanée', hideW: 'Fermer le modèle', letterP: 'Un point de départ, à compléter entre [crochets]. Adressez-le à une personne de l\'équipe, pas à une adresse générale.',
      srcEmp: "Source : annuaire public des entreprises (Insee, via recherche-entreprises.api.gouv.fr), interrogé aujourd'hui par votre navigateur. Seuls le type d'employeur et le département sont envoyés. Je ne garde que les entreprises qui ont un site ouvert à l'endroit choisi. Liquidations judiciaires retirées d'après le Bodacc (DILA). Les universités et des organismes de recherche publique comme le CNRS sont retirés.",
      offNo: "Les offres ne s'affichent pas encore ici : France Travail doit d'abord autoriser ce site. En attendant, ces recherches sont déjà remplies pour ce métier et s'ouvrent dans un nouvel onglet.", offErr: "Les offres n'ont pas pu être chargées. Voici les recherches déjà remplies pour ce métier.", offAbg: 'à remplir vous-même', offThen: 'Une annonce vous plaît ?', offCheck: 'La comparer à mon profil', offAdd: 'La noter dans mon suivi', offNone: "Aucune offre pour ces critères aujourd'hui. Essayez toute la France, ou les recherches ci-dessous.", elsewhere: 'Chercher aussi ailleurs',
      exp: 'Expérience', exps: { '': 'Toutes', 1: "Moins d'un an", 2: 'De un à trois ans', 3: 'Plus de trois ans' }, con: 'Contrat', cons: { '': 'Tous', CDI: 'CDI', CDD: 'CDD', MIS: 'Intérim' }, offFound: [' offre trouvée', ' offres trouvées'], pub: 'publiée le ', pay: 'Salaire : ', payNo: 'salaire non précisé', noEmp: 'employeur non précisé', apply: "Voir l'offre et postuler", check: 'Comparer à mon profil', srcOff: "Source : France Travail, offres du ",
      trLearn: 'Vous avez marqué « à apprendre » : ', trWord: 'Un mot de la compétence ou du métier', trKind: 'Type de formation', trKinds: { cpf: 'Diplôme ou titre professionnel (CPF)', short: 'Formation courte certifiante (CPF)' }, trFound: [' formation trouvée', ' formations trouvées'], trNone: 'Aucune formation trouvée avec ces mots. Essayez un seul mot, ou toute la France. Vous pouvez aussi chercher sur ces sites officiels.',
      cpfNote: "Le prix peut être payé en tout ou partie par votre compte formation. Vérifiez le contenu et les avis avant de vous inscrire : je n'ai évalué aucune de ces formations.",
      remote: 'à distance', price: 'Prix : ', priceNo: 'prix non précisé', hours: ' heures', cert: 'Voir la certification', srcCpf: 'Source : Caisse des Dépôts, offre de Mon Compte Formation, mise à jour le ', sent: ' Votre navigateur envoie seulement les mots et le département.', elsewhereTr: 'Autres sites officiels',
      busy: 'Trop de demandes en peu de temps. Attendez une minute, puis réessayez.', next: { offre: 'Vérifier une offre', cv: 'Traduire une ligne de CV', entretien: "Préparer l'entretien", publications: 'Importer mes publications', suivi: 'Mon suivi' }
    },
    en: {
      sheet: 'See the career page', load: 'This information could not be loaded. Check your connection and try again.', retry: 'Try again', wait: 'Searching…', none: 'not given', more: 'See more', allFrance: 'all of France',
      rome: 'Official sheet (in French): ', romeC: 'Close match: the official sheet has a different name.', romeR: 'No official sheet matches exactly. This is the closest I found, to be read with care.',
      markH: 'Where do you stand?', markP: 'For each skill, say where you stand. Your answers stay in this browser and do not change your result. The official skills exist in French only.',
      y: 'I have it', p: 'To prove', l: 'To learn', sumY: ' you have, ', sumP: ' to prove, ', sumL: ' to learn.',
      toProve: 'Find the words to prove it in my CV', toLearn: 'Look for training',
      said: 'Already declared in your assessment: ', notSaid: 'Asked for in the ads I read, and not declared: ', other: 'Other skills on the sheet', know: 'Knowledge', names: 'Other names for this job (in French)', near: 'Neighbouring jobs according to France Travail',
      esco: 'European vocabulary, for a CV in English', escoC: 'Closest European occupation: ', escoE: 'European occupation: ', escoAlso: 'Also called: ', escoKw: 'Skill keywords', escoTip: 'Use only what is true for you.', copy: 'Copy the list', copyText: 'Copy the text', few: 'too few plans', copied: 'Copied',
      srcRome: 'Source: France Travail, ROME 4.0, version ', srcOf: ' of ', srcEsco: 'This service uses the ESCO classification of the European Commission, version ', srcEsco2: '. The match with this career is my choice.', srcMap: ' The match with this career is my choice.',
      fam: 'Job family in the survey: ', famNote: 'This family is wider than your career: the figures show where the field hires, not the number of jobs for you.', regH: ['Region', 'Planned hires', 'Seen as difficult'], depH: ['Département', 'Planned hires', 'Seen as difficult'], hiddenN: 'not published', tot: 'All of France',
      regNote: ' is a yearly survey: hiring plans declared by employers, not positions open today.', regHide: 'Small numbers are hidden by France Travail, so totals are minimums. "Seen as difficult": share of plans employers expect to struggle to fill, which is good news for you. State administrations are not included.', srcBmo: "Source: France Travail, Besoins en Main-d'Œuvre survey ", method: 'Method', regMine: 'Your département: ', regHires: [' planned hire', ' planned hires'], regHard: '% seen as difficult', regNone: 'No figure published here for this job family.', regDeps: 'The départements of your region: ',
      empNote: 'This search goes by official activity: some companies will have nothing to do with the career. Check on their website that they have this kind of post. Nothing says they are hiring now.', chkH: 'Employers checked for this career', chkNote: 'Each one has this kind of post, according to a page consulted in December 2026. It does not mean a position is open today.', chkMore: 'Search near you', group: 'Type of employer', groupMine: 'For this career', groupAll: 'Others', small: 'Include companies with 1 to 9 employees', find: 'Search', found: [' company: ', ' companies: '], foundMore: [' first company: ', ' first companies: '], onSite: ' at this site', inAll: ' in total', inYear: ' in ', hq: 'head office in ', notice: 'Insolvency procedure. Latest notice published on ', noticeSee: 'Read the official notice', noBodacc: 'I could not check the official gazette (Bodacc) for companies in difficulty. Look at their official record before writing.', empNone: 'No company found. Try another type of employer or a neighbouring département.',
      size: ' employees', sizeOne: ' employee', sizeUp: ' employees or more', sizeNo: 'size not given', since: 'created in ', record: 'Official record', track: 'Add to my tracker', tracked: 'Added to your tracker', noStore: 'Your browser refuses to save. Nothing was added.', spont: 'Speculative application: ', write: 'Write a speculative application', hideW: 'Close the template', letterP: 'A starting point, to complete between [brackets]. Send it to a person in the team, not to a general address. Write in French unless the company works in English.',
      srcEmp: 'Source: public company register (Insee, through recherche-entreprises.api.gouv.fr), asked today by your browser. Only the type of employer and the département are sent. I keep only companies with an open site in the place chosen. Companies in liquidation are removed, based on the Bodacc (DILA). Universities and public research bodies such as the CNRS are removed.',
      offNo: 'Job ads are not shown here yet: France Travail must first authorise this site. Meanwhile, these searches are already filled in for this career and open in a new tab.', offErr: 'Job ads could not be loaded. Here are the searches already filled in for this career.', offAbg: 'to fill in yourself', offThen: 'Found an ad you like?', offCheck: 'Compare it with my profile', offAdd: 'Note it in my tracker', offNone: 'No ad for these criteria today. Try all of France, or the searches below.', elsewhere: 'Search elsewhere too',
      exp: 'Experience', exps: { '': 'Any', 1: 'Under one year', 2: 'One to three years', 3: 'Over three years' }, con: 'Contract', cons: { '': 'Any', CDI: 'Permanent (CDI)', CDD: 'Fixed-term (CDD)', MIS: 'Temporary agency' }, offFound: [' ad found', ' ads found'], pub: 'published on ', pay: 'Salary: ', payNo: 'salary not given', noEmp: 'employer not given', apply: 'See the ad and apply', check: 'Compare with my profile', srcOff: 'Source: France Travail, ads of ',
      trLearn: 'You marked "to learn": ', trWord: 'One word of the skill or the job, in French', trKind: 'Type of training', trKinds: { cpf: 'Professional diploma or title (CPF)', short: 'Short certified course (CPF)' }, trFound: [' course found', ' courses found'], trNone: 'No training found with these words. Try a single word, or all of France. You can also search these official sites.',
      cpfNote: 'The price can be paid in full or in part by your training account (CPF). Check the content and the reviews before you sign up: I have assessed none of these courses.',
      remote: 'online', price: 'Price: ', priceNo: 'price not given', hours: ' hours', cert: 'See the certification', srcCpf: 'Source: Caisse des Dépôts, Mon Compte Formation catalogue, updated on ', sent: ' Your browser sends only the words and the département.', elsewhereTr: 'Other official sites',
      busy: 'Too many requests in a short time. Wait a minute, then try again.', next: { offre: 'Check a job ad', cv: 'Translate a CV line', entretien: 'Prepare the interview', publications: 'Import my publications', suivi: 'My tracker' }
    }
  };
  var OFFICIAL_TRAINING = [['Mon Compte Formation', 'https://www.moncompteformation.gouv.fr/'], ['France Travail', 'https://candidat.francetravail.fr/formations/accueil'], ['Onisep', 'https://www.onisep.fr/recherche?context=formation'], ['FUN MOOC', 'https://www.fun-mooc.fr/fr/cours/']];
  var MAX_APPS = 200, MIN_BASE = 50, SHOWN = 10, BLOCKS = ['competences', 'regions', 'entreprises', 'offres', 'formations'];
  var $ = function (id) { return document.getElementById(id); }, json = function (id) { return JSON.parse($(id).textContent); };
  var NAF = json('x-naf'), KNOW = json('x-know'), SRC = json('x-src');
  var careerSel = $('career'), depSel = $('dep');
  var lang = 'fr', ref = null, wanted = '', done = {}, form = { group: '', small: false, exp: '', con: '', q: '', kind: 'cpf' }, seen = {};

  // ── small helpers ──
  function nb(s) { s = String(s); return lang === 'fr' ? s.replace(/ ([;:!?»%])/g, '\u00a0$1').replace(/« /g, '«\u00a0') : s; }
  function t(k) { return T[lang][k]; }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined && text !== null) e.textContent = nb(text); return e; }
  function add(p) { for (var i = 1; i < arguments.length; i++) if (arguments[i]) p.appendChild(arguments[i]); return p; }
  function p(text, cls) { return el('p', cls, text); }
  /** French text shown on the English page keeps its language for screen readers. */
  function fr(e) { if (lang !== 'fr') e.lang = 'fr'; return e; }
  function link(href, text, out) { var a = el('a', '', text); a.href = href; if (out) { a.target = '_blank'; a.rel = 'noopener noreferrer'; } return a; }
  function button(text, fn, about, cls) { var b = el('button', cls || 'small', text); b.type = 'button'; if (about) b.setAttribute('aria-label', nb(text + (lang === 'fr' ? ' : ' : ': ') + about)); b.addEventListener('click', function () { fn(b); }); return b; }
  function num(n) { return n.toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-GB'); }
  function count(n, k) { return num(n) + t(k)[n > 1 || (n === 0 && lang === 'en') ? 1 : 0]; }
  function day(iso) { var d = new Date(String(iso).slice(0, 10) + 'T12:00:00'); return isNaN(d) ? '' : d.toLocaleDateString(lang === 'fr' ? 'fr-FR' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' }); }
  function title() { var o = careerSel.selectedOptions[0]; return o ? o.getAttribute('data-' + lang) : ''; }
  function region() { var o = depSel.selectedOptions[0]; return o ? o.getAttribute('data-region') || '' : ''; }
  function field(id, label, control) { var f = el('div', 'field'), l = el('label', '', label); l.htmlFor = id; control.id = id; return add(f, l, control); }
  function options(sel, map, cur) { Object.keys(map).sort(function (a, b) { return (a !== '') - (b !== ''); }).forEach(function (k) { var o = el('option', '', map[k]); o.value = k; o.selected = k === String(cur); add(sel, o); }); return sel; }
  function details(sum, body) { var d = el('details', 'q'); return add(d, el('summary', '', sum), body); }
  function list(items, french) { var u = el('ul'); items.forEach(function (x) { add(u, french ? fr(el('li', '', x)) : el('li', '', x)); }); return u; }
  function getJson(u) { return fetch(u).then(function (r) { if (!r.ok) throw Object.assign(new Error('http'), { status: r.status }); return r.json(); }); }
  function failed(box, again, e) { box.textContent = ''; add(box, p(t(e && e.status === 429 ? 'busy' : 'load')), button(t('retry'), again)); }
  function copyButton(text, label) { label = label || 'copy'; return button(t(label), function (b) { navigator.clipboard.writeText(text).then(function () { b.textContent = t('copied'); setTimeout(function () { b.textContent = nb(t(label)); }, 2000); }, function () { getSelection().selectAllChildren(b.previousElementSibling); }); }); }
  /** Adds an application to « Mon suivi »; the same address is not added twice. */
  function track(b, item) {
    var apps = Store.read().apps;
    var ok = apps.some(function (a) { return a.u && a.u === item.u; }) || Store.write({ apps: [Object.assign({ id: String(Date.now()), s: 'todo', d: today() }, item)].concat(apps).slice(0, MAX_APPS) });
    b.textContent = nb(t(ok ? 'tracked' : 'noStore')); if (ok) b.disabled = true;
  }
  /** Search results: one status line, a list, a place for what follows. A late answer to an older search is ignored. */
  function results(box, key) { var s = p(t('wait'), 'status'); s.setAttribute('role', 'status'); var body = el('div'); box.textContent = ''; add(box, s, body); var id = seen[key] = (seen[key] || 0) + 1; return { say: function (x) { s.textContent = nb(x); }, body: body, live: function () { return seen[key] === id; } }; }

  // ── skills ──
  var MARKS = ['y', 'p', 'l'];
  function marks() { return Store.read().marks || {}; }
  function skillRow(s, onChange) {
    var li = el('li'), g = el('span', 'sk-b'); g.setAttribute('role', 'group'); g.setAttribute('aria-label', s.t);
    MARKS.forEach(function (m) {
      var b = el('button', '', t(m)); b.type = 'button'; b.setAttribute('aria-pressed', String(marks()[s.id] === m));
      b.addEventListener('click', function () {
        var next = Object.assign({}, marks()); if (next[s.id] === m) delete next[s.id]; else next[s.id] = m;
        Store.write({ marks: next });
        Array.prototype.forEach.call(g.children, function (x, i) { x.setAttribute('aria-pressed', String(next[s.id] === MARKS[i])); });
        onChange();
      });
      add(g, b);
    });
    return add(li, fr(el('span', '', s.t)), g);
  }
  function toLearn() { var m = marks(); return ref.rome.core.concat(ref.rome.other).filter(function (s) { return m[s.id] === 'l'; }); }
  function skills(box) {
    var r = ref.rome, all = r.core.concat(r.other), sum = p('', 'box'); sum.setAttribute('role', 'status');
    var acts = el('p', 'act');
    function total() {
      var m = marks(), n = { y: 0, p: 0, l: 0 }; all.forEach(function (s) { if (m[s.id]) n[m[s.id]]++; });
      sum.hidden = !(n.y + n.p + n.l); acts.hidden = !(n.p + n.l); acts.textContent = '';
      sum.textContent = nb(n.y + t('sumY') + n.p + t('sumP') + n.l + t('sumL'));
      if (n.p) add(acts, link('/cv', t('toProve')));
      if (n.l) add(acts, button(t('toLearn'), function () { var d = $('formations'); done.formations = false; if (d.open) open('formations'); else d.open = true; d.scrollIntoView({ block: 'start' }); }));
    }
    var line = add(p(t('rome')), fr(el('strong', '', r.title)), document.createTextNode(' (' + r.code + ')'));
    add(box, line, r.level !== 'e' ? p(t(r.level === 'c' ? 'romeC' : 'romeR'), r.level === 'r' ? 'box' : 'hint') : null, fr(p(r.definition)));
    var know = Store.read().know;
    if (Array.isArray(know) && ref.asks.length) {
      var name = function (id) { return KNOW[id] ? KNOW[id][lang] : null; }, has = function (id) { return know.indexOf(id) >= 0; };
      var yes = ref.asks.filter(has).map(name).filter(Boolean), no = ref.asks.filter(function (id) { return !has(id); }).map(name).filter(Boolean);
      if (yes.length) add(box, p(t('said') + yes.join(' ; ') + '.'));
      if (no.length) add(box, p(t('notSaid') + no.join(' ; ') + '.'));
    }
    add(box, el('h3', '', t('markH')), p(t('markP')));
    var ul = el('ul', 'sk'); r.core.forEach(function (s) { add(ul, skillRow(s, total)); }); add(box, ul, sum, acts); total();
    if (r.other.length) { var more = el('ul', 'sk'); r.other.forEach(function (s) { add(more, skillRow(s, total)); }); add(box, details(t('other'), more)); }
    if (r.know.length) add(box, details(t('know'), list(r.know.map(function (k) { return k.t; }), true)));
    if (r.names.length) add(box, details(t('names'), list(r.names, true)));
    if (r.near.length) {
      var near = el('ul');
      r.near.forEach(function (n) { var li = add(el('li'), fr(el('span', '', n.title))); n.careers.forEach(function (id) { var o = careerOption(id); if (o && id !== ref.id) add(li, document.createTextNode(' '), link('/explorer?metier=' + encodeURIComponent(id), o.getAttribute('data-' + lang))); }); add(near, li); });
      add(box, details(t('near'), near));
    }
    if (ref.esco) {
      var e = ref.esco, b = el('div'), eng = function (x) { if (lang === 'fr') x.lang = 'en'; return x; };
      add(b, add(p(t(e.level === 'e' ? 'escoE' : 'escoC')), eng(el('strong', '', e.title.en)), e.title.fr ? add(fr(el('span')), document.createTextNode(' (' + e.title.fr + ')')) : null));
      if (e.names.en.length) add(b, add(p(t('escoAlso')), eng(el('span', '', e.names.en.join(', ') + '.'))));
      var kw = e.essential.map(function (s) { return s.en; }).join(', ');
      add(b, el('h3', '', t('escoKw')), p(t('escoTip')), eng(p(kw)), copyButton(kw), p(t('srcEsco') + SRC.esco.version.replace('v', '') + t('srcEsco2'), 'src'));
      add(box, details(t('esco'), b));
    }
    add(box, p(t('srcRome') + SRC.rome.version + t('srcOf') + day(SRC.rome.date) + '.' + t('srcMap'), 'src'));
  }

  // ── regions ──
  function demand(heads, rows, max) {
    var tb = el('table', 'reg'), hr = el('tr'), body = el('tbody');
    heads.forEach(function (h, i) { var th = el('th', i ? 'n' : '', h); th.scope = 'col'; add(hr, th); });
    rows.forEach(function (r) {
      var tr = el('tr', r.me ? 'me' : ''), th = el('th', '', r.name), a = r.a; th.scope = 'row';
      if (a.n && max) { var bar = el('span', 'bar'); bar.style.width = Math.max(1, Math.round(100 * a.n / max)) + '%'; add(th, bar); }
      add(body, add(tr, th, el('td', 'n', a.n ? num(a.n) : t('hiddenN')), el('td', 'n', a.base >= MIN_BASE ? Math.round(100 * a.hard / a.base) + ' %' : t(a.n ? 'few' : 'hiddenN'))));
    });
    return add(el('div', 'x-scroll'), add(tb, add(el('thead'), hr), body));
  }
  function byN(o) { return Object.keys(o).map(function (k) { return { name: k, a: o[k] }; }).sort(function (x, y) { return y.a.n - x.a.n; }); }
  function regions(box) {
    var id = wanted;
    getJson('/ref/bmo/' + ref.fap + '.json').then(function (f) {
      if (id !== wanted) return;
      box.textContent = '';
      add(box, p("BMO " + SRC.bmo.year + t('regNote'), 'box'), add(p(t('fam')), fr(el('strong', '', f.name)), document.createTextNode('. ' + nb(t('famNote')))));
      var rows = byN(f.regions), me = region(); rows.forEach(function (r) { r.me = r.name === me; });
      if (me) {
        var mine = depSel.selectedOptions[0].textContent.replace(/ \(.*$/, ''), deps = f.regions[me] ? byN(f.regions[me].departments) : [], own = null;
        deps.forEach(function (r) { r.me = r.name === mine; if (r.me) own = r.a; });
        add(box, el('h3', '', t('regMine') + mine), p(own && own.n ? count(own.n, 'regHires') + (own.base >= MIN_BASE ? ', ' + Math.round(100 * own.hard / own.base) + t('regHard') : '') + '.' : t('regNone')));
        if (deps.length > 1 || (deps.length && !own)) add(box, el('h3', '', t('regDeps') + me), demand(t('depH'), deps, deps[0].a.n));
      }
      add(box, el('h3', '', t('tot')), demand(t('regH'), rows.concat({ name: t('tot'), a: f.all, me: false }), rows[0].a.n), p(t('regHide'), 'hint'));
      add(box, add(p(t('srcBmo') + SRC.bmo.year + '.' + t('srcMap') + ' ', 'src'), link(SRC.bmo.method, t('method'), true)));
    }).catch(function (e) { if (id === wanted) failed(box, function () { regions(box); }, e); });
  }

  // ── employers ──
  var LETTER = {
    fr: function (c, job) { return 'Objet : candidature spontanée, ' + job + '\n\nBonjour [prénom et nom],\n\n[Une phrase sur ce que fait ' + c + ' et qui vous intéresse : un produit, un projet, une annonce récente.]\n\nJ\'ai [votre diplôme et votre domaine]. J\'ai [une réalisation proche de leur activité, avec un résultat]. Je cherche un poste de ' + job + ' à partir de [mois].\n\nAuriez-vous quinze minutes pour me dire si ce profil peut servir à votre équipe, maintenant ou plus tard ?\n\nCordialement,\n[votre nom, téléphone, lien vers votre profil]'; },
    en: function (c, job) { return 'Subject: speculative application, ' + job + '\n\nHello [first and last name],\n\n[One sentence on what ' + c + ' does that interests you: a product, a project, recent news.]\n\nI have [your degree and field]. I have [an achievement close to their activity, with a result]. I am looking for a position as ' + job + ' from [month].\n\nWould you have fifteen minutes to tell me whether this profile could help your team, now or later?\n\nBest regards,\n[your name, phone, link to your profile]'; }
  };
  function sizeText(x) { return !x ? t('sizeNo') : x[1] === null ? num(x[0]) + t('sizeUp') : x[1] === 0 ? '0' + t('sizeOne') : num(x[0]) + (lang === 'fr' ? ' à ' : ' to ') + num(x[1]) + t('size'); }
  function employerRow(c) {
    var li = el('li'), name = el('p', 't', c.name), letter = null;
    var facts = [c.city ? c.city + (c.postcode ? ' (' + c.postcode + ')' : '') : null, c.siteSize ? sizeText(c.siteSize) + t('onSite') : null, sizeText(c.size) + (c.hq ? t('inAll') : '') + (c.size && c.sizeYear ? t('inYear') + c.sizeYear : ''), c.hq ? t('hq') + c.hq : null, c.since ? t('since') + c.since.slice(0, 4) : null].filter(Boolean).join(', ');
    var acts = add(el('p', 'act'), link(c.url, t('record'), true),
      button(t('track'), function (b) { track(b, { t: t('spont') + title(), c: c.name, u: c.url, k: 'spont' }); }, c.name),
      button(t('write'), function (b) {
        if (letter) { letter.remove(); letter = null; b.textContent = nb(t('write')); b.setAttribute('aria-expanded', 'false'); return; }
        var text = LETTER[lang](c.name, title()); letter = add(el('div'), p(t('letterP')), el('pre', 'mail', text), copyButton(nb(text), 'copyText'));
        add(li, letter); b.textContent = nb(t('hideW')); b.setAttribute('aria-expanded', 'true');
      }, c.name));
    var flag = c.notice ? add(p(t('notice') + day(c.notice.date) + (lang === 'fr' ? ' : ' : ': '), 'box'), fr(el('span', '', '« ' + c.notice.what + ' »'))) : null;
    if (flag && c.notice.url) add(flag, document.createTextNode('. '), link(c.notice.url, t('noticeSee'), true));
    return add(li, name, p(facts), flag, acts);
  }
  function employers(box) {
    var ids = ref.employers.map(function (g) { return g.id; }); if (!NAF[form.group]) form.group = ids[0];
    var sel = el('select'), mine = el('optgroup'), others = el('optgroup'); mine.label = t('groupMine'); others.label = t('groupAll');
    var opt = function (id) { var o = el('option', '', NAF[id][lang]); o.value = id; o.selected = id === form.group; return o; };
    ids.forEach(function (id) { add(mine, opt(id)); });
    Object.keys(NAF).filter(function (id) { return ids.indexOf(id) < 0; }).sort(function (a, b) { return NAF[a][lang].localeCompare(NAF[b][lang], lang); }).forEach(function (id) { add(others, opt(id)); });
    var chk = document.createElement('input'); chk.type = 'checkbox'; chk.checked = form.small;
    var out = el('div'), f = el('form');
    add(f, add(el('div', 'x-f'), field('e-group', t('group'), add(sel, mine, others))), add(el('label', 'pub'), chk, el('span', '', t('small'))), (function () { var b = el('button', 'go', t('find')); b.type = 'submit'; return b; })());
    f.addEventListener('submit', function (e) { e.preventDefault(); form.group = sel.value; form.small = chk.checked; search(); });
    function search() {
      var r = results(out, 'employers'), ul = el('ul', 'rows'), warn = null, ask = { codes: NAF[form.group].codes, dep: depSel.value, small: form.small, page: 1 }, where = depSel.value ? depSel.selectedOptions[0].textContent : t('allFrance'), group = NAF[form.group][lang];
      function show(d) {
        d.items.forEach(function (c) { add(ul, employerRow(c)); });
        var n = ul.children.length; r.say(n || d.next ? count(n, d.next ? 'foundMore' : 'found') + group + ', ' + where + '.' : t('empNone'));
        if (!d.checked && !warn) { warn = p(t('noBodacc'), 'box'); r.body.insertBefore(warn, ul); }
        ask.page = d.next;
      }
      Sources.employers(ask).then(function (d) {
        if (!r.live()) return;
        add(r.body, ul); show(d);
        if (d.next) add(r.body, button(t('more'), function (b) {
          b.disabled = true;
          Sources.employers(ask).then(function (d2) { if (!r.live()) return; show(d2); b.disabled = false; if (!d2.next) b.remove(); }, function (e) { b.disabled = false; r.say(t(e.status === 429 ? 'busy' : 'load')); });
        }));
      }).catch(function (e) { if (r.live()) failed(out, search, e); });
    }
    if (ref.checked.length) {
      var known = el('ul', 'rows');
      ref.checked.forEach(function (c) { add(known, add(el('li'), c.url ? add(el('p', 't'), link(c.url, c.name, true)) : el('p', 't', c.name), p(c[lang].charAt(0).toUpperCase() + c[lang].slice(1)))); });
      add(box, el('h3', '', t('chkH')), p(t('chkNote')), known, el('h3', '', t('chkMore')));
    }
    add(box, p(t('empNote'), 'box'), f, out, p(t('srcEmp'), 'src'));
    search();
  }

  // ── offers ──
  function searches() {
    var ul = el('ul', 'jobs');
    ref.links.forEach(function (l) { add(ul, add(el('li'), link(l.url, l.name + (l.abg ? ' (' + t('offAbg') + ')' : ''), true))); });
    return ul;
  }
  function compare(o) { try { sessionStorage.setItem('offre-ad', [o.title, o.employer, o.text].filter(Boolean).join('\n\n').slice(0, 6000)); } catch (e) { /* the page opens empty */ } }
  function offerRow(o) {
    var acts = add(el('p', 'act'), link(o.url, t('apply'), true)), a = link('/offre', t('check')); a.addEventListener('click', function () { compare(o); });
    add(acts, a, button(t('track'), function (b) { track(b, { t: o.title.slice(0, 120), c: (o.employer || '').slice(0, 120), u: o.url }); }, o.title));
    return add(el('li'), fr(el('p', 't', o.title)), p([o.employer || t('noEmp'), o.place, o.contract, o.experience, o.date ? t('pub') + day(o.date) : null].filter(Boolean).join(', ')), p(o.salary ? t('pay') + o.salary : t('payNo')), acts);
  }
  function offers(box) {
    var id = wanted, filters = el('div'), out = el('div');
    function fallback(k) { box.textContent = ''; add(box, p(t(k), 'box'), searches(), el('h3', '', t('offThen')), add(el('p', 'act'), link('/offre', t('offCheck')), link('/suivi', t('offAdd')))); }
    function search() {
      var r = results(out, 'offers');
      getJson('/api/offers?' + new URLSearchParams({ career: ref.id, dep: depSel.value, exp: form.exp, contract: form.con })).then(function (d) {
        if (id !== wanted || !r.live()) return;
        if (!d.available) { fallback('offNo'); return; }
        if (!filters.firstChild) {
          var x = options(el('select'), t('exps'), form.exp), c = options(el('select'), t('cons'), form.con);
          x.addEventListener('change', function () { form.exp = x.value; search(); }); c.addEventListener('change', function () { form.con = c.value; search(); });
          add(filters, add(el('div', 'x-f'), field('o-exp', t('exp'), x), field('o-con', t('con'), c)));
        }
        r.say(d.offers.length ? count(d.total, 'offFound') + '.' : t('offNone'));
        var ul = el('ul', 'rows'); d.offers.forEach(function (o) { add(ul, offerRow(o)); });
        add(r.body, ul, el('h3', '', t('elsewhere')), searches(), p(t('srcOff') + day(d.fetched) + '.', 'src'));
      }).catch(function () { if (id === wanted && r.live()) fallback('offErr'); });
    }
    add(box, filters, out); search();
  }

  // ── training ──
  function official() { var a = el('p', 'act'); OFFICIAL_TRAINING.forEach(function (x) { add(a, link(x[1], x[0], true)); }); return a; }
  function euros(x) { return num(x) + ' €'; }
  function courseRow(c) {
    var facts = [c.provider, c.place, c.remote ? t('remote') : null, c.level, c.hours ? num(c.hours) + t('hours') : null].filter(Boolean).join(', ');
    return add(el('li'), fr(el('p', 't', c.title)), fr(p(facts)), p(c.min ? t('price') + (c.max && c.max !== c.min ? euros(c.min) + (lang === 'fr' ? ' à ' : ' to ') + euros(c.max) : euros(c.min)) : t('priceNo')), c.url ? add(el('p', 'act'), link(c.url, t('cert'), true)) : null);
  }
  function training(box) {
    var learn = toLearn(), input = el('input'), kind = options(el('select'), t('trKinds'), form.kind), out = el('div'), f = el('form');
    input.type = 'text'; input.maxLength = 80; input.autocomplete = 'off'; input.value = form.q || ref.training; if (lang !== 'fr') input.lang = 'fr';
    if (learn.length) add(box, add(p(t('trLearn')), fr(el('span', '', learn.map(function (s) { return s.t; }).join(' ; ') + '.'))));
    var b = el('button', 'go', t('find')); b.type = 'submit';
    add(f, add(el('div', 'x-f'), field('t-q', t('trWord'), input), field('t-kind', t('trKind'), kind)), b);
    f.addEventListener('submit', function (e) { e.preventDefault(); if (!input.value.trim()) { input.focus(); return; } form.q = input.value.trim(); form.kind = kind.value; search(); });
    function search() {
      var r = results(out, 'training');
      Sources.continuing({ q: form.q || ref.training, dep: depSel.value, short: form.kind === 'short' }).then(function (d) {
        if (!r.live()) return;
        r.say(d.total ? count(d.total, 'trFound') + '.' : t('trNone'));
        if (d.total) add(r.body, p(t('cpfNote'), 'box'));
        var ul = el('ul', 'rows'), more = Sources.varied(d.items, 60), n = 0;
        var show = function () { more.slice(n, n + SHOWN).forEach(function (c) { add(ul, courseRow(c)); }); n += SHOWN; };
        show(); add(r.body, ul); if (more.length > n) add(r.body, button(t('more'), function (b) { show(); if (n >= more.length) b.remove(); }));
        if (d.total) add(r.body, el('h3', '', t('elsewhereTr')));
        add(r.body, official(), p((d.items[0] && d.items[0].date ? t('srcCpf') + day(d.items[0].date) + '.' : t('srcCpf').split(',').slice(0, 2).join(',') + '.') + t('sent'), 'src'));
      }).catch(function (e) { if (r.live()) { failed(out, search, e); add(out, el('h3', '', t('elsewhereTr')), official()); } });
    }
    add(box, f, out); search();
  }

  // ── page ──
  var FILL = { competences: skills, regions: regions, entreprises: employers, offres: offers, formations: training };
  function open(id) { if (!ref || done[id] || !$(id).open) return; done[id] = true; var box = $(id + '-b'); box.textContent = ''; FILL[id](box); }
  function careerOption(id) { for (var i = 0; i < careerSel.options.length; i++) if (careerSel.options[i].value === id) return careerSel.options[i]; return null; }
  function show() {
    $('x-all').hidden = !ref; if (!ref) return;
    done = {}; $('regions').hidden = !ref.fap;
    var top = $('x-links'), next = $('x-next'); top.textContent = ''; next.textContent = '';
    add(top, link('/metiers/' + encodeURIComponent(ref.slug), t('sheet')));
    [['/cv', 'cv'], ['/publications', 'publications'], ['/entretien?metier=' + encodeURIComponent(ref.id), 'entretien'], ['/offre', 'offre'], ['/suivi', 'suivi']].forEach(function (x) { add(next, link(x[0], t('next')[x[1]])); });
    BLOCKS.forEach(open);
  }
  function choose(id, keep) {
    wanted = id; ref = null; form.group = ''; form.q = ''; show();
    if (!keep) try { history.replaceState(null, '', id ? '?metier=' + encodeURIComponent(id) + location.hash : location.pathname); } catch (e) { /* ignored */ }
    var old = $('x-err'); if (old) old.remove();
    if (!id) return;
    getJson('/ref/metiers/' + encodeURIComponent(id) + '.json').then(function (d) { if (wanted === id) { ref = d; show(); } })
      .catch(function (e) { if (wanted !== id) return; var box = el('div'); box.id = 'x-err'; $('x-all').before(box); failed(box, function () { choose(id); }, e); });
  }
  BLOCKS.forEach(function (id) { $(id).addEventListener('toggle', function () { open(id); }); });
  careerSel.addEventListener('change', function () { choose(careerSel.value); });
  depSel.addEventListener('change', function () { Store.write({ dep: depSel.value || null }); ['regions', 'entreprises', 'offres', 'formations'].forEach(function (id) { done[id] = false; open(id); }); });

  // called by the page's language script, once at load and at each switch
  window.onLang = function (l) {
    lang = l;
    document.querySelectorAll('optgroup[data-lfr]').forEach(function (g) { g.label = g.getAttribute('data-l' + l); });
    show();
  };
  var dep = Store.read().dep; if (dep) depSel.value = dep; if (depSel.selectedIndex < 0) depSel.value = '';
  var asked = new URLSearchParams(location.search).get('metier'), hash = location.hash.slice(1);
  if (BLOCKS.indexOf(hash) >= 0) $(hash).open = true;
  if (asked && careerOption(asked)) { careerSel.value = asked; choose(asked, true); }
})();
