# Geräteverwaltung IT – INTERN

Interne Geräte-, Prüf- und Reparaturverwaltung. Läuft kostenlos auf GitHub Pages und Firebase (Tarif „Spark“).

**Adresse:** https://leon0307-lab.github.io/Geraeteverwaltung/
**Ohne Firebase ausprobieren:** https://leon0307-lab.github.io/Geraeteverwaltung/?demo

> KEINE PRÜFUNG GEMÄSS DGUV VORSCHRIFT 3 – NUR INTERNE PRÜFUNG.

## Einrichtung

### 1. GitHub Pages (einmalig)
Repository → **Settings → Pages** → *Deploy from a branch* → Branch `main`, Ordner `/ (root)` → **Save**.

### 2. Firebase
1. https://console.firebase.google.com → **Projekt hinzufügen** (Analytics nicht nötig, Tarif Spark).
2. **Authentication** → Jetzt starten → Anmeldemethode **E-Mail-Adresse/Passwort** aktivieren.
3. **Authentication → Einstellungen → Autorisierte Domains** → `leon0307-lab.github.io` hinzufügen.
4. **Firestore Database** → Datenbank erstellen → Standort `europe-west3` → **Produktionsmodus**.
5. **Firestore → Regeln**: Inhalt von [`firestore.rules`](firestore.rules) einfügen → **Veröffentlichen**.
6. **Projekteinstellungen → Allgemein → Meine Apps → Web (`</>`)** → App registrieren.
7. Die angezeigten Werte in [`firebase-config.js`](firebase-config.js) eintragen (auf GitHub: Stift-Symbol → *Commit changes*).

Firebase Storage wird **nicht** benötigt.

### 3. Ersteinrichtung
**Direkt nach Schritt 7** die Seite öffnen und den Administrator anlegen. Wer das zuerst macht, wird Administrator.
Danach unter **Einstellungen** Firmenname, Telefon und E-Mail eintragen.

## Ablauf
1. **Räume / Personen** anlegen.
2. **Gerät anlegen** (Mitarbeiternummer, PIN, Unterschrift). Kontaktsensor 1: Barcode `2380684810972` im Feld „Vorhandener Barcode“ eintragen.
3. **Prüfung durchführen** → abhaken → Prüfliste (PDF).
4. **Prüfungen → Protokoll schreiben** → unterschreiben → Prüfprotokoll (PDF), nächste Prüfung als MM/JJ.
5. **Etiketten** → Anzahl und erste freie Position wählen. Drucken mit **100 % / Tatsächliche Größe**.
6. **Defekt melden** → Reparaturpaket: Bericht, Technikerschild, Warnschild; bei Handys zusätzlich die Falttasche.

## Gut zu wissen
- **PIN:** 6 Ziffern. Fünf Zahlen oder weniger lässt Firebase nicht zu.
- **PIN vergessen:** In Firebase unter Authentication den Benutzer `emp-de-xxxx@geraete.local` und in Firestore das Dokument in `mitarbeiter` löschen, dann neu anlegen. Betrifft es den einzigen Administrator, zusätzlich `config/setup` löschen.
- **Fotos** werden verkleinert in Firestore gespeichert.
- **Gratis-Grenzen (Spark):** ca. 1 GiB Daten, 50.000 Lesezugriffe und 20.000 Schreibzugriffe pro Tag.
- **Faltmarken:** DIN 5008 Form B (105 / 148,5 / 210 mm). Beim Etikettenbogen abschaltbar und standardmäßig aus.
- Nach 20 Minuten ohne Eingabe wird automatisch abgemeldet.
- Das Repository ist öffentlich: keine persönlichen Daten in Dateien eintragen. Gerätedaten liegen nur in Firebase.
- Die gezeichnete Unterschrift ist ein interner Nachweis, keine qualifizierte elektronische Signatur.
