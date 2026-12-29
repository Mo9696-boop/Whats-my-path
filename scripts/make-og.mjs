// Generates public/img/og.png (1200×630), the social preview of the site: the prism logo, the name and the promise.
// Uses a locally installed Chrome or Edge in headless mode (no npm dependency). Run: node scripts/make-og.mjs
// Override the browser with CHROME=/path/to/chrome.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = resolve(import.meta.dirname, '..');
const out = join(root, 'public/img/og.png');
const W = 1200, H = 630;

const browsers = [
  process.env.CHROME,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].filter(Boolean);
const browser = browsers.find((b) => existsSync(b));
if (!browser) throw new Error('No Chrome or Edge found: set CHROME=/path/to/chrome');

const font = (f) => pathToFileURL(join(root, 'public/fonts', f)).href;
const logo = readFileSync(join(root, 'public/img/logo.svg'), 'utf8').replace(/<svg /, '<svg class="logo" ');

const html = `<!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8"><style>
@font-face{font-family:'Fraunces';font-weight:100 900;src:url(${font('fraunces-latin-wght-normal.woff2')}) format('woff2-variations')}
@font-face{font-family:'DM Sans';font-weight:500;src:url(${font('dm-sans-latin-500-normal.woff2')}) format('woff2')}
@font-face{font-family:'DM Sans';font-weight:700;src:url(${font('dm-sans-latin-700-normal.woff2')}) format('woff2')}
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:${W}px;height:${H}px;overflow:hidden}
body{background-color:#F6F8F3;background-image:linear-gradient(#E2EADF 1px,transparent 1px),linear-gradient(90deg,#E2EADF 1px,transparent 1px);background-size:28px 28px;color:#12263A;font-family:'DM Sans',sans-serif;display:flex;align-items:center;padding:0 72px;gap:56px}
.logo{width:400px;height:auto;flex:none}
.txt{flex:1;min-width:0}
.name{font-family:'Fraunces',serif;font-variation-settings:'opsz' 144,'SOFT' 50;font-weight:600;font-size:74px;letter-spacing:-1.5px;line-height:1.02}
.name{white-space:nowrap}
/* same colours as .tld in public/app/site.css */
.tld{margin-left:4px;font:700 48px/1 'DM Sans',sans-serif;letter-spacing:.5px;background:linear-gradient(90deg,#7C4FE0,#2F62D9 40%,#0A7A86 70%,#087A4D);-webkit-background-clip:text;background-clip:text;color:transparent}
.promise{font-family:'Fraunces',serif;font-variation-settings:'opsz' 72;font-weight:500;font-size:36px;line-height:1.22;margin-top:26px;letter-spacing:-.4px}
mark{background:linear-gradient(transparent 55%,#FFE066 55%,#FFE066 92%,transparent 92%);color:inherit;padding:0 .06em}
.meta{font-size:24px;font-weight:500;color:#4A5B6B;margin-top:30px}
.url{font-size:22px;font-weight:700;color:#087A4D;margin-top:10px}
</style></head><body>${logo}<div class="txt">
<div class="name">L'Après-Thèse<span class="tld">.fr</span></div>
<div class="promise"><mark>204 métiers</mark> hors du monde académique. Voyez lesquels vous sont ouverts.</div>
<div class="meta">Diagnostic de carrière gratuit, pour doctorants, docteurs et postdocs</div>
<div class="url">www.laprès-thèse.fr</div>
</div></body></html>`;

const dir = mkdtempSync(join(tmpdir(), 'og-'));
try {
  const page = join(dir, 'og.html');
  writeFileSync(page, html);
  execFileSync(browser, [
    '--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
    `--window-size=${W},${H}`, '--virtual-time-budget=3000', `--user-data-dir=${join(dir, 'profile')}`,
    `--screenshot=${out}`, pathToFileURL(page).href,
  ], { stdio: 'ignore' });
} finally {
  rmSync(dir, { recursive: true, force: true });
}
const png = readFileSync(out);
const size = [png.readUInt32BE(16), png.readUInt32BE(20)];
if (size[0] !== W || size[1] !== H) throw new Error(`og.png is ${size.join('×')}, expected ${W}×${H}`);
console.log(`wrote ${out} (${W}×${H}, ${png.length} bytes)`);
