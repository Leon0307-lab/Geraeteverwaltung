// Alle PDF-Layouts. Eingabe ist immer ein gespeicherter Datensatz aus "dokumente".
import { PDF } from './pdf.js';
import { HINWEIS, datum, mmjj, istHandy } from './util.js';

const BLAU = [13, 92, 214], DUNKEL = [15, 23, 42], GRAU = [100, 116, 139], HELL = [241, 245, 249], RAND = [203, 213, 225], WEISS = [255, 255, 255];

class Blatt {
  constructor(dok, e, logo, titel) {
    this.pdf = new PDF(); this.dok = dok; this.e = e; this.logo = logo; this.titel = titel; this.y = 0;
    this.kopf();
  }
  kopf() {
    const p = this.pdf;
    if (this.logo) p.image(this.logo, 14, 9, 46, 24);
    const x = 108;
    if (this.e.firma) p.text(this.e.firma, x, 14, { size: 10, bold: true, align: 'right', maxW: 46 });
    if (this.e.telefon) p.text(this.e.telefon, x, 19, { size: 8, color: GRAU, align: 'right', maxW: 46 });
    if (this.e.email) p.text(this.e.email, x, 23, { size: 8, color: GRAU, align: 'right', maxW: 46 });
    p.barcode(this.dok.barcode, 148, 8, 48, 18);
    p.text(`${this.dok.nummer}  ·  ${datum(this.dok.erstellt)}`, 172, 30.5, { size: 8, bold: true, align: 'center' });
    p.rect(14, 36, 182, 10, { fill: DUNKEL });
    p.text(this.titel, 18, 42.8, { size: 13, bold: true, color: WEISS, maxW: 174 });
    this.y = 52;
  }
  neu() { this.pdf.addPage(); this.kopf(); }
  platz(h) { if (this.y + h > 280) this.neu(); }
  abschnitt(t) {
    this.platz(18);
    this.y += 3.2;
    this.pdf.text(t.toUpperCase(), 14, this.y, { size: 9.5, bold: true, color: BLAU });
    this.pdf.line(14, this.y + 1.8, 196, this.y + 1.8, { color: BLAU, w: 0.35 });
    this.y += 3.6;
  }
  // Paare [Bezeichnung, Wert] zweispaltig
  daten(paare) {
    for (let i = 0; i < paare.length; i += 2) {
      const zellen = [paare[i], paare[i + 1]].filter(Boolean)
        .map(([k, v]) => [k, this.pdf.wrap(v || '–', 86, 9.5)]);
      const h = 4.6 + Math.max(...zellen.map(z => z[1].length)) * 4;
      this.platz(h);
      zellen.forEach(([k, z], j) => {
        const x = 14 + j * 92;
        this.pdf.text(k, x, this.y + 2.6, { size: 6.8, color: GRAU });
        z.forEach((l, n) => this.pdf.text(l, x, this.y + 6.5 + n * 4, { size: 9.3 }));
      });
      this.y += h;
    }
  }
  text(t, { linien = 0 } = {}) {
    const zeilen = t ? this.pdf.wrap(t, 180, 9.5) : [];
    for (const z of zeilen) { this.platz(5); this.pdf.text(z, 14, this.y + 3.5, { size: 9.5 }); this.y += 4.6; }
    for (let i = zeilen.length; i < linien; i++) { this.platz(7); this.y += 7; this.pdf.line(14, this.y, 196, this.y, { color: RAND }); }
    this.y += 2;
  }
  tabelle(spalten, zeilen) {
    const p = this.pdf;
    const kopf = () => {
      p.rect(14, this.y, 182, 6.5, { fill: HELL });
      let x = 14;
      for (const s of spalten) { p.text(s.t, s.mitte ? x + s.w / 2 : x + 2, this.y + 4.4, { size: 7.5, bold: true, align: s.mitte ? 'center' : 'left' }); x += s.w; }
      this.y += 6.5;
    };
    this.platz(16); kopf();
    for (const z of zeilen) {
      const inhalt = spalten.map((s, i) => (typeof z[i] === 'boolean' ? z[i] : p.wrap(z[i] ?? '', s.w - 4, 8.5)));
      const h = Math.max(5.4, ...inhalt.map(c => (Array.isArray(c) ? c.length * 3.6 + 1.8 : 0)));
      if (this.y + h > 280) { this.neu(); kopf(); }
      let x = 14;
      inhalt.forEach((c, i) => {
        const s = spalten[i];
        if (typeof c === 'boolean') this.kasten(x + s.w / 2 - 1.8, this.y + h / 2 - 1.8, c);
        else c.forEach((l, n) => p.text(l, s.mitte ? x + s.w / 2 : x + 2, this.y + 3.8 + n * 3.6, { size: 8.5, align: s.mitte ? 'center' : 'left' }));
        x += s.w;
      });
      this.y += h;
      p.line(14, this.y, 196, this.y, { color: RAND });
    }
    this.y += 2;
  }
  kasten(x, y, an, gr = 3.6) {
    this.pdf.rect(x, y, gr, gr, { stroke: DUNKEL, lw: 0.25 });
    if (an) {
      this.pdf.line(x + 0.6, y + 0.6, x + gr - 0.6, y + gr - 0.6, { w: 0.55 });
      this.pdf.line(x + gr - 0.6, y + 0.6, x + 0.6, y + gr - 0.6, { w: 0.55 });
    }
  }
  unterschrift(sig, rolle) {
    this.platz(22);
    this.y += 1;
    if (sig?.bild) this.pdf.image(sig.bild, 14, this.y, 70, 13);
    this.y += 14;
    this.pdf.line(14, this.y, 90, this.y);
    this.pdf.text(sig ? `${rolle}: ${sig.name} (${sig.nummer}), ${datum(sig.am)}` : `Datum, Unterschrift ${rolle}`, 14, this.y + 4, { size: 8, color: GRAU });
    this.y += 6;
  }
  fotos(bilder) {
    if (!bilder?.length) return;
    this.abschnitt('Fotos');
    for (let i = 0; i < bilder.length; i += 3) {
      this.platz(48);
      bilder.slice(i, i + 3).forEach((b, j) => this.pdf.image(b, 14 + j * 62, this.y, 58, 44, { align: 'center' }));
      this.y += 48;
    }
  }
  fertig() {
    const p = this.pdf;
    p.pages.forEach((seite, i) => {
      p.cur = seite;
      p.faltmarken();
      if (i === this.ohneFuss) return;
      p.line(14, 284, 196, 284, { color: RAND });
      p.text(`${this.dok.nummer} · ${this.dok.barcode}`, 14, 288.5, { size: 7, color: GRAU });
      p.text(`Seite ${i + 1} von ${p.pages.length}`, 196, 288.5, { size: 7, color: GRAU, align: 'right' });
      p.text(HINWEIS, 105, 292.5, { size: 7, bold: true, align: 'center' });
    });
    return p.build();
  }
}

function geraetBlock(b, g) {
  b.abschnitt('Gerätedaten');
  b.daten([
    ['Gerätebezeichnung', g.name], ['Barcode / Verwaltungsnummer', g.barcode],
    ['Kategorie', g.kategorie], ['Hersteller', g.hersteller],
    ['Modellnummer', g.modell], ['Seriennummer', g.seriennummer],
    ['Raum', g.raumText], ['Zugeordnete Person', g.personText],
    ...(g.zusatz || []).map(z => [z.k, z.v])
  ]);
}

const PUNKTE = [{ t: 'Nr.', w: 12 }, { t: 'Prüfpunkt', w: 116 }, { t: 'i. O.', w: 18, mitte: true }, { t: 'nicht i. O.', w: 18, mitte: true }, { t: 'entfällt', w: 18, mitte: true }];
const punktZeilen = l => (l || []).map((x, i) => [String(i + 1), x.text, x.wert === 'io', x.wert === 'nio', x.wert === 'na']);

function pruefliste(dok, e, logo) {
  const d = dok.daten, b = new Blatt(dok, e, logo, d.leer ? 'Prüfliste (zum Ausfüllen)' : 'Prüfliste – Sicht- und Funktionsprüfung');
  geraetBlock(b, d.geraet);
  b.abschnitt('Sichtprüfung'); b.tabelle(PUNKTE, punktZeilen(d.sicht));
  b.abschnitt('Funktionsprüfung'); b.tabelle(PUNKTE, punktZeilen(d.funktion));
  b.abschnitt('Bemerkungen'); b.text(d.bemerkung, { linien: d.leer ? 4 : 1 });
  if (!d.leer) b.daten([['Prüfdatum', datum(d.datum)], ['Geprüft von', d.pruefer]]);
  b.unterschrift(null, 'Prüfer/in');
  return b.fertig();
}

function protokoll(dok, e, logo) {
  const d = dok.daten, b = new Blatt(dok, e, logo, 'Prüfprotokoll – Interne Geräteprüfung');
  geraetBlock(b, d.geraet);
  b.abschnitt('Prüfangaben');
  b.daten([['Prüfdatum', datum(d.datum)], ['Geprüft von', `${d.signatur.name} (${d.signatur.nummer})`], ['Grundlage (Prüfliste)', d.listeNummer], ['Prüfplakette', d.plakette ? `angebracht am ${datum(d.plaketteAm)}` : 'nicht angebracht']]);
  b.abschnitt('Sichtprüfung'); b.tabelle(PUNKTE, punktZeilen(d.sicht));
  b.abschnitt('Funktionsprüfung'); b.tabelle(PUNKTE, punktZeilen(d.funktion));
  if (d.bemerkung) { b.abschnitt('Bemerkungen / festgestellte Mängel'); b.text(d.bemerkung); }
  b.platz(26); b.y += 3;
  const gut = d.ergebnis !== 'Nicht bestanden';
  b.pdf.rect(14, b.y, 118, 18, { stroke: gut ? [22, 128, 61] : [185, 28, 28], lw: 0.8 });
  b.pdf.text('Gesamtergebnis', 18, b.y + 5.5, { size: 7.5, color: GRAU });
  b.pdf.text(d.ergebnis.toUpperCase(), 18, b.y + 13.5, { size: 16, bold: true, color: gut ? [22, 128, 61] : [185, 28, 28], maxW: 110 });
  b.pdf.rect(136, b.y, 60, 18, { fill: DUNKEL });
  b.pdf.text('Nächste Prüfung', 166, b.y + 6, { size: 8, color: WEISS, align: 'center' });
  b.pdf.text(d.naechste ? mmjj(d.naechste) : '–', 166, b.y + 14.5, { size: 20, bold: true, color: WEISS, align: 'center' });
  b.y += 20;
  b.unterschrift(d.signatur, 'Prüfer/in');
  return b.fertig();
}

function warndreieck(p, cx, y, br) {
  const h = br * 0.87;
  p.polygon([[cx, y], [cx + br / 2, y + h], [cx - br / 2, y + h]], { fill: [250, 204, 21], stroke: [0, 0, 0], lw: br / 28 });
  p.rect(cx - br * 0.035, y + h * 0.3, br * 0.07, h * 0.4, { fill: [0, 0, 0] });
  p.rect(cx - br * 0.04, y + h * 0.77, br * 0.08, br * 0.08, { fill: [0, 0, 0] });
}

function reparatur(dok, e, logo) {
  const d = dok.daten, g = d.geraet, r = d.reparatur;
  const b = new Blatt(dok, e, logo, `Reparaturbericht ${r.nummer}`);
  const p = b.pdf;
  b.abschnitt('Auftrag');
  b.daten([['Reparaturnummer', r.nummer], ['Status', r.status], ['Gemeldet am', datum(r.gemeldetAm)], ['Gemeldet von', r.gemeldetVon], ['Abgeschlossen am', datum(r.fertigAm)], ['Techniker/in', r.techniker]]);
  geraetBlock(b, g);
  b.platz(17); p.barcode(g.barcode, 14, b.y, 52, 14); b.y += 15;
  b.abschnitt('Fehlerbeschreibung'); b.text(r.fehler, { linien: 1 });
  b.abschnitt('Durchgeführte Arbeiten'); b.text(r.arbeiten, { linien: 3 });
  b.abschnitt('Ersatzteile / Material'); b.text(r.teile, { linien: 1 });
  b.abschnitt('Notizen'); b.text(r.notizen, { linien: 1 });
  b.fotos(d.fotos);
  b.unterschrift(null, 'Techniker/in');

  // Seite: Technikerschild
  b.titel = 'Technikerschild – am Arbeitsplatz aushängen'; b.neu();
  p.text(r.nummer, 105, 66, { size: 40, bold: true, align: 'center' });
  p.text(g.name, 105, 79, { size: 22, bold: true, align: 'center', maxW: 180 });
  p.barcode(g.barcode, 55, 85, 100, 34, { size: 12 });
  b.y = 124;
  b.daten([['Kategorie', g.kategorie], ['Hersteller', g.hersteller], ['Modellnummer', g.modell], ['Seriennummer', g.seriennummer], ['Raum', g.raumText], ['Person', g.personText], ['Gemeldet am', datum(r.gemeldetAm)], ['Techniker/in', r.techniker]]);
  b.abschnitt('Fehlerbeschreibung'); b.text(r.fehler, { linien: 3 });
  b.abschnitt('Arbeitsschritte');
  for (const s of ['Fehler nachvollzogen', 'Gerät spannungsfrei geschaltet', 'Reparatur durchgeführt', 'Funktionsprüfung durchgeführt', 'Gerät zurückgegeben']) {
    b.platz(8); b.kasten(14, b.y + 1, false, 4.5); p.text(s, 22, b.y + 4.6, { size: 11 }); b.y += 8;
  }

  // Seite: Warnschild
  p.addPage();
  p.rect(10, 10, 190, 268, { stroke: [250, 204, 21], lw: 6 });
  warndreieck(p, 105, 30, 110);
  p.text('ACHTUNG', 105, 158, { size: 64, bold: true, align: 'center' });
  p.text('REPARATUR', 105, 180, { size: 48, bold: true, align: 'center' });
  p.text('Gerät nicht benutzen, nicht einschalten', 105, 196, { size: 17, align: 'center' });
  p.text('und nicht entfernen.', 105, 204, { size: 17, align: 'center' });
  p.text(g.name, 105, 219, { size: 18, bold: true, align: 'center', maxW: 170 });
  p.text(`${r.nummer}   ·   ${r.techniker || 'Techniker/in: ________________'}`, 105, 228, { size: 12, align: 'center', maxW: 170 });
  p.barcode(dok.barcode, 72, 236, 66, 24, { size: 9 });
  p.text(dok.nummer, 105, 265, { size: 9, bold: true, align: 'center' });

  if (istHandy(g)) { tasche(p, dok, e, logo); b.ohneFuss = p.pages.length - 1; }
  return b.fertig();
}

// A4 hochkant, in der Mitte falten (Druckseite außen), links und rechts tackern, oben offen.
function tasche(p, dok, e, logo) {
  const d = dok.daten, g = d.geraet, r = d.reparatur;
  p.addPage();
  const rahmen = () => {
    for (const x of [8, 202]) for (const y of [28, 74, 122]) {
      p.line(x, y - 6, x, y + 6, { w: 0.6, color: GRAU, dash: [1.5, 1] });
      p.text('tackern', x, y + 10, { size: 5.5, color: GRAU, align: 'center' });
    }
  };
  // Vorderseite (obere Hälfte)
  rahmen();
  p.text('ÖFFNUNG OBEN – HANDY HIER EINSCHIEBEN', 105, 8, { size: 8, bold: true, align: 'center', color: GRAU });
  if (logo) p.image(logo, 18, 12, 44, 24);
  p.barcode(dok.barcode, 146, 11, 46, 18);
  p.text(dok.nummer, 169, 33, { size: 8, bold: true, align: 'center' });
  p.rect(18, 40, 174, 14, { fill: DUNKEL });
  p.text(`REPARATURTASCHE  ${r.nummer}`, 105, 49.5, { size: 18, bold: true, color: WEISS, align: 'center', maxW: 168 });
  p.text(g.name, 105, 64, { size: 17, bold: true, align: 'center', maxW: 170 });
  p.barcode(g.barcode, 62, 69, 86, 30, { size: 11 });
  const paare = [['Hersteller', g.hersteller], ['Modell', g.modell], ['Seriennummer / IMEI', g.seriennummer], ['Person', g.personText], ['Gemeldet am', datum(r.gemeldetAm)], ['Techniker/in', r.techniker]];
  paare.forEach(([k, v], i) => {
    const x = 18 + (i % 2) * 90, y = 108 + Math.floor(i / 2) * 11;
    p.text(k, x, y, { size: 7, color: GRAU }); p.text(v || '–', x, y + 4.5, { size: 10, bold: true, maxW: 82 });
  });
  p.text(e.firma || '', 105, 143, { size: 8, align: 'center', maxW: 170 });

  // Falzlinie
  p.line(0, 148.5, 210, 148.5, { w: 0.25, color: GRAU, dash: [3, 2] });
  p.text('HIER FALTEN – Druckseite nach außen', 105, 147.2, { size: 6.5, color: GRAU, align: 'center' });

  // Rückseite (untere Hälfte, um 180° gedreht)
  p.rotated180(105, 148.5, () => {
    rahmen();
    p.text(`Rückseite – ${r.nummer}`, 18, 16, { size: 14, bold: true });
    p.text(`${dok.nummer} · Gerät ${g.barcode}`, 192, 16, { size: 8, align: 'right' });
    p.line(18, 20, 192, 20, { w: 0.5 });
    let y = 28;
    const block = (titel, text, max) => {
      p.text(titel, 18, y, { size: 8, bold: true, color: BLAU }); y += 5;
      p.wrap(text || '–', 172, 9.5).slice(0, max).forEach(z => { p.text(z, 18, y, { size: 9.5 }); y += 4.5; });
      y += 3;
    };
    block('FEHLERBESCHREIBUNG', r.fehler, 5);
    block('DURCHGEFÜHRTE ARBEITEN', r.arbeiten, 5);
    block('NOTIZEN', r.notizen, 3);
    y = Math.max(y, 108);
    p.text('BEIGELEGT', 18, y, { size: 8, bold: true, color: BLAU }); y += 4;
    ['Handy', 'Ladekabel', 'Netzteil', 'Hülle', 'SIM-Karte entfernt', 'Speicherkarte entfernt'].forEach((t, i) => {
      const x = 18 + (i % 3) * 58, yy = y + Math.floor(i / 3) * 8;
      p.rect(x, yy, 4, 4, { stroke: DUNKEL }); p.text(t, x + 6, yy + 3.2, { size: 9.5 });
    });
    p.text(HINWEIS, 105, 142, { size: 6.5, bold: true, align: 'center' });
  });
}

// Bogen 3 x 8 Etiketten 70 x 37 mm
export const PLAETZE = 24;
function etiketten(dok, e) {
  const d = dok.daten;
  const p = new PDF();
  let platz = (d.start || 1) - 1;
  d.liste.forEach((it, i) => {
    if (i > 0 && platz === 0) p.addPage();
    const x = (platz % 3) * 70, y = 0.5 + Math.floor(platz / 3) * 37;
    const geraet = it.art === 'geraet';
    p.text(e.firma || 'Firmenname', x + 4, y + 5.6, { size: 8, bold: true, maxW: geraet ? 41 : 62 });
    p.text(e.telefon ? `Tel. ${e.telefon}` : '', x + 4, y + 8.6, { size: 6, maxW: geraet ? 41 : 62 });
    p.text(e.email || '', x + 4, y + 11.2, { size: 6, maxW: geraet ? 41 : 62 });
    if (geraet) {
      p.text(it.name, x + 4, y + 14.8, { size: 8.5, bold: true, maxW: 41 });
      p.barcode(it.barcode, x + 3, y + 15.8, 41, 12.2, { size: 6.5 });
      p.circle(x + 56.5, y + 14, 10, { stroke: [170, 170, 170], lw: 0.15, dash: [0.8, 0.8] });
      p.rect(x + 3, y + 28.6, 64, 5.6, { fill: [0, 0, 0] });
      p.text('KEINE PRÜFUNG GEMÄSS DGUV VORSCHRIFT 3', x + 35, y + 31, { size: 6.2, bold: true, color: WEISS, align: 'center', maxW: 62 });
      p.text('– NUR INTERNE PRÜFUNG.', x + 35, y + 33.5, { size: 6.2, bold: true, color: WEISS, align: 'center', maxW: 62 });
    } else {
      p.text(`Raum ${it.nummer}`, x + 4, y + 17, { size: 12, bold: true, maxW: 30 });
      p.text(it.name, x + 66, y + 17, { size: 11, align: 'right', maxW: 32 });
      p.barcode(it.barcode, x + 9, y + 19, 52, 15, { size: 7 });
    }
    p.text(dok.nummer, x + 68, y + 4, { size: 4.5, color: GRAU, align: 'right' });
    platz = (platz + 1) % PLAETZE;
  });
  if (d.marken) p.pages.forEach(s => { p.cur = s; p.faltmarken(); });
  return p.build();
}

function raumliste(dok, e, logo) {
  const d = dok.daten, b = new Blatt(dok, e, logo, `Raumliste – Raum ${d.raum.nummer} ${d.raum.name}`);
  b.pdf.barcode(d.raum.barcode, 65, b.y, 80, 28, { size: 10 }); b.y += 32;
  b.abschnitt(`Zugeteilte Geräte (${d.geraete.length})`);
  b.tabelle([{ t: 'Gerät', w: 70 }, { t: 'Barcode', w: 36 }, { t: 'Status', w: 30 }, { t: 'Person', w: 28 }, { t: 'Nächste Pr.', w: 18, mitte: true }],
    d.geraete.map(g => [g.name, g.barcode, g.status, g.personText || '–', mmjj(g.naechste)]));
  return b.fertig();
}

function geraeteliste(dok, e, logo) {
  const d = dok.daten, b = new Blatt(dok, e, logo, d.titel || 'Geräteliste');
  b.abschnitt(`${d.geraete.length} Geräte`);
  b.tabelle([{ t: 'Gerät', w: 56 }, { t: 'Barcode', w: 34 }, { t: 'Raum', w: 36 }, { t: 'Status', w: 28 }, { t: 'Nächste Pr.', w: 28, mitte: true }],
    d.geraete.map(g => [g.name, g.barcode, g.raumText || '–', g.status, mmjj(g.naechste)]));
  return b.fertig();
}

function geraeteakte(dok, e, logo) {
  const d = dok.daten, g = d.geraet, b = new Blatt(dok, e, logo, `Geräteakte – ${g.name}`);
  b.pdf.barcode(g.barcode, 14, b.y, 62, 22, { size: 9 }); b.y += 24;
  geraetBlock(b, g);
  b.daten([['Status', g.status], ['Nächste Prüfung', mmjj(g.naechste)], ['Prüfplakette', g.plaketteAm ? `angebracht am ${datum(g.plaketteAm)}` : 'keine'], ['Angelegt', g.anlage ? `${datum(g.anlage.am)} durch ${g.anlage.name}` : '–'], ['Notizen', g.notizen]]);
  b.abschnitt('Prüfhistorie');
  b.tabelle([{ t: 'Datum', w: 28 }, { t: 'Protokoll', w: 40 }, { t: 'Ergebnis', w: 52 }, { t: 'Prüfer/in', w: 62 }], d.pruefungen.map(x => [datum(x.datum), x.nummer, x.ergebnis, x.pruefer]));
  b.abschnitt('Reparaturhistorie');
  b.tabelle([{ t: 'Gemeldet', w: 28 }, { t: 'Nummer', w: 30 }, { t: 'Status', w: 30 }, { t: 'Fehler', w: 94 }], d.reparaturen.map(x => [datum(x.gemeldetAm), x.nummer, x.status, x.fehler]));
  b.fotos(d.fotos);
  return b.fertig();
}

export const TYPEN = {
  pruefliste: { kurz: 'PL', titel: 'Prüfliste', bauen: pruefliste },
  protokoll: { kurz: 'PP', titel: 'Prüfprotokoll', bauen: protokoll },
  reparatur: { kurz: 'RB', titel: 'Reparaturbericht', bauen: reparatur },
  etiketten: { kurz: 'ET', titel: 'Etikettenbogen', bauen: etiketten },
  raumliste: { kurz: 'RL', titel: 'Raumliste', bauen: raumliste },
  geraeteliste: { kurz: 'GL', titel: 'Geräteliste', bauen: geraeteliste },
  geraeteakte: { kurz: 'GA', titel: 'Geräteakte', bauen: geraeteakte }
};

export function erzeuge(dok, einstellungen, logo) {
  return TYPEN[dok.typ].bauen(dok, einstellungen, logo);
}
