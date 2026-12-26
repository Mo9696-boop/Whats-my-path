// « Mon suivi » (public/suivi.html, built by scripts/build-apply.mjs): what this browser remembers (public/app/store.js).
// Nothing is sent, except when the reader asks to recalculate their result with the skills gained (/api/owner).
(function () {
  'use strict';
  var T = {
    fr: {
      none: "Aucun résultat gardé sur ce navigateur.", start: 'Faire le diagnostic', from: 'Résultat du ', bilan: 'Où en êtes-vous ? Trois questions anonymes', open: 'Ouvrir mon résultat', plan: ' actions cochées sur ',
      noCareer: "Rien pour l'instant. Sur votre résultat, choisissez « Me correspond » ou « À creuser » sous un métier.", remove: 'Retirer', act: "Passer à l'action", firm: "Fiche de l'entreprise", compare: 'Comparer côte à côte', sheet: 'Voir la fiche',
      fits: 'me correspond', explore: 'à creuser', update: 'Recalculer mon résultat', busy: 'Calcul…', noKey: "Pour recalculer, il faut un résultat gardé sur ce navigateur.",
      same: 'Résultat recalculé. Vos trois premières pistes ne changent pas.', moved: 'Résultat recalculé. Vos trois premières pistes : ', fail: 'Le calcul a échoué. Rien n\'a changé : réessayez.', old: 'Ce résultat vient d\'un ancien questionnaire. Refaites le diagnostic pour le mettre à jour.', full: 'Votre résultat compte déjà 15 compétences, le maximum.',
      noApp: "Aucune candidature notée.", status: { todo: 'À envoyer', sent: 'Envoyée', chased: 'Relancée', interview: 'Entretien', offer: 'Offre reçue', no: 'Refus' }, since: 'depuis le ', del: 'Supprimer', ad: "Voir l'annonce", stLabel: 'Où en est la candidature : ', badUrl: "L'adresse doit commencer par http.", needTitle: 'Indiquez au moins le poste.', saved: 'Ajoutée.', noStore: 'Ce navigateur refuse de garder des données. Rien n\'a été noté.',
      clear: 'Effacer tout ce que garde ce navigateur ? Votre résultat reste sur le serveur : copiez d\'abord votre lien personnel si vous voulez le retrouver ou le supprimer.', cleared: 'Tout est effacé sur ce navigateur.'
    },
    en: {
      none: 'No result kept on this browser.', start: 'Take the assessment', from: 'Result of ', bilan: 'Where are you now? Three anonymous questions', open: 'Open my result', plan: ' actions ticked out of ',
      noCareer: 'Nothing yet. On your result, choose "Fits me" or "Explore further" under a career.', remove: 'Remove', act: 'Take action', firm: 'Company record', compare: 'Compare side by side', sheet: 'See the career page',
      fits: 'fits me', explore: 'to explore', update: 'Recalculate my result', busy: 'Calculating…', noKey: 'Recalculating needs a result kept on this browser.',
      same: 'Result recalculated. Your first three paths do not change.', moved: 'Result recalculated. Your first three paths: ', fail: 'The calculation failed. Nothing changed: try again.', old: 'This result comes from an older questionnaire. Take the assessment again to update it.', full: 'Your result already has 15 skills, the maximum.',
      noApp: 'No application noted.', status: { todo: 'To send', sent: 'Sent', chased: 'Followed up', interview: 'Interview', offer: 'Offer received', no: 'Rejected' }, since: 'since ', del: 'Delete', ad: 'See the ad', stLabel: 'Status of the application: ', badUrl: 'The address must start with http.', needTitle: 'Enter at least the job title.', saved: 'Added.', noStore: 'This browser refuses to keep data. Nothing was noted.',
      clear: 'Erase everything this browser keeps? Your result stays on the server: copy your personal link first if you want to find or delete it.', cleared: 'Everything is erased on this browser.'
    }
  };
  var SKILLS = JSON.parse(document.getElementById('know').textContent), MAX_SKILLS = 15, MAX_APPS = 200;
  var TITLES = JSON.parse(document.getElementById('titles').textContent);
  var lang = 'fr', $ = function (id) { return document.getElementById(id); };
  function nb(s) { s = String(s); return lang === 'fr' ? s.replace(/ ([;:!?»])/g, '\u00a0$1').replace(/« /g, '«\u00a0') : s; }
  function t(k) { return nb(T[lang][k]); }
  function el(tag, text, cls) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = nb(text); return e; }
  function add(p) { for (var i = 1; i < arguments.length; i++) if (arguments[i]) p.appendChild(arguments[i]); return p; }
  function link(href, text, cls) { var a = el('a', text, cls); a.href = href; return a; }
  function button(text, fn, about) { var b = el('button', text, 'small'); b.type = 'button'; if (about) b.setAttribute('aria-label', nb(text + (lang === 'fr' ? ' : ' : ': ') + about)); b.addEventListener('click', fn); return b; }
  function day(iso) { var d = new Date(iso + 'T12:00:00'); return isNaN(d) ? '' : d.toLocaleDateString(lang === 'fr' ? 'fr-FR' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' }); }
  function today() { var d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); }
  function fill(id) { var box = $(id); box.textContent = ''; return box; }
  /** A title kept in one language, in the language of the page; a career no longer published keeps the title it had. */
  function title(kept, id) {
    var pair = has(TITLES, id) ? TITLES[id] : Object.keys(TITLES).map(function (k) { return TITLES[k]; }).filter(function (x) { return x.indexOf(kept) >= 0; })[0];
    return pair ? pair[lang === 'fr' ? 0 : 1] : kept;
  }
  function safeUrl(u) { return /^https?:\/\/[^\s]+$/i.test(u || ''); }
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }

  function result(S) {
    var box = fill('s-result');
    if (!S.key) { add(box, el('p', t('none')), link('/', t('start'), 'cta')); return; }
    add(box, el('p', T[lang].from + (day(S.date) || '') + (S.first ? (lang === 'fr' ? ' : ' : ': ') + title(S.first) : ''), 'line'));
    if (S.plan && S.plan.n) {
      var m = document.createElement('progress'); m.max = S.plan.n; m.value = S.plan.d;
      var text = S.plan.d + T[lang].plan + S.plan.n; m.setAttribute('aria-label', text);
      add(box, m, el('p', text));
    }
    add(box, link('/#k=' + encodeURIComponent(S.key), t('open'), 'cta'));
    if (!S.bilan && Date.now() - Date.parse(S.date) > 80 * 864e5) add(box, add(el('p'), link('/bilan', t('bilan'))));
  }
  function careers(S) {
    var box = fill('s-careers'), ids = Object.keys(S.careers).filter(function (id) { return S.careers[id].s === 'fits' || S.careers[id].s === 'explore'; });
    if (!ids.length) { add(box, el('p', t('noCareer'))); return; }
    var ul = add(el('ul', undefined, 'rows'));
    ids.forEach(function (id) {
      var c = S.careers[id], li = el('li'), p = el('p', title(c.t, id) + ', ' + T[lang][c.s], 't');
      var row = add(el('p'), c.slug ? link('/metiers/' + encodeURIComponent(c.slug), t('sheet')) : null, document.createTextNode(' '), has(TITLES, id) ? link('/explorer?metier=' + encodeURIComponent(id), t('act')) : null, document.createTextNode(' '), button(t('remove'), function () {
        var S2 = Store.read(), next = Object.assign({}, S2.careers); delete next[id]; Store.write({ careers: next }); show(); }, title(c.t, id)));
      add(ul, add(li, p, row));
    });
    add(box, ul);
    if (ids.length > 1) add(box, link('/metiers/?comparer=' + ids.slice(0, 3).map(encodeURIComponent).join(','), t('compare'), 'cta'));
  }
  function skills(S) {
    var box = fill('s-skills'), seen = {};
    Object.keys(S.careers).forEach(function (id) { if (S.careers[id].s === 'fits' || S.careers[id].s === 'explore') (S.careers[id].m || []).forEach(function (k) { if (has(SKILLS, k)) seen[k] = 1; }); });
    S.skills.forEach(function (k) { if (has(SKILLS, k)) seen[k] = 1; });
    var ids = Object.keys(seen); $('sec-skills').hidden = !ids.length;
    ids.forEach(function (k) {
      var l = el('label', undefined, 'chk'), i = document.createElement('input'); i.type = 'checkbox'; i.checked = S.skills.indexOf(k) >= 0;
      i.addEventListener('change', function () { var cur = Store.read().skills.filter(function (x) { return x !== k; }); Store.write({ skills: i.checked ? cur.concat(k) : cur }); $('s-update').disabled = !Store.read().skills.length; });
      add(box, add(l, i, el('span', SKILLS[k][lang])));
    });
    var b = $('s-update'); b.textContent = t('update'); b.disabled = !S.skills.length;
  }
  function owner(body) {
    return fetch('/api/owner', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().then(function (d) { return { status: r.status, d: d }; }, function () { return { status: r.status }; }); }, function () { return { status: 0 }; });
  }
  function recalculate() {
    var S = Store.read(), b = $('s-update'), msg = $('s-msg');
    if (!S.key) { msg.textContent = t('noKey'); return; }
    b.disabled = true; b.textContent = t('busy'); msg.textContent = '';
    var end = function (k) { msg.textContent = t(k); b.textContent = t('update'); b.disabled = false; };
    owner({ key: S.key, action: 'open', lang: lang }).then(function (r) {
      if (r.status !== 200) { end('fail'); return; }
      var a = r.d.answers, know = (a.know || []).slice(), before = r.d.result.careers.slice(0, 3).map(function (c) { return c.id; }).join();
      S.skills.forEach(function (k) { if (know.indexOf(k) < 0) know.push(k); });
      if (know.length > MAX_SKILLS) { end('full'); return; }
      owner({ key: S.key, action: 'refine', lang: lang, answers: Object.assign({}, a, { know: know }) }).then(function (r2) {
        if (r2.status !== 200) { end(r2.status === 400 ? 'old' : 'fail'); return; }
        var top = r2.d.result.careers.slice(0, 3), next = Object.assign({}, Store.read().careers);
        Object.keys(next).forEach(function (id) { next[id] = Object.assign({}, next[id], { m: (next[id].m || []).filter(function (k) { return know.indexOf(k) < 0; }) }); });
        Store.write({ skills: [], careers: next, first: top[0].title }); show();
        msg.textContent = top.map(function (c) { return c.id; }).join() === before ? t('same') : t('moved') + top.map(function (c) { return c.title; }).join(' ; ') + '.';
      });
    });
  }
  function applications(S) {
    var box = fill('s-apps');
    if (!S.apps.length) { add(box, el('p', t('noApp'))); return; }
    var ul = el('ul', undefined, 'rows');
    S.apps.forEach(function (a) {
      var name = a.t + (a.c ? ', ' + a.c : ''), sel = document.createElement('select'); sel.setAttribute('aria-label', nb(T[lang].stLabel + name));
      Object.keys(T[lang].status).forEach(function (k) { var o = el('option', T[lang].status[k]); o.value = k; o.selected = k === a.s; add(sel, o); });
      sel.addEventListener('change', function () { edit(a.id, { s: sel.value, d: today() }); });
      var row = add(el('p', undefined, 'app'), sel, el('span', T[lang].since + day(a.d)), safeUrl(a.u) ? ext(a.u, a.k === 'spont' ? 'firm' : 'ad') : null, button(t('del'), function () { edit(a.id, null); }, name));
      add(ul, add(el('li'), el('p', name, 't'), row));
    });
    add(box, ul);
  }
  function ext(u, k) { var a = link(u, t(k)); a.target = '_blank'; a.rel = 'noopener noreferrer'; return a; }
  function edit(id, patch) {
    Store.write({ apps: Store.read().apps.reduce(function (out, x) { if (x.id !== id) out.push(x); else if (patch) out.push(Object.assign({}, x, patch)); return out; }, []) }); show();
  }
  $('app-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var v = function (id) { return $(id).value.trim(); }, msg = $('app-msg');
    if (!v('app-t')) { msg.textContent = t('needTitle'); $('app-t').focus(); return; }
    if (v('app-u') && !safeUrl(v('app-u'))) { msg.textContent = t('badUrl'); $('app-u').focus(); return; }
    var item = { id: String(Date.now()), t: v('app-t'), c: v('app-c'), u: v('app-u'), s: 'todo', d: today() };
    var ok = Store.write({ apps: [item].concat(Store.read().apps).slice(0, MAX_APPS) });
    msg.textContent = t(ok ? 'saved' : 'noStore'); if (ok) { e.target.reset(); show(); }
  });
  $('s-update').addEventListener('click', recalculate);
  $('s-clear').addEventListener('click', function () { if (confirm(t('clear'))) { Store.clear(); show(); $('s-cleared').textContent = t('cleared'); } });
  function show() { var S = Store.read(); result(S); careers(S); skills(S); applications(S); }
  window.onLang = function (l) { lang = l; show(); };
})();
