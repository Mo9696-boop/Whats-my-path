// Reads the text of a CV (PDF, Word .docx or plain text) inside the browser: the file itself is never sent.
// PDF: Mozilla's pdf.js, loaded only when a PDF is chosen. Word: a .docx is a zip holding word/document.xml.
(function (root) {
  'use strict';
  var PDFJS = '/outils/pdfjs-6.5.438/';
  var MAX_FILE = 10 * 1024 * 1024, MAX_PAGES = 15;

  // PDFs made with LaTeX often draw the accent as a sign of its own, before the letter
  var ACCENTS = { '\u00b4': '\u0301', '`': '\u0300', '\u02c6': '\u0302', '\u00a8': '\u0308' };
  /** Tidies extracted text: ligatures, detached accents, words cut at a line end, repeated spaces and lines. */
  function tidy(s) {
    return s
      .replace(/([\u00b4`\u02c6\u00a8]) ?([aeiouAEIOU\u0131])/g, function (_, a, l) { return (l === '\u0131' ? 'i' : l) + ACCENTS[a]; })
      .replace(/([aeiouAEIOU])([\u00b4\u02c6\u00a8])/g, function (_, l, a) { return l + ACCENTS[a]; }) // or after it
      .replace(/([cC]) ?\u00b8|\u00b8 ?([cC])/g, function (_, a, b) { return (a || b) + '\u0327'; })
      .normalize('NFKC')
      .replace(/[\u0000-\u0008\u000b-\u001f\u00ad\u200b-\u200d\ufeff\ue000-\uf8ff]/g, '')
      .replace(/([a-z\u00df-\u00ff])-\n([a-z\u00df-\u00ff])/g, '$1$2')
      .replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  function entities(s) {
    var named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
    return s.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, function (all, hex, dec, name) {
      return hex ? String.fromCodePoint(parseInt(hex, 16)) : dec ? String.fromCodePoint(Number(dec)) : named[name] || all;
    });
  }
  /** Text of word/document.xml, one line per paragraph. Text boxes are stored twice: the fallback copy is dropped. */
  function docxText(xml) {
    var out = '';
    xml.replace(/<mc:Fallback[\s>][\s\S]*?<\/mc:Fallback>/g, '')
      .replace(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:tab(?:\s[^>]*)?\/>|<w:(?:br|cr)(?:\s[^>]*)?\/>|<\/w:p>/g, function (tag, t) {
        out += t !== undefined ? entities(t) : tag.indexOf('<w:tab') === 0 ? ' ' : '\n';
        return '';
      });
    return out;
  }
  /** One file of a zip archive, as text; null if it is not there. */
  async function unzip(buffer, name) {
    var v = new DataView(buffer), end = -1;
    for (var i = buffer.byteLength - 22; i >= Math.max(0, buffer.byteLength - 65557); i--) if (v.getUint32(i, true) === 0x06054b50) { end = i; break; }
    if (end < 0) return null;
    var at = v.getUint32(end + 16, true), n = v.getUint16(end + 10, true);
    for (var k = 0; k < n && v.getUint32(at, true) === 0x02014b50; k++) {
      var len = v.getUint16(at + 28, true);
      if (new TextDecoder().decode(new Uint8Array(buffer, at + 46, len)) === name) {
        var local = v.getUint32(at + 42, true), method = v.getUint16(at + 10, true), size = v.getUint32(at + 20, true);
        var data = new Uint8Array(buffer, local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true), size);
        if (method === 0) return new TextDecoder().decode(data);
        if (method !== 8) return null;
        return new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
      }
      at += 46 + len + v.getUint16(at + 30, true) + v.getUint16(at + 32, true);
    }
    return null;
  }

  async function pdfText(buffer) {
    var lib = await import(PDFJS + 'pdf.min.js');
    lib.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.js';
    var task = lib.getDocument({ data: buffer, disableFontFace: true, verbosity: 0 }), doc = await task.promise, out = '';
    try {
      for (var p = 1; p <= Math.min(doc.numPages, MAX_PAGES); p++) {
        var items = (await (await doc.getPage(p)).getTextContent()).items, prev = null;
        items.forEach(function (x) {
          if (x.str === undefined) return;
          // a jump to another height without an end-of-line mark: another line or another column
          if (prev && !prev.hasEOL && x.str && Math.abs(prev.transform[5] - x.transform[5]) > 0.6 * (x.height || prev.height || 10)) out += '\n';
          out += x.str + (x.hasEOL ? '\n' : '');
          if (x.str || x.hasEOL) prev = x;
        });
        out += '\n';
      }
    } finally { task.destroy(); }
    return out;
  }

  /** The text of the file. Rejects with an Error whose message is one of: size, type, locked, empty, broken. */
  async function read(file) {
    if (file.size > MAX_FILE) throw new Error('size');
    var name = file.name.toLowerCase(), text;
    try {
      if (/\.pdf$/.test(name)) text = await pdfText(await file.arrayBuffer());
      else if (/\.docx$/.test(name)) { var xml = await unzip(await file.arrayBuffer(), 'word/document.xml'); if (xml === null) throw new Error('broken'); text = docxText(xml); }
      else if (/\.txt$/.test(name)) text = await file.text();
      else throw new Error('type');
    } catch (e) {
      throw new Error(e && e.message === 'type' ? 'type' : e && e.name === 'PasswordException' ? 'locked' : 'broken');
    }
    text = tidy(text);
    if (text.replace(/\s/g, '').length < 100) throw new Error('empty'); // a scan holds pictures, not text
    return text;
  }
  root.CvFile = { read: read, tidy: tidy, docxText: docxText, unzip: unzip };
})(typeof window === 'undefined' ? globalThis : window);
