// Puts the shared header and footer (scripts/page-chrome.mjs) into the pages written by hand, between their markers.
// Usage: node scripts/build-frame.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { footer, footerWith, header } from './page-chrome.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DOT = '<button type="button" class="fdot" id="fdot" tabindex="-1" aria-hidden="true"></button>';
export const FRAMED = {
  'index.html': [header('/'), footerWith(DOT)],
  'methode.html': [header('/methode'), footer],
  'privacy.html': [header(), footer],
  '404.html': [header(), footer],
};
/** The page with the current header and footer. */
export function framed(name) {
  const [hd, ft] = FRAMED[name];
  const put = (s, tag, html) => {
    const re = new RegExp(`<!--${tag}-->[\\s\\S]*?<!--/${tag}-->`);
    if (!re.test(s)) throw new Error(`${name}: no <!--${tag}--> markers`);
    return s.replace(re, () => `<!--${tag}-->${html}<!--/${tag}-->`);
  };
  return put(put(readFileSync(join(ROOT, 'public', name), 'utf8'), 'header', hd), 'footer', ft);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const name of Object.keys(FRAMED)) writeFileSync(join(ROOT, 'public', name), framed(name));
  console.log(Object.keys(FRAMED).join(', '));
}
