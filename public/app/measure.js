// « Est-ce que ça aide ? » on the method page: the totals of the anonymous answers (/api/measure). When they cannot be read,
// the sentence written in the page stays.
(function () {
  'use strict';
  var num = function (x, l) { return Number(x).toLocaleString(l === 'fr' ? 'fr-FR' : 'en-GB'); };
  var few = {
    fr: function (n, min) { return n + (n > 1 ? ' réponses' : ' réponse') + " pour l'instant. Le résultat s'affiche à partir de " + min + '.'; },
    en: function (n, min) { return n + (n === 1 ? ' answer' : ' answers') + ' so far. The result shows from ' + min + '.'; }
  };
  var L = {
    fr: [
      ['clarity', 'Savoir quels métiers existent, avant et après', function (x) { return x.n + ' réponses. En moyenne, ' + num(x.before, 'fr') + ' sur 5 avant le résultat et ' + num(x.after, 'fr') + ' après. Plus haut après : ' + x.up + ' ; pareil : ' + x.same + ' ; plus bas : ' + x.down + '.'; }],
      ['discovery', 'Découvrir un métier', function (x) { return x.yes + ' réponses sur ' + x.n + ' : au moins un métier était nouveau.'; }],
      ['ninety', '90 jours après', function (x) { return x.n + ' réponses. Ont parlé à un professionnel : ' + x.talk + ' ; ont candidaté : ' + x.apply + ' ; ont passé un entretien : ' + x.interview + ' ; rien de cela : ' + x.none + '. En poste hors de la recherche académique : ' + x.job + '. Le métier exercé ou visé était dans le résultat : ' + x.in + ' ; proche : ' + x.near + ' ; absent : ' + x.out + ' ; ne savent pas encore : ' + x.unsure + '.'; }]
    ],
    en: [
      ['clarity', 'Knowing which jobs exist, before and after', function (x) { return x.n + ' answers. On average, ' + num(x.before, 'en') + ' out of 5 before the result and ' + num(x.after, 'en') + ' after. Higher after: ' + x.up + '; same: ' + x.same + '; lower: ' + x.down + '.'; }],
      ['discovery', 'Discovering a career', function (x) { return x.yes + ' answers out of ' + x.n + ': at least one career was new.'; }],
      ['ninety', '90 days later', function (x) { return x.n + ' answers. Talked to a professional: ' + x.talk + '; applied: ' + x.apply + '; had an interview: ' + x.interview + '; none of these: ' + x.none + '. In a job outside academic research: ' + x.job + '. The job they do or aim for was in the result: ' + x.in + '; similar: ' + x.near + '; absent: ' + x.out + '; do not know yet: ' + x.unsure + '.'; }]
    ]
  };
  fetch('/api/measure').then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
    if (!d || !d.clarity || !d.discovery || !d.ninety) return;
    ['fr', 'en'].forEach(function (l) {
      var box = document.getElementById('measure-' + l), ul = document.createElement('ul');
      if (!box) return;
      L[l].forEach(function (row) {
        var x = d[row[0]], li = document.createElement('li'), b = document.createElement('strong');
        var text = x.n < d.min ? few[l](x.n, d.min) : row[2](x);
        b.textContent = row[1]; li.appendChild(b);
        li.appendChild(document.createTextNode((l === 'fr' ? '\u00a0: ' : ': ') + (l === 'fr' ? text.replace(/ ([:;])/g, '\u00a0$1') : text)));
        ul.appendChild(li);
      });
      box.textContent = ''; box.appendChild(ul);
    });
  }).catch(function () {});
})();
