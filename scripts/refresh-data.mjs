// Downloads the official reference data and writes the small files the site needs in content/referentiels/:
//   rome.json  France Travail, ROME 4.0 (Licence Ouverte): the job sheets named in mapping.txt
//   esco.json  European Commission, ESCO: the occupations named in mapping.txt
//   bmo.json   France Travail, enquête Besoins en Main-d'Œuvre (Licence Ouverte): the job families named in mapping.txt
// Usage: node scripts/refresh-data.mjs [rome] [esco] [bmo]   then: node scripts/build-explorer.mjs
// No account, no key, no dependency. Nothing is written when a download or a check fails.
import { readFileSync, writeFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'content', 'referentiels');
export const ROME_URL = 'https://api.francetravail.fr/api-nomenclatureemploi/v1/open-data/json';
/** To change each spring, when France Travail publishes the new survey: see docs/integrations.md. */
export const BMO = { year: 2026, url: 'https://www.francetravail.org/files/live/sites/peorg/files/documents/Statistiques-et-analyses/Open-data/BMO/Base-open-data-BMO-2026.xlsx' };
export const ESCO = { version: 'v1.2.1', api: 'https://ec.europa.eu/esco/api' };

/** mapping.txt as objects: one line per career. */
export function readMapping(text) {
  return text.split(/\r?\n/).filter((l) => l && !l.startsWith('#')).map((l) => {
    const [id, rome, romeLevel, esco, escoLevel, fap, employers, training] = l.split('|');
    return { id, rome, romeLevel, esco: esco === '-' ? null : esco, escoLevel, fap: fap === '-' ? null : fap, employers: employers.split(','), training };
  });
}

/** Files of a zip archive, by name. */
export function unzip(buf) {
  let end = buf.length - 22;
  while (end >= 0 && buf.readUInt32LE(end) !== 0x06054b50) end--;
  if (end < 0) throw new Error('not a zip file');
  const out = new Map();
  for (let i = 0, p = buf.readUInt32LE(end + 16), n = buf.readUInt16LE(end + 10); i < n; i++) {
    const size = buf.readUInt32LE(p + 20), nameLen = buf.readUInt16LE(p + 28), at = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nameLen), method = buf.readUInt16LE(p + 10);
    const start = at + 30 + buf.readUInt16LE(at + 26) + buf.readUInt16LE(at + 28);
    out.set(name, () => (method === 8 ? inflateRawSync(buf.subarray(start, start + size)) : buf.subarray(start, start + size)));
    p += 46 + nameLen + buf.readUInt16LE(p + 30) + buf.readUInt16LE(p + 32);
  }
  return out;
}
const unxml = (s) => s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
/** Rows of a sheet as arrays of strings, with empty cells kept. */
export function sheetRows(xml, shared) {
  return [...xml.matchAll(/<row\b[^>]*?(?:\/>|>(.*?)<\/row>)/gs)].map(([, row = '']) => {
    const cells = [];
    for (const [, attrs, body = ''] of row.matchAll(/<c\b([^>]*?)(?:\/>|>(.*?)<\/c>)/gs)) {
      const col = [.../r="([A-Z]+)/.exec(attrs)[1]].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
      const raw = /<v>(.*?)<\/v>/s.exec(body)?.[1] ?? /<t[^>]*>(.*?)<\/t>/s.exec(body)?.[1] ?? '';
      cells[col] = /t="s"/.test(attrs) ? shared[+raw] : unxml(raw);
    }
    return Array.from(cells, (c) => c ?? '');
  });
}
async function get(url, tries = 4) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(90000) });
      if (!r.ok) throw new Error(`${r.status} ${url}`);
      return r;
    } catch (e) {
      if (i === tries) throw e;
      await new Promise((s) => setTimeout(s, 1500 * i));
    }
  }
}
const save = (name, data) => { writeFileSync(join(DIR, name), JSON.stringify(data, null, 1) + '\n'); console.log(`${name} written`); };

async function rome(mapping) {
  const zip = unzip(Buffer.from(await (await get(ROME_URL)).arrayBuffer()));
  const text = (part) => new TextDecoder('iso-8859-15').decode(zip.get([...zip.keys()].find((k) => k.includes(part)))());
  const sheets = new Map(JSON.parse(text('fiche_emploi_metier')).map((s) => [s.rome.code_rome, s]));
  const version = text('version.txt'), out = {};
  for (const code of [...new Set(mapping.map((m) => m.rome))].sort()) {
    const s = sheets.get(code);
    if (!s) throw new Error(`ROME ${code} no longer exists: fix mapping.txt`);
    const doing = s.competences.savoir_faire.enjeux.flatMap((e) => e.items);
    const label = (i) => i.libelle.trim();
    out[code] = {
      title: s.rome.intitule, definition: s.definition.trim(), access: (s.acces_metier ?? '').trim(),
      names: s.appellations.map((a) => a.libelle_court.trim()),
      core: doing.filter((i) => i.coeur_metier).map((i) => ({ id: i.code_ogr, t: label(i) })),
      other: doing.filter((i) => !i.coeur_metier).map((i) => ({ id: i.code_ogr, t: label(i) })),
      know: s.competences.savoirs.categories.filter((c) => !/certification/i.test(c.libelle)).flatMap((c) => c.items.map((i) => ({ id: i.code_ogr, t: label(i) }))),
      near: (s.mobilites ?? []).map((m) => m.rome_cible.split(' - ')[0]).filter((c) => sheets.has(c)).map((c) => ({ code: c, title: sheets.get(c).rome.intitule })),
    };
  }
  const [d, m, y] = /publication\s*:\s*(\d+)\/(\d+)\/(\d+)/.exec(version).slice(1);
  save('rome.json', { source: 'France Travail, ROME 4.0', url: ROME_URL, version: /version (\d+)/i.exec(version.split('commentaire')[1])[1], published: `${y}-${m}-${d}`, licence: 'Licence Ouverte (Etalab)', sheets: out });
}

async function esco(mapping) {
  const names = [...new Set(mapping.filter((m) => m.esco && m.escoLevel !== 'r').map((m) => m.esco))].sort(), out = {};
  let i = 0;
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (i < names.length) {
      const name = names[i++];
      const q = new URLSearchParams({ text: name, language: 'en', type: 'occupation', limit: '20', selectedVersion: ESCO.version });
      const hit = (await (await get(`${ESCO.api}/search?${q}`)).json())._embedded.results.find((r) => r.preferredLabel.en.toLowerCase() === name.toLowerCase());
      if (!hit) throw new Error(`ESCO occupation not found: ${name}`);
      const one = async (language) => (await get(`${ESCO.api}/resource/occupation?${new URLSearchParams({ uri: hit.uri, language, selectedVersion: ESCO.version })}`)).json();
      const [en, fr] = await Promise.all([one('en'), one('fr')]);
      const skills = (d, k) => new Map((d._links[k] ?? []).map((s) => [s.uri, s.title]));
      const pair = (k) => { const f = skills(fr, k); return [...skills(en, k)].map(([uri, t]) => ({ en: t, fr: f.get(uri) ?? null })); };
      out[name] = {
        uri: hit.uri, code: en.code ?? null, title: { en: en.preferredLabel.en, fr: en.preferredLabel.fr ?? null },
        names: { en: (en.alternativeLabel?.en ?? []).slice(0, 10), fr: (fr.alternativeLabel?.fr ?? []).slice(0, 10) },
        essential: pair('hasEssentialSkill'), optional: pair('hasOptionalSkill').slice(0, 15),
      };
    }
  }));
  save('esco.json', { source: 'European Commission, ESCO', url: 'https://esco.ec.europa.eu/', version: ESCO.version, fetched: new Date().toISOString().slice(0, 10), licence: 'Commission Decision 2011/833/EU', occupations: Object.fromEntries(names.map((n) => [n, out[n]])) });
}

async function bmo(mapping) {
  const zip = unzip(Buffer.from(await (await get(BMO.url)).arrayBuffer()));
  const xml = (n) => zip.get(n)().toString('utf8');
  const shared = [...xml('xl/sharedStrings.xml').matchAll(/<si>(.*?)<\/si>/gs)].map(([, s]) => unxml([...s.matchAll(/<t[^>]*>(.*?)<\/t>/gs)].map((m) => m[1]).join('')));
  const sheet = [...zip.keys()].filter((k) => /worksheets\/sheet\d+\.xml$/.test(k)).map((k) => sheetRows(xml(k), shared)).find((r) => r[0]?.includes('met') && r[0]?.includes('xmet'));
  if (!sheet) throw new Error('BMO: the data sheet has changed');
  const [h, ...rows] = sheet, col = (n) => { const i = h.indexOf(n); if (i < 0) throw new Error(`BMO: column ${n} is missing`); return i; };
  const c = { year: col('annee'), fap: col('Code métier BMO'), name: col('Nom métier BMO'), reg: col('NOM_REG'), dep: col('NomDept'), code: col('Dept'), n: col('met'), hard: col('xmet'), season: col('smet') };
  const wanted = new Set(mapping.map((m) => m.fap).filter(Boolean)), out = {}, places = {};
  // « * » hides a small number: counted apart, never replaced by a guess
  const area = () => ({ n: 0, hard: 0, base: 0, season: 0, hidden: 0 });
  const add = (a, r) => {
    const num = (v) => (/^\d+$/.test(v) ? +v : null), n = num(r[c.n]), hard = num(r[c.hard]), season = num(r[c.season]);
    if (n === null) { a.hidden++; return; }
    a.n += n; a.season += season ?? 0;
    if (hard !== null) { a.hard += hard; a.base += n; }
  };
  for (const r of rows) {
    places[r[c.code]] ??= { name: r[c.dep].trim(), region: r[c.reg].trim() };
    if (!wanted.has(r[c.fap])) continue;
    if (+r[c.year] !== BMO.year) throw new Error(`BMO: year ${r[c.year]} found, ${BMO.year} expected`);
    const f = (out[r[c.fap]] ??= { name: r[c.name].trim(), all: area(), regions: {} });
    const g = (f.regions[r[c.reg].trim()] ??= { ...area(), departments: {} });
    for (const a of [f.all, g, (g.departments[r[c.dep].trim()] ??= area())]) add(a, r);
  }
  for (const f of wanted) if (!out[f]) throw new Error(`BMO family ${f} not in the file: fix mapping.txt`);
  save('bmo.json', { source: `France Travail, enquête Besoins en Main-d'Œuvre ${BMO.year}`, url: BMO.url, method: `https://statistiques.francetravail.org/bmo/static/methode_${BMO.year}`, year: BMO.year, licence: 'Licence Ouverte (Etalab)', departments: Object.fromEntries(Object.entries(places).sort(([a], [b]) => (a < b ? -1 : 1))), families: Object.fromEntries(Object.entries(out).sort(([a], [b]) => (a < b ? -1 : 1))) });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const mapping = readMapping(readFileSync(join(DIR, 'mapping.txt'), 'utf8')), all = { rome, esco, bmo }, asked = process.argv.slice(2);
  await Promise.all((asked.length ? asked : Object.keys(all)).map((k) => all[k](mapping)));
}
