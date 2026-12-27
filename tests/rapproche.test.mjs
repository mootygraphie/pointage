// Montants et libellés fictifs
import test from 'node:test'; import assert from 'node:assert/strict';
import * as R from '../public/rapproche.js'; import * as C from '../public/calc.js';
const L = (id, name, amount, x = {}) => ({ id, name, cat: 'A', kind: 'line', dir: 'out', from: '2027-01', to: null, count: null, day: null, group: null, order: 1, amounts: [{ from: '2027-01', amount }], ...x });
const state = () => ({ config: { livret: 1000, tirelire: 500 }, conso: {}, months: {}, items: [L('sal', 'Salaire', 2000, { kind: 'salary', dir: 'in' }), L('loyer', 'Loyer', 600), L('elec', 'Électricité EDF', 80), L('video', 'Vidéo Plus', 9.99), L('ep', 'Épargne', 300, { kind: 'savings' }), L('cb', 'Compte dépenses', 400)] });
const bank = (bal = 1500, pot = 500) => ({ bp: { accounts: [{ id: 'cc', type: 'CACC', name: '', bal }, { id: 'ti', type: 'SVGS', name: 'Compte Tirelire', bal: pot }] }, boursorama: { accounts: [{ id: 'bo', type: 'CACC', name: '', bal: 100 }, { id: 'ca', type: 'CARD', name: 'Visa' }] } });
let n = 0; const t = (c, d, a, label, x = {}) => ({ id: `t${++n}`, c, d, b: d, a, n: label, ...x });
const run = (S, txs, o = {}, today = '2027-01-20') => R.propose(S, txs, { bank: o.bank ?? bank(), rules: o.rules }, today);
const at = d => new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8), 12).getTime();

test('libellé stable d’un mois à l’autre', () => { assert.equal(R.labelKey('PRLV SEPA EDF CLIENTS 0126 REF 88XZ1'), R.labelKey('PRLV SEPA EDF CLIENTS 0227 REF 12AB9')); assert.equal(R.labelKey('CB 12/01 1234'), ''); });
test('rien d’avant janvier, sauf un salaire de fin décembre qui ouvre janvier', () => {
  const p = run(state(), [t('cc', '2026-12-10', -600, 'LOYER'), t('bo', '2026-12-15', -20, 'CB CARREFOUR'), t('cc', '2026-12-29', 2000, 'VIR SALAIRE ACME'), t('cc', '2026-12-30', -9.99, 'PRLV VIDEO PLUS')], { bank: bank(2190.01) }, '2027-01-02');
  assert.deepEqual(p.map(x => [x.kind, x.m]), [['salary', '2027-01'], ['line', '2027-01']]); assert.equal(p[0].opening, 200); assert.ok(p[1].sure);
});
test('salaire : jamais validé tout seul, solde saisi respecté, déjà coché : seulement relié', () => {
  const x = t('cc', '2027-01-04', 2100, 'VIR SALAIRE'), S = state(); let p = run(S, [x])[0]; assert.equal(p.kind, 'salary'); assert.equal(p.sure, false); assert.equal(p.amount, 2100);
  S.months['2027-01'] = { opening: 5 }; assert.equal(run(S, [x])[0].opening, null); S.months['2027-01'].done = { sal: { at: at('2027-01-04') } }; assert.equal(run(S, [x])[0].kind, 'link');
  assert.equal(run(state(), [t('cc', '2027-01-04', 50, 'VIR MAMIE')])[0].kind, 'other');
});
test('dépense fixe reconnue, montant variable à confirmer, puis retenu', () => {
  const e = t('cc', '2027-01-08', -92.4, 'PRLV EDF CLIENTS'), p = run(state(), [t('cc', '2027-01-05', -600, 'PRLV LOYER AGENCE'), e]); assert.deepEqual(p.map(x => [x.ids[0], x.sure]), [['loyer', true], ['elec', false]]); assert.equal(p[1].real, 92.4);
  assert.ok(run(state(), [e], { rules: { [R.labelKey(e.n)]: { i: 'elec' } } })[0].sure); assert.equal(run(state(), [t('cc', '2027-01-08', -900, 'EDF')])[0].kind, 'other');
});
test('même montant, deux dépenses possibles : on demande', () => { const S = state(); S.items.push(L('autre', 'Musique', 9.99)); assert.equal(run(S, [t('cc', '2027-01-05', -9.99, 'PRLV XYZ')])[0].sure, false); assert.equal(run(S, [t('cc', '2027-01-05', -9.99, 'PRLV VIDEO PLUS')])[0].ids[0], 'video'); });
test('pas compté deux fois : pointé à la main, puis relié, puis libéré en dépointant', () => {
  const S = state(), x = t('cc', '2027-01-06', -600, 'LOYER'); S.months['2027-01'] = { done: { loyer: { at: at('2027-01-05') } } }; assert.equal(run(S, [x])[0].kind, 'link');
  S.months['2027-01'].done.loyer.tx = [x.id]; assert.equal(run(S, [x]).length, 0); delete S.months['2027-01'].done.loyer; assert.equal(run(S, [x])[0].kind, 'line');
});
test('virement vers le compte conso : une seule fois, et complément ajouté', () => {
  const S = state(), a = t('cc', '2027-01-05', -400, 'VIR MOI'), b = t('bo', '2027-01-06', 400, 'VIR RECU MOI'), p = run(S, [a, b]); assert.equal(p.length, 1); assert.equal(p[0].ids[0], 'cb'); assert.ok(p[0].sure);
  S.months['2027-01'] = { done: { cb: { at: at('2027-01-05'), tx: [a.id] } } }; const q = run(S, [a, b, t('cc', '2027-01-15', -50, 'VIR MOI'), t('bo', '2027-01-15', 50, 'VIR')]); assert.equal(q.length, 1); assert.ok(q[0].add);
});
test('épargne : tirelire reliée, livret à confirmer, un seul versement', () => {
  const p = run(state(), [t('cc', '2027-01-05', -100, 'VIR VERS TIRELIRE'), t('ti', '2027-01-05', 100, 'VIR RECU'), t('cc', '2027-01-05', -200, 'VIR LIVRET A')], { bank: bank(1500, 600) });
  assert.equal(p.length, 1); assert.deepEqual([p[0].kind, p[0].livret, p[0].tirelire, p[0].sure], ['save', 200, 100, false]);
  const q = run(state(), [t('cc', '2027-01-05', -300, 'VIR X'), t('ti', '2027-01-06', 300, 'VIR')], { bank: bank(1500, 800) }); assert.deepEqual([q[0].tirelire, q[0].sure], [300, true]);
});
test('tirelire : écart signalé, livret jamais touché', () => { const p = run(state(), [], { bank: bank(0, 470) }); assert.deepEqual([p[0].kind, p[0].diff, p[0].sure], ['pot', -30, false]); assert.equal(run(state(), []).length, 0); });
test('achats : saisi d’abord, sinon à créer, doublon de carte écarté', () => {
  const S = state(); S.conso['2027-01'] = { e: { e1: { d: '2027-01-10', a: 23.5, c: 'Courses', n: 'Lidl', at: 1 } } };
  const x = t('bo', '2027-01-12', -23.5, 'CB LIDL 1234'), p = run(S, [x, { ...x, id: 'dup', c: 'ca' }, t('bo', '2027-01-13', -12, 'CB PIZZA ROMA')]); assert.deepEqual(p.map(y => [y.kind, y.sure]), [['buy', true], ['new', false]]); assert.equal(p[1].c, 'Restos');
  S.conso['2027-01'].e.e2 = { d: '2027-01-11', a: 23.5, c: 'Restos', n: '', at: 2 }; const q = run(S, [t('bo', '2027-01-12', -23.5, 'CB ZZZ')]); assert.equal(q[0].kind, 'buy'); assert.equal(q[0].sure, false);
});
test('ignorée : ne revient pas', () => assert.equal(run(state(), [t('bo', '2027-01-12', -5, 'CB', { l: 'no' })]).length, 0));
test('groupe payé en une fois', () => { const S = state(); S.items.push(L('p1', 'Prêt A', 100, { group: 'Crédits' }), L('p2', 'Prêt B', 50.5, { group: 'Crédits' })); const p = run(S, [t('cc', '2027-01-05', -150.5, 'PRLV CREDITS')]); assert.deepEqual(p[0].ids, ['p1', 'p2']); });
test('jours de passage appris dans les anciennes opérations', () => {
  const l = ['2026-10-05', '2026-11-05', '2026-12-07'].flatMap(d => [t('cc', d, -600, 'PRLV AGENCE IMMO'), t('cc', d, -9.99, 'PRLV VIDEO PLUS')]); const r = R.learnDays(state(), l, { bank: bank() }, '2026-12-27');
  assert.deepEqual(r.map(x => [x.item.id, x.day]).sort(), [['loyer', 5], ['video', 5]]); assert.equal(R.learnDays(state(), l.slice(0, 2), { bank: bank() }, '2026-12-27').length, 0);
});
