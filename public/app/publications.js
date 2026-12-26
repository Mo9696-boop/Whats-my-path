// /publications (built by scripts/build-explorer.mjs): the reader's own papers, found by identifier, ticked by them, copied
// into a CV. The choice stays in this browser (Store, « pubs »). Everything received is inserted as text, never as HTML.
(function () {
  'use strict';
  var T = {
    fr: {
      wait: 'Recherche en cours…', bad: "Ce n'est ni un idHAL, ni un identifiant ORCID valable, ni un DOI. Un nom seul ne suffit pas.", none: "Rien trouvé pour cet identifiant. Vérifiez-le, ou essayez avec le DOI de l'article.", fail: "Le service n'a pas répondu. Vos choix sont gardés : réessayez dans quelques minutes, ou essayez avec un autre identifiant.", found: ['publication trouvée. Cochez-la si elle est de vous.', 'publications trouvées. Cochez seulement les vôtres.'], cut: 'Seules les 300 plus récentes sont affichées.',
      noYear: 'année non précisée', noAuthors: 'auteurs non fournis par ', noWhere: 'revue non précisée', see: 'Voir la publication', from: 'Source : ', at: ', consulté le ', all: 'Tout cocher', nothing: 'Tout décocher', complete: 'Compléter les auteurs avec Crossref', completing: 'Recherche des auteurs…', left: ' sans auteurs après cette recherche.', copy: 'Copier la liste', copied: 'Copié', remove: 'Retirer de ma liste', full: "Votre navigateur refuse d'enregistrer : la liste sera perdue si vous fermez la page."
    },
    en: {
      wait: 'Searching…', bad: 'This is not an idHAL, a valid ORCID iD or a DOI. A name alone is not enough.', none: "Nothing found for this identifier. Check it, or try the paper's DOI.", fail: 'The service did not answer. Your choices are kept: try again in a few minutes, or try another identifier.', found: ['publication found. Tick it if it is yours.', 'publications found. Tick only yours.'], cut: 'Only the 300 most recent are shown.',
      noYear: 'year not given', noAuthors: 'authors not provided by ', noWhere: 'journal not given', see: 'See the publication', from: 'Source: ', at: ', read on ', all: 'Tick all', nothing: 'Untick all', complete: 'Complete the authors with Crossref', completing: 'Looking for the authors…', left: ' still without authors after this search.', copy: 'Copy the list', copied: 'Copied', remove: 'Remove from my list', full: 'Your browser refuses to save: the list will be lost if you close the page.'
    }
  };
  var $ = function (id) { return document.getElementById(id); }, lang = 'fr', found = null, status = null, asking = 0, MAX = 300;
  var mine = Store.read().pubs; if (!Array.isArray(mine)) mine = [];
  function nb(s) { s = String(s); return lang === 'fr' ? s.replace(/ ([;:!?»])/g, '\u00a0$1').replace(/« /g, '«\u00a0') : s; }
  function t(k) { return T[lang][k]; }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = nb(text); return e; }
  function add(p) { for (var i = 1; i < arguments.length; i++) if (arguments[i]) p.appendChild(arguments[i]); return p; }
  function button(text, fn, about) { var b = el('button', 'small', text); b.type = 'button'; if (about) b.setAttribute('aria-label', nb(text + (lang === 'fr' ? ' : ' : ': ') + about)); b.addEventListener('click', function () { fn(b); }); return b; }
  function day(iso) { return new Date(iso + 'T12:00:00').toLocaleDateString(lang === 'fr' ? 'fr-FR' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' }); }
  function same(a, b) { return a.doi && b.doi ? a.doi.toLowerCase() === b.doi.toLowerCase() : a.title.toLowerCase() === b.title.toLowerCase() && a.year === b.year; }
  function kept(p) { return mine.some(function (x) { return same(x, p); }); }
  function save(next) { mine = next.slice(0, MAX); say(Store.write({ pubs: mine.length ? mine : null }) ? null : 'full'); }
  function say(k, before) { status = k ? [k, before || ''] : null; $('p-msg').textContent = k ? nb((before || '') + t(k)) : ''; }

  function row(p) {
    var l = el('label', 'pub'), i = document.createElement('input'), s = el('span'); i.type = 'checkbox'; i.checked = kept(p);
    i.addEventListener('change', function () { save(i.checked ? mine.concat(p) : mine.filter(function (x) { return !same(x, p); })); showMine(); });
    add(s, el('b', '', p.title), el('span', '', p.authors.length ? p.authors.slice(0, 6).join(', ') + (p.authors.length > 6 ? '…' : '') : t('noAuthors') + p.from), document.createElement('br'), el('span', '', [p.where || t('noWhere'), p.year || t('noYear')].join(', ')));
    return add(el('li'), add(l, i, s));
  }
  function showFound() {
    var box = $('p-list'); box.textContent = ''; if (!found || !found.items.length) return;
    var n = found.items.length, ul = el('ul', 'rows'); found.items.forEach(function (p) { add(ul, row(p)); });
    add(box, el('p', '', n + ' ' + t('found')[n > 1 ? 1 : 0] + (found.total > n && n >= Sources.HAL_ROWS ? ' ' + t('cut') : '')));
    if (n > 1) add(box, add(el('p', 'act'), button(t('all'), function () { save(mine.concat(found.items.filter(function (p) { return !kept(p); }))); show(); }), button(t('nothing'), function () { save(mine.filter(function (x) { return !found.items.some(function (p) { return same(x, p); }); })); show(); })));
    add(box, ul, el('p', 'src', t('from') + found.items[0].from + t('at') + day(found.date) + '.'));
  }
  function showMine() {
    $('p-mine').hidden = !mine.length; var box = $('p-out'); box.textContent = ''; if (!mine.length) return;
    var style = $('p-style').value, list = mine.slice().sort(function (a, b) { return (b.year || 0) - (a.year || 0); }), ul = el('ul', 'rows');
    list.forEach(function (p) {
      var href = p.doi ? 'https://doi.org/' + encodeURI(p.doi) : p.url, a = null;
      if (href) { a = el('a', '', t('see')); a.href = href; a.target = '_blank'; a.rel = 'noopener noreferrer'; }
      add(ul, add(el('li'), el('p', 'cite', Sources.cite(p, style)), add(el('p', 'act'), a, button(t('remove'), function () { save(mine.filter(function (x) { return !same(x, p); })); show(); }, p.title))));
    });
    add(box, ul);
    var text = list.map(function (p) { return Sources.cite(p, style); }).join('\n');
    var lacking = list.filter(function (p) { return !p.authors.length && p.doi; }), acts = el('p', 'act');
    add(acts, button(t('copy'), function (b) { navigator.clipboard.writeText(text).then(function () { b.textContent = t('copied'); setTimeout(function () { b.textContent = nb(t('copy')); }, 2000); }, function () { getSelection().selectAllChildren(ul); }); }));
    if (style === 'full' && lacking.length) add(acts, button(t('complete'), function (b) { b.disabled = true; complete(lacking.slice(0, 20)); }));
    add(box, acts);
  }
  /** Asks Crossref one paper after the other, and fills only what was missing. */
  function complete(todo) {
    say('completing'); var got = 0;
    todo.reduce(function (before, p) {
      return before.then(function () { return Sources.crossref(p.doi); }).then(function (c) {
        if (c.authors.length) got++;
        mine = mine.map(function (x) { if (!same(x, p)) return x; var y = Object.assign({}, x); ['where', 'year', 'volume', 'issue', 'pages'].forEach(function (k) { if (!y[k]) y[k] = c[k]; }); y.authors = c.authors; return y; });
      }).catch(function () { /* this one stays as it was */ });
    }, Promise.resolve()).then(function () { save(mine); if (got < todo.length) say('left', String(todo.length - got)); showMine(); });
  }
  function show() { showFound(); showMine(); }
  $('p-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var q = Sources.identify($('p-id').value), me = ++asking; found = null; showFound();
    if (!q) { say('bad'); $('p-id').focus(); return; }
    say('wait');
    Sources.publications(q).then(function (d) { if (me !== asking) return; var n = new Date(); found = { items: d.items, total: d.total, date: new Date(n.getTime() - n.getTimezoneOffset() * 60000).toISOString().slice(0, 10) }; say(d.items.length ? null : 'none'); showFound(); })
      .catch(function (err) { if (me === asking) say(err.status === 404 ? 'none' : 'fail'); });
  });
  $('p-style').addEventListener('change', showMine);
  window.onLang = function (l) { lang = l; if (status) say(status[0], status[1]); show(); };
})();
