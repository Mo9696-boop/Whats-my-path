// Runs the legacy inline <script> of public/index.html in a Node vm so its
// functions can be called directly. The legacy code is the spec: do not edit it here.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const INDEX_HTML = new URL('../public/index.html', import.meta.url);

/** Returns the source of the single inline <script> in public/index.html. */
export function legacySource() {
  const html = readFileSync(INDEX_HTML, 'utf8');
  const match = html.match(/<script>([\s\S]*?)<\/script>/);
  if (!match) throw new Error('inline <script> not found in public/index.html');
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

/** Normalisation used for roadmapText fixtures: tags -> space, whitespace collapsed, trimmed. Entities kept. */
export function htmlToText(html) {
  return html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}
