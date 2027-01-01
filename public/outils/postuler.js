// Behaviour of /offre, /cv and /entretien (pages built by scripts/build-apply.mjs).
// Everything that comes from the server is inserted as text, never as HTML.
(function () {
  'use strict';
  var T = {
    fr: {
      wait: { offre: "Comparaison en cours. Cela peut prendre jusqu'à une minute.", cv: 'Traduction en cours…', entretien: 'Préparation des questions…' },
      done: 'Voici le résultat.', redo: 'La réponse est en anglais. Relancez la demande pour l’avoir en français.',
      short: { ad: "Collez le texte de l'annonce : il faut au moins 200 caractères.", cv: 'Joignez votre CV ou collez son texte : il faut au moins 200 caractères.', line: 'Collez une ligne de CV, au moins 15 caractères.', career: 'Choisissez un métier.' },
      long: { ad: "L'annonce est trop longue : gardez les missions et le profil recherché.", cv: 'Votre CV est trop long : 10 000 caractères au maximum. Retirez par exemple la liste de publications.' },
      rate: "Vous avez atteint la limite de demandes pour cette heure. Réessayez dans une heure.",
      off: "L'IA ne répond pas pour le moment. Votre texte est toujours là : réessayez dans quelques minutes.",
      net: "La demande n'a pas abouti. Vérifiez votre connexion et réessayez.",
      file: { reading: 'Lecture du fichier…', ok: 'Texte lu. Relisez-le plus bas, puis effacez votre nom et votre adresse.', size: 'Ce fichier dépasse 10 Mo. Collez plutôt le texte.', type: 'Choisissez un PDF ou un Word (.docx), ou collez le texte.', locked: 'Ce PDF est protégé par un mot de passe. Collez plutôt le texte.', empty: "Ce fichier ne contient pas de texte lisible : c'est sans doute une image. Collez plutôt le texte.", broken: "Ce fichier n'a pas pu être lu. Collez plutôt le texte." },
      notAd: "Ce texte ne ressemble pas à une offre d'emploi. Collez les missions et le profil recherché.",
      scam: "Attention : cette annonce demande de l'argent, des coordonnées bancaires ou des papiers d'identité. Un employeur sérieux ne le fait pas avant l'embauche.",
      few: "L'annonce donne trop peu d'exigences pour calculer un pourcentage.",
      scoreText: "des exigences de l'annonce se voient dans votre CV. Ce n'est pas votre chance d'être recruté.",
      since: function (d) { return d ? (d > 0 ? '+' : '−') + Math.abs(d) + ' point' + (Math.abs(d) > 1 ? 's' : '') + ' depuis votre essai précédent.' : 'Même résultat que votre essai précédent.'; },
      st: { covered: 'Couverte', partial: 'En partie', absent: 'Absente' }, key: { covered: 'couverte', partial: 'en partie', absent: 'absente' },
      bar: 'Un bloc par exigence', must: 'Demandé', plusRow: 'Un plus', cat: { skills: 'Compétences', experience: 'Expérience', education: 'Diplôme', languages: 'Langues' },
      of: function (a, b) { return a + ' sur ' + b; },
      first: 'À régler avant de postuler', later: 'Les plus qui manquent', none: "Tout ce que l'annonce demande se voit dans votre CV.",
      shown: function (n) { return n > 1 ? 'Les ' + n + ' exigences couvertes, avec la preuve' : "L'exigence couverte, avec la preuve"; }, inCv: 'Dans votre CV :', inAd: "Dans l'annonce :",
      unproved: "L'IA pensait l'avoir vue, mais le passage cité n'est pas dans votre CV. Elle ne compte donc pas.",
      fix: 'Une ligne est mal jugée ? Corrigez-la : le pourcentage se recalcule.', todo: 'Si vous avez fait une chose notée absente, écrivez-la dans votre CV, puis comparez à nouveau.', fixOf: 'Votre CV et cette exigence : ',
      kw: "Mots de l'annonce absents de votre CV", kwNote: 'Ajoutez seulement ceux qui sont vrais pour vous.',
      how: 'Comment ce pourcentage est calculé', howText: ["Une IA relève les exigences de l'annonce, puis cherche dans votre CV un passage qui montre chacune d'elles. Un passage introuvable mot pour mot ne compte pas.", 'Le calcul ne vient pas de l\'IA. Une exigence demandée vaut 3 points, un plus vaut 1 point, et une exigence couverte en partie compte pour moitié. Ces poids sont mon choix.', 'Les qualités personnelles, comme la rigueur, ne sont pas comptées : un CV ne peut pas les prouver.', "D'un essai à l'autre, le même CV peut bouger d'une dizaine de points : lisez les lignes avant le chiffre."],
      mustTag: 'demandé', plus: 'un plus', copy: 'Copier', copied: 'Copié', copyKw: 'Copier les mots',
      versions: 'Versions proposées', added: "Absent de votre texte, à retirer si ce n'est pas exact :", terms: 'Le vocabulaire à changer', missing: 'À ajouter si c\'est vrai',
      aiOffer: "Une IA a lu l'annonce et le CV. Elle peut se tromper : vérifiez chaque ligne.",
      ai: "Texte écrit par une IA : relisez-le, elle peut se tromper. Ne gardez que ce que vous pourriez raconter en entretien.",
      missions: 'Préparez un exemple vécu pour chaque mission', missionsNote: "Ces missions viennent d'offres réelles. Pour chacune : la situation, ce que vous avez fait, le résultat.",
      profile: 'Ce que les employeurs vérifient', pitfalls: 'Les doutes auxquels répondre', edge: 'Ce qui fait la différence',
      salary: 'Avant de parler salaire', ask: 'À clarifier avec vous-même avant le jour J', sheet: 'Voir la fiche du métier', explore: 'Compétences officielles, employeurs, offres', load: "La fiche n'a pas pu être chargée. Choisissez à nouveau le métier.",
      questions: 'Questions possibles pour ce métier', why: 'Ce qui est vérifié :', prep: 'À préparer :'
    },
    en: {
      wait: { offre: 'Comparing. This can take up to a minute.', cv: 'Translating…', entretien: 'Preparing the questions…' },
      done: 'Here is the result.', redo: 'The answer is in French. Run it again to get it in English.',
      short: { ad: 'Paste the text of the ad: at least 200 characters are needed.', cv: 'Attach your CV or paste its text: at least 200 characters are needed.', line: 'Paste a CV line, at least 15 characters.', career: 'Choose a career.' },
      long: { ad: 'The ad is too long: keep the responsibilities and the profile wanted.', cv: 'Your CV is too long: 10,000 characters at most. Remove the list of publications, for example.' },
      rate: 'You have reached the limit of requests for this hour. Try again in an hour.',
      off: 'The AI is not answering right now. Your text is still here: try again in a few minutes.',
      net: 'The request did not go through. Check your connection and try again.',
      file: { reading: 'Reading the file…', ok: 'Text read. Check it below, then remove your name and address.', size: 'This file is over 10 MB. Paste the text instead.', type: 'Choose a PDF or a Word file (.docx), or paste the text.', locked: 'This PDF is protected by a password. Paste the text instead.', empty: 'This file holds no readable text: it is probably a picture. Paste the text instead.', broken: 'This file could not be read. Paste the text instead.' },
      notAd: 'This text does not look like a job ad. Paste the responsibilities and the profile wanted.',
      scam: 'Careful: this ad asks for money, bank details or identity papers. A serious employer does not do that before hiring.',
      few: 'The ad gives too few requirements to work out a percentage.',
      scoreText: 'of the requirements of the ad show in your CV. This is not your chance of being hired.',
      since: function (d) { return d ? (d > 0 ? '+' : '−') + Math.abs(d) + ' point' + (Math.abs(d) > 1 ? 's' : '') + ' since your last try.' : 'Same result as your last try.'; },
      st: { covered: 'Covered', partial: 'In part', absent: 'Missing' }, key: { covered: 'covered', partial: 'in part', absent: 'missing' },
      bar: 'One block per requirement', must: 'Required', plusRow: 'A plus', cat: { skills: 'Skills', experience: 'Experience', education: 'Degree', languages: 'Languages' },
      of: function (a, b) { return a + ' of ' + b; },
      first: 'To settle before applying', later: 'Pluses that are missing', none: 'Everything the ad requires shows in your CV.',
      shown: function (n) { return n > 1 ? 'The ' + n + ' requirements covered, with the proof' : 'The requirement covered, with the proof'; }, inCv: 'In your CV:', inAd: 'In the ad:',
      unproved: 'The AI thought it had seen it, but the passage it quoted is not in your CV. So it does not count.',
      fix: 'Is a line judged wrongly? Correct it and the percentage is worked out again.', todo: 'If you have done something marked missing, write it in your CV, then compare again.', fixOf: 'Your CV and this requirement: ',
      kw: 'Words of the ad missing from your CV', kwNote: 'Add only those that are true for you.',
      how: 'How this percentage is worked out', howText: ['An AI lists the requirements of the ad, then looks in your CV for a passage that shows each one. A passage that is not there word for word does not count.', 'The figure does not come from the AI. A required item is worth 3 points, a plus 1 point, and an item covered in part counts for half. These weights are my choice.', 'Personal qualities, such as being rigorous, are not counted: a CV cannot prove them.', 'From one try to the next, the same CV can move by about ten points: read the lines before the figure.'],
      mustTag: 'required', plus: 'a plus', copy: 'Copy', copied: 'Copied', copyKw: 'Copy the words',
      versions: 'Suggested versions', added: 'Not in your text, remove if not accurate:', terms: 'Vocabulary to change', missing: 'Add if true',
      aiOffer: 'An AI read the ad and the CV. It can be wrong: check each line.',
      ai: 'Written by an AI: read it carefully, it can be wrong. Keep only what you could talk about in an interview.',
      missions: 'Prepare a real example for each responsibility', missionsNote: 'These responsibilities come from real job ads. For each one: the situation, what you did, the result.',
      profile: 'What employers check', pitfalls: 'Doubts to answer', edge: 'What makes the difference',
      salary: 'Before you talk about pay', ask: 'Settle with yourself before the day', sheet: 'See the career page', explore: 'Official skills, employers, job ads', load: 'The career page could not be loaded. Choose the career again.',
      questions: 'Possible questions for this career', why: 'What they check:', prep: 'To prepare:'
    }
  };
  var lang = 'fr';
  var form = document.getElementById('tool'), out = document.getElementById('out'), statusEl = document.getElementById('status');
  var tool = form.getAttribute('data-tool'), select = document.getElementById('career'), sheetEl = document.getElementById('sheet');
  var busy = false, sheet = null, wanted = '';
  var MIN = { ad: 200, cv: 200, line: 15 };
  var shown = null; // language of the answer on the page
  var last = null; // /offre: the last ad compared, its reading and its score before any correction by hand

  function nb(s, l) { s = String(s); return (l || lang) === 'fr' ? s.replace(/ ([;:!?»])/g, '\u00a0$1').replace(/« /g, '«\u00a0') : s; }
  function t(k) { return nb(T[lang][k]); }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = nb(text); return e; }
  function add(p) { for (var i = 1; i < arguments.length; i++) if (arguments[i]) p.appendChild(arguments[i]); return p; }
  function labelled(label, text) { var p = el('p'); add(p, el('strong', '', label)); p.appendChild(document.createTextNode(' ' + nb(text))); return p; }
  function bullets(items) { var ul = el('ul'); items.forEach(function (x) { ul.appendChild(el('li', '', x)); }); return ul; }
  function percent(n) { return n + (lang === 'fr' ? '\u00a0%' : '%'); }
  function chips(list) { var c = el('ul', 'chips'); list.forEach(function (k) { c.appendChild(el('li', '', k)); }); return c; }
  function say(text, bad) { statusEl.textContent = text ? nb(text) : ''; statusEl.classList.toggle('bad', !!bad); }

  function copyButton(label, text) {
    var b = el('button', 'small', label); b.type = 'button';
    b.addEventListener('click', function () {
      var ok = function () { b.textContent = t('copied'); setTimeout(function () { b.textContent = nb(label); }, 2000); };
      // without clipboard access, select the text so that Ctrl+C works
      var select = function () { var src = b.previousElementSibling; if (!src) return; var r = document.createRange(); r.selectNodeContents(src); var s = getSelection(); s.removeAllRanges(); s.addRange(r); };
      if (navigator.clipboard) navigator.clipboard.writeText(text).then(ok, select); else select();
    });
    return b;
  }

  var RENDER = {
    offre: function (r, before) {
      var L = T[lang], items = r.requirements;
      if (r.scam) add(out, el('p', 'warn', L.scam));
      if (!r.isAd) { add(out, el('p', '', L.notAd)); return; }
      if (r.role) add(out, el('h2', '', r.role));
      var top = el('div'); add(out, top);
      function summary() {
        var n = items.length > 2 ? Score.score(items) : null, all = Score.count(items);
        top.textContent = '';
        if (n === null) add(top, el('p', '', L.few));
        else {
          add(top, add(el('div', 'score'), el('b', '', percent(n)), el('p', '', L.scoreText)));
          if (before !== null) add(top, el('p', 'hint', L.since(n - before)));
        }
        if (!items.length) return n;
        var key = el('ul', 'key');
        ['covered', 'partial', 'absent'].forEach(function (k) { add(key, add(el('li'), el('i', k), el('span', '', all[k] + ' ' + L.key[k] + (lang === 'fr' && k !== 'partial' && all[k] > 1 ? 's' : '')))); });
        var table = el('table', 'bars'), body = el('tbody');
        add(table, el('caption', 'hint', L.bar), body);
        function row(name, list, cut) {
          if (!list.length) return;
          var c = Score.count(list), blocks = el('div', 'blocks'), tr = el('tr', cut ? 'cut' : ''), th = el('th', '', name);
          th.scope = 'row'; blocks.setAttribute('aria-hidden', 'true');
          ['covered', 'partial', 'absent'].forEach(function (k) { list.forEach(function (x) { if (x.status === k) { var i = el('i', k); i.title = x.label + (lang === 'fr' ? '\u00a0: ' : ': ') + L.st[k]; add(blocks, i); } }); });
          add(body, add(tr, th, add(el('td'), blocks), el('td', '', L.of(c.covered, c.total))));
        }
        row(L.must, items.filter(function (x) { return x.essential; }));
        row(L.plusRow, items.filter(function (x) { return !x.essential; }));
        Object.keys(L.cat).forEach(function (k, i) { row(L.cat[k], items.filter(function (x) { return x.category === k; }), i === 0); });
        add(top, table, key);
        return n;
      }
      var first = summary();
      if (!items.length) return first;
      function line(x) {
        var pick = el('select'), li = el('li');
        pick.setAttribute('aria-label', nb(L.fixOf + x.label));
        ['covered', 'partial', 'absent'].forEach(function (k) { var o = el('option', '', L.st[k]); o.value = k; o.selected = x.status === k; add(pick, o); });
        pick.addEventListener('change', function () { x.status = pick.value; var n = summary(); if (n !== null) say(percent(n)); });
        var t = el('p', 't', x.label); t.appendChild(el('span', x.essential ? 'tag must' : 'tag', x.essential ? L.mustTag : L.plus));
        add(li, add(el('div', 'req'), t, pick));
        if (x.proof) { var p = el('p', '', L.inCv + ' '); p.appendChild(el('q', '', x.proof)); add(li, p); }
        else { var q = el('p', 'hint', L.inAd + ' '); q.appendChild(el('q', '', x.quote)); add(li, q); }
        if (x.unproved) add(li, el('p', 'hint', L.unproved)); else if (x.gap) add(li, el('p', '', x.gap));
        return li;
      }
      function rows(list) { var ul = el('ul', 'rows'); list.forEach(function (x) { add(ul, line(x)); }); return ul; }
      var order = { absent: 0, partial: 1 };
      function open(must) { return items.filter(function (x) { return x.status !== 'covered' && x.essential === must; }).sort(function (a, b) { return order[a.status] - order[b.status]; }); }
      var must = open(true), plus = open(false), ok = items.filter(function (x) { return x.status === 'covered'; });
      add(out, el('p', 'hint', L.fix + (must.length || plus.length ? ' ' + L.todo : '')));
      if (must.length) add(out, el('h2', '', L.first), rows(must)); else add(out, el('p', '', L.none));
      if (plus.length) add(out, el('h2', '', L.later), rows(plus));
      if (ok.length) add(out, add(el('details', 'q'), el('summary', '', L.shown(ok.length)), rows(ok)));
      var miss = r.keywords.filter(function (k) { return !k.inCv; }).map(function (k) { return k.word; });
      if (miss.length) add(out, el('h2', '', L.kw), el('p', 'hint', L.kwNote), chips(miss), copyButton(L.copyKw, miss.join(', ')));
      var how = add(el('details', 'q'), el('summary', '', L.how)); L.howText.forEach(function (x) { add(how, el('p', '', x)); });
      add(out, how);
      return first;
    },
    cv: function (r) {
      var v = el('ul', 'rows');
      r.versions.forEach(function (x) { add(v, add(el('li'), el('p', 't', x.angle), el('p', 'line', x.line), copyButton(T[lang].copy, nb(x.line)), x.added ? el('p', 'hint', T[lang].added + ' ' + x.added.join(', ')) : null)); });
      add(out, el('h2', '', T[lang].versions), v);
      if (r.terms.length) {
        var d = el('ul', 'rows');
        r.terms.forEach(function (x) { add(d, add(el('li'), el('p', 't', x.from + ' → ' + x.to), el('p', '', x.tip))); });
        add(out, el('h2', '', T[lang].terms), d);
      }
      if (r.missing.length) add(out, el('h2', '', T[lang].missing), bullets(r.missing));
    },
    entretien: function (r) {
      var q = el('ol', 'rows');
      r.questions.forEach(function (x) { add(q, add(el('li'), el('p', 't', x.question), labelled(T[lang].why, x.why), labelled(T[lang].prep, x.prepare))); });
      add(out, el('h2', '', T[lang].questions), q);
    }
  };

  function meters() {
    var as = document.querySelectorAll('textarea');
    for (var i = 0; i < as.length; i++) document.getElementById(as[i].id + '-n').textContent = as[i].value.length.toLocaleString(lang) + ' / ' + as[i].maxLength.toLocaleString(lang);
  }
  function firstInvalid() {
    var as = document.querySelectorAll('textarea'), bad = null;
    for (var i = 0; i < as.length; i++) {
      var size = as[i].value.trim().length, wrong = size < (MIN[as[i].name] || 0) || size > as[i].maxLength; // text read from a file can pass the limit
      if (wrong) as[i].setAttribute('aria-invalid', 'true'); else as[i].removeAttribute('aria-invalid');
      if (wrong && !bad) bad = as[i];
    }
    return bad;
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (busy) return;
    var bad = firstInvalid();
    if (bad) { say(T[lang][bad.value.trim().length > bad.maxLength ? 'long' : 'short'][bad.name], true); bad.focus(); return; }
    var body = { lang: lang }, fs = form.querySelectorAll('textarea,input:not([type=file])');
    for (var i = 0; i < fs.length; i++) body[fs[i].name] = fs[i].value;
    if (select) { if (!select.value) { say(T[lang].short.career, true); return; } body.career = select.value; }
    var button = form.querySelector('.go'), ctl = new AbortController(), timer = setTimeout(function () { ctl.abort(); }, 90000);
    var askedCareer = body.career, again = last && last.ad === body.ad && last.lang === lang ? last : null;
    if (again) body.reading = again.reading; // same ad: the same list of requirements, so the two scores compare
    busy = true; button.setAttribute('aria-disabled', 'true'); shown = null; out.hidden = true; say(T[lang].wait[tool]);
    fetch('/api/tools/' + tool, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: ctl.signal })
      .then(function (res) { return res.json().then(function (d) { return { status: res.status, d: d }; }); })
      .then(function (r) {
        if (r.status === 200 && r.d.result) {
          if (select && select.value !== askedCareer) { say(''); return; } // another career was chosen meanwhile
          // everything around the answer is in the language it was asked in, even if the reader switched meanwhile
          var now = lang; lang = shown = body.lang;
          out.textContent = ''; out.lang = lang;
          var n = RENDER[tool](r.d.result, again ? again.score : null);
          last = tool === 'offre' && typeof n === 'number' ? { ad: body.ad, lang: body.lang, reading: r.d.reading, score: n } : null;
          add(out, el('p', 'hint', T[lang][tool === 'offre' ? 'aiOffer' : 'ai']));
          lang = now;
          if (lang !== shown) { say(T[lang].redo); return; } // kept hidden: switching back shows it
          out.hidden = false; say(T[lang].done);
          out.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
          out.focus({ preventScroll: true });
        } else if (r.status === 429) say(T[lang].rate, true);
        else if (r.status === 400 && r.d.error && T[lang].short[r.d.error.message]) say(T[lang].short[r.d.error.message], true);
        else say(T[lang].off, true);
      })
      .catch(function () { say(T[lang].net, true); })
      .then(function () { clearTimeout(timer); busy = false; button.removeAttribute('aria-disabled'); });
  });
  form.addEventListener('input', meters);

  function renderSheet() {
    sheetEl.textContent = '';
    if (!sheet) return;
    var c = sheet[lang], a = el('a', '', T[lang].sheet); a.href = '/metiers/' + encodeURIComponent(sheet.slug);
    var x = el('a', '', T[lang].explore); x.href = '/explorer?metier=' + encodeURIComponent(select.value);
    add(sheetEl, el('h2', '', c.title), el('p', '', c.summary), add(el('p'), a, document.createElement('br'), x),
      el('h2', '', T[lang].missions), el('p', 'hint', T[lang].missionsNote), bullets(c.missions),
      el('h2', '', T[lang].profile), bullets(c.profile), el('h2', '', T[lang].edge), bullets(c.edge),
      el('h2', '', T[lang].pitfalls), bullets(c.pitfalls),
      el('h2', '', T[lang].salary), c.salary.length ? bullets(c.salary) : null, el('p', '', c.salaryNote),
      el('h2', '', T[lang].ask), bullets(c.notForYou));
  }
  function choose(id) {
    wanted = id; sheet = null; shown = null; out.hidden = true; say(''); form.hidden = !id; renderSheet();
    try { history.replaceState(null, '', id ? '?metier=' + encodeURIComponent(id) : location.pathname); } catch (e) { /* ignored */ }
    if (!id) return;
    fetch('/metiers/data/' + encodeURIComponent(id) + '.json').then(function (r) { if (!r.ok) throw 0; return r.json(); })
      .then(function (d) { if (wanted === id) { sheet = d; renderSheet(); } })
      .catch(function () { if (wanted === id) sheetEl.textContent = t('load'); });
  }

  // called by the page's language script, once at load and at each switch
  window.onLang = function (l) {
    lang = l; meters(); if (!busy) say(shown && shown !== l ? T[l].redo : '');
    if (shown) out.hidden = shown !== l; // an answer stays in its language: never under titles in the other
    var gs = document.querySelectorAll('optgroup');
    for (var i = 0; i < gs.length; i++) gs[i].label = gs[i].getAttribute('data-l' + l);
    if (select) renderSheet();
  };
  var file = document.getElementById('file');
  if (file) file.addEventListener('change', function () {
    var f = file.files[0], note = document.getElementById('file-s'), box = document.getElementById('cv');
    function tell(k, bad) { note.textContent = nb(T[lang].file[k]); note.classList.toggle('bad', !!bad); }
    if (!f) return;
    tell('reading');
    CvFile.read(f).then(function (text) { if (file.files[0] !== f) return; box.value = text; meters(); tell('ok'); }, function (e) { if (file.files[0] === f) tell(e.message, true); });
  });
  // an ad chosen on /explorer comes with its text; nothing is sent until the reader asks
  try { var kept = tool === 'offre' && sessionStorage.getItem('offre-ad'); if (kept) { document.getElementById('ad').value = kept; sessionStorage.removeItem('offre-ad'); } } catch (e) { /* ignored */ }
  if (select) {
    select.addEventListener('change', function () { choose(select.value); });
    var id = new URLSearchParams(location.search).get('metier');
    if (id && Array.prototype.some.call(select.options, function (o) { return o.value === id; })) { select.value = id; choose(id); }
  }
})();
