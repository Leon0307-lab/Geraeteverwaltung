// EAN-13 – gleiches Format wie 2380684810972 (Präfix 2 = interne Nummern)
export const RESERVIERT = ['2380684810972']; // Kontaktsensor 1

export function pruefziffer(z12) {
  let s = 0;
  for (let i = 0; i < 12; i++) s += Number(z12[i]) * (i % 2 ? 3 : 1);
  return String((10 - (s % 10)) % 10);
}

export function istGueltig(code) {
  return /^\d{13}$/.test(code) && pruefziffer(code) === code[12];
}

export function neuerCode() {
  const r = new Uint32Array(11);
  crypto.getRandomValues(r);
  const z12 = '2' + Array.from(r, v => v % 10).join('');
  const code = z12 + pruefziffer(z12);
  return RESERVIERT.includes(code) ? neuerCode() : code;
}

const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
const PARITAET = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
const R = L.map(p => [...p].map(b => (b === '1' ? '0' : '1')).join(''));
const G = R.map(p => [...p].reverse().join(''));

// 95 Module als 0/1-Zeichenkette
export function module95(code) {
  const par = PARITAET[Number(code[0])];
  let s = '101';
  for (let i = 1; i <= 6; i++) s += (par[i - 1] === 'L' ? L : G)[Number(code[i])];
  s += '01010';
  for (let i = 7; i <= 12; i++) s += R[Number(code[i])];
  return s + '101';
}

export function svg(code, hoehe = 60) {
  if (!/^\d{13}$/.test(code || '')) return '';
  const m = module95(code);
  let rects = '';
  for (let i = 0; i < m.length; i++) if (m[i] === '1') rects += `<rect x="${i + 7}" y="0" width="1.02" height="${hoehe}"/>`;
  return `<svg class="barcode" viewBox="0 0 109 ${hoehe + 14}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Barcode ${code}">` +
    `<rect width="109" height="${hoehe + 14}" fill="#fff"/><g fill="#000">${rects}</g>` +
    `<text x="54.5" y="${hoehe + 11}" font-size="11" text-anchor="middle" font-family="monospace" fill="#000">${code}</text></svg>`;
}
