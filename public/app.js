import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged, connectAuthEmulator } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, connectFirestoreEmulator, collection, doc, onSnapshot, setDoc, updateDoc, deleteDoc, writeBatch, deleteField, FieldPath, getDocFromServer, getDocsFromServer, terminate, clearIndexedDbPersistence } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js';
import * as C from './calc.js';
import * as K from './lock.js';
import * as G from './agenda.js';
import { orb, ORBS } from './orb.js';
import { rocket, fly } from './rocket.js';
import * as B from './banque.js';
import * as R from './rapproche.js';
import * as V from './mouvements.js';
import * as T from './rattache.js';

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const nf = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });
const nf0 = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
const eur0 = n => nf0.format(n).replace('-', '−');
const eur = n => nf.format(n).replace('-', '−');
const field = n => n == null ? '' : n.toFixed(2).replace('.', ',');
const mName = (m, o = { month: 'long', year: 'numeric' }) => new Date(+m.slice(0, 4), +m.slice(5) - 1, 1).toLocaleDateString('fr-FR', o);
const cap = s => s[0].toUpperCase() + s.slice(1);
const CATS = ['Logement', 'Vie courante', 'Voiture', 'Abonnements', 'Banque', 'Prévoyance', 'Achats', 'Dons', 'Épargne'];
/** Icônes d'action, les mêmes partout : crayon pour modifier, corbeille pour supprimer */
const ACT = { back: 'M8.500 5L4.500 9l4 4M4.500 9H14a5 5 0 010 10H9', skip: 'M6.500 6.500l7 5.500-7 5.500zM17.500 6.500v11', set: 'M4 7.500h8M17 7.500h3M4 16.500h3M12 16.500h8M14.500 5a2.500 2.500 0 100 5 2.500 2.500 0 000-5zM9.500 14a2.500 2.500 0 100 5 2.500 2.500 0 000-5z', card: 'M4 6.500h16v11H4zM4 10.500h16M7 14.500h3', cal: 'M5 6h14v13H5zM5 10h14M9 4v4M15 4v4', star: 'M12 4l2.400 5.100 5.600.700-4.100 3.900 1.100 5.500L12 16.500l-5 2.700 1.100-5.500L4 9.800l5.600-.700z', link: 'M10 14l4-4M8.500 11L6 13.500a3.200 3.200 0 004.500 4.500L13 15.500M11 8.500L13.500 6A3.200 3.200 0 0118 10.500L15.500 13', loop: 'M5 12a7 7 0 0112-5l2 2M19 5v4h-4M19 12a7 7 0 01-12 5l-2-2M5 19v-4h4', bank: 'M4 10l8-5 8 5zM6 10v7M10 10v7M14 10v7M18 10v7M4 19.500h16', pen: 'M5 19l1-4.200L15.800 5a1.900 1.900 0 012.700 0l.5.5a1.900 1.900 0 010 2.700L9.200 18zM14 7l3 3', trash: 'M5 7h14M9.500 7V4.500h5V7M7 7l.8 12.500h8.400L17 7M10.200 10.500v5.500M13.800 10.500v5.500', unlink: 'M10.500 6.500L12 5a4.200 4.200 0 016 6l-1.500 1.500M13.500 17.500L12 19a4.200 4.200 0 01-6-6l1.500-1.500M5 5l14 14', hide: 'M4 12c2-3.600 4.700-5.500 8-5.500s6 1.900 8 5.500c-2 3.600-4.700 5.500-8 5.500S6 15.600 4 12zM12 9.700a2.300 2.300 0 100 4.600 2.300 2.300 0 000-4.600M5 5l14 14' };
const ai = k => `<svg class="ai" viewBox="0 0 24 24" aria-hidden="true"><path d="${ACT[k]}"/></svg>`;
const CHECK = '<i><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 12.5l4.5 4.5L18.5 7.5"/></svg></i>';
// Chaque catégorie garde toujours sa couleur (--c1 à --c8, --c0 = neutre) et son icône
const LOOK = {
  'Rentrées': [6, 'M12 4v11M7.500 10.500L12 15l4.500-4.500M5 19.500h14'],
  'Logement': [1, 'M4 11l8-7 8 7M6 9.5V20h12V9.5M10 20v-6h4v6'], 'Vie courante': [2, 'M4 5h2l2.2 10.5h9.3L20 8H7M9.5 19.5h.01M16.5 19.5h.01'],
  'Voiture': [3, 'M4 16v-4l2-6h12l2 6v4zM4 12h16M7 16v2.5M17 16v2.5M7.5 14h.01M16.5 14h.01'], 'Abonnements': [4, 'M4 6h16v10H4zM9 20h6M12 16v4'],
  'Banque': [5, 'M4 10l8-5 8 5zM6 10v7M10 10v7M14 10v7M18 10v7M4 19.5h16'], 'Prévoyance': [6, 'M12 4l7 2.5v5c0 4.500-3 7-7 8.500-4-1.500-7-4-7-8.500v-5z'],
  'Achats': [7, 'M5.500 8h13l1 12h-15zM9 10V7a3 3 0 016 0v3'], 'Épargne': [8, 'M5 9c0-1.700 3.100-3 7-3s7 1.300 7 3-3.100 3-7 3-7-1.300-7-3zM5 9v6c0 1.700 3.100 3 7 3s7-1.300 7-3V9M5 12c0 1.700 3.100 3 7 3s7-1.300 7-3'],
  'Dons': [0, 'M12 19.500S4.500 15 4.500 9.500A3.800 3.800 0 0112 8a3.800 3.800 0 017.500 1.500C19.500 15 12 19.500 12 19.500z'],
};
Object.assign(LOOK, {
  'Virement': [0, 'M5 8h13l-3-3M19 16H6l3 3'],
  'Loisirs': [1, 'M4 8h16v3a1.500 1.500 0 000 3v3H4v-3a1.500 1.500 0 000-3zM14 8v9'], 'Shopping': [2, 'M9 5l3 2 3-2 5 3-2 4-2-1v8H8v-8l-2 1-2-4z'],
  'Essence': [3, 'M5 20V6a2 2 0 012-2h5a2 2 0 012 2v14M4 20h11M7.500 8h4v3h-4zM14 11h2a1.500 1.500 0 011.500 1.500V16a1.500 1.500 0 003 0V9l-3-3'], 'Cadeaux': [4, 'M4 9h16v4H4zM5.500 13v7h13v-7M12 9v11M12 9C8 9 7.500 4.500 10 4.500S12 9 12 9s-.500-4.500 2-4.500S16 9 12 9z'],
  'Santé': [5, 'M9.500 4.500h5v5h5v5h-5v5h-5v-5h-5v-5h5z'], 'Courses': [6, 'M4 9h16l-1.500 10h-13zM8 9l3-5M16 9l-3-5M9.500 13v2.500M14.500 13v2.500'],
  'Restos': [7, 'M7 4v6a2 2 0 002 2 2 2 0 002-2V4M9 4v16M16.500 20v-7M16.500 13c-2 0-2.500-2-2.500-4.500S15 4 16.500 4z'], 'Autre': [0, 'M6 12h.01M12 12h.01M18 12h.01'], 'À catégoriser': [0, 'M9 9.500a3 3 0 114.500 2.600c-1 .6-1.500 1.200-1.500 2.400M12 18h.01'],
});
const CONSO = ['Courses', 'Restos', 'Essence', 'Loisirs', 'Shopping', 'Santé', 'Cadeaux', 'Autre'];
/** Couleurs des catégories ajoutées à la main, différentes de celles de l'appli : chacune garde celle tirée de son nom */
const MORE = ['#7f9a35', '#b5533f', '#5b80a3', '#9a6f4e', '#4f9d57', '#8f6bb0', '#c2843f'];
const look = c => LOOK[c] ?? [[...String(c)].reduce((n, x) => (n * 31 + x.codePointAt(0)) % MORE.length, 3) + 9, 'M12 4.500l7.500 7.500-7.500 7.500L4.500 12z'];
const color = c => MORE[look(c)[0] - 9] ?? `var(--c${look(c)[0]})`;
const icon = (c, p) => `<span class="ic ${p == null ? '' : 'prog'}" style="--k:${color(c)};--p:${p ?? 0}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${look(c)[1]}"/></svg></span>`;

/** Anneau : parts = [{v, color, key?, label?}] ; center = HTML au milieu */
const ico = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
function ring(parts, center = '', w = 9, cls = '') {
  const r = 50 - w / 2, L = 2 * Math.PI * r, tot = parts.reduce((s, p) => s + p.v, 0), live = parts.filter(p => p.v > 0), gap = live.length > 1 ? 1.6 : 0; let at = 0;
  const orbit = cls === 'big' ? '<g class="orb"><circle cx="50" cy="50" r="57" class="path"/><circle cx="107" cy="50" r="2.1" fill="#f58abb"/></g><g class="orb slow"><circle cx="50" cy="50" r="64" class="path"/><circle cx="50" cy="-14" r="1.3" fill="#cbb6ff"/><circle cx="4.700" cy="95.300" r=".8" fill="#fff"/></g>' : '';
  return `<div class="ring ${cls}"><svg viewBox="0 0 100 100" aria-hidden="true">${orbit}<circle cx="50" cy="50" r="${r}" stroke="var(--track)" stroke-width="${w}"/>${live.map(p => {
    const len = p.v / tot * L, a = at; at += len;
    return `<circle cx="50" cy="50" r="${r}" stroke="${p.color}" stroke-width="${w}" stroke-dasharray="${Math.max(len - gap, .7)} ${L}" stroke-dashoffset="${-a - gap / 2}" ${p.key ? `class="slice" data-a="slice" data-key="${esc(p.key)}" data-v="${p.v}"` : ''}/>`;
  }).join('')}</svg><div class="mid">${center}</div></div>`;
}

let db, auth, fbApp, bank = {}, bankTx = [], bankCfg = {}, S = { items: [], months: {}, conso: {}, config: {} }, loaded = {}, unsubs = [];
let cur = null, stat = { a: null, b: null, done: false, cat: '' }, sel = {}, hist = { a: null, b: null };

/* ---------- Connexion ---------- */
const gate = (msg, login) => { $('#gate').hidden = false; $('#lock').hidden = true; $('#app').hidden = true; $('#gateMsg').textContent = msg; $('#login').hidden = !login; };
let refused = false;
try {
  const cfg = await fetch('/__/firebase/init.json').then(r => { if (!r.ok) throw 0; return r.json(); });
  const app = fbApp = initializeApp(cfg);
  auth = getAuth(app); auth.languageCode = 'fr';
  db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
  if (location.hostname === 'localhost') { connectAuthEmulator(auth, 'http://localhost:9099', { disableWarnings: true }); connectFirestoreEmulator(db, 'localhost', 8080); }
  onAuthStateChanged(auth, u => {
    unsubs.forEach(f => f()); unsubs = []; loaded = {}; bank = {}; bankTx = []; bankCfg = {}; open = false;
    if (!u) { gate(refused ? 'Ce compte Google n’a pas accès à cette application. Choisis un autre compte.' : 'Application privée. Connecte-toi avec le compte Google autorisé.', true); return; }
    refused = false; gate('Ouverture de tes comptes…', false); listen();
  });
} catch { gate('L’application n’arrive pas à joindre Firebase. Vérifie ta connexion, puis recharge la page.', false); }

$('#login').onclick = async () => {
  const p = new GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' });
  try { await signInWithPopup(auth, p); }
  catch (e) { if (!/popup-closed|cancelled/.test(e.code)) $('#gateMsg').textContent = e.code === 'auth/popup-blocked' ? 'Le navigateur a bloqué la fenêtre Google. Autorise les fenêtres surgissantes, puis réessaie.' : `Connexion impossible (${e.code}).`; }
};
const logout = async () => {
  // Efface aussi la copie locale, pour ne rien laisser sur un appareil partagé
  unsubs.forEach(f => f()); unsubs = [];
  await pushOff(); await notifyOff(); await signOut(auth);
  try { await terminate(db); await clearIndexedDbPersistence(db); } catch { /* un autre onglet est ouvert */ }
  location.reload();
};

/* ---------- Verrou ---------- */
let open = false, stage = '';
const saveLock = lock => guard(setDoc(doc(db, 'config', 'main'), { lock }, { merge: true }));
/** Endroit de la page à retrouver après le code */
let lockY = 0;
const showLock = o => { if (!$('#app').hidden) lockY = heldAt ?? scrollY; $('#gate').hidden = $('#app').hidden = $('#toast').hidden = true; if ($('#dlg').open) $('#dlg').close(); $('#lock').hidden = false; K.pad($('#lock'), o); };
function unlock() { open = true; stage = ''; $('#lock').hidden = true; $('#lock').innerHTML = ''; if (loaded.i) { $('#app').hidden = false; render(); scrollTo({ top: lockY, behavior: 'instant' }); } else { gate('Ouverture de tes comptes…', false); listenData(); } }
/** Appelé à chaque lecture de la configuration, tant que l'appli est fermée */
function lockGate() {
  if (open || stage === 'new') return;
  if (S.config.lock) { if (stage === 'ask') return; const pass = K.passOk(kept, S.config.lock); kept = null; if (pass) unlock(); else askPin(); } else if (Date.now() > (K.store.get('pinLater') ?? 0)) { if (stage !== 'new') newPin(unlock, true); } else unlock();
}
function askPin() {
  stage = 'ask'; const bio = K.bioOn(S.config.lock);
  showLock({ title: 'Ton code', len: K.size(S.config.lock), text: `Entre tes ${K.size(S.config.lock)} chiffres`, bio, extra: '<button data-p="lost" class="link">Code oublié</button>',
    onPin: async v => { if (K.wait()) return ''; if (await K.check(v, S.config.lock)) { if (S.config.lock.resetAt) saveLock({ resetAt: deleteField() }); unlock(); return null; } return 'Ce n’est pas le bon code.'; },
    actions: { timed: true, bio: async msg => { if (await K.bioAsk()) unlock(); else msg.textContent = 'Non reconnu. Entre ton code.'; }, lost: lostPin } });
}
/** Code oublié : 24 h de délai, pour qu'un téléphone emprunté ne suffise pas à le remplacer */
function lostPin(msg) {
  const at = S.config.lock.resetAt;
  if (!at) { if (msg.dataset.sure) { saveLock({ resetAt: Date.now() + 864e5 }); msg.textContent = 'C’est noté. Reviens dans 24 h pour choisir un nouveau code. Si tu le retrouves avant, la demande s’annule.'; } else { msg.dataset.sure = 1; msg.textContent = 'Tu pourras choisir un nouveau code après 24 h d’attente. Touche encore « Code oublié » pour confirmer.'; } }
  else if (Date.now() < at) msg.textContent = `Nouveau code possible à partir du ${new Date(at).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}.`;
  else newPin(unlock);
}
function newPin(done, skip) {
  stage = 'new'; let first = '';
  const ask = (title, text) => showLock({ title, text, extra: skip ? '<button data-p="later" class="link">Plus tard</button>' : '',
    onPin: async v => {
      if (!first) { if (/^(\d{1,3})\1+$/.test(v) || '01234567890'.includes(v) || '9876543210'.includes(v)) return 'Trop facile à deviner. Choisis-en un autre.'; first = v; ask('Confirme ton code', 'Entre-le une seconde fois'); return null; }
      if (v !== first) { first = ''; ask('Choisis ton code', 'Les deux codes étaient différents. Recommence.'); return null; }
      const lock = await K.makeLock(v); S.config = { ...S.config, lock }; guard(setDoc(doc(db, 'config', 'main'), { lock: { ...lock, resetAt: deleteField() } }, { merge: true })); K.store.set('pinTries', null);
      if (await K.bioReady()) offerBio(lock, done); else done(); return null;
    }, actions: { later: () => { K.store.set('pinLater', Date.now() + 30 * 864e5); done(); } } });
  ask('Choisis ton code', `${K.LEN} chiffres, demandés à chaque ouverture`);
}
function offerBio(lock, done) {
  $('#lock').innerHTML = '<div class="pin"><h1>Plus rapide</h1><p id="pinMsg" role="status">Ouvre l’appli avec Face ID ou ton empreinte. Ton code reste valable.</p><div class="pinx"><button data-p="yes">Activer</button><button data-p="no" class="link">Non merci</button></div></div>';
  $('#lock').onkey = null;
  $('#lock').onclick = async e => { const p = e.target.closest('button')?.dataset.p; if (p === 'no') done(); if (p === 'yes') { try { await K.bioAdd(lock); done(); } catch { $('#pinMsg').textContent = 'L’activation n’a pas abouti. Tu peux réessayer ou continuer avec le code.'; } } };
}
/** Redemande le code actuel avant un réglage sensible */
function confirmPin(then) {
  showLock({ title: 'Ton code actuel', len: K.size(S.config.lock), text: 'Pour confirmer que c’est bien toi', extra: '<button data-p="no" class="link">Annuler</button>', onPin: async v => { if (K.wait()) return ''; if (await K.check(v, S.config.lock)) { then(); return null; } return 'Ce n’est pas le bon code.'; }, actions: { timed: true, no: unlock } });
}
document.addEventListener('keydown', e => { if (!$('#lock').hidden && !e.ctrlKey && !e.metaKey) $('#lock').onkey?.(e); });
/** Sans activité, l'appli se verrouille, qu'elle soit à l'écran ou en arrière-plan */
let seen = Date.now();
const idle = () => { if (S.config.lock && open && Date.now() - seen >= K.IDLE) { open = false; askPin(); } };
for (const t of ['pointerdown', 'pointermove', 'touchmove', 'wheel', 'keydown', 'input']) addEventListener(t, () => { idle(); seen = Date.now(); }, { capture: true, passive: true });
setInterval(idle, 5000);
document.addEventListener('visibilitychange', () => { document.body.classList.toggle('veil', document.hidden && !!S.config.lock && open); if (!document.hidden) idle(); });
// Actualiser la page ne redemande pas le code. Une appli fermée puis rouverte n'est pas une actualisation : le code revient.
let kept = K.takePass();
addEventListener('pagehide', () => { if (open && S.config.lock) K.keepPass(S.config.lock, seen); });

function listen() {
  unsubs = [onSnapshot(doc(db, 'config', 'main'), { includeMetadataChanges: true }, s => { if (!s.exists() && s.metadata.fromCache) return; S.config = s.data() ?? {}; loaded.c = true; if (open) got(); else lockGate(); }, fail)];
}
const fail = e => {
  if (e.code === 'permission-denied') { refused = true; signOut(auth); }
  else gate(`Impossible de lire tes données (${e.code}). Recharge la page.`, false);
};
const got = k => { if (k) loaded[k] = true; if (open && loaded.i && loaded.m && loaded.c && loaded.x) { $('#gate').hidden = true; if ($('#lock').hidden) $('#app').hidden = false; render(); if (dlg.open && $('#rvPage')) reviewDlg(); autoSoon(); } };
const bankShow = () => { autoSoon(); render(); if (dlg.open && $('#bkPage') && !form.contains(document.activeElement?.closest('[data-pot]'))) setDlg('bank'); if (dlg.open && $('#rvPage')) reviewDlg(); };
function listenData() {
  // Un résultat vide venu du cache ne prouve pas que la base est vide : on attend le serveur.
  const fresh = s => !(s.metadata.fromCache && s.empty);
  unsubs.push(
    onSnapshot(collection(db, 'items'), { includeMetadataChanges: true }, s => { if (!fresh(s) && !loaded.i) return; S.items = s.docs.map(d => C.recat({ ...d.data(), id: d.id }, 'cat')).sort((a, b) => a.order - b.order); got('i'); }, fail),
    onSnapshot(collection(db, 'months'), s => { S.months = Object.fromEntries(s.docs.map(d => [d.id, d.data()])); got('m'); }, fail),
    onSnapshot(collection(db, 'conso'), s => { S.conso = Object.fromEntries(s.docs.map(d => [d.id, C.recatAll(d.data(), 'e')])); got('x'); }, fail),
    // La liaison bancaire est facultative : une erreur ici ne ferme pas l'appli
    onSnapshot(collection(db, 'bank'), s => { bank = Object.fromEntries(s.docs.map(d => [d.id, d.data()])); if (open && loaded.i) { bankShow(); } }, e => console.warn(e)),
    onSnapshot(collection(db, 'bankTx'), s => { bankTx = s.docs.flatMap(d => Object.entries(d.data().t ?? {}).map(([id, t]) => ({ id, ...t, ...(t.k && { k: C.recat(t.k) }) }))); loaded.t = true; if (open && loaded.i) bankShow(); }, e => console.warn(e)),
    onSnapshot(doc(db, 'config', 'bank'), s => { bankCfg = C.recatAll(s.data() ?? {}, 'rules'); loaded.g = true; if (open && loaded.i) bankShow(); }, e => console.warn(e)),
  );
  bankBack();
}

/* ---------- Écritures ---------- */
const guard = p => p.catch(e => toast(`Non enregistré (${e.code ?? e.message}).`));
const saveMonth = (m, data) => guard(setDoc(doc(db, 'months', m), data, { merge: true }));
const saveConso = (m, e) => guard(setDoc(doc(db, 'conso', m), { e }, { merge: true }));
const newId = () => doc(collection(db, 'items')).id;
const saveItem = (id, data) => guard(setDoc(doc(db, 'items', id), data));
const patchItem = (id, data) => guard(updateDoc(doc(db, 'items', id), data));
const stamp = (extra = {}) => ({ at: Date.now(), ...extra });

let tt;
function toast(msg, undo) {
  const inside = $('#dlg').open && $('#setMsg'); if (inside) { inside.textContent = msg; return; }
  const t = $('#toast'); t.textContent = msg; t.hidden = false;
  if (undo) { const b = document.createElement('button'); b.className = 'link'; b.textContent = 'Annuler'; b.onclick = () => { t.hidden = true; undo(); }; t.append(b); } else t.append(' ');
  clearTimeout(tt); tt = setTimeout(() => t.hidden = true, 7000);
}

/* ---------- Installation sur l'appareil ---------- */
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isMobile = isIOS || /Android/.test(navigator.userAgent);
let installed = false;
const canInstall = () => !installed && !standalone() && (window.installEvt || isMobile);
const later = { get: () => { try { return +localStorage.installLater || 0; } catch { return 0; } }, set: () => { try { localStorage.installLater = Date.now() + 30 * 864e5; } catch { /* stockage bloqué */ } } };
const redraw = () => { if (!$('#app').hidden) render(); };
addEventListener('installable', redraw);
addEventListener('appinstalled', () => { installed = true; window.installEvt = null; redraw(); });
const installCard = () => canInstall() && Date.now() > later.get() ? `<div class="inst"><img src="icon.svg?v=2" alt="" width="48" height="48"><div><strong>Installe Mooty Money</strong><p class="note">Une icône sur ton écran d’accueil, et l’appli en plein écran.</p></div><div class="btns"><button data-a="install" class="pink">Installer</button><button data-a="later" class="link">Plus tard</button></div></div>` : '';
async function install() {
  const e = window.installEvt;
  if (e) { window.installEvt = null; e.prompt(); const { outcome } = await e.userChoice; if (outcome === 'accepted') installed = true; else later.set(); return redraw(); }
  const steps = isIOS
    ? ['Touche le bouton Partager du navigateur (un carré avec une flèche vers le haut).', 'Choisis « Sur l’écran d’accueil ». S’il n’apparaît pas, fais défiler la liste.', 'Touche « Ajouter ».']
    : ['Ouvre le menu de ton navigateur.', 'Choisis « Installer l’application » ou « Ajouter à l’écran d’accueil ».', 'Confirme.'];
  openDlg(`<h2 tabindex="-1" autofocus>Installer Mooty Money</h2><ol>${steps.map(t => `<li>${t}</li>`).join('')}</ol><p class="note">À la première ouverture, reconnecte-toi avec Google.</p><div class="act"><button class="pink">Compris</button></div>`, () => { later.set(); redraw(); });
}

/* ---------- Affichage ---------- */
const salary = () => S.items.find(i => i.kind === 'salary');
function startMonth() {
  const now = C.nowMonth(), first = C.firstMonth(S, now), n = now < first ? first : now, nx = C.add(n, 1), s = salary();
  return s && S.months[nx]?.done?.[s.id] ? nx : n;
}
// #defis : ancienne adresse de l'épargne, encore utilisée par les notifications
const tab = () => ({ '#conso': 'conso', '#mouvements': 'mouvements', '#epargne': 'epargne', '#defis': 'epargne', '#stats': 'stats', '#historique': 'historique' })[location.hash] ?? 'mois';
let before = 'mois', here = tab();
addEventListener('hashchange', () => { if (tab() !== here) { before = here; here = tab(); } render(); scrollTo(0, 0); });

/** Sections de l'accueil : fermées par défaut, l'appareil retient celles qu'on ouvre ('*' = toutes) */
let opened = new Set((K.store.get('open') ?? []).map(k => k === 'm:Crédits' ? 'm:Banque' : k));
const isOpen = k => opened.has('*') || opened.has(k);
document.addEventListener('toggle', e => {
  if (!e.target.dataset?.k?.startsWith('m:')) return;
  const all = [...document.querySelectorAll('details[data-k^="m:"]')], here = new Set(all.map(d => d.dataset.k));
  opened = new Set([...[...opened].filter(k => k !== '*' && !here.has(k)), ...all.filter(d => d.open).map(d => d.dataset.k)]); K.store.set('open', [...opened]);
  const b = $('#allBtn'); if (b) b.textContent = all.some(d => d.open) ? 'Tout fermer' : 'Tout ouvrir';
}, true);

const MOOD = { unknown: 'Mois', good: 'Tranquille', warn: 'Serré', bad: 'Mal barré' };
const whole = n => (n < 0 ? '−' : '+') + eur0(Math.abs(n)).replace(/[−-]/, '');
/** Bouton central : couleur du solde actuel du compte courant, et un point s'il reste des opérations à vérifier */
const coreState = () => C.current(S, startMonth(), lead('courant')?.bal);
let coreKey = '';
function core() {
  const h = coreState(), p = C.margin(h, h.lim), n = finds().list.length, kind = S.config.set?.btn ?? 'anneau', a = $('#core'), k = `${kind}${h.state}${p.toFixed(3)}`;
  a.dataset.s = h.state; a.setAttribute('aria-label', `Mouvements${h.state === 'unknown' ? '' : `. Compte courant : ${MOOD[h.state].toLowerCase()}, ${whole(h.end)} actuellement`}${n ? `. ${plural(n, 'opération', 'opérations')} à vérifier` : ''}`); a.classList.toggle('dot', n > 0);
  if (k !== coreKey) { coreKey = k; a.querySelector('span').innerHTML = orb(kind, h.state, p); }
}
// Toucher la rubrique déjà ouverte ramène en haut, au mois en cours
document.querySelector('nav').addEventListener('click', e => { const a = e.target.closest('a'); if (a && a.hash === '#' + tab() && S.items.length) { cur = startMonth(); render(); scrollTo({ top: 0, behavior: 'smooth' }); } });

let lastStars = null, lastView = '';
function render() {
  if (turning) return; found = null; S.live = null; S.live = Object.keys(bank).length ? liveNow() : null;
  if (!S.items.length) { $('#main').innerHTML = welcome(); return; }
  // Seul Conso remonte avant le premier mois : ailleurs, on revient au mois en cours
  if (cur == null || cur < lowOf(tab())) cur = startMonth();
  core(); fillBox();
  const [n] = doneCount(cur); if (lastStars?.m === cur && n > lastStars.n && lastStars.k === S.items.length) burst(); lastStars = { m: cur, n, k: S.items.length };
  document.querySelectorAll('nav a').forEach(a => a.hash === '#' + tab() ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  const seen = new Map([...document.querySelectorAll('details[data-k]')].map(d => [d.dataset.k, d.open])), f = document.activeElement?.id, y = scrollY;
  $('#main').innerHTML = { mois: monthPage, conso: consoPage, mouvements: movePage, epargne: gamePage, stats: statsPage, historique: histPage }[tab()]();
  document.querySelectorAll('details[data-k]').forEach(d => d.open = d.dataset.k.startsWith('m:') ? isOpen(d.dataset.k) : seen.get(d.dataset.k) ?? false);
  // Les sections sont rouvertes avant toute mesure : sinon la page, un instant plus courte, remonterait
  if (heldAt == null && scrollY !== y) scrollTo({ top: y, behavior: 'instant' });
  const sky = $('#space'); if (sky) fly(sky, C.level(C.game(S).total).k);
  if ($('#allBtn')) $('#allBtn').textContent = document.querySelector('details[data-k^="m:"][open]') ? 'Tout fermer' : 'Tout ouvrir';
  const view = tab() + cur; if (view !== lastView) { lastView = view; $('#main').classList.remove('enter'); void $('#main').offsetWidth; $('#main').classList.add('enter'); clearTimeout(render.t); render.t = setTimeout(() => $('#main').classList.remove('enter'), 900); }
  document.querySelectorAll('.pie').forEach(p => center(p, sel[p.id]));
  if (f && !$('#dlg').open) document.getElementById(f)?.focus({ preventScroll: true });
}

const welcome = () => `<div class="pad page"><div class="empty"><h2>Bienvenue</h2>
  <p>Importe ton fichier <strong>mes-donnees.json</strong> pour retrouver tes dépenses fixes déjà saisies.</p>
  <label>Fichier de données<br><input type="file" id="imp" accept=".json,application/json"></label>
  <button data-a="blank">Commencer sans fichier</button><button class="link" data-a="logout">Déconnexion</button></div></div>`;

function grouped(lines) { // une ligne par dépense, ou par groupe pointé ensemble
  const g = new Map();
  for (const l of lines) { const k = l.item.group || l.item.id; (g.get(k) ?? g.set(k, []).get(k)).push(l); }
  return [...g.values()].map(ls => ({ ls, name: ls.length > 1 ? ls[0].item.group : C.lineName(ls[0]), amount: C.r2(ls.reduce((s, l) => s + (l.item.dir === 'in' ? l.amount : C.net(l)), 0)), when: ls.map(l => C.habit(S, l.item, cur)).filter(Boolean).sort((a, b) => a.date < b.date ? -1 : 1)[0] }));
}
const more = (i) => `<button class="more" data-a="edit" data-id="${esc(i.id)}" aria-label="Modifier ${esc(i.name)}">${ai('pen')}</button>`;
const OVER = '<span class="over">en excès</span>';
/** Ce qu'une ligne pointée doit à un remboursement, en clair */
const backText = l => !l.back ? '' : l.item.dir === 'in' ? (l.net ? `dont ${eur(l.back)} de remboursement` : 'remboursement, déjà déduit de la dépense') : `${eur(l.back)} remboursés sur ${eur(l.amount)}`;
function row(g, last) {
  const l = g.ls[0], many = g.ls.length > 1, done = g.ls.every(x => x.done), ids = g.ls.map(x => x.item.id).join(' ');
  const bits = [], ex = g.ls.every(C.inExcess);
  if (!many && l.nth) bits.push(`mensualité ${l.nth} sur ${l.item.count}`);
  if (done) { bits.push(`pointé le ${new Date(l.done.at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}`); if (l.item.kind === 'savings') bits.push(`livret ${eur(l.done.livret)}, tirelire ${eur(l.done.tirelire)}`); }
  if (!many && l.back) bits.push(backText(l));
  if (g.ls.some(x => C.awaited(x) && (!x.done || S.live?.wait?.[`${cur}|${x.item.id}`]))) bits.push(done ? 'pas encore vue à la banque, non comptée en fin de mois' : 'comptée en fin de mois une fois reçue');
  if (!done && g.when) bits.push(`${g.when.sure ? 'prévu le' : 'vers le'} ${dayName(g.when.date, g.when.date.startsWith(cur) ? { day: 'numeric' } : { day: 'numeric', month: 'long' })}`);
  return `<div class="row ${last ? 'last' : ''} ${l.item.dir === 'in' ? 'plus' : ''}"><button class="tick ${done ? 'done' : ''} ${ex ? 'ex' : ''}" id="t-${esc(l.item.id)}" data-a="${done ? 'untick' : 'tick'}" data-id="${esc(ids)}" aria-label="${done ? 'Dépointer' : 'Pointer'} ${esc(g.name)}">${CHECK}</button>
  <div><strong>${esc(g.name)}</strong>${ex || bits.length ? `<small>${[ex && OVER, bits.length && esc(bits.join(' · '))].filter(Boolean).join(' · ')}</small>` : ''}</div><span class="num ${ex ? 'over' : ''}">${l.item.dir === 'in' ? '+ ' : ''}${eur(g.amount)}</span>${many ? '<span></span>' : more(l.item)}
  ${many ? g.ls.map(x => `<div class="sub"><span>${esc(C.lineName(x))}${x.nth ? ` · ${x.nth}/${x.item.count}` : ''}${!ex && C.inExcess(x) ? ` · ${OVER}` : ''}${x.back ? ` · ${esc(backText(x))}` : ''}</span><span>${eur(x.item.dir === 'in' ? x.amount : C.net(x))}</span>${more(x.item)}</div>`).join('') : ''}</div>`;
}

/** Annonces : ce qui arrive dans les 7 jours, ce qui tarde, et si le compte suffira */
function soonCard() {
  if (cur !== startMonth() || S.config.set?.soon === false) return '';
  const u = C.upcoming(S), all = [...u.late, ...u.soon];
  if (!all.length) return S.items.some(i => C.habit(S, i, C.add(cur, 1))) ? '' : '<p class="note learn">L’appli retient le jour où tu pointes chaque paiement. Dès le mois suivant, elle te les annonce ici une semaine à l’avance.</p>';
  const g = new Map(); for (const e of all) { const k = `${e.date}|${e.item.group || e.item.id}`; const x = g.get(k) ?? g.set(k, { ...e, name: e.item.group || e.item.name, amount: 0 }).get(k); x.amount = C.r2(x.amount + e.amount); }
  const say = n => n < -1 ? `attendu il y a ${-n} jours` : n === -1 ? 'attendu hier' : n === 0 ? 'aujourd’hui' : n === 1 ? 'demain' : `dans ${n} jours`;
  const f = [...g.values()].find(e => e.n >= 0) ?? [...g.values()][0], late = [...g.values()].filter(e => e.n < 0).length, rest = g.size - 1;
  return `<section class="card fold soon"><details data-k="m:soon"><summary><span class="day"><b>${+f.date.slice(8)}</b>${esc(dayName(f.date, { month: 'short' }))}</span><h3>${esc(f.name)} ${say(f.n)}<small>${late && f.n >= 0 ? `${late} en retard, ` : ''}${rest ? `${g.size} paiements, ` : ''}${eur(u.total)} d’ici ${span7()} jours</small></h3>${CHEV}</summary>
    ${[...g.values()].map(e => `<div class="up ${e.n < 0 ? 'late' : ''}"><span class="day"><b>${+e.date.slice(8)}</b>${esc(dayName(e.date, { month: 'short' }))}</span><div>${esc(e.name)}<small>${say(e.n)}${e.sure ? '' : ', à peu près'}${C.isSub(e.item) ? ' · compte conso' : ''}</small></div><span class="num">${e.item.dir === 'in' ? '+ ' : ''}${eur(e.amount)}</span></div>`).join('')}</details>${u.short ? `<p class="alert">Il manquera ${eur(u.short)} sur ton compte pour couvrir ces paiements${S.config.set?.od ? ', même avec ton découvert' : ''}.</p>` : ''}</section>`;
}

const GEAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.600"/><circle cx="8" cy="17" r="2.600"/></svg>';
const CHEV = '<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10l5 5 5-5"/></svg>';
const sky = k => `<svg class="sky" viewBox="0 0 400 48" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${[[150, 9], [205, 38], [238, 13], [96, 41], [262, 33], [338, 40], [28, 6], [372, 10]].map(([x, y], i) => `<circle cx="${(x + k * 61) % 396 + 2}" cy="${y}" r="${i % 3 ? .8 : 1.4}" opacity="${i % 2 ? .55 : .9}"/>`).join('')}</svg>`;
/** Section repliable : nom, reste, barre et pourcentage. Finie, elle devient une fine ligne de nuit étoilée. */
let ended = null;
function fold(key, ic, title, p, text, body, k) {
  const over = p.over ?? 0, ov = over ? `<small class="over">${over === p.tot ? '' : `${p.full ? '' : 'dont '}${eur(over)} `}en excès</small>` : '', pc = p.pct == null ? '' : `${p.pct} %`;
  if (p.full) return `<article class="card fold full ${over ? 'red' : ''} ${key === 'in' ? 'plus' : ''} ${ended?.fresh.has(key) ? 'new' : ''}"><details data-k="m:${esc(key)}"><summary>${sky(title.length + title.charCodeAt(0))}${ic}<h3>${esc(title)}${ov}</h3><span class="num">${eur(p.tot)}</span>${over ? `<span class="pc num">${pc}</span>` : `<span role="img" aria-label="${text.split(',')[0]}">${star(true)}</span>`}${CHEV}</summary>${body}</details></article>`;
  return `<article class="card fold ${key === 'in' ? 'plus' : ''}"><details data-k="m:${esc(key)}"><summary>${ic}<h3>${esc(title)}<small>${text}</small>${ov}</h3><span class="pc num ${over ? 'over' : ''}">${pc}</span>${CHEV}<span class="pbar" role="img" aria-label="${esc(title)} : ${pc ? `${pc} passé` : 'en excès'}" style="--k:${over ? 'var(--over)' : k}"><i style="width:${Math.min(100, p.pct ?? 100)}%"></i></span></summary>${body}</details></article>`;
}
const byDate = (x, y) => (x.when?.date ?? '9') < (y.when?.date ?? '9') ? -1 : (x.when?.date ?? '9') > (y.when?.date ?? '9') ? 1 : 0;
/** Lignes d'une section : à passer d'abord, déjà passées ensuite */
const rows = ls => [...grouped(ls.filter(l => !l.done)).sort(byDate), ...grouped(ls.filter(l => l.done)).sort((x, y) => y.ls[0].done.at - x.ls[0].done.at)].map(g => row(g)).join('');

function moodCard(v) {
  const h = C.health(S, cur), t = { opening: 'Saisis le solde de ton compte pour savoir où tu en es.', end: `${h.lim?.od ? (h.state === 'bad' && -h.end > h.lim.od ? `Tu finiras le mois à ${eur(h.end)}, soit ${eur(C.r2(-h.end - h.lim.od))} au-delà de ton découvert autorisé` : `Tu finiras le mois à ${eur(h.end)}, dans ton découvert autorisé de ${eur0(h.lim.od)}`) : `Il manquera ${eur(-h.end)} en fin de mois`}${h.over ? ', dépassement CB compris' : ''}.`,
    short: `Il manque ${eur(h.amount ?? 0)} sur le compte pour les ${span7()} prochains jours${h.lim?.od || S.config.set?.od ? ', découvert compris' : ''}.`, over: `Ton budget CB est dépassé de ${eur(h.amount ?? 0)}.`, pace: `Tu dépenses trop vite avec ta CB : ${eur(h.amount ?? 0)} au-dessus du rythme.`, thin: `La marge est mince : ${eur(h.end)} en fin de mois.`, low: `Il restera ${eur(h.end)} en fin de mois, sous ton seuil rouge de ${eur0(h.lim?.red ?? 0)}.` }[h.why] ?? `Tout est couvert, il te restera ${eur(h.end)}.`;
  return h.state === 'unknown' ? '' : `<div class="mood" data-s="${h.state}"><i></i><p><strong>${MOOD[h.state]}</strong>${t}</p>${h.state === 'bad' ? `<button data-a="income" data-n="${C.r2(h.lim.red - h.end)}">Ajouter une rentrée</button>` : ''}</div>`;
}

function monthPage() {
  const v = C.view(S, cur), sal = v.ins.find(l => l.item.kind === 'salary'), b = C.savingsBalances(S);
  const typed = ['typed', 'bank'].includes(v.openingKind), openBtn = `<button id="bOpen" data-a="salary" class="start ${typed ? '' : 'pink'}">${v.openingKind === 'missing' ? '<span>Saisir mon salaire et mon solde</span>' : `<span>${v.opening < 0 ? '<i style="background:var(--h-over)"></i>Découvert' : 'Solde'} avant le salaire${typed ? '' : ', estimé'}</span><strong>${eur(v.opening)}</strong>`}</button>`;
  // Restes du mois précédent, seulement quand le mois affiché a vraiment commencé
  const prev = C.add(cur, -1), first = C.firstMonth(S, cur);
  const late = prev >= first && (cur <= C.nowMonth() || sal?.done) ? C.view(S, prev).todo : [];
  const cats = new Map(); for (const l of v.outs) (cats.get(l.item.cat) ?? cats.set(l.item.cat, []).get(l.item.cat)).push(l);
  const pots = `<div class="pots">${ring([{ v: b.livret, color: 'var(--c8)' }, { v: b.tirelire, color: 'var(--c2)' }], `<strong class="num">${eur(b.livret + b.tirelire)}</strong>`, 7)}<div><p><span><i style="background:var(--c8)"></i>Livret</span><b class="num" id="livret">${eur(b.livret)}</b></p><p><span><i style="background:var(--c2)"></i>Tirelire</span><b class="num" id="tirelire">${eur(b.tirelire)}</b></p><button class="link bi" data-a="pots">${ai('pen')}Ajuster</button></div></div>`;
  const hasPots = v.outs.some(l => l.item.kind === 'savings'), potCat = v.outs.find(l => l.item.kind === 'savings')?.item.cat;
  const inP = C.progress(v.ins), extra = v.ins.filter(l => l !== sal);
  const salRow = sal ? `<div class="row"><button class="tick ${sal.done ? 'done' : ''}" id="t-salaire" data-a="salary" aria-label="Salaire">${CHECK}</button><div><strong>${esc(sal.item.name)}</strong><small>${sal.done ? 'reçu' : 'attendu'}${C.excess(sal) ? `, <span class="over">dont ${eur(C.excess(sal))} en excès</span>` : ''}</small></div><span class="num">+ ${eur(sal.amount)}</span><button class="more" data-a="salary" aria-label="Modifier le salaire">${ai('pen')}</button></div>` : '';
  // Une section qui vient de se terminer se replie et file à la fin
  const over = new Set([...[...cats].filter(([, ls]) => C.progress(ls).full).map(([c]) => c), ...(inP.full ? ['in'] : [])]);
  const same = ended?.m === cur, fresh = new Set(same ? [...over].filter(k => !ended.over.has(k)) : []), shut = new Set(same ? ended.shut : []);
  if (fresh.size && opened.has('*')) opened = new Set([...cats.keys(), 'in', 'pots', 'skip'].map(k => 'm:' + k));
  fresh.forEach(k => { if (opened.delete('m:' + k)) shut.add(k); });
  // Pointage annulé : la section repliée d'office se rouvre
  shut.forEach(k => { if (!over.has(k)) { shut.delete(k); opened.add('m:' + k); } });
  if (same) K.store.set('open', [...opened]);
  ended = { m: cur, over, fresh, shut };
  // Ordre alphabétique, Rentrées comprises ; les sections finies passent en bas, dans le même ordre
  const secs = [...cats].map(([c, ls]) => { const p = C.progress(ls); return { c, p, html: fold(c, icon(c), c, p, p.full ? `tout est passé, ${eur(p.tot)}` : p.k ? `reste ${eur(p.left)} sur ${eur(p.tot)}` : `${eur(p.tot)} à passer`, rows(ls) + (c === potCat ? pots : ''), color(c)) }; });
  secs.push({ c: 'Rentrées', p: inP, html: fold('in', icon('Rentrées'), 'Rentrées', inP, inP.full ? `tout est reçu, ${eur(inP.tot)}` : inP.k ? `encore ${eur(inP.left)} attendus` : `${eur(inP.tot)} attendus`, salRow + rows(extra) + `<div class="btns">${typed ? openBtn : ''}<button data-a="income">Ajouter une rentrée</button></div>`, 'var(--c6)').replace('% passé"', '% reçu"') });
  if (!hasPots) secs.push({ c: 'Épargne', html: `<article class="card fold"><details data-k="m:pots"><summary>${icon('Épargne')}<h3>Épargne<small>${eur(b.livret + b.tirelire)} de côté</small></h3>${CHEV}</summary>${pots}</details></article>` });
  secs.sort((x, y) => !!x.p?.full - !!y.p?.full || x.c.localeCompare(y.c, 'fr'));
  const real = cur === startMonth() ? lead('courant') : null;
  return `<div class="hero pad">${acctBar('Compte Courant', 'courant')}<div class="acct">
    ${real ? bigSum(real, v.openingKind !== 'missing' && Math.abs(real.bal - v.balance) > .004 ? `D’après l’appli : <span class="num" id="bal">${eur(v.balance)}</span>` : '') : `<p>Sur le compte, d’après l’appli</p><strong class="num ${v.balance < 0 ? 'neg' : ''}" id="bal">${eur(v.balance)}</strong>`}</div>
    <div class="side"><div class="key three">
      <div><span>Fin de mois</span><b class="num ${v.end < 0 ? 'neg' : ''}" id="end">${eur(v.end)}</b></div>
      <div><span><i style="background:var(--h-todo)"></i>À passer</span><b class="num" id="todo">${eur(v.todoSum)}</b></div>
      <div><span><i style="background:var(--h-pass)"></i>Passé</span><b class="num">${eur(v.passedSum)}</b></div>
    </div>${real ? gapNote(v) : ''}${moodCard(v)}${typed ? '' : openBtn}</div></div>
  <div class="pad home">
    ${installCard()}${bankCard()}
    ${late.length ? `<div class="warn"><span>${late.length} ${late.length > 1 ? 'paiements ne sont pas passés' : 'paiement n’est pas passé'} en ${esc(mName(prev, { month: 'long' }))}.</span><span><button data-a="go" data-n="-1">Voir</button> <button data-a="carry">Reporter ici</button></span></div>` : ''}
    ${S.config.set?.od == null ? `<form class="card ask" id="odF"><label>Quel est ton découvert autorisé ?<input id="odI" inputmode="decimal" autocomplete="off" placeholder="0,00"></label><button class="pink">Enregistrer</button><p class="note">Le bouton ne passera au rouge qu’au-delà. Mets 0 si tu n’en as pas.</p></form>` : ''}
    ${recapNew() ? '<button class="card news" data-a="recap"><span class="stars">' + star(true) + '</span><span>Ton bilan de la semaine est prêt<small>Moins d’une minute à parcourir</small></span></button>' : ''}
    ${soonCard()}
    <div class="top"><h2>${v.passed.length} sur ${v.outs.length} pointées</h2><button class="link" id="allBtn" data-a="all">Tout ouvrir</button>${ADD}</div>
    <div class="cards">${secs.filter(x => !x.p?.full).map(x => x.html).join('')}</div>
    <div class="cards fin">${secs.filter(x => x.p?.full).map(x => x.html).join('')}
      ${v.skipped.length ? `<article class="card fold"><details data-k="m:skip"><summary>${icon('Autre')}<h3>Ignorées ce mois-ci<small>${v.skipped.length} dépense${v.skipped.length > 1 ? 's' : ''}</small></h3>${CHEV}</summary>${v.skipped.map(l => `<div class="cat"><span>${esc(l.item.name)}, ${eur(l.amount)}</span><button class="link" data-a="unskip" data-id="${esc(l.item.id)}">Rétablir</button></div>`).join('')}</details></article>` : ''}</div></div>`;
}

const monthOpts = sel => C.range(C.firstMonth(S, cur), C.add(C.nowMonth(), 12)).map(m => `<option value="${m}" ${m === sel ? 'selected' : ''}>${esc(cap(mName(m)))}</option>`).join('');
function clampRange(r) { const f = C.firstMonth(S, cur), l = C.add(C.nowMonth(), 12), c = x => x < f ? f : x > l ? l : x; r.a = c(r.a); r.b = c(r.b); if (r.a > r.b) r.b = r.a; }
const period = (r, k) => `<label>Du mois de<select id="${k}A" data-r="${k}" data-e="a">${monthOpts(r.a)}</select></label><label>à<select id="${k}B" data-r="${k}" data-e="b">${monthOpts(r.b)}</select></label>`;
const presets = k => [['Ce mois', 0, 0], ['3 derniers mois', -2, 0], ['12 derniers mois', -11, 0], ['3 prochains mois', 1, 3]].map(([t, a, b]) => `<button data-a="preset" data-r="${k}" data-x="${a}" data-y="${b}">${t}</button>`).join('');
const pct = (a, b) => b ? Math.round(a / b * 100) + ' %' : '–';

/** Quelques phrases tirées des chiffres de la période */
function insights(a, months) {
  const o = [], len = months.length, now = C.nowMonth(), per = C.r2(a.non / len);
  if (a.total) o.push(`Le non-essentiel pèse <b>${eur(a.non)}</b>, soit ${pct(a.non, a.ess + a.non + a.open)} de tes dépenses.`);
  if (a.top && a.list.length > 1) o.push(`Premier poste non essentiel : <b>${esc(a.top[0])}</b>, ${eur(a.top[1])}.`);
  const before = C.range(C.add(months[0], -len), C.add(months[0], -1));
  if (months.at(-1) < now && before[0] >= C.firstMonth(S, cur)) { const d = C.r2(a.non - C.analysis(S, before, stat.done).non); o.push(d === 0 ? 'Autant de non-essentiel que sur la période précédente.' : `C’est <b>${eur(Math.abs(d))} de ${d > 0 ? 'plus' : 'moins'}</b> que sur la période précédente.`); }
  if (a.monthly) o.push(`Tes ${a.subs > 1 ? `${a.subs} dépenses mensuelles non essentielles coûtent` : 'dépenses mensuelles non essentielles coûtent'} ${eur(a.monthly)} par mois, soit <b>${eur(C.r2(a.monthly * 12))} par an</b>.`);
  if (a.place) o.push(`${esc(a.place.name)} : ${a.place.n} passages, ${eur(a.place.total)} au total.`);
  if (a.day != null) o.push(`Tu dépenses le plus avec ta CB le ${['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'][a.day]}.`);
  if (per >= 25) o.push(`En réduire un quart mettrait <b>${eur(C.r2(per / 4))} de plus de côté</b> chaque mois.`);
  return o;
}
function analysisCard() {
  const ms = C.range(stat.a, stat.b), a = C.analysis(S, ms, stat.done), tot = a.ess + a.non + a.open || 1, top = a.list[0]?.total || 1;
  if (!a.total && !a.open) return '';
  const part = (c, t, v) => `<li><span><i style="background:${c}"></i>${t}</span><b class="num">${eur(v)}</b><small>${pct(v, tot)}</small></li>`;
  return `<section class="panel ana"><h2>Analyse</h2><div class="anag"><div><div class="split" aria-hidden="true"><i style="flex:${a.ess};background:var(--c1)"></i><i style="flex:${a.non};background:var(--c2)"></i><i style="flex:${a.open};background:var(--track)"></i></div>
    <ul class="leg">${part('var(--c1)', 'Essentiel', a.ess)}${part('var(--c2)', 'Non essentiel', a.non)}${a.open ? part('var(--track)', 'Budget CB non détaillé', a.open) : ''}</ul>
    <ul class="ins">${insights(a, ms).map(t => `<li>${t}</li>`).join('')}</ul></div>
    <div><h3>Tout le non-essentiel</h3>${a.list.length ? `<div class="nons">${a.list.map(x => `<div>${icon(x.cat)}<div><span>${esc(x.name)}${x.n > 1 ? `<small>${x.n} fois</small>` : ''}</span><div class="pbar" style="--k:${color(x.cat)}"><i style="width:${x.total / top * 100}%"></i></div></div><b class="num">${eur(x.total)}</b></div>`).join('')}</div>` : '<p class="note">Rien de non essentiel sur cette période.</p>'}
    <p class="note">Tu peux changer le classement d’une dépense avec le crayon, puis « Dépense essentielle ».</p></div></div></section>`;
}
/** Où sont les excédents de la période : dépenses ponctuelles pointées, par catégorie, et rentrées en plus du salaire */
function extrasCard() {
  const ms = C.range(stat.a, stat.b), many = stat.a !== stat.b, out = C.extras(S, ms), gain = C.extras(S, ms, 'in');
  const part = (x, title, note, cls) => `<div class="${cls}"><div class="mtop"><h2>${title}</h2><b class="num over">${eur(x.total)}</b></div><p class="note">${note}</p>
  <div class="list">${x.cats.map(c => `<details data-k="ex:${esc(c.name)}"><summary>${icon(c.name)}<span>${esc(c.name)}</span><b class="num">${eur(c.total)}</b><small>${pct(c.total, x.total)}</small></summary><ul>${c.items.map(e => `<li><span>${esc(e.name)}${many ? `, ${esc(mName(e.m, { month: 'long' }))}` : ''}</span><span>${eur(e.amount)}</span></li>`).join('')}</ul></details>`).join('')}</div></div>`;
  if (!out.n && !gain.n) return '<section class="panel ana"><h2>En excès</h2><p class="note">Rien en excès sur cette période.</p></section>';
  return `<section class="panel ana exc">${out.n ? part(out, 'Dépenses en excès', `${plural(out.n, 'dépense ponctuelle, non prévue', 'dépenses ponctuelles, non prévues')} au départ. Déjà comptées dans tes dépenses.`, '') : ''}${gain.n ? part(gain, 'Rentrées en excès', 'Ce que tu as reçu en plus de ton salaire habituel. Déjà compté dans tes rentrées.', 'plus') : ''}</section>`;
}
function statsPage() {
  stat.a ??= cur; stat.b ??= cur; clampRange(stat);
  const st = C.stats(S, C.range(stat.a, stat.b), stat.done), rest = C.r2(st.income - st.out), spent = C.r2(st.out - st.savings);
  if (!st.cats.some(c => c.name === stat.cat)) stat.cat = '';
  const cx = C.consoRange(S, C.range(stat.a, stat.b));
  const pm = st.perMonth.map(p => ({ m: p.m, v: stat.cat ? C.r2(p.byCat[stat.cat] ?? 0) : p.total })), mx = Math.max(...pm.map(p => p.v), 1);
  const leg = (c, t, n, x) => `<li><span><i style="background:${c}"></i>${t}</span><b class="num ${n < 0 ? 'neg' : ''}">${eur(n)}</b><small>${x}</small></li>`;
  return `<div class="pad page">${pageHead('Bilan')}<div class="filters">${period(stat, 'stat')}<div class="scroll">${presets('stat')}</div><label class="check"><input type="checkbox" id="onlyDone" ${stat.done ? 'checked' : ''}>Seulement ce qui est pointé</label></div>
  ${extrasCard()}
  <div class="duo">${analysisCard()}<div class="stack"><section class="panel"><h2>Où vont tes rentrées</h2>${ring([{ v: spent, color: 'var(--c1)' }, { v: st.savings, color: 'var(--c2)' }, { v: Math.max(0, rest), color: 'var(--c3)' }], `<span>Rentrées</span><strong class="num">${eur(st.income)}</strong>`, 8, 'mid-r')}
  <ul class="leg">${leg('var(--c1)', 'Dépenses', spent, pct(spent, st.income))}${leg('var(--c2)', 'Épargne', st.savings, pct(st.savings, st.income))}${leg(rest < 0 ? 'var(--track)' : 'var(--c3)', rest < 0 ? 'Dépassement' : 'Reste', rest, pct(rest, st.income))}</ul>${st.back ? `<p class="note">${eur(st.back)} de remboursements sont déjà déduits des dépenses.</p>` : ''}</section>
  ${cx.cats.length ? `<section class="panel"><h2>Achats à la CB</h2><p class="note">${eur(cx.spent)} dépensés sur ${eur(cx.budget)} de budget</p>${pie('pStatConso', cx.cats, cx.spent)}</section>` : ''}</div>
  <section class="panel"><h2>Par catégorie</h2>${st.cats.length ? pie('pCats', st.cats, st.out) : '<p class="note">Rien sur cette période.</p>'}</section></div>
  <section class="panel"><div class="top"><h2>Mois par mois</h2><select id="statCat" aria-label="Catégorie"><option value="">Toutes</option>${st.cats.map(c => `<option value="${esc(c.name)}" ${c.name === stat.cat ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></div>
  <div class="colsc" style="--b:${stat.cat ? color(stat.cat) : 'var(--c1)'}">${pm.map(p => `<div><span>${eur0(p.v)}</span><i style="height:${p.v / mx * 130}px"></i><span>${esc(mName(p.m, { month: 'short' }))}${p.m.endsWith('-01') || p.m === pm[0].m ? `<br>${p.m.slice(0, 4)}` : ''}</span></div>`).join('')}</div></section></div>`;
}
/** Camembert par catégorie avec sa liste ; l'ordre fixe garde des couleurs voisines distinctes */
function pie(id, cats, total, list = true) {
  const rank = c => look(c)[0] || 9, order = [...cats].sort((x, y) => rank(x.name) - rank(y.name));
  return `<div class="pie" id="${id}" data-t="${total}">${ring(order.map(c => ({ v: c.total, color: color(c.name), key: c.name })), '<span></span><strong class="num"></strong><span></span>', 13, 'mid-r')}
  ${!list ? '' : `<div class="list">${cats.map(c => { const h = `${icon(c.name)}<span>${esc(c.name)}</span><b class="num">${eur(c.total)}</b><small>${pct(c.total, total)}</small>`;
    return c.items ? `<details data-k="${esc(c.name)}"><summary>${h}</summary><ul>${c.items.map(([n, a]) => `<li><span>${esc(n)}</span><span>${eur(a)}</span></li>`).join('')}</ul></details>` : `<div class="li" data-k="${esc(c.name)}">${h}</div>`; }).join('')}</div>`}</div>`;
}
/** Affiche au centre de l'anneau la catégorie choisie, ou le total */
function center(box, key) {
  const sl = [...box.querySelectorAll('.slice')], hit = sl.find(x => x.dataset.key === key), t = +box.dataset.t, [n, v, q] = box.querySelector('.mid').children;
  n.textContent = hit ? key : 'Total'; v.textContent = eur(hit ? +hit.dataset.v : t); q.textContent = hit ? pct(+hit.dataset.v, t) : '';
  sl.forEach(x => x.classList.toggle('off', !!hit && x !== hit));
}

/* ---------- Compte consommation ---------- */
const dayName = (d, o) => new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8)).toLocaleDateString('fr-FR', o);
/** Achat créé quand on pointe un abonnement */
const subBuy = (it, a, d, x = {}) => ({ d, a, c: it.cat, n: it.name, at: Date.now(), ok: true, s: it.ess ?? null, sub: true, ...x });
/** Jour d'un pointage à la main : aujourd'hui, sinon le jour prévu quand on regarde un autre mois */
const subDay = (it, m) => { const t = C.isoDay(), h = C.habit(S, it, m)?.date; return payM()(t) === m ? t : h?.startsWith(m) ? h : m < t ? `${m}-${C.daysIn(m)}` : `${m}-01`; };
const dayShort = d => dayName(d, { day: 'numeric', month: 'long' });
function subRow({ item: i, amount, done, nth, when }) {
  const bits = [nth && `mensualité ${nth} sur ${i.count}`, done ? `payé le ${dayShort(done.d)}` : when ? `${when.sure ? 'prévu le' : 'prévu vers le'} ${dayName(when.date, when.date.startsWith(cur) ? { day: 'numeric' } : { day: 'numeric', month: 'long' })}` : 'prévu, pas encore passé'].filter(Boolean);
  return `<div class="row ${done ? '' : 'due'}"><button class="tick ${done ? 'done' : ''}" id="t-${esc(i.id)}" data-a="subTick" data-id="${esc(i.id)}" aria-label="${done ? 'Dépointer' : 'Pointer'} ${esc(done?.lib || i.name)}">${CHECK}</button><div><strong>${esc(done?.lib || i.name)}</strong><small>${esc(bits.join(' · '))}</small></div><span class="num">${eur(done ? done.net ?? done.a : amount)}</span>${more(i)}</div>`;
}
const PAID = `<span class="tick done" role="img" aria-label="Passée à la banque">${CHECK}</span>`;
/** Un achat du compte conso. Vu à la banque, il est coché d'office ; noté à la main, on le dit. */
function buyRow(e, linked) {
  const n = esc(C.buyName(e)), back = e.back ? ` · ${eur(e.back)} remboursés sur ${eur(e.a)}` : '';
  return `<div class="row">${e.tx ? PAID : `<button class="tick ${e.ok ? 'done' : ''}" id="k-${esc(e.id)}" data-a="seen" data-id="${esc(e.id)}" aria-pressed="${!!e.ok}" aria-label="Pointer sur le relevé : ${n}, ${eur(e.a)}">${CHECK}</button>`}<div><strong>${n}</strong><small>${esc(dayShort(e.d))}${!e.tx && linked ? ' · noté à la main, pas encore vu à la banque' : ''}${back}</small></div><span class="num">${eur(e.net ?? e.a)}</span><button class="more" data-a="buy" data-id="${esc(e.id)}" aria-label="Modifier ${n}">${ai('pen')}</button></div>`;
}
const oldRow = x => `<div class="row">${x.tx ? PAID : '<span></span>'}<div><strong>${esc(x.name)}</strong><small>${esc(dayShort(x.d))}${x.back ? ` · ${eur(x.back)} remboursés sur ${eur(-x.a)}` : ''}</small></div><span class="num">${x.a > 0 ? '+ ' : ''}${eur(x.net ?? x.a)}</span><button class="more" data-a="lib" data-k="${esc(x.id)}" aria-label="Modifier ${esc(x.name)}">${ai('pen')}</button></div>`;
/** Catégorie repliable du compte conso : ce qui est passé, sa part du mois, et ce qui est encore prévu */
const catFold = ({ c, n, sum, due = 0, body }, spent) => `<article class="card fold"><details data-k="m:c:${esc(c)}"><summary>${icon(c)}<h3>${esc(c)}<small>${[n ? plural(n, 'dépense', 'dépenses') : '', due ? `encore ${eur(due)} prévus` : ''].filter(Boolean).join(', ') || 'rien ce mois-ci'}</small></h3><span class="num cv">${eur(sum)}${sum && spent ? `<small>${pct(sum, spent)}</small>` : ''}</span>${CHEV}<span class="pbar" aria-hidden="true" style="--k:${color(c)}"><i style="width:${spent > 0 ? Math.min(100, sum / spent * 100) : 0}%"></i></span></summary>${body}</details></article>`;
const catFolds = (l, spent) => `<div class="cards">${l.sort((x, y) => y.sum - x.sum || y.due - x.due || x.c.localeCompare(y.c, 'fr')).map(x => catFold(x, spent)).join('')}</div>`;
const ASK = ['dépense à catégoriser', 'dépenses à catégoriser'];
/** Anneau des parts de chaque catégorie, ce qui reste à catégoriser compris */
const shares = (secs, wait, total) => { const l = [...secs.filter(x => x.sum > 0).map(x => ({ name: x.c, total: x.sum })), ...(wait > 0 ? [{ name: 'À catégoriser', total: wait }] : [])]; return secs.some(x => x.sum > 0) ? `<section class="panel share">${pie('pConso', l, total, false)}</section>` : ''; };
const byCat = l => { const g = new Map(); for (const [c, x] of l) (g.get(c) ?? g.set(c, []).get(c)).push(x); return g; };
const SCAN = 'M4 8V5.500A1.500 1.500 0 015.500 4H8M16 4h2.500A1.500 1.500 0 0120 5.500V8M20 16v2.500a1.500 1.500 0 01-1.500 1.500H16M8 20H5.500A1.500 1.500 0 014 18.500V16M8 9h8M8 12h8M8 15h5', WERO = 'M4 12l16-7-5 15-3.500-6zM11.500 14L20 5';
/** Le mois d'avant l'appli le plus ancien connu pour le compte conso, sinon le premier mois */
function consoFirst() {
  const role = R.roles(bank, rolesNow()), first = C.firstMonth(S, C.nowMonth());
  return bankTx.filter(t => role[t.c] === 'conso' && t.a < 0).reduce((m, t) => t.d.slice(0, 7) < m ? t.d.slice(0, 7) : m, first);
}
const lowOf = t => t === 'conso' ? consoFirst() : C.firstMonth(S, cur);

/** Mois d'avant l'appli : les vraies dépenses, sans budget */
function consoOld() {
  const all = pastAll(), v = V.oldMonth(all, cur, payM()), real = null, month = mName(cur, { month: 'long' });
  shown = new Map(all.map(x => [x.id, x]));
  const un = v.outs.filter(x => x.ask), secs = [...byCat(v.outs.filter(x => !x.ask).map(x => [x.cat, x]))].map(([c, l]) => ({ c, n: l.length, sum: C.r2(l.reduce((s, x) => s + x.net, 0)), body: l.map(oldRow).join('') }));
  return `<div class="hero pad">${acctBar('Compte Conso', 'conso')}<div class="acct">${real ? bigSum(real) : `<p>Dépensé en ${month}</p><strong class="num" id="cSpent">${eur(v.spent)}</strong>`}</div>
    <div class="side"><div class="key">${real ? `<div><span>Dépensé en ${month}</span><b class="num" id="cSpent">${eur(v.spent)}</b></div>` : ''}<div><span>Dépenses</span><b class="num">${v.outs.length}</b></div></div></div></div>
  <div class="pad home">${looseCard(un, ASK)}${waitCard(real)}${shares(secs, C.r2(un.reduce((s, x) => s + x.net, 0)), v.spent)}
    ${secs.length ? '<div class="top"><h2>Par catégorie</h2><button class="link" id="allBtn" data-a="all">Tout ouvrir</button></div>' : ''}
    ${secs.length ? catFolds(secs, v.spent) : v.outs.length ? '' : '<div class="empty"><h3>Aucune dépense ce mois-ci.</h3></div>'}
    ${v.ins.length ? `<div class="cards fin"><article class="card fold plus"><details data-k="m:c:in"><summary>${icon('Rentrées')}<h3>Reçu<small>non compté dans les dépenses</small></h3><span class="num">+ ${eur(C.r2(v.ins.reduce((s, x) => s + x.a, 0)))}</span>${CHEV}</summary>${v.ins.map(oldRow).join('')}</details></article></div>` : ''}
    ${v.off.length ? `<button class="link offs" data-a="mvOffs" aria-expanded="${mv.no}">${mv.no ? 'Masquer les ignorées' : plural(v.off.length, 'opération ignorée', 'opérations ignorées')}</button>${mv.no ? `<section class="card moves">${moveDays(v.off)}</section>` : ''}` : ''}
    <p class="note foot">${cap(month)} est là pour ton suivi. Ton budget commence en ${esc(mName(C.firstMonth(S, cur), { month: 'long' }))}.</p></div>`;
}
/** Paiements que la banque annonce sans les avoir encore enregistrés */
function waitCard(real) {
  const l = real ? V.next(S, bankTx, { ...bankOpts(), props: finds().list }).filter(x => x.st === 'bank' && x.acc === 'conso' && x.a < 0 && x.n <= 0) : [];
  return l.length ? `<section class="card moves"><h2>En attente à la banque</h2>${l.map(moveRow).join('')}</section>` : '';
}
function consoPage() {
  if (cur < C.firstMonth(S, cur)) return consoOld();
  const v = C.conso(S, cur), it = C.consoItem(S), pc = C.pace(S, cur), mine = new Set(v.subs.map(l => l.item.id)), ask = v.list.filter(e => e.q), buys = v.list.filter(e => !e.q && !(e.sub && mine.has(e.id)));
  const has = v.budget != null, over = has && v.left < 0, linked = !!V.account(bank, R.roles(bank, rolesNow()), 'conso');
  const real = cur === startMonth() ? lead('conso') : null, left = `<strong class="num ${over ? 'neg' : ''}" id="cLeft">${eur(has ? Math.abs(v.left) : v.spent)}</strong>`, name = has ? `${over ? 'Dépassement' : 'Il te reste'} sur ${eur(v.budget)}` : 'Dépensé';
  const all = pastAll(), at = payM(), first = C.firstMonth(S, cur); shown = new Map(all.map(x => [x.id, x]));
  const here = all.filter(x => x.acc === 'conso' && V.monthOf(x, at) === cur), un = here.filter(loose), gone = here.filter(x => x.st === 'no');
  // Le mois d'avant l'appli reste à portée de main
  const prev = C.add(cur, -1), back = cur === first ? V.oldMonth(all, prev, at) : null, wait = back?.outs.filter(x => x.ask).length ?? 0;
  // Par catégorie : ce qui est encore prévu d'abord, puis ce qui est passé, le plus récent en haut
  const subs = v.subs.filter(l => !l.skip).map(l => ({ ...l, done: l.done && (v.list.find(e => e.id === l.item.id) ?? l.done), when: C.habit(S, l.item, cur) })), g = byCat([...subs.map(l => [l.done?.c ?? l.item.cat, { l }]), ...buys.map(e => [e.c, { e }])]);
  if (!g.has('Abonnements')) g.set('Abonnements', []);
  const secs = [...g].map(([c, xs]) => {
    const due = xs.filter(x => x.l && !x.l.done), paid = xs.filter(x => x.e || x.l.done).sort((x, y) => (x.e ?? x.l.done).d < (y.e ?? y.l.done).d ? 1 : -1);
    const more = c !== 'Abonnements' ? '' : v.subs.filter(l => l.skip).map(l => `<div class="cat"><span>${esc(l.item.name)}, ignoré ce mois-ci</span><button class="link" data-a="unskip" data-id="${esc(l.item.id)}">Rétablir</button></div>`).join('') + '<div class="btns"><button data-a="newSub">Ajouter un abonnement</button></div>';
    return { c, n: paid.length, sum: C.r2(paid.reduce((s, x) => s + (o => o.net ?? o.a)(x.e ?? x.l.done), 0)), due: C.r2(due.reduce((s, x) => s + x.l.amount, 0)), body: due.map(x => x.l).sort(byDate).map(subRow).join('') + paid.map(x => x.e ? buyRow(x.e, linked) : subRow(x.l)).join('') + more };
  });
  return `<div class="hero pad">${acctBar('Compte Conso', 'conso')}<div class="acct">${real ? bigSum(real) : `<p>${name}</p>${left}`}</div>
    <div class="side"><div class="key">${real && has ? `<div><span>${name}</span>${left.replaceAll('strong', 'b')}</div>` : ''}
    ${real || has ? `<div><span><i style="background:var(--h-todo)"></i>Dépensé</span><b class="num" id="cSpent">${eur(v.spent)}</b></div>` : ''}
    <div><span>Par jour jusqu’à la fin</span><b class="num" id="cDay">${v.perDay ? eur(v.perDay) : '–'}</b></div>
    ${pc == null ? `<div><span>Achats</span><b class="num">${buys.length + ask.length}</b></div>` : `<div><span>${pc < 0 ? 'Au-dessus du rythme' : 'Sous le rythme'}</span><b class="num ${pc < 0 ? 'neg' : ''}">${eur(Math.abs(pc))}</b></div>`}</div></div>
    ${it && has ? `<button class="start" data-a="edit" data-id="${esc(it.id)}"><span>Budget du mois, « ${esc(it.name)} »</span><strong>${eur(v.budget)}</strong>${ai('pen')}</button>` : '<button class="start pink" data-a="link">Choisir mon budget</button>'}</div>
  <div class="pad home"><div class="quick"><button data-a="scan">${ico(SCAN)}<span>Scanner un ticket</span></button><button data-a="wero">${ico(WERO)}<span>Préparer un Wero</span></button><button class="link" data-a="scanFile">Ticket déjà en photo ? Choisir dans mes photos</button></div>
    ${back?.outs.length ? `<div class="warn"><span>${wait ? `${plural(wait, ...ASK)} en ${esc(mName(prev, { month: 'long' }))}` : `Tes dépenses de ${esc(mName(prev, { month: 'long' }))}`}</span><button data-a="go" data-n="-1">Voir</button></div>` : ''}
    ${looseCard(un, un.every(x => x.ask) ? ASK : null)}${waitCard(real)}${shares(secs, C.r2(ask.reduce((s, e) => s + (e.net ?? e.a), 0)), v.real)}
    <div class="top"><h2>Par catégorie</h2><button class="link" id="allBtn" data-a="all">Tout ouvrir</button>${ADD}</div>
    ${catFolds(secs, v.real)}
    ${v.refs.length ? `<section class="card moves refs"><h3>Remboursements reçus</h3>${v.refs.map(e => `<div class="mv plus">${icon('Rentrées')}<button class="who" data-a="lib" data-k="${esc(e.tx[0])}">${esc(onlyTx(e)?.lib || e.n)}<small>${esc(`${dayShort(e.d)} · rembourse ${e.rb.n}`)}</small></button><span class="num in">+ ${eur(e.a)}</span></div>`).join('')}</section>` : ''}
    ${gone.length ? `<button class="link offs" data-a="mvOffs" aria-expanded="${mv.no}">${mv.no ? 'Masquer les ignorées' : plural(gone.length, 'opération ignorée', 'opérations ignorées')}</button>${mv.no ? `<section class="card moves">${moveDays(gone)}</section>` : ''}` : ''}<p class="note foot">Ces achats ne changent pas ton solde principal : le virement vers ce compte y est déjà compté.</p></div>`;
}

/* ---------- Têtes d'écran ---------- */
const gearBtn = `<button class="gear" data-a="settings" aria-label="Réglages">${GEAR}</button>`;
const ADD = '<button data-a="add" class="add"><b aria-hidden="true">+</b><span>Ajouter</span></button>';
const BACK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 6l-6 6 6 6"/></svg>', FORTH = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 6l6 6-6 6"/></svg>';
const pageHead = (t, back) => `<div class="phead">${back ? `<button data-a="back" aria-label="Retour">${BACK}</button>` : ''}<h1>${t}</h1><button data-a="settings" aria-label="Réglages">${GEAR}</button></div>`;
/** Compte lu à la banque pour ce rôle, avec son solde. null : on montre le solde calculé */
const lead = want => { const a = V.account(bank, R.roles(bank, rolesNow()), want, { picks: bankCfg.pick, txs: bankTx }); return a?.bal == null ? null : a; };
const bankOf = want => B.BANKS[V.account(bank, R.roles(bank, rolesNow()), want)?.bank ?? (want === 'conso' ? 'boursorama' : 'bp')];
const readAt = t => { const d = new Date(t), day = C.isoDay(d), h = d.toLocaleTimeString('fr-FR', { hour: 'numeric', minute: '2-digit' }).replace(':', ' h ').replace(' h 00', ' h'); return day === C.isoDay() ? `lu à ${h}` : `lu le ${dayName(day, { day: 'numeric', month: 'long' })} à ${h}`; };
const bigSum = (a, more = '') => `<p>Sur le compte${a.seen ? `, ${readAt(a.seen)}` : ''}</p><strong class="num ${a.bal < 0 ? 'neg' : ''}">${eur(a.bal)}</strong>${a.wait ? `<p>${eur(a.wait)} en attente déjà déduits</p>` : ''}${more ? `<p>${more}</p>` : ''}`;
const acctBar = (t, want) => `<div class="abar"><div><h1>${t}</h1><p>${bankOf(want)}, ${esc(mName(cur))}</p></div><button data-a="go" data-n="-1" id="mPrev" aria-label="Mois précédent"${cur <= lowOf(want) ? ' disabled' : ''}>${BACK}</button><button data-a="go" data-n="1" id="mNext" aria-label="Mois suivant">${FORTH}</button><button data-a="settings" class="gr" aria-label="Réglages">${GEAR}</button>${cur !== startMonth() ? '<button class="link" data-a="today">Revenir au mois en cours</button>' : ''}</div>`;

/** Un seul bouton Ajouter, le même partout */
function addDlg() {
  const b = (a, d, t) => `<button type="button" data-a="${a}">${ico(d)}<span>${t}</span></button>`;
  openDlg(`<div class="shead"><h2 tabindex="-1">Ajouter</h2><button type="button" data-a="close" aria-label="Fermer"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.500 6.500l11 11M17.500 6.500l-11 11"/></svg></button></div>
  <h3 class="sh">Compte Conso</h3><div class="quick">${b('buy', look('Courses')[1], 'Un achat')}${b('scan', SCAN, 'Scanner un ticket')}${b('newSub', look('Abonnements')[1], 'Un abonnement')}${b('wero', WERO, 'Préparer un Wero')}</div>
  <h3 class="sh">Compte Courant</h3><div class="quick">${b('new', look('Logement')[1], 'Une dépense')}${b('income', look('Rentrées')[1], 'Une rentrée')}${b('put', look('Épargne')[1], 'Un versement d’épargne')}</div>`, () => false);
}

/* ---------- Mouvements des deux comptes ---------- */
let mv = { acc: 'all', when: 'next', n: 40, lo: 4, no: false };
const pKey = p => `${p.kind}|${p.txs[0]?.id ?? ''}`;
const ACC = { courant: '--c3', conso: '--c2' };
const accTag = x => x.acc === 'both' ? `<i style="--k:var(--c3)"></i><i style="--k:var(--c2)"></i>Entre tes comptes` : `<i style="--k:var(${ACC[x.acc]})"></i>${x.acc === 'conso' ? 'Conso' : 'Courant'}`;
const nearDay = d => { const n = C.daysBetween(C.isoDay(), d); return { '-1': 'Hier', 0: 'Aujourd’hui', 1: 'Demain' }[n] ?? cap(dayName(d, { weekday: 'long', day: 'numeric', month: 'long' })); };
let shown = new Map();
/** Situation du compte courant pour les calculs, à partir du solde affiché */
function liveNow() {
  const { txs, seenBal } = V.projection(bank, R.roles(bank, rolesNow()), bankTx, bankCfg.pick), o = bankOpts();
  return R.live(S, txs, { ...o, seenBal }, txs === bankTx ? finds().list : R.propose(S, txs, o));
}
const GAP = { out: () => 'déjà payés mais pas encore pointés : l’appli ne les retire pas deux fois.', wait: () => 'pointés mais pas encore débités : l’appli les retire aussi.', pay: () => 'de salaire encore attendus : l’appli les ajoute.', late: () => 'du mois dernier pas encore passés : l’appli les retire aussi.', early: a => a > 0 ? 'déjà payés pour le mois prochain : l’appli ne les compte pas ici.' : 'déjà reçus pour le mois prochain : l’appli les met de côté.' };
/** Dit pourquoi la fin de mois n'est pas exactement le solde moins « À passer » */
const gapNote = v => !v.gap?.length ? '' : `<p class="note" id="gap">${v.gap.map(({ k, a }) => `${eur(Math.abs(a))} ${GAP[k](a)}`).join('<br>')}</p>`;
const pastAll = () => V.past(S, bankTx, bankOpts(), finds().list);
const backOf = x => x.back >= Math.abs(x.a) ? 'entièrement remboursée' : `${eur(x.back)} remboursés, reste ${eur(C.r2(Math.abs(x.a) - x.back))}`;
function moveRow(x) {
  const a = V.seenFrom(x, mv.acc), say = { bank: 'annoncé par la banque', app: 'prévu', about: 'prévu, à peu près', no: 'ignoré', hand: 'noté à la main', todo: 'à vérifier', old: x.known || x.a > 0 ? '' : 'non rattachée' }[x.st], type = x.known && x.acc !== 'both' && x.cat !== x.name ? ` · ${esc(x.cat)}` : '';
  return `<div class="mv ${x.st} ${a > 0 ? 'plus' : ''}">${icon(x.cat)}${x.base ? `<button class="who" data-a="lib" data-k="${esc(x.id)}" aria-label="${x.tx ? 'Rattacher ou modifier' : 'Modifier'} ${esc(x.name)}">` : '<div>'}${esc(x.name)}<small class="tagl">${accTag(x)}${type}${x.extra ? ` · ${OVER}` : ''}</small>${x.rb ? `<small class="rb">rembourse ${esc(x.rb.n)}</small>` : x.back ? `<small class="rb">${backOf(x)}</small>` : ''}${say || x.n < 0 ? `<small>${[say, x.n < 0 && x.st !== 'bank' ? `attendu ${x.n === -1 ? 'hier' : `il y a ${-x.n} jours`}` : ''].filter(Boolean).join(', ')}</small>` : ''}${x.base ? '</button>' : '</div>'}<span class="num ${a > 0 ? 'in' : ''}">${a > 0 ? '+ ' : ''}${eur(a)}</span></div>`;
}
/** Encore rattachée à rien : reconnue et à valider, ou sans type */
const loose = x => x.st === 'todo' || x.ask || (x.st === 'old' && !x.known && x.a < 0 && x.acc !== 'both');
function looseRow(x) {
  if (x.ask) return `<div class="mv lo sort"><span class="ic q" aria-hidden="true">?</span><button class="who" data-a="lib" data-k="${esc(x.id)}">${esc(x.name)}<small class="tagl">${tab() === 'conso' ? '' : `${accTag(x)} · `}${esc(dayShort(x.d))}</small></button><span class="num">${eur(-x.a)}</span><div class="lob">${x.st === 'old' ? `<button data-a="mvNo" data-k="${esc(x.id)}" aria-label="Ignorer ${esc(x.name)}">Ignorer</button>` : ''}<button class="${x.hint ? '' : 'pink'}" data-a="mvPick" data-k="${esc(x.id)}" aria-label="Choisir la catégorie de ${esc(x.name)}">Choisir</button>${x.hint ? `<button class="pink hint" data-a="mvHint" data-k="${esc(x.id)}" aria-label="Ranger ${esc(x.name)} dans ${esc(x.hint.name)}">${ico(look(x.hint.cat)[1])}<span>${esc(x.hint.name)}</span></button>` : ''}</div></div>`;
  const p = x.st === 'todo' ? finds().list.find(p => p.txs.some(t => t.id === x.id)) : null, ok = p?.sure, guess = p && p.kind !== 'other' ? rvWhat(p) : '', day = dayName(x.d, { day: 'numeric', month: 'short' });
  return `<div class="mv lo"><span class="ic q" aria-hidden="true">?</span><button class="who" data-a="lib" data-k="${esc(x.id)}">${esc(x.name)}<small class="tagl">${accTag(x)} · ${esc(day)}</small>${guess ? `<small>${esc(guess)}</small>` : ''}</button><span class="num ${x.a > 0 ? 'in' : ''}">${x.a > 0 ? '+ ' : ''}${eur(x.a)}</span><div class="lob"><button data-a="mvNo" data-k="${esc(x.id)}" aria-label="Ignorer ${esc(x.name)}">Ignorer</button>${ok ? `<button class="pink" data-a="mvOk" data-k="${esc(pKey(p))}" aria-label="Valider ${esc(x.name)}">Valider</button>` : p && (p.kind !== 'other' || p.c || p.refund) ? `<button data-a="lib" data-k="${esc(x.id)}" aria-label="Vérifier ${esc(x.name)}">Voir</button>` : `<button class="pink" data-a="mvPick" data-k="${esc(x.id)}" aria-label="Rattacher ${esc(x.name)}">Rattacher</button>`}</div></div>`;
}
function looseCard(l, say) {
  if (!l.length) return '';
  const top = l.slice(0, mv.lo), left = l.length - top.length, sure = finds().list.filter(p => p.sure).length;
  return `<section class="card moves loose"><div class="mtop"><h2>${plural(l.length, ...(say ?? (l.every(x => x.a < 0) ? ['dépense à rattacher', 'dépenses à rattacher'] : ['opération à rattacher', 'opérations à rattacher'])))}</h2></div>${top.map(looseRow).join('')}${left ? `<button class="link" data-a="mvLoose">Voir ${left > 1 ? `les ${left} autres` : 'la dernière'}</button>` : ''}${sure > 1 ? `<button class="link" data-a="review">Revoir les ${sure} reconnues</button>` : ''}</section>`;
}
const moveDays = l => { let d = ''; return l.map(x => (x.d !== d ? (d = x.d, `<h3 class="mday">${esc(nearDay(x.d))}</h3>`) : '') + moveRow(x)).join(''); };
function movePage() {
  const o = bankOpts(), { list, days } = finds(), role = R.roles(bank, rolesNow()), f = mv.acc, on = Object.values(bank).some(B.linked);
  const mine = list.filter(p => f === 'all' || (p.txs[0] ? role[p.txs[0].c] === f : f === 'courant')).sort((x, y) => y.sure - x.sure), top = mine.slice(0, 4);
  const seg = (a, now, l) => `<div class="tabs" role="group">${l.map(([k, t]) => `<button data-a="${a}" data-k="${k}" id="${a}-${k}" aria-pressed="${k === now}">${t}</button>`).join('')}</div>`;
  let body;
  if (mv.when === 'next') {
    const l = V.next(S, bankTx, { ...o, props: list }).filter(x => V.inAcc(x, f)), late = l.filter(x => x.n < 0), soon = l.filter(x => x.n >= 0), un = V.undated(S, startMonth()).filter(x => f === 'all' || (f === 'conso') === C.isSub(x.item)).length;
    body = `${late.length ? `<section class="card moves"><h2>En attente</h2>${late.map(x => moveRow(x)).join('')}</section>` : ''}
    ${soon.length ? `<section class="card moves"><div class="mtop"><h2>D’ici un mois</h2><span class="note">Sorties <b class="num">${eur(-V.total(soon.filter(x => V.seenFrom(x, f) < 0), f))}</b></span></div>${moveDays(soon)}</section>` : late.length ? '' : '<div class="empty"><h3>Rien de prévu pour l’instant.</h3><p class="note">Donne un jour à tes dépenses, ou pointe-les : l’appli retient quand elles passent.</p></div>'}
    ${un ? `<p class="note foot">${plural(un, 'dépense n’a pas encore de jour connu', 'dépenses n’ont pas encore de jour connu')}. L’appli le retient dès que tu la pointes.</p>`.replace('tu la', un > 1 ? 'tu les' : 'tu la') : ''}`;
  } else {
    const l = V.past(S, bankTx, o, list).filter(x => V.inAcc(x, f)); shown = new Map(l.map(x => [x.id, x]));
    const un = l.filter(loose), off = l.filter(x => x.st === 'no'), rest = l.filter(x => !loose(x) && x.st !== 'no');
    body = l.length ? `${looseCard(un)}${rest.length ? `<section class="card moves">${un.length ? '<h2>Autres mouvements</h2>' : ''}${moveDays(rest.slice(0, mv.n))}${rest.length > mv.n ? '<button class="link" data-a="mvMore">Voir plus</button>' : ''}</section>` : ''}${off.length ? `<button class="link offs" data-a="mvOffs" aria-expanded="${mv.no}">${mv.no ? 'Masquer les ignorées' : plural(off.length, 'opération ignorée', 'opérations ignorées')}</button>${mv.no ? `<section class="card moves">${moveDays(off)}</section>` : ''}` : ''}` : `<div class="empty"><h3>Aucun mouvement pour l’instant.</h3><p class="note">${on ? 'Ils apparaîtront à la prochaine lecture de tes banques.' : 'Relie tes banques, ou note tes achats.'}</p>${on ? '' : '<button data-a="banks">Mes banques</button>'}</div>`;
  }
  const seen = Object.values(bank).filter(B.linked).map(b => b.lastOk).filter(Boolean);
  return `<div class="hero pad mvh"><div class="abar"><div><h1>Mouvements</h1><p>${seen.length ? `Banques ${readAt(Math.min(...seen)).replace('lu', 'lues')}` : 'Tes deux comptes réunis'}</p></div><button data-a="settings" class="gr" aria-label="Réglages">${GEAR}</button></div>${seg('mvAcc', f, [['all', 'Tous'], ['courant', 'Courant'], ['conso', 'Conso']])}</div>
  <div class="pad home mvp">${bankCard()}
    ${mv.when === 'past' ? (days.length ? foundCard() : '') : top.length ? `<section class="card moves"><h2>À vérifier</h2>${top.map(p => `<div class="mv chk">${icon(rvCat(p))}<button class="who" data-a="mvOne" data-k="${esc(pKey(p))}">${esc(rvName(p))}<small>${esc(`${p.txs[0] ? `${dayName(lastDay(p), { day: 'numeric', month: 'short' })} · ` : ''}${rvWhat(p)}`)}</small></button><div><span class="num">${rvAmount(p) > 0 ? '+ ' : ''}${eur(rvAmount(p))}</span>${p.sure ? `<button class="pink" data-a="mvOk" data-k="${esc(pKey(p))}" aria-label="Valider ${esc(rvName(p))}">Valider</button>` : `<button data-a="mvOne" data-k="${esc(pKey(p))}" aria-label="Vérifier ${esc(rvName(p))}">Voir</button>`}</div></div>`).join('')}${mine.length > top.length || days.length ? `<button class="link" data-a="review">${mine.length > top.length ? `Tout voir (${list.length})` : 'Voir aussi les jours de passage trouvés'}</button>` : ''}</section>` : days.length ? foundCard() : ''}
    <div class="top">${seg('mvWhen', mv.when, [['next', 'À venir'], ['past', 'Passés']])}${ADD}</div>${body}</div>`;
}

/** Libellé personnalisé, gardé avec l'opération de la banque et avec la ligne ou l'achat qu'elle pointe. Vide : le nom d'origine revient. */
function saveLib({ tx, ref }, lib) {
  const b = writeBatch(db), v = { lib: lib || deleteField() };
  if (tx) b.set(doc(db, 'bankTx', tx.d.slice(0, 7)), { t: { [tx.id]: v } }, { merge: true });
  if (ref) b.set(doc(db, ref.k === 'buy' ? 'conso' : 'months', ref.m), { [ref.k === 'buy' ? 'e' : 'done']: { [ref.id]: v } }, { merge: true });
  guard(b.commit());
}
/** L'opération qui pointe seule cette ligne ou cet achat, ou null */
const onlyTx = d => d?.tx?.length === 1 ? bankTx.find(t => t.id === d.tx[0]) ?? null : null;
const libField = (v, base) => `<label>Libellé (facultatif)<input id="fL" maxlength="60" autocomplete="off" value="${esc(v ?? '')}" placeholder="${esc(base)}"></label>`;
/** x : { tx, ref, lib, base, a, d } ; then : où aller ensuite, sinon le volet se ferme */
function libDlg(x, then) {
  openDlg(`<h2 tabindex="-1">Libellé</h2>${sBox(`<div class="srow bk"><span>${esc(x.tx?.n || x.base)}<small>${esc(dayName(x.d, { weekday: 'long', day: 'numeric', month: 'long' }))}</small></span><b class="num">${eur(x.a)}</b></div>`)}
  ${libField(x.lib, x.base)}<p class="note">Il s’affiche à la place du nom d’origine, pour cette opération seulement. Laisse vide pour retrouver « ${esc(x.base)} ».</p>${foot('Enregistrer')}`, () => {
    const v = val('fL'), was = x.lib ?? ''; if (v !== was) saveLib(x, v);
    if (then) { then(v); return false; }
    if (v !== was) toast(v ? `Libellé : ${v}.` : 'Nom d’origine rétabli.', () => saveLib(x, was));
  });
}

/* ---------- Épargne et défis ---------- */
const STAR = 'M12 4l2.400 5.100 5.600.700-4.100 3.900 1.100 5.500L12 16.500l-5 2.700 1.100-5.500L4 9.800l5.600-.700z';
const star = on => `<svg class="star ${on ? 'on' : ''}" viewBox="0 0 24 24" aria-hidden="true"><path d="${STAR}"/></svg>`;
const doneCount = m => { const ms = C.missions(S, m); return [ms.filter(x => x.state === 'done').length, ms.length]; };

/** Trajet vers l'objectif : la fusée avance avec l'épargne */
const BADGES = [
  ['liftoff', 'Décollage', 'Pointer un premier versement d’épargne', 'M12 3c4 3 5 8 3.500 13h-7C7 11 8 6 12 3zM8.500 12L5 16v3l3.500-3M15.500 12l3.500 4v3l-3.500-3M12 9h.01M10.500 19.500l1.500 2 1.500-2'],
  ['calm', 'Apesanteur', '7 jours de suite sans achat', 'M18.500 14.500A7.500 7.500 0 119.500 5.500a6 6 0 009 9zM16 4v4M14 6h4'],
  ['thrifty', 'Réserve d’oxygène', 'Finir un mois avec 20 % du budget intact', 'M8 9a4 4 0 018 0v9a2 2 0 01-2 2h-4a2 2 0 01-2-2zM12 5V3M10 3h4M8 13h8'],
  ['streak', 'Orbite stable', '3 mois de suite sous le budget', 'M12 9a3 3 0 100 6 3 3 0 000-6zM3.500 15.500C2 12 8 7 14 5.500S22 6 20.500 9 14 17 9 18.500s-5-1-5.500-3z'],
  ['perfect', 'Mois parfait', 'Les 4 étoiles dans le même mois', STAR],
  ['thousand', 'Réacteurs pleins', '1 000 € versés avec l’appli', 'M13 3L5 14h6l-1 7 8-11h-6z'],
  ['half', 'Mi-chemin', 'Atteindre la moitié de l’objectif', 'M12 3.500a8.500 8.500 0 100 17 8.500 8.500 0 000-17zM12 3.500v17M12 8h5M12 12h8M12 16h5'],
  ['arrived', 'Alunissage', 'Atteindre l’objectif', 'M7 21V4M7 5h11l-3 4 3 4H7M4 21h16'],
];
let fresh = 0;
function gamePage() {
  const g = C.game(S), ms = C.missions(S, cur), n = ms.filter(x => x.state === 'done').length, future = cur > C.nowMonth();
  const T = {
    budget: x => ['Rester sous le budget CB', x.state === 'lost' ? (x.left < 0 ? `Dépassé de ${eur(-x.left)}` : 'Aucun achat noté ce mois-là') : x.state === 'done' ? `${eur(x.left)} non dépensés` : `Encore ${eur(x.left)} disponibles. Étoile en fin de mois.`, 'Vie courante'],
    save: x => ['Mettre de côté', x.state === 'done' ? `${eur(x.put)} versés` : `${eur(x.put)} versés sur ${eur(x.plan)}`, 'Épargne'],
    calm: x => [`${C.CALM} jours sans achat`, `${x.days} jour${x.days > 1 ? 's' : ''} sans achat noté`, 'Loisirs'],
    plus: x => ['Finir le mois en positif', !x.known ? 'Renseigne d’abord ton salaire et ton solde' : `Solde prévu : ${eur(x.end)}`, 'Banque'],
  };
  const won = Object.values(g.badges).filter(Boolean).length;
  const lv = C.level(g.total), to = g.goal ? g.pct : Math.min(1, Math.max(0, g.total) / C.LEVELS.at(-1)[0]), was = K.store.get('lvl'), gain = was != null && lv.k > was, euro = n => Number.isInteger(n) ? eur0(n) : eur(n); K.store.set('lvl', lv.k);
  if (gain) { fresh = Date.now(); setTimeout(burst, 300); }
  const up = Date.now() - fresh < 1500;
  const b = C.savingsBalances(S), pot = lead('tirelire');
  return `<div class="hero pad game"><canvas id="space" aria-hidden="true"></canvas>${gearBtn}<div class="hud"><h1 class="num">Niveau ${lv.k + 1} · ${euro(g.total)}</h1><div class="pbar" style="--k:#f58abb"><i style="width:${lv.p * 100}%"></i></div><p>${lv.next ? `Prochain palier dans ${euro(C.r2(lv.next[0] - Math.max(0, g.total)))} : ${lv.next[1]}` : 'Fusée au complet, tous les paliers sont atteints'}</p></div>
    ${rocket(lv.k, to, `Fusée au niveau ${lv.k + 1} sur ${C.LEVELS.length}, dernier équipement : ${C.LEVELS[lv.k][1]}`, up)}
    <div class="dest"><h2>${g.goal ? esc(g.goal.name) : 'Ton voyage'}</h2><p>${g.goal ? (g.pct >= 1 ? `Objectif de ${eur0(g.goal.amount)} atteint, bravo !` : `${Math.floor(g.pct * 100)} % de ${eur0(g.goal.amount)}${g.eta ? `, arrivée en ${esc(mName(g.eta))}` : ''}`) : 'Choisis une destination pour ton épargne'}</p></div>
    <div class="btns"><button data-a="goal" class="bi ${g.goal ? '' : 'pink'}">${g.goal ? `${ai('pen')}Changer d’objectif` : 'Choisir un objectif'}</button><button data-a="pots" class="bi">${ai('pen')}Ajuster l’épargne</button></div>
    <div class="key two"><div><span>Livret</span><b class="num">${eur(b.livret)}</b><small>mis à jour à la main</small></div><div><span>Tirelire</span><b class="num">${eur(b.tirelire)}</b><small>${pot ? readAt(pot.seen ?? Date.now()) : 'mise à jour à la main'}</small></div></div></div>
  <div class="pad cols"><div><section><div class="top"><h2>Défis du mois</h2><span class="note">${esc(cap(mName(cur)))} · ${n} sur ${ms.length}</span></div>
    <div class="mis">${ms.map(x => { const [t, d, c] = T[x.id](x); return `<article class="card ${x.state}">${icon(c)}<div><h3>${esc(t)}</h3><p class="note">${esc(d)}</p><div class="pbar" style="--k:${x.state === 'lost' ? 'var(--c0)' : color(c)}"><i style="width:${x.p * 100}%"></i></div></div><span role="img" aria-label="${{ done: 'Étoile gagnée', open: 'En cours', lost: 'Manqué' }[x.state]}">${star(x.state === 'done')}</span></article>`; }).join('')}</div>${future ? '<p class="note foot">Ce mois n’a pas encore commencé : les étoiles comptent à partir du 1er.</p>' : ''}</section></div>
    <div><div class="tools">${wheelFold()}${etsiFold()}${bilanFold()}</div><section class="panel rank"><h2>${esc(g.rank)}</h2><p class="note">${g.stars} étoile${g.stars > 1 ? 's' : ''} au total${g.streak > 1 ? `, ${g.streak} mois de suite sous le budget` : ''}</p>${g.next ? `<div class="pbar" style="--k:var(--c4)"><i style="width:${(g.stars - g.from) / (g.next[0] - g.from) * 100}%"></i></div><p class="note">Encore ${g.next[0] - g.stars} pour devenir ${esc(g.next[1])}</p>` : ''}</section>
    <section class="panel"><div class="top"><h2>Badges</h2><span class="note">${won} sur ${BADGES.length}</span></div><div class="bad">${BADGES.map(([k, t, d, i]) => `<div class="${g.badges[k] ? 'won' : ''}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${i}"/></svg><b>${t}</b><small>${g.badges[k] ? 'Obtenu' : d}</small></div>`).join('')}</div></section></div></div>`;
}

const HUES = ['var(--c1)', 'var(--c2)', 'var(--c3)', 'var(--c4)', 'var(--c6)', 'var(--c5)'];
/** Libellé d'un défi de la roue */
const quest = w => { const [k, c] = w.k.split(':'); return { zero: [`Zéro ${c?.toLowerCase()}`, `Aucun achat « ${c} » jusqu’à dimanche`, c], calm: ['3 jours sans CB', '3 jours sans aucun achat noté cette semaine', 'Loisirs'], cap: [`Moins de ${eur0(w.v ?? 0)} à la CB`, `Rester sous ${eur0(w.v ?? 0)} d’achats cette semaine`, 'Vie courante'],
  home: ['Cuisine maison', '5 dîners faits maison cette semaine', 'Courses'], list: ['Liste de courses', 'Faire toutes tes courses avec une liste, sans extra', 'Courses'], save: ['10 € de côté', 'Verser 10 € de plus dans la tirelire', 'Épargne'] }[k]; };
let turning = false;
const wheelFrom = () => C.monday(`${C.START}-01`);
function wheelFold() {
  const mon = C.monday(), w = C.spin(S, mon), all = Object.keys(S.config.wheel ?? {}), won = all.filter(m => C.spin(S, m)?.state === 'done').length;
  const head = (small, body, side = '') => `<article class="card fold tool"><details data-k="m:roue"><summary>${icon('Loisirs')}<h3>Roue des défis<small>${small}</small></h3>${side}${CHEV}</summary>${body}</details></article>`;
  if (mon < wheelFrom()) return head(`Premier tour le ${dayName(wheelFrom(), { day: 'numeric', month: 'long' })}`, '<p class="note">Chaque semaine, la roue te donne un défi. Si tu le tiens, tu gagnes une étoile.</p>');
  if (w && !turning) { const [t, d, c] = quest(w), say = { open: w.manual ? 'En cours, à valider toi-même' : w.kind === 'cap' ? `${eur(w.spent)} dépensés pour l’instant` : w.kind === 'calm' ? `${w.days} jour${w.days > 1 ? 's' : ''} sur 3` : 'Bien parti, tiens jusqu’à dimanche', done: 'Gagné, 1 étoile de plus', lost: 'Manqué cette semaine' }[w.state];
    return head(`${esc(t)} : ${say.toLowerCase()}`, `<div class="quest">${icon(c)}<div><h3>${esc(t)}</h3><p class="note">${esc(d)}</p></div></div><div class="pbar" style="--k:${w.state === 'lost' ? 'var(--c0)' : color(c)}"><i style="width:${w.p * 100}%"></i></div>${w.manual && w.state === 'open' ? '<div class="btns"><button class="pink" data-a="wheelOk">J’ai réussi</button></div>' : ''}<p class="note">${won} défi${won > 1 ? 's' : ''} gagné${won > 1 ? 's' : ''} sur ${all.length}. Prochain tour lundi.</p>`, `<span role="img" aria-label="${say}">${star(w.state === 'done')}</span>`); }
  const pool = C.wheelPool(S), pt = t => `${(100 + 92 * Math.sin(t)).toFixed(1)} ${(100 - 92 * Math.cos(t)).toFixed(1)}`;
  return head('Ton tour est prêt', `<div class="wheel"><svg viewBox="0 0 200 200" id="wh" aria-hidden="true">${pool.map((x, i) => { const t = i * Math.PI / 3 - Math.PI / 6; return `<path d="M100 100L${pt(t)}A92 92 0 0 1 ${pt(t + Math.PI / 3)}z" fill="${HUES[i]}"/><g transform="rotate(${i * 60} 100 100) translate(84 22) scale(1.33)" class="wi"><path d="${look(quest(x)[2])[1]}"/></g>`; }).join('')}<circle cx="100" cy="100" r="17" class="hub"/></svg></div>
    <ul class="wl">${pool.map((x, i) => `<li><i style="background:${HUES[i]}"></i>${esc(quest(x)[0])}</li>`).join('')}</ul><div class="btns"><button class="pink" data-a="spin">Lancer la roue</button></div>`);
}
function turn() {
  if (turning) return; const mon = C.monday(), pool = C.wheelPool(S), ok = C.winnable(S, pool); if (S.config.wheel?.[mon] || !ok.length) return;
  const i = ok[crypto.getRandomValues(new Uint32Array(1))[0] % ok.length], still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  turning = true; const b = $('[data-a=spin]'); if (b) b.disabled = true; $('#wh').style.transform = `rotate(${1440 - i * 60}deg)`; navigator.vibrate?.(20);
  setTimeout(() => { turning = false; S.config = { ...S.config, wheel: { ...S.config.wheel, [mon]: pool[i] } }; guard(setDoc(doc(db, 'config', 'main'), { wheel: { [mon]: { ...pool[i], at: Date.now() } } }, { merge: true })); render(); toast(`Défi de la semaine : ${quest(pool[i])[0]}.`); }, still ? 0 : 3000);
}

/* Et si… */
const cuts = {};
function etsiFold() {
  const L = C.levers(S), gain = C.r2(L.reduce((s, l) => s + l.amount * (cuts[l.key] ?? 0), 0)), a0 = C.arrival(S), a1 = C.arrival(S, gain), goal = S.config.goal, max = C.r2(L.reduce((s, l) => s + l.amount, 0));
  const res = !gain ? `Jusqu’à ${eur0(max)} par mois à ta portée` : !goal ? `${eur0(gain)} de plus par mois` : a1 && a0 ? `${a0.n - a1.n ? `${a0.n - a1.n} mois plus tôt` : 'Même mois d’arrivée'}` : `${eur0(gain)} de plus par mois`;
  return `<article class="card fold tool"><details data-k="m:etsi"><summary>${icon('Prévoyance')}<h3>Et si…<small>${L.length ? res : 'Rien à réduire pour l’instant'}</small></h3>${CHEV}</summary>
    ${L.length ? `<div class="bill"><span>${goal ? (a1 ? `${esc(goal.name)}, atteint en` : 'Objectif') : 'Mis de côté sur un an'}</span><strong>${goal ? (a1 ? esc(mName(a1.month)) : eur(goal.amount)) : eur(gain * 12)}</strong><span>${gain ? `+ ${eur0(gain)} par mois${a0 && a1 && a0.n > a1.n ? `, au lieu de ${esc(mName(a0.month))}` : ''}` : 'Choisis ce que tu pourrais réduire'}</span></div>
    ${L.map(l => `<div class="lev"><div>${icon(l.cat)}<span>${esc(l.name)}<small>${l.fixed ? '' : 'environ '}${eur0(l.amount)} par mois</small></span></div><div class="pick4" role="group" aria-label="Réduire ${esc(l.name)}">${(l.fixed ? [0, 1] : [0, .25, .5, 1]).map(v => `<button id="cut-${esc(l.key)}-${v}" data-a="cut" data-id="${esc(l.key)}" data-n="${v}" aria-pressed="${(cuts[l.key] ?? 0) === v}">${l.fixed ? (v ? 'Arrêter' : 'Garder') : v === 1 ? 'Zéro' : v ? `−${v * 100} %` : 'Garder'}</button>`).join('')}</div></div>`).join('')}<p class="note">Une simulation : rien n’est modifié dans tes comptes.</p>` : '<p class="note">Note tes achats CB : l’appli te montrera ce que chaque réduction change.</p>'}</details></article>`;
}


/* Bilan de la semaine */
const recapNew = () => { const r = C.recap(S), d = new Date().getDay(); return S.config.set?.recap !== false && r?.any && (d === 0 || d === 1) && K.store.get('recap') !== r.mon; };
const span = r => `du ${dayName(r.mon, r.mon.slice(0, 7) === r.end.slice(0, 7) ? { day: 'numeric' } : { day: 'numeric', month: 'long' })} au ${dayName(r.end, { day: 'numeric', month: 'long' })}`;
function bilanFold() {
  const r = C.recap(S);
  return `<article class="card fold tool"><details data-k="m:bilan"><summary>${icon('Cadeaux')}<h3>Bilan et rappels<small>${r?.any ? `Semaine ${span(r)}` : 'Ton premier bilan arrive dimanche'}</small></h3>${CHEV}</summary><p class="note">Chaque dimanche, le résumé de ta semaine. Et tes paiements dans l’agenda du téléphone, pour être prévenu la veille.</p><div class="btns">${r?.any ? '<button class="pink" data-a="recap">Voir mon bilan</button>' : ''}<button data-a="remind">Mettre mes rappels dans l’agenda</button></div></details></article>`;
}
function recapDlg() {
  const r = C.recap(S); if (!r?.any) return; K.store.set('recap', r.mon); const s = n => n > 1 ? 's' : '';
  const cmp = r.calmPrev == null ? '' : r.calm > r.calmPrev ? `${r.calm - r.calmPrev} de plus que la semaine d’avant` : r.calm < r.calmPrev ? `${r.calmPrev - r.calm} de moins que la semaine d’avant` : 'Autant que la semaine d’avant', diff = r.budget == null ? null : C.r2(r.budget - r.spent), nx = r.next[0];
  const P = [['Ta semaine', `${r.calm} jour${s(r.calm)} sans achat`, cmp], r.buys ? ['À la CB', eur(r.spent), diff == null ? `${r.buys} achat${s(r.buys)}` : diff >= 0 ? `${eur(diff)} sous ton rythme` : `${eur(-diff)} au-dessus de ton rythme`] : null, r.buys ? ['Non essentiel', eur(r.non), r.non ? `${pct(r.non, r.spent)} de tes achats` : 'Rien que de l’essentiel, bravo'] : null,
    r.top ? ['Plus gros achat', eur(r.top.a), `${r.top.name}, ${r.top.ess ? 'essentiel' : 'non essentiel'}`] : null, r.ticked ? ['Pointés', `${r.ticked} paiement${s(r.ticked)}`, r.saved ? `dont ${eur(r.saved)} mis de côté` : ''] : null, ['À venir', nx ? eur(nx.amount) : 'Rien de prévu', nx ? `${nx.item.group || nx.item.name}, ${dayName(nx.date, { weekday: 'long', day: 'numeric' })}` : 'dans les 7 prochains jours']].filter(Boolean);
  openDlg(`<h2>Semaine ${span(r)}</h2><div class="slides" tabindex="0" aria-label="Bilan de la semaine">${P.map(([a, b, c]) => `<div class="bill"><span>${esc(a)}</span><strong class="num">${esc(b)}</strong><span>${esc(c)}</span></div>`).join('')}</div><div class="pts" aria-hidden="true">${P.map((_, i) => `<i class="${i ? '' : 'on'}"></i>`).join('')}</div><div class="act"><button type="button" id="rP">Précédent</button><button type="button" class="pink" id="rN">Suivant</button></div>`, () => {});
  const box = form.querySelector('.slides'), at = () => Math.round(box.scrollLeft / box.clientWidth), go = n => box.scrollTo({ left: n * box.clientWidth, behavior: 'smooth' });
  const upd = () => { const i = at(); form.querySelectorAll('.pts i').forEach((x, k) => x.classList.toggle('on', k === i)); $('#rP').disabled = !i; $('#rN').textContent = i === P.length - 1 ? 'Terminer' : 'Suivant'; };
  box.onscroll = upd; upd(); $('#rP').onclick = () => go(at() - 1); $('#rN').onclick = () => at() === P.length - 1 ? dlg.close() : go(at() + 1);
  box.onkeydown = e => { const n = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (n) { e.preventDefault(); go(at() + n); } };
  dlg.addEventListener('close', render, { once: true });
}
function remindDlg() {
  const { list, undated } = C.reminders(S);
  if (!list.length) return openDlg(`<h2>Rappels de paiement</h2><p>L’appli ne connaît pas encore le jour de tes paiements. Elle l’apprend quand tu pointes, ou tu peux le saisir avec le crayon puis « Jour du mois ».</p><div class="act"><button class="pink">Compris</button></div>`, () => {});
  const ev = () => list.map(e => ({ ...e, title: `${e.name}${$('#rM').checked ? `, ${eur(e.amount).replace(/\s/g, ' ')}` : ''}` }));
  openDlg(`<h2>Rappels de paiement</h2><p>${list.length > 1 ? `${list.length} paiements ont` : 'Un paiement a'} une date connue. Ton téléphone te préviendra ${WHEN[rem().days].toLowerCase()} à ${rem().hour} h.</p><label class="opt"><input type="checkbox" id="rM" ${rem().amounts ? 'checked' : ''}>Afficher les montants</label>
  <div class="rem">${list.map((e, i) => `<div><span class="day"><b>${+e.date.slice(8)}</b>${esc(dayName(e.date, { month: 'short' }))}</span><span>${esc(e.name)}<small>${eur(e.amount)}${e.count === 1 ? '' : e.count ? `, encore ${e.count} mois` : ', chaque mois'}</small></span><a data-i="${i}" target="_blank" rel="noopener" aria-label="Ajouter ${esc(e.name)} à Google Agenda">Google</a></div>`).join('')}</div>
  ${undated.length ? `<p class="note">Sans date pour l’instant : ${esc(undated.join(', '))}. Pointe-les, ou saisis leur jour avec le crayon.</p>` : ''}<p class="note">Sur iPhone, le bouton ajoute tout d’un coup. Sur Android, si l’agenda n’ouvre pas le fichier, utilise les liens « Google », un par paiement ; l’heure du rappel est alors celle réglée dans Google Agenda.</p>${foot('Tout ajouter')}`, () => { download('rappels-mooty-money.ics', G.ics(ev(), rem()), 'text/calendar'); }, () => { ev().forEach((e, i) => { const a = form.querySelector(`[data-i="${i}"]`); if (a) a.href = G.google(e); }); });
}

/* ---------- Réglages ---------- */
document.addEventListener('submit', e => {
  if (e.target.id !== 'odF') return; e.preventDefault();
  const v = amt('odI'); if (v == null) return toast('Indique un montant, ou 0.');
  const od = Math.abs(v), c = S.config.set ?? {}, set = { ...c, od, red: !c.red ? -od : c.red };
  S.config = { ...S.config, set }; guard(setDoc(doc(db, 'config', 'main'), { set }, { merge: true })); render(); toast(od ? `C’est noté : le rouge commence sous ${eur0(-od)}.` : 'C’est noté : pas de découvert.');
});
const WHEN = ['Le jour même', 'La veille', '2 jours avant', '3 jours avant'];
const span7 = () => S.config.set?.span ?? 7;
const rem = () => ({ days: S.config.set?.days ?? 1, hour: S.config.set?.hour ?? 18, amounts: S.config.set?.amounts !== false });
const canNotify = 'serviceWorker' in navigator && 'Notification' in window && 'PeriodicSyncManager' in window;
const notifyOn = () => canNotify && K.store.get('notif') === true && Notification.permission === 'granted';
let boxed = '';
/** Dépose la liste des rappels là où le service de notification la lit */
async function fillBox() {
  if (!notifyOn() || !S.items.length) return;
  const r = rem(), t = JSON.stringify({ days: r.days, recap: S.config.set?.recap !== false, from: C.addDays(wheelFrom(), 6), list: C.reminders(S).list.map(e => ({ date: e.date, title: `${e.name}${r.amounts ? `, ${eur(e.amount)}` : ''}` })) });
  if (t === boxed) return; boxed = t;
  try { await (await caches.open('mooty-rappels')).put('/rappels.json', new Response(t)); } catch (e) { console.warn(e); }
}
async function notifyOff() {
  K.store.set('notif', false); boxed = '';
  try { const g = await navigator.serviceWorker?.getRegistration(); await g?.periodicSync?.unregister('rappels'); await caches.delete('mooty-rappels'); } catch (e) { console.warn(e); }
}
async function notifyStart() {
  if (await Notification.requestPermission() !== 'granted') return toast('Notifications refusées. Autorise-les dans les réglages du navigateur, puis réessaie.');
  try {
    await navigator.serviceWorker.register('sw.js'); const g = await navigator.serviceWorker.ready;
    await g.periodicSync.register('rappels', { minInterval: 12 * 36e5 });
    K.store.set('notif', true); await fillBox();
    await g.showNotification('Notifications activées', { body: 'Tes prochains paiements seront annoncés ici.', icon: '/icon-192.png', tag: 'essai', lang: 'fr' });
  } catch (e) { console.warn(e); await notifyOff(); toast(standalone() ? 'Ton navigateur bloque les rappels en arrière-plan. Utilise l’agenda.' : 'Installe d’abord l’app sur l’écran d’accueil, puis réessaie.'); }
}
const saveSet = patch => { const set = { ...S.config.set, ...patch }; S.config = { ...S.config, set }; guard(setDoc(doc(db, 'config', 'main'), { set }, { merge: true })); render(); };
const NEXT = '<svg class="go" viewBox="0 0 24 24" aria-hidden="true"><path d="M10 7l5 5-5 5"/></svg>';
const SETI = { hist: 'M12 3.500a8.500 8.500 0 100 17 8.500 8.500 0 000-17zM12 7v5l3.500 2', save: 'M12 4v11M7.500 10.500L12 15l4.500-4.500M5 19.500h14', btn: 'M12 9a3 3 0 100 6 3 3 0 000-6zM12 3.500a8.500 8.500 0 108.500 8.500', lim: 'M4 16a8 8 0 1116 0M12 16l3.500-5M4 19.500h16', app: 'M4 11v3l11 4V7zM15 9.500a3 3 0 010 5.500M7 15v4h3', tel: 'M12 4a5 5 0 00-5 5c0 5-2 6-2 7.500h14C19 15 17 14 17 9a5 5 0 00-5-5zM10 19.500h4', bank: 'M4 10l8-5 8 5zM6 10v7M10 10v7M14 10v7M18 10v7M4 19.500h16', sync: 'M18.500 10a7 7 0 00-12.500-2.500L4.500 9M4.500 5v4h4M5.500 14a7 7 0 0012.500 2.500l1.500-1.500M19.500 19v-4h-4', done: 'M6 12.500l4 4 8-9', oops: 'M12 6.500v7M12 17v.1', sec: 'M6.500 11h11v8.500h-11zM9 11V8a3 3 0 016 0v3M12 14.500v2' };
const sico = (k, c) => `<span class="ic" style="--k:${c}">${ico(SETI[k])}</span>`;
const sRow = (attr, ic, t, sub = '', end = NEXT, cls = '') => `<button type="button" class="srow ${cls}" ${attr}>${ic}<span>${t}${sub ? `<small>${sub}</small>` : ''}</span>${end}</button>`;
const sSw = (id, on, t, sub = '') => `<label class="srow"><span>${t}${sub ? `<small>${sub}</small>` : ''}</span><input type="checkbox" class="sw" role="switch" id="${id}" ${on ? 'checked' : ''}></label>`;
const sSel = (id, v, t, l) => `<label class="srow"><span>${t}</span><select id="${id}">${l.map(([k, x]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${x}</option>`).join('')}</select></label>`;
const sBox = (...h) => `<div class="sbox">${h.filter(Boolean).join('')}</div>`;
/** Réglages : une page d'accueil courte, puis un écran par sujet. Tout s'applique aussitôt, sauf les montants à valider. */
function setDlg(page = '') {
  const c = S.config.set ?? {}, r = rem(), lim = C.limits(S, C.view(S, startMonth()).income), kind = c.btn ?? 'anneau', h = coreState();
  const pic = k => orb(k, h.state === 'unknown' ? 'good' : h.state, h.state === 'unknown' ? .7 : C.margin(h, lim)), lock = S.config.lock, bio = lock && K.bioOn(lock);
  const show = (title, body, save = () => false, live) => {
    openDlg(`<div class="shead">${page ? '<button type="button" id="sBack" aria-label="Retour aux réglages"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 6l-6 6 6 6"/></svg></button>' : ''}<h2 tabindex="-1">${title}</h2><button type="button" data-a="close" aria-label="Fermer"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.500 6.500l11 11M17.500 6.500l-11 11"/></svg></button></div>${body}<p class="note" id="setMsg" role="status"></p>`, save, live);
    form.querySelector('h2').focus({ preventScroll: true }); if (page) $('#sBack').onclick = () => setDlg();
  };
  const P = {
    '': () => {
      show('Réglages', `<h3 class="sh">Mes données</h3>${sBox(sRow('data-a="hist"', sico('hist', 'var(--c1)'), 'Historique', 'Les mois passés, avec leurs totaux'), sRow('data-p="save"', sico('save', 'var(--c6)'), 'Sauvegarde', 'Enregistrer ou restaurer tes données'))}
      <h3 class="sh">Affichage</h3>${sBox(sRow('data-p="btn"', `<span class="mini">${pic(kind)}</span>`, 'Bouton du milieu', ORBS[kind]), sRow('data-p="lim"', sico('lim', 'var(--c4)'), 'Couleurs et découvert', `Rouge sous ${eur0(lim.red)}, vert dès ${eur0(lim.green)}`))}
      <h3 class="sh">Alertes</h3>${sBox(sRow('data-p="app"', sico('app', 'var(--c1)'), 'Annonces dans l’appli', c.soon === false ? (c.recap === false ? 'Désactivées' : 'Bilan de la semaine') : `Paiements ${span7()} jours avant`), sRow('data-p="tel"', sico('tel', 'var(--c2)'), 'Rappels du téléphone', `${WHEN[r.days]}, à ${r.hour} h`))}
      <h3 class="sh">Banques</h3>${sBox(sRow('data-p="bank"', sico('bank', 'var(--c3)'), 'Mes banques', bankSum()))}
      <h3 class="sh">Protection</h3>${sBox(sRow('data-p="sec"', sico('sec', 'var(--c6)'), 'Sécurité', lock ? `Code actif${bio ? ', Face ID ou empreinte' : ''}` : 'Aucun code'))}
      ${sBox(canInstall() && sRow('data-a="install"', '', 'Installer l’appli', 'Une icône sur ton écran d’accueil'), sRow('data-a="logout"', '', 'Déconnexion', '', '', 'danger'))}`);
      form.querySelectorAll('[data-p]').forEach(b => b.onclick = () => setDlg(b.dataset.p));
    },
    save: () => show('Sauvegarde', `<p class="note">Un fichier avec toutes tes dépenses, tes achats et tes pointages. Garde-le en lieu sûr.</p>${sBox(sRow('data-a="json"', sico('save', 'var(--c6)'), 'Tout sauvegarder', 'Fichier JSON', ''))}<label>Restaurer une sauvegarde<input type="file" id="imp" accept=".json,application/json"></label>`),
    btn: () => {
      show('Bouton du milieu', `<p class="note">Choisis son dessin. Il change de couleur selon le solde actuel de ton compte courant.</p><div class="orbs">${Object.entries(ORBS).map(([k, t]) => `<label><input type="radio" name="sO" value="${k}" ${k === kind ? 'checked' : ''}><span>${pic(k)}</span>${t}</label>`).join('')}</div>`);
      form.onchange = e => { if (e.target.name === 'sO') saveSet({ btn: e.target.value }); };
    },
    lim: () => {
      const lv = (id, t, v) => `<label>${t}<input id="${id}" inputmode="text" autocomplete="off" value="${v < 0 ? '-' : ''}${field(Math.abs(v))}"></label>`;
      show('Couleurs et découvert', `<p class="note">Le bouton du milieu suit le solde actuel de ton compte courant. Le message en haut de l’écran Courant suit le solde prévu en fin de mois.</p><div class="lims" id="lims"></div>${lv('sV', 'Découvert autorisé', lim.od)}<div class="two">${lv('sR', 'Rouge en dessous de', lim.red)}${lv('sG', 'Vert à partir de', lim.green)}</div>
      ${sBox(sSw('sE', lim.early, 'Prévenir plus tôt', 'Message orange aussi si un paiement proche n’est pas couvert, ou si la CB va trop vite'))}<div class="act"><button class="pink">Enregistrer</button></div>`, () => {
        const red = amt('sR'), green = amt('sG'), od = amt('sV'); if (red == null || green == null || od == null) return 'Indique des montants valides.'; if (green < red) return 'Le seuil vert doit être au moins égal au seuil rouge.';
        saveSet({ od: Math.abs(od), red, green, early: $('#sE').checked }); setDlg(); $('#setMsg').textContent = 'Seuils enregistrés.'; return false;
      }, () => { const a = amt('sR'), b = amt('sG'), ok = a != null && b != null && b >= a; $('#lims').innerHTML = ok ? `<span data-s="bad">sous ${eur0(a)}</span>${b > a ? '<span data-s="warn">entre les deux</span>' : ''}<span data-s="good">${eur0(b)} et plus</span>` : ''; });
      let od0 = lim.od; $('#sV').addEventListener('input', () => { const v = amt('sV'); if (v == null) return; if (amt('sR') === -od0 || amt('sR') === 0) { $('#sR').value = v ? `-${field(Math.abs(v))}` : field(0); od0 = Math.abs(v); } });
    },
    app: () => {
      const soon = c.soon !== false;
      show('Annonces dans l’appli', `${sBox(sSw('sS', soon, 'Paiements à venir', 'Affichés en haut de l’accueil'), soon && sSel('sN', span7(), 'M’avertir', [[3, '3 jours avant'], [7, '7 jours avant'], [14, '14 jours avant']]))}${sBox(sSw('sB', c.recap !== false, 'Bilan de la semaine', 'Proposé le dimanche et le lundi'))}`);
      form.onchange = e => { const { id, checked, value } = e.target; if (id === 'sS') { saveSet({ soon: checked }); setDlg('app'); $('#sS').focus(); } if (id === 'sN') saveSet({ span: +value }); if (id === 'sB') saveSet({ recap: checked }); };
    },
    tel: () => {
      show('Rappels du téléphone', `${sBox(sSel('sD', r.days, 'Me prévenir', WHEN.map((t, i) => [i, t])), sSel('sH', r.hour, 'Heure', [8, 9, 12, 18, 19, 20].map(x => [x, `${x} h`])), sSw('sM', r.amounts, 'Afficher les montants'))}
      <h3 class="sh">Agenda</h3>${sBox(sRow('id="sA"', sico('tel', 'var(--c2)'), 'Ajouter mes rappels', 'Le plus fiable, à l’heure choisie'))}
      <h3 class="sh">Notifications de l’appli</h3>${canNotify ? sBox(sSw('sP', notifyOn(), 'Sur cet appareil', 'L’appli doit être installée. Le téléphone choisit l’heure d’envoi.')) : '<p class="note">Ce navigateur ne permet pas à l’appli d’en envoyer quand elle est fermée. L’agenda s’en charge.</p>'}`);
      form.onchange = async e => {
        const { id, checked, value } = e.target; if (id === 'sM') saveSet({ amounts: checked });
        if (id === 'sD' || id === 'sH') { saveSet(id === 'sD' ? { days: +value } : { hour: +value }); $('#setMsg').textContent = 'Si tes rappels sont déjà dans l’agenda, ajoute-les de nouveau.'; }
        if (id === 'sP') { if (checked) { $('#setMsg').textContent = ''; await notifyStart(); if ($('#sP')) $('#sP').checked = notifyOn(); } else await notifyOff(); }
      };
      $('#sA').onclick = remindDlg;
    },
    bank: () => {
      const on = Object.values(bank).some(B.linked), old = $('#bkPage') && $('#setMsg').textContent;
      show('Mes banques', `<p class="note" id="bkPage">Lecture seule. Aucun virement n’est possible depuis l’appli.</p>${Object.entries(B.BANKS).map(([k, t]) => { const st = bank[k], need = B.needsLink(st);
        return `<h3 class="sh">${t}</h3><p class="note bkst">${esc(B.status(st))}</p>${sBox(...(B.linked(st) ? st.accounts ?? [] : []).map(a => `<label class="srow bk"><span>${esc(B.accountName(a))}<small class="num">${a.bal == null ? 'Solde inconnu' : `${eur(balOf(k, st, a).bal)}<br>${balOf(k, st, a).text}`}</small></span><select data-role="${esc(a.id)}">${ROLES.map(([v, x]) => `<option value="${v}" ${v === R.roles(bank, bankCfg.roles)[a.id] ? 'selected' : ''}>${x}</option>`).join('')}</select></label>${a.all?.length && ['courant', 'conso'].includes(R.roles(bank, bankCfg.roles)[a.id]) ? sRow(`data-pick="${esc(a.id)}"`, '', 'Ce montant est faux ?', 'Choisis celui que ta banque affiche') : ''}`), sRow(`data-bk="${k}"`, '', !B.linked(st) ? 'Relier' : need ? 'Reconnecter' : 'Renouveler l’accord'), B.linked(st) && sRow(`data-bkoff="${k}"`, '', 'Déconnecter', '', '', 'danger'))}`; }).join('')}
      ${B.linked(bank.bp) ? `<h3 class="sh">Virements d’épargne</h3><p class="note">Le nom qui revient dans les virements de chaque épargne, comme ta banque l’écrit. Il sert dans les deux sens et reste dans tes données privées.</p>${[['tirelire', 'Tirelire'], ['livret', 'Livret']].map(([k, t]) => `<label class="bkpot">${t}<input data-pot="${k}" maxlength="80" autocomplete="off" autocapitalize="off" value="${esc(bankCfg.names?.[k] ?? '')}"></label>`).join('')}` : ''}
      ${on ? `<h3 class="sh">Pointage</h3>${sBox(sSw('bkA', autoOn(), 'Pointer tout seul', 'Seulement ce qui est sûr. Le reste t’est demandé.'))}${autoRow()}<div class="sbox" id="bkRead">${readRow()}<div id="bkSt" role="status">${readState()}</div></div>${canPush ? sBox(sSw('bkP', pushOn(), 'Me prévenir d’une déconnexion', 'Sur cet appareil, même appli fermée')) : ''}` : ''}`);
      if (old) $('#setMsg').textContent = old;
      form.querySelectorAll('[data-bk]').forEach(b => b.onclick = () => bankLink(b.dataset.bk));
      form.querySelectorAll('[data-bkoff]').forEach(b => b.onclick = () => sure(`Déconnecter ${B.BANKS[b.dataset.bkoff]} ?`, 'L’appli ne lira plus tes comptes dans cette banque. Pour la relier, il faudra redonner ton accord.', 'Déconnecter', () => bankOff(b.dataset.bkoff), 'unlink'));
      if (on) $('#bkNow').onclick = bankRead;
      form.querySelectorAll('[data-pick]').forEach(b => b.onclick = () => pickDlg(b.dataset.pick));
      if ($('#rvAuto')) $('#rvAuto').onclick = () => autoDlg(() => setDlg('bank'));
      form.onchange = async e => { if (e.target.dataset.role) {
        // Un seul compte courant : l'ancien prend le rôle laissé par le nouveau
        const id = e.target.dataset.role, all = R.roles(bank, bankCfg.roles), old = e.target.value === 'courant' && Object.keys(all).find(k => k !== id && all[k] === 'courant'); saveRoles({ [id]: e.target.value, ...(old && { [old]: all[id] === 'courant' ? 'tirelire' : all[id] }) }); } if (e.target.id === 'bkA') guard(setDoc(doc(db, 'config', 'bank'), { hand: !e.target.checked }, { merge: true })); if (e.target.dataset.pot) { guard(setDoc(doc(db, 'config', 'bank'), { names: { [e.target.dataset.pot]: e.target.value.trim() } }, { merge: true })); $('#setMsg').textContent = 'Libellé enregistré.'; } if (e.target.id === 'bkP') { if (e.target.checked) await pushStart(); else await pushOff(); if ($('#bkP')) $('#bkP').checked = pushOn(); } };
    },
    sec: () => show('Sécurité', lock ? `<p class="note">Ton code est demandé à chaque ouverture, et après 4 minutes sans activité. Actualiser la page ne le redemande pas.</p>${sBox(sRow('data-a="lockNow"', sico('sec', 'var(--c6)'), 'Verrouiller maintenant', '', ''))}${sBox(sRow('data-a="pinNew"', ai('pen'), 'Changer le code', K.size(lock) < K.LEN ? 'Passe à 6 chiffres, plus sûr' : ''), bioOk && sRow('data-a="bio"', K.FINGER, 'Face ID ou empreinte', 'Sur cet appareil', `<span class="sw ${bio ? 'on' : ''}" aria-hidden="true"></span>`).replace('<button', `<button role="switch" aria-checked="${!!bio}"`))}${sBox(sRow('data-a="pinOff"', ai('trash'), 'Supprimer le code', '', '', 'danger'))}`
      : `<p class="note">Un code à 6 chiffres protège l’appli, même si quelqu’un a ton téléphone en main.</p>${sBox(sRow('data-a="pinNew"', sico('sec', 'var(--c6)'), 'Créer un code'))}`),
  };
  P[page]();
}

/* ---------- Banques ---------- */
const FB = 'https://www.gstatic.com/firebasejs/13.5.1/';
async function bankCall(name, data = {}) {
  const F = await import(`${FB}firebase-functions.js`), f = F.getFunctions(fbApp, 'europe-west1');
  if (location.hostname === 'localhost') F.connectFunctionsEmulator(f, 'localhost', 5001);
  return (await F.httpsCallable(f, name, { timeout: 3e5 })(data)).data;
}
const bankErr = e => ({ 'functions/not-found': 'Le serveur bancaire n’est pas encore installé.', 'functions/internal': 'Le serveur bancaire ne répond pas. Vérifie ta connexion.', 'functions/deadline-exceeded': 'La banque met trop de temps à répondre. Réessaie plus tard.' })[e.code] ?? (e.code?.startsWith('functions/') ? e.message.replace(/ \[\d+\]$/, '') : 'Impossible de joindre le serveur bancaire.');
const bankSay = t => { if (dlg.open && $('#bkPage')) $('#setMsg').textContent = t; else toast(t); };
const bankSum = () => { const l = Object.entries(B.BANKS).filter(([k]) => B.linked(bank[k])), bad = l.filter(([k]) => B.needsLink(bank[k])); return bad.length ? `${bad.map(x => x[1]).join(' et ')} à reconnecter` : l.length ? l.map(x => x[1]).join(' et ') : 'Aucune reliée'; };
const bankCard = () => (B.linked(bank.bp) && bank.bp.accounts?.length && loaded.g && !R.confirmed(bank, bankCfg.roles) ? '<div class="warn"><span>Quel est ton compte courant ? Sans ta réponse, l’appli n’utilise pas Banque Populaire.</span><span><button data-a="mainAcc">Choisir</button></span></div>' : '') + Object.entries(B.BANKS).map(([k, t]) => B.notice(bank[k], t)).filter(Boolean).map(n => `<div class="warn"><span>${esc(n.text)}</span><span><button data-a="banks">${n.act}</button></span></div>`).join('');
let bankBusy = false;
const bankDo = async (wait, fn) => { if (bankBusy) return; bankBusy = true; bankSay(wait); try { await fn(); } catch (e) { console.warn(e.code); bankSay(bankErr(e)); } finally { bankBusy = false; } };
const bankGo = (k, name) => bankDo('Ouverture de ta banque…', async () => { const { url } = await bankCall('banqueConnecter', { bank: k, name }); if (!url?.startsWith('https://')) throw new Error('adresse'); location.href = url; });
const bankLink = k => bankDo('Recherche de ta banque…', async () => {
  const l = await bankCall('banqueListe', { bank: k });
  if (!l.length) return bankSay('Cette banque n’est pas disponible pour le moment.');
  const same = l.find(x => x.name === bank[k]?.name) ?? (l.length === 1 ? l[0] : null);
  if (same) return void setTimeout(() => bankGo(k, same.name));
  setDlg('bank'); bankSay('');
  $('#bkPage').outerHTML = `<div id="bkPage"><h3 class="sh">Choisis ta région</h3><br>${sBox(...l.map((x, i) => sRow(`data-i="${i}"`, '', esc(x.name))))}</div>`; form.scrollTop = dlg.scrollTop = 0;
  form.querySelectorAll('#bkPage ~ :not(#setMsg, .err)').forEach(x => { x.hidden = true; });
  form.querySelectorAll('#bkPage [data-i]').forEach(b => b.onclick = () => bankGo(k, l[b.dataset.i].name));
});
const bankOff = k => bankDo('Déconnexion…', async () => {
  // Sans la banque, l'appli reprend son propre calcul : on le cale sur le dernier solde connu de la Tirelire
  if (S.live?.pot && k === lead('tirelire')?.bank) guard(setDoc(doc(db, 'config', 'main'), { tirelire: C.r2((S.config.tirelire ?? 0) + C.savingsBalances(S).tirelire - C.savingsBalances({ ...S, live: null }).tirelire) }, { merge: true }));
  const { closed } = await bankCall('banqueDeconnecter', { bank: k }); bankSay(closed ? `${B.BANKS[k]} est déconnectée.` : `${B.BANKS[k]} est retirée de l’appli. Retire aussi l’accès dans l’espace client de ta banque.`); });
/** Lecture demandée à la main : null, { run } pendant, puis { ok, title, text, at }. Affichée dans la carte « Actualiser ». */
let read = null;
const readRow = () => { const h = B.byHand(bank); return read?.run
  ? sRow('id="bkNow" disabled aria-busy="true"', sico('sync', 'var(--main)'), 'Actualisation en cours…', Object.entries(B.BANKS).filter(([k]) => B.linked(bank[k])).map(x => x[1]).join(' et '), '', 'run')
  : sRow(`id="bkNow" ${h.left ? '' : 'disabled'}`, sico('sync', 'var(--c3)'), 'Actualiser', h.text, '', h.left ? '' : 'off'); };
const readState = () => read?.run ? '<span class="bkbar"></span>' : read && Date.now() - read.at < 6e5 ? `<div class="bkres ${read.ok ? '' : 'ko'}">${sico(read.ok ? 'done' : 'oops', read.ok ? 'var(--c6)' : 'var(--bad)')}<span>${read.title} à ${B.hm(read.at)}<small>${esc(read.text)}</small></span></div>` : '';
const readSet = x => { read = x; if (!dlg.open || !$('#bkRead')) return void (x.run || toast(x.ok ? `Banques actualisées. ${x.text}` : x.text)); $('#bkNow').outerHTML = readRow(); $('#bkNow').onclick = bankRead; $('#bkSt').innerHTML = readState(); if (!x.run) $('#bkSt').scrollIntoView({ block: 'nearest' }); };
async function readNow() {
  const end = (ok, title, text) => readSet({ ok, title, text, at: Date.now() });
  readSet({ run: true });
  try {
    const r = Object.values(await bankCall('banqueLire')).filter(x => x.state !== 'off'), n = r.reduce((s, x) => s + x.added, 0), cut = r.some(x => x.state === 'cut');
    if (cut || r.some(x => x.state === 'error')) end(false, 'Lecture incomplète', cut ? 'Une banque est déconnectée.' : 'Une banque ne répond pas. L’appli réessaiera toute seule.');
    else if (r.length && r.every(x => x.quota)) end(false, 'Pas de lecture', B.byHand(bank).text);
    else end(true, 'Terminé', n ? `${n} ${n > 1 ? 'nouvelles opérations' : 'nouvelle opération'}.` : 'Tout est à jour, rien de nouveau.');
  } catch (e) { console.warn(e.code); end(false, 'Échec', bankErr(e)); }
}
const bankRead = async () => { if (bankBusy || !B.byHand(bank).left) return; bankBusy = true; $('#setMsg').textContent = ''; try { await readNow(); } finally { bankBusy = false; } };
// Le code de retour ne sert qu'une fois : on le retire de l'adresse, puis on attend que l'appli soit déverrouillée
let back = B.comeback(location.search);
if (back) history.replaceState(null, '', location.pathname + location.hash);
function bankBack() {
  const b = back; back = null; if (!b) return;
  if (b.error) return toast('Connexion à la banque annulée.');
  bankDo('Connexion à ta banque…', async () => { const { bank: k, accounts } = await bankCall('banqueTerminer', b); toast(`${B.BANKS[k]} est reliée, ${accounts} ${accounts > 1 ? 'comptes' : 'compte'}. Lecture en cours…`); await readNow(); setDlg('bank'); });
}

/* ---------- Opérations reconnues ---------- */
const ROLES = [['courant', 'Compte courant'], ['conso', 'Compte conso'], ['tirelire', 'Tirelire'], ['livret', 'Livret'], ['none', 'Ne pas suivre']];
let found = null, rvNote = null;
/** Tant que le compte courant n'est pas choisi, on n'utilise aucun compte de Banque Populaire : le type annoncé par la banque peut être faux */
const rolesNow = () => R.confirmed(bank, bankCfg.roles) ? bankCfg.roles : { ...bankCfg.roles, ...Object.fromEntries((bank.bp?.accounts ?? []).map(a => [a.id, 'none'])) };
const saveRoles = roles => { bankCfg = { ...bankCfg, roles: { ...bankCfg.roles, ...roles } }; guard(setDoc(doc(db, 'config', 'bank'), { roles }, { merge: true })); bankShow(); };
const balOf = (k, st, a) => V.shown(k, st, a, bankCfg.pick?.[a.id], bankTx);
/** Tous les montants que la banque envoie pour ce compte : il touche celui qu'il voit chez elle, et l'appli suivra toujours ce solde-là */
function pickDlg(id) {
  const [k, st] = Object.entries(bank).find(([, x]) => x.accounts?.some(a => a.id === id)), a = st.accounts.find(x => x.id === id), by = new Map();
  for (const o of V.options(st, a, bankTx)) by.set(o.bal, by.get(o.bal) ?? o);
  const l = [...by.values()], now = bankCfg.pick?.[id], cur = balOf(k, st, a).bal;
  openDlg(`<h2 tabindex="-1">Quel est le bon montant ?</h2><p>Ouvre l’appli ${B.BANKS[k]} et touche ici le même montant${a.balAt ? `, ${readAt(a.balAt)}` : ''}. S’il n’y est pas, fais une capture de cet écran.</p>
  ${sBox(...l.map((o, i) => sRow(`data-m="${i}"`, '', `<span class="num">${eur(o.bal)}</span>`, `${esc(o.text)}${o.bal === cur ? ', affiché en ce moment' : ''}`)), now && sRow('data-m="-1"', '', 'Laisser l’appli choisir'))}`, () => false);
  form.querySelectorAll('[data-m]').forEach(b => b.onclick = () => {
    const o = l[+b.dataset.m], pick = { [id]: o?.key ?? null }; bankCfg = { ...bankCfg, pick: { ...bankCfg.pick, ...pick } };
    guard(setDoc(doc(db, 'config', 'bank'), { pick }, { merge: true })); render(); setDlg('bank'); toast(o ? `Noté : ${eur(o.bal)}.` : 'L’appli choisit de nouveau.');
  });
}
/** Choix du compte courant, avec de quoi reconnaître chaque compte */
function mainDlg() {
  const l = bank.bp?.accounts ?? [], last = a => bankTx.filter(t => t.c === a.id).sort((x, y) => x.d < y.d ? 1 : -1)[0];
  openDlg(`<h2 tabindex="-1">Quel est ton compte courant ?</h2><p>Voici tes comptes chez Banque Populaire. Touche celui où arrive ton salaire.</p>
  ${sBox(...l.map((a, i) => { const t = last(a); return sRow(`data-m="${i}"`, '', `${esc(B.accountName({ ...a, type: '' }))} · ${a.bal == null ? 'solde inconnu' : eur(a.now ?? a.bal)}`, t ? `Dernière opération : ${esc(t.n.slice(0, 50))}, ${eur(t.a)}, ${dayName(t.d, { day: 'numeric', month: 'short' })}` : 'Aucune opération lue'); }), sRow('data-m="-1"', '', 'Il n’est pas dans la liste'))}`, () => false);
  form.querySelectorAll('[data-m]').forEach(b => b.onclick = () => {
    const i = +b.dataset.m; dlg.close(); saveRoles(R.rolesFor(l, l[i]?.id));
    toast(i < 0 ? 'Noté. Dans Mes banques, renouvelle l’accord et coche aussi ton compte courant.' : 'Compte courant enregistré.');
  });
}
const bankOpts = () => ({ bank, chosen: rolesNow(), rules: bankCfg.rules, names: bankCfg.names });
/** Propositions du moment, calculées une fois par affichage */
const finds = () => found ??= bankTx.length || Object.keys(bank).length ? { list: R.propose(S, bankTx, bankOpts()), days: R.learnDays(S, bankTx, bankOpts()) } : { list: [], days: [] };
const learn = (key, rule) => { if (key) guard(setDoc(doc(db, 'config', 'bank'), { rules: { [key]: { i: deleteField(), c: deleteField(), n: deleteField(), s: deleteField(), ...rule } } }, { merge: true })); };
const plural = (n, a, b) => `${n} ${n > 1 ? b : a}`;
function foundCard() {
  const { list, days } = finds(), n = list.length, ok = list.filter(p => p.sure).length; if (!n && !days.length) return '';
  return `<button class="card news" data-a="review">${sico('bank', 'var(--c3)')}<span>${n ? plural(n, 'opération à vérifier', 'opérations à vérifier') : 'Des jours de passage ont été trouvés'}<small>${ok ? `${plural(ok, 'reconnue, prête', 'reconnues, prêtes')} à valider` : n ? 'Relie-les à tes dépenses' : 'Pour t’annoncer tes prochains paiements'}</small></span></button>`;
}
const noon = d => new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8), 12).getTime();
const txIds = p => p.txs.map(t => t.id), lastDay = p => p.txs.at(-1).d;
// Une annulation peut servir plus tard : elle est gardée en texte, et DEL y marque les champs à effacer
const DEL = '\u0000';
const revive = x => x === DEL ? deleteField() : Array.isArray(x) || !x || typeof x !== 'object' ? x : Object.fromEntries(Object.entries(x).map(([k, v]) => [k, revive(v)]));
const undoAll = list => { const b = writeBatch(db); for (const [path, d] of [...list].reverse()) b.set(doc(db, ...path), revive(d), { merge: true }); guard(b.commit()); };
/** Remet un objet comme avant : les champs ajoutés sont retirés */
const undoTo = (old, now) => old ? { ...Object.fromEntries(Object.keys(now).map(k => [k, DEL])), ...old } : DEL;
/** Enregistre des propositions en une seule fois, avec de quoi tout annuler. auto : pointées par l'appli, sans passer par la liste */
function accept(ps, auto = false) {
  const more = !auto && dlg.open && finds().list.length > ps.length;
  const b = writeBatch(db), back = [], log = {};
  for (const p of ps) {
    const mine = [], put = (path, data, undo) => { b.set(doc(db, ...path), data, { merge: true }); mine.push([path, undo]); };
    const mo = S.months[p.m] ?? {}, tx = txIds(p), key = p.txs.length === 1 && !p.pot ? R.labelKey(p.txs[0].n) : '', named = p.txs.length === 1 ? p.txs[0].lib : '', lib = o => named && !o?.lib ? { lib: named } : {}, unlib = o => named && !o?.lib ? { lib: DEL } : {};
    if (p.kind === 'no') put(['bankTx', p.txs[0].d.slice(0, 7)], { t: { [tx[0]]: { l: 'no' } } }, { t: { [tx[0]]: { l: p.txs[0].l ?? DEL } } });
    else if (p.kind === 'buy') { put(['conso', p.m], { e: { [p.id]: { ok: true, tx, ...lib(p.e) } } }, { e: { [p.id]: { ok: !!p.e.ok, tx: DEL, ...unlib(p.e) } } }); learn(key, { c: p.e.c, n: p.e.n }); }
    else if (p.kind === 'sub') { const id = p.item.id; put(['conso', p.m], { e: { [id]: p.done ? { a: p.real, ok: true, tx, ...lib(p.done) } : subBuy(p.item, p.real, p.txs[0].d, { tx, bk: true, ...lib() }) } }, { e: { [id]: p.done ? { a: p.done.a, ok: !!p.done.ok, tx: DEL, ...unlib(p.done) } : DEL } }); learn(key, { i: id }); }
    // Le même identifiant sur tous les appareils : un achat ne peut pas être créé deux fois
    else if (p.kind === 'new') { const id = `b${tx[0]}`; put(['conso', p.m], { e: { [id]: { d: p.txs[0].d, a: p.amount, ...(auto && p.q ? { c: 'Autre', q: true } : { c: p.c }), n: p.name, at: Date.now(), ok: true, s: null, tx, ...lib() } } }, { e: { [id]: DEL } }); }
    else if (p.kind === 'save') { const id = p.item.id, old = mo.done?.[id], now = { at: old?.at ?? noon(lastDay(p)), ...p.set, tx: [...(old?.tx ?? []), ...tx] }; put(['months', p.m], { done: { [id]: now } }, { done: { [id]: undoTo(old, now) } }); }
    else if (p.kind === 'move') put(['months', p.m], { moves: { [tx[0]]: { at: noon(lastDay(p)), livret: p.livret, tirelire: p.tirelire } } }, { moves: { [tx[0]]: DEL } });
    else if (p.kind === 'salary') {
      const id = p.item.id, chg = Math.abs(p.amount - C.amountAt(p.item, p.m, mo)) > .004, own = p.opening != null && mo.opening == null;
      put(['months', p.m], { done: { [id]: { at: noon(lastDay(p)), tx } }, ...(own && { opening: p.opening }), ...(chg && { amt: { [id]: p.amount } }) }, { done: { [id]: undoTo(mo.done?.[id], { at: 1, tx }) }, ...(own && { opening: DEL }), ...(chg && { amt: { [id]: mo.amt?.[id] ?? DEL } }) });
      learn(key, { i: id });
    } else {
      const done = {}, was = {}, one = p.ids.length === 1, id = p.ids[0], old = mo.amt?.[id], real = p.kind === 'line' || p.real != null ? (p.add ? C.r2(p.amount + p.real) : p.real) : null;
      for (const i of p.ids) { const o = mo.done?.[i]; done[i] = { ...(o ? { ...o, tx: [...(o.tx ?? []), ...tx] } : { at: noon(lastDay(p)), tx, ...(p.pot && { pot: p.pot }) }), ...(one && !o?.tx?.length && lib(o)) }; was[i] = undoTo(o, done[i]); }
      const chg = one && real != null && Math.abs(real - p.amount) > .004;
      put(['months', p.m], { done, ...(chg && { amt: { [id]: real } }) }, { done: was, ...(chg && { amt: { [id]: old ?? DEL } }) });
      if (one && id !== C.consoItem(S)?.id && !p.item) learn(key, { i: id });
    }
    back.push(...mine);
    if (auto) {
      // l: 'a' reste après une annulation : l'appli ne repointe pas toute seule ce que tu as refusé
      for (const t of p.txs) b.set(doc(db, 'bankTx', t.d.slice(0, 7)), { t: { [t.id]: { l: 'a' } } }, { merge: true });
      log[tx[0]] = { at: Date.now(), d: lastDay(p), a: rvAmount(p), n: rvName(p), w: p.kind === 'link' ? 'Déjà pointé, relié' : rvWhat(p), c: rvCat(p), tx, u: JSON.stringify(mine) };
    }
  }
  if (auto) {
    for (const [k, e] of Object.entries(bankCfg.auto ?? {})) if (Date.now() - e.at > 45 * 864e5) log[k] = deleteField();
    b.set(doc(db, 'config', 'bank'), { auto: log }, { merge: true });
  }
  guard(b.commit());
  const undo = () => undoAll(back), text = auto ? `${plural(ps.length, 'opération pointée', 'opérations pointées')} d’après ta banque.` : ps.length > 1 ? `${ps.length} opérations validées.` : ps[0].kind === 'no' ? 'Opération ignorée.' : `${rvName(ps[0])} : validé.`;
  // S'il en reste, on revient à la liste, avec l'annulation à portée de main
  if (more) { rvNote = { text, undo }; found = null; reviewDlg(); } else { if (!auto) dlg.close(); toast(text, undo); }
}

/* Pointage automatique : seulement ce qui est sûr, une fois les données relues sur le serveur */
let autoT, autoFresh = false, autoBusy = false;
const autoOn = () => !bankCfg.hand;
function autoSoon() { clearTimeout(autoT); autoT = setTimeout(autoRun, 1200); }
async function autoRun() {
  const ready = () => open && !document.hidden && !dlg.open && S.items.length && ['i', 'm', 'c', 'x', 't', 'g'].every(k => loaded[k]), wrong = () => R.confirmed(bank, bankCfg.roles) ? R.misplaced(S, bankTx, bankOpts()) : [];
  if (autoBusy || !ready() || !(wrong().length || (autoOn() && finds().list.some(p => p.sure)))) return;
  if (!autoFresh) {
    // Une copie locale en retard pourrait faire repointer ce qui l'est déjà
    autoBusy = true;
    try { await Promise.all([...['items', 'months', 'conso', 'bankTx'].map(c => getDocsFromServer(collection(db, c))), getDocFromServer(doc(db, 'config', 'bank'))]); autoFresh = true; autoSoon(); } catch (e) { console.warn(e.code); } finally { autoBusy = false; }
    return;
  }
  const bad = wrong(); if (bad.length) return unplace(bad);
  accept(finds().list.filter(p => p.sure).slice(0, 80), true);
}
/** Retire ce qui a été pointé depuis un compte pris à tort pour le compte courant */
function unplace(bad) {
  const b = writeBatch(db), rules = {};
  for (const x of bad) {
    const mo = S.months[x.m];
    if (x.move) b.set(doc(db, 'months', x.m), { moves: { [x.move]: deleteField() } }, { merge: true });
    else b.set(doc(db, 'months', x.m), { done: { [x.id]: x.drop ? deleteField() : { tx: x.keep.length ? x.keep : deleteField() } }, ...(x.amt && { amt: { [x.id]: deleteField() } }), ...(x.drop && x.id === salary()?.id && mo.opening != null && { opening: deleteField() }) }, { merge: true });
    for (const t of x.txs) { b.set(doc(db, 'bankTx', t.d.slice(0, 7)), { t: { [t.id]: { l: deleteField() } } }, { merge: true }); const k = R.labelKey(t.n); if (k && bankCfg.rules?.[k]) rules[k] = deleteField(); }
  }
  if (Object.keys(rules).length) b.set(doc(db, 'config', 'bank'), { rules }, { merge: true });
  guard(b.commit()); toast(`${plural(bad.length, 'pointage retiré', 'pointages retirés')} : l’opération venait d’un autre compte.`);
}
document.addEventListener('visibilitychange', () => { autoFresh = false; if (!document.hidden) autoSoon(); });
const autoRow = () => { const n = R.autoDone(S, bankCfg.auto).length; return n ? sBox(sRow('id="rvAuto"', sico('bank', 'var(--c3)'), 'Pointées par l’appli', plural(n, 'opération, à revoir ou annuler', 'opérations, à revoir ou annuler'))) : ''; };
/** Ce que l'appli a pointé d'elle-même, avec de quoi l'annuler */
function autoDlg(back = reviewDlg) {
  const l = R.autoDone(S, bankCfg.auto).map(e => ({ ...e, n: onlyTx(e)?.lib || e.n }));
  openDlg(`<div class="shead"><button type="button" id="sBack" aria-label="Retour"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 6l-6 6 6 6"/></svg></button><h2 tabindex="-1">Pointées par l’appli</h2><button type="button" data-a="close" aria-label="Fermer"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.500 6.500l11 11M17.500 6.500l-11 11"/></svg></button></div><div id="auPage"><p class="note">Une opération annulée revient dans « À confirmer ». L’appli ne la pointera plus toute seule.</p>
  ${l.length ? sBox(...l.map((e, i) => `<div class="srow bk">${icon(e.c)}<span>${esc(e.n)}<small>${esc(`${dayName(e.d, { day: 'numeric', month: 'short' })} · ${e.w}`)}</small></span><span class="auR"><b class="num rva">${e.a > 0 ? '+ ' : ''}${eur(e.a)}</b>${e.can ? `<button type="button" class="link" data-u="${i}" aria-label="Annuler ${esc(e.n)}">Annuler</button>` : ''}</span></div>`)) : '<p class="note">Rien pour l’instant.</p>'}</div>`, () => false);
  $('#sBack').onclick = back;
  form.querySelectorAll('[data-u]').forEach(b => b.onclick = () => { undoAll(JSON.parse(l[b.dataset.u].u)); found = null; autoDlg(back); });
}
const rvAmount = p => C.r2(p.txs.reduce((s, t) => s + t.a, 0));
const rvCat = p => p.kind === 'move' || p.kind === 'save' ? 'Épargne' : p.kind === 'salary' || rvAmount(p) > 0 ? 'Rentrées' : p.c ?? p.e?.c ?? p.item?.cat ?? S.items.find(i => i.id === p.ids?.[0])?.cat ?? 'Autre';
const rvName = p => (p.txs.length === 1 && p.txs[0].lib) || p.name || R.niceName(p.txs[0]);
const rvWhat = p => ({ move: 'Virement avec ton épargne', salary: `Salaire de ${mName(p.m, { month: 'long' })}`, save: p.add ? 'Complément d’épargne' : p.amount < p.plan ? `Versement d’épargne, ${eur(p.plan)} prévus` : 'Versement d’épargne', link: 'Déjà pointé, à relier', buy: 'Achat déjà saisi', sub: `Abonnement${p.done ? ' déjà pointé' : ''}${p.real !== p.amount ? `, prévu ${eur(p.amount)}` : ''}`, new: `Nouvel achat, ${p.c}`, other: p.refund ? 'Argent reçu sur le compte conso' : 'Pas reconnue', line: p.add ? 'Complément versé' : p.real !== p.amount ? `Prévu ${eur(p.amount)}` : 'Montant prévu' })[p.kind];
function reviewDlg() {
  const { list, days } = finds(), sure = list.filter(p => p.sure), ask = list.filter(p => !p.sure && p.kind !== 'other'), rest = list.filter(p => p.kind === 'other');
  const box = (l, k) => sBox(...l.map((p, i) => sRow(`data-${k}="${i}"`, icon(rvCat(p)), esc(rvName(p)), esc(`${p.txs[0] ? `${dayName(lastDay(p), { day: 'numeric', month: 'short' })} · ` : ''}${rvWhat(p)}`), `<b class="num rva">${rvAmount(p) > 0 ? '+ ' : ''}${eur(rvAmount(p))}</b>`)));
  openDlg(`<div class="shead"><h2 tabindex="-1">Opérations de la banque</h2><button type="button" data-a="close" aria-label="Fermer"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.500 6.500l11 11M17.500 6.500l-11 11"/></svg></button></div><div id="rvPage">${autoRow()}${rvNote ? `<p class="note rvn" role="status">${esc(rvNote.text)} <button type="button" class="link" id="rvUndo">Annuler</button></p>` : ''}
  ${sure.length ? `<h3 class="sh">Reconnues</h3>${box(sure, 's')}<button type="button" class="pink" id="rvAll">${sure.length > 1 ? `Valider les ${sure.length}` : 'Valider'}</button>` : ''}
  ${ask.length ? `<h3 class="sh">À confirmer</h3>${box(ask, 'q')}` : ''}${rest.length ? `<h3 class="sh">Pas reconnues</h3>${box(rest, 'o')}` : ''}
  ${days.length ? `<h3 class="sh">Jours de passage</h3><p class="note">Trouvés dans tes anciennes opérations. L’appli pourra t’annoncer ces paiements.</p>${sBox(...days.map((d, i) => `<label class="srow"><span>${esc(d.item.name)}<small>le ${d.day === 1 ? '1er' : d.day}, vu ${d.months} mois · ${esc(d.label.slice(0, 40))}</small></span><input type="checkbox" class="sw" role="switch" data-d="${i}" checked></label>`))}<button type="button" id="rvDays">Retenir ces jours</button>` : ''}
  ${list.length || days.length ? '' : '<p class="note">Tout est à jour.</p>'}</div>`, () => false);
  for (const [k, l] of [['s', sure], ['q', ask], ['o', rest]]) form.querySelectorAll(`[data-${k}]`).forEach(b => b.onclick = () => reviewOne(l[b.dataset[k]]));
  if ($('#rvAuto')) $('#rvAuto').onclick = () => autoDlg();
  if (rvNote) $('#rvUndo').onclick = () => { const { undo } = rvNote; rvNote = null; undo(); reviewDlg(); };
  if (sure.length) $('#rvAll').onclick = () => accept(sure);
  if (days.length) $('#rvDays').onclick = () => {
    const l = days.filter((_, i) => form.querySelector(`[data-d="${i}"]`).checked); if (!l.length) return;
    for (const d of l) { patchItem(d.item.id, { day: d.day }); learn(d.key, { i: d.item.id }); }
    dlg.close(); toast(`${plural(l.length, 'jour retenu', 'jours retenus')}.`, () => l.forEach(d => patchItem(d.item.id, { day: d.item.day ?? null })));
  };
}
/** Ouvre la répartition de l'épargne avec ces virements en plus */
function saveTo(item, m, li, ti, pre) { const l = C.monthLines(S, m).find(x => x.item.id === item.id), o = l.done; cur = m; savingsDlg(l, { livret: C.r2(li + (o?.livret ?? 0)), total: C.r2(li + ti + (o?.livret ?? 0) + (o?.tirelire ?? 0)), at: pre.at, tx: [...(o?.tx ?? []), ...pre.tx], key: li && !ti ? pre.key : '', first: pre.first }); }
function reviewOne(p) {
  const t = p.txs[0], conso = t && R.roles(bank, rolesNow())[t.c] === 'conso', a = Math.abs(rvAmount(p)), pre = t && { tx: txIds(p), at: noon(lastDay(p)), key: p.txs.length === 1 ? R.labelKey(t.n) : '' };
  const save = (item, m, li, ti) => saveTo(item, m, li, ti, pre);
  const why = { move: `Un virement entre ton compte courant et ton épargne. Il change ton épargne, pas tes dépenses ni tes rentrées.`,
    salary: 'L’appli va remplir ton salaire et le solde d’avant salaire. Tu vérifies avant d’enregistrer.', save: `${p.livret ? `${eur(p.livret)} vers le livret` : ''}${p.livret && p.tirelire ? ', ' : ''}${p.tirelire ? `${eur(p.tirelire)} vers la tirelire` : ''}. ${p.amount < p.plan && !p.add ? `C’est moins que les ${eur(p.plan)} prévus : l’appli attend la suite. ` : ''}Tu peux changer la répartition avant d’enregistrer.`,
    link: `« ${p.name} » est déjà pointé. L’opération y sera reliée, sans être comptée une seconde fois.`, buy: 'Tu avais déjà saisi cet achat. Il sera pointé, sans être compté une seconde fois.', new: `Cet achat n’est pas encore dans l’appli. Il ira dans « ${p.c} ».`, sub: `${p.done ? `« ${p.name} » est déjà pointé. L’opération y sera reliée, sans être comptée une seconde fois.` : `Pointer l’abonnement « ${p.name} » sur ton compte conso.`}${p.real !== p.amount ? ` Le montant réel, ${eur(p.real ?? 0)} au lieu de ${eur(p.amount ?? 0)}, sera gardé pour ce mois-ci.` : ''}`, other: p.refund ? 'Si c’est un remboursement, choisis la dépense concernée : elle comptera pour ce qu’elle t’a vraiment coûté.' : p.c ? `La dernière fois, tu l’as rattachée à « ${p.c} ».` : 'Rien de prévu ne correspond. Rattache-la au type de dépense que tu veux.',
    line: p.add ? `« ${p.name} » est déjà pointé à ${eur(p.amount)}. Ce virement s’y ajoute.` : p.real !== p.amount ? `Relier à « ${p.name} », prévu à ${eur(p.amount ?? 0)}. Le montant réel sera gardé pour ce mois-ci.` : `Pointer « ${p.name} ».` }[p.kind];
  const mine = p.txs.length === 1 && t.a > 0 && pastAll().find(x => x.id === t.id && T.isRefund(S, x, finds().list));
  const abo = p.txs.length === 1 && t.a < 0 && ['new', 'other'].includes(p.kind);
  const ok = { salary: 'Vérifier et enregistrer', save: 'Vérifier et enregistrer', new: `Ranger dans ${p.c}`, other: p.c ? `Ranger dans ${p.c}` : '' }[p.kind] ?? 'Valider';
  const to = (cls, text) => `<button type="button" class="${cls}" data-to="0">${text}</button>`, more = p.txs.length === 1 && [t && !p.refund && ok ? sRow('id="rvNew"', ai('pen'), conso ? 'Ajouter en modifiant' : 'Ajouter en détaillant') : t && !p.refund ? sRow('id="rvNew"', ai('pen'), conso ? 'Ajouter comme achat' : t.a > 0 ? 'Ajouter comme rentrée' : 'Ajouter comme dépense') : '', mine && !p.refund ? sRow('id="rvRb"', ai('back'), RB, RBSUB) : '', abo ? sRow('id="rvAbo"', ai('loop'), ABO, ABOSUB) : '', sRow('id="rvLib"', ai('pen'), 'Changer le nom'), bankRow(t)];
  if (p.txs.length === 1) openDlg(`${face({ back: 'Retour aux opérations', cat: rvCat(p), name: rvName(p), a: t.a, lines: ['À vérifier', `${t.a > 0 ? 'Reçu' : 'Payé'} ${dayFull(t.d)}`] })}${p.kind === 'new' || (p.kind === 'other' && p.c) ? '' : `<p class="note mid">${esc(why)}</p>`}
  <div class="fpick">${ok ? `<button type="button" class="pink" id="rvOk">${ok}</button>` : p.refund && mine ? `<button type="button" class="pink" id="rvRb">${RB}</button>` : to('pink', 'Choisir le type')}<div>${ok && !p.refund ? to('bi', `${ai('pen')}Autre choix`) : ''}<button type="button" class="bi" data-no="0">${ai('hide')}Ignorer</button></div></div>${settings(`t${t.id}`, 'Autres choix', more)}`, () => false);
  else openDlg(`<div class="shead"><button type="button" id="sBack" aria-label="Retour aux opérations"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 6l-6 6 6 6"/></svg></button><h2 tabindex="-1">${esc(rvName(p))}</h2><button type="button" data-a="close" aria-label="Fermer"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.500 6.500l11 11M17.500 6.500l-11 11"/></svg></button></div>
  ${p.txs.length ? sBox(...p.txs.map(x => `<div class="srow bk"><span>${esc(x.n)}<small>${esc(dayName(x.d, { weekday: 'long', day: 'numeric', month: 'long' }))}</small></span><b class="num">${eur(x.a)}</b></div>`)) : ''}<p class="note">${esc(why)}</p>
  ${ok ? `<button type="button" class="pink" id="rvOk">${ok}</button>` : ''}${mine ? sBox(sRow('id="rvRb"', icon('Rentrées'), RB, RBSUB)) : ''}${t && !p.refund ? sBox(...p.txs.map((x, i) => sRow(`data-to="${i}"`, '', p.txs.length > 1 ? `Rattacher celle de ${eur(Math.abs(x.a))}` : ok ? 'Rattacher à autre chose' : 'Choisir le type')), sRow('id="rvNew"', '', conso ? 'Ajouter en modifiant' : 'Ajouter en détaillant', conso ? '' : t.a > 0 ? 'Une rentrée qui n’était pas prévue' : 'Une dépense qui n’était pas prévue')) : ''}
  ${abo ? sBox(aboRow('rvAbo')) : ''}${p.txs.length === 1 ? sBox(sRow('id="rvLib"', ai('pen'), t.lib ? 'Changer le libellé' : 'Mettre un libellé')) : ''}
  ${t ? sBox(...p.txs.map((x, i) => sRow(`data-no="${i}"`, ai('hide'), p.txs.length > 1 ? `Ignorer celle de ${eur(Math.abs(x.a))}` : 'Ignorer cette opération', '', '', 'danger'))) : ''}`, () => false);
  keepOpen();
  $('#sBack').onclick = reviewDlg;
  if (abo) $('#rvAbo').onclick = () => aboDlg({ t, name: rvName(p), a, d: t.d }, { m: p.m, back: () => reviewOne(p), list: true });
  if (mine) $('#rvRb').onclick = () => rbDlg(mine, { m: p.m, back: () => reviewOne(p), list: true });
  if ($('#rvLib')) $('#rvLib').onclick = () => libDlg({ tx: t, lib: t.lib, base: p.name || R.niceName(t), a: t.a, d: t.d }, v => reviewOne({ ...p, txs: [{ ...t, lib: v }] }));
  if (ok) $('#rvOk').onclick = () => {
    if (p.kind === 'salary') { cur = p.m; return salaryDlg({ a: p.amount, o: p.opening, ...pre }); }
    if (p.kind === 'save') { const o = p.add; return save(p.item, p.m, C.r2(p.set.livret - (o?.livret ?? 0)), C.r2(p.set.tirelire - (o?.tirelire ?? 0))); }
    if (p.kind === 'new') learn(pre.key, { c: p.c, n: p.name });
    if (p.kind === 'other') return link(t, { cat: p.c }, p.m, true);
    accept([p]);
  };
  form.querySelectorAll('[data-no]').forEach(b => b.onclick = () => accept([{ kind: 'no', txs: [p.txs[b.dataset.no]], m: p.m }]));
  if ($('#rvNew')) $('#rvNew').onclick = () => {
    if (conso) return buyDlg(null, { a, d: t.d, c: p.c ?? null, n: p.kind === 'new' ? p.name : R.niceName(t), lib: t.lib, title: 'Ajouter l’achat', ...pre });
    cur = p.m; newDlg(t.a > 0 ? 'in' : 'out', a, { n: t.lib || R.niceName(t), ...pre });
  };
  form.querySelectorAll('[data-to]').forEach(b => b.onclick = () => typeDlg(p.txs[b.dataset.to], { m: p.m, back: () => reviewOne(p), list: true }));
}

/* ---------- Rattacher un mouvement passé à un type de dépense ---------- */
/** Mois où compte une opération ou une date, d'après l'arrivée du salaire */
const payM = () => R.monthly(S, bankTx);
const isConso = t => R.roles(bank, rolesNow())[t.c] === 'conso', isOld = t => t.d.slice(0, 7) < C.firstMonth(S, C.nowMonth()) && !T.owners(S, t.id).length && !finds().list.some(p => p.txs.some(x => x.id === t.id));
/** Écrit une liste de changements en une seule fois. Rend de quoi tout remettre comme avant. */
function change(list) {
  const write = (l, k) => {
    const b = writeBatch(db);
    for (const c of l) {
      const ref = doc(db, ...c.doc), v = c[k];
      if (!c.at.length) v === undefined ? b.delete(ref) : b.set(ref, v);
      else b.set(ref, [...c.at].reverse().reduce((x, f) => ({ [f]: x }), v === undefined ? deleteField() : v), { mergeFields: [new FieldPath(...c.at)] });
    }
    guard(b.commit());
  };
  write(list, 'v'); return () => write([...list].reverse(), 'old');
}
/** list : on vient de la liste à vérifier, on y retourne s'il en reste */
function said(text, undo, list) {
  if (list && finds().list.length > 1) { rvNote = { text, undo }; found = null; reviewDlg(); } else { dlg.close(); toast(text, undo); }
}
function link(t, to, m, list) {
  if (isConso(t)) m = payM()(t);
  const old = isOld(t), name = to.cat ?? (to.buy ? C.buyName(S.conso[to.m].e[to.buy]) : S.items.find(i => i.id === to.id).name);
  const undo = change(old ? T.classify(S, t, to, bankCfg) : T.attach(S, bankTx, t, to, { m, conso: isConso(t), cfg: bankCfg })); navigator.vibrate?.(12);
  said(`Rattachée à « ${name} ».`, undo, list);
}
const shead = (t, close = true) => `<div class="shead"><button type="button" id="sBack" aria-label="Retour"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 6l-6 6 6 6"/></svg></button><h2 tabindex="-1">${t}</h2>${close ? '<button type="button" data-a="close" aria-label="Fermer"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.500 6.500l11 11M17.500 6.500l-11 11"/></svg></button>' : ''}</div>`;
const txBox = t => sBox(`<div class="srow bk"><span>${esc(t.n)}<small>${esc(dayName(t.d, { weekday: 'long', day: 'numeric', month: 'long' }))}</small></span><b class="num">${eur(t.a)}</b></div>`);
const OLD = 'Avant le début de l’appli : ça ne change aucun mois, mais les prochaines du même nom seront reconnues.';
/** Choisir le type : dépenses prévues les plus proches, catégories, puis tout le reste */
function typeDlg(t, { m, back = null, list = false, off = null }) {
  const conso = isConso(t), old = isOld(t), l = T.choices(S, t, { m, conso, old }), near = l.filter(x => x.s >= .8).slice(0, 4), rest = l.filter(x => !near.includes(x)), own = T.owners(S, t.id), now = old ? (t.k?.ok || !conso ? t.k?.c : null) : own[0]?.e?.q ? null : own[0]?.e?.c;
  const cats = t.a > 0 ? [] : conso ? consoCats() : allCats().filter(c => !['Épargne', 'Revenus'].includes(c)).sort((a, b) => a.localeCompare(b, 'fr'));
  const mine = t.a > 0 && pastAll().find(x => x.id === t.id && T.isRefund(S, x, finds().list));
  const row = x => sRow(`data-i="${l.indexOf(x)}"`, icon(x.cat), esc(x.name), esc([x.e ? `Achat noté le ${dayName(x.d, { day: 'numeric', month: 'long' })}` : old ? '' : cap(mName(x.m, { month: 'long' })), eur(x.amount), x.done && !old ? (x.done.tx?.length ? 'déjà pointé, s’y ajoute' : 'déjà pointé') : ''].filter(Boolean).join(', ')));
  openDlg(`${shead(t.a > 0 ? 'À quoi ça correspond ?' : 'Quel type de dépense ?')}<div id="tyPage">${txBox(t)}${old ? `<p class="note">${OLD}</p>` : ''}${mine ? sBox(sRow('id="tyRb"', icon('Rentrées'), RB, RBSUB)) : ''}
  ${near.length ? `<h3 class="sh">${conso ? 'Déjà dans l’appli' : 'Les plus proches'}</h3>${sBox(...near.map(row))}` : ''}
  ${cats.length ? `<fieldset><legend>Par catégorie</legend><div class="chips pick">${cats.map(k => `<button type="button" data-cat="${esc(k)}" class="${k === now ? 'on' : ''}" aria-pressed="${k === now}">${icon(k)}${esc(k)}</button>`).join('')}${conso ? NEWCAT : ''}</div>${conso ? newCatF('<button type="button" class="pink" id="ncOk">Ajouter</button>') : ''}</fieldset>${conso || old ? '' : '<p class="note">Une catégorie seule compte comme une dépense qui n’était pas prévue.</p>'}` : ''}
  ${t.a < 0 ? sBox(aboRow('tyAbo')) : ''}${rest.length ? `<h3 class="sh">${conso ? 'Abonnements et achats notés' : t.a > 0 ? 'Rentrées prévues' : 'Toutes les dépenses prévues'}</h3>${sBox(...rest.map(row))}` : ''}${off ? sBox(sRow('id="tyOff"', ai('unlink'), off.text, off.sub, '', 'danger')) : ''}
  ${t.a > 0 && !conso && !old ? sBox(sRow('id="tyGain"', icon('Rentrées'), 'Une rentrée qui n’était pas prévue')) : ''}</div>`, () => false);
  $('#sBack').onclick = back ?? (() => dlg.close());
  if (conso && cats.length) { newCatOn(); $('#ncOk').onclick = () => { const c = newCat(); if (c) link(t, { cat: c }, m, list); else $('#fNc').focus(); }; }
  form.querySelectorAll('[data-cat]').forEach(b => b.onclick = () => b.dataset.cat === now ? dlg.close() : link(t, { cat: b.dataset.cat }, m, list));
  if (mine) $('#tyRb').onclick = () => rbDlg(mine, { m, back: () => typeDlg(t, { m, back, list }), list });
  if ($('#tyAbo')) $('#tyAbo').onclick = () => aboDlg({ t, name: t.lib || R.niceName(t), a: Math.abs(t.a), d: t.d }, { m, back: () => typeDlg(t, { m, back, list }), list });
  if (off) $('#tyOff').onclick = off.act;
  if ($('#tyGain')) $('#tyGain').onclick = () => link(t, { cat: 'Rentrées' }, m, list);
  form.querySelectorAll('[data-i]').forEach(b => b.onclick = () => {
    const x = l[b.dataset.i], pre = { tx: [t.id], at: noon(t.d), key: R.labelKey(t.n), first: own.length ? () => change(T.detach(S, bankTx, t, bankCfg)) : null };
    // Salaire et épargne se vérifient avant d'enregistrer
    if (!old && x.item?.kind === 'salary' && !x.done) { cur = x.m; return salaryDlg({ a: t.a, o: null, ...pre }); }
    if (!old && x.item?.kind === 'savings' && (!x.done || x.done.tx?.length)) return saveTo(x.item, x.m, Math.abs(t.a), 0, pre);
    link(t, x.to, m, list);
  });
}
const ABO = 'En faire un abonnement', ABOSUB = 'Elle reviendra tous les mois', aboRow = id => sRow(`id="${id}"`, icon('Abonnements'), ABO, ABOSUB);
/** Une dépense « pas prévue » devient un abonnement. x : { t } opération de la banque ou { ref } dépense notée à la main, avec name, a (payé) et d (jour) */
function aboDlg(x, { m, back = null, list = false }) {
  let ew; const { t } = x, old = !!t && isOld(t), conso = t ? isConso(t) : x.ref.k === 'buy', from = T.oneOff(S, x)?.m ?? (conso && !old ? payM()(t) : m), next = old ? from : C.add(from, 1);
  openDlg(`${shead('Nouvel abonnement')}${common({ name: x.name })}${money('fA', 'Montant chaque mois', x.a)}${catGroup({ cat: 'Abonnements', day: +x.d.slice(8) })}${essBox(false)}<p class="note" id="abN"></p>${foot('Créer l’abonnement')}`, () => {
    const c = readCommon(), a = amt('fA'); if (typeof c === 'string') return c;
    if (!(a > 0)) return 'Indique un montant supérieur à zéro.';
    const undo = change(T.subscribe(S, bankTx, x, { name: c.name, cat: c.cat, day: c.day, ess: ew.get(), amount: a }, { id: newId(), m: from, conso, old, cfg: bankCfg })); navigator.vibrate?.(12);
    setTimeout(() => said(`${c.name} : abonnement créé.`, undo, list));
  }, () => {
    ew?.sync(); const a = amt('fA'), d = +val('fD'), when = d >= 1 && d <= 31 ? `le ${dayName(`${next}-${String(Math.min(d, C.daysIn(next))).padStart(2, '0')}`, { day: 'numeric', month: 'long' })}` : `en ${mName(next, { month: 'long' })}`;
    $('#abN').textContent = `${old ? 'Le paiement déjà passé date d’avant le début de l’appli : il ne change aucun mois.' : x.paid === false ? '' : `Les ${eur(x.a)} déjà payés comptent pour ${mName(from, { month: 'long' })}.`} ${old ? 'Premier' : 'Prochain'} paiement prévu ${when}${a > 0 ? ` : ${eur(a)}` : ''}, sur ton compte ${conso ? 'conso' : 'courant'}.`.trim();
  });
  $('#lG').hidden = true; $('#sBack').onclick = back ?? (() => dlg.close());
  ew = essWatch(() => C.isEssential(val('fN'), val('fC'), null), null); form.oninput({});
}
const RB = 'C’est un remboursement', RBSUB = 'Choisir la dépense concernée';
const moveBox = x => x.tx ? txBox(x.tx) : sBox(`<div class="srow bk"><span>${esc(x.base)}<small>${esc(dayName(x.d, { weekday: 'long', day: 'numeric', month: 'long' }))}, noté à la main</small></span><b class="num">${eur(x.a)}</b></div>`);
/** Choisir l'autre côté d'un remboursement : la dépense si x est une rentrée, la rentrée si x est une dépense */
function rbDlg(x, { m, back = null, list = false, n = 20 } = {}) {
  const paid = x.a < 0, l = T.partners(S, pastAll(), x, finds().list), near = l.filter(y => y.s >= 1.5).slice(0, 4), rest = l.filter(y => !near.includes(y)).sort((a, b) => a.d < b.d ? 1 : -1);
  const row = y => sRow(`data-i="${l.indexOf(y)}"`, icon(y.cat), esc(y.name), esc(`${dayName(y.d, { day: 'numeric', month: 'long' })} · ${y.acc === 'conso' ? 'Conso' : 'Courant'}${y.back ? ` · reste ${eur(y.left)}` : ''}`), `<b class="num rva">${y.a > 0 ? '+ ' : ''}${eur(y.a)}</b>`);
  openDlg(`${shead(paid ? 'Quelle rentrée la rembourse ?' : 'Quelle dépense rembourse-t-elle ?')}<div id="tyPage">${moveBox(x)}
  ${near.length ? `<h3 class="sh">Les plus probables</h3>${sBox(...near.map(row))}` : ''}${rest.length ? `<h3 class="sh">${near.length ? 'Toutes les autres' : paid ? 'Tes rentrées' : 'Tes dépenses'}</h3>${sBox(...rest.slice(0, n).map(row))}${rest.length > n ? '<button type="button" class="link" id="rbMore">Voir plus</button>' : ''}` : ''}
  ${l.length ? '' : `<p class="note">${paid ? 'Aucune rentrée à lier pour l’instant. Reviens quand le remboursement sera arrivé.' : 'Aucune dépense passée à lier.'}</p>`}</div>`, () => false);
  $('#sBack').onclick = back ?? (() => dlg.close());
  if ($('#rbMore')) $('#rbMore').onclick = () => rbDlg(x, { m, back, list, n: n + 40 });
  form.querySelectorAll('[data-i]').forEach(b => b.onclick = () => {
    const y = l[b.dataset.i], [r, e] = paid ? [y, x] : [x, y], t = r.tx, p = t && finds().list.find(p => p.txs.some(z => z.id === t.id)), f = C.firstMonth(S, C.nowMonth());
    const undo = change(T.refund(S, bankTx, r, e, { m: p?.m ?? (t && payM()(t) > f ? payM()(t) : f), conso: !!t && isConso(t), old: !!t && isOld(t), cfg: bankCfg })); navigator.vibrate?.(12);
    said(`${eur(r.a)} liés à « ${e.name} ».`, undo, list);
  });
}
/** Un mouvement passé : à quoi il est rattaché, ce qu'il rembourse ou ce qui l'a remboursé, et de quoi le changer */
function moveDlg(x) {
  const t = x.tx, p = t && x.st === 'todo' && finds().list.find(p => p.txs.some(y => y.id === t.id)); rvNote = null;
  return p && !x.back ? reviewOne(p) : cardDlg({ x });
}

/* ---------- Fiche d'un paiement : l'essentiel, trois boutons, puis les réglages repliés ---------- */
const dayFull = d => dayName(d, { weekday: 'long', day: 'numeric', month: 'long' });
/** Haut de la fiche. lines : textes déjà courts, sous le montant */
const face = ({ back, cat, name, a, lines, extra = '' }) => `<div class="face">${back ? `<button type="button" id="sBack" aria-label="${back}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 6l-6 6 6 6"/></svg></button>` : ''}<button type="button" data-a="close" aria-label="Fermer"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.500 6.500l11 11M17.500 6.500l-11 11"/></svg></button>${icon(cat)}<h2 tabindex="-1" autofocus>${esc(name)}</h2><b class="num">${a > 0 ? '+ ' : ''}${eur(Math.abs(a))}</b><p>${lines.filter(Boolean).map(esc).join('<br>')}</p>${extra}</div>`;
let unfolded = null;
/** Volet replié. key : la fiche, pour le retrouver ouvert au retour d'un sous-écran */
const settings = (key, title, rows) => rows.some(Boolean) ? `<details class="sbox fset" data-key="${esc(key)}" ${unfolded === key ? 'open' : ''}><summary class="srow">${ai('set')}<span>${title}</span><svg class="go" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10l5 5 5-5"/></svg></summary>${rows.filter(Boolean).join('')}</details>` : '';
const keepOpen = () => form.querySelectorAll('.fset').forEach(d => d.ontoggle = () => { if (d.isConnected) unfolded = d.open ? d.dataset.key : null; });
const vRow = (id, ic, t, v) => sRow(`id="${id}"`, ai(ic), t, '', `<b class="fv">${esc(v)}</b>${NEXT}`);
const bankRow = t => t ? `<div class="srow fbk">${ai('bank')}<span>Nom à la banque<small>${esc(t.n)}</small></span></div>` : '';
const CB = { main: 'Compte courant', conso: 'Compte conso' };

/** { id } ligne ou abonnement du mois m, { buy } achat du compte conso, { x } mouvement passé */
function cardDlg({ m = cur, id, buy, x }) {
  x = x ? pastAll().find(y => y.id === x.id) ?? x : pastAll().find(y => y.ref?.id === (id ?? buy) && y.ref.m === m);
  const all = finds().list, t = x?.tx, own = t ? T.owners(S, t.id) : [], o = own[0], old = !!t && isOld(t), ref = x?.ref ?? (id ? { k: 'done', id, m } : buy ? { k: 'buy', id: buy, m } : null);
  if (ref) m = ref.m; else { const first = C.firstMonth(S, C.nowMonth()); m = o?.m ?? (!t || payM()(t) < first ? first : payM()(t)); }
  const line = ref && [...C.monthLines(S, m), ...C.consoSubs(S, m)].find(y => y.item.id === ref.id), l = line && line.item.kind !== 'salary' ? line : null, i = l?.item, sub = !!i && C.isSub(i), e = ref && !line ? S.conso[m]?.e?.[ref.id] : null;
  if (!x && !l && !e) return;
  const p = t && x.st === 'todo' && all.find(p => p.txs.some(y => y.id === t.id)), spent = !!x && T.isPaid(x), gain = !!x && !x.rb && x.st !== 'no' && T.isRefund(S, x, all), off = x?.st === 'no', can = !!t && !p && !x.rb && (t.a < 0 || !isConso(t)), linked = !!t && !x.rb && (own.length > 0 || (old && x.known)), early = old && !!t && isConso(t) && t.a < 0 && !off, loose = can && !off && !linked && !early;
  const isIn = x ? x.a > 0 : i?.dir === 'in', a = e ? -e.a : l ? (isIn ? l.amount : -l.amount) : x.a, name = x?.name ?? (e ? C.buyName(e) : C.lineName(l)), cat = x?.cat ?? (e ? e.c : isIn ? 'Rentrées' : i.cat), once = i?.count === 1, budget = !!i && i.id === C.consoItem(S)?.id;
  const type = x?.type ?? (e ? e.c : i ? i.name : x?.base), day = x?.d ?? e?.d ?? (l.done ? l.done.d ?? C.isoDay(new Date(l.done.at)) : null), due = l && !l.done ? C.habit(S, i, m)?.date : null, paid = !l || !!l.done;
  const again = () => cardDlg(x ? { x } : { m, id, buy }), key = x?.id ?? `${m}|${id ?? buy}`;
  const abo = !p && !budget && ((spent && !!t && !own.length && !(old && t.k?.i)) || !!T.oneOff(S, { t, ref })), move = !!i && i.kind === 'line' && i.dir !== 'in' && !once && !budget, ess = e && !e.sub ? { on: C.isEssential(e.n || e.c, e.c, e.s), as: C.isEssential(e.n || e.c, e.c, null) } : i?.kind === 'line' && i.dir !== 'in' ? { on: C.isEssential(i.name, i.cat, i.ess), as: C.isEssential(i.name, i.cat, null) } : null;
  const rest = spent && !(x.back >= Math.abs(x.a)), skip = l && !once, stop = e || i?.kind === 'line' ? 'Supprimer' : 'Arrêter', sum = o?.item?.kind === 'savings' ? o.d.tx.length : 1, known = i?.day ?? (h => h ? +h.date.slice(8) : null)(i && C.habit(S, { ...i, day: null }, C.add(m, 1)));
  const act = (id, ic, text, cls = '') => `<button type="button" id="${id}" class="${cls}"><i>${ai(ic)}</i>${text}</button>`;
  const acts = off || loose ? '' : `<div class="facts">${act('cEdit', 'pen', 'Modifier')}${rest || gain ? act('cRb', 'back', gain ? 'Remboursement' : 'Rembourser') : skip && !l.done ? act('cSkip', 'skip', 'Pas ce mois') : ''}${l || e ? act('cDel', 'trash', stop, 'rm') : ''}</div>`;
  const main = off ? '<div class="fpick"><button type="button" class="pink" id="cBack">Ne plus ignorer</button></div>' : loose ? `<div class="fpick"><button type="button" class="pink" id="cType">Choisir le type</button><div><button type="button" class="bi" id="cIgn">${ai('hide')}Ignorer</button></div></div>` : p ? '<div class="fpick"><button type="button" class="pink" id="cSee">Vérifier cette opération</button></div>' : '';
  const back = x?.rb ? `<p class="fback">${ai('back')}Rembourse ${esc(x.rb.n)}, ${eur(x.rb.a)}</p>` : x?.back ? `<p class="fback">${ai('back')}${cap(backOf(x))}</p>` : '';
  const rows = [
    ...(x?.backs ?? []).map((y, n) => sRow(`data-b="${n}"`, ai('back'), esc(y.name), esc(dayName(y.d, { day: 'numeric', month: 'long' })), `<b class="fv">+ ${eur(y.a)}</b>${NEXT}`)),
    off || loose ? sRow('id="cLib"', ai('pen'), 'Changer le nom') : '', (loose || off) && rest && !off ? sRow('id="cRb"', ai('back'), 'Lier un remboursement') : '', loose && gain ? sRow('id="cRb"', ai('back'), RB, RBSUB) : '',
    move ? vRow('cAcc', 'card', 'Payé avec', CB[sub ? 'conso' : 'main']) : '', l?.done && !once ? vRow('cDay', 'cal', 'Jour habituel', known ? `le ${known === 1 ? '1er' : known}` : 'pas encore connu') : '', i?.group && !sub ? vRow('cGrp', 'link', 'Pointée avec', i.group) : '',
    ess ? `<label class="srow">${ai('star')}<span>Dépense essentielle</span><input type="checkbox" class="sw" role="switch" id="cEss" ${ess.on ? 'checked' : ''}></label>` : '',
    linked && can ? vRow('cType', 'link', 'Rattachée à', type) : '', abo ? sRow('id="cAbo"', ai('loop'), ABO, ABOSUB) : '',
    skip && (l.done || rest || gain) ? sRow('id="cSkip"', ai('skip'), 'Pas ce mois-ci', '', '') : '',
    x?.rb ? sRow('id="cUn"', ai('unlink'), 'Ne plus lier', old || (t && isConso(t)) ? '' : 'Elle redeviendra une rentrée ordinaire', '') : '', linked && !can ? sRow('id="cOff"', ai('unlink'), 'Détacher', 'Elle reviendra dans « À vérifier »', '') : '',
    t && !off && !loose ? sRow('id="cIgn"', ai('hide'), 'Ignorer', 'Elle ne comptera nulle part', '') : '', bankRow(t)];
  const first = C.firstMonth(S, C.nowMonth()), paidX = { t, ref }, spots = !isIn && !off && !loose && !p && paid ? T.spots(S, paidX, first) : [], kept = t && (t.k ?? bankCfg.rules?.[R.labelKey(t.n)]), inM = ref ? m : t && payM()(t), mon = k => mName(k, { month: 'long', ...(k.slice(0, 4) !== C.nowMonth().slice(0, 4) && { year: 'numeric' }) });
  openDlg(`${face({ cat, name, a, lines: [off ? 'Ignorée, ne compte nulle part' : loose ? 'À classer' : x?.ask || e?.q ? ['À catégoriser'] : [type !== name && type !== cat ? type : '', cat].filter(Boolean).join(' · '), paid ? `${isIn ? 'Reçu' : 'Payé'} ${dayFull(day)}` : due ? `Prévu ${dayFull(due)}` : `Prévu en ${mName(m, { month: 'long' })}`], extra: back })}${old && loose ? `<p class="note mid">${OLD}</p>` : ''}${acts}${main}${spots.length ? sBox(vRow('cMon', 'cal', 'Comptée en', mon(inM))) : ''}${settings(key, off || loose ? 'Autres choix' : 'Réglages', rows)}`, () => false);
  keepOpen();
  const on = (id, f) => { if ($(id)) $(id).onclick = f; };
  const ignore = () => said(`${name} : ignorée.`, change(T.ignore(S, bankTx, t, bankCfg)));
  const detach = () => sure('Détacher cette opération ?', old ? `Elle ne sera plus rangée dans « ${type} ».` : `Le lien avec « ${type} » sera retiré. Elle reviendra dans « À vérifier ».`, 'Détacher', () => said('Opération détachée.', change(old ? T.classify(S, t, null, bankCfg) : T.detach(S, bankTx, t, bankCfg))), 'unlink');
  on('#cEdit', () => l ? editDlg(i.id, 'main', m, again) : e ? buyDlg(ref.id, null, m, again) : early ? earlyDlg(x, again) : libDlg(x)); on('#cLib', () => libDlg(x));
  for (const [b, part] of [['#cAcc', 'acc'], ['#cDay', 'day'], ['#cGrp', 'grp']]) on(b, () => editDlg(i.id, part, m, again));
  on('#cDel', () => e ? dropBuy(ref.id, m) : dropLine(l, m)); on('#cSkip', () => skipLine(l, m)); on('#cRb', () => rbDlg(x, { m, back: again }));
  on('#cBack', () => said('Opération reprise.', change(T.recall(t)))); on('#cSee', () => reviewOne(p)); on('#cOff', detach);
  on('#cType', () => typeDlg(t, { m, back: again, off: linked && { text: sum > 1 ? `Détacher ce versement (${sum} virements)` : 'Détacher', sub: old ? '' : 'Elle reviendra dans « À vérifier »', act: detach } }));
  // Rattachée, l'ignorer retire aussi son lien, et parfois son paiement : on demande. Sinon rien n'est perdu.
  on('#cIgn', () => own.length ? sure('Ignorer cette opération ?', `Le lien avec « ${type} » sera retiré, et elle ne comptera nulle part.`, 'Ignorer', ignore, 'hide') : ignore());
  on('#cMon', () => {
    openDlg(`${shead('Dans quel mois la compter ?')}${sBox(...spots.map(k => sRow(`data-m="${k}"`, ai('cal'), cap(mon(k)), k < first ? 'Avant ton budget, pour ton suivi' : '', k === inM ? '<b class="fv">Actuel</b>' : '')))}<p class="note">Elle ne compte que dans ce mois. Sa date et le solde de ton compte ne changent pas.</p>`, () => false);
    $('#sBack').onclick = again;
    form.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { const k = b.dataset.m; if (k === inM) return again(); said(`${name} : comptée en ${mon(k)}.`, change(T.shift(S, bankTx, { ...paidX, as: x?.ask ? { cat: 'Autre', ask: true } : { cat, id: kept?.i } }, k, { conso: t ? isConso(t) : ref.k === 'buy', first, cfg: bankCfg }))); });
  });
  on('#cUn', () => sure('Retirer ce lien ?', `Le remboursement ne sera plus déduit de « ${x.rb.n} ».`, 'Retirer', () => said('Le lien est retiré.', change(T.unlink(S, x))), 'unlink'));
  on('#cAbo', () => { const op = t ?? onlyTx(e ?? l?.done); aboDlg({ ...(op && { t: op }), ...(ref && { ref }), name, a: Math.abs(a), d: day ?? due ?? `${m}-01`, paid }, { m, back: again }); });
  if ($('#cEss')) $('#cEss').onchange = ev => { const s = ev.target.checked === ess.as ? null : ev.target.checked; if (i) patchItem(i.id, { ess: s }); if (e || (sub && l.done)) saveConso(m, { [ref.id]: { s } }); };
  form.querySelectorAll('[data-b]').forEach(b => b.onclick = () => cardDlg({ x: x.backs[b.dataset.b] }));
}

/** Dépense du compte conso d'avant l'appli : son nom et sa catégorie */
function earlyDlg(x, back) {
  const t = x.tx, ask = !!x.ask; let c = ask ? null : x.cat;
  openDlg(`<h2 tabindex="-1">Modifier la dépense</h2><label>Nom<input id="fN" maxlength="60" autocomplete="off" value="${esc(x.name)}"></label>
  <fieldset><legend>Catégorie</legend><div class="chips pick">${[...new Set([...consoCats(), ...(c ? [c] : [])])].map(k => `<button type="button" data-cat="${esc(k)}">${icon(k)}${esc(k)}</button>`).join('')}${NEWCAT}</div>${newCatF()}</fieldset>
  <div class="act"><button type="button" id="eBack">Annuler</button><button class="pink">Enregistrer</button></div>`, () => {
    c = newCat() || c;
    const v = val('fN'), lib = v === x.name ? null : v === x.base ? '' : v, l = T.retouch(S, t, { ...(c && (c !== x.cat || ask) && { cat: c }), lib }, bankCfg);
    if (l.length) toast(`${v || x.base} : enregistré.`, change(l));
  });
  const paint = () => form.querySelectorAll('[data-cat]').forEach(b => { const on = b.dataset.cat === c; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  form.querySelectorAll('[data-cat]').forEach(b => b.onclick = () => { c = b.dataset.cat; newCatOff(); paint(); }); paint(); newCatOn(() => { c = null; paint(); }); $('#eBack').onclick = back;
}

/* Alerte de déconnexion, envoyée par le serveur même quand l'appli est fermée */
const canPush = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const pushOn = () => canPush && !!K.store.get('push') && Notification.permission === 'granted';
const pushTools = async () => { const M = await import(`${FB}firebase-messaging.js`); return { M, m: M.getMessaging(fbApp) }; };
async function pushStart() {
  if (await Notification.requestPermission() !== 'granted') return bankSay('Notifications refusées. Autorise-les dans les réglages du navigateur, puis réessaie.');
  try {
    await navigator.serviceWorker.register('sw.js'); const serviceWorkerRegistration = await navigator.serviceWorker.ready, { M, m } = await pushTools();
    const token = await M.getToken(m, { serviceWorkerRegistration }), id = K.store.get('push') || newId();
    await setDoc(doc(db, 'config', 'push'), { t: { [id]: { token, at: Date.now() } } }, { merge: true }); K.store.set('push', id); bankSay('Alerte activée sur cet appareil.');
  } catch (e) { console.warn(e); bankSay('L’alerte n’a pas pu être activée ici. L’appli te préviendra quand même à l’ouverture.'); }
}
async function pushOff() {
  const id = K.store.get('push'); if (!id) return; K.store.set('push', null);
  try { await setDoc(doc(db, 'config', 'push'), { t: { [id]: deleteField() } }, { merge: true }); const { M, m } = await pushTools(); await M.deleteToken(m); } catch (e) { console.warn(e); }
}

function goalDlg() {
  const g = S.config.goal, out = C.view(S, cur), fix = out.out - out.savings, up = n => Math.ceil(n / 100) * 100;
  openDlg(`<h2>Ta destination</h2><p>Un projet, un voyage ou une réserve de sécurité.</p><label>Nom<input id="fN" maxlength="30" autocomplete="off" value="${esc(g?.name ?? '')}" placeholder="Voyage, travaux…"></label>${money('fA', 'Montant à atteindre (livret et tirelire)', g?.amount ?? null)}
  ${fix > 0 ? `<div class="chips"><button type="button" data-g="${up(fix)}">Réserve d’un mois, ${eur0(up(fix))}</button><button type="button" data-g="${up(fix * 3)}">Réserve de 3 mois, ${eur0(up(fix * 3))}</button></div>` : ''}${foot('Partir')}`, () => {
    const a = amt('fA'); if (!(a > 0)) return 'Indique un montant supérieur à zéro.';
    guard(setDoc(doc(db, 'config', 'main'), { goal: { name: val('fN') || 'Mon objectif', amount: a } }, { merge: true }));
  });
  form.querySelectorAll('[data-g]').forEach(b => b.onclick = () => { $('#fA').value = field(+b.dataset.g); if (!val('fN')) $('#fN').value = 'Réserve de sécurité'; });
}
/** Petite pluie d'étoiles quand une étoile vient d'être gagnée */
function burst() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const b = document.createElement('div'); b.className = 'burst'; b.setAttribute('aria-hidden', 'true');
  b.innerHTML = Array.from({ length: 16 }, (_, i) => `<i style="--a:${i * 22.5}deg;--r:${90 + i % 4 * 38}px;--d:${i % 5 * 40}ms">${star(true)}</i>`).join('');
  document.body.append(b); setTimeout(() => b.remove(), 1500);
}

function histRows() { return C.range(hist.a, hist.b).map(m => C.view(S, m)); }
function histPage() {
  hist.a ??= C.firstMonth(S, cur); hist.b ??= cur > C.nowMonth() ? cur : C.nowMonth(); clampRange(hist);
  const vs = histRows(), t = k => eur(C.r2(vs.reduce((s, v) => s + v[k], 0))), n = v => `${v.passed.length} sur ${v.outs.length} pointées`;
  return `<div class="pad page">${pageHead('Historique', true)}<div class="filters">${period(hist, 'hist')}<div class="scroll">${presets('hist')}</div></div>
  ${vs.length > 1 ? `<div class="tot panel"><div>Rentrées<b class="num">${t('gain')}</b></div><div>Dépenses et épargne<b class="num">${t('cost')}</b></div><div>dont épargne<b class="num">${t('savings')}</b></div><div>Achats CB<b class="num">${eur(C.consoRange(S, vs.map(v => v.m)).spent)}</b></div></div>` : ''}
  <div class="months">${vs.slice().reverse().map(v => `<article class="card mcard"><button data-a="open" data-m="${v.m}" aria-label="Ouvrir ${esc(mName(v.m))}"><h2>${esc(cap(mName(v.m, { month: 'long' })))}<small>${v.m.slice(0, 4)}</small></h2><span aria-hidden="true">→</span></button>
    ${ring([{ v: v.passedSum, color: 'var(--c1)' }, { v: v.todoSum, color: 'var(--c2)' }, { v: Math.max(0, v.end), color: 'var(--c3)' }], `<span>Solde de fin</span><strong class="num ${v.end < 0 ? 'neg' : ''}">${eur(v.end)}</strong><span>${n(v)}</span>`, 7, 'mid-r')}
    <dl><dt>Rentrées</dt><dd class="num">${eur(v.gain)}</dd><dt>Dépenses</dt><dd class="num">${eur(C.r2(v.cost - v.savings))}</dd><dt>Épargne</dt><dd class="num">${eur(v.savings)}</dd><dt>Achats CB</dt><dd class="num">${eur(C.conso(S, v.m).real)}</dd></dl></article>`).join('')}</div>
  <section class="btns"><button data-a="csv">Exporter la période (CSV)</button><button data-a="csvCb">Exporter les achats CB (CSV)</button></section></div>`;
}

/* ---------- Fenêtres de saisie ---------- */
const dlg = $('#dlg'), form = $('#form');
let onSave = null, heldAt = null, trail = [];
/** Le fond ne bouge plus tant qu'un volet est ouvert, y compris sur iPhone */
function hold() { if (heldAt != null) return; heldAt = scrollY; document.body.style.top = `${-heldAt}px`; document.body.classList.add('held'); }
dlg.addEventListener('close', () => { if (!dlg.open) { unfolded = null; autoSoon(); } });
dlg.addEventListener('close', () => { if (dlg.open || heldAt == null) return; const y = heldAt; heldAt = null; document.body.classList.remove('held'); document.body.style.top = ''; scrollTo({ top: y, behavior: 'instant' }); });
/** Volet redessiné ou retour à un volet précédent : on y retrouve sa place. Un nouveau volet commence en haut. */
function openDlg(html, save, live) {
  if (!dlg.open) trail = []; else if (trail.length) trail.at(-1).y = dlg.scrollTop;
  form.innerHTML = html + '<p class="err" role="alert" hidden></p>'; onSave = save; form.oninput = live ?? null; form.onchange = null; form.classList.remove('picking'); live?.(); if (!dlg.open) { hold(); dlg.showModal(); }
  const t = form.querySelector('h2')?.textContent, i = trail.findIndex(x => x.t === t); if (i < 0) trail.push({ t, y: 0 }); else trail.length = i + 1;
  dlg.scrollTop = trail.at(-1).y;
}
/** Toujours demander avant de supprimer. Posée par-dessus le volet : si on renonce, on le retrouve tel quel, saisie comprise. */
const askBox = $('#ask');
function sure(title, text, ok, act, ic = 'trash') {
  document.activeElement?.blur(); title = title.replace(/« /g, '«\u00a0').replace(/ ([»?])/g, '\u00a0$1');
  askBox.innerHTML = `<span class="askI">${ai(ic)}</span><h2 id="askT">${esc(title)}</h2><p id="askP">${esc(text)}</p><div><button type="button" id="askNo" autofocus>Annuler</button><button type="button" id="askOk" class="bi del">${ai(ic)}${ok}</button></div>`;
  $('#askNo').onclick = () => askBox.close(); $('#askOk').onclick = () => { askBox.close(); act(); };
  askBox.showModal();
}
askBox.onclick = e => { if (e.target === askBox) askBox.close(); };
dlg.addEventListener('close', () => { if (!dlg.open && askBox.open) askBox.close(); });
/** Clavier du téléphone : le volet se pose juste au-dessus et le champ en cours reste visible */
const vv = window.visualViewport;
function aboveKeyboard() {
  const el = document.activeElement, up = dlg.open && vv && Math.abs(vv.scale - 1) < .05 && document.documentElement.clientHeight - vv.height > 120;
  dlg.classList.toggle('kb', !!up);
  if (up) { dlg.style.setProperty('--kb', `${vv.offsetTop + vv.height}px`); dlg.style.setProperty('--vh', `${vv.height}px`); }
  if (!up || !form.contains(el) || !el.matches('input:not([type=checkbox],[type=radio],[type=range]),select')) return;
  const box = (el.closest('label') ?? el).getBoundingClientRect(), low = Math.max(box.bottom, el.getBoundingClientRect().bottom), acts = form.querySelectorAll(':scope>.act'), top = dlg.getBoundingClientRect().top + (form.querySelector(':scope>.shead') ? 72 : 10), end = (acts[acts.length - 1]?.getBoundingClientRect().top ?? vv.offsetTop + vv.height) - 10;
  if (box.top < top || low > end) dlg.scrollTop += (box.top + low) / 2 - (top + end) / 2;
}
vv?.addEventListener('resize', aboveKeyboard); vv?.addEventListener('scroll', aboveKeyboard);
form.addEventListener('focusin', () => requestAnimationFrame(aboveKeyboard)); dlg.addEventListener('close', () => { if (!dlg.open) dlg.classList.remove('kb'); });

/** Champ libre avec une flèche : la liste s'ouvre dans son propre écran, jamais par-dessus la saisie. list = [{ v, ic, sub }] */
const lists = {};
function combo(id, label, title, list, attrs) {
  lists[id] = { title, list };
  return `<div class="combo"><label for="${id}">${label}</label><div><input id="${id}" autocomplete="off" ${attrs}>${list.length ? `<button type="button" data-pk="${id}" aria-label="${title}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10l5 5 5-5"/></svg></button>` : ''}</div></div>`;
}
form.addEventListener('click', e => {
  const b = e.target.closest('[data-pk]'); if (!b) return;
  const id = b.dataset.pk, { title, list } = lists[id], at = dlg.scrollTop, box = document.createElement('div'); box.className = 'pk'; document.activeElement?.blur();
  box.innerHTML = `<div class="shead"><button type="button" id="sBack" aria-label="Retour"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 6l-6 6 6 6"/></svg></button><h2 tabindex="-1">${title}</h2></div>${sBox(...list.map((x, i) => sRow(`data-i="${i}"`, x.ic ?? '', esc(x.v), esc(x.sub ?? ''), '', x.v === val(id) ? 'on' : '')))}`;
  const back = () => { box.remove(); form.classList.remove('picking'); dlg.scrollTop = at; b.focus({ preventScroll: true }); };
  box.onclick = ev => { ev.stopPropagation(); const r = ev.target.closest('button'); if (!r) return; if (r.dataset.i) { const f = $('#' + id); f.value = list[+r.dataset.i].v; back(); f.dispatchEvent(new Event('input', { bubbles: true })); } else back(); };
  form.append(box); form.classList.add('picking'); dlg.scrollTop = 0; box.querySelector('h2').focus({ preventScroll: true });
});
form.onsubmit = e => { e.preventDefault(); const err = onSave?.(); if (err === false) return; const p = form.querySelector('.err'); if (err) { p.textContent = err; p.hidden = false; } else dlg.close(); };
dlg.onclick = e => { if (e.target === dlg) dlg.close(); };
form.addEventListener('input', () => { const p = form.querySelector('.err'); if (p) p.hidden = true; });
const val = id => document.getElementById(id)?.value.trim() ?? '';
const amt = id => C.parseAmount(val(id));
const foot = t => `<div class="act"><button type="button" data-a="close">Annuler</button><button class="pink">${t}</button></div>`;
const money = (id, label, v) => `<label>${label}<input id="${id}" inputmode="decimal" autocomplete="off" value="${field(v)}"></label>`;

/** On recopie le solde de la banque. La situation d'avant le salaire, découvert compris, s'en déduit. */
function salaryDlg(pre) {
  pre = pre?.tx ? pre : null;
  const v = C.view(S, cur), l = v.ins.find(x => x.item.kind === 'salary'), typed = v.openingKind === 'typed', m = cur;
  if (!l) return toast('Aucun salaire pour ce mois.');
  const od = S.config.set?.od ?? 0, net = C.r2(C.progress(v.ins).ok - v.passedSum - C.moved(S, m)), others = C.r2(net - (l.done ? l.amount : 0)), here = () => $('#fR').checked, sign = () => form.elements.sg.value === 'neg' ? -1 : 1;
  const put = () => here() ? amt('fS') ?? 0 : 0, fixed = v.bank ? pre?.o ?? (typed ? v.opening : C.r2(v.balance - net - (pre && !l.done ? pre.a : 0))) : null, read = () => { if (fixed != null) return fixed; const a = amt('fO'); return a == null ? null : C.r2(sign() * Math.abs(a) - others - put()); };
  let mine = v.openingKind === 'missing' || pre?.o != null, own = !!pre || !!l.done || l.amount !== l.usual;
  openDlg(`<h2>Salaire, ${esc(mName(m, { month: 'long' }))}</h2>${pre?.o != null ? '<p class="note">Rempli d’après ta banque. Vérifie surtout « Avant le salaire ».</p>' : ''}
  ${sBox(sSw('fR', l.done || pre || !typed, 'Le salaire est arrivé'))}
  ${money('fS', 'Montant du salaire', pre?.a ?? l.amount)}
  ${money('fU', 'Salaire habituel', l.usual)}<p class="note">Sert de prévision chaque mois. Ce que tu reçois en plus compte en excès, en vert.</p>
  <label>Versé par (facultatif)<input id="fP" maxlength="40" autocomplete="off" value="${esc(l.item.payer ?? '')}" placeholder="Employeur, comme sur le relevé"></label>
  <fieldset class="solde" ${fixed != null ? 'hidden' : ''}><legend>Solde du compte affiché par ta banque</legend><div class="seg sign" role="radiogroup" aria-label="Signe du solde">${[['pos', 'En positif'], ['neg', 'En négatif']].map(([k, t]) => `<label><input type="radio" name="sg" value="${k}" ${k === 'pos' ? 'checked' : ''}><span>${t}</span></label>`).join('')}</div>
  <input id="fO" aria-label="Solde du compte" inputmode="decimal" autocomplete="off" placeholder="0,00"><p class="note" id="fOn"></p></fieldset>
  <div class="warnl" id="big" role="status" hidden><p></p><button type="button"></button></div>
  <div class="prev"><div><span id="p0l"></span><strong id="p0"></strong></div><div><span>Fin de mois prévue</span><strong id="p2"></strong></div></div>${foot('Enregistrer')}`,
  () => {
    const o = read(), s = amt('fS'), u = amt('fU');
    if (u == null || u < 0) return 'Indique ton salaire habituel.';
    if (s == null || s < 0) return 'Indique un salaire valide.';
    if (o == null) return 'Indique le solde de ton compte, par exemple 1 250,40.';
    const id = l.item.id, payer = val('fP') || null; pre?.first?.();
    saveMonth(m, { opening: o, done: { [id]: here() ? (l.done ?? (pre ? { at: pre.at, tx: pre.tx } : stamp())) : deleteField() }, amt: { [id]: s !== u ? s : deleteField() } });
    if (u !== l.usual || payer !== (l.item.payer ?? null)) patchItem(id, { payer, ...(u !== l.usual && { amounts: setFrom(l.item, m, u) }) });
    if (pre && here()) learn(pre.key, { i: id });
    toast('Salaire et solde enregistrés.');
  }, e => {
    if (e?.target && (e.target.id === 'fO' || e.target.name === 'sg')) mine = true;
    // Pas encore reçu ni retouché : le montant attendu suit le salaire habituel
    if (e?.target?.id === 'fS') own = true; if (e?.target?.id === 'fU' && !own) $('#fS').value = $('#fU').value;
    // Tant que le solde n'a pas été retouché, il suit le salaire coché ou modifié
    if (!mine) { const b = C.r2(v.opening + others + put()); $('#fO').value = field(Math.abs(b)); form.elements.sg.value = b < 0 ? 'neg' : 'pos'; }
    if (/^\s*[-−]/.test($('#fO').value)) { $('#fO').value = $('#fO').value.replace(/[-−\s]/g, ''); form.elements.sg.value = 'neg'; }
    const o = read(), s = amt('fS'), ok = o != null && s != null, over = ok && od > 0 && o < -od;
    $('#fOn').textContent = here() ? 'Avec le salaire déjà dessus.' : 'Avant l’arrivée du salaire.';
    $('#p0l').textContent = ok && o < 0 ? 'Découvert avant le salaire' : 'Avant le salaire'; $('#p0').textContent = ok ? eur(o) : '–'; $('#p0').className = o < 0 ? 'neg' : '';
    $('#p2').textContent = !ok ? '–' : eur(!v.bank ? C.r2(v.end - v.opening - l.amount + o + s) : l.done || pre ? v.end : C.r2(v.end - l.amount + s));
    $('#big').hidden = !over; if (over) { $('#big p').textContent = `Cela donne un découvert de ${eur(-o)} avant le salaire, au-delà des ${eur0(od)} autorisés.`; $('#big button').textContent = here() ? 'Le salaire n’est pas encore dessus' : 'Mon compte est en positif'; }
  });
  if (pre?.o != null) { const b = C.r2(pre.o + others + pre.a); $('#fO').value = field(Math.abs(b)); form.elements.sg.value = b < 0 ? 'neg' : 'pos'; form.oninput({}); }
  $('#big button').onclick = () => { if (here()) $('#fR').checked = false; else form.elements.sg.value = 'pos'; form.oninput({}); };
}
const setFrom = (it, m, a) => [...it.amounts.filter(x => x.from < m), { from: m, amount: a }];

function savingsDlg(l, pre = null) {
  const all = C.savingsBalances(S), m = cur, end = C.view(S, m).end, b = l.done ? { livret: C.r2(all.livret - l.done.livret), tirelire: C.r2(all.tirelire - l.done.tirelire) } : { ...all };
  // Le solde lu à la banque contient déjà les virements qu'elle vient d'envoyer
  if (pre && S.live?.pot) b.tirelire = C.r2(all.tirelire - pre.total + pre.livret);
  const modes = [['prop', 'Comme aujourd’hui'], ['half', 'Moitié-moitié'], ['level', 'Équilibrer les deux'], ['livret', 'Tout au livret'], ['tirelire', 'Tout à la tirelire']];
  // Le curseur va de 10 € en 10 € ; la part exacte est gardée à côté (raccourcis, « tout au livret »)
  let mode = pre ? null : 'prop', li = pre?.livret ?? 0;
  const total = () => amt('fA');
  const live = e => {
    const t = total(); if (t == null || t < 0) return;
    const r = $('#fL');
    if (e?.target?.id === 'fL') { mode = null; li = Math.min(t, +r.value); }
    if (e?.target?.id === 'fA' || !e) { r.max = Math.ceil(t / 10) * 10; if (!mode && (e || !pre)) mode = 'prop'; }
    if (mode) li = C.split(t, mode, b);
    if (e?.target?.id !== 'fL') r.value = li;
    r.setAttribute('aria-valuetext', eur(li)); $('#fLv').textContent = eur(li);
    const ti = C.r2(t - li);
    form.querySelectorAll('[data-mode]').forEach(x => { x.classList.toggle('on', x.dataset.mode === mode); x.setAttribute('aria-pressed', x.dataset.mode === mode); });
    $('#sL').textContent = `+ ${eur(li)} → ${eur(C.r2(b.livret + li))}`; $('#sT').textContent = `+ ${eur(ti)} → ${eur(C.r2(b.tirelire + ti))}`; $('#xE').textContent = eur(C.r2(end + l.amount - t));
  };
  openDlg(`<h2 tabindex="-1" autofocus>Répartir l’épargne</h2>${money('fA', 'Montant épargné ce mois-ci', pre?.total ?? l.amount)}
  <div class="chips">${modes.map(([k, t]) => `<button type="button" data-mode="${k}">${t}</button>`).join('')}</div>
  <div class="fine"><label for="fL">Part du livret</label><strong id="fLv"></strong><input type="range" id="fL" min="0" max="${Math.ceil((pre?.total ?? l.amount) / 10) * 10}" step="10"></div>
  <div class="prev"><div><span>Livret</span><strong id="sL"></strong></div><div><span>Tirelire</span><strong id="sT"></strong></div><div><span>Fin de mois prévue</span><strong id="xE"></strong></div></div>${l.item.count === 1 ? '' : KEEP}${foot('Pointer l’épargne')}`,
  () => {
    const t = total(); if (t == null || t < 0) return 'Indique un montant valide.';
    const keep = $('#xK')?.checked && t !== C.amountAt(l.item, m, null), was = l.item.amounts, again = pre?.first?.();
    if (keep) patchItem(l.item.id, { amounts: setFrom(l.item, m, t) });
    saveMonth(m, { done: { [l.item.id]: stamp({ livret: li, tirelire: C.r2(t - li), ...(pre && { at: pre.at, tx: pre.tx }) }) } });
    if (pre?.key && li === t) learn(pre.key, { s: 'livret' });
    toast('Épargne pointée.', () => { if (keep) patchItem(l.item.id, { amounts: was }); saveMonth(m, { done: { [l.item.id]: l.done ? { ...l.done, tx: l.done.tx ?? deleteField() } : deleteField() } }); again?.(); });
  }, live);
  form.querySelectorAll('[data-mode]').forEach(x => x.onclick = () => { mode = x.dataset.mode; live({}); });
}

/** Pointer le virement vers le compte conso avec le montant réel : budget CB et fin de mois suivent */
function consoTick(l) {
  const m = cur, id = l.item.id, v = C.view(S, m), sp = C.conso(S, m).spent, old = S.months[m]?.amt?.[id];
  openDlg(`<h2>Compte conso</h2>${money('fA', 'Montant versé ce mois-ci', l.amount)}
  <div class="prev"><div><span>Reste à dépenser à la CB</span><strong id="xB"></strong></div><div><span>Fin de mois prévue</span><strong id="xE"></strong></div></div>${l.item.count === 1 ? '' : KEEP}${foot('Pointer')}`, () => {
    const t = amt('fA'); if (t == null || t < 0) return 'Indique un montant valide.';
    const keep = $('#xK')?.checked && t !== C.amountAt(l.item, m, null), was = l.item.amounts;
    if (keep) patchItem(id, { amounts: setFrom(l.item, m, t) });
    saveMonth(m, { done: { [id]: stamp() }, ...(t !== l.amount || old != null ? { amt: { [id]: keep ? deleteField() : t } } : {}) });
    toast(`${l.item.name} pointé : ${eur(t)}.`, () => { if (keep) patchItem(id, { amounts: was }); saveMonth(m, { done: { [id]: deleteField() }, amt: { [id]: old ?? deleteField() } }); });
  }, () => { const t = amt('fA'), ok = t != null && t >= 0; $('#xB').textContent = ok ? eur(C.r2(t - sp)) : '–'; $('#xE').textContent = ok ? eur(C.r2(v.end + l.amount - t)) : '–'; });
}
const KEEP = '<label class="opt"><input type="checkbox" id="xK">Garder ce montant pour les mois suivants</label>';

function potsDlg() {
  const b = C.savingsBalances(S), auto = !!S.live?.pot;
  openDlg(`<h2>Ajuster ${auto ? 'le livret' : 'les soldes'}</h2><p>${auto ? `La Tirelire suit ta banque : ${eur(b.tirelire)}. Pour le livret, recopie le montant réel.` : 'Après un retrait ou des intérêts, recopie les montants réels.'}</p><div class="${auto ? '' : 'two'}">${money('fL', 'Livret', b.livret)}${auto ? '' : money('fT', 'Tirelire', b.tirelire)}</div>${foot('Enregistrer')}`, () => {
    const l = amt('fL'), t = auto ? b.tirelire : amt('fT'); if (l == null || t == null) return 'Indique deux montants valides.';
    guard(setDoc(doc(db, 'config', 'main'), { livret: C.r2((S.config.livret ?? 0) + l - b.livret), ...(!auto && { tirelire: C.r2((S.config.tirelire ?? 0) + t - b.tirelire) }) }, { merge: true }));
  });
}

const allCats = () => [...new Set([...CATS, ...S.items.map(i => i.cat).filter(Boolean)])];
const common = (i = {}) => `<label>Nom<input id="fN" maxlength="60" autocomplete="off" value="${esc(i.name ?? '')}"></label>`;
const catF = i => combo('fC', 'Catégorie', 'Catégories', allCats().sort((a, b) => a.localeCompare(b, 'fr')).map(v => ({ v, ic: icon(v) })), `maxlength="40" value="${esc(i.cat ?? 'Achats')}"`);
const dayF = i => `<label>Jour du mois (facultatif)<input id="fD" inputmode="numeric" value="${esc(i.day ?? '')}" placeholder="${(h => h ? `Appris : le ${+h.date.slice(8)}` : 'Appris tout seul')(i.id && C.habit(S, { ...i, day: null }, C.add(cur, 1)))}"></label>`;
const grpF = i => combo('fG', 'Pointer en même temps que (facultatif)', 'Groupes', [...new Set(S.items.map(x => x.group).filter(Boolean))].map(v => ({ v })), `maxlength="40" placeholder="Nom du groupe" value="${esc(i.group ?? '')}"`);
const catGroup = (i = {}) => `<div class="two">${catF(i)}${dayF(i)}</div>
  <div id="lG">${grpF(i)}</div>`;
const acctSeg = sub => `<fieldset><legend>Payé avec</legend><div class="seg" role="radiogroup" aria-label="Payé avec">${[['main', 'Compte courant'], ['conso', 'Compte conso']].map(([k, t]) => `<label><input type="radio" name="ac" value="${k}" ${(k === 'conso') === sub ? 'checked' : ''}><span>${t}</span></label>`).join('')}</div></fieldset>`;
const onCb = () => form.elements.ac?.value === 'conso';
const essBox = on => `<label class="opt"><input type="checkbox" id="fE" ${on ? 'checked' : ''}>Dépense essentielle</label>`;
/** La case suit la catégorie tant qu'on n'y touche pas ; renvoie le choix manuel, ou null */
function essWatch(guess, flag) {
  const b = $('#fE'); if (!b) return { get: () => null, sync() {} };
  let mine = flag != null; b.addEventListener('change', () => { mine = true; });
  return { sync() { if (!mine) b.checked = guess(); }, get: () => mine && b.checked !== guess() ? b.checked : null };
}
function readCommon() {
  const d = val('fD'), day = d ? +d : null;
  if (!val('fN')) return 'Donne un nom.';
  if (d && !(Number.isInteger(day) && day >= 1 && day <= 31)) return 'Le jour doit être entre 1 et 31.';
  return { name: val('fN'), cat: val('fC') || 'Achats', group: val('fG') || null, day };
}

const GAINS = ['Prime', 'Remboursement', 'Vente', 'Aide', 'Cadeau'];
function newDlg(dir = 'out', need = null, pre = null, sub = false) {
  let ew; const cb = C.conso(S, cur), toCb = () => way() === 'out' && onCb();
  const opts = C.range(C.firstMonth(S, cur), C.add(C.nowMonth(), 24)).map(m => `<option value="${m}" ${m === cur ? 'selected' : ''}>${esc(cap(mName(m)))}</option>`).join(''), v = C.view(S, cur), way = () => form.elements.dw.value;
  openDlg(`<h2>${sub ? 'Ajouter un abonnement' : 'Ajouter'}</h2><div class="seg" role="radiogroup" aria-label="Type" ${sub ? 'hidden' : ''}>${[['out', 'Dépense'], ['in', 'Rentrée d’argent']].map(([k, t]) => `<label><input type="radio" name="dw" value="${k}" ${k === dir ? 'checked' : ''}><span>${t}</span></label>`).join('')}</div>${common()}
  <div class="chips" data-w="in">${GAINS.map(g => `<button type="button" data-g="${g}">${g}</button>`).join('')}</div>
  ${money('fA', 'Montant', need)}${pre ? '' : `<div class="sect" data-w="out">${acctSeg(sub)}</div>`}
  <fieldset><legend>Rythme</legend><label class="opt"><input type="radio" name="ry" value="once" checked>Une seule fois</label><label class="opt"><input type="radio" name="ry" value="n">Plusieurs mois</label><label class="opt"><input type="radio" name="ry" value="fix">Tous les mois, sans fin</label></fieldset>
  <div class="two"><label>À partir de<select id="fF">${opts}</select></label><label id="lNb">Nombre de mois<input id="fNb" inputmode="numeric" value="3"></label></div>
  <p class="note" id="tot"></p><div class="sect" data-w="out">${catGroup(sub ? { cat: 'Abonnements' } : {})}${essBox(false)}</div>
  <div class="sect" data-w="in"><label class="opt"><input type="checkbox" id="fR" checked>L’argent est déjà arrivé</label><p class="note" id="inN"></p></div><div class="prev"><div><span id="p2l"></span><strong id="p2"></strong></div></div>${foot('Ajouter')}`, () => {
    const isIn = way() === 'in', c = readCommon(), a = amt('fA'), ry = form.elements.ry.value, n = +val('fNb'), from = val('fF');
    if (typeof c === 'string') return c;
    if (!(a > 0)) return 'Indique un montant supérieur à zéro.';
    if (ry === 'n' && !(Number.isInteger(n) && n >= 2 && n <= 360)) return 'Indique entre 2 et 360 mois.';
    const id = newId(), got = pre ? true : isIn && $('#fR').checked, acc = toCb() ? { acc: 'conso', group: null } : {};
    saveItem(id, { ...c, ...(isIn ? { cat: 'Revenus', group: null, day: null } : {}), ...acc, ess: isIn ? null : ew.get(), kind: 'line', dir: way(), from, to: null, count: ry === 'once' ? 1 : ry === 'n' ? n : null, amounts: [{ from, amount: a }], order: Date.now(), ...(pre?.tx?.length === 1 && { bk: pre.tx[0] }) });
    if (got) saveMonth(from, { done: { [id]: pre ? { at: pre.at, tx: pre.tx } : stamp() } });
    // Le nom choisi ici remplace le libellé donné à l'opération
    const op = onlyTx(pre), was = op?.lib; if (was) saveLib({ tx: op }, '');
    if (pre) learn(pre.key, { i: id });
    toast(`${c.name} ajouté.`, () => { if (was) saveLib({ tx: op }, was); guard(deleteDoc(doc(db, 'items', id))); if (got) saveMonth(from, { done: { [id]: deleteField() } }); });
  }, () => {
    ew?.sync(); const on = toCb(), one = form.querySelector('[name=ry][value=once]');
    // Une dépense isolée du compte conso est un achat, pas un abonnement
    one.closest('label').hidden = on; if (on && one.checked) form.querySelector('[name=ry][value=fix]').checked = true;
    $('#lG').hidden = on; $('#p2l').textContent = on ? `Budget conso libre, ${mName(cur, { month: 'long' })}` : `Fin de mois, ${mName(cur, { month: 'long' })}`;
    const isIn = way() === 'in', ry = form.elements.ry.value, a = amt('fA'), n = +val('fNb'), from = val('fF');
    form.querySelectorAll('[data-w]').forEach(x => { x.hidden = x.dataset.w !== way(); });
    $('#lNb').hidden = ry !== 'n'; $('#tot').textContent = ry === 'n' && a > 0 && n > 1 ? `Total : ${eur(C.r2(a * n))}, jusqu’en ${mName(C.add(from, n - 1))}.` : '';
    const here = from === cur || (from < cur && ry !== 'once'); if (on) $('#p2').textContent = cb.free == null ? '–' : !(a > 0) || !here ? eur(cb.free) : `${eur(cb.free)} → ${eur(C.r2(cb.free - a))}`;
    else {
      // Banque reliée : une rentrée est déjà dans le solde lu, ou pas encore arrivée. Sinon elle compte dès qu'elle est pointée.
      const adds = isIn ? !v.bank && from === cur && (pre || $('#fR').checked) : here;
      $('#p2').textContent = !(a > 0) || !adds ? eur(v.end) : `${eur(v.end)} → ${eur(C.r2(v.end + (isIn ? a : -a)))}`;
      $('#inN').textContent = v.bank ? 'La fin de mois la comptera quand ta banque l’aura reçue.' : 'La fin de mois ne la compte qu’une fois arrivée.';
    }
  });
  form.querySelectorAll('[data-g]').forEach(b => b.onclick = () => { $('#fN').value = b.dataset.g; });
  if (pre) { $('#fN').value = pre.n; $('#fR').closest('label').hidden = true; }
  ew = essWatch(() => C.isEssential(val('fN'), val('fC'), null), null); ew.sync();
}

/** part : ce que la fiche a demandé à changer, le reste du formulaire est caché. back : retour à la fiche */
function editDlg(id, part = 'main', m = cur, back = null) {
  const l = [...C.monthLines(S, m), ...C.consoSubs(S, m)].find(x => x.item.id === id), i = l?.item; if (!i) return;
  const lock = i.kind === 'savings' && l.done, once = i.count === 1, sub = C.isSub(i), move = i.kind === 'line' && i.dir !== 'in' && !once && id !== C.consoItem(S)?.id, name = C.lineName(l), dayIn = l.done ? 'day' : 'main';
  // Montant propre à ce mois : saisi à part, ou réel différent du prévu sur un abonnement déjà passé
  const own = S.months[m]?.amt?.[id] != null || (sub && !!l.done && l.done.a !== C.amountAt(i, m, null)), day = l.done && (sub ? l.done.d : C.isoDay(new Date(l.done.at)));
  const F = (k, h) => `<div class="ep" ${k === part ? '' : 'hidden'}>${h}</div>`, one = () => form.elements.sc?.value === 'one';
  openDlg(`<h2 tabindex="-1" autofocus>${{ main: 'Modifier', acc: 'Payé avec', day: 'Jour habituel', grp: 'Pointer en même temps' }[part]}</h2>${F('main', `${common({ name })}${lock ? '<p class="note">Pour changer le montant, dépointe d’abord l’épargne.</p>' : money('fA', 'Montant', l.amount)}
  ${once ? '' : `<fieldset id="scB"><legend>Ce changement vaut</legend><label class="opt"><input type="radio" name="sc" value="one" ${own ? 'checked' : ''}>en ${esc(mName(m, { month: 'long' }))} seulement</label><label class="opt"><input type="radio" name="sc" value="all" ${own ? '' : 'checked'}>dès ${esc(mName(m, { month: 'long' }))}</label><p class="note" id="scN">Le nouveau nom s’affichera pour tous les mois.</p></fieldset>`}
  ${l.done ? `<label>Pointé le<input type="date" id="fAt" value="${day}" ${sub ? `min="${m}-01" max="${m}-${C.daysIn(m)}"` : ''}></label>` : ''}${catF(i)}`)}
  ${F(dayIn, dayF(i))}${move ? F('acc', `${acctSeg(sub)}<p class="note" id="mvN" hidden></p>`) : ''}${F('grp', grpF(i))}
  <div class="act"><button type="button" id="eBack">Annuler</button><button class="pink">Enregistrer</button></div>`, () => {
    const c = readCommon(); if (typeof c === 'string') return c;
    const v = c.name, renamed = v !== name, here = renamed && l.done && !once && one(); delete c.name;
    if (!lock) {
      const a = amt('fA'); if (a == null || a < 0) return 'Indique un montant valide.';
      if (once || !one()) { if (a !== l.amount || (own && !renamed)) { c.amounts = setFrom(i, m, a); if (S.months[m]?.amt?.[id] != null) saveMonth(m, { amt: { [id]: deleteField() } }); } }
      else if (a !== l.amount) saveMonth(m, { amt: { [id]: a } });
    }
    // Un seul nom à l'écran : celui de ce mois-ci est gardé à part, l'autre est celui de la dépense
    if (renamed && !here) c.name = v;
    const lib = here && v !== i.name ? v : '';
    if (renamed && l.done && lib !== (l.done.lib ?? '')) saveLib({ tx: onlyTx(l.done), ref: { k: sub ? 'buy' : 'done', m, id } }, lib);
    const at = val('fAt');
    if (sub) c.group = null;
    if (sub && l.done) saveConso(m, { [id]: { a: amt('fA'), c: c.cat, n: c.name ?? i.name, d: at?.startsWith(m) ? at : l.done.d } });
    else if (l.done && at && at !== day) saveMonth(m, { done: { [id]: { at: new Date(+at.slice(0, 4), +at.slice(5, 7) - 1, +at.slice(8), 12).getTime() } } });
    if (!move || onCb() === sub) { patchItem(id, c); return void toast(`${v} : enregistré.`); }
    return moveItem(l, c, m, onCb());
  }, () => {
    if (!once) { const a = amt('fA'), named = val('fN') !== name; $('#scB').hidden = !(own || (!lock && a !== l.amount) || (named && l.done)); $('#scN').hidden = !named || (l.done && one()); }
    if (!move) return; const n = $('#mvN'), go = onCb() !== sub; n.hidden = !go;
    if (go) n.textContent = `Dès ${mName(l.done ? C.add(m, 1) : m)}, ${onCb() ? 'il comptera dans ton budget conso et plus sur ton compte courant' : 'il comptera sur ton compte courant et plus dans ton budget conso'}.${l.done ? ' Ce mois-ci est déjà pointé, il ne change pas.' : ''}`; });
  $('#eBack').onclick = back ?? (() => dlg.close());
}
/** Retire la dépense de ce mois-ci seulement */
function skipLine(l, m) {
  const { item: i } = l, id = i.id, sub = C.isSub(i), go = () => {
    if (sub) { saveMonth(m, { skip: { [id]: true } }); if (l.done) saveConso(m, { [id]: deleteField() }); dlg.close(); return toast(`${i.name} ignoré ce mois-ci.`, () => { saveMonth(m, { skip: { [id]: deleteField() } }); if (l.done) saveConso(m, { [id]: l.done }); }); }
    saveMonth(m, { skip: { [id]: true }, done: { [id]: deleteField() } }); dlg.close(); toast(`${i.name} ignoré ce mois-ci.`, () => saveMonth(m, { skip: { [id]: deleteField() }, ...(l.done ? { done: { [id]: l.done } } : {}) })); };
  l.done ? sure('Retirer ce paiement ?', `« ${i.name} » est déjà pointé en ${mName(m, { month: 'long' })}. Son paiement de ${eur(l.amount)} sera effacé pour ce mois-ci.`, 'Retirer', go) : go();
}
/** Supprime une dépense, ou arrête une épargne, après confirmation */
function dropLine(l, m) {
  const i = l.item, once = i.count === 1, ends = !once && i.kind === 'line', month = mName(m, { month: 'long' });
  const stop = () => { if (ends) return dropItem(i, m); const to = i.to ?? null; patchItem(i.id, { to: C.add(m, -1) }); dlg.close(); toast(once ? `${i.name} supprimé.` : `${i.name} arrêté.`, () => patchItem(i.id, { to })); };
  if (once || ends) sure(`Supprimer « ${i.name} » ?`, once ? `${eur(l.amount)} en ${month}. Ce montant ne sera plus compté.` : C.lastKept(S, i, m) ? 'Ce qui est déjà payé reste compté. Rien ne reviendra ensuite.' : 'Rien n’a encore été payé : la dépense disparaît de l’appli.', 'Supprimer', stop);
  else sure(`Arrêter « ${i.name} » ?`, `Plus rien ne sera prévu dès ${month}. Les mois d’avant ne changent pas.`, 'Arrêter', stop);
}
function dropBuy(id, m) {
  const e = S.conso[m].e[id];
  sure(`Supprimer « ${C.buyName(e)} » ?`, `${eur(e.a)}, le ${dayName(e.d, { day: 'numeric', month: 'long' })}. Cet achat ne sera plus compté.`, 'Supprimer', () => { const was = { ...e }; saveConso(m, { [id]: deleteField() }); dlg.close(); toast('Achat supprimé.', () => saveConso(m, { [id]: was })); });
}

/** Supprime une dépense qui revient, sans toucher aux mois où elle a été payée */
function dropItem({ id, ...i }, m) {
  const to = C.lastKept(S, { id, ...i }, m); dlg.close();
  if (to) patchItem(id, { to }); else guard(deleteDoc(doc(db, 'items', id)));
  toast(to >= m ? `${i.name} supprimé dès ${mName(C.add(to, 1), { month: 'long' })}. Ce qui est déjà payé reste compté.` : `${i.name} supprimé.`, () => to ? patchItem(id, { to: i.to ?? null }) : saveItem(id, i));
}

/** Change une dépense de compte à partir du mois m, ou du suivant s'il est déjà pointé. Les mois passés gardent leur compte. */
function moveItem(l, c, m, toCb) {
  const { id, ...i } = l.item, at = l.done ? C.add(m, 1) : m, next = { ...i, ...c, acc: toCb ? 'conso' : null, ...(toCb && { group: null }) }, gone = C.idx(at) - C.idx(i.from);
  if ((i.count && gone >= i.count) || (i.to && at > i.to)) return 'C’était la dernière mensualité : il n’y a plus rien à déplacer.';
  // Le jour appris est gardé : le nouveau compte repart sans historique
  next.day ??= (h => h ? +h.date.slice(8) : null)(C.habit(S, l.item, at));
  const say = undo => toast(`${next.name} : sur ton compte ${toCb ? 'conso' : 'courant'} dès ${mName(at, { month: 'long' })}.`, undo);
  if (at <= C.firstMonth(S, m) || gone <= 0) { patchItem(id, next); say(() => saveItem(id, i)); return; }
  const n = newId(), b = writeBatch(db), only = S.months[at]?.amt?.[id], one = !l.done && form.elements.sc?.value === 'one' ? amt('fA') : l.done ? only : null;
  const amounts = [{ from: at, amount: C.amountAt(next, at, null) }, ...next.amounts.filter(x => x.from > at)];
  b.set(doc(db, 'items', id), { ...i, ...c, to: C.add(at, -1) }); b.set(doc(db, 'items', n), { ...next, from: at, count: i.count ? i.count - gone : null, plan: true, amounts });
  if (one != null) b.set(doc(db, 'months', at), { amt: { [n]: one } }, { merge: true });
  guard(b.commit()); say(() => { const u = writeBatch(db); u.set(doc(db, 'items', id), i); u.delete(doc(db, 'items', n)); guard(u.commit()); });
}

/** Les 15 derniers endroits, du plus récent au plus ancien, une fois chacun */
function recentPlaces() {
  const seen = new Map();
  for (const e of Object.values(S.conso).flatMap(x => Object.values(x.e ?? {})).filter(x => x.n && !x.sub).sort((a, b) => b.d.localeCompare(a.d) || b.at - a.at)) { const k = e.n.toLowerCase(); if (!seen.has(k)) seen.set(k, { v: e.n, ic: icon(e.c), sub: `${eur(e.a)}, le ${e.d.endsWith('-01') ? '1er' : +e.d.slice(8)} ${mName(e.d.slice(0, 7), { month: 'long' })}` }); }
  return [...seen.values()].slice(0, 15);
}
let lastCat = 'Courses';
/** Catégories du compte conso : celles de l'appli, plus celles ajoutées, tant qu'elles servent */
const consoCats = () => [...new Set([...CONSO.slice(0, -1), 'Abonnements', ...[...Object.values(S.conso ?? {}).flatMap(x => Object.values(x.e ?? {})).filter(e => !e.sub).map(e => e.c), ...bankTx.filter(t => t.k?.c && isConso(t)).map(t => t.k.c)].filter(c => c && c !== 'Autre').sort((a, b) => a.localeCompare(b, 'fr')), 'Autre'])];
const NEWCAT = '<button type="button" data-newcat aria-expanded="false"><span class="ic plusc" aria-hidden="true">+</span>Nouvelle</button>';
const newCatF = (end = '') => `<div class="newcat" hidden><input id="fNc" maxlength="24" autocomplete="off" aria-label="Nom de la nouvelle catégorie" placeholder="Nom de la catégorie">${end}</div>`;
const newCatOff = () => { form.querySelector('.newcat').hidden = true; $('#fNc').value = ''; form.querySelector('[data-newcat]').setAttribute('aria-expanded', false); };
/** Le nom saisi, ou la catégorie qui le porte déjà */
const newCat = () => { const v = val('fNc').replace(/\s+/g, ' '); return v && (consoCats().find(c => c.localeCompare(v, 'fr', { sensitivity: 'base' }) === 0) ?? cap(v)); };
const newCatOn = then => { form.querySelector('[data-newcat]').onclick = ev => { form.querySelector('.newcat').hidden = false; ev.currentTarget.setAttribute('aria-expanded', true); then?.(); $('#fNc').focus(); }; $('#fNc').onkeydown = ev => { const ok = $('#ncOk'); if (ev.key === 'Enter' && ok) { ev.preventDefault(); ok.click(); } }; };
function buyDlg(id, pre = null, m = cur, back = null) {
  const e = id ? S.conso[m]?.e?.[id] : null, t = C.isoDay(), known = C.places(S); let c = e?.q ? '' : e?.c ?? pre?.c ?? lastCat, picked = e ? !e.q : !!pre?.c;
  const cats = [...new Set([...consoCats(), ...(e ? [e.c] : []), ...(pre?.c ? [pre.c] : [])])];
  openDlg(`<h2>${e ? 'Modifier l’achat' : pre?.title ?? 'Nouvel achat'}</h2>${pre?.note ? `<p class="note">${esc(pre.note)}</p>` : ''}${money('fA', 'Montant', e?.a ?? pre?.a ?? null)}
  <fieldset><legend>Catégorie</legend><div class="chips pick">${cats.map(k => `<button type="button" data-cat="${esc(k)}">${icon(k)}${esc(k)}</button>`).join('')}${NEWCAT}</div>${newCatF()}</fieldset>
  ${combo('fN', e ? 'Nom' : 'Où ? (facultatif)', 'Derniers endroits', recentPlaces(), `maxlength="60" value="${esc(e ? e.lib || e.n || '' : pre?.n ?? '')}"`)}
  ${pre?.tx ? libField(pre.lib, 'À afficher à la place du lieu') : ''}
  <label>Date<input type="date" id="fDt" min="${[`${C.firstMonth(S, m)}-01`, e?.d ?? '9', pre?.d ?? '9', payM()(t) >= C.firstMonth(S, m) ? t : '9'].sort()[0]}" value="${e?.d ?? pre?.d ?? (payM()(t) === m ? t : m < t ? `${m}-${C.daysIn(m)}` : `${m}-01`)}"></label>
  ${e ? '' : essBox(true)}${foot(e ? 'Enregistrer' : 'Ajouter')}`, () => {
    // Compté dans un autre mois que celui de sa date : il y reste tant que la date ne change pas
    const a = amt('fA'), d = val('fDt'), n = e && d === e.d ? m : payM()(d);
    if (!(a > 0)) return 'Indique un montant supérieur à zéro.';
    if (!/^\d{4}-\d\d-\d\d$/.test(d) || (n < C.firstMonth(S, m) && d !== e?.d)) return `Choisis une date à partir de ${mName(C.firstMonth(S, m))}.`;
    // Une nouvelle catégorie passe devant ; sans choix, l'achat reste à catégoriser
    const add = newCat(); if (add) { c = add; picked = true; } const wait = !!e?.q && !picked; if (wait) c = e.c;
    const k = id ?? newId(), was = e ? { ...e } : null, old = e?.lib ?? pre?.lib ?? '', op = onlyTx(e ?? pre), v = val('fN'), same = e && v === (e.lib || e.n || '');
    // Un achat qui a déjà un libellé garde son lieu d'origine : c'est le libellé qui change
    const lib = !e ? val('fL') : same ? old : old && v !== e.n ? v : '', n0 = e && (same || old) ? e.n ?? '' : v; if (!wait) lastCat = c;
    if (e && n !== m) saveConso(m, { [k]: deleteField() });
    saveConso(n, { [k]: { d, a, c, n: n0, at: e?.at ?? Date.now(), ok: e?.ok ?? !!pre?.tx, s: e ? e.s ?? null : ew.get(), lib: lib || deleteField(), ...(e?.q && { q: wait || deleteField() }), ...(!e && pre?.tx && { bk: true }), ...((e?.tx ?? pre?.tx) && { tx: e?.tx ?? pre.tx }) } });
    if (op && lib !== old) saveLib({ tx: op }, lib);
    if (pre?.tx) learn(pre.key, { c, n: val('fN') });
    // Catégorie choisie pour une opération de la banque : retenue pour les prochaines du même nom
    const sorted = op && e && !e.sub && picked && (c !== e.c || e.q) ? R.labelKey(op.n) : '', rule = bankCfg.rules?.[sorted]; if (sorted) learn(sorted, { c, n: R.niceName(op) });
    toast(`${lib || n0 || c} : ${eur(a)}${n !== m ? `, en ${mName(n, { month: 'long' })}` : ''}.`, () => { if (!was || n !== m) saveConso(n, { [k]: deleteField() }); if (was) saveConso(m, { [k]: { ...was, lib: was.lib ?? deleteField() } }); if (op && lib !== old) saveLib({ tx: op }, old); if (sorted) learn(sorted, rule ?? {}); });
  });
  const paint = () => form.querySelectorAll('[data-cat]').forEach(x => { const on = x.dataset.cat === c; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); });
  const mark = () => { paint(); ew.sync(); }, ew = essWatch(() => C.isEssential(val('fN') || c, c, null), e?.s);
  form.querySelectorAll('[data-cat]').forEach(x => x.onclick = () => { c = x.dataset.cat; picked = true; newCatOff(); mark(); }); mark(); newCatOn(() => { c = ''; mark(); });
  $('#fN').addEventListener('input', () => { const k = known.get(val('fN').toLowerCase()); if (k && !picked) { c = k.cat; mark(); } });
  if (back) form.querySelector('.act [data-a=close]').outerHTML = '<button type="button" id="eBack">Annuler</button>', $('#eBack').onclick = back;
}

/* ---------- Scan de ticket : lu sur l'appareil ---------- */
const picker = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*', id: 'cam', hidden: true, ariaLabel: 'Photo du ticket' }); document.body.append(picker);
picker.onchange = () => { const f = picker.files[0]; picker.value = ''; if (f) scan(f); };
async function scan(file) {
  const url = URL.createObjectURL(file); let on = true;
  openDlg(`<h2>Lecture du ticket</h2><div class="shot"><img src="${url}" alt="Ticket photographié"><i></i></div><div class="pbar" style="--k:var(--c2)"><i id="rd" style="width:4%"></i></div><p class="note" role="status">La photo reste sur ton téléphone, rien n’est envoyé.</p><div class="act"><button type="button" data-a="close">Annuler</button></div>`, null);
  dlg.addEventListener('close', () => { on = false; URL.revokeObjectURL(url); }, { once: true });
  let r = null;
  try { const { read } = await import('./ticket.js'); r = await read(file, p => { const b = $('#rd'); if (b && on) b.style.width = `${Math.round(p * 100)}%`; }, C.isoDay(), C.places(S)); } catch (e) { console.warn(e); }
  if (!on || !open) return;
  dlg.close();
  const first = `${C.firstMonth(S, cur)}-01`, miss = r && [!r.amount && 'le montant', !r.name && 'le lieu', !r.date && 'la date'].filter(Boolean);
  const note = !r ? 'Lecture impossible. Saisis l’achat à la main, ou reprends une photo nette.' : miss.length === 3 ? 'Je n’ai rien pu lire. Reprends la photo de près, bien à plat, ou saisis l’achat.' : `${miss.length ? `Je n’ai pas pu lire ${miss.join(' ni ')}. ` : ''}Vérifie avant d’ajouter.${r.date && r.date < first ? ' La date du ticket est antérieure au premier mois de l’appli.' : ''}`;
  buyDlg(null, { title: 'Ticket lu', note, a: r?.amount ?? null, n: r?.name ?? '', c: r?.cat ?? null, d: r?.date >= first ? r.date : null });
}

/* ---------- Wero : l'appli prépare, la banque envoie ---------- */
function weroDlg() {
  const who = [...new Set(Object.values(S.conso).flatMap(x => Object.values(x.e ?? {})).sort((a, b) => b.at - a.at).map(e => /^Wero à (.+?)(?:, |$)/.exec(e.n ?? '')?.[1]).filter(Boolean))].slice(0, 4);
  openDlg(`<h2>Préparer un Wero</h2><label>À qui ?<input id="wP" maxlength="24" autocomplete="off"></label>${who.length ? `<div class="chips">${who.map(w => `<button type="button" data-g="${esc(w)}">${esc(w)}</button>`).join('')}</div>` : ''}
  ${money('fA', 'Montant', null)}<div class="two"><label>Pour quoi ?<input id="wM" maxlength="24" autocomplete="off" placeholder="Facultatif"></label><label>Catégorie<select id="wC">${CONSO.map(c => `<option ${c === 'Restos' ? 'selected' : ''}>${c}</option>`).join('')}</select></label></div>
  <fieldset><legend>Il partira de</legend><label class="opt"><input type="radio" name="wF" value="cb" checked>Mon compte conso</label><label class="opt"><input type="radio" name="wF" value="main">Mon compte principal</label></fieldset>${foot('Continuer')}`, () => {
    const p = val('wP'), a = amt('fA'), x = { p, a, why: val('wM'), c: val('wC'), from: form.elements.wF.value };
    if (!p) return 'Indique à qui tu l’envoies.'; if (!(a > 0)) return 'Indique un montant supérieur à zéro.';
    setTimeout(() => weroSend(x));
  });
  form.querySelectorAll('[data-g]').forEach(b => b.onclick = () => { $('#wP').value = b.dataset.g; });
}
function weroSend({ p, a, why, c, from }) {
  openDlg(`<h2>À toi de l’envoyer</h2><div class="bill"><span>Wero à ${esc(p)}</span><strong class="num">${eur(a)}</strong>${why ? `<span>${esc(why)}</span>` : ''}</div>
  <ol><li>Copie le montant.</li><li>Ouvre l’appli de ta banque, rubrique Wero, et valide l’envoi.</li><li>Reviens ici et confirme : la dépense se note toute seule.</li></ol>
  <div class="btns"><button type="button" id="wA">Copier le montant</button>${why ? '<button type="button" id="wT">Copier le motif</button>' : ''}</div><div class="act"><button type="button" data-a="close">Pas envoyé</button><button class="pink">C’est envoyé</button></div>`, () => {
    const first = C.firstMonth(S, cur), pay = payM()(C.isoDay()), m = pay < first ? first : pay, d = pay < first ? `${first}-01` : C.isoDay(), n = `Wero à ${p}${why ? `, ${why}` : ''}`, id = newId();
    if (from === 'cb') saveConso(m, { [id]: { d, a, c, n, at: Date.now(), ok: false, s: null } });
    else { saveItem(id, { name: n, cat: 'Achats', group: null, day: null, ess: null, kind: 'line', dir: 'out', from: m, to: null, count: 1, amounts: [{ from: m, amount: a }], order: Date.now() }); saveMonth(m, { done: { [id]: stamp() } }); }
    toast(`${n} : ${eur(a)} noté.`, () => { if (from === 'cb') saveConso(m, { [id]: deleteField() }); else { guard(deleteDoc(doc(db, 'items', id))); saveMonth(m, { done: { [id]: deleteField() } }); } });
  });
  const cp = (id, t) => { const b = $(id); if (b) b.onclick = async () => { try { await navigator.clipboard.writeText(t); b.textContent = 'Copié'; } catch { b.textContent = t; } }; };
  cp('#wA', field(a)); cp('#wT', why);
}

function linkDlg() {
  const l = C.monthLines(S, cur).filter(x => x.item.dir === 'out' && x.item.kind === 'line' && !x.item.count);
  if (!l.length) return toast('Ajoute d’abord une dépense mensuelle pour ce compte, dans l’onglet Courant.');
  openDlg(`<h2>Budget du compte conso</h2><label>Quelle dépense mensuelle l’alimente ?<select id="fI">${l.map(x => `<option value="${esc(x.item.id)}">${esc(x.item.name)}, ${eur(x.amount)}</option>`).join('')}</select></label>${foot('Choisir')}`, () => { guard(setDoc(doc(db, 'config', 'main'), { conso: val('fI') }, { merge: true })); });
}

/* ---------- Actions ---------- */
function download(name, text, type) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
const csvCell = s => { s = String(s); if (/^[=+\-@]/.test(s) && !/^-?[\d,]+$/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };
let bioOk = false; K.bioReady().then(x => { bioOk = x; });
const A = {
  lockNow: () => { open = false; askPin(); },
  pinNew: () => { const go = () => newPin(() => { unlock(); toast('Code enregistré.'); }); S.config.lock ? confirmPin(go) : go(); },
  pinOff: () => sure('Supprimer le code ?', 'L’appli s’ouvrira sans rien demander. Ton code actuel t’est demandé juste après.', 'Supprimer', () => confirmPin(() => { K.bioOff(); K.store.set('pinLater', Date.now() + 3650 * 864e5); guard(updateDoc(doc(db, 'config', 'main'), { lock: deleteField() })); unlock(); toast('Code supprimé.'); })),
  bio: () => { if (K.bioOn(S.config.lock)) { K.bioOff(); render(); if (dlg.open) setDlg('sec'); toast('Désactivé sur cet appareil.'); } else confirmPin(async () => { try { await K.bioAdd(S.config.lock); unlock(); toast('Activé sur cet appareil.'); } catch { unlock(); toast('L’activation n’a pas abouti.'); } }); },
  logout, install,
  slice: (d, b) => { const p = b.closest('.pie'); sel[p.id] = sel[p.id] === d.key ? '' : d.key; center(p, sel[p.id]); },
  goal: goalDlg, mainAcc: mainDlg, buy: d => d.id ? cardDlg({ buy: d.id }) : buyDlg(), scan: () => { picker.setAttribute('capture', 'environment'); picker.click(); }, scanFile: () => { picker.removeAttribute('capture'); picker.click(); }, wero: weroDlg, spin: turn, recap: recapDlg, remind: remindDlg, settings: () => setDlg(), banks: () => setDlg('bank'), review: () => { rvNote = null; reviewDlg(); },
  wheelOk: () => { const m = C.monday(); guard(setDoc(doc(db, 'config', 'main'), { wheel: { [m]: { ok: true } } }, { merge: true })); burst(); toast('Défi réussi, une étoile de plus.', () => guard(setDoc(doc(db, 'config', 'main'), { wheel: { [m]: { ok: deleteField() } } }, { merge: true }))); },
  cut: d => { cuts[d.id] = +d.n; render(); }, link: linkDlg,
  seen: d => { const e = S.conso[cur].e[d.id]; saveConso(cur, { [d.id]: { ok: !e.ok } }); },
  later: () => { later.set(); render(); },
  close: () => dlg.close(),
  go: d => { const m = C.add(cur, +d.n); if (m >= lowOf(tab())) { cur = m; render(); } },
  today: () => { cur = startMonth(); render(); },
  open: d => { cur = d.m; location.hash = '#mois'; },
  // Le volet finit de se fermer avant de changer d'écran
  hist: () => { dlg.close(); setTimeout(() => { location.hash = '#historique'; }); }, back: () => { location.hash = `#${before === 'historique' ? 'mois' : before}`; },
  add: addDlg, put: () => { const l = C.monthLines(S, cur).find(x => x.item.kind === 'savings' && !x.skip && !x.done); return l ? savingsDlg(l) : potsDlg(); },
  mvAcc: d => { mv.acc = d.k; render(); }, mvWhen: d => { mv.when = d.k; mv.n = 40; mv.lo = 4; render(); }, lib: d => { const x = pastAll().find(x => x.id === d.k); if (x) moveDlg(x); }, mvPick: d => { const x = shown.get(d.k), p = x && finds().list.find(p => p.txs.some(t => t.id === x.id)); rvNote = null; if (x) typeDlg(x.tx, { m: p?.m ?? C.firstMonth(S, C.nowMonth()) }); }, mvHint: d => { const x = shown.get(d.k); if (x?.hint) link(x.tx, x.hint.to, x.d.slice(0, 7)); }, mvNo: d => { const x = shown.get(d.k); if (x?.tx) toast(`${x.name} : ignorée.`, change(T.ignore(S, bankTx, x.tx, bankCfg))); }, mvOffs: () => { mv.no = !mv.no; render(); }, mvLoose: () => { mv.lo = Infinity; render(); }, mvMore: () => { mv.n += 40; render(); },
  mvOk: d => { const p = finds().list.find(x => pKey(x) === d.k); if (p) accept([p]); }, mvOne: d => { const p = finds().list.find(x => pKey(x) === d.k); rvNote = null; if (p) reviewOne(p); },
  salary: () => salaryDlg(), pots: potsDlg, new: () => newDlg(), newSub: () => newDlg('out', null, null, true), income: d => newDlg('in', d.n ? +d.n : null),
  all: () => { const ds = [...document.querySelectorAll('details[data-k^="m:"]')], o = !ds.some(d => d.open); ds.forEach(d => { d.open = o; }); }, edit: d => cardDlg({ id: d.id }),
  tick: d => {
    navigator.vibrate?.(12);
    const m = cur, ids = d.id.split(' '), ls = C.monthLines(S, m).filter(l => ids.includes(l.item.id));
    const sv = ls.find(l => l.item.kind === 'savings'); if (sv) return savingsDlg(sv);
    if (ls.length === 1 && ls[0].item.id === C.consoItem(S)?.id) return consoTick(ls[0]);
    const at = Date.now(), todo = ls.filter(l => !l.done).map(l => l.item.id); saveMonth(m, { done: Object.fromEntries(todo.map(i => [i, { at }])) });
    toast(`${ls.length > 1 ? ls[0].item.group : ls[0].item.name} : pointé.`, () => saveMonth(m, { done: Object.fromEntries(todo.map(i => [i, deleteField()])) }));
  },
  untick: d => {
    const m = cur, ids = d.id.split(' '), old = Object.fromEntries(ids.map(i => [i, S.months[m].done[i]]));
    saveMonth(m, { done: Object.fromEntries(ids.map(i => [i, deleteField()])) }); toast('Dépointé.', () => saveMonth(m, { done: old }));
  },
  subTick: d => {
    navigator.vibrate?.(12);
    const m = cur, l = C.consoSubs(S, m).find(x => x.item.id === d.id), was = l.done;
    saveConso(m, { [d.id]: was ? deleteField() : subBuy(l.item, l.amount, subDay(l.item, m)) });
    toast(was ? 'Dépointé.' : `${l.item.name} : pointé.`, () => saveConso(m, { [d.id]: was ?? deleteField() }));
  },
  unskip: d => saveMonth(cur, { skip: { [d.id]: deleteField() } }),
  carry: () => {
    const p = C.add(cur, -1), ls = C.view(S, p).todo, b = writeBatch(db), sfx = ` (${mName(p, { month: 'long' })})`;
    for (const l of ls) b.set(doc(db, 'items', newId()), { name: l.item.name + sfx, cat: l.item.cat, group: l.item.group ? l.item.group + sfx : null, day: null, kind: l.item.kind, dir: 'out', from: cur, to: null, count: 1, plan: !C.isExtra(l.item), amounts: [{ from: cur, amount: l.amount }], order: l.item.order + .5 });
    b.set(doc(db, 'months', p), { skip: Object.fromEntries(ls.map(l => [l.item.id, true])) }, { merge: true });
    guard(b.commit()); toast(`Reporté sur ${mName(cur, { month: 'long' })}.`);
  },
  preset: d => { const r = d.r === 'stat' ? stat : hist, n = startMonth(); r.a = C.add(n, +d.x); r.b = C.add(n, +d.y); render(); },
  csv: () => {
    const rows = [['Mois', 'Libellé', 'Catégorie', 'Sens', 'Montant', 'Pointé le']];
    for (const v of histRows()) for (const l of v.lines) rows.push([v.m, C.lineName(l), l.item.cat, l.item.dir === 'in' ? 'Rentrée' : 'Dépense', field(l.amount), l.done ? new Date(l.done.at).toLocaleDateString('fr-FR') : '']);
    download(`comptes-${hist.a}-${hist.b}.csv`, '\ufeff' + rows.map(r => r.map(csvCell).join(';')).join('\r\n'), 'text/csv');
  },
  csvCb: () => {
    const rows = [['Date', 'Lieu', 'Catégorie', 'Montant', 'Essentiel', 'Pointé']];
    for (const m of C.range(hist.a, hist.b)) for (const e of C.conso(S, m).list.reverse()) rows.push([e.d, e.lib || e.n, e.c, field(e.a), C.isEssential(e.n || e.c, e.c, e.s) ? 'oui' : 'non', e.ok ? 'oui' : 'non']);
    download(`achats-cb-${hist.a}-${hist.b}.csv`, '\ufeff' + rows.map(r => r.map(csvCell).join(';')).join('\r\n'), 'text/csv');
  },
  json: () => download(`mes-comptes-${C.nowMonth()}.json`, JSON.stringify({ version: 1, ...S, live: undefined, config: { ...S.config, lock: undefined } }, null, 1), 'application/json'),
  blank: () => {
    const m = C.nowMonth(), b = writeBatch(db), base = { group: null, day: null, from: m, to: null, count: null, amounts: [{ from: m, amount: 0 }] };
    b.set(doc(db, 'items', 'salaire'), { ...base, name: 'Salaire', cat: 'Revenus', kind: 'salary', dir: 'in', order: 0 });
    b.set(doc(db, 'items', 'epargne'), { ...base, name: 'Épargne', cat: 'Épargne', kind: 'savings', dir: 'out', order: 1 });
    b.set(doc(db, 'config', 'main'), { livret: 0, tirelire: 0 }, { merge: true }); guard(b.commit());
  },
};
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) A[b.dataset.a](b.dataset, b); });
document.addEventListener('pointerover', e => { if (e.pointerType !== 'mouse') return; const k = e.target.closest?.('.slice, .list [data-k]'), at = k?.closest('.pie'); document.querySelectorAll('.pie').forEach(p => center(p, p === at ? k.dataset.key ?? k.dataset.k : sel[p.id])); });
document.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.r) { const r = t.dataset.r === 'stat' ? stat : hist; r[t.dataset.e] = t.value; if (r.a > r.b) r[t.dataset.e === 'a' ? 'b' : 'a'] = t.value; render(); }
  else if (t.id === 'onlyDone') { stat.done = t.checked; render(); }
  else if (t.id === 'statCat') { stat.cat = t.value; render(); }
  else if (t.id === 'imp' && t.files[0]) importFile(t.files[0]).finally(() => t.value = '');
});

const isYm = s => /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
async function importFile(f) {
  if (dlg.open) dlg.close();
  let j;
  try {
    j = JSON.parse(await f.text());
    const ok = Array.isArray(j.items) && j.items.length && j.items.every(i => i.id && !/\//.test(i.id) && i.name && isYm(i.from) && Array.isArray(i.amounts) && i.amounts.length && i.amounts.every(a => isYm(a.from) && Number.isFinite(a.amount))) && Object.keys(j.months ?? {}).every(isYm) && Object.entries(j.conso ?? {}).every(([m, x]) => isYm(m) && Object.values(x.e ?? {}).every(e => Number.isFinite(e.a) && /^\d{4}-\d\d-\d\d$/.test(e.d) && e.c));
    if (!ok) throw 0;
  } catch { return toast('Ce fichier n’est pas une sauvegarde de Mooty Money.'); }
  const write = () => {
    // Firestore limite un lot à 500 écritures
    const ops = [...S.items.filter(i => !j.items.some(x => x.id === i.id)).map(i => b => b.delete(doc(db, 'items', i.id))), ...Object.keys(S.months).filter(m => !j.months?.[m]).map(m => b => b.delete(doc(db, 'months', m))),
      ...Object.keys(S.conso).filter(m => !j.conso?.[m]).map(m => b => b.delete(doc(db, 'conso', m))), ...Object.entries(j.conso ?? {}).map(([m, d]) => b => b.set(doc(db, 'conso', m), d)),
      ...j.items.map(({ id, ...d }) => b => b.set(doc(db, 'items', id), d)), ...Object.entries(j.months ?? {}).map(([m, d]) => b => b.set(doc(db, 'months', m), d)), b => b.set(doc(db, 'config', 'main'), { ...j.config, ...(S.config.lock ? { lock: S.config.lock } : {}) })];
    for (let k = 0; k < ops.length; k += 400) { const b = writeBatch(db); ops.slice(k, k + 400).forEach(o => o(b)); guard(b.commit()); }
    cur = null; toast('Données importées.');
  };
  if (!S.items.length) return write();
  openDlg(`<h2>Remplacer toutes tes données ?</h2><p>Le contenu actuel sera effacé et remplacé par ce fichier (${j.items.length} lignes, ${Object.keys(j.months ?? {}).length} mois).</p>${foot('Remplacer')}`, () => { write(); });
}
