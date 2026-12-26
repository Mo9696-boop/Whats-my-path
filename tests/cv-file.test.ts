import { deflateRawSync } from 'node:zlib';
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import '../public/outils/cv-file.js';
import '../public/outils/score.js';

const { CvFile, Score } = globalThis as unknown as {
  CvFile: { tidy(s: string): string; docxText(x: string): string; unzip(b: ArrayBuffer, n: string): Promise<string | null>; read(f: File): Promise<string> };
  Score: { score(x: object[]): number | null; count(x: object[]): Record<string, number> };
};

/** A minimal zip: local headers, central directory, end record. */
function zip(files: Record<string, string>, method = 8): ArrayBuffer {
  const parts: Buffer[] = [], central: Buffer[] = [];
  let at = 0;
  for (const [name, text] of Object.entries(files)) {
    const data = method ? deflateRawSync(Buffer.from(text)) : Buffer.from(text), n = Buffer.from(name);
    const local = Buffer.alloc(30), dir = Buffer.alloc(46);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(method, 8); local.writeUInt16LE(n.length, 26);
    dir.writeUInt32LE(0x02014b50, 0); dir.writeUInt16LE(method, 10); dir.writeUInt32LE(data.length, 20); dir.writeUInt16LE(n.length, 28); dir.writeUInt32LE(at, 42);
    parts.push(local, n, data); central.push(dir, n); at += 30 + n.length + data.length;
  }
  const end = Buffer.alloc(22), size = central.reduce((s, b) => s + b.length, 0);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(Object.keys(files).length, 10); end.writeUInt32LE(size, 12); end.writeUInt32LE(at, 16);
  const all = Buffer.concat([...parts, ...central, end]);
  return all.buffer.slice(all.byteOffset, all.byteOffset + all.length) as ArrayBuffer;
}
const p = (t: string) => `<w:p><w:r><w:t xml:space="preserve">${t}</w:t></w:r></w:p>`;

describe('reading a CV file', () => {
  it('reads a Word file: paragraphs, tabs, entities, text boxes once', async () => {
    const xml = `<w:document><w:body>${p('R&amp;D &#233;mulsions')}<w:p><w:r><w:t>2020</w:t><w:tab/><w:t>Thèse</w:t><w:br/><w:t>Lyon</w:t></w:r></w:p><mc:Choice>${p('Encadré')}</mc:Choice><mc:Fallback>${p('Encadré')}</mc:Fallback>${p('Analyse de données '.repeat(10))}</w:body></w:document>`;
    for (const method of [8, 0]) {
      const text = await CvFile.read(new File([zip({ '[Content_Types].xml': '<x/>', 'word/document.xml': xml }, method)], 'Mon CV.DOCX'));
      expect(text.split('\n').slice(0, 4)).toEqual(['R&D émulsions', '2020 Thèse', 'Lyon', 'Encadré']);
      expect(text.match(/Encadré/g)).toHaveLength(1);
    }
  });
  it('repairs what a PDF does to words', () => {
    expect(CvFile.tidy('Doctorat en ge\u00b4nie chimique')).toBe('Doctorat en génie chimique');
    expect(CvFile.tidy('g\u00b4enie, \u02c6etre, garc\u00b8on')).toBe('génie, être, garçon');
    expect(CvFile.tidy('scienti\ufb01que  et\u00a0 dévelop-\npement\n\n\n\nFin ')).toBe('scientifique et développement\n\nFin');
  });
  it('says why a file cannot be used', async () => {
    const why = (f: File) => CvFile.read(f).then(() => 'read', (e: Error) => e.message);
    expect(await why(new File(['x'], 'cv.pages'))).toBe('type');
    expect(await why(new File(['not a zip'], 'cv.docx'))).toBe('broken');
    expect(await why(new File([zip({ 'word/document.xml': p('court') })], 'cv.docx'))).toBe('empty');
    expect(await why(new File([new Uint8Array(10 * 1024 * 1024 + 1)], 'cv.pdf'))).toBe('size');
  });
  it('ships the PDF reader it asks for, with its licence', () => {
    const dir = readFileSync('public/outils/cv-file.js', 'utf8').match(/PDFJS = '([^']+)'/)![1];
    for (const f of ['pdf.min.js', 'pdf.worker.min.js', 'LICENSE.txt']) expect(existsSync(`public${dir}${f}`), f).toBe(true);
  });
});

describe('the score', () => {
  const x = (status: string, essential = true) => ({ status, essential });
  it('weighs what is required three times a plus, and half for a part', () => {
    expect(Score.score([x('covered'), x('absent')])).toBe(50);
    expect(Score.score([x('covered'), x('absent', false)])).toBe(75);
    expect(Score.score([x('partial'), x('partial', false)])).toBe(50);
    expect(Score.score([])).toBeNull();
    expect(Score.count([x('covered'), x('partial')])).toEqual({ covered: 1, partial: 1, absent: 0, total: 2 });
  });
});
