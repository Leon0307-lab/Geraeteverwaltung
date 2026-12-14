import { erstelleStore, DEMO, KONFIGURIERT, SAMMLUNGEN } from './store.js';
import { $, $$, toast, fehlerText, dialog, pinpad, nummernFeld, signieren, bildVerkleinern } from './ui.js';
import { STATUS, REP_STATUS, STANDARD, HINWEIS, esc, heute, datum, mmjj, vonMmjj, plusMonate, pruefStatus, nummerOk, istHandy } from './util.js';
import { neuerCode, istGueltig, svg } from './barcode.js';
import { erzeuge, TYPEN, PLAETZE } from './documents.js';

const app = $('#app');
let einrichtung = null; // läuft, solange der erste Administrator gespeichert wird
let store, ich = null, einst = { ...STANDARD }, logo = null, formular = false, geplant = false;
const D = Object.fromEntries(SAMMLUNGEN.map(c => [c, []]));

/* ---------- Hilfen ---------- */
const nach = (liste, id) => D[liste].find(x => x.id === id);
const rein = o => JSON.parse(JSON.stringify(o));
const sortiert = (l, f) => [...l].sort((a, b) => String(f(a) ?? '').localeCompare(String(f(b) ?? ''), 'de', { numeric: true }));
const raumText = id => { const r = nach('raeume', id); return r ? `Raum ${r.nummer} – ${r.name}` : ''; };
const personText = id => nach('personen', id)?.name || '';
const chip = (t, art) => `<span class="chip ${art}">${esc(t)}</span>`;
const statusChip = s => chip(s, s === 'In Betrieb' || s === 'Abgeschlossen' ? 'ok' : s === 'Defekt' ? 'bad' : s === 'Außer Betrieb' ? '' : 'warn');
const pruefChip = g => { const p = pruefStatus(g); return chip(p.text, p.art); };
const optionen = (werte, aktuell, leer) => (leer !== undefined ? `<option value="">${esc(leer)}</option>` : '') +
  werte.map(w => { const [v, t] = Array.isArray(w) ? w : [w, w]; return `<option value="${esc(v)}" ${v === aktuell ? 'selected' : ''}>${esc(t)}</option>`; }).join('');
const feld = (label, name, wert = '', extra = '') => `<label>${esc(label)}<input name="${name}" value="${esc(wert)}" ${extra}></label>`;
const bereich = (label, name, wert = '') => `<label class="voll">${esc(label)}<textarea name="${name}" rows="3">${esc(wert)}</textarea></label>`;
const formDaten = f => Object.fromEntries(new FormData(f));
const tabelle = (kopf, zeilen, leer = 'Noch keine Einträge.') => zeilen.length
  ? `<div class="tab"><table><thead><tr>${kopf.map(k => `<th>${k}</th>`).join('')}</tr></thead><tbody>${zeilen.map(z => `<tr ${z.href ? `data-href="${z.href}"` : ''} ${z.attr || ''}>${z.zellen.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
  : `<p class="leer">${leer}</p>`;
const seite = (titel, inhalt, aktionen = '') => { $('#inhalt').innerHTML = `<div class="titel"><h1>${esc(titel)}</h1><div class="knoepfe">${aktionen}</div></div>${inhalt}`; };
const gehe = h => { if (location.hash === h) render(); else location.hash = h; };

async function tun(knopf, fn) {
  if (knopf) knopf.disabled = true;
  try { await fn(); } catch (e) { console.error(e); toast(fehlerText(e), 'bad'); }
  if (knopf) knopf.disabled = false;
}
const bei = (sel, fn, ev = 'click') => $$(sel).forEach(el => el.addEventListener(ev, e => { if (ev === 'submit') e.preventDefault(); tun(ev === 'submit' ? e.submitter : ev === 'click' ? el : null, () => fn(el, e)); }));

async function speichere(c, daten, id) {
  id ||= store.neueId(c);
  const { id: _, ...rest } = daten;
  await store.setze(c, id, rein(rest));
  return id;
}

async function freierCode(info) {
  for (let i = 0; i < 8; i++) { const c = neuerCode(); if (await store.reserviere(c, info)) return c; }
  throw new Error('Es konnte kein freier Barcode erzeugt werden.');
}

async function laufendeNummer(kurz, stellen = 4, start = 1) {
  const jahr = heute().slice(0, 4);
  const n = await store.zaehle(`${kurz}-${jahr}`, start);
  return `${kurz}-${jahr}-${String(n).padStart(stellen, '0')}`;
}

/* ---------- Dokumente ---------- */
const stabil = o => JSON.stringify(o, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v));

async function dokument(typ, bezug, daten, zeigen = true) {
  daten = rein(daten);
  let dok = D.dokumente.find(d => d.typ === typ && d.bezug === bezug && stabil(d.daten) === stabil(daten));
  if (!dok) {
    const nummer = await laufendeNummer(TYPEN[typ].kurz);
    const barcode = await freierCode({ typ: 'dokument', nummer });
    dok = { typ, bezug, daten, nummer, barcode, erstellt: heute(), von: ich.name };
    dok.id = await speichere('dokumente', dok);
  }
  if (zeigen) await zeigePdf(dok);
  return dok;
}

async function zeigePdf(dok) {
  let d = dok;
  if (dok.daten.fotoBezug) {
    const fotos = await store.fotos(dok.daten.fotoBezug);
    d = { ...dok, daten: { ...dok.daten, fotos: fotos.filter(f => dok.daten.fotoIds.includes(f.id)).map(f => f.data) } };
  }
  const url = URL.createObjectURL(new Blob([erzeuge(d, einst, logo)], { type: 'application/pdf' }));
  const m = dialog(`<h2>${esc(TYPEN[dok.typ].titel)} ${esc(dok.nummer)}</h2>
    ${dok.typ === 'etiketten' ? '<p class="hinweis">Beim Drucken „Tatsächliche Größe“ bzw. 100 % wählen, sonst verrutschen die Etiketten.</p>' : ''}
    <div class="aktionen"><a class="btn" href="${url}" target="_blank" rel="noopener">Öffnen und drucken</a><a class="btn leise" href="${url}" download="${dok.nummer}.pdf">Speichern</a><button class="btn leise" id="zu">Schließen</button></div>`);
  m.classList.add('pdf'); // bleibt beim Seitenwechsel offen
  $('#zu', m).onclick = () => m.remove();
}

function schnappschuss(g) {
  const zusatz = einst.felder.map(f => {
    let v = g.felder?.[f.id] ?? '';
    if (f.typ === 'Ja/Nein') v = v ? 'Ja' : 'Nein';
    if (f.typ === 'Datum' && v) v = datum(v);
    return { k: f.name, v: String(v) };
  });
  return {
    name: g.name, barcode: g.barcode, kategorie: g.kategorie || '', hersteller: g.hersteller || '', modell: g.modell || '', seriennummer: g.seriennummer || '',
    raumText: raumText(g.raumId), personText: personText(g.personId), status: g.status, naechste: g.naechste || '', plaketteAm: g.plaketteAm || '',
    notizen: g.notizen || '', anlage: g.anlage ? { am: g.anlage.am, name: g.anlage.name } : null, zusatz
  };
}

/* ---------- Fotos ---------- */
async function fotoBereich(el, bezug) {
  const fotos = await store.fotos(bezug);
  if (!el.isConnected) return;
  el.innerHTML = `<div class="fotos">${fotos.map(f => `<figure><img src="${f.data}" alt="Foto"><button type="button" data-weg="${f.id}" aria-label="Foto löschen">×</button></figure>`).join('')}
    <label class="foto-neu">+ Foto<input type="file" accept="image/*" multiple hidden></label></div>`;
  $('input', el).onchange = e => tun(null, async () => {
    for (const file of e.target.files) await speichere('fotos', { bezug, data: await bildVerkleinern(file), am: new Date().toISOString(), von: ich.name });
    await fotoBereich(el, bezug);
  });
  $$('[data-weg]', el).forEach(b => (b.onclick = () => tun(b, async () => {
    if (!confirm('Foto löschen?')) return;
    await store.loesche('fotos', b.dataset.weg); await fotoBereich(el, bezug);
  })));
  $$('img', el).forEach(i => (i.onclick = () => { const m = dialog(`<img class="gross" src="${i.src}" alt="Foto">`, { breit: true }); m.onclick = () => m.remove(); }));
}

/* ---------- Ansichten ---------- */
const V = {};

V.dashboard = () => {
  const g = D.geraete.filter(x => x.status !== 'Außer Betrieb');
  const z = t => g.filter(x => pruefStatus(x).text === t).length;
  const offenRep = D.reparaturen.filter(r => r.status !== 'Abgeschlossen');
  const kachel = (n, t, href, art = '') => `<a class="kachel ${n ? art : ''}" href="${href}"><b>${n}</b><span>${t}</span></a>`;
  const faellig = sortiert(g.filter(x => pruefStatus(x).text !== 'Geprüft'), x => x.naechste || '0000');
  seite('Übersicht', `
    ${!einst.firma && ich.rolle === 'admin' ? '<p class="band">Firmenname, Telefon und E-Mail fehlen noch. <a href="#/einstellungen">Jetzt in den Einstellungen hinterlegen</a></p>' : ''}
    <div class="kacheln">
      ${kachel(D.geraete.length, 'Geräte gesamt', '#/geraete')}
      ${kachel(z('Geprüft'), 'Geprüft', '#/geraete', 'ok')}
      ${kachel(z('Fällig'), 'Prüfung fällig', '#/pruefungen', 'warn')}
      ${kachel(z('Überfällig') + z('Nicht bestanden'), 'Überfällig / nicht bestanden', '#/pruefungen', 'bad')}
      ${kachel(z('Offen'), 'Noch nie geprüft', '#/pruefungen', 'warn')}
      ${kachel(g.filter(x => x.status === 'Defekt').length, 'Defekt', '#/reparaturen', 'bad')}
      ${kachel(offenRep.length, 'Offene Reparaturen', '#/reparaturen', 'warn')}
      ${kachel(g.filter(x => !x.plaketteAm).length, 'Ohne Prüfplakette', '#/pruefungen', 'warn')}
    </div>
    <h2>Anstehende Prüfungen</h2>
    ${tabelle(['Gerät', 'Raum', 'Nächste Prüfung', 'Prüfstatus'], faellig.slice(0, 12).map(x => ({ href: `#/geraet/${x.id}`, zellen: [esc(x.name), esc(raumText(x.raumId) || '–'), mmjj(x.naechste), pruefChip(x)] })), 'Keine Prüfung offen.')}
    <h2>Offene Reparaturen</h2>
    ${tabelle(['Nummer', 'Gerät', 'Status'], offenRep.map(r => ({ href: `#/reparatur/${r.id}`, zellen: [esc(r.nummer), esc(nach('geraete', r.geraetId)?.name || '–'), statusChip(r.status)] })), 'Keine offenen Reparaturen.')}`);
};

let filter = { q: '', status: '', kategorie: '', raum: '' };
V.geraete = () => {
  seite('Geräte', `<div class="filter">
      <input id="f-q" type="search" placeholder="Name, Barcode, Seriennummer …" value="${esc(filter.q)}">
      <select id="f-status">${optionen(STATUS, filter.status, 'Alle Status')}</select>
      <select id="f-kategorie">${optionen(einst.kategorien, filter.kategorie, 'Alle Kategorien')}</select>
      <select id="f-raum">${optionen(sortiert(D.raeume, r => r.nummer).map(r => [r.id, raumText(r.id)]), filter.raum, 'Alle Räume')}</select>
    </div><div id="liste"></div>`, '<a class="btn" href="#/neu">Gerät anlegen</a><button class="btn leise" id="gl">Geräteliste als PDF</button>');
  const passend = () => sortiert(D.geraete.filter(g => (!filter.status || g.status === filter.status) && (!filter.kategorie || g.kategorie === filter.kategorie) && (!filter.raum || g.raumId === filter.raum) &&
    [g.name, g.barcode, g.seriennummer, g.hersteller, g.modell, personText(g.personId), ...Object.values(g.felder || {})].join(' ').toLowerCase().includes(filter.q.toLowerCase())), g => g.name);
  const zeichne = () => {
    $('#liste').innerHTML = tabelle(['Gerät', 'Barcode', 'Raum', 'Person', 'Status', 'Nächste Prüfung', 'Prüfstatus'],
      passend().map(g => ({ href: `#/geraet/${g.id}`, zellen: [`<b>${esc(g.name)}</b><small>${esc(g.kategorie || '')}</small>`, g.barcode, esc(raumText(g.raumId) || '–'), esc(personText(g.personId) || '–'), statusChip(g.status), mmjj(g.naechste), pruefChip(g)] })), 'Keine Geräte gefunden.');
  };
  zeichne();
  for (const k of ['q', 'status', 'kategorie', 'raum']) $(`#f-${k}`).oninput = e => { filter[k] = e.target.value; zeichne(); };
  bei('#gl', () => dokument('geraeteliste', 'alle', { geraete: passend().map(schnappschuss) }));
};

function zusatzFeld(f, w) {
  const n = `x_${f.id}`;
  if (f.typ === 'Ja/Nein') return `<label class="haken"><input type="checkbox" name="${n}" ${w ? 'checked' : ''}> ${esc(f.name)}</label>`;
  if (f.typ === 'Auswahl') return `<label>${esc(f.name)}<select name="${n}">${optionen(f.optionen || [], w, '–')}</select></label>`;
  return feld(f.name, n, w ?? '', `type="${f.typ === 'Zahl' ? 'number' : f.typ === 'Datum' ? 'date' : 'text'}" ${f.typ === 'Zahl' ? 'step="any"' : ''}`);
}

V.neu = V.bearbeiten = id => {
  formular = true;
  const g = id ? nach('geraete', id) : { status: 'In Betrieb', felder: {} };
  if (!g) return gehe('#/geraete');
  seite(id ? 'Gerät bearbeiten' : 'Gerät anlegen', `<form class="karte raster">
    ${feld('Gerätebezeichnung *', 'name', g.name, 'required maxlength="60"')}
    <label>Kategorie *<select name="kategorie" required>${optionen(einst.kategorien, g.kategorie, 'Bitte wählen')}</select></label>
    ${feld('Hersteller', 'hersteller', g.hersteller)}
    ${feld('Modellnummer', 'modell', g.modell)}
    ${feld('Seriennummer', 'seriennummer', g.seriennummer)}
    <label>Status<select name="status">${optionen(STATUS, g.status)}</select></label>
    <label>Raum<select name="raumId">${optionen(sortiert(D.raeume, r => r.nummer).map(r => [r.id, raumText(r.id)]), g.raumId, 'Nicht zugeteilt')}</select></label>
    <label>Person<select name="personId">${optionen(sortiert(D.personen, p => p.name).map(p => [p.id, p.name]), g.personId, 'Nicht zugeteilt')}</select></label>
    ${id ? '' : feld('Vorhandener Barcode (leer = automatisch)', 'barcode', '', 'inputmode="numeric" maxlength="13" placeholder="13 Ziffern"')}
    ${feld('Nächste Prüfung (MM/JJ, falls bekannt)', 'naechste', g.naechste ? mmjj(g.naechste) : '', 'placeholder="12/27" maxlength="5"')}
    ${einst.felder.map(f => zusatzFeld(f, g.felder?.[f.id])).join('')}
    ${bereich('Notizen', 'notizen', g.notizen)}
    ${id ? '' : '<label class="voll">Fotos (optional)<input type="file" name="fotos" accept="image/*" multiple></label>'}
    <div class="voll aktionen"><a class="btn leise" href="${id ? `#/geraet/${id}` : '#/geraete'}">Abbrechen</a><button class="btn">${id ? 'Änderungen speichern' : 'Anlegen und unterschreiben'}</button></div>
  </form>`);
  bei('form', async form => {
    const d = formDaten(form);
    const naechste = d.naechste ? vonMmjj(d.naechste) : '';
    if (d.naechste && !naechste) return toast('Nächste Prüfung bitte als MM/JJ eingeben, z. B. 12/27.', 'bad');
    const felder = Object.fromEntries(einst.felder.map(f => [f.id, f.typ === 'Ja/Nein' ? !!d[`x_${f.id}`] : (d[`x_${f.id}`] || '')]));
    const daten = { name: d.name.trim(), kategorie: d.kategorie, hersteller: d.hersteller, modell: d.modell, seriennummer: d.seriennummer, status: d.status, raumId: d.raumId, personId: d.personId, naechste, notizen: d.notizen, felder };
    if (id) { await store.aendere('geraete', id, rein(daten)); toast('Gespeichert.'); return gehe(`#/geraet/${id}`); }
    let code = d.barcode.trim();
    if (code && !istGueltig(code)) return toast('Dieser Barcode ist kein gültiger 13-stelliger Barcode (Prüfziffer falsch).', 'bad');
    const dateien = [...form.elements.fotos.files];
    const sig = await signieren(store, ich, 'Gerät anlegen');
    if (!sig) return;
    const neu = store.neueId('geraete');
    if (code) {
      if (D.geraete.some(x => x.barcode === code) || !(await store.reserviere(code, { typ: 'geraet', id: neu }))) return toast('Dieser Barcode ist bereits vergeben.', 'bad');
    } else code = await freierCode({ typ: 'geraet', id: neu });
    await speichere('geraete', { ...daten, barcode: code, plaketteAm: '', letztePruefung: '', anlage: sig }, neu);
    for (const f of dateien) await speichere('fotos', { bezug: neu, data: await bildVerkleinern(f), am: new Date().toISOString(), von: ich.name });
    toast('Gerät angelegt.');
    gehe(`#/geraet/${neu}`);
  }, 'submit');
};

V.geraet = id => {
  const g = nach('geraete', id);
  if (!g) return gehe('#/geraete');
  const protokolle = sortiert(D.protokolle.filter(x => x.geraetId === id), x => x.datum).reverse();
  const reparaturen = sortiert(D.reparaturen.filter(x => x.geraetId === id), x => x.nummer).reverse();
  const s = schnappschuss(g);
  const info = [['Kategorie', g.kategorie], ['Hersteller', g.hersteller], ['Modellnummer', g.modell], ['Seriennummer', g.seriennummer], ['Raum', s.raumText], ['Person', s.personText],
    ...s.zusatz.map(z => [z.k, z.v]), ['Angelegt', g.anlage ? `${datum(g.anlage.am)} durch ${g.anlage.name}` : ''], ['Notizen', g.notizen]];
  seite(g.name, `
    <div class="zweispaltig">
      <div class="karte">
        <p>${statusChip(g.status)} ${pruefChip(g)}</p>
        <dl>${info.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v || '–')}</dd>`).join('')}</dl>
      </div>
      <div class="karte mitte">
        ${svg(g.barcode)}
        <p class="naechste">Nächste Prüfung <b>${mmjj(g.naechste)}</b></p>
        <p>Prüfplakette: <b>${g.plaketteAm ? 'angebracht am ' + datum(g.plaketteAm) : 'nicht angebracht'}</b></p>
        <div class="zeile"><input type="date" id="p-datum" value="${heute()}"><button class="btn leise" id="plakette">Plakette angebracht</button></div>
      </div>
    </div>
    <h2>Fotos</h2><div id="fotos" class="karte"></div>
    <h2>Prüfhistorie</h2>
    ${tabelle(['Datum', 'Protokoll', 'Ergebnis', 'Prüfer/in', ''], protokolle.map(p => ({ zellen: [datum(p.datum), p.nummer, esc(p.ergebnis), esc(p.signatur.name), `<button class="btn leise klein" data-dok="${p.dokId}">PDF</button>`] })))}
    <h2>Reparaturhistorie</h2>
    ${tabelle(['Gemeldet', 'Nummer', 'Status', 'Fehler'], reparaturen.map(r => ({ href: `#/reparatur/${r.id}`, zellen: [datum(r.gemeldetAm), r.nummer, statusChip(r.status), esc(r.fehler)] })))}
  `, `<a class="btn" href="#/pruefliste/${id}">Prüfung durchführen</a>
      <button class="btn rot" id="defekt">Defekt melden</button>
      <a class="btn leise" href="#/etiketten/${id}">Etikett</a>
      <button class="btn leise" id="akte">Geräteakte PDF</button>
      <a class="btn leise" href="#/bearbeiten/${id}">Bearbeiten</a>
      ${ich.rolle === 'admin' ? '<button class="btn leise" id="weg">Löschen</button>' : ''}`);
  fotoBereich($('#fotos'), id);
  bei('[data-dok]', b => { const d = nach('dokumente', b.dataset.dok); return d ? zeigePdf(d) : toast('Dokument wurde gelöscht.', 'bad'); });
  bei('#plakette', async () => { await store.aendere('geraete', id, { plaketteAm: $('#p-datum').value || heute() }); toast('Prüfplakette dokumentiert.'); render(); });
  bei('#defekt', () => defektMelden(g));
  bei('#akte', async () => {
    const fotos = await store.fotos(id);
    await dokument('geraeteakte', id, {
      geraet: schnappschuss(g), fotoBezug: id, fotoIds: fotos.slice(0, 9).map(f => f.id),
      pruefungen: protokolle.map(p => ({ datum: p.datum, nummer: p.nummer, ergebnis: p.ergebnis, pruefer: p.signatur.name })),
      reparaturen: reparaturen.map(r => ({ gemeldetAm: r.gemeldetAm, nummer: r.nummer, status: r.status, fehler: r.fehler }))
    });
  });
  bei('#weg', async () => { if (!confirm(`„${g.name}“ endgültig löschen?`)) return; await store.loesche('geraete', id); gehe('#/geraete'); });
};

function defektMelden(g) {
  const m = dialog(`<h2>Defekt melden: ${esc(g.name)}</h2><form class="raster">
    ${bereich('Fehlerbeschreibung *', 'fehler')}
    ${feld('Techniker/in', 'techniker', ich.name)}
    <label>Fotos<input type="file" name="fotos" accept="image/*" multiple></label>
    <div class="voll aktionen"><button type="button" class="btn leise" id="ab">Abbrechen</button><button class="btn rot">Zur Reparatur erfassen</button></div></form>`);
  $('#ab', m).onclick = () => m.remove();
  $('form', m).onsubmit = e => {
    e.preventDefault();
    const d = formDaten(e.target), dateien = [...e.target.elements.fotos.files];
    if (!d.fehler.trim()) return toast('Bitte den Fehler beschreiben.', 'bad');
    tun(e.submitter, async () => {
      const nummer = await laufendeNummer('REP', 3, heute().startsWith('2026') ? 2 : 1); // REP-2026-001 existiert bereits
      const rid = await speichere('reparaturen', { nummer, geraetId: g.id, status: 'Offen', fehler: d.fehler.trim(), arbeiten: '', teile: '', notizen: '', techniker: d.techniker, gemeldetAm: heute(), gemeldetVon: ich.name, fertigAm: '' });
      await store.aendere('geraete', g.id, { status: 'Defekt' });
      for (const f of dateien) await speichere('fotos', { bezug: rid, data: await bildVerkleinern(f), am: new Date().toISOString(), von: ich.name });
      m.remove();
      gehe(`#/reparatur/${rid}`);
    });
  };
}

V.reparaturen = () => {
  const zeile = r => { const g = nach('geraete', r.geraetId); return { href: `#/reparatur/${r.id}`, zellen: [r.nummer, esc(g?.name || 'gelöscht'), datum(r.gemeldetAm), esc(r.fehler), esc(r.techniker), statusChip(r.status)] }; };
  const l = sortiert(D.reparaturen, r => r.nummer).reverse();
  const kopf = ['Nummer', 'Gerät', 'Gemeldet', 'Fehler', 'Techniker/in', 'Status'];
  seite('Reparaturen', `<div class="karte"><label>Neues defektes Gerät erfassen<select id="neu-def">${optionen(sortiert(D.geraete, g => g.name).map(g => [g.id, `${g.name} (${g.barcode})`]), '', 'Gerät wählen …')}</select></label></div>
    <h2>Offen</h2>${tabelle(kopf, l.filter(r => r.status !== 'Abgeschlossen').map(zeile), 'Keine offenen Aufträge.')}
    <h2>Abgeschlossen</h2>${tabelle(kopf, l.filter(r => r.status === 'Abgeschlossen').map(zeile))}`);
  $('#neu-def').onchange = e => { const g = nach('geraete', e.target.value); if (g) defektMelden(g); e.target.value = ''; };
};

V.reparatur = id => {
  formular = true;
  const r = nach('reparaturen', id);
  const g = r && nach('geraete', r.geraetId);
  if (!g) return gehe('#/reparaturen');
  seite(`Reparatur ${r.nummer}`, `<p><a href="#/geraet/${g.id}">${esc(g.name)}</a> · ${g.barcode} · gemeldet am ${datum(r.gemeldetAm)} von ${esc(r.gemeldetVon)}</p>
    <form class="karte raster">
      <label>Status<select name="status">${optionen(REP_STATUS, r.status)}</select></label>
      ${feld('Techniker/in', 'techniker', r.techniker)}
      ${bereich('Fehlerbeschreibung', 'fehler', r.fehler)}
      ${bereich('Durchgeführte Arbeiten', 'arbeiten', r.arbeiten)}
      ${bereich('Ersatzteile / Material', 'teile', r.teile)}
      ${bereich('Notizen', 'notizen', r.notizen)}
      <div class="voll aktionen"><button class="btn" name="a" value="speichern">Speichern</button><button class="btn leise" name="a" value="pdf">Speichern und Reparaturpaket als PDF</button></div>
    </form>
    <p class="hinweis">Das Paket enthält Reparaturbericht, Technikerschild und Warnschild${istHandy(g) ? ' sowie die Falttasche für das Handy' : ''}.</p>
    <h2>Fotos</h2><div id="fotos" class="karte"></div>`);
  fotoBereich($('#fotos'), id);
  bei('form', async (form, ev) => {
    const d = formDaten(form), art = ev.submitter.value;
    const neu = { ...r, status: d.status, techniker: d.techniker, fehler: d.fehler, arbeiten: d.arbeiten, teile: d.teile, notizen: d.notizen, fertigAm: d.status === 'Abgeschlossen' ? (r.fertigAm || heute()) : '' };
    await speichere('reparaturen', neu, id);
    if (d.status !== r.status) await store.aendere('geraete', g.id, { status: d.status === 'Abgeschlossen' ? 'In Betrieb' : d.status === 'Offen' ? 'Defekt' : 'In Reparatur' });
    toast('Gespeichert.');
    if (art === 'pdf') {
      const fotos = await store.fotos(id);
      const { id: _, ...rep } = neu;
      await dokument('reparatur', id, { geraet: schnappschuss(nach('geraete', g.id)), reparatur: rep, fotoBezug: id, fotoIds: fotos.slice(0, 6).map(f => f.id) });
    }
  }, 'submit');
};

V.pruefungen = () => {
  const aktiv = D.geraete.filter(x => x.status !== 'Außer Betrieb');
  const offen = sortiert(aktiv.filter(x => pruefStatus(x).text !== 'Geprüft'), x => x.naechste || '0000');
  const listen = sortiert(D.prueflisten.filter(l => !D.protokolle.some(p => p.listeId === l.id)), l => l.datum).reverse();
  seite('Prüfungen', `
    <h2>Prüflisten ohne Protokoll</h2>
    ${tabelle(['Datum', 'Prüfliste', 'Gerät', ''], listen.map(l => ({ zellen: [datum(l.datum), l.nummer, esc(nach('geraete', l.geraetId)?.name || 'gelöscht'), `<a class="btn klein" href="#/protokoll/${l.id}">Protokoll schreiben</a> <button class="btn leise klein" data-dok="${l.dokId}">PDF</button>`] })), 'Keine offenen Prüflisten.')}
    <h2>Anstehend</h2>
    ${tabelle(['Gerät', 'Raum', 'Nächste Prüfung', 'Prüfstatus', ''], offen.map(g => ({ zellen: [`<a href="#/geraet/${g.id}">${esc(g.name)}</a>`, esc(raumText(g.raumId) || '–'), mmjj(g.naechste), pruefChip(g), `<a class="btn klein" href="#/pruefliste/${g.id}">Prüfen</a> <button class="btn leise klein" data-leer="${g.id}">Leere Liste</button>`] })), 'Alle Geräte sind geprüft.')}
    <h2>Protokolle</h2>
    ${tabelle(['Datum', 'Protokoll', 'Gerät', 'Ergebnis', ''], sortiert(D.protokolle, p => p.nummer).reverse().map(p => ({ zellen: [datum(p.datum), p.nummer, esc(nach('geraete', p.geraetId)?.name || 'gelöscht'), esc(p.ergebnis), `<button class="btn leise klein" data-dok="${p.dokId}">PDF</button>`] })))}`,
    `<label class="inline">Gerät prüfen <select id="wahl">${optionen(sortiert(aktiv, g => g.name).map(g => [g.id, g.name]), '', 'wählen …')}</select></label>`);
  $('#wahl').onchange = e => e.target.value && gehe(`#/pruefliste/${e.target.value}`);
  bei('[data-dok]', b => { const d = nach('dokumente', b.dataset.dok); return d ? zeigePdf(d) : toast('Dokument wurde gelöscht.', 'bad'); });
  bei('[data-leer]', b => dokument('pruefliste', b.dataset.leer, { leer: true, geraet: schnappschuss(nach('geraete', b.dataset.leer)), sicht: einst.sicht.map(t => ({ text: t, wert: '' })), funktion: einst.funktion.map(t => ({ text: t, wert: '' })), bemerkung: '' }));
};

const punktZeile = (art, p, i) => `<div class="punkt"><span>${esc(p.text)}</span><div class="wahl">${[['io', 'i. O.'], ['nio', 'nicht i. O.'], ['na', 'entfällt']].map(([v, t]) =>
  `<label class="${v}"><input type="radio" name="${art}_${i}" value="${v}" ${p.wert === v ? 'checked' : ''}><span>${t}</span></label>`).join('')}</div></div>`;
const punktBlock = (art, titel, l) => `<fieldset data-art="${art}"><legend>${titel}</legend><div class="punkte">${l.map((p, i) => punktZeile(art, p, i)).join('')}</div>
  <div class="zeile"><input placeholder="Eigenen Prüfpunkt ergänzen" class="neu-punkt"><button type="button" class="btn leise plus">Hinzufügen</button><button type="button" class="btn leise alle">Alle i. O.</button></div></fieldset>`;

function punkteBinden(punkte) {
  $$('fieldset[data-art]').forEach(fs => {
    const art = fs.dataset.art;
    fs.addEventListener('change', e => { const m = e.target.name?.match(/_(\d+)$/); if (m) punkte[art][m[1]].wert = e.target.value; });
    $('.plus', fs).onclick = () => {
      const t = $('.neu-punkt', fs).value.trim();
      if (!t) return;
      punkte[art].push({ text: t, wert: '' });
      $('.punkte', fs).insertAdjacentHTML('beforeend', punktZeile(art, punkte[art].at(-1), punkte[art].length - 1));
      $('.neu-punkt', fs).value = '';
    };
    $('.alle', fs).onclick = () => { punkte[art].forEach(p => (p.wert = 'io')); $$('input[value="io"]', fs).forEach(i => (i.checked = true)); };
  });
}
const vollstaendig = p => [...p.sicht, ...p.funktion].every(x => x.wert);

V.pruefliste = gid => {
  formular = true;
  const g = nach('geraete', gid);
  if (!g) return gehe('#/pruefungen');
  const punkte = { sicht: einst.sicht.map(t => ({ text: t, wert: '' })), funktion: einst.funktion.map(t => ({ text: t, wert: '' })) };
  seite(`Prüfliste: ${g.name}`, `<form class="karte">${punktBlock('sicht', 'Sichtprüfung', punkte.sicht)}${punktBlock('funktion', 'Funktionsprüfung', punkte.funktion)}
    <div class="raster">${bereich('Bemerkungen', 'bemerkung')}${feld('Prüfdatum', 'datum', heute(), 'type="date" required')}</div>
    <div class="aktionen"><a class="btn leise" href="#/geraet/${gid}">Abbrechen</a><button class="btn">Prüfliste erstellen</button></div></form>`);
  punkteBinden(punkte);
  bei('form', async form => {
    if (!vollstaendig(punkte)) return toast('Bitte jeden Prüfpunkt bewerten.', 'bad');
    const d = formDaten(form);
    const dok = await dokument('pruefliste', gid, { leer: false, geraet: schnappschuss(g), ...punkte, bemerkung: d.bemerkung, datum: d.datum, pruefer: ich.name }, false);
    await speichere('prueflisten', { geraetId: gid, ...punkte, bemerkung: d.bemerkung, datum: d.datum, pruefer: ich.name, nummer: dok.nummer, dokId: dok.id });
    gehe('#/pruefungen');
    await zeigePdf(dok);
  }, 'submit');
};

V.protokoll = lid => {
  formular = true;
  const l = nach('prueflisten', lid);
  const g = l && nach('geraete', l.geraetId);
  if (!g || D.protokolle.some(p => p.listeId === lid)) return gehe('#/pruefungen');
  const punkte = rein({ sicht: l.sicht, funktion: l.funktion });
  const maengel = [...l.sicht, ...l.funktion].some(x => x.wert === 'nio');
  seite(`Prüfprotokoll: ${g.name}`, `<p>Grundlage: Prüfliste ${l.nummer} vom ${datum(l.datum)}</p><form class="karte">
    ${punktBlock('sicht', 'Sichtprüfung', punkte.sicht)}${punktBlock('funktion', 'Funktionsprüfung', punkte.funktion)}
    <div class="raster">
      <label>Gesamtergebnis<select name="ergebnis" required>${optionen(['Bestanden', 'Bestanden mit Mängeln', 'Nicht bestanden'], maengel ? '' : 'Bestanden', 'Bitte wählen')}</select></label>
      ${feld('Prüfdatum', 'datum', l.datum, 'type="date" required')}
      ${feld('Nächste Prüfung (MM/JJ)', 'naechste', mmjj(plusMonate(l.datum, einst.intervall)), 'placeholder="12/27" maxlength="5"')}
      <label class="haken"><input type="checkbox" name="plakette"> Prüfplakette angebracht</label>
      ${bereich('Bemerkungen / festgestellte Mängel', 'bemerkung', l.bemerkung)}
    </div>
    <div class="aktionen"><a class="btn leise" href="#/pruefungen">Abbrechen</a><button class="btn">Unterschreiben und abschließen</button></div></form>`);
  punkteBinden(punkte);
  bei('form', async form => {
    const d = formDaten(form);
    if (!vollstaendig(punkte)) return toast('Bitte jeden Prüfpunkt bewerten.', 'bad');
    const durchgefallen = d.ergebnis === 'Nicht bestanden';
    const naechste = durchgefallen ? '' : vonMmjj(d.naechste);
    if (!durchgefallen && !naechste) return toast('Nächste Prüfung bitte als MM/JJ eingeben, z. B. 12/27.', 'bad');
    const sig = await signieren(store, ich, 'Prüfung bestätigen');
    if (!sig) return;
    const plakette = !!d.plakette && !durchgefallen;
    const daten = { geraet: schnappschuss(g), ...punkte, datum: d.datum, listeNummer: l.nummer, ergebnis: d.ergebnis, naechste, plakette, plaketteAm: plakette ? d.datum : '', bemerkung: d.bemerkung, signatur: sig };
    const pid = store.neueId('protokolle');
    const dok = await dokument('protokoll', pid, daten, false);
    await speichere('protokolle', { geraetId: g.id, listeId: lid, datum: d.datum, ergebnis: d.ergebnis, naechste, nummer: dok.nummer, dokId: dok.id, signatur: sig }, pid);
    const aenderung = { letztesErgebnis: d.ergebnis, letztePruefung: d.datum, naechste: naechste || d.datum.slice(0, 7) };
    if (plakette) aenderung.plaketteAm = d.datum;
    if (durchgefallen) { aenderung.status = 'Defekt'; aenderung.plaketteAm = ''; }
    await store.aendere('geraete', g.id, aenderung);
    gehe(`#/geraet/${g.id}`);
    await zeigePdf(dok);
    if (durchgefallen) toast('Gerät wurde als defekt markiert. Bitte „Defekt melden“ für den Reparaturauftrag nutzen.', 'bad');
  }, 'submit');
};

V.raeume = () => {
  seite('Räume', `<form class="karte raster">${feld('Raumnummer *', 'nummer', '', 'required placeholder="12"')}${feld('Raumname *', 'name', '', 'required placeholder="Wohnzimmer"')}<div class="aktionen"><button class="btn">Raum anlegen</button></div></form>
    ${tabelle(['Nummer', 'Name', 'Barcode', 'Geräte'], sortiert(D.raeume, r => r.nummer).map(r => ({ href: `#/raum/${r.id}`, zellen: [esc(r.nummer), esc(r.name), r.barcode, D.geraete.filter(g => g.raumId === r.id).length] })))}`);
  bei('form', async form => {
    const d = formDaten(form);
    const id = store.neueId('raeume');
    await speichere('raeume', { nummer: d.nummer.trim(), name: d.name.trim(), barcode: await freierCode({ typ: 'raum', id }) }, id);
    gehe('#/raeume');
  }, 'submit');
};

function zuteilung(schluessel, id) {
  const drin = sortiert(D.geraete.filter(g => g[schluessel] === id), g => g.name);
  const frei = sortiert(D.geraete.filter(g => g[schluessel] !== id), g => g.name);
  return `<div class="karte"><label>Gerät zuteilen<select id="zu-g">${optionen(frei.map(g => [g.id, `${g.name} (${g.barcode})`]), '', 'Gerät wählen …')}</select></label></div>
    ${tabelle(['Gerät', 'Barcode', 'Status', 'Prüfstatus', ''], drin.map(g => ({ zellen: [`<a href="#/geraet/${g.id}">${esc(g.name)}</a>`, g.barcode, statusChip(g.status), pruefChip(g), `<button class="btn leise klein" data-los="${g.id}">Entfernen</button>`] })), 'Keine Geräte zugeteilt.')}`;
}
function zuteilungBinden(schluessel, id) {
  $('#zu-g').onchange = e => tun(null, async () => { if (e.target.value) { await store.aendere('geraete', e.target.value, { [schluessel]: id }); render(); } });
  bei('[data-los]', async b => { await store.aendere('geraete', b.dataset.los, { [schluessel]: '' }); render(); });
}

V.raum = id => {
  const r = nach('raeume', id);
  if (!r) return gehe('#/raeume');
  seite(`Raum ${r.nummer} – ${r.name}`, `<div class="karte mitte schmal">${svg(r.barcode)}</div>${zuteilung('raumId', id)}`,
    `<a class="btn" href="#/etiketten/r-${id}">Raumetikett</a><button class="btn leise" id="rl">Raumliste PDF</button><button class="btn leise" id="um">Umbenennen</button><button class="btn leise" id="weg">Löschen</button>`);
  zuteilungBinden('raumId', id);
  bei('#rl', () => dokument('raumliste', id, { raum: { nummer: r.nummer, name: r.name, barcode: r.barcode }, geraete: D.geraete.filter(g => g.raumId === id).map(schnappschuss) }));
  bei('#um', async () => { const n = prompt('Neuer Raumname:', r.name)?.trim(); if (n) { await store.aendere('raeume', id, { name: n }); render(); } });
  bei('#weg', async () => {
    if (!confirm('Raum löschen? Die Geräte bleiben erhalten.')) return;
    for (const g of D.geraete.filter(g => g.raumId === id)) await store.aendere('geraete', g.id, { raumId: '' });
    await store.loesche('raeume', id); gehe('#/raeume');
  });
};

V.personen = () => {
  seite('Personen', `<form class="karte raster">${feld('Name *', 'name', '', 'required')}${feld('Abteilung', 'abteilung')}<div class="aktionen"><button class="btn">Person anlegen</button></div></form>
    ${tabelle(['Name', 'Abteilung', 'Geräte'], sortiert(D.personen, p => p.name).map(p => ({ href: `#/person/${p.id}`, zellen: [esc(p.name), esc(p.abteilung || '–'), D.geraete.filter(g => g.personId === p.id).length] })))}`);
  bei('form', async form => { const d = formDaten(form); await speichere('personen', { name: d.name.trim(), abteilung: d.abteilung }); gehe('#/personen'); }, 'submit');
};

V.person = id => {
  const p = nach('personen', id);
  if (!p) return gehe('#/personen');
  seite(p.name, zuteilung('personId', id), '<button class="btn leise" id="pl">Geräteliste PDF</button><button class="btn leise" id="weg">Löschen</button>');
  zuteilungBinden('personId', id);
  bei('#pl', () => dokument('geraeteliste', 'person-' + id, { titel: `Geräteliste – ${p.name}`, geraete: D.geraete.filter(g => g.personId === id).map(schnappschuss) }));
  bei('#weg', async () => {
    if (!confirm('Person löschen? Die Geräte bleiben erhalten.')) return;
    for (const g of D.geraete.filter(g => g.personId === id)) await store.aendere('geraete', g.id, { personId: '' });
    await store.loesche('personen', id); gehe('#/personen');
  });
};

V.etiketten = vor => {
  formular = true;
  const liste = [...sortiert(D.geraete, g => g.name).map(g => ({ key: g.id, art: 'geraet', name: g.name, barcode: g.barcode })),
    ...sortiert(D.raeume, r => r.nummer).map(r => ({ key: 'r-' + r.id, art: 'raum', name: r.name, nummer: r.nummer, barcode: r.barcode }))];
  const menge = vor ? { [vor]: 1 } : {};
  let start = 1;
  seite('Etiketten', `<div class="zweispaltig">
    <div class="karte"><h3>1. Anzahl wählen</h3><div class="auswahl">${liste.map(x => `<div class="punkt"><span>${x.art === 'raum' ? `Raum ${esc(x.nummer)} – ` : ''}${esc(x.name)}<small>${x.barcode}</small></span><input type="number" min="0" max="96" inputmode="numeric" data-k="${x.key}" value="${menge[x.key] || 0}"></div>`).join('') || '<p class="leer">Noch keine Geräte.</p>'}</div></div>
    <div class="karte"><h3>2. Erste freie Position antippen</h3><div class="bogen">${Array.from({ length: PLAETZE }, (_, i) => `<button type="button" data-p="${i + 1}">${i + 1}</button>`).join('')}</div>
      <label class="haken"><input type="checkbox" id="marken"> DIN-Faltmarken mitdrucken (nicht empfohlen, druckt auf die Aufkleber)</label>
      <p id="summe"></p><button class="btn" id="bauen">Etikettenbogen erstellen</button></div></div>`);
  const gewaehlt = () => liste.flatMap(x => Array.from({ length: Math.min(96, Number(menge[x.key]) || 0) }, () => { const { key, ...rest } = x; return rest; }));
  const zeige = () => {
    const n = gewaehlt().length;
    $$('.bogen button').forEach(b => { const p = Number(b.dataset.p); b.className = p < start ? 'belegt' : p < start + n ? 'neu' : ''; });
    $('#summe').textContent = `${n} Etikett(en) ab Position ${start}, ${Math.max(1, Math.ceil((start - 1 + n) / PLAETZE))} Blatt`;
  };
  $$('[data-k]').forEach(i => (i.oninput = () => { menge[i.dataset.k] = i.value; zeige(); }));
  $$('[data-p]').forEach(b => (b.onclick = () => { start = Number(b.dataset.p); zeige(); }));
  zeige();
  bei('#bauen', () => {
    const l = gewaehlt();
    if (!l.length) return toast('Bitte mindestens ein Etikett wählen.', 'bad');
    return dokument('etiketten', 'bogen', { liste: l, start, marken: $('#marken').checked });
  });
};

V.dokumente = () => {
  const l = sortiert(D.dokumente, d => d.erstellt + d.nummer).reverse();
  seite('Dokumente', `<div class="filter"><input type="search" id="dq" placeholder="Nummer, Barcode, Gerät …"></div><div id="liste"></div>`);
  const zeige = q => {
    $('#liste').innerHTML = tabelle(['Nummer', 'Art', 'Bezug', 'Barcode', 'Datum', 'Von', ''], l.map(d => ({ d, bezug: d.daten.geraet?.name || d.daten.raum?.name || d.daten.titel || (d.typ === 'etiketten' ? `${d.daten.liste.length} Etiketten` : 'Alle Geräte') }))
      .filter(x => `${x.d.nummer} ${x.d.barcode} ${x.bezug} ${TYPEN[x.d.typ].titel}`.toLowerCase().includes(q))
      .map(x => ({ zellen: [x.d.nummer, TYPEN[x.d.typ].titel, esc(x.bezug), x.d.barcode, datum(x.d.erstellt), esc(x.d.von), `<button class="btn leise klein" data-dok="${x.d.id}">PDF</button>`] })));
    bei('[data-dok]', b => zeigePdf(nach('dokumente', b.dataset.dok)));
  };
  zeige('');
  $('#dq').oninput = e => zeige(e.target.value.toLowerCase());
};

V.einstellungen = () => {
  formular = true;
  const admin = ich.rolle === 'admin';
  const zeilen = a => a.join('\n');
  seite('Einstellungen', `
    ${admin ? `<h2>Firma und Prüfung</h2><form class="karte raster" id="f-firma">
      ${feld('Firmenname', 'firma', einst.firma)}${feld('Telefonnummer', 'telefon', einst.telefon, 'type="tel"')}${feld('E-Mail-Adresse', 'email', einst.email, 'type="email"')}
      ${feld('Prüfintervall in Monaten', 'intervall', einst.intervall, 'type="number" min="1" max="60" required')}
      <label class="voll">Prüfpunkte Sichtprüfung (je Zeile einer)<textarea name="sicht" rows="7">${esc(zeilen(einst.sicht))}</textarea></label>
      <label class="voll">Prüfpunkte Funktionsprüfung<textarea name="funktion" rows="7">${esc(zeilen(einst.funktion))}</textarea></label>
      <label class="voll">Kategorien<textarea name="kategorien" rows="6">${esc(zeilen(einst.kategorien))}</textarea></label>
      <div class="voll aktionen"><button class="btn">Speichern</button></div></form>
    <h2>Benutzerdefinierte Felder</h2><div class="karte">
      ${tabelle(['Feld', 'Typ', 'Auswahlwerte', ''], einst.felder.map(f => ({ zellen: [esc(f.name), f.typ, esc((f.optionen || []).join(', ')), `<button class="btn leise klein" data-feld="${f.id}">Entfernen</button>`] })), 'Noch keine eigenen Felder.')}
      <form class="raster" id="f-feld">${feld('Feldname', 'name', '', 'required')}<label>Typ<select name="typ">${optionen(['Text', 'Zahl', 'Datum', 'Ja/Nein', 'Auswahl'], 'Text')}</select></label>${feld('Auswahlwerte (mit Komma)', 'optionen')}<div class="aktionen"><button class="btn">Feld hinzufügen</button></div></form></div>
    <h2>Mitarbeiter</h2><div class="karte">
      ${tabelle(['Nummer', 'Name', 'Rolle', 'Status', ''], D.mitarbeiter.map(m => ({ zellen: [m.nummer, esc(m.name), m.rolle === 'admin' ? 'Administrator' : 'Mitarbeiter', m.aktiv ? chip('aktiv', 'ok') : chip('gesperrt', 'bad'), m.id === ich.id ? '' : `<button class="btn leise klein" data-sperre="${m.id}">${m.aktiv ? 'Sperren' : 'Entsperren'}</button>`] })))}
      <form class="raster" id="f-ma">${feld('Mitarbeiternummer', 'nummer', '', 'required autocomplete="off" autocapitalize="characters" placeholder="EMP-DE-0000"')}${feld('Name', 'name', '', 'required')}<label>Rolle<select name="rolle">${optionen([['mitarbeiter', 'Mitarbeiter'], ['admin', 'Administrator']], 'mitarbeiter')}</select></label><div class="voll"><label>Start-PIN (6 Ziffern)</label><div id="ma-pin"></div></div><div class="voll aktionen"><button class="btn">Mitarbeiter anlegen</button></div></form></div>` : ''}
    <h2>Eigene PIN ändern</h2><div class="karte pinwechsel"><div><p>Aktuelle PIN</p><div id="pin-alt"></div></div><div><p>Neue PIN, danach ✓</p><div id="pin-neu"></div></div></div>`);

  const alt = pinpadEinzeln('#pin-alt', () => {});
  const neu = pinpadEinzeln('#pin-neu', async pin => {
    if (alt.wert().length !== 6) return toast('Bitte zuerst die aktuelle PIN eingeben.', 'bad');
    await tun(null, async () => { await store.aenderePin(alt.wert(), pin); toast('PIN geändert.'); alt.leeren(); neu.leeren(); });
  });
  if (!admin) return;
  const sichern = async neuE => { einst = { ...einst, ...neuE }; await store.einstellungen(rein(einst)); };
  const liste = s => s.split('\n').map(x => x.trim()).filter(Boolean);
  bei('#f-firma', async form => {
    const d = formDaten(form);
    await sichern({ firma: d.firma.trim(), telefon: d.telefon.trim(), email: d.email.trim(), intervall: Number(d.intervall), sicht: liste(d.sicht), funktion: liste(d.funktion), kategorien: liste(d.kategorien) });
    toast('Einstellungen gespeichert.');
  }, 'submit');
  bei('#f-feld', async form => {
    const d = formDaten(form);
    await sichern({ felder: [...einst.felder, { id: 'f' + Date.now(), name: d.name.trim(), typ: d.typ, optionen: d.optionen.split(',').map(x => x.trim()).filter(Boolean) }] });
    render();
  }, 'submit');
  bei('[data-feld]', async b => { await sichern({ felder: einst.felder.filter(f => f.id !== b.dataset.feld) }); render(); });
  bei('[data-sperre]', async b => { const m = nach('mitarbeiter', b.dataset.sperre); await store.aendere('mitarbeiter', m.id, { aktiv: !m.aktiv }); render(); });
  nummernFeld($('#f-ma [name=nummer]'));
  const maPin = pinpadEinzeln('#ma-pin', () => $('#f-ma').requestSubmit());
  bei('#f-ma', async form => {
    const d = formDaten(form);
    if (!nummerOk(d.nummer)) return toast('Mitarbeiternummer im Format EMP-DE-0000 eingeben.', 'bad');
    if (maPin.wert().length !== 6) return toast('Bitte 6-stellige Start-PIN eingeben.', 'bad');
    if (D.mitarbeiter.some(m => m.nummer === d.nummer)) return toast('Diese Mitarbeiternummer gibt es bereits.', 'bad');
    await store.neuerMitarbeiter(d.nummer, d.name.trim(), d.rolle, maPin.wert());
    toast('Mitarbeiter angelegt.');
    render();
  }, 'submit');
};

// Mehrere PIN-Felder auf einer Seite: Tastatureingaben gehen nur an das zuletzt angetippte.
function pinpadEinzeln(sel, fertig) {
  const el = $(sel);
  const pad = pinpad(el, fertig);
  el.addEventListener('pointerdown', () => { window.aktivesPad = el; });
  return pad;
}
window.addEventListener('keydown', e => {
  // blockiert die Tasten für alle Pads außer dem aktiven (nur auf der Einstellungsseite relevant)
  const pads = $$('#inhalt .numpad').map(n => n.parentElement);
  if (pads.length < 2 || $('.overlay') || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || !/^(\d|Backspace|Enter)$/.test(e.key)) return;
  e.stopImmediatePropagation(); e.preventDefault();
  const ziel = pads.includes(window.aktivesPad) ? window.aktivesPad : pads.at(-1);
  const k = e.key === 'Backspace' ? '⌫' : e.key === 'Enter' ? '✓' : e.key;
  $(`[data-k="${k}"]`, ziel).click();
}, true);

/* ---------- Rahmen, Anmeldung, Start ---------- */
const MENUE = [['dashboard', 'Übersicht'], ['geraete', 'Geräte'], ['pruefungen', 'Prüfungen'], ['reparaturen', 'Reparaturen'], ['raeume', 'Räume'], ['personen', 'Personen'], ['etiketten', 'Etiketten'], ['dokumente', 'Dokumente'], ['einstellungen', 'Einstellungen']];
const GRUPPE = { neu: 'geraete', geraet: 'geraete', bearbeiten: 'geraete', pruefliste: 'pruefungen', protokoll: 'pruefungen', reparatur: 'reparaturen', raum: 'raeume', person: 'personen' };

function rahmen() {
  app.innerHTML = `${DEMO ? '<div class="demo">DEMOMODUS – Daten bleiben nur in diesem Browser. <a href="./">Demo verlassen</a></div>' : ''}
    <header><img src="assets/logo.jpg" alt="Avdija IT &amp; Digitalservice"><span class="produkt">Geräteverwaltung <em>INTERN</em></span>
      <form id="scan"><input type="search" placeholder="Barcode scannen oder eingeben" inputmode="numeric"></form>
      <span class="wer">${esc(ich.name)}<small>${ich.nummer}</small></span><button class="btn leise" id="ab">Abmelden</button></header>
    <nav>${MENUE.map(([k, t]) => `<a href="#/${k}" data-m="${k}">${t}</a>`).join('')}</nav>
    <main id="inhalt"></main>
    <footer>${HINWEIS}</footer>`;
  $('#ab').onclick = () => store.abmelden();
  $('#scan').onsubmit = e => {
    e.preventDefault();
    const q = $('#scan input').value.trim();
    const g = D.geraete.find(x => x.barcode === q), r = D.raeume.find(x => x.barcode === q), d = D.dokumente.find(x => x.barcode === q || x.nummer === q.toUpperCase());
    $('#scan input').value = '';
    if (g) gehe(`#/geraet/${g.id}`); else if (r) gehe(`#/raum/${r.id}`); else if (d) tun(null, () => zeigePdf(d)); else toast('Kein Eintrag zu diesem Barcode.', 'bad');
  };
}

document.addEventListener('click', e => {
  const tr = e.target.closest('tr[data-href]');
  if (tr && !e.target.closest('a,button,input,select')) location.hash = tr.dataset.href;
});

function render() {
  if (!ich || !$('#inhalt')) return;
  const [name, arg] = location.hash.replace(/^#\/?/, '').split('/');
  const sicht = V[name] ? name : 'dashboard';
  formular = false;
  $$('nav a').forEach(a => a.classList.toggle('an', a.dataset.m === (GRUPPE[sicht] || sicht)));
  V[sicht](arg);
}
window.addEventListener('hashchange', () => { $$('.overlay:not(.pdf)').forEach(o => o.remove()); render(); window.scrollTo(0, 0); });

function datenNeu(c, werte) {
  if (c === 'config') einst = { ...STANDARD, ...werte };
  else D[c] = werte;
  const m = ich && D.mitarbeiter.find(x => x.id === ich.id);
  if (m && !m.aktiv) return store.abmelden();
  if (geplant) return;
  geplant = true;
  // Formulare nicht überschreiben, während jemand tippt
  setTimeout(() => { geplant = false; if (!formular && !$('.overlay') && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName)) render(); }, 60);
}

function anmeldeKarte(inhalt) {
  app.innerHTML = `${DEMO ? '<div class="demo">DEMOMODUS – Daten bleiben nur in diesem Browser. <a href="./">Demo verlassen</a></div>' : ''}
    <div class="login"><div class="karte"><img src="assets/logo.jpg" alt="Avdija IT &amp; Digitalservice"><h1>Geräteverwaltung <em>INTERN</em></h1>${inhalt}</div></div>`;
}

async function anmeldeSeite() {
  const neu = !(await store.istEingerichtet());
  anmeldeKarte(`<p class="hinweis">${neu ? 'Ersteinrichtung: Administrator anlegen. PIN eingeben und mit ✓ bestätigen.' : 'Mitarbeiternummer und PIN eingeben.'}</p>
    <label>Mitarbeiternummer<input id="nr" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="EMP-DE-0000"></label>
    ${neu ? '<label>Name<input id="nm" autocomplete="off"></label>' : ''}<div id="pin"></div>`);
  nummernFeld($('#nr'), () => neu && $('#nm').focus());
  let laeuft = false;
  const pad = pinpad($('#pin'), async pin => {
    const nr = $('#nr').value;
    if (laeuft) return;
    if (!nummerOk(nr)) return toast('Mitarbeiternummer im Format EMP-DE-0000 eingeben.', 'bad');
    if (neu && !$('#nm').value.trim()) return toast('Bitte den Namen eingeben.', 'bad');
    laeuft = true;
    try {
      if (neu) { einrichtung = store.einrichten(nr, $('#nm').value.trim(), pin); await einrichtung; }
      else await store.anmelden(nr, pin);
    }
    catch (e) { console.error(e); toast(fehlerText(e), 'bad'); pad.leeren(); }
    laeuft = false;
  });
}

async function angemeldet(uid) {
  $$('.overlay').forEach(o => o.remove());
  if (!uid) { ich = null; SAMMLUNGEN.forEach(c => (D[c] = [])); location.hash = ''; return anmeldeSeite(); }
  // Erst weiterlesen, wenn der Server die Ersteinrichtung bestätigt hat (sonst: "Keine Berechtigung")
  if (einrichtung) {
    try { await einrichtung; } catch { einrichtung = null; return store.abmelden(); }
    einrichtung = null;
  }
  const m = await store.mitarbeiter(uid);
  if (!m || !m.aktiv) { toast('Dieses Konto ist nicht freigeschaltet.', 'bad'); return store.abmelden(); }
  ich = null;
  await store.abonniere(datenNeu);
  ich = m;
  rahmen();
  render();
}

let leerlauf;
const wach = () => { clearTimeout(leerlauf); leerlauf = setTimeout(() => ich && store.abmelden(), 20 * 60000); };
for (const ev of ['pointerdown', 'keydown']) window.addEventListener(ev, wach);

async function start() {
  if (!KONFIGURIERT && !DEMO) {
    return anmeldeKarte(`<p>Firebase ist noch nicht verbunden.</p><p>Trage deine Werte in <code>firebase-config.js</code> ein. Die Anleitung steht in der <code>README.md</code>.</p><p><a class="btn" href="?demo">Ohne Firebase ausprobieren</a></p>`);
  }
  const blob = await (await fetch('assets/logo.jpg')).blob();
  logo = await new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result.replace(/^data:[^;]*/, 'data:image/jpeg')); r.readAsDataURL(blob); });
  store = await erstelleStore();
  wach();
  store.onAuth(uid => tun(null, () => angemeldet(uid)));
}
start().catch(e => { console.error(e); anmeldeKarte(`<p>Start fehlgeschlagen: ${esc(fehlerText(e))}</p>`); });
