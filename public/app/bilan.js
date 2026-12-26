// Three questions at 90 days (public/bilan.html, built by scripts/build-apply.mjs). Sends counter names, nothing else (docs/metrics.md).
(function () {
  'use strict';
  var T = {
    fr: { miss: 'Répondez aux trois questions pour envoyer.', thanks: 'Merci. Vos réponses sont comptées.', already: 'Vous avez déjà répondu depuis ce navigateur. Merci.', fail: "L'envoi a échoué. Vérifiez votre connexion, puis réessayez.", refused: 'Votre navigateur demande à ne pas être suivi : je respecte ce choix et vos réponses ne peuvent pas être comptées.' },
    en: { miss: 'Answer the three questions to send.', thanks: 'Thank you. Your answers are counted.', already: 'You have already answered from this browser. Thank you.', fail: 'Sending failed. Check your connection, then try again.', refused: 'Your browser asks not to be tracked: I respect that choice, so your answers cannot be counted.' }
  };
  var form = document.getElementById('bilan'), msg = document.getElementById('b-msg'), button = form.querySelector('[type="submit"]'), said = '', busy = false;
  function show() { var l = document.documentElement.lang === 'en' ? 'en' : 'fr'; msg.textContent = said ? (l === 'fr' ? T.fr[said].replace(/ ([:;!?])/g, '\u00a0$1') : T.en[said]) : ''; msg.className = 'status' + (/miss|fail/.test(said) ? ' bad' : ''); }
  function say(k, close) { said = k; if (close) form.hidden = true; show(); }
  window.onLang = show;
  if (!canCount()) say('refused', true);
  else if (Store.read().bilan) say('already', true);
  form.addEventListener('change', function (e) {
    if (e.target.name !== 'did' || !e.target.checked) return;
    form.querySelectorAll('[name="did"]').forEach(function (x) { if (x !== e.target && (x.value === 'b_none' || e.target.value === 'b_none')) x.checked = false; });
  });
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (busy) return;
    var picked = Array.prototype.slice.call(form.querySelectorAll('input:checked')), names = picked.map(function (x) { return x.name; });
    if (['did', 'now', 'match'].some(function (n) { return names.indexOf(n) < 0; })) { say('miss'); return; }
    busy = true; button.setAttribute('aria-disabled', 'true');
    ev(['bilan'].concat(picked.map(function (x) { return x.value; }))).then(function (ok) {
      busy = false; button.removeAttribute('aria-disabled');
      if (!ok) { say('fail'); return; }
      Store.write({ bilan: new Date().toISOString().slice(0, 10) });
      say('thanks', true); msg.focus();
    });
  });
})();
