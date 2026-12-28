import { existsSync, readFileSync, statSync } from 'node:fs';
import { expect, it } from 'vitest';

const src = readFileSync('public/app/logo3d.js', 'utf8');
const html = readFileSync('public/index.html', 'utf8');
const api = new Function(`const window={};${src};return window.Logo3D;`)() as { cutout(d: Uint8ClampedArray): Uint8ClampedArray };

it('clears the background whatever its exact shade, and keeps the logo solid', () => {
  for (const bg of [[250, 251, 248], [247, 249, 244]]) {
    const d = api.cutout(new Uint8ClampedArray([...bg, 255, bg[0]! - 1, bg[1]!, bg[2]!, 255, 18, 38, 58, 255, 169, 139, 238, 255]));
    expect([d[3], d[7], d[11], d[15]]).toEqual([0, 0, 255, 255]);
  }
});

it('fades pale pixels in steps, so the shadow has no visible edge', () => {
  const row = new Uint8ClampedArray([250, 251, 248, 255, ...Array.from({ length: 10 }, (_, k) => [250 - k, 251 - k, 248 - k, 255]).flat()]);
  const a = [...api.cutout(row)].filter((_, i) => i % 4 === 3).slice(1);
  expect(a).toEqual([...a].sort((x, y) => x - y));
  expect(a[0]).toBe(0);
  expect(a.at(-1)).toBe(255);
});

it('has its files, light enough for a phone, and is loaded before the app starts', () => {
  for (const f of ['logo-3d.mp4', 'logo-3d.webp', 'logo-3d-letter.webp', 'logo-3d-light.webp'].map((n) => `public/img/${n}`)) expect(existsSync(f)).toBe(true);
  expect(statSync('public/img/logo-3d.mp4').size).toBeLessThan(500_000);
  expect(html).toContain('<script src="/app/logo3d.js"></script>');
  expect(html).toContain("Logo3D.play(document.getElementById('prism'))");
});

it('shows a still logo when animations are turned off', () => {
  expect(src).toContain('(prefers-reduced-motion: reduce)');
  expect(html).toContain('.pl *{animation:none!important}');
});

it('keeps the letter still while the results load: only the light layers move, forward then back', () => {
  expect(html).toMatch(/\.pl-beam\{[^}]*infinite alternate/);
  for (let i = 0; i < 6; i++) expect(html).toMatch(new RegExp(`nth-of-type\\(${i + 1}\\)\\{[^}]*plRay${i} [^}]*infinite alternate`));
  expect(html).not.toMatch(/\.pl img\{[^}]*animation/);
  expect(html).toMatch(/\.pl\{[^}]*overflow:hidden/); // the moving spark must not widen the page on a phone
});
