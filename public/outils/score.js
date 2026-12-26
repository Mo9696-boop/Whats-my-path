// The score of /offre. The AI says which requirements a CV shows; this file alone turns them into a percentage.
// Also loaded by the tests and by scripts/evaluate-ai.mts.
(function (root) {
  'use strict';
  var WEIGHT = { essential: 3, plus: 1 }, VALUE = { covered: 1, partial: 0.5, absent: 0 };
  function score(items) {
    var got = 0, all = 0;
    items.forEach(function (x) { var w = x.essential ? WEIGHT.essential : WEIGHT.plus; all += w; got += w * VALUE[x.status]; });
    return all ? Math.round(100 * got / all) : null;
  }
  function count(items) {
    var c = { covered: 0, partial: 0, absent: 0, total: items.length };
    items.forEach(function (x) { c[x.status]++; });
    return c;
  }
  root.Score = { score: score, count: count, WEIGHT: WEIGHT, VALUE: VALUE };
})(typeof window === 'undefined' ? globalThis : window);
