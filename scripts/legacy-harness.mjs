// Runs the legacy inline <script> in a Node vm so its functions can be called directly.
// The legacy code is the spec: do not edit it here. It is a verbatim copy of public/index.html
// before Task 17 connected the page to the engine (git show 855cb42:public/index.html).
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const INDEX_HTML = new URL('../tests/fixtures/legacy-index.html', import.meta.url);

/** Returns the source of the single inline <script> in the frozen legacy page. */
export function legacySource() {
  const html = readFileSync(INDEX_HTML, 'utf8');
  const match = html.match(/<script>([\s\S]*?)<\/script>/);
  if (!match) throw new Error('inline <script> not found in the legacy page');
  return match[1];
}

function stubElement() {
  return {
    innerHTML: '',
    style: {},
    addEventListener() {},
    classList: { add() {}, remove() {}, toggle() {} },
  };
}

/**
 * Loads the legacy script into a fresh vm context.
 * run(stateLiteral, expr): sets the script's top-level `state` to the literal
 * (pass 'null' to leave it untouched), then evaluates expr and returns its value.
 */
export function loadLegacy() {
  const src = legacySource().replace(/render\(\);\s*$/, '');
  if (/render\(\);\s*$/.test(src)) throw new Error('unexpected trailing render() calls');
  const context = vm.createContext({
    document: {
      getElementById: () => stubElement(),
      querySelectorAll: () => [],
      addEventListener() {},
    },
    window: {},
    requestAnimationFrame() {},
    setTimeout() {},
    setInterval() {},
  });
  vm.runInContext(src, context, { filename: 'public/index.html#script' });
  return {
    run(stateLiteral, expr) {
      const setState = stateLiteral === 'null' ? '' : `state = ${stateLiteral};\n`;
      return vm.runInContext(`${setState}(${expr})`, context);
    },
  };
}

/**
 * Builds a legacy `state` literal (as source text) from an answer set
 * (tests/fixtures/answer-sets.json). Multi-select answers become Sets in file order.
 * `location` is ignored: legacy location ids differ and no analysis function reads it.
 */
export function stateLiteral(set) {
  const j = JSON.stringify;
  return `{step:8,location:null,edu:${j(set.edu)},field:${j(set.field)},satisfaction:${j(set.satisfaction)},` +
    `goals:new Set(${j(set.goals)}),cats:new Set(${j(set.cats)}),values:new Set(${j(set.values)}),` +
    `workstyle:${j(set.workstyle)},risk:${j(set.risk)},shareOpen:false,filter:'All',dir:1,loading:false}`;
}

const ENTITIES = { lt: '<', gt: '>', amp: '&', quot: '"', '#39': "'", nbsp: '\u00a0' };

/**
 * The text a user sees for an HTML fragment (used for roadmapText fixtures):
 * 1. drop <style>…</style> and <script>…</script> blocks entirely;
 * 2. replace every remaining tag with a space;
 * 3. decode entities in one pass: &lt; &gt; &amp; &quot; &#39; &nbsp; and numeric &#N; / &#xH;;
 * 4. collapse all whitespace (including the decoded nbsp) to single spaces and trim.
 * Characters such as "—" are kept as they are.
 */
export function visibleText(html) {
  return html
    .replace(/<(style|script)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(#x[0-9a-f]+|#[0-9]+|lt|gt|amp|quot|nbsp);/gi, (m, e) => {
      const k = e.toLowerCase();
      if (k in ENTITIES) return ENTITIES[k];
      if (k.startsWith('#x')) return String.fromCodePoint(parseInt(k.slice(2), 16));
      if (k.startsWith('#')) return String.fromCodePoint(parseInt(k.slice(1), 10));
      return m;
    })
    .replace(/\s+/g, ' ')
    .trim();
}
