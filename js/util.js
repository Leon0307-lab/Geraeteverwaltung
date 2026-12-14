export const STATUS = ['In Betrieb', 'Defekt', 'In Reparatur', 'Außer Betrieb'];
export const REP_STATUS = ['Offen', 'In Arbeit', 'Wartet auf Teile', 'Abgeschlossen'];
export const HINWEIS = 'KEINE PRÜFUNG GEMÄSS DGUV VORSCHRIFT 3 – NUR INTERNE PRÜFUNG.';

export const STANDARD = {
  firma: '', telefon: '', email: '', intervall: 12,
  kategorien: ['Computer / Laptop', 'Smartphone / Handy', 'Tablet', 'Monitor', 'Drucker', 'Netzwerk', 'Kamera', 'Sensor / Smart Home', 'Telefon', 'Kabel / Netzteil', 'Sonstiges'],
  sicht: ['Gehäuse ohne Beschädigungen', 'Netzkabel und Stecker unbeschädigt', 'Anschlüsse und Buchsen in Ordnung', 'Lüftungsöffnungen frei und sauber', 'Akku nicht aufgebläht', 'Typenschild und Kennzeichnung lesbar'],
  funktion: ['Gerät lässt sich einschalten', 'Bedienelemente reagieren', 'Anzeige / LEDs funktionieren', 'Netzwerk- oder Funkverbindung stabil', 'Keine ungewöhnlichen Geräusche, Gerüche oder Erwärmung', 'Kernfunktion geprüft'],
  felder: []
};

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const heute = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
export const datum = iso => iso ? iso.slice(0, 10).split('-').reverse().join('.') : '–';
// 'JJJJ-MM' -> 'MM/JJ'
export const mmjj = m => m ? `${m.slice(5, 7)}/${m.slice(2, 4)}` : '–';
export function vonMmjj(s) {
  const m = String(s).trim().match(/^(0[1-9]|1[0-2])\/(\d{2})$/);
  return m ? `20${m[2]}-${m[1]}` : null;
}
export function plusMonate(iso, n) {
  const d = new Date(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1 + Number(n), 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
export function pruefStatus(g) {
  if (!g.naechste) return { text: 'Offen', art: 'warn' };
  const jetzt = heute().slice(0, 7);
  if (g.letztesErgebnis === 'Nicht bestanden') return { text: 'Nicht bestanden', art: 'bad' };
  if (g.naechste < jetzt) return { text: 'Überfällig', art: 'bad' };
  if (g.naechste <= plusMonate(heute(), 1)) return { text: 'Fällig', art: 'warn' };
  return { text: 'Geprüft', art: 'ok' };
}
// EMP-DE-7K42
export function formatNummer(v, loeschen = false) {
  const r = String(v).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 9);
  let s = [r.slice(0, 3), r.slice(3, 5), r.slice(5, 9)].filter(Boolean).join('-');
  if (!loeschen && (r.length === 3 || r.length === 5)) s += '-';
  return s;
}
export const nummerOk = n => /^[A-Z0-9]{3}-[A-Z0-9]{2}-[A-Z0-9]{4}$/.test(n);
export const istHandy = g => /handy|smartphone|mobiltelefon/i.test(g?.kategorie || '');
