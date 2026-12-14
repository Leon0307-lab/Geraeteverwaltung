// Kleiner PDF-Generator ohne Fremdbibliotheken. Alle Maße in Millimetern, Ursprung oben links.
import { WIDTHS } from './widths.js';
import { module95 } from './barcode.js';

const K = 72 / 25.4;
const CP1252 = { '€': 128, '‚': 130, '„': 132, '…': 133, '‘': 145, '’': 146, '“': 147, '”': 148, '•': 149, '–': 150, '—': 151, '™': 153 };
const f2 = n => (Math.round(n * 1000) / 1000).toString();

function bytes(s) {
  const out = [];
  for (const ch of String(s ?? '').normalize('NFC')) {
    const c = ch.codePointAt(0);
    if (CP1252[ch]) out.push(CP1252[ch]);
    else if (c >= 32 && c < 256) out.push(c);
    else if (ch === '\t') out.push(32);
    else out.push(63);
  }
  return out;
}
const escPdf = s => bytes(s).map(c => (c === 40 || c === 41 || c === 92 ? '\\' + String.fromCharCode(c) : String.fromCharCode(c))).join('');
const rgb = c => c.map(v => f2(v / 255)).join(' ');

function jpegInfo(bin) {
  let i = 2;
  while (i < bin.length) {
    if (bin.charCodeAt(i) !== 0xff) { i++; continue; }
    const m = bin.charCodeAt(i + 1);
    if (m >= 0xc0 && m <= 0xc3) {
      return {
        h: (bin.charCodeAt(i + 5) << 8) | bin.charCodeAt(i + 6),
        w: (bin.charCodeAt(i + 7) << 8) | bin.charCodeAt(i + 8),
        comps: bin.charCodeAt(i + 9)
      };
    }
    i += 2 + ((bin.charCodeAt(i + 2) << 8) | bin.charCodeAt(i + 3));
  }
  throw new Error('Ungültiges JPEG');
}

export class PDF {
  constructor() { this.W = 210; this.H = 297; this.pages = []; this.images = []; this.imgIndex = new Map(); this.addPage(); }
  addPage() { this.cur = []; this.pages.push(this.cur); return this; }
  op(s) { this.cur.push(s); }
  X(x) { return f2(x * K); }
  Y(y) { return f2((this.H - y) * K); }

  width(s, size = 10, bold = false) {
    const t = WIDTHS[bold ? 'b' : 'n'];
    return bytes(s).reduce((a, c) => a + (t[c - 32] ?? 500), 0) * size / 1000 / K;
  }
  wrap(s, maxW, size = 10, bold = false) {
    const lines = [];
    for (const para of String(s ?? '').split('\n')) {
      let line = '';
      for (let word of para.split(/ +/)) {
        while (this.width(word, size, bold) > maxW && word.length > 1) {
          let n = word.length - 1;
          while (n > 1 && this.width(word.slice(0, n), size, bold) > maxW) n--;
          if (line) { lines.push(line); line = ''; }
          lines.push(word.slice(0, n)); word = word.slice(n);
        }
        const probe = line ? line + ' ' + word : word;
        if (this.width(probe, size, bold) <= maxW) line = probe;
        else { lines.push(line); line = word; }
      }
      lines.push(line);
    }
    return lines;
  }
  // y = Grundlinie
  text(s, x, y, { size = 10, bold = false, color = [0, 0, 0], align = 'left', maxW = 0 } = {}) {
    s = String(s ?? '');
    if (maxW) while (size > 4 && this.width(s, size, bold) > maxW) size -= 0.25;
    const w = this.width(s, size, bold);
    if (align === 'center') x -= w / 2;
    if (align === 'right') x -= w;
    this.op(`BT /${bold ? 'F2' : 'F1'} ${size} Tf ${rgb(color)} rg ${this.X(x)} ${this.Y(y)} Td (${escPdf(s)}) Tj ET`);
  }
  line(x1, y1, x2, y2, { w = 0.2, color = [0, 0, 0], dash = null } = {}) {
    this.op(`q ${f2(w * K)} w ${rgb(color)} RG ${dash ? `[${dash.map(d => f2(d * K)).join(' ')}] 0 d` : ''} ${this.X(x1)} ${this.Y(y1)} m ${this.X(x2)} ${this.Y(y2)} l S Q`);
  }
  rect(x, y, w, h, { fill = null, stroke = null, lw = 0.2 } = {}) {
    const p = fill && stroke ? 'B' : fill ? 'f' : 'S';
    this.op(`q ${f2(lw * K)} w ${fill ? rgb(fill) + ' rg' : ''} ${stroke || !fill ? rgb(stroke || [0, 0, 0]) + ' RG' : ''} ${this.X(x)} ${this.Y(y + h)} ${f2(w * K)} ${f2(h * K)} re ${p} Q`);
  }
  circle(cx, cy, r, { stroke = [0, 0, 0], lw = 0.2, dash = null } = {}) {
    const k = 0.5523 * r;
    const c = (a, b, d, e, f, g) => `${this.X(a)} ${this.Y(b)} ${this.X(d)} ${this.Y(e)} ${this.X(f)} ${this.Y(g)} c`;
    this.op(`q ${f2(lw * K)} w ${rgb(stroke)} RG ${dash ? `[${dash.map(d => f2(d * K)).join(' ')}] 0 d` : ''} ${this.X(cx + r)} ${this.Y(cy)} m ` +
      c(cx + r, cy + k, cx + k, cy + r, cx, cy + r) + ' ' + c(cx - k, cy + r, cx - r, cy + k, cx - r, cy) + ' ' +
      c(cx - r, cy - k, cx - k, cy - r, cx, cy - r) + ' ' + c(cx + k, cy - r, cx + r, cy - k, cx + r, cy) + ' S Q');
  }
  polygon(pts, { fill = null, stroke = null, lw = 0.2 } = {}) {
    const p = pts.map((q, i) => `${this.X(q[0])} ${this.Y(q[1])} ${i ? 'l' : 'm'}`).join(' ');
    this.op(`q ${f2(lw * K)} w 1 j ${fill ? rgb(fill) + ' rg' : ''} ${stroke ? rgb(stroke) + ' RG' : ''} ${p} h ${fill && stroke ? 'B' : fill ? 'f' : 'S'} Q`);
  }
  // JPEG-Data-URL; passt das Bild proportional in den Rahmen ein
  image(dataUrl, x, y, boxW, boxH, { align = 'left' } = {}) {
    if (!dataUrl || !/^data:image\/jpe?g;base64,/.test(dataUrl)) return;
    let n = this.imgIndex.get(dataUrl);
    if (n === undefined) {
      const bin = atob(dataUrl.slice(dataUrl.indexOf(',') + 1));
      n = this.images.length;
      this.images.push({ bin, ...jpegInfo(bin) });
      this.imgIndex.set(dataUrl, n);
    }
    const im = this.images[n];
    const s = Math.min(boxW / im.w, boxH / im.h);
    const w = im.w * s, h = im.h * s;
    if (align === 'center') x += (boxW - w) / 2;
    if (align === 'right') x += boxW - w;
    this.op(`q ${f2(w * K)} 0 0 ${f2(h * K)} ${this.X(x)} ${this.Y(y + h)} cm /Im${n} Do Q`);
  }
  // EAN-13 mit Klarschrift; w = Gesamtbreite inkl. Ruhezonen
  barcode(code, x, y, w, h, { size = 7 } = {}) {
    const m = module95(code);
    const mod = w / 113;
    const x0 = x + 9 * mod;
    const textH = size / K;
    const barH = h - textH - 0.4;
    for (let i = 0; i < m.length;) {
      if (m[i] !== '1') { i++; continue; }
      let j = i; while (m[j] === '1') j++;
      this.rect(x0 + i * mod, y, (j - i) * mod, barH, { fill: [0, 0, 0] });
      i = j;
    }
    this.text(code, x + w / 2, y + h - 0.15, { size, align: 'center' });
  }
  // Inhalt um 180° um den Punkt (cx, cy) gedreht zeichnen
  rotated180(cx, cy, fn) {
    this.op(`q -1 0 0 -1 ${f2(2 * cx * K)} ${f2(2 * (this.H - cy) * K)} cm`);
    fn();
    this.op('Q');
  }
  // DIN 5008 Form B: Falzmarken 105 / 210 mm, Lochmarke 148,5 mm
  faltmarken() {
    for (const [y, len] of [[105, 5], [148.5, 7], [210, 5]]) this.line(3, y, 3 + len, y, { w: 0.2, color: [90, 90, 90] });
  }

  build() {
    const objs = [];
    const add = s => { objs.push(s); return objs.length; };
    add('<< /Type /Catalog /Pages 2 0 R >>');
    add('');
    const f1 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    const f2n = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
    const imgIds = this.images.map(im => add(`<< /Type /XObject /Subtype /Image /Width ${im.w} /Height ${im.h} /ColorSpace /${im.comps === 1 ? 'DeviceGray' : 'DeviceRGB'} /BitsPerComponent 8 /Filter /DCTDecode /Length ${im.bin.length} >>\nstream\n${im.bin}\nendstream`));
    const res = `<< /Font << /F1 ${f1} 0 R /F2 ${f2n} 0 R >> /XObject << ${imgIds.map((id, i) => `/Im${i} ${id} 0 R`).join(' ')} >> >>`;
    const kids = this.pages.map(p => {
      const c = p.join('\n');
      const cid = add(`<< /Length ${c.length} >>\nstream\n${c}\nendstream`);
      return add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${f2(this.W * K)} ${f2(this.H * K)}] /Resources ${res} /Contents ${cid} 0 R >>`);
    });
    objs[1] = `<< /Type /Pages /Count ${kids.length} /Kids [${kids.map(k => k + ' 0 R').join(' ')}] >>`;
    let out = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n';
    const off = [];
    objs.forEach((o, i) => { off.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
    const xref = out.length;
    out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + off.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('');
    out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
    const u8 = new Uint8Array(out.length);
    for (let i = 0; i < out.length; i++) u8[i] = out.charCodeAt(i) & 255;
    return u8;
  }
}
