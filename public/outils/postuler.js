// Behaviour of /offre, /cv and /entretien (pages built by scripts/build-apply.mjs).
// Everything that comes from the server is inserted as text, never as HTML.
(function () {
  'use strict';
  var T = {
    fr: {
      wait: { offre: "Comparaison en cours. Cela peut prendre jusqu'à une minute.", cv: 'Traduction en cours…', entretien: 'Préparation des questions…' },
      done: 'Voici le résultat.',
      short: { ad: "Collez le texte de l'annonce : il faut au moins 200 caractères.", profile: 'Décrivez votre expérience en au moins 40 caractères.', line: 'Collez une ligne de CV, au moins 15 caractères.', career: 'Choisissez un métier.' },
      rate: "Vous avez atteint la limite de demandes pour cette heure. Réessayez dans une heure.",
      off: "L'IA ne répond pas pour le moment. Votre texte est toujours là : réessayez dans quelques minutes.",
      net: "La demande n'a pas abouti. Vérifiez votre connexion et réessayez.",
      verdict: { strong: 'Votre profil correspond', possible: 'Candidature possible, avec des points à préparer', stretch: 'Offre éloignée de votre profil actuel' },
      matches: 'Ce que vous couvrez', gaps: 'Ce qui manque ou ne se voit pas', kw: "Les mots de l'annonce à reprendre", kwNote: 'Reprenez seulement ceux qui sont vrais pour vous.',
      you: 'Vous avez écrit :', check: 'à vérifier', checkNote: "Je n'ai pas retrouvé ce passage mot pour mot dans votre texte : vérifiez que c'est exact.",
      must: 'demandé', plus: 'un plus', copy: 'Copier', copied: 'Copié', copyKw: 'Copier les mots',
      versions: 'Versions proposées', added: "Absent de votre texte, à retirer si ce n'est pas exact :", terms: 'Le vocabulaire à changer', missing: 'À ajouter si c\'est vrai',
      ai: "Texte écrit par une IA : relisez-le, elle peut se tromper. Ne gardez que ce que vous pourriez raconter en entretien.",
      missions: 'Préparez un exemple vécu pour chaque mission', missionsNote: "Ces missions viennent d'offres réelles. Pour chacune : la situation, ce que vous avez fait, le résultat.",
      profile: 'Ce que les employeurs vérifient', pitfalls: 'Les doutes auxquels répondre', edge: 'Ce qui fait la différence',
      salary: 'Avant de parler salaire', ask: 'À clarifier avec vous-même avant le jour J', sheet: 'Voir la fiche du métier', explore: 'Compétences officielles, employeurs, offres', load: "La fiche n'a pas pu être chargée. Choisissez à nouveau le métier.",
      questions: 'Questions possibles pour ce métier', why: 'Ce qui est vérifié :', prep: 'À préparer :'
    },
    en: {
      wait: { offre: 'Comparing. This can take up to a minute.', cv: 'Translating…', entretien: 'Preparing the questions…' },
      done: 'Here is the result.',
      short: { ad: 'Paste the text of the ad: at least 200 characters are needed.', profile: 'Describe your experience in at least 40 characters.', line: 'Paste a CV line, at least 15 characters.', career: 'Choose a career.' },
      rate: 'You have reached the limit of requests for this hour. Try again in an hour.',
      off: 'The AI is not answering right now. Your text is still here: try again in a few minutes.',
      net: 'The request did not go through. Check your connection and try again.',
      verdict: { strong: 'Your profile matches', possible: 'Worth applying, with points to prepare', stretch: 'Far from your current profile' },
      matches: 'What you cover', gaps: 'What is missing or does not show', kw: 'Words of the ad to use', kwNote: 'Use only those that are true for you.',
      you: 'You wrote:', check: 'to check', checkNote: 'I did not find this passage word for word in your text: check that it is right.',
      must: 'required', plus: 'a plus', copy: 'Copy', copied: 'Copied', copyKw: 'Copy the words',
      versions: 'Suggested versions', added: 'Not in your text, remove if not accurate:', terms: 'Vocabulary to change', missing: 'Add if true',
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
  var MIN = { ad: 200, profile: tool === 'offre' ? 40 : 0, line: 15 };

  function nb(s, l) { s = String(s); return (l || lang) === 'fr' ? s.replace(/ ([;:!?»])/g, '\u00a0$1').replace(/« /g, '«\u00a0') : s; }
  function t(k) { return nb(T[lang][k]); }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = nb(text); return e; }
  function add(p) { for (var i = 1; i < arguments.length; i++) if (arguments[i]) p.appendChild(arguments[i]); return p; }
  function labelled(label, text) { var p = el('p'); add(p, el('strong', '', label)); p.appendChild(document.createTextNode(' ' + nb(text))); return p; }
  function bullets(items) { var ul = el('ul'); items.forEach(function (x) { ul.appendChild(el('li', '', x)); }); return ul; }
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
    offre: function (r) {
      var v = add(el('div', 'verdict ' + r.verdict), el('h2', '', T[lang].verdict[r.verdict]), r.role ? el('p', '', r.role) : null, el('p', '', r.summary));
      add(out, v);
      if (r.matches.length) {
        var m = el('ul', 'rows');
        r.matches.forEach(function (x) {
          var head = el('p', 't', x.requirement);
          if (!x.verified) head.appendChild(el('span', 'tag', T[lang].check));
          var quote = null;
          if (x.verified) { quote = el('p', '', T[lang].you + ' '); quote.appendChild(el('q', '', x.quote)); }
          add(m, add(el('li'), head, quote, el('p', '', x.why), x.verified ? null : el('p', 'hint', T[lang].checkNote)));
        });
        add(out, el('h2', '', T[lang].matches), m);
      }
      if (r.gaps.length) {
        var g = el('ul', 'rows');
        r.gaps.slice().sort(function (a, b) { return Number(b.essential) - Number(a.essential); }).forEach(function (x) {
          var head = el('p', 't', x.requirement); head.appendChild(el('span', x.essential ? 'tag must' : 'tag', x.essential ? T[lang].must : T[lang].plus));
          add(g, add(el('li'), head, el('p', '', x.advice)));
        });
        add(out, el('h2', '', T[lang].gaps), g);
      }
      if (r.keywords.length) {
        var c = el('ul', 'chips'); r.keywords.forEach(function (k) { c.appendChild(el('li', '', k)); });
        add(out, el('h2', '', T[lang].kw), el('p', 'hint', T[lang].kwNote), c, copyButton(T[lang].copyKw, r.keywords.join(', ')));
      }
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
      var wrong = as[i].value.trim().length < (MIN[as[i].name] || 0);
      if (wrong) as[i].setAttribute('aria-invalid', 'true'); else as[i].removeAttribute('aria-invalid');
      if (wrong && !bad) bad = as[i];
    }
    return bad;
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (busy) return;
    var bad = firstInvalid();
    if (bad) { say(T[lang].short[bad.name], true); bad.focus(); return; }
    var body = { lang: lang }, fs = form.querySelectorAll('textarea,input');
    for (var i = 0; i < fs.length; i++) body[fs[i].name] = fs[i].value;
    if (select) { if (!select.value) { say(T[lang].short.career, true); return; } body.career = select.value; }
    var button = form.querySelector('.go'), ctl = new AbortController(), timer = setTimeout(function () { ctl.abort(); }, 90000);
    var askedCareer = body.career;
    busy = true; button.setAttribute('aria-disabled', 'true'); out.hidden = true; say(T[lang].wait[tool]);
    fetch('/api/tools/' + tool, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: ctl.signal })
      .then(function (res) { return res.json().then(function (d) { return { status: res.status, d: d }; }); })
      .then(function (r) {
        if (r.status === 200 && r.d.result) {
          if (select && select.value !== askedCareer) { say(''); return; } // another career was chosen meanwhile
          out.textContent = ''; out.lang = lang;
          RENDER[tool](r.d.result); add(out, el('p', 'hint', T[lang].ai));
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
    wanted = id; sheet = null; out.hidden = true; say(''); form.hidden = !id; renderSheet();
    try { history.replaceState(null, '', id ? '?metier=' + encodeURIComponent(id) : location.pathname); } catch (e) { /* ignored */ }
    if (!id) return;
    fetch('/metiers/data/' + encodeURIComponent(id) + '.json').then(function (r) { if (!r.ok) throw 0; return r.json(); })
      .then(function (d) { if (wanted === id) { sheet = d; renderSheet(); } })
      .catch(function () { if (wanted === id) sheetEl.textContent = t('load'); });
  }

  // called by the page's language script, once at load and at each switch
  window.onLang = function (l) {
    lang = l; meters(); if (!busy) say('');
    var gs = document.querySelectorAll('optgroup');
    for (var i = 0; i < gs.length; i++) gs[i].label = gs[i].getAttribute('data-l' + l);
    if (select) renderSheet();
  };
  // an ad chosen on /explorer comes with its text; nothing is sent until the reader asks
  try { var kept = tool === 'offre' && sessionStorage.getItem('offre-ad'); if (kept) { document.getElementById('ad').value = kept; sessionStorage.removeItem('offre-ad'); } } catch (e) { /* ignored */ }
  if (select) {
    select.addEventListener('change', function () { choose(select.value); });
    var id = new URLSearchParams(location.search).get('metier');
    if (id && Array.prototype.some.call(select.options, function (o) { return o.value === id; })) { select.value = id; choose(id); }
  }
})();
