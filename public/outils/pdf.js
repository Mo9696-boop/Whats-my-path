// The diagnostic as a PDF, written in the browser: nothing is sent anywhere and no library is needed.
// Standard PDF fonts (Helvetica) with the WinAnsi encoding, which covers French and English.
const W = 595, H = 842, M = 48;
const INK = '#12263A', INK2 = '#4A5B6B', GREEN = '#087A4D', SOFT = '#E4F2EA', LINE = '#DCE3DC', MARK = '#FFE066', MINT = '#9FE0BF', PALE = '#DCE5EC';

/** The logo, same shapes as public/img/logo.svg (checked by tests/pdf.test.ts); its view box is 150 120 1240 760. */
export const LOGO = [
  ['#12263A', 'M617 137H632L912 862H850L624 240L400 862H338Z'],
  ['#12263A', 'M162 587H757V605H162Z'],
  ['#A98BEE', 'M806 592L1342 401L1352 430Z'],
  ['#6F97F0', 'M806 592L1362 470L1368 500Z'],
  ['#4CC5D9', 'M806 592L1373 541L1375 572Z'],
  ['#72C98C', 'M806 592L1375 613L1373 643Z'],
  ['#E7C962', 'M806 592L1367 684L1362 714Z'],
  ['#EF7E6C', 'M806 592L1352 754L1342 783Z'],
];

// Helvetica widths (1/1000 em) for the characters 32 to 126; accented letters use the width of their base letter.
const WIDTHS = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,
  1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,
  333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
const SPECIAL = { '€': 0x80, '…': 0x85, 'Œ': 0x8c, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97, 'œ': 0x9c };
const WIDE = { '€': 556, '…': 1000, 'Œ': 1000, '‘': 222, '’': 222, '“': 333, '”': 333, '•': 350, '–': 556, '—': 1000, 'œ': 944, '«': 556, '»': 556, '°': 400 };

/** Characters the font cannot show are replaced, never dropped silently. */
export const clean = (s) => String(s ?? '').replace(/\*\*/g, '').replace(/[\u202f\u2009]/g, '\u00a0').replace(/[^\S\u00a0]+/g, ' ').replace(/→/g, '>').replace(/—/g, '-').replace(/[✓✔\u{FE0F}\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}⏱⚡]/gu, '').trim();
const byteOf = (ch) => SPECIAL[ch] ?? (ch.charCodeAt(0) < 0x7f || (ch.charCodeAt(0) >= 0xa0 && ch.charCodeAt(0) <= 0xff) ? ch.charCodeAt(0) : 0x3f);
const widthOf = (ch) => ch === '\u00a0' ? 278 : WIDE[ch] ?? WIDTHS[ch.normalize('NFD').charCodeAt(0) - 32] ?? 556;
export const textWidth = (s, size, bold) => ([...s].reduce((n, ch) => n + widthOf(ch), 0) * size * (bold ? 1.07 : 1)) / 1000;

export function wrap(s, size, max, bold) {
  const lines = [];
  let cur = '';
  for (const word of clean(s).split(' ')) {
    const next = cur ? `${cur} ${word}` : word;
    if (cur && textWidth(next, size, bold) > max) { lines.push(cur); cur = word; } else cur = next;
  }
  if (cur) lines.push(cur);
  return lines;
}

const rgb = (hex) => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(3)).join(' ');
const n2 = (x) => String(Math.round(x * 100) / 100);
const literal = (s) => [...s].map((ch) => { const b = byteOf(ch); return b === 0x28 || b === 0x29 || b === 0x5c ? `\\${String.fromCharCode(b)}` : String.fromCharCode(b); }).join('');

function writer() {
  const pages = [];
  let ops = [];
  const w = {
    y: M,
    page() { ops = []; pages.push(ops); w.y = M; w.logo(M, H - M + 8, 24); },
    /** Starts a new page when fewer than h points are left. */
    room(h) { if (w.y + h > H - M - 16) w.page(); },
    rect(x, y, width, height, fill, stroke) {
      if (fill) ops.push(`${rgb(fill)} rg ${n2(x)} ${n2(H - y - height)} ${n2(width)} ${n2(height)} re f`);
      if (stroke) ops.push(`${rgb(stroke)} RG 0.8 w ${n2(x)} ${n2(H - y - height)} ${n2(width)} ${n2(height)} re S`);
    },
    line(x1, y1, x2, y2, color) { ops.push(`${rgb(color)} RG 0.8 w ${n2(x1)} ${n2(H - y1)} m ${n2(x2)} ${n2(H - y2)} l S`); },
    circle(x, y, r, fill, stroke) {
      const k = r * 0.5523, Y = H - y;
      ops.push(`${rgb(fill)} rg ${rgb(stroke ?? fill)} RG 1 w ${n2(x + r)} ${n2(Y)} m ${n2(x + r)} ${n2(Y + k)} ${n2(x + k)} ${n2(Y + r)} ${n2(x)} ${n2(Y + r)} c ${n2(x - k)} ${n2(Y + r)} ${n2(x - r)} ${n2(Y + k)} ${n2(x - r)} ${n2(Y)} c ${n2(x - r)} ${n2(Y - k)} ${n2(x - k)} ${n2(Y - r)} ${n2(x)} ${n2(Y - r)} c ${n2(x + k)} ${n2(Y - r)} ${n2(x + r)} ${n2(Y - k)} ${n2(x + r)} ${n2(Y)} c B`);
    },
    /** A filled rectangle with round corners. */
    panel(x, y, width, height, r, fill) {
      const k = r * 0.4477, b = H - y - height, tY = H - y, R = x + width, p = (...a) => a.map(n2).join(' ');
      return `${rgb(fill)} rg ${p(x + r, b)} m ${p(R - r, b)} l ${p(R - k, b, R, b + k, R, b + r)} c ${p(R, tY - r)} l ${p(R, tY - k, R - k, tY, R - r, tY)} c ${p(x + r, tY)} l ${p(x + k, tY, x, tY - k, x, tY - r)} c ${p(x, b + r)} l ${p(x, b + k, x + k, b, x + r, b)} c f`;
    },
    /** The logo, its top left corner at x, y. */
    logo(x, y, width) {
      const s = width / 1240, X = (v) => n2(x + (v - 150) * s), Y = (v) => n2(H - y - (v - 120) * s);
      for (const [fill, d] of LOGO) {
        let cx = 0, cy = 0;
        const path = [...d.matchAll(/([MLHVZ])([\d. ]*)/g)].map(([, c, a]) => {
          if (c === 'Z') return 'h';
          const v = a.trim().split(' ').map(Number);
          const out = [];
          if (c === 'H') { cx = v[0]; out.push(`${X(cx)} ${Y(cy)} l`); } else if (c === 'V') { cy = v[0]; out.push(`${X(cx)} ${Y(cy)} l`); } else for (let i = 0; i < v.length; i += 2) { cx = v[i]; cy = v[i + 1]; out.push(`${X(cx)} ${Y(cy)} ${c === 'M' && !i ? 'm' : 'l'}`); }
          return out.join(' ');
        }).join(' ');
        ops.push(`${rgb(fill)} rg ${path} f`);
      }
    },
    /** Position in the page, to slide a background under what is written next. */
    mark: () => ops.length,
    under(at, op) { ops.splice(at, 0, op); },
    /** One line of text; y is the baseline. */
    /** Site name, then a small « .fr » in the colours of the header; one text object, so the end follows the name exactly. */
    name(s, x, y, size) {
      const end = [['.', '#7C4FE0'], ['f', '#2F62D9'], ['r', '#0A7A86']].map(([c, color]) => `${rgb(color)} rg (${c}) Tj`).join(' ');
      ops.push(`BT /B ${size} Tf ${rgb(INK)} rg ${n2(x)} ${n2(H - y)} Td (${literal(clean(s))}) Tj /B ${n2(size * 0.66)} Tf ${end} ET`);
    },
    put(s, x, y, size, color = INK, bold = false) { ops.push(`BT /${bold ? 'B' : 'R'} ${size} Tf ${rgb(color)} rg ${n2(x)} ${n2(H - y)} Td (${literal(clean(s))}) Tj ET`); },
    /** A wrapped paragraph at the current height. */
    text(s, { x = M, size = 10.5, color = INK2, bold = false, width = W - M - x, lead = 1.42, after = 0 } = {}) {
      for (const l of wrap(s, size, width, bold)) { w.room(size * lead); w.y += size * lead; w.put(l, x, w.y, size, color, bold); }
      w.y += after;
    },
  };
  w.page();
  return { w, pages };
}

function assemble(pages, title) {
  const objs = [];
  const add = (s) => objs.push(s);
  const kids = pages.map((_, i) => `${5 + i * 2} 0 R`).join(' ');
  add('<< /Type /Catalog /Pages 2 0 R >>');
  add(`<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`);
  for (const f of ['Helvetica', 'Helvetica-Bold']) add(`<< /Type /Font /Subtype /Type1 /BaseFont /${f} /Encoding /WinAnsiEncoding >>`);
  pages.forEach((ops, i) => {
    const body = ops.join('\n');
    add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /R 3 0 R /B 4 0 R >> >> /Contents ${6 + i * 2} 0 R >>`);
    add(`<< /Length ${body.length} >>\nstream\n${body}\nendstream`);
  });
  add(`<< /Title (${literal(clean(title))}) >>`);
  let out = '%PDF-1.4\n';
  const at = objs.map((o, i) => { const p = out.length; out += `${i + 1} 0 obj\n${o}\nendobj\n`; return p; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${at.map((p) => `${String(p).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R /Info ${objs.length} 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Uint8Array.from(out, (ch) => ch.charCodeAt(0));
}

/**
 * d = { brand, site, title, labels, lead, alts, careers, weeks, why, templates, templatesTitle }
 * lead, alts and careers hold rows { n, title, level, line, task, why, limits, have, total, count, haveText, missText, missShort };
 * have is null when the reader's skills are not known;
 * weeks: [{ title, goal, blocks: [{ title, items: [{ text, done }] }] }].
 */
export function resultPdf(d) {
  const { w, pages } = writer();
  const L = d.labels, full = W - 2 * M;
  /** Small discs: filled for the skills held, then empty. */
  const discs = (c, x, y, on, off) => { for (let i = 0; i < c.total; i++) w.circle(x + 5 + i * 15, y, 4.2, i < c.have ? on : off, on); };
  w.logo(M, w.y - 8, 46);
  w.name(d.brand, M + 55, w.y + 13, 15);
  w.y += 34;
  w.line(M, w.y, W - M, w.y, LINE);
  w.y += 12;
  w.text(L.result, { size: 22, bold: true, color: INK, lead: 1.2, after: 12 });

  if (d.lead) {
    const c = d.lead, P = 22, x = M + P, inner = full - 2 * P, at = w.mark(), top = w.y;
    w.y += P - 6;
    w.text(L.lead, { x, size: 10, color: MARK, bold: true });
    w.text(c.title, { x, size: 22, color: '#FFFFFF', bold: true, lead: 1.2, width: inner, after: 3 });
    w.text(c.line, { x, size: 10.5, color: MINT, bold: true, width: inner, after: 2 });
    w.text(c.task, { x, size: 11, color: PALE, width: inner, after: 8 });
    const half = (inner - 24) / 2, y0 = w.y;
    const ends = [[L.why, c.why, MINT], [L.limits, c.limits, MARK]].filter(([, list]) => list.length).map(([title, list, color], i) => {
      const cx = x + i * (half + 24);
      w.y = y0;
      w.text(title, { x: cx, size: 10.5, color: '#FFFFFF', bold: true, width: half, after: 2 });
      for (const it of list) { w.circle(cx + 3, w.y + 9.5, 2.4, color); w.text(it, { x: cx + 12, size: 9.5, color: PALE, width: half - 12, after: 2 }); }
      return w.y;
    });
    w.y = Math.max(y0, ...ends) + 10;
    if (c.total) {
      w.line(x, w.y, x + inner, w.y, '#3D4F60');
      w.y += 6;
      if (c.have !== null) {
        w.y += 12;
        w.put(c.count, x, w.y + 3, 10.5, '#FFFFFF', true);
        discs(c, x + textWidth(clean(c.count), 10.5, true) + 12, w.y, MINT, INK);
        w.y += 7;
      }
      for (const l of [c.haveText, c.missText]) if (l) w.text(l, { x, size: 9.5, color: PALE, width: inner });
    }
    w.y += P - 6;
    w.under(at, w.panel(M, top, full, w.y - top, 12, INK));
    w.y += 14;
  }

  if (d.alts.length) {
    const half = (full - 24) / 2;
    w.room(150);
    w.text(L.alts, { size: 14, color: INK, bold: true, after: 8 });
    const top = w.y;
    w.y = Math.max(...d.alts.map((c, i) => {
      const x = M + i * (half + 24);
      w.rect(x, top, half, 1.8, INK);
      w.y = top + 5;
      w.text(c.title, { x, size: 11.5, color: INK, bold: true, width: half });
      w.text(c.level, { x, size: 9.5, color: GREEN, bold: true, width: half });
      w.text(c.task, { x, size: 9.5, width: half });
      if (c.limits.length) w.text(`${L.limit} ${c.limits[0]}`, { x, size: 9.5, width: half });
      if (c.total && c.have !== null) { w.y += 12; discs(c, x, w.y, GREEN, '#FFFFFF'); w.put(c.count, x + c.total * 15 + 6, w.y + 3, 9, INK2); w.y += 6; }
      return w.y;
    }));
  }

  if (d.careers.length) {
    w.page();
    w.text(L.careers, { size: 19, color: INK, bold: true, lead: 1.2 });
    w.text(L.careersSub, { after: 6 });
    const right = 176, x0 = W - M - right, track = right - 78;
    for (const c of d.careers) {
      const wide = full - right - 18, h = wrap(`${c.n}. ${c.title}`, 10.5, wide, true).length * 14.9 + (wrap(c.level, 8.8, wide).length + wrap(c.missShort, 8.8, full).length) * 11.5 + 5;
      w.room(h);
      w.line(M, w.y, W - M, w.y, LINE);
      const y = w.y + 11;
      if (c.total && c.have !== null) {
        const at = x0 + 5 + (track - 10) * (c.have / c.total);
        w.rect(x0, y - 0.8, track, 1.6, LINE);
        w.rect(x0, y - 0.8, at - x0, 1.6, '#9BD0B5');
        w.circle(at, y, 5, GREEN);
      }
      w.put(c.count, W - M - textWidth(clean(c.count), 8), y + 3, 8, INK2);
      w.y += 1;
      w.text(`${c.n}. ${c.title}`, { size: 10.5, color: INK, bold: true, width: wide });
      w.text(c.level, { size: 8.8, lead: 1.3, color: GREEN, width: wide });
      w.text(c.missShort, { size: 8.8, lead: 1.3, width: full, after: 4 });
    }
  }

  if (d.weeks.length) {
    w.page();
    w.text(L.plan, { size: 19, color: INK, bold: true, lead: 1.2, after: 2 });
    w.text(d.why, { after: 10 });
    for (const wk of d.weeks) {
      w.room(74);
      w.y += 6;
      const lines = wrap(wk.title, 11.5, W - 2 * M - 16, true);
      w.rect(M, w.y, W - 2 * M, lines.length * 15 + 8, SOFT);
      for (const l of lines) { w.y += 15; w.put(l, M + 8, w.y, 11.5, INK, true); }
      w.y += 10;
      w.text(wk.goal, { size: 9.5, color: GREEN, bold: true });
      for (const b of wk.blocks) {
        w.room(34);
        w.text(b.title, { size: 10, color: INK, bold: true });
        for (const it of b.items) {
          const height = wrap(it.text, 10, W - 2 * M - 16).length * 13.6;
          w.room(height);
          w.rect(M + 1, w.y + 5, 7.5, 7.5, it.done ? GREEN : '#FFFFFF', it.done ? GREEN : INK2);
          w.text(it.text, { x: M + 16, size: 10, lead: 1.36 });
        }
      }
      (wk.notes ?? []).forEach((n, i) => w.text(n, { size: 9.5, color: i ? INK2 : INK, bold: !i }));
    }
  }
  if (d.templates?.length) {
    w.room(90);
    w.y += 14;
    w.text(d.templatesTitle, { size: 14, color: INK, bold: true, after: 4 });
    for (const m of d.templates) {
      w.room(60);
      w.text(m.title, { size: 10.5, color: INK, bold: true });
      for (const line of m.text.split('\n')) if (line.trim()) w.text(line, { size: 10 });
      w.y += 8;
    }
  }
  pages.forEach((ops, i) => {
    const foot = `${d.site}   ${i + 1}/${pages.length}`;
    ops.push(`BT /R 8.5 Tf ${rgb(INK2)} rg ${n2(W - M - textWidth(foot, 8.5))} ${n2(M - 18)} Td (${literal(foot)}) Tj ET`);
  });
  return assemble(pages, d.title);
}
