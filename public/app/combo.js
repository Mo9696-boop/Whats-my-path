// Text fields with suggestions while typing. Used on /metiers, /explorer and /entretien.
//   <select data-combo id="…"> becomes a field one can type in. The select stays in the page, hidden: it holds the options
//   and the value, and still sends « change ». data-t on an option: other titles, separated by |. data-region: its region.
//   Combo.field(input, { items, pick, … }) puts suggestions under any other text field.
window.Combo = (function () {
  'use strict';
  var T = { fr: { none: 'Aucun résultat', aka: 'Aussi appelé\u00a0: ', list: 'Suggestions' }, en: { none: 'No result', aka: 'Also called: ', list: 'Suggestions' } };
  var CSS = '.combo{position:relative}select[hidden]{display:none!important}' +
    '.combo .pick{box-sizing:border-box;width:100%;padding-right:36px;text-overflow:ellipsis;background:#fff url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'12\' height=\'8\' fill=\'none\' stroke=\'%23555\' stroke-width=\'2\'%3E%3Cpath d=\'m1 1 5 5 5-5\'/%3E%3C/svg%3E") no-repeat right 12px center}' +
    '.combo .pick::placeholder{color:var(--ink);opacity:1}' +
    '.sug{position:absolute;z-index:5;top:100%;left:0;box-sizing:border-box;min-width:100%;width:min(340px,100vw - 40px);max-height:320px;overflow-y:auto;margin:4px 0 0;padding:4px;list-style:none;background:#fff;border:1px solid var(--line);border-radius:10px;box-shadow:0 8px 24px rgba(20,30,50,.16)}' +
    '.sug.end{left:auto;right:0}.sug[hidden]{display:none}' +
    '.sug li{margin:0;padding:10px;border-radius:7px;font-size:15px;line-height:1.35;color:var(--ink);cursor:pointer}' +
    '.sug small{display:block;font-size:13px;color:var(--ink2,#4A5B6B)}.sug li:hover{background:#f3f4f7}' +
    '.sug li.on{background:#e8ecf5;box-shadow:inset 3px 0 0 var(--route)}.sug li[aria-selected="true"]{font-weight:700}' +
    '.sug li:not([data-i]){cursor:default;background:none}.sug .grp{font-size:13px;font-weight:700;color:var(--route);padding-bottom:4px}';
  var style = document.createElement('style'); style.textContent = CSS; document.head.appendChild(style);

  function t(k) { return T[document.documentElement.lang === 'en' ? 'en' : 'fr'][k]; }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function fold(x) { return x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\u2019/g, "'").toLowerCase(); }
  function words(x) { return fold(x).split(/\s+/).filter(Boolean); }
  /** 0: starts with the text, 1: every typed word starts a word, 2: found inside words (3 letters or more), -1: no. */
  function rank(text, q) {
    var f = fold(text), ws = words(q); if (!ws.length || f.indexOf(ws.join(' ')) === 0) return 0;
    var ps = f.split(/[^a-z0-9&+]+/);
    if (ws.every(function (w) { return ps.some(function (p) { return p.indexOf(w) === 0; }) || (/[^a-z0-9&+]/.test(w) && f.indexOf(w) >= 0); })) return 1;
    return ws.every(function (w) { return w.length > 2 && f.indexOf(w) >= 0; }) ? 2 : -1;
  }
  /** One suggestion for the typed text, or null. A title that matches comes before another name of the same career. */
  function match(value, title, other, q, i) {
    var k = rank(title, q), aka = '';
    if (k < 0 || k > 1) { aka = (other || '').split('|').filter(function (a) { return a && rank(a, q) >= 0 && rank(a, q) < 2; })[0] || ''; k = aka ? 2 : k < 0 ? -1 : 3; }
    return k < 0 ? null : { v: value, t: title, note: aka && t('aka') + aka, k: k, i: i };
  }
  function sorted(list) { return list.filter(Boolean).sort(function (a, b) { return a.k - b.k || a.i - b.i; }); }

  /** o: items(text) gives the suggestions, pick(item), typed(), sync() when the field is left, value(), strict: only a listed choice counts. */
  function field(input, o) {
    var wrap = document.createElement('div'), ul = document.createElement('ul'), items = [], at = -1;
    wrap.className = 'combo'; input.parentNode.insertBefore(wrap, input); wrap.appendChild(input); wrap.appendChild(ul);
    ul.className = 'sug'; ul.id = input.id + '-list'; ul.hidden = true; ul.setAttribute('role', 'listbox'); ul.setAttribute('aria-label', t('list'));
    [['role', 'combobox'], ['aria-autocomplete', 'list'], ['aria-controls', ul.id], ['aria-expanded', 'false']].forEach(function (a) { input.setAttribute(a[0], a[1]); });
    function row(i) { return ul.querySelector('[data-i="' + i + '"]'); }
    function close() { ul.hidden = true; at = -1; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); }
    function mark(i) {
      var old = row(at), li = row(i); if (old) old.classList.remove('on'); at = i;
      if (!li) { input.removeAttribute('aria-activedescendant'); return; }
      li.classList.add('on'); input.setAttribute('aria-activedescendant', li.id);
      var end = li.offsetTop + li.offsetHeight;
      if (li.offsetTop < ul.scrollTop) ul.scrollTop = i ? li.offsetTop : 0; else if (end > ul.scrollTop + ul.clientHeight) ul.scrollTop = end - ul.clientHeight;
    }
    function show(q) {
      var group = ''; items = o.items(q); if (!items.length && !o.strict) { close(); return; }
      ul.setAttribute('aria-label', t('list'));
      ul.innerHTML = items.map(function (x, i) {
        var h = x.g && x.g !== group ? '<li class="grp" role="presentation">' + esc(x.g) + '</li>' : ''; group = x.g || group;
        return h + '<li role="option" id="' + ul.id + '-' + i + '" data-i="' + i + '" aria-selected="' + (!!o.value && o.value() === x.v) + '">' + esc(x.t) + (x.note ? '<small>' + esc(x.note) + '</small>' : '') + '</li>';
      }).join('') || '<li role="option" aria-disabled="true" aria-selected="false">' + t('none') + '</li>';
      ul.hidden = false; input.setAttribute('aria-expanded', 'true'); ul.scrollTop = 0; at = -1;
      ul.classList.remove('end'); if (ul.getBoundingClientRect().right > document.documentElement.clientWidth) ul.classList.add('end');
      if (!o.strict) return;
      if (words(q).length) { mark(0); return; }
      var now = ul.querySelector('[aria-selected="true"]'); if (now) ul.scrollTop = now.offsetTop - 80; // the whole list opens on the current choice
    }
    function pick(i) { var x = items[i]; close(); if (x) o.pick(x); }
    input.addEventListener('input', function () { if (o.typed) o.typed(); show(input.value); });
    if (o.strict) {
      input.addEventListener('focus', function () { input.select(); });
      input.addEventListener('click', function () { if (ul.hidden) show(''); });
    }
    input.addEventListener('blur', function () { close(); if (o.sync) o.sync(); });
    input.addEventListener('keydown', function (e) {
      if (e.isComposing) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault(); var d = e.key === 'ArrowDown' ? 1 : -1;
        if (ul.hidden) { show(o.strict ? '' : input.value); if (ul.hidden) return; }
        if (items.length) mark(at < 0 ? (d > 0 ? 0 : items.length - 1) : (at + d + items.length) % items.length);
      } else if (e.key === 'Enter') { if (!ul.hidden) { e.preventDefault(); if (at >= 0) pick(at); else close(); } }
      else if (e.key === 'Tab') { if (o.strict && !ul.hidden && at >= 0) pick(at); }
      else if (e.key === 'Escape' && !ul.hidden) { e.preventDefault(); close(); if (o.sync) o.sync(); }
    });
    // keep the focus in the field while the list is clicked or scrolled
    ul.addEventListener('mousedown', function (e) { e.preventDefault(); });
    ul.addEventListener('click', function (e) { var li = e.target.closest('[data-i]'); if (li) pick(+li.getAttribute('data-i')); });
  }

  var syncs = [];
  function syncAll() { syncs.forEach(function (f) { f(); }); }
  function fromSelect(sel) {
    var input = document.createElement('input'), label = document.querySelector('label[for="' + sel.id + '"]');
    input.type = 'text'; input.id = sel.id + '-q'; input.className = 'pick'; input.autocomplete = 'off'; input.spellcheck = false;
    sel.parentNode.insertBefore(input, sel); sel.hidden = true; if (label) label.htmlFor = input.id;
    function sync() { input.placeholder = sel.options[0].textContent; input.value = sel.value ? sel.options[sel.selectedIndex].textContent : ''; }
    function set(v) { var changed = sel.value !== v; sel.value = v; sync(); if (changed) sel.dispatchEvent(new Event('change', { bubbles: true })); }
    field(input, {
      strict: true, value: function () { return sel.value; }, pick: function (x) { set(x.v); },
      sync: function () { if (!input.value.trim()) set(''); else sync(); },
      items: function (q) {
        var os = Array.prototype.slice.call(sel.options);
        if (!words(q).length) return os.map(function (x) { return { v: x.value, t: x.textContent, g: x.parentNode.label }; });
        return sorted(os.map(function (x, i) {
          if (!i) return null;
          var r = x.getAttribute('data-region'), m = match(x.value, x.textContent, x.getAttribute('data-t'), q, i);
          return m || (r && rank(r, q) >= 0 && rank(r, q) < 2 ? { v: x.value, t: x.textContent, note: r, k: 4, i: i } : null);
        }));
      },
    });
    syncs.push(sync); sync();
  }
  document.querySelectorAll('select[data-combo]').forEach(fromSelect);
  // the page's own scripts set the language and the first value after this one has run
  new MutationObserver(syncAll).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  window.addEventListener('pageshow', syncAll);
  return { field: field, fold: fold, words: words, match: match, sorted: sorted };
})();
