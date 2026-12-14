import { esc, formatNummer } from './util.js';

export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];

export function toast(text, art = 'ok') {
  const t = document.createElement('div');
  t.className = 'toast ' + art;
  t.textContent = text;
  document.body.append(t);
  setTimeout(() => t.remove(), 4500);
}

export function fehlerText(e) {
  const c = e?.code || '';
  if (/invalid-credential|wrong-password|user-not-found/.test(c)) return 'Mitarbeiternummer oder PIN ist nicht korrekt.';
  if (/too-many-requests/.test(c)) return 'Zu viele Fehlversuche. Bitte später erneut versuchen.';
  if (/email-already-in-use/.test(c)) return 'Diese Mitarbeiternummer ist bereits vergeben (ggf. mit anderer PIN).';
  if (/permission-denied/.test(c)) return 'Keine Berechtigung. Bitte Firestore-Regeln prüfen.';
  if (/operation-not-allowed/.test(c)) return 'In Firebase ist die Anmeldung per E-Mail/Passwort noch nicht aktiviert.';
  if (/network|unavailable/.test(c)) return 'Keine Verbindung zum Server.';
  return e?.message || 'Unbekannter Fehler';
}

export function dialog(html, { breit = false } = {}) {
  const d = document.createElement('div');
  d.className = 'overlay';
  d.innerHTML = `<div class="dialog ${breit ? 'breit' : ''}">${html}</div>`;
  document.body.append(d);
  return d;
}

// PIN-Feld ohne <input>: dadurch erscheint nie die iPad-Tastatur. Eine Bluetooth-Tastatur funktioniert.
export function pinpad(el, onFertig) {
  let pin = '';
  el.innerHTML = `<div class="pin-punkte">${'<i></i>'.repeat(6)}</div><div class="numpad">${[1, 2, 3, 4, 5, 6, 7, 8, 9, '⌫', 0, '✓'].map(k => `<button type="button" data-k="${k}">${k}</button>`).join('')}</div>`;
  const zeige = () => $$('.pin-punkte i', el).forEach((i, n) => i.classList.toggle('an', n < pin.length));
  const taste = k => {
    if (k === '⌫') pin = pin.slice(0, -1);
    else if (k === '✓') { if (pin.length === 6) onFertig(pin); else toast('Die PIN hat 6 Ziffern.', 'bad'); return; }
    else if (pin.length < 6) pin += k;
    zeige();
  };
  el.addEventListener('click', e => { const b = e.target.closest('button'); if (b) { b.blur(); taste(b.dataset.k); } });
  const tastatur = e => {
    if (!el.isConnected) { window.removeEventListener('keydown', tastatur); return; }
    if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.metaKey || e.ctrlKey) return;
    const k = /^\d$/.test(e.key) ? e.key : e.key === 'Backspace' ? '⌫' : e.key === 'Enter' ? '✓' : null;
    if (k !== null) { e.preventDefault(); taste(k); }
  };
  window.addEventListener('keydown', tastatur);
  return { wert: () => pin, leeren: () => { pin = ''; zeige(); } };
}

export function nummernFeld(input, fertig) {
  input.addEventListener('input', e => {
    input.value = formatNummer(input.value, e.inputType?.startsWith('delete'));
    if (input.value.length === 11) { input.blur(); fertig?.(); }
  });
}

export function unterschriftFeld(canvas) {
  const c = canvas.getContext('2d');
  let zeichnet = false, striche = 0;
  const leeren = () => { c.fillStyle = '#fff'; c.fillRect(0, 0, canvas.width, canvas.height); striche = 0; };
  leeren();
  const pos = e => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) * canvas.width / r.width, (e.clientY - r.top) * canvas.height / r.height]; };
  canvas.addEventListener('pointerdown', e => { zeichnet = true; canvas.setPointerCapture(e.pointerId); c.beginPath(); c.moveTo(...pos(e)); e.preventDefault(); });
  canvas.addEventListener('pointermove', e => {
    if (!zeichnet) return;
    c.lineWidth = 3; c.lineCap = 'round'; c.strokeStyle = '#0b1f4d';
    c.lineTo(...pos(e)); c.stroke(); striche++;
  });
  for (const ev of ['pointerup', 'pointercancel']) canvas.addEventListener(ev, () => (zeichnet = false));
  return { leeren, leer: () => striche < 8, bild: () => canvas.toDataURL('image/jpeg', 0.7) };
}

// Bestätigung mit Mitarbeiternummer, PIN und Unterschrift
export function signieren(store, ich, titel) {
  return new Promise(resolve => {
    const d = dialog(`<h2>${esc(titel)}</h2>
      <p class="hinweis">Zur Bestätigung: eigene Mitarbeiternummer, PIN und Unterschrift.</p>
      <div class="sign-grid">
        <div><label>Mitarbeiternummer<input id="s-nr" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="EMP-DE-0000"></label><div id="s-pin"></div></div>
        <div><label>Unterschrift</label><canvas id="s-canvas" width="600" height="220"></canvas><button type="button" class="btn leise" id="s-leer">Unterschrift löschen</button></div>
      </div>
      <div class="aktionen"><button type="button" class="btn leise" id="s-ab">Abbrechen</button><button type="button" class="btn" id="s-ok">Verbindlich bestätigen</button></div>`, { breit: true });
    const sig = unterschriftFeld($('#s-canvas', d));
    nummernFeld($('#s-nr', d));
    let laeuft = false;
    const ok = async () => {
      if (laeuft) return;
      const nr = $('#s-nr', d).value, pin = pad.wert();
      if (nr !== ich.nummer) return toast('Bitte die Mitarbeiternummer des angemeldeten Kontos eingeben.', 'bad');
      if (pin.length !== 6) return toast('Bitte die 6-stellige PIN eingeben.', 'bad');
      if (sig.leer()) return toast('Bitte unterschreiben.', 'bad');
      laeuft = true;
      try {
        await store.bestaetigePin(pin);
        d.remove();
        resolve({ uid: ich.id, nummer: ich.nummer, name: ich.name, bild: sig.bild(), am: new Date().toISOString() });
      } catch (e) { toast(fehlerText(e), 'bad'); pad.leeren(); }
      laeuft = false;
    };
    const pad = pinpad($('#s-pin', d), ok);
    $('#s-leer', d).onclick = () => sig.leeren();
    $('#s-ab', d).onclick = () => { d.remove(); resolve(null); };
    $('#s-ok', d).onclick = ok;
  });
}

export async function bildVerkleinern(file, max = 1100) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, nein) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => nein(new Error('Bild kann nicht gelesen werden.')); i.src = url; });
    let kante = max, q = 0.72, data;
    do {
      const s = Math.min(1, kante / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
      data = c.toDataURL('image/jpeg', q);
      kante *= 0.8; q -= 0.05;
    } while (data.length > 250000 && kante > 300);
    return data;
  } finally { URL.revokeObjectURL(url); }
}
