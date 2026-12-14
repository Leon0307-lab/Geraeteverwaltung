// Datenschicht: Firebase (Echtbetrieb) oder Demo (nur dieser Browser).
import { firebaseConfig } from '../firebase-config.js';

export const SAMMLUNGEN = ['geraete', 'raeume', 'personen', 'prueflisten', 'protokolle', 'reparaturen', 'dokumente', 'mitarbeiter'];
export const DEMO = new URLSearchParams(location.search).has('demo');
export const KONFIGURIERT = !!firebaseConfig.apiKey;
const mail = nummer => `${nummer.toLowerCase()}@geraete.local`;
const fehler = code => Object.assign(new Error(code), { code });

async function firebaseStore() {
  const V = 'https://www.gstatic.com/firebasejs/10.14.1/';
  const [A, Au, F] = await Promise.all([import(V + 'firebase-app.js'), import(V + 'firebase-auth.js'), import(V + 'firebase-firestore.js')]);
  const app = A.initializeApp(firebaseConfig);
  const auth = Au.getAuth(app);
  const db = F.getFirestore(app);
  await Au.setPersistence(auth, Au.browserSessionPersistence);
  const ref = (c, id) => F.doc(db, c, id);
  let abos = [];
  return {
    async istEingerichtet() { return (await F.getDoc(ref('config', 'setup'))).exists(); },
    onAuth(cb) { Au.onAuthStateChanged(auth, u => cb(u?.uid || null)); },
    async einrichten(nummer, name, pin) {
      let c;
      try { c = await Au.createUserWithEmailAndPassword(auth, mail(nummer), pin); }
      catch (e) {
        if (e.code !== 'auth/email-already-in-use') throw e;
        c = await Au.signInWithEmailAndPassword(auth, mail(nummer), pin);
      }
      const b = F.writeBatch(db);
      b.set(ref('config', 'setup'), { uid: c.user.uid, am: new Date().toISOString() });
      b.set(ref('mitarbeiter', c.user.uid), { nummer, name, rolle: 'admin', aktiv: true });
      await b.commit();
    },
    async anmelden(nummer, pin) { await Au.signInWithEmailAndPassword(auth, mail(nummer), pin); },
    async abmelden() { abos.forEach(f => f()); abos = []; await Au.signOut(auth); },
    async bestaetigePin(pin) {
      await Au.reauthenticateWithCredential(auth.currentUser, Au.EmailAuthProvider.credential(auth.currentUser.email, pin));
      await auth.currentUser.getIdToken(true);
    },
    async aenderePin(alt, neu) { await this.bestaetigePin(alt); await Au.updatePassword(auth.currentUser, neu); },
    async neuerMitarbeiter(nummer, name, rolle, pin) {
      const zweit = A.initializeApp(firebaseConfig, 'anlage-' + Date.now());
      try {
        const a2 = Au.getAuth(zweit);
        await Au.setPersistence(a2, Au.inMemoryPersistence);
        let c;
        try { c = await Au.createUserWithEmailAndPassword(a2, mail(nummer), pin); }
        catch (e) {
          if (e.code !== 'auth/email-already-in-use') throw e;
          c = await Au.signInWithEmailAndPassword(a2, mail(nummer), pin);
        }
        await F.setDoc(ref('mitarbeiter', c.user.uid), { nummer, name, rolle, aktiv: true });
        await Au.signOut(a2);
      } finally { await A.deleteApp(zweit); }
    },
    async mitarbeiter(uid) { const s = await F.getDoc(ref('mitarbeiter', uid)); return s.exists() ? { id: uid, ...s.data() } : null; },
    async abonniere(cb) {
      abos.forEach(f => f()); abos = [];
      const start = [...SAMMLUNGEN, 'config'].map(c => new Promise((ok, nein) => {
        const quelle = c === 'config' ? ref('config', 'einstellungen') : F.collection(db, c);
        abos.push(F.onSnapshot(quelle, s => {
          cb(c, c === 'config' ? (s.data() || {}) : s.docs.map(d => ({ id: d.id, ...d.data() })));
          ok();
        }, nein));
      }));
      await Promise.all(start);
    },
    neueId(c) { return F.doc(F.collection(db, c)).id; },
    async setze(c, id, daten) { await F.setDoc(ref(c, id), daten); },
    async aendere(c, id, daten) { await F.updateDoc(ref(c, id), daten); },
    async loesche(c, id) { await F.deleteDoc(ref(c, id)); },
    async einstellungen(daten) { await F.setDoc(ref('config', 'einstellungen'), daten); },
    async reserviere(code, info) {
      return F.runTransaction(db, async t => {
        const r = ref('nummern', code);
        if ((await t.get(r)).exists()) return false;
        t.set(r, info);
        return true;
      });
    },
    async zaehle(key, start = 1) {
      return F.runTransaction(db, async t => {
        const r = ref('zaehler', key);
        const s = await t.get(r);
        const n = s.exists() ? s.data().n + 1 : start;
        t.set(r, { n });
        return n;
      });
    },
    async fotos(bezug) {
      const s = await F.getDocs(F.query(F.collection(db, 'fotos'), F.where('bezug', '==', bezug)));
      return s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => a.am.localeCompare(b.am));
    }
  };
}

function demoStore() {
  const KEY = 'gv-demo';
  const leer = () => ({ setup: false, konten: {}, config: {}, nummern: {}, zaehler: {}, fotos: [], ...Object.fromEntries(SAMMLUNGEN.map(c => [c, []])) });
  let db;
  try { db = JSON.parse(localStorage.getItem(KEY)) || leer(); } catch { db = leer(); }
  let uid = null, authCb = () => {}, abo = null;
  const pruefeArrays = (v, inArray = false) => {
    if (Array.isArray(v)) { if (inArray) throw new Error('Verschachtelte Arrays sind in Firestore nicht erlaubt.'); v.forEach(x => pruefeArrays(x, true)); }
    else if (v && typeof v === 'object') Object.values(v).forEach(x => pruefeArrays(x));
  };
  const speichern = () => {
    try { localStorage.setItem(KEY, JSON.stringify(db)); } catch { alert('Demo-Speicher voll.'); }
    if (abo) { SAMMLUNGEN.forEach(c => abo(c, structuredClone(db[c]))); abo('config', structuredClone(db.config)); }
  };
  const hash = async s => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))), b => b.toString(16).padStart(2, '0')).join('');
  const konto = async (nummer, name, rolle, pin) => {
    if (db.konten[nummer]) throw fehler('auth/email-already-in-use');
    const id = 'u' + Object.keys(db.konten).length + Date.now();
    db.konten[nummer] = { uid: id, hash: await hash(nummer + pin) };
    db.mitarbeiter.push({ id, nummer, name, rolle, aktiv: true });
    return id;
  };
  const pruefe = async pin => {
    const n = Object.keys(db.konten).find(k => db.konten[k].uid === uid);
    if (!n || db.konten[n].hash !== await hash(n + pin)) throw fehler('auth/invalid-credential');
    return n;
  };
  const anmeldung = id => { uid = id; authCb(uid); };
  return {
    async istEingerichtet() { return db.setup; },
    onAuth(cb) { authCb = cb; cb(uid); },
    async einrichten(nummer, name, pin) { const id = await konto(nummer, name, 'admin', pin); db.setup = true; speichern(); anmeldung(id); },
    async anmelden(nummer, pin) {
      const k = db.konten[nummer];
      if (!k || k.hash !== await hash(nummer + pin)) throw fehler('auth/invalid-credential');
      anmeldung(k.uid);
    },
    async abmelden() { abo = null; anmeldung(null); },
    async bestaetigePin(pin) { await pruefe(pin); },
    async aenderePin(alt, neu) { const n = await pruefe(alt); db.konten[n].hash = await hash(n + neu); speichern(); },
    async neuerMitarbeiter(nummer, name, rolle, pin) { await konto(nummer, name, rolle, pin); speichern(); },
    async mitarbeiter(id) { return structuredClone(db.mitarbeiter.find(m => m.id === id) || null); },
    async abonniere(cb) { abo = cb; speichern(); },
    neueId() { return crypto.randomUUID(); },
    async setze(c, id, daten) {
      pruefeArrays(daten);
      const liste = db[c] || (db[c] = []);
      const i = liste.findIndex(x => x.id === id);
      const neu = { ...structuredClone(daten), id };
      if (i < 0) liste.push(neu); else liste[i] = neu;
      speichern();
    },
    async aendere(c, id, daten) { Object.assign(db[c].find(x => x.id === id), structuredClone(daten)); speichern(); },
    async loesche(c, id) { db[c] = db[c].filter(x => x.id !== id); speichern(); },
    async einstellungen(daten) { db.config = structuredClone(daten); speichern(); },
    async reserviere(code, info) { if (db.nummern[code]) return false; db.nummern[code] = info; speichern(); return true; },
    async zaehle(key, start = 1) { db.zaehler[key] = db.zaehler[key] ? db.zaehler[key] + 1 : start; speichern(); return db.zaehler[key]; },
    async fotos(bezug) { return structuredClone(db.fotos.filter(f => f.bezug === bezug)); }
  };
}

export const erstelleStore = () => (DEMO ? demoStore() : firebaseStore());
