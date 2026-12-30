// Montants et libellés fictifs
import test from 'node:test'; import assert from 'node:assert/strict';
import * as T from '../public/rattache.js'; import * as R from '../public/rapproche.js'; import * as V from '../public/mouvements.js'; import * as C from '../public/calc.js';
const L = (id, name, amount, x = {}) => ({ id, name, cat: 'Logement', kind: 'line', dir: 'out', from: '2027-01', to: null, count: null, day: null, group: null, order: 1, amounts: [{ from: '2027-01', amount }], ...x });
const M = '2027-01', t = (id, c, d, a, n, x = {}) => ({ id, c, d, b: d, a, n, ...x }), at = d => new Date(`${d}T12:00`).getTime(), D = '2027-01-14';
const bank = { bp: { state: 'ok', accounts: [{ id: 'cc', type: 'CACC', name: '', bal: 900 }, { id: 'ti', type: 'SVGS', name: 'Tirelire', bal: 50 }] }, boursorama: { state: 'ok', accounts: [{ id: 'bo', type: 'CACC', name: '', bal: 250 }] } };
const state = () => ({ config: { livret: 0, tirelire: 0 }, conso: {}, months: {}, cfg: {}, bankTx: {}, items: [L('loyer', 'Loyer', 600), L('eau', 'Eau', 40), L('ep', 'Épargne', 100, { kind: 'savings', cat: 'Épargne' }), L('cb', 'Compte conso', 400), L('mus', 'Musique', 11, { acc: 'conso', cat: 'Abonnements' })] });
/** Applique les changements comme Firestore le ferait */
function run(S, list, k = 'v') {
  S = structuredClone(S);
  for (const c of k === 'v' ? list : [...list].reverse()) {
    const [col, id] = c.doc, v = structuredClone(c[k]);
    if (col === 'items') { const i = S.items.findIndex(x => x.id === id); if (c.at.length) S.items[i][c.at[0]] = v; else if (v === undefined) S.items.splice(i, 1); else if (i < 0) S.items.push({ ...v, id }); else S.items[i] = { ...v, id }; continue; }
    let o = col === 'config' ? S.cfg : S[col][id] ??= {}; for (const f of c.at.slice(0, -1)) o = o[f] ??= {};
    if (v === undefined) delete o[c.at.at(-1)]; else o[c.at.at(-1)] = v;
  }
  return S;
}
/** Sans les objets vides, que Firestore peut laisser derrière une annulation */
const tidy = x => { if (Array.isArray(x)) return x.map(tidy); if (!x || typeof x !== 'object') return x; const e = Object.entries(x).map(([k, v]) => [k, tidy(v)]).filter(([, v]) => v !== undefined); return e.length ? Object.fromEntries(e) : undefined; };
/** Applique, vérifie que l'annulation remet tout comme avant, rend le nouvel état */
function go(S, list) { const n = run(S, list), sort = x => ({ ...x, items: [...x.items].sort((a, b) => a.id < b.id ? -1 : 1) }); assert.deepEqual(tidy(sort(run(n, list, 'old'))), tidy(sort(S))); return n; }
const att = (S, txs, x, to, conso = false, m = M) => go(S, T.attach(S, txs, x, to, { m, conso, cfg: S.cfg }));

test('compte courant : rattacher à une dépense prévue, puis changer d’avis', () => {
  const x = t('1', 'cc', '2027-01-06', -42, 'PRLV XYZ'); let S = att(state(), [x], x, { m: M, id: 'eau' });
  assert.deepEqual(S.months[M], { done: { eau: { at: at('2027-01-06'), tx: ['1'] } }, amt: { eau: 42 } }); assert.deepEqual(S.cfg.rules, { XYZ: { i: 'eau' } });
  S = att(S, [x], x, { m: M, id: 'loyer' }); assert.deepEqual(S.months[M], { done: { loyer: { at: at('2027-01-06'), tx: ['1'] } }, amt: { loyer: 42 } }); assert.deepEqual(S.cfg.rules, { XYZ: { i: 'loyer' } });
  S = go(S, T.detach(S, [x], x, S.cfg)); assert.deepEqual([S.months[M], S.cfg.rules, S.bankTx[M].t['1'].l], [{ done: {}, amt: {} }, {}, 'a']);
});
test('par catégorie : une dépense isolée, qui change de catégorie sur place et disparaît si on détache', () => {
  const x = t('1', 'cc', '2027-01-06', -42, 'PRLV XYZ', { lib: 'Cadeau' }); let S = att(state(), [x], x, { cat: 'Achats' }), i = S.items.at(-1);
  assert.deepEqual([i.id, i.name, i.cat, i.count, C.isExtra(i), S.months[M].done.b1.lib], ['b1', 'Xyz', 'Achats', 1, true, 'Cadeau']);
  S = att(S, [x], x, { cat: 'Dons' }); assert.deepEqual([S.items.at(-1).cat, S.items.length, S.cfg.rules.XYZ.c], ['Dons', 6, 'Dons']);
  const y = att(S, [x], x, { m: M, id: 'eau' }); assert.deepEqual([y.items.length, Object.keys(y.months[M].done)], [5, ['eau']]);
  S = go(S, T.detach(S, [x], x, S.cfg)); assert.deepEqual([S.items.length, S.months[M].done, S.cfg.rules], [5, {}, {}]);
});
test('pointé à la main avant la banque : reste pointé quand on détache', () => {
  const x = t('1', 'cc', '2027-01-06', -600, 'PRLV XYZ'), S0 = state(); S0.months[M] = { done: { loyer: { at: at('2027-01-05') + 1234 } } };
  let S = att(S0, [x], x, { m: M, id: 'loyer' }); assert.deepEqual(S.months[M].done.loyer.tx, ['1']); S = go(S, T.detach(S, [x], x, S.cfg)); assert.deepEqual(S.months[M].done, S0.months[M].done);
});
test('plusieurs opérations sur une même dépense : elles s’ajoutent et se retirent', () => {
  const x = t('1', 'cc', '2027-01-06', -15, 'PRLV XYZ'), y = t('2', 'cc', '2027-01-09', -20, 'PRLV ABC'); let S = att(state(), [x, y], x, { m: M, id: 'eau' }); S = att(S, [x, y], y, { m: M, id: 'eau' });
  assert.deepEqual([S.months[M].amt.eau, S.months[M].done.eau.tx], [35, ['1', '2']]); S = go(S, T.detach(S, [x, y], x, S.cfg)); assert.deepEqual([S.months[M].amt.eau, S.months[M].done.eau.tx], [20, ['2']]);
});
test('compte conso : achat créé, catégorie changée sans perdre l’achat, puis abonnement', () => {
  const x = t('1', 'bo', '2027-01-06', -11, 'CB BAR DU COIN'); let S = att(state(), [x], x, { cat: 'Restos' }, true); const e = S.conso[M].e.b1; assert.deepEqual([e.c, e.a, e.tx, e.ok], ['Restos', 11, ['1'], true]);
  S = att(S, [x], x, { cat: 'Loisirs' }, true); assert.deepEqual(S.conso[M].e, { b1: { ...e, c: 'Loisirs' } }); assert.equal(S.cfg.rules['BAR COIN'].c, 'Loisirs');
  S = att(S, [x], x, { m: M, id: 'mus' }, true); assert.deepEqual([Object.keys(S.conso[M].e), S.conso[M].e.mus.sub], [['mus'], true]);
  S = go(S, T.detach(S, [x], x, S.cfg)); assert.deepEqual(S.conso[M].e, {});
});
test('achat saisi à la main : gardé quand on détache', () => {
  const x = t('1', 'bo', '2027-01-06', -11, 'CB BAR'), S0 = state(); S0.conso[M] = { e: { a: { d: '2027-01-05', a: 11, c: 'Restos', n: 'Café', at: 1, ok: false } } };
  let S = att(S0, [x], x, { m: M, buy: 'a' }, true); assert.deepEqual([S.conso[M].e.a.tx, S.conso[M].e.a.ok], [['1'], true]); S = go(S, T.detach(S, [x], x, S.cfg)); assert.deepEqual([S.conso[M].e.a.n, S.conso[M].e.a.tx], ['Café', undefined]);
});
test('épargne et virements : le versement se détache en entier', () => {
  const x = t('1', 'cc', '2027-01-06', -60, 'VIR LIVRET'), y = t('2', 'cc', '2027-01-07', -40, 'VIR LIVRET'), S0 = state(); S0.months[M] = { done: { ep: { at: at('2027-01-07'), livret: 100, tirelire: 0, tx: ['1', '2'] } } }; S0.cfg.auto = { 1: { tx: ['1', '2'] } };
  const S = go(S0, T.detach(S0, [x, y], x, S0.cfg)); assert.deepEqual([S.months[M].done, S.bankTx[M].t['2'].l, S.cfg.auto], [{}, 'a', {}]);
  const S1 = state(); S1.months[M] = { moves: { 1: { at: 1, livret: 60, tirelire: 0 } } }; assert.deepEqual(go(S1, T.detach(S1, [x], x, {})).months[M].moves, {});
});
test('détachée : proposée de nouveau, jamais repointée toute seule', () => {
  const x = t('1', 'cc', '2027-01-06', -600, 'PRLV LOYER'); let S = att(state(), [x], x, { m: M, id: 'eau' }); S = go(S, T.detach(S, [x], x, S.cfg));
  const p = R.propose(S, [{ ...x, ...S.bankTx[M].t['1'] }], { bank, rules: S.cfg.rules }, D); assert.deepEqual(p.map(q => [q.kind, q.sure]), [['line', false]]);
});
test('la catégorie choisie est proposée la fois suivante', () => {
  const x = t('1', 'cc', '2027-01-06', -42, 'PRLV XYZ'), S = att(state(), [x], x, { cat: 'Dons' }), p = R.propose(S, [x, t('2', 'cc', '2027-01-12', -30, 'PRLV XYZ')], { bank, rules: S.cfg.rules }, D); assert.deepEqual(p.map(q => [q.kind, q.c, q.sure]), [['other', 'Dons', false]]);
});
test('avant l’appli : le type est noté, aucun mois ne change, le même nom est reconnu', () => {
  const x = t('1', 'cc', '2026-12-06', -42, 'PRLV XYZ'), y = t('2', 'cc', '2026-11-06', -42, 'PRLV XYZ'), z = t('3', 'bo', '2026-12-06', -5, 'CB BAR'); let S = go(state(), T.classify(state(), x, { id: 'eau' }, {}));
  assert.deepEqual([S.months, S.conso, S.bankTx['2026-12'].t['1'].k], [{}, {}, { i: 'eau', ok: 1 }]);
  const see = S => V.past(S, [{ ...x, ...S.bankTx['2026-12']?.t['1'] }, y, z], { bank, rules: S.cfg.rules }, [], D).map(q => [q.id, q.st, q.known, q.name]); assert.deepEqual(see(S), [['1', 'old', true, 'Eau'], ['3', 'old', false, 'Bar'], ['2', 'old', true, 'Eau']]);
  const x2 = { ...x, k: { i: 'eau' } }; S = go(run(state(), []), T.classify(state(), x, { cat: 'Dons' }, {})); assert.equal(S.cfg.rules.XYZ.c, 'Dons'); assert.deepEqual(T.classify(S, x2, null, S.cfg).map(c => c.v), [undefined, undefined]);
});
test('ignorer : ne compte plus nulle part, se reprend sans être repointée toute seule', () => {
  const x = t('1', 'cc', '2027-01-06', -600, 'PRLV LOYER'), see = S => R.propose(S, [{ ...x, ...S.bankTx[M]?.t['1'] }], { bank, rules: S.cfg.rules }, D).map(p => p.sure); let S = go(state(), T.ignore(state(), [x], x)); assert.deepEqual(see(S), []);
  S = att(state(), [x], x, { cat: 'Dons' }); S = go(S, T.ignore(S, [x], x, S.cfg)); assert.deepEqual([S.items.length, S.months[M].done, S.bankTx[M].t['1'].l, S.cfg.rules.LOYER.c, see(S)], [5, {}, 'no', 'Dons', []]);
  assert.deepEqual(see(run(S, T.recall({ ...x, l: 'no' }))), [false]);
});
test('choix : le plus proche d’abord, sans celui déjà en place ni les autres sens', () => {
  const x = t('1', 'cc', '2027-01-06', -41, 'PRLV XYZ'); let S = state(); assert.equal(T.choices(S, x, { m: M })[0].name, 'Eau'); S = att(S, [x], x, { m: M, id: 'eau' }); assert.ok(!T.choices(S, x, { m: M }).some(c => c.m === M && c.to.id === 'eau'));
  assert.deepEqual(T.choices(S, t('2', 'cc', '2027-01-06', 10, 'VIR X'), { m: M }), []);
});

/* ---------- Remboursements ---------- */
const opts = S => ({ bank, rules: S.cfg.rules }), withTx = (S, txs) => txs.map(x => ({ ...x, ...S.bankTx[x.d.slice(0, 7)]?.t?.[x.id] }));
const see = (S, txs, today = D) => { const l = withTx(S, txs), p = R.propose(S, l, opts(S), today); return { l, p, all: V.past(S, l, opts(S), p, today) }; };
/** Lie la rentrée a à la dépense b, comme l'appli */
const rbk = (S, txs, a, b, x = {}) => { const { l, all } = see(S, txs), f = id => all.find(y => y.id === id); return go(S, T.refund(S, l, f(a), f(b), { m: M, cfg: S.cfg, ...x })); };
const exp = t('1', 'cc', '2027-01-06', -60, 'PRLV XYZ'), inc = t('2', 'cc', '2027-01-09', 20, 'VIR PAUL');
test('remboursement partiel : dépense nette, plus de rentrée en excès, solde inchangé', () => {
  const txs = [exp, inc]; let S = att(state(), txs, exp, { cat: 'Dons' }); const free = att(S, txs, inc, { cat: 'Rentrées' }); S = rbk(S, txs, '2', '1');
  assert.deepEqual([C.view(S, M).balance, C.view(S, M).end], [C.view(free, M).balance, C.view(free, M).end]);
  assert.deepEqual([C.stats(free, [M]).income, C.stats(S, [M]).income, C.stats(S, [M]).back], [20, 0, 20]); assert.equal(C.r2(C.stats(free, [M]).out - C.stats(S, [M]).out), 20);
  assert.deepEqual([C.extras(S, [M]).total, C.extras(S, [M], 'in').n, C.extras(free, [M], 'in').total], [40, 0, 20]);
  const v = C.view(S, M); assert.deepEqual([v.gain, v.income], [0, 20]); assert.equal(C.r2(v.out - v.cost), 20);
  const { all, p } = see(S, txs), [r, e] = ['2', '1'].map(i => all.find(x => x.id === i)); assert.deepEqual([r.rb.n, r.rb.id, r.extra, e.back, e.backs.length, e.extra, p.length], ['Xyz', '1', false, 20, 1, true, 0]);
  S = go(S, T.unlink(S, r)); assert.deepEqual([C.stats(S, [M]).income, C.stats(S, [M]).out], [20, C.stats(free, [M]).out]);
});
test('remboursement total ou trop grand : la dépense tombe à zéro, le surplus reste une rentrée', () => {
  const y = { ...inc, a: 75 }, txs = [exp, y]; let S = att(state(), txs, exp, { cat: 'Dons' }); S = rbk(S, txs, '2', '1');
  assert.deepEqual([C.stats(S, [M]).income, C.stats(S, [M]).back, C.stats(S, [M]).cats.some(c => c.name === 'Dons'), C.extras(S, [M]).n, C.extras(S, [M], 'in').total], [15, 60, false, 0, 15]);
});
test('deux remboursements sur la même dépense', () => {
  const z = t('3', 'cc', '2027-01-10', 30, 'VIR ANNE'), txs = [exp, inc, z]; let S = att(state(), txs, exp, { cat: 'Dons' }); S = rbk(rbk(S, txs, '2', '1'), txs, '3', '1');
  assert.deepEqual([C.extras(S, [M]).total, see(S, txs).all.find(x => x.id === '1').back], [10, 50]);
});
test('un autre mois : la dépense baisse dans son mois, l’argent compte le mois où il arrive', () => {
  const y = { ...inc, d: '2027-02-03', b: '2027-02-03' }, txs = [exp, y], F = '2027-02', day = '2027-02-05'; let S = att(state(), txs, exp, { cat: 'Dons' }); const { l, all } = see(S, txs, day);
  S = go(S, T.refund(S, l, all.find(x => x.id === '2'), all.find(x => x.id === '1'), { m: F, cfg: S.cfg }));
  assert.deepEqual([C.extras(S, [M]).total, C.stats(S, [F]).income, C.view(S, F).income], [40, 0, 20]); assert.equal(C.view(S, M).passedSum, 60);
});
test('achat conso remboursé sur le compte courant : l’achat baisse, le budget conso ne remonte pas', () => {
  const x = { ...exp, c: 'bo', n: 'CB RESTO' }, txs = [x, inc]; let S = att(state(), txs, x, { cat: 'Restos' }, true); const o0 = C.stats(S, [M]).out; S = rbk(S, txs, '2', '1'); const c = C.conso(S, M, D);
  assert.deepEqual([c.spent, c.real, c.left, c.cats], [60, 40, 340, [{ name: 'Restos', total: 40 }]]); assert.deepEqual([C.stats(S, [M]).income, C.r2(o0 - C.stats(S, [M]).out)], [0, 20]);
  const a = C.analysis(S, [M], false, D); assert.deepEqual([a.non, a.open], [40, 340]);
});
test('remboursement reçu sur le compte conso : il remonte le budget, et se défait', () => {
  const x = { ...exp, c: 'bo', n: 'CB RESTO' }, y = { ...inc, c: 'bo', n: 'AVOIR RESTO' }, txs = [x, y]; let S = att(state(), txs, x, { cat: 'Restos' }, true); assert.equal(see(S, txs).p.filter(q => q.refund).length, 1);
  S = rbk(S, txs, '2', '1', { conso: true }); const c = C.conso(S, M, D); assert.deepEqual([c.spent, c.real, c.left, c.refs.length, see(S, txs).p.length], [40, 40, 360, 1, 0]);
  const r = see(S, txs).all.find(q => q.id === '2'); assert.deepEqual([r.st, r.known, r.rb.n], ['ok', true, 'Resto']); assert.deepEqual(go(S, T.unlink(S, r)).conso[M].r, {});
  S = go(S, T.ignore(S, withTx(S, txs), y, S.cfg)); assert.deepEqual([S.conso[M].r, C.conso(S, M, D).spent, see(S, txs).p.length], [{}, 60, 0]);
});
test('le lien suit la dépense quand elle change de type, et reste si elle n’est rattachée à rien', () => {
  const txs = [exp, inc]; let S = rbk(state(), txs, '2', '1'); assert.deepEqual([C.stats(S, [M]).income, C.stats(S, [M]).back], [0, 20]);
  S = att(S, withTx(S, txs), exp, { cat: 'Dons' }); assert.equal(C.extras(S, [M]).total, 40); S = att(S, withTx(S, txs), exp, { m: M, id: 'loyer' }); assert.equal(C.net(C.monthLines(S, M).find(l => l.item.id === 'loyer')), 40);
});
test('dépense notée à la main : liée, puis dépointée, la rentrée redevient ordinaire', () => {
  const S0 = state(); S0.months[M] = { done: { loyer: { at: at('2027-01-05') + 1234 } } }; const S = rbk(S0, [inc], '2', `${M}|loyer`); assert.equal(C.net(C.monthLines(S, M).find(l => l.item.id === 'loyer')), 580);
  delete S.months[M].done.loyer; assert.deepEqual([C.stats(S, [M]).income, see(S, [inc]).all.find(x => x.id === '2').rb], [20, undefined]);
});
test('avant l’appli : seul le lien est noté', () => {
  const x = { ...exp, d: '2026-12-10' }, y = { ...inc, d: '2026-12-12' }, S = rbk(state(), [x, y], '2', '1', { old: true }); assert.deepEqual([S.months, S.conso, S.items.length], [{}, {}, 5]);
  const { all } = see(S, [x, y]), r = all.find(q => q.id === '2'); assert.deepEqual([r.rb.n, all.find(q => q.id === '1').back], ['Xyz', 20]); assert.equal(go(S, T.unlink(S, r)).bankTx['2026-12'].t['2'].rb, undefined);
});
test('choix du lien : le plus probable d’abord, ni salaire, ni épargne, ni virement interne, ni dépense plus récente', () => {
  const l = [exp, t('4', 'cc', '2027-01-08', -20, 'PRLV PAUL GARAGE'), t('5', 'cc', '2027-01-08', -400, 'VIR CONSO'), t('6', 'bo', '2027-01-08', 400, 'VIR RECU'), t('7', 'cc', '2027-01-08', -50, 'VIR TIRELIRE'), inc, t('8', 'cc', '2027-01-02', 5, 'VIR LEA')], { all, p } = see(state(), l), f = id => all.find(x => x.id === id);
  assert.deepEqual(T.partners(state(), all, f('2'), p).map(x => x.id), ['4', '1']); assert.deepEqual(T.partners(state(), all, f('8'), p).map(x => x.id), ['1']); assert.deepEqual(T.partners(state(), all, f('4'), p).map(x => x.id), ['2']);
});

const abo = (x = {}) => ({ name: 'Presse', cat: 'Abonnements', day: 6, ess: null, amount: 12, ...x });
const sub = (S, txs, x, it, o = {}) => go(S, T.subscribe(S, txs, x, it, { id: 'n', m: M, cfg: S.cfg, ...o }));
test('abonnement : dépense isolée du compte courant, reprise avec les mois suivants', () => {
  const x = t('1', 'cc', '2027-01-06', -12, 'PRLV XYZ', { lib: 'Presse' }), y = t('2', 'cc', '2027-02-06', -12, 'PRLV XYZ'), z = t('3', 'cc', '2027-02-08', -99, 'PRLV XYZ'), l = [x, y, z];
  let S = att(state(), l, x, { cat: 'Achats' }); S = att(S, l, y, { cat: 'Achats' }, false, '2027-02'); S = att(S, l, z, { cat: 'Achats' }, false, '2027-02'); S.bankTx[M] = { t: { 1: { lib: 'Presse' } } };
  const v = C.view(S, '2027-02').end; S = sub(S, l, { t: x }, abo()); const i = S.items.find(i => i.id === 'n');
  assert.deepEqual([i.count, i.from, C.isExtra(i), S.items.map(i => i.id).filter(k => k[0] === 'b')], [null, M, false, ['b3']]);
  assert.deepEqual([S.months[M].done, Object.keys(S.months['2027-02'].done).sort(), S.bankTx[M].t['1'].lib, S.cfg.rules.XYZ], [{ n: { at: at('2027-01-06'), tx: ['1'] } }, ['b3', 'n'], undefined, { i: 'n' }]);
  assert.equal(C.view(S, '2027-02').end, v);
  // Détacher puis choisir une catégorie ne touche pas à l'abonnement
  S = go(S, T.detach(S, l, x, S.cfg)); S = att(S, l, x, { cat: 'Dons' }); assert.equal(S.items.find(i => i.id === 'n').count, null); assert.ok(S.items.some(i => i.id === 'b1'));
});
test('abonnement : montant mensuel différent du premier paiement', () => {
  const x = t('1', 'cc', '2027-01-06', -5, 'PRLV XYZ'), S = sub(state(), [x], { t: x }, abo()); assert.equal(S.months[M].amt.n, 5); assert.equal(C.amountAt(S.items.at(-1), '2027-02', S.months['2027-02']), 12);
});
test('abonnement : dépense notée à la main, elle garde sa place', () => {
  let S = state(); S.items.push(L('h', 'Journal', 9, { count: 1 })); S.months[M] = { done: { h: { at: at(D), lib: 'Presse' } } };
  S = sub(S, [], { ref: { k: 'done', m: M, id: 'h' } }, abo()); const i = S.items.find(i => i.id === 'h');
  assert.deepEqual([i.count, i.name, S.months[M]], [null, 'Presse', { done: { h: { at: at(D) } }, amt: { h: 9 } }]);
});
test('abonnement : achat du compte conso, de la banque ou noté à la main', () => {
  const x = t('9', 'bo', '2027-01-06', -12, 'CB PRESSE'); let S = att(state(), [x], x, { cat: 'Loisirs' }, true); const spent = C.conso(S, M).spent;
  S = sub(S, [x], { t: x }, abo(), { conso: true }); assert.deepEqual([Object.keys(S.conso[M].e), S.conso[M].e.n.sub, S.items.at(-1).acc, C.conso(S, M).spent], [['n'], true, 'conso', spent]); assert.equal(C.consoSubs(S, '2027-02').find(l => l.item.id === 'n').done, null);
  S = state(); S.conso[M] = { e: { q: { d: D, a: 7, c: 'Loisirs', n: 'Kiosque', at: 1, ok: false, s: null } } };
  S = sub(S, [], { ref: { k: 'buy', m: M, id: 'q' } }, abo({ amount: 7 }), { conso: true }); assert.deepEqual([S.conso[M].e.q.sub, S.conso[M].e.q.n, S.items.at(-1).id, C.conso(S, M).spent], [true, 'Presse', 'q', 7]);
});
test('abonnement : opération d’avant l’appli, il commence en janvier sans être pointé', () => {
  const x = t('5', 'bo', '2026-12-20', -12, 'CB PRESSE'), S = sub(state(), [x], { t: x }, abo(), { conso: true, old: true });
  assert.deepEqual([S.items.at(-1).from, S.conso, S.months, S.bankTx['2026-12'].t['5'].k, S.cfg.rules.PRESSE], [M, {}, {}, { i: 'n', ok: 1 }, { i: 'n' }]);
});
test('supprimer un abonnement garde les paiements passés', () => {
  const S = state(), eau = S.items.find(i => i.id === 'eau'), mus = S.items.find(i => i.id === 'mus');
  assert.equal(C.lastKept(S, eau, M), null); assert.equal(C.lastKept(S, eau, '2027-03'), '2027-02');
  S.months[M] = { done: { eau: { at: at(D) } } }; S.conso['2027-02'] = { e: { mus: { d: '2027-02-03', a: 11, c: 'Abonnements', sub: true } } };
  assert.equal(C.lastKept(S, eau, M), M); assert.equal(C.lastKept(S, mus, M), '2027-02');
  const end = C.view(S, M).end; eau.to = C.lastKept(S, eau, M); assert.equal(C.view(S, M).end, end); assert.ok(!C.monthLines(S, '2027-02').some(l => l.item.id === 'eau'));
});

test('compte conso : choisir une catégorie enlève « à catégoriser », et se défait', () => {
  const t = { id: '1', c: 'bo', d: '2027-01-08', b: '2027-01-08', a: -5, n: 'CB KIOSQUE' }, S = { items: [], months: {}, config: {}, conso: { '2027-01': { e: { b1: { d: t.d, a: 5, c: 'Autre', q: true, n: 'Kiosque', tx: ['1'], ok: true } } } } };
  const l = T.attach(S, [t], t, { cat: 'Journaux' }, { m: '2027-01', conso: true, cfg: {} });
  assert.deepEqual(l.map(c => [c.at.at(-1), c.v, c.old]), [['c', 'Journaux', 'Autre'], ['q', undefined, true], ['KIOSQUE', { c: 'Journaux', n: 'Kiosque' }, undefined]]);
});

test('mois d’une dépense : comptée une seule fois, et tout se défait', () => {
  const F = '2027-01', N = '2027-02', c = (S, m) => C.conso(S, m, D).spent, sh = (S, txs, x, to, conso) => go(S, T.shift(S, txs, x, to, { conso, first: F, cfg: S.cfg }));
  // Conso, opération de décembre encore à catégoriser, puis retour
  const a = t('1', 'bo', '2026-12-30', -20, 'CB KIOSQUE'), s0 = { ...state(), bankTx: { '2026-12': { t: { 1: { n: a.n } } } } };
  assert.deepEqual(T.spots(s0, { t: a }, F), ['2026-12', F]);
  let S = sh(s0, [a], { t: a, as: { cat: 'Autre', ask: true } }, F, true); assert.equal(c(S, F), 20); assert.equal(S.conso[F].e.b1.q, true); assert.deepEqual(S.cfg, {});
  const see = S => V.oldMonth(V.past(S, [{ ...a, ...S.bankTx['2026-12'].t['1'] }], { bank, rules: {} }, [], D), '2026-12'); assert.equal(see(s0).spent, 20); assert.equal(see(S).spent, 0);
  S.conso[F].e.b1.n = 'Presse'; delete S.conso[F].e.b1.q; S.conso[F].e.b1.c = 'Loisirs';
  S = sh(S, [a], { t: a }, '2026-12', true); assert.equal(c(S, F), 0); assert.deepEqual([see(S).spent, see(S).outs[0].cat, see(S).outs[0].name], [20, 'Loisirs', 'Presse']);
  // Conso, achat noté à la main
  S = { ...state(), conso: { [F]: { e: { h: { d: '2027-01-30', a: 9, c: 'Restos', n: 'Bar', at: 1 } } } } }; S = sh(S, [], { ref: { k: 'buy', m: F, id: 'h' } }, N, true); assert.deepEqual([c(S, F), c(S, N)], [0, 9]);
  // Il arrive ensuite à la banque : relié, pas recréé
  assert.deepEqual(R.propose(S, [t('9', 'bo', '2027-01-31', -9, 'CB BAR')], { bank }, '2027-01-31').map(p => [p.kind, p.m]), [['buy', N]]);
  // Compte courant : dépense prévue, puis dépense isolée avec son remboursement
  const l = t('2', 'cc', '2027-01-13', -45, 'PRLV EAU'); S = att(state(), [l], l, { m: F, id: 'eau' }); S = sh(S, [l], { t: l }, N, false);
  assert.deepEqual([S.months[F].done.eau, S.months[N].done.eau.tx, S.months[N].amt.eau, S.months[F].amt?.eau], [undefined, ['2'], 45, undefined]);
  assert.deepEqual(T.spots(S, { t: l }, F), [F, N]);
  const o = t('3', 'cc', '2027-01-12', -30, 'CB VELO'); S = att(state(), [o], o, { cat: 'Dons' }); S.months[F].done.r = { at: at('2027-01-13'), rb: { m: F, id: 'b3', n: 'x', a: 30, d: o.d } };
  S = sh(S, [o], { t: o }, N, false); assert.deepEqual([C.monthLines(S, F).some(x => x.item.id === 'b3'), C.monthLines(S, N).find(x => x.item.id === 'b3').amount, S.months[F].done.r.rb.m], [false, 30, N]);
});

test('mois d’une dépense : la fin de mois ne retire pas deux fois l’argent déjà sorti', () => {
  const F = '2027-01', txs = [t('1', 'cc', '2026-12-30', -50, 'CB GARAGE'), t('2', 'cc', '2027-01-10', -30, 'CB VELO')], b = { bank };
  const end = (S, m = F) => { S.live = null; S.live = R.live(S, txs, b, R.propose(S, txs, b, D), D); const v = C.view(S, m); return v.end; };
  const S0 = { ...state(), bankTx: {} }, base = end(S0), feb = end(S0, '2027-02');
  // Décembre compté en janvier : déjà sorti du solde, la fin de mois ne bouge pas
  const S1 = run(S0, T.shift(S0, txs, { t: txs[0], as: { cat: 'Dons' } }, F, { first: F })); assert.equal(end(S1), base);
  assert.equal(C.monthLines(S1, F).filter(x => x.item.cat === 'Dons').length, 1);
  // Janvier compté en février : janvier finit plus haut, février reste au même point
  const S2 = run(S0, T.attach(S0, txs, txs[1], { cat: 'Dons' }, { m: F })), S3 = run(S2, T.shift(S2, txs, { t: txs[1] }, '2027-02', { first: F })); assert.equal(end(S2), base); assert.equal(end(S3), C.r2(base + 30)); assert.equal(end(S3, '2027-02'), feb);
});
