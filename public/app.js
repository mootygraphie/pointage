import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged, connectAuthEmulator } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, connectFirestoreEmulator, collection, doc, onSnapshot, setDoc, updateDoc, deleteDoc, writeBatch, deleteField, terminate, clearIndexedDbPersistence } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js';
import * as C from './calc.js';

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const nf = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });
const eur = n => nf.format(n).replace('-', '−');
const field = n => n == null ? '' : n.toFixed(2).replace('.', ',');
const mName = (m, o = { month: 'long', year: 'numeric' }) => new Date(+m.slice(0, 4), +m.slice(5) - 1, 1).toLocaleDateString('fr-FR', o);
const cap = s => s[0].toUpperCase() + s.slice(1);
const CATS = ['Logement', 'Vie courante', 'Voiture', 'Abonnements', 'Crédits', 'Prévoyance', 'Achats', 'Dons', 'Épargne'];
const CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" aria-hidden="true"><path d="M4 12.5l5.5 5.5L20 6.5"/></svg>';

let db, auth, S = { items: [], months: {}, config: {} }, loaded = {}, unsubs = [];
let cur = null, stat = { a: null, b: null, done: false, cat: '' }, hist = { a: null, b: null };

/* ---------- Connexion ---------- */
const gate = (msg, login) => { $('#gate').hidden = false; $('#app').hidden = true; $('#gateMsg').textContent = msg; $('#login').hidden = !login; };
let refused = false;
try {
  const cfg = await fetch('/__/firebase/init.json').then(r => { if (!r.ok) throw 0; return r.json(); });
  const app = initializeApp(cfg);
  auth = getAuth(app); auth.languageCode = 'fr';
  db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
  if (location.hostname === 'localhost') { connectAuthEmulator(auth, 'http://localhost:9099', { disableWarnings: true }); connectFirestoreEmulator(db, 'localhost', 8080); }
  onAuthStateChanged(auth, u => {
    unsubs.forEach(f => f()); unsubs = []; loaded = {};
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
  await signOut(auth);
  try { await terminate(db); await clearIndexedDbPersistence(db); } catch { /* un autre onglet est ouvert */ }
  location.reload();
};

function listen() {
  const fail = e => {
    if (e.code === 'permission-denied') { refused = true; signOut(auth); }
    else gate(`Impossible de lire tes données (${e.code}). Recharge la page.`, false);
  };
  const got = k => { loaded[k] = true; if (loaded.i && loaded.m && loaded.c) { $('#gate').hidden = true; $('#app').hidden = false; render(); } };
  // Un résultat vide venu du cache ne prouve pas que la base est vide : on attend le serveur.
  const fresh = s => !(s.metadata.fromCache && s.empty);
  unsubs = [
    onSnapshot(collection(db, 'items'), { includeMetadataChanges: true }, s => { if (!fresh(s) && !loaded.i) return; S.items = s.docs.map(d => ({ ...d.data(), id: d.id })).sort((a, b) => a.order - b.order); got('i'); }, fail),
    onSnapshot(collection(db, 'months'), s => { S.months = Object.fromEntries(s.docs.map(d => [d.id, d.data()])); got('m'); }, fail),
    onSnapshot(doc(db, 'config', 'main'), s => { S.config = s.data() ?? {}; got('c'); }, fail),
  ];
}

/* ---------- Écritures ---------- */
const guard = p => p.catch(e => toast(`Non enregistré (${e.code ?? e.message}).`));
const saveMonth = (m, data) => guard(setDoc(doc(db, 'months', m), data, { merge: true }));
const newId = () => doc(collection(db, 'items')).id;
const saveItem = (id, data) => guard(setDoc(doc(db, 'items', id), data));
const patchItem = (id, data) => guard(updateDoc(doc(db, 'items', id), data));
const stamp = (extra = {}) => ({ at: Date.now(), ...extra });

let tt;
function toast(msg, undo) {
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
const installCard = () => canInstall() && Date.now() > later.get() ? `<div class="inst"><img src="icon.svg" alt="" width="48" height="48"><div><strong>Installe Mooty Money</strong><p class="note">Une icône sur ton écran d’accueil, et l’appli en plein écran.</p></div><div class="btns"><button data-a="install" class="pink">Installer</button><button data-a="later" class="link">Plus tard</button></div></div>` : '';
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
const tab = () => ({ '#stats': 'stats', '#historique': 'historique' })[location.hash] ?? 'mois';
addEventListener('hashchange', () => { render(); scrollTo(0, 0); });

function render() {
  if (!S.items.length) { $('#main').innerHTML = welcome(); return; }
  cur ??= startMonth();
  document.querySelectorAll('nav a').forEach(a => a.hash === '#' + tab() ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  const seen = new Map([...document.querySelectorAll('details')].map(d => [d.dataset.k, d.open])), f = document.activeElement?.id;
  $('#main').innerHTML = { mois: monthPage, stats: statsPage, historique: histPage }[tab()]();
  // « Passées » est replié sur téléphone, ouvert sur grand écran
  document.querySelectorAll('details').forEach(d => d.open = seen.get(d.dataset.k) ?? (d.dataset.k === 'passed' && matchMedia('(min-width:821px)').matches));
  if (f && !$('#dlg').open) document.getElementById(f)?.focus({ preventScroll: true });
}

const welcome = () => `<div class="pad page"><div class="empty"><h2>Bienvenue</h2>
  <p>Importe ton fichier <strong>mes-donnees.json</strong> pour retrouver tes dépenses fixes déjà saisies.</p>
  <label>Fichier de données<br><input type="file" id="imp" accept=".json,application/json"></label>
  <button data-a="blank">Commencer sans fichier</button><button class="link" data-a="logout">Déconnexion</button></div></div>`;

function grouped(lines) { // une ligne par dépense, ou par groupe pointé ensemble
  const g = new Map();
  for (const l of lines) { const k = l.item.group || l.item.id; (g.get(k) ?? g.set(k, []).get(k)).push(l); }
  return [...g.values()].map(ls => ({ ls, name: ls.length > 1 ? ls[0].item.group : ls[0].item.name, amount: C.r2(ls.reduce((s, l) => s + l.amount, 0)), day: ls[0].item.day }));
}
const more = (i) => `<button class="more" data-a="edit" data-id="${esc(i.id)}" aria-label="Modifier ${esc(i.name)}">•••</button>`;
function row(g, last) {
  const l = g.ls[0], many = g.ls.length > 1, done = !!l.done, ids = g.ls.map(x => x.item.id).join(' ');
  const bits = [];
  if (!many && l.nth) bits.push(`mensualité ${l.nth} sur ${l.item.count}`);
  if (done) { bits.push(`pointé le ${new Date(l.done.at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}`); if (l.item.kind === 'savings') bits.push(`livret ${eur(l.done.livret)}, tirelire ${eur(l.done.tirelire)}`); }
  else if (g.day) bits.push(`vers le ${g.day}`);
  return `<div class="row ${last ? 'last' : ''}"><button class="tick ${done ? 'done' : ''}" id="t-${esc(l.item.id)}" data-a="${done ? 'untick' : 'tick'}" data-id="${esc(ids)}" aria-label="${done ? 'Dépointer' : 'Pointer'} ${esc(g.name)}">${CHECK}</button>
  <div><strong>${esc(g.name)}</strong>${bits.length ? `<small>${esc(bits.join(' · '))}</small>` : ''}</div><span class="num">${l.item.dir === 'in' ? '+ ' : ''}${eur(g.amount)}</span>${many ? '<span></span>' : more(l.item)}
  ${many ? g.ls.map(x => `<div class="sub"><span>${esc(x.item.name)}${x.nth ? ` · ${x.nth}/${x.item.count}` : ''}</span><span>${eur(x.amount)}</span>${more(x.item)}</div>`).join('') : ''}</div>`;
}

function monthPage() {
  const v = C.view(S, cur), sal = v.ins.find(l => l.item.kind === 'salary'), b = C.savingsBalances(S);
  const over = Math.max(0, -v.opening), base = Math.max(v.income + Math.max(0, v.opening), over + v.out, 1);
  const seg = [['b-over', over], ['b-pass', v.passedSum], ['b-todo', v.todoSum], ['b-left', Math.max(0, v.end)]].filter(x => x[1] > 0);
  const note = { typed: '', estimated: 'Solde de départ estimé d’après le mois précédent.', missing: 'Sans compter ton découvert ou ton solde de départ, encore à renseigner.' }[v.openingKind];
  const byCat = {}; for (const l of v.todo) (byCat[l.item.cat] ??= []).push(l);
  const extraIn = v.ins.filter(l => l.item.kind !== 'salary');
  // Restes du mois précédent, seulement quand le mois affiché a vraiment commencé
  const prev = C.add(cur, -1), first = C.firstMonth(S, cur);
  const late = prev >= first && (cur <= C.nowMonth() || sal?.done) ? C.view(S, prev).todo : [];
  return `<div class="hero pad">
    <div class="month"><button data-a="go" data-n="-1" id="mPrev" aria-label="Mois précédent"${cur <= C.firstMonth(S, cur) ? ' disabled' : ''}>←</button><h1>${esc(cap(mName(cur)))}</h1><button data-a="go" data-n="1" id="mNext" aria-label="Mois suivant">→</button>${cur !== startMonth() ? '<button class="link" data-a="today">Mois en cours</button>' : ''}</div>
    <div class="end"><div><p>Solde prévu en fin de mois</p><div class="num ${v.end < 0 ? 'neg' : ''}" id="end">${eur(v.end)}</div><p class="note">${note}</p></div></div>
    <div class="bar" aria-hidden="true">${seg.map(([c, n]) => `<i class="${c}" style="width:${n / base * 100}%"></i>`).join('')}</div>
    <div class="key">
      <div><span><i class="b-todo"></i>Reste à passer</span><div class="num" id="todo">${eur(v.todoSum)}</div></div>
      <div><span><i class="b-pass"></i>Déjà passé</span><div class="num">${eur(v.passedSum)}</div></div>
      <div><span>Sur le compte</span><div class="num ${v.balance < 0 ? 'neg' : ''}" id="bal">${eur(v.balance)}</div></div>
      <div><span>Salaire ${sal?.done ? 'reçu' : 'attendu'}</span><div class="num">${eur(sal?.amount ?? 0)}</div></div>
    </div>
    <button id="bOpen" data-a="salary" class="start ${v.openingKind === 'typed' ? '' : 'pink'}">${v.openingKind === 'missing' ? '<span>Saisir mon découvert et mon salaire</span>' : `<span>${v.opening < 0 ? '<i class="b-over"></i>Découvert' : 'Solde'} avant le salaire</span><strong>${eur(v.opening)}</strong>`}</button></div>
  <div class="pad cols"><div>
    ${installCard()}
    ${late.length ? `<div class="warn"><span>${late.length} ${late.length > 1 ? 'paiements ne sont pas passés' : 'paiement n’est pas passé'} en ${esc(mName(prev, { month: 'long' }))}.</span><span><button data-a="go" data-n="-1">Voir</button> <button data-a="carry">Reporter ici</button></span></div>` : ''}
    <section><div class="top"><h2>À passer</h2><span class="note">${v.passed.length} sur ${v.outs.length} pointées</span><button data-a="new" class="add"><b aria-hidden="true">+</b>Ajouter</button></div>
    ${v.todo.length ? Object.entries(byCat).map(([c, ls]) => { const g = grouped(ls).sort((x, y) => (x.day ?? 99) - (y.day ?? 99)); return `<div class="cat"><h3>${esc(c)}</h3><span>${eur(ls.reduce((s, l) => s + l.amount, 0))}</span></div>${g.map((x, i) => row(x, i === g.length - 1)).join('')}`; }).join('') : '<div class="empty"><h3>Tout est passé pour ce mois.</h3></div>'}</section></div>
    <div>${extraIn.length ? `<section><h2>Autres rentrées</h2><div class="cat"></div>${grouped(extraIn).map((g, i, a) => row(g, i === a.length - 1)).join('')}</section>` : ''}
    <section><div class="top"><h2>Épargne</h2><button class="link" data-a="pots">Ajuster</button></div><div class="pots"><div>Livret<div class="num" id="livret">${eur(b.livret)}</div></div><div>Tirelire<div class="num" id="tirelire">${eur(b.tirelire)}</div></div></div></section>
    <section class="done"><details data-k="passed"><summary><h2 class="n">Passées</h2><span class="note">${eur(v.passedSum)}</span></summary>${v.passed.length ? grouped(v.passed).sort((x, y) => y.ls[0].done.at - x.ls[0].done.at).map(g => row(g)).join('') : '<p class="note">Rien n’est encore pointé.</p>'}</details></section>
    ${v.skipped.length ? `<section><h2>Ignorées ce mois-ci</h2>${v.skipped.map(l => `<div class="cat"><span>${esc(l.item.name)}, ${eur(l.amount)}</span><button class="link" data-a="unskip" data-id="${esc(l.item.id)}">Rétablir</button></div>`).join('')}</section>` : ''}</div></div>`;
}

const monthOpts = sel => C.range(C.firstMonth(S, cur), C.add(C.nowMonth(), 12)).map(m => `<option value="${m}" ${m === sel ? 'selected' : ''}>${esc(cap(mName(m)))}</option>`).join('');
function clampRange(r) { const f = C.firstMonth(S, cur), l = C.add(C.nowMonth(), 12), c = x => x < f ? f : x > l ? l : x; r.a = c(r.a); r.b = c(r.b); if (r.a > r.b) r.b = r.a; }
const period = (r, k) => `<label>Du mois de<select id="${k}A" data-r="${k}" data-e="a">${monthOpts(r.a)}</select></label><label>à<select id="${k}B" data-r="${k}" data-e="b">${monthOpts(r.b)}</select></label>`;
const presets = k => [['Ce mois', 0, 0], ['3 derniers mois', -2, 0], ['12 derniers mois', -11, 0], ['3 prochains mois', 1, 3]].map(([t, a, b]) => `<button data-a="preset" data-r="${k}" data-x="${a}" data-y="${b}">${t}</button>`).join('');
const pct = (a, b) => b ? Math.round(a / b * 100) + ' %' : '–';

function statsPage() {
  stat.a ??= cur; stat.b ??= cur; clampRange(stat);
  const st = C.stats(S, C.range(stat.a, stat.b), stat.done), top = st.cats[0]?.total || 1;
  if (!st.cats.some(c => c.name === stat.cat)) stat.cat = '';
  const pm = st.perMonth.map(p => ({ m: p.m, v: stat.cat ? C.r2(p.byCat[stat.cat] ?? 0) : p.total })), mx = Math.max(...pm.map(p => p.v), 1);
  return `<div class="pad page"><h1>Stats</h1><div class="filters">${period(stat, 'stat')}<div class="scroll">${presets('stat')}</div><label class="check"><input type="checkbox" id="onlyDone" ${stat.done ? 'checked' : ''}>Seulement ce qui est pointé</label></div>
  <div class="figs"><div>Rentrées<div class="num">${eur(st.income)}</div></div><div>Dépenses<div class="num">${eur(st.out - st.savings)}</div></div><div>Épargne<div class="num">${eur(st.savings)}</div><span class="note">${pct(st.savings, st.income)} des rentrées</span></div><div>Reste<div class="num ${st.income < st.out ? 'neg' : ''}">${eur(C.r2(st.income - st.out))}</div></div></div>
  <section><h2>Répartition par catégorie</h2><p class="note">Touche une catégorie pour voir le détail.</p>
  ${st.cats.map(c => `<details data-k="${esc(c.name)}"><summary class="hb ${c.name === 'Épargne' ? 'save' : ''}"><span class="n">${esc(c.name)}</span><span class="t"><i style="width:${c.total / top * 100}%"></i></span><span class="v">${eur(c.total)} <small>${pct(c.total, st.out)}</small></span></summary><ul>${c.items.map(([n, a]) => `<li><span>${esc(n)}</span><span>${eur(a)}</span></li>`).join('')}</ul></details>`).join('') || '<p>Rien sur cette période.</p>'}</section>
  <section><div class="top"><h2>Mois par mois</h2><label>Catégorie <select id="statCat"><option value="">Toutes</option>${st.cats.map(c => `<option ${c.name === stat.cat ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label></div>
  ${pm.map(p => `<div class="hb"><span>${esc(cap(mName(p.m)))}</span><span class="t"><i style="width:${p.v / mx * 100}%"></i></span><span class="v">${eur(p.v)}</span></div>`).join('')}</section></div>`;
}

function histRows() { return C.range(hist.a, hist.b).map(m => C.view(S, m)); }
function histPage() {
  hist.a ??= C.firstMonth(S, cur); hist.b ??= cur > C.nowMonth() ? cur : C.nowMonth(); clampRange(hist);
  const vs = histRows(), t = k => eur(C.r2(vs.reduce((s, v) => s + v[k], 0))), n = v => `${v.passed.length} sur ${v.outs.length}`;
  return `<div class="pad page"><h1>Historique</h1><div class="filters">${period(hist, 'hist')}<div class="scroll">${presets('hist')}</div></div>
  <table><thead><tr><th>Mois</th><th>Rentrées</th><th>Dépenses et épargne</th><th>dont épargne</th><th>Solde de fin</th><th>Pointées</th></tr></thead>
  <tbody>${vs.slice().reverse().map(v => `<tr><td><button class="link" data-a="open" data-m="${v.m}">${esc(cap(mName(v.m)))}</button></td><td data-l="Rentrées">${eur(v.income)}</td><td data-l="Dépenses et épargne">${eur(v.out)}</td><td data-l="dont épargne">${eur(v.savings)}</td><td data-l="Solde de fin" class="${v.end < 0 ? 'neg' : ''}">${eur(v.end)}</td><td data-l="Pointées">${n(v)}</td></tr>`).join('')}</tbody>
  ${vs.length > 1 ? `<tfoot><tr><td>Total</td><td data-l="Rentrées">${t('income')}</td><td data-l="Dépenses et épargne">${t('out')}</td><td data-l="dont épargne">${t('savings')}</td><td></td><td></td></tr></tfoot>` : ''}</table>
  <section><h2>Sauvegarde</h2><div class="btns"><button data-a="csv">Exporter la période (CSV)</button><button data-a="json">Tout sauvegarder (JSON)</button></div>
  <p style="margin-top:20px"><label>Restaurer une sauvegarde JSON<br><input type="file" id="imp" accept=".json,application/json"></label></p></section><section class="btns">${canInstall() ? '<button data-a="install">Installer l’app</button>' : ''}<button data-a="logout">Déconnexion</button></section></div>`;
}

/* ---------- Fenêtres de saisie ---------- */
const dlg = $('#dlg'), form = $('#form');
let onSave = null;
function openDlg(html, save, live) {
  form.innerHTML = html + '<p class="err" role="alert" hidden></p>'; onSave = save; form.oninput = live ?? null; live?.(); dlg.showModal();
}
form.onsubmit = e => { e.preventDefault(); const err = onSave?.(); const p = form.querySelector('.err'); if (err) { p.textContent = err; p.hidden = false; } else dlg.close(); };
dlg.onclick = e => { if (e.target === dlg) dlg.close(); };
const val = id => document.getElementById(id)?.value.trim() ?? '';
const amt = id => C.parseAmount(val(id));
const foot = t => `<div class="act"><button type="button" data-a="close">Annuler</button><button class="pink">${t}</button></div>`;
const money = (id, label, v) => `<label>${label}<input id="${id}" inputmode="decimal" autocomplete="off" value="${field(v)}"></label>`;

function salaryDlg() {
  const v = C.view(S, cur), l = v.ins.find(x => x.item.kind === 'salary'), typed = v.openingKind === 'typed', m = cur;
  if (!l) return toast('Aucun salaire pour ce mois.');
  const neg = v.opening <= 0;
  const read = () => { const a = amt('fO') ?? (val('fO') ? null : 0); return a == null ? null : a < 0 ? a : form.elements.sg.value === 'neg' ? (a ? -a : 0) : a; };
  openDlg(`<h2>Salaire de ${esc(mName(m, { month: 'long' }))}</h2>
  <fieldset><legend>Ton compte juste avant le virement</legend><label class="opt"><input type="radio" name="sg" value="neg" ${neg ? 'checked' : ''}>À découvert</label><label class="opt"><input type="radio" name="sg" value="pos" ${neg ? '' : 'checked'}>Positif</label></fieldset>
  ${money('fO', 'Montant du découvert ou du solde', v.openingKind === 'missing' ? null : Math.abs(v.opening))}
  ${money('fS', 'Salaire versé', l.amount)}
  <label class="opt"><input type="checkbox" id="fK">Garder ce salaire pour les mois suivants</label>
  <label class="opt"><input type="checkbox" id="fR" ${l.done || !typed ? 'checked' : ''}>Le salaire est arrivé</label>
  <div class="prev"><div><span>Après le salaire</span><strong id="p1"></strong></div><div><span>Fin de mois prévue</span><strong id="p2"></strong></div></div>${foot('Enregistrer')}`,
  () => {
    const o = read(), s = amt('fS');
    if (o == null) return 'Indique le découvert ou le solde, par exemple 250,40.';
    if (s == null || s < 0) return 'Indique un salaire valide.';
    const id = l.item.id, keep = $('#fK').checked;
    saveMonth(m, { opening: o, done: { [id]: $('#fR').checked ? (l.done ?? stamp()) : deleteField() }, amt: { [id]: !keep && s !== l.amount ? s : keep ? deleteField() : S.months[m]?.amt?.[id] ?? deleteField() } });
    if (keep) patchItem(id, { amounts: setFrom(l.item, m, s) });
    toast('Salaire et solde enregistrés.');
  }, () => { const o = read(), s = amt('fS'); $('#p1').textContent = o == null || s == null ? '–' : eur(C.r2(o + s)); $('#p2').textContent = o == null || s == null ? '–' : eur(C.r2(v.end - v.opening - l.amount + o + s)); });
}
const setFrom = (it, m, a) => [...it.amounts.filter(x => x.from < m), { from: m, amount: a }];

function savingsDlg(l) {
  const b = C.savingsBalances(S), m = cur;
  const modes = [['prop', 'Comme aujourd’hui'], ['half', 'Moitié-moitié'], ['level', 'Équilibrer les deux'], ['livret', 'Tout au livret'], ['tirelire', 'Tout à la tirelire']];
  let mode = 'prop';
  const total = () => amt('fA');
  const live = e => {
    const t = total(); if (t == null || t < 0) return;
    const r = $('#fL');
    if (e?.target?.id === 'fL') mode = null;
    if (e?.target?.id === 'fA' || !e) { r.max = t; if (!mode) mode = 'prop'; }
    if (mode) r.value = Math.round(C.split(t, mode, b) * 100) / 100;
    const li = C.r2(+r.value), ti = C.r2(t - li);
    form.querySelectorAll('[data-mode]').forEach(x => { x.classList.toggle('on', x.dataset.mode === mode); x.setAttribute('aria-pressed', x.dataset.mode === mode); });
    $('#sL').textContent = `+ ${eur(li)} → ${eur(C.r2(b.livret + li))}`; $('#sT').textContent = `+ ${eur(ti)} → ${eur(C.r2(b.tirelire + ti))}`;
  };
  openDlg(`<h2 tabindex="-1" autofocus>Répartir l’épargne</h2>${money('fA', 'Montant épargné ce mois-ci', l.amount)}
  <div class="chips">${modes.map(([k, t]) => `<button type="button" data-mode="${k}">${t}</button>`).join('')}</div>
  <label>Part du livret<input type="range" id="fL" min="0" max="${l.amount}" step="0.01"></label>
  <div class="prev"><div><span>Livret</span><strong id="sL"></strong></div><div><span>Tirelire</span><strong id="sT"></strong></div></div>${foot('Pointer l’épargne')}`,
  () => {
    const t = total(); if (t == null || t < 0) return 'Indique un montant valide.';
    const li = C.r2(+$('#fL').value);
    saveMonth(m, { done: { [l.item.id]: stamp({ livret: li, tirelire: C.r2(t - li) }) } });
    toast('Épargne pointée.', () => saveMonth(m, { done: { [l.item.id]: deleteField() } }));
  }, live);
  form.querySelectorAll('[data-mode]').forEach(x => x.onclick = () => { mode = x.dataset.mode; live({}); });
}

function potsDlg() {
  const b = C.savingsBalances(S);
  openDlg(`<h2>Ajuster les soldes</h2><p>Après un retrait ou des intérêts, recopie les montants réels.</p><div class="two">${money('fL', 'Livret', b.livret)}${money('fT', 'Tirelire', b.tirelire)}</div>${foot('Enregistrer')}`, () => {
    const l = amt('fL'), t = amt('fT'); if (l == null || t == null) return 'Indique deux montants valides.';
    guard(setDoc(doc(db, 'config', 'main'), { livret: C.r2((S.config.livret ?? 0) + l - b.livret), tirelire: C.r2((S.config.tirelire ?? 0) + t - b.tirelire) }, { merge: true }));
  });
}

const allCats = () => [...new Set([...CATS, ...S.items.map(i => i.cat).filter(Boolean)])];
const common = (i = {}) => `<label>Nom<input id="fN" maxlength="60" autocomplete="off" value="${esc(i.name ?? '')}"></label>`;
const catGroup = (i = {}) => `<div class="two"><label>Catégorie<input id="fC" list="lc" maxlength="40" value="${esc(i.cat ?? 'Achats')}"></label><label>Jour du mois (facultatif)<input id="fD" inputmode="numeric" value="${esc(i.day ?? '')}"></label></div>
  <label>Pointer en même temps que (facultatif)<input id="fG" list="lg" maxlength="40" placeholder="Nom du groupe" value="${esc(i.group ?? '')}"></label>
  <datalist id="lc">${allCats().map(c => `<option value="${esc(c)}">`).join('')}</datalist><datalist id="lg">${[...new Set(S.items.map(x => x.group).filter(Boolean))].map(c => `<option value="${esc(c)}">`).join('')}</datalist>`;
function readCommon() {
  const d = val('fD'), day = d ? +d : null;
  if (!val('fN')) return 'Donne un nom.';
  if (d && !(Number.isInteger(day) && day >= 1 && day <= 31)) return 'Le jour doit être entre 1 et 31.';
  return { name: val('fN'), cat: val('fC') || 'Achats', group: val('fG') || null, day };
}

function newDlg() {
  const opts = C.range(C.firstMonth(S, cur), C.add(C.nowMonth(), 24)).map(m => `<option value="${m}" ${m === cur ? 'selected' : ''}>${esc(cap(mName(m)))}</option>`).join('');
  openDlg(`<h2>Ajouter une somme</h2>${common()}
  <div class="two">${money('fA', 'Montant', null)}<label>Sens<select id="fW"><option value="out">Dépense</option><option value="in">Rentrée</option></select></label></div>
  <fieldset><legend>Rythme</legend><label class="opt"><input type="radio" name="ry" value="once" checked>Une seule fois</label><label class="opt"><input type="radio" name="ry" value="n">Plusieurs mensualités</label><label class="opt"><input type="radio" name="ry" value="fix">Tous les mois, sans fin</label></fieldset>
  <div class="two"><label>À partir de<select id="fF">${opts}</select></label><label id="lNb">Nombre de mensualités<input id="fNb" inputmode="numeric" value="3"></label></div>
  <p class="note" id="tot"></p>${catGroup()}${foot('Ajouter')}`, () => {
    const c = readCommon(), a = amt('fA'), ry = form.elements.ry.value, n = +val('fNb');
    if (typeof c === 'string') return c;
    if (!(a > 0)) return 'Indique un montant supérieur à zéro.';
    if (ry === 'n' && !(Number.isInteger(n) && n >= 2 && n <= 360)) return 'Indique entre 2 et 360 mensualités.';
    const id = newId();
    saveItem(id, { ...c, kind: 'line', dir: val('fW'), from: val('fF'), to: null, count: ry === 'once' ? 1 : ry === 'n' ? n : null, amounts: [{ from: val('fF'), amount: a }], order: Date.now() });
    toast(`${c.name} ajouté.`, () => guard(deleteDoc(doc(db, 'items', id))));
  }, () => { const ry = form.elements.ry.value, a = amt('fA'), n = +val('fNb'); $('#lNb').hidden = ry !== 'n'; $('#tot').textContent = ry === 'n' && a > 0 && n > 1 ? `Total : ${eur(C.r2(a * n))}, jusqu’en ${mName(C.add(val('fF'), n - 1))}.` : ''; });
}

function editDlg(id) {
  const l = C.monthLines(S, cur).find(x => x.item.id === id), i = l?.item, m = cur; if (!i) return;
  const lock = i.kind === 'savings' && l.done, once = i.count === 1;
  openDlg(`<h2 tabindex="-1" autofocus>Modifier</h2>${common(i)}${lock ? '<p class="note">Pour changer le montant, dépointe d’abord l’épargne.</p>' : money('fA', 'Montant', l.amount)}
  ${once || lock ? '' : `<fieldset><legend>Ce montant s’applique</legend><label class="opt"><input type="radio" name="sc" value="one" ${S.months[m]?.amt?.[id] != null ? 'checked' : ''}>à ${esc(mName(m))} seulement</label><label class="opt"><input type="radio" name="sc" value="all" ${S.months[m]?.amt?.[id] != null ? '' : 'checked'}>à partir de ${esc(mName(m))}</label></fieldset>`}
  ${catGroup(i)}
  <div class="act">${once ? '' : '<button type="button" id="xSkip">Pas ce mois-ci</button>'}<button type="button" id="xStop">${once ? 'Supprimer' : 'Arrêter dès ce mois'}</button></div>${foot('Enregistrer')}`, () => {
    const c = readCommon(); if (typeof c === 'string') return c;
    if (!lock) {
      const a = amt('fA'); if (a == null || a < 0) return 'Indique un montant valide.';
      if (once || form.elements.sc.value === 'all') { if (a !== l.amount || S.months[m]?.amt?.[id] != null) { c.amounts = setFrom(i, m, a); if (S.months[m]?.amt?.[id] != null) saveMonth(m, { amt: { [id]: deleteField() } }); } }
      else if (a !== l.amount) saveMonth(m, { amt: { [id]: a } });
    }
    patchItem(id, c);
  });
  if ($('#xSkip')) $('#xSkip').onclick = () => { saveMonth(m, { skip: { [id]: true }, done: { [id]: deleteField() } }); dlg.close(); toast(`${i.name} ignoré ce mois-ci.`, () => saveMonth(m, { skip: { [id]: deleteField() }, ...(l.done ? { done: { [id]: l.done } } : {}) })); };
  $('#xStop').onclick = () => { const to = i.to ?? null; patchItem(id, { to: C.add(m, -1) }); dlg.close(); toast(once ? `${i.name} supprimé.` : `${i.name} arrêté.`, () => patchItem(id, { to })); };
}

/* ---------- Actions ---------- */
function download(name, text, type) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
const csvCell = s => { s = String(s); if (/^[=+\-@]/.test(s) && !/^-?[\d,]+$/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };
const A = {
  logout, install,
  later: () => { later.set(); render(); },
  close: () => dlg.close(),
  go: d => { const m = C.add(cur, +d.n); if (m >= C.firstMonth(S, cur)) { cur = m; render(); } },
  today: () => { cur = startMonth(); render(); },
  open: d => { cur = d.m; location.hash = '#mois'; },
  salary: salaryDlg, pots: potsDlg, new: newDlg, edit: d => editDlg(d.id),
  tick: d => {
    const m = cur, ids = d.id.split(' '), ls = C.monthLines(S, m).filter(l => ids.includes(l.item.id));
    const sv = ls.find(l => l.item.kind === 'savings'); if (sv) return savingsDlg(sv);
    const at = Date.now(); saveMonth(m, { done: Object.fromEntries(ids.map(i => [i, { at }])) });
    toast(`${ls.length > 1 ? ls[0].item.group : ls[0].item.name} : pointé.`, () => saveMonth(m, { done: Object.fromEntries(ids.map(i => [i, deleteField()])) }));
  },
  untick: d => {
    const m = cur, ids = d.id.split(' '), old = Object.fromEntries(ids.map(i => [i, S.months[m].done[i]]));
    saveMonth(m, { done: Object.fromEntries(ids.map(i => [i, deleteField()])) }); toast('Dépointé.', () => saveMonth(m, { done: old }));
  },
  unskip: d => saveMonth(cur, { skip: { [d.id]: deleteField() } }),
  carry: () => {
    const p = C.add(cur, -1), ls = C.view(S, p).todo, b = writeBatch(db), sfx = ` (${mName(p, { month: 'long' })})`;
    for (const l of ls) b.set(doc(db, 'items', newId()), { name: l.item.name + sfx, cat: l.item.cat, group: l.item.group ? l.item.group + sfx : null, day: null, kind: l.item.kind, dir: 'out', from: cur, to: null, count: 1, amounts: [{ from: cur, amount: l.amount }], order: l.item.order + .5 });
    b.set(doc(db, 'months', p), { skip: Object.fromEntries(ls.map(l => [l.item.id, true])) }, { merge: true });
    guard(b.commit()); toast(`Reporté sur ${mName(cur, { month: 'long' })}.`);
  },
  preset: d => { const r = d.r === 'stat' ? stat : hist, n = startMonth(); r.a = C.add(n, +d.x); r.b = C.add(n, +d.y); render(); },
  csv: () => {
    const rows = [['Mois', 'Libellé', 'Catégorie', 'Sens', 'Montant', 'Pointé le']];
    for (const v of histRows()) for (const l of v.lines) rows.push([v.m, l.item.name, l.item.cat, l.item.dir === 'in' ? 'Rentrée' : 'Dépense', field(l.amount), l.done ? new Date(l.done.at).toLocaleDateString('fr-FR') : '']);
    download(`comptes-${hist.a}-${hist.b}.csv`, '\ufeff' + rows.map(r => r.map(csvCell).join(';')).join('\r\n'), 'text/csv');
  },
  json: () => download(`mes-comptes-${C.nowMonth()}.json`, JSON.stringify({ version: 1, ...S }, null, 1), 'application/json'),
  blank: () => {
    const m = C.nowMonth(), b = writeBatch(db), base = { group: null, day: null, from: m, to: null, count: null, amounts: [{ from: m, amount: 0 }] };
    b.set(doc(db, 'items', 'salaire'), { ...base, name: 'Salaire', cat: 'Revenus', kind: 'salary', dir: 'in', order: 0 });
    b.set(doc(db, 'items', 'epargne'), { ...base, name: 'Épargne', cat: 'Épargne', kind: 'savings', dir: 'out', order: 1 });
    b.set(doc(db, 'config', 'main'), { livret: 0, tirelire: 0 }); guard(b.commit());
  },
};
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) A[b.dataset.a](b.dataset); });
document.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.r) { const r = t.dataset.r === 'stat' ? stat : hist; r[t.dataset.e] = t.value; if (r.a > r.b) r[t.dataset.e === 'a' ? 'b' : 'a'] = t.value; render(); }
  else if (t.id === 'onlyDone') { stat.done = t.checked; render(); }
  else if (t.id === 'statCat') { stat.cat = t.value; render(); }
  else if (t.id === 'imp' && t.files[0]) importFile(t.files[0]).finally(() => t.value = '');
});

const isYm = s => /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
async function importFile(f) {
  let j;
  try {
    j = JSON.parse(await f.text());
    const ok = Array.isArray(j.items) && j.items.length && j.items.every(i => i.id && !/\//.test(i.id) && i.name && isYm(i.from) && Array.isArray(i.amounts) && i.amounts.length && i.amounts.every(a => isYm(a.from) && Number.isFinite(a.amount))) && Object.keys(j.months ?? {}).every(isYm);
    if (!ok) throw 0;
  } catch { return toast('Ce fichier n’est pas une sauvegarde de Mooty Money.'); }
  const write = () => {
    // Firestore limite un lot à 500 écritures
    const ops = [...S.items.filter(i => !j.items.some(x => x.id === i.id)).map(i => b => b.delete(doc(db, 'items', i.id))), ...Object.keys(S.months).filter(m => !j.months?.[m]).map(m => b => b.delete(doc(db, 'months', m))),
      ...j.items.map(({ id, ...d }) => b => b.set(doc(db, 'items', id), d)), ...Object.entries(j.months ?? {}).map(([m, d]) => b => b.set(doc(db, 'months', m), d)), b => b.set(doc(db, 'config', 'main'), j.config ?? {})];
    for (let k = 0; k < ops.length; k += 400) { const b = writeBatch(db); ops.slice(k, k + 400).forEach(o => o(b)); guard(b.commit()); }
    cur = null; toast('Données importées.');
  };
  if (!S.items.length) return write();
  openDlg(`<h2>Remplacer toutes tes données ?</h2><p>Le contenu actuel sera effacé et remplacé par ce fichier (${j.items.length} lignes, ${Object.keys(j.months ?? {}).length} mois).</p>${foot('Remplacer')}`, () => { write(); });
}
