// Fausse banque, montants fictifs. Aucun appel réseau.
import test from 'node:test'; import assert from 'node:assert/strict';
import { generateKeyPairSync, createVerify } from 'node:crypto';
import * as B from '../functions/banque.js';
const T0 = Date.parse('2027-01-20T08:00:00Z');
const tx = (ref, d, a, n, x = {}) => ({ entry_reference: ref, status: 'BOOK', booking_date: d, credit_debit_indicator: a < 0 ? 'DBIT' : 'CRDT', transaction_amount: { currency: 'EUR', amount: String(Math.abs(a)) }, remittance_information: [n], ...x });
function setup() {
  const docs = new Map(), calls = [], pushed = [], w = { now: T0, status: 'AUTHORIZED', fail: null, pushOk: true, n: 0, tx: { courant: [tx('1', '2027-01-05', -9.99, 'PRLV VIDEO')], livret: [] } };
  const store = { get: async p => structuredClone(docs.get(p) ?? null), set: async (p, d) => void docs.set(p, structuredClone(d)), del: async p => void docs.delete(p),
    merge: async (p, d) => void docs.set(p, { ...docs.get(p), ...structuredClone(d) }), once: async (p, fn) => { const v = fn(structuredClone(docs.get(p) ?? null)); if (v === null) docs.delete(p); else if (v !== undefined) docs.set(p, structuredClone(v)); } };
  const api = async (method, path, body) => {
    calls.push([method, path, body]); if (w.fail && !path.startsWith('/sessions')) throw Object.assign(new Error('x'), w.fail);
    if (path.startsWith('/aspsps')) return { aspsps: [{ name: 'BoursoBank', maximum_consent_validity: 15552000 }, { name: 'Banque Populaire du Nord', maximum_consent_validity: 7776000 }, { name: 'BRED', maximum_consent_validity: 1 }, { name: 'Autre' }] };
    if (path === '/auth') return { url: 'https://banque.example/ok' };
    if (method === 'POST' && path === '/sessions') { w.n++; return { session_id: `s${w.n}`, access: { valid_until: new Date(w.now + 90 * B.DAY).toISOString() }, accounts: [{ uid: `u${w.n}`, identification_hash: 'courant', cash_account_type: 'CACC', currency: 'EUR', account_id: { iban: 'FR7612345678901234567890123' } }, { uid: `v${w.n}`, identification_hash: 'livret', cash_account_type: 'SVGS', currency: 'EUR' }] }; }
    if (method === 'DELETE') return { message: 'OK' };
    if (path.startsWith('/sessions/')) return { status: w.status };
    if (path.endsWith('/balances')) return { balances: [...(w.instant ?? []), { balance_type: 'XPCD', balance_amount: { amount: '1' } }, { balance_type: 'CLBD', balance_amount: { amount: '120.50' } }] };
    const k = path.includes(`/u${w.n}/`) ? 'courant' : 'livret', next = new URL(path, 'http://x').searchParams.get('continuation_key');
    return k === 'courant' && !next ? { transactions: [], continuation_key: 'p2' } : { transactions: w.tx[k] };
  };
  const s = B.service({ api, store, now: () => w.now, redirect: 'https://app.example/', push: async a => { if (w.pushOk) pushed.push(a); return w.pushOk; } });
  const link = async () => { await s.connect('bp', 'Banque Populaire du Nord'); return s.finish('code', docs.get('bankAuth/bp').state); };
  return { docs, calls, pushed, w, s, link };
}
const rows = docs => [...docs].filter(([p]) => p.startsWith('bankTx/')).flatMap(([, d]) => Object.values(d.t));

test('jeton signé, valable dix minutes', () => {
  const k = generateKeyPairSync('rsa', { modulusLength: 2048 }), [h, p, s] = B.jwt('app-1', k.privateKey, T0).split('.'), j = x => JSON.parse(Buffer.from(x, 'base64url'));
  assert.ok(createVerify('RSA-SHA256').update(`${h}.${p}`).verify(k.publicKey, s, 'base64url')); assert.equal(j(h).kid, 'app-1'); assert.equal(j(p).exp - j(p).iat, 600);
});
test('connexion : banque choisie, accord limité à son maximum, lecture seule', async () => {
  const x = setup(); assert.deepEqual((await x.s.list('bp')).map(b => b.name), ['Banque Populaire du Nord', 'BRED']);
  await x.link(); const a = x.calls.find(c => c[1] === '/auth')[2]; assert.ok(Date.parse(a.access.valid_until) <= T0 + 90 * B.DAY); assert.equal(a.redirect_url, 'https://app.example/');
  assert.ok(!x.calls.some(c => /payment/.test(c[1]))); await assert.rejects(x.s.connect('bp', 'Autre')); await assert.rejects(x.s.connect('toString', 'x'));
});
test('retour de la banque : état inconnu, déjà utilisé ou trop vieux refusé', async () => {
  const x = setup(); await assert.rejects(x.s.finish('c', 'faux')); await x.s.connect('bp', 'Banque Populaire du Nord'); const st = x.docs.get('bankAuth/bp').state;
  await x.s.finish('c', st); await assert.rejects(x.s.finish('c', st)); await x.s.connect('bp', 'Banque Populaire du Nord'); x.w.now += 2 * B.HOUR; await assert.rejects(x.s.finish('c', x.docs.get('bankAuth/bp').state));
});
test('lecture : toutes les pages, sans doublon, sans écraser un lien', async () => {
  const x = setup(); await x.link(); assert.equal((await x.s.sync('bp')).added, 1); const st = x.docs.get('bank/bp'); assert.equal(st.accounts[0].bal, 120.5); assert.equal(st.accounts[0].end, '0123'); assert.ok(!JSON.stringify([...x.docs]).includes('FR76'));
  const m = x.docs.get('bankTx/2027-01'), id = Object.keys(m.t)[0]; m.t[id].lien = 'x'; x.w.tx.courant.push(tx('2', '2027-01-19', -20, 'CB')); assert.equal((await x.s.sync('bp')).added, 1); assert.equal(x.docs.get('bankTx/2027-01').t[id].lien, 'x');
});
test('solde instantané de Banque Populaire : gardé à côté du solde comptable, oublié s’il disparaît', async () => {
  const x = setup(), acc = () => x.docs.get('bank/bp').accounts[0]; await x.link(); await x.s.sync('bp'); assert.equal(acc().now, null);
  x.w.now += B.DAY; x.w.instant = [{ name: 'Solde TP', balance_type: 'OTHR', balance_amount: { amount: '80.254' } }]; await x.s.sync('bp'); assert.equal(acc().now, 80.25); assert.equal(acc().bal, 120.5);
  x.w.now += B.DAY; x.w.instant = [{ balance_type: 'OTHR', balance_amount: { amount: '0' } }]; await x.s.sync('bp'); assert.equal(acc().now, 0);
  x.w.now += B.DAY; x.w.instant = null; await x.s.sync('bp'); assert.equal(acc().now, null);
});
test('solde instantané de Boursorama : gardé à côté du solde comptable', async () => {
  const x = setup(); await x.s.connect('boursorama', 'BoursoBank'); await x.s.finish('code', x.docs.get('bankAuth/boursorama').state); await x.s.sync('boursorama');
  const a = x.docs.get('bank/boursorama').accounts[0]; assert.equal(a.now, 1); assert.equal(a.bal, 120.5);
});
test('reconnexion : mêmes comptes, aucune opération en double, ancien accès fermé', async () => {
  const x = setup(); await x.link(); await x.s.sync('bp'); await x.link(); assert.equal((await x.s.sync('bp')).added, 0); assert.ok(x.calls.some(c => c[0] === 'DELETE' && c[1] === '/sessions/s1'));
});
test('deux achats identiques le même jour restent deux ; en attente ignoré ; IBAN masqué', () => {
  const l = B.normalizeAll([tx(null, '2027-01-02', -4, 'CAFE'), tx(null, '2027-01-02', -4, 'CAFE'), tx(null, '2027-01-03', -5, 'X', { status: 'PDNG' }), tx('9', '2027-01-04', 50, 'VIR FR76 1234 5678 9012 3456 7890 123 MERCI')], 'c');
  assert.equal(l.length, 3); assert.equal(new Set(l.map(r => r.id)).size, 3); assert.equal(l[2].n, 'VIR … MERCI'); assert.equal(l[2].a, 50); assert.equal(l[0].a, -4);
});
test('à venir : à part, remplacé à chaque lecture, jamais dans les opérations', async () => {
  const x = setup(), next = () => x.docs.get('bank/bp').next; await x.link();
  x.w.tx.courant.push(tx(null, '2027-01-19', -12, 'CB RESTO', { status: 'PDNG' }), tx('f', '2027-01-28', -40, 'PRLV EAU', { status: 'SCHD', transaction_date: '2027-01-15' }), tx('g', '2027-01-27', -7, 'PRLV PRESSE'), tx('h', '2027-01-26', -9, 'X', { status: 'CNCL' }), tx('i', '2027-01-26', -9, 'Y', { status: 'RJCT' }), tx('j', '2027-01-19', -3, 'CHEQUE', { value_date: '2027-01-22' }));
  assert.equal((await x.s.sync('bp')).added, 2); assert.deepEqual(next().map(r => [r.d, r.a]), [['2027-01-19', -12], ['2027-01-28', -40], ['2027-01-27', -7]]);
  assert.deepEqual(Object.keys(next()[1]).sort(), ['a', 'b', 'c', 'd', 'id', 'n']);
  assert.deepEqual(next().map(r => r.p ?? 0), [1, 0, 0]);
  x.w.now += 8 * B.DAY; x.w.tx.courant = [tx('g', '2027-01-27', -7, 'PRLV PRESSE')]; assert.equal((await x.s.sync('bp')).added, 1); assert.deepEqual(next(), []);
  x.w.fail = { status: 503, eb: 'ASPSP_ERROR' }; await x.s.sync('bp'); assert.deepEqual(next(), []);
});
test('quota : deux lectures à la main, celles de 9 h et 18 h toujours gardées', async () => {
  const x = setup(); await x.link(); const go = async (h, auto) => { x.w.now += h * B.HOUR; return !(await x.s.sync('bp', auto)).quota; };
  assert.deepEqual([await go(0), await go(0), await go(0)], [true, true, false]); // 2 avant 9 h, puis plus rien
  assert.deepEqual([await go(1, true), await go(3), await go(6, true), await go(1)], [true, false, true, false]);
  // Le lendemain, quelques secondes plus tôt : la lecture automatique passe quand même
  assert.deepEqual([await go(13.999, true), await go(1), await go(0), await go(0)], [true, true, true, false]);
  assert.equal(await go(8, true), true); assert.equal(await go(0, true), false);
  // Serveur mis à jour : une lecture de plus, une seule fois, qui garde tous les soldes
  const e = x.docs.get('bank/bp'); delete e.v; assert.deepEqual([await go(0), await go(0)], [true, false]); assert.deepEqual(x.docs.get('bank/bp').accounts[0].all.map(b => [b.k, b.v]), [['XPCD', 1], ['CLBD', 120.5]]);
  // Anciennes lectures, d'avant ce partage : comptées à la main
  const d = x.docs.get('bank/bp'); delete d.man; delete d.aut; d.reads = [x.w.now, x.w.now]; assert.equal(await go(0), false); assert.equal(await go(0, true), true);
});
test('coupure : une seule alerte, puis plus de lecture', async () => {
  const x = setup(); await x.link(); await x.s.all(); assert.equal(x.pushed.length, 0); x.w.status = 'CLOSED'; await x.s.all(); await x.s.all(); assert.equal(x.pushed.length, 1); assert.match(x.pushed[0].title, /déconnectée/);
  x.w.status = 'AUTHORIZED'; await x.link(); await x.s.all(); assert.equal(x.docs.get('bank/bp').state, 'ok'); assert.equal(x.pushed.length, 1);
});
test('panne passagère : pas d’alerte avant deux jours, et reprise', async () => {
  const x = setup(); await x.link(); x.w.fail = { status: 503, eb: 'ASPSP_ERROR' }; await x.s.all(); assert.equal(x.docs.get('bank/bp').state, 'error'); assert.equal(x.pushed.length, 0);
  x.w.now += 2.5 * B.DAY; await x.s.all(); assert.match(x.pushed[0].title, /ne répond plus/); x.w.fail = null; await x.s.all(); assert.equal(x.docs.get('bank/bp').state, 'ok'); assert.equal(rows(x.docs).length, 1);
});
test('fin de l’accord : 14, 7, 3 et 1 jours avant, et nouvel essai si l’envoi échoue', async () => {
  const x = setup(); await x.link(); x.w.pushOk = false; x.w.now = T0 + 77 * B.DAY; await x.s.warn(); x.w.pushOk = true;
  for (let d = 70; d <= 89.5; d += .5) { x.w.now = T0 + d * B.DAY; await x.s.warn(); } assert.equal(x.pushed.length, 4);
});
test('déconnexion volontaire : accès oublié, aucune alerte', async () => {
  const x = setup(); await x.link(); assert.ok((await x.s.disconnect('bp')).closed); assert.equal(x.docs.has('bankKeys/bp'), false); await x.s.all(); assert.equal(x.pushed.length, 0);
});

import * as U from '../public/banque.js';
test('appli : état, annonce et retour de la banque', () => {
  const ok = { state: 'ok', until: T0 + 60 * B.DAY, lastOk: T0 }; assert.equal(U.notice(ok, 'X', T0), null); assert.equal(U.notice(undefined, 'X', T0), null); assert.equal(U.notice({ state: 'off' }, 'X', T0), null);
  assert.match(U.notice({ ...ok, until: T0 + 5 * B.DAY }, 'X', T0).text, /dans 5 jours/); assert.equal(U.notice({ ...ok, state: 'cut' }, 'X', T0).act, 'Reconnecter'); assert.equal(U.notice({ ...ok, state: 'error', failSince: T0 - B.HOUR }, 'X', T0), null);
  assert.ok(U.needsLink({ ...ok, until: T0 - 1 }, T0)); assert.ok(!U.needsLink(ok, T0)); assert.match(U.status(ok, T0), /Accord jusqu’au/);
  assert.deepEqual(U.comeback('?state=s&code=c'), { code: 'c', state: 's' }); assert.deepEqual(U.comeback('?state=s&error=access_denied'), { error: 'access_denied' }); assert.equal(U.comeback('?code=c'), null); assert.equal(U.comeback(''), null);
});
test('lectures à la main : ce qu’il reste, et quand', () => {
  const at = (d, h, m = 0) => new Date(2027, 0, d, h, m).getTime(), f = (man, now) => U.byHand({ bp: { state: 'ok', man } }, now);
  assert.deepEqual([f([], at(5, 8)).left, f([at(5, 7)], at(5, 10)).left, f([at(5, 7), at(5, 8)], at(5, 10)).left, f([at(4, 7), at(4, 8)], at(5, 10)).left], [2, 1, 0, 2]);
  assert.equal(f([at(5, 7, 5), at(5, 8)], at(5, 10)).text, 'Plus de lecture à la main avant demain 7 h 05. Prochaine lecture automatique aujourd’hui à 18 h.');
  assert.match(f([at(4, 20), at(4, 21)], at(5, 19)).text, /avant 20 h\. .*demain à 9 h/);
});
