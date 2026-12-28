import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const code = readFileSync('public/app/visits.js', 'utf8');
type Over = { host?: string; search?: string; referrer?: string; canonical?: string | null; nav?: object };
/** Runs the script in a made-up page; returns the addresses it sends. */
function visit({ host = 'www.xn--laprs-thse-26ae.fr', search = '', referrer = '', canonical = `https://${'www.xn--laprs-thse-26ae.fr'}/explorer`, nav = {} }: Over = {}) {
  const sent: string[] = [];
  const window = {} as { parent?: unknown };
  window.parent = window;
  const document = { visibilityState: 'visible', referrer, querySelector: () => (canonical ? { href: canonical } : null), addEventListener() {} };
  new Function('window', 'document', 'location', 'navigator', 'screen', code)(
    window, document, { hostname: host, search, hash: '#r=SECRET', href: `https://${host}/${search}#r=SECRET` },
    { sendBeacon: (u: string) => sent.push(u), ...nav }, { width: 1200 });
  return sent;
}

describe('the visit counter', () => {
  it('sends the public path and the referring site, never the address bar', () => {
    const [url, ...rest] = visit({ search: '?r=SECRET&utm_campaign=linkedin', referrer: 'https://www.example.org/private?x=SECRET' });
    expect(rest).toEqual([]);
    expect(url).not.toContain('SECRET');
    const q = new URL(url!).searchParams;
    expect(url).toMatch(/^https:\/\/apres-these\.goatcounter\.com\/count\?/);
    expect([q.get('p'), q.get('r'), q.get('q'), q.get('s')]).toEqual(['/explorer', 'https://www.example.org', '?utm_campaign=linkedin', '1200']);
  });
  it('leaves out its own site and a strange campaign name', () => {
    const q = new URL(visit({ search: '?utm_campaign=a%40b.fr', referrer: 'https://www.xn--laprs-thse-26ae.fr/?r=SECRET' })[0]!).searchParams;
    expect([q.get('r'), q.get('q')]).toEqual([null, null]);
  });
  it('names an unknown page /404, whatever was typed', () => {
    expect(new URL(visit({ canonical: null })[0]!).searchParams.get('p')).toBe('/404');
  });
  it('counts nothing when the browser asks not to be tracked, for a robot, or outside the site', () => {
    for (const nav of [{ doNotTrack: '1' }, { globalPrivacyControl: true }, { webdriver: true }]) expect(visit({ nav })).toEqual([]);
    expect(visit({ host: 'localhost' })).toEqual([]);
    expect(visit({ host: 'abc.apres-these.pages.dev' })).toEqual([]);
  });
  it('is on every page, once', () => {
    const pages = (readdirSync('public', { recursive: true }) as string[]).filter((f) => f.endsWith('.html'));
    expect(pages.length).toBeGreaterThan(200);
    for (const f of pages) expect(readFileSync(`public/${f}`, 'utf8').split('/app/visits.js').length, f).toBe(2);
  });
});
