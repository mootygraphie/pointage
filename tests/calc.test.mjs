// Montants fictifs. Lancer : node --test tests/
import test from 'node:test'; import assert from 'node:assert/strict';
import * as C from '../public/calc.js';
const L = (id, amount, x = {}) => ({ id, name: id, cat: 'A', kind: 'line', dir: 'out', from: '2026-12', to: null, count: null, amounts: [{ from: '2026-12', amount }], ...x });
const state = () => ({ config: { livret: 1000, tirelire: 500, start: '2026-12' }, months: {}, items: [L('sal', 2000, { kind: 'salary', dir: 'in' }), L('loyer', 600.1), L('ep', 300, { kind: 'savings' }), L('x3', 20.2, { from: '2027-01', count: 3, amounts: [{ from: '2027-01', amount: 20.2 }] })] });
test('montants saisis', () => { assert.equal(C.parseAmount('1 234,56 €'), 1234.56); assert.equal(C.parseAmount('-12.5'), -12.5); assert.equal(C.parseAmount('abc'), null); assert.equal(C.parseAmount(''), null); });
test('mensualités limitées dans le temps', () => { const i = state().items[3]; assert.deepEqual(['2026-12', '2027-01', '2027-03', '2027-04'].map(m => C.active(i, m)), [false, true, true, false]); });
test('découvert, solde et projection', () => { const S = state(); S.months['2026-12'] = { opening: -250, done: { sal: { at: 1 }, loyer: { at: 1 } } }; const v = C.view(S, '2026-12'); assert.equal(v.balance, 1149.9); assert.equal(v.todoSum, 300); assert.equal(v.end, 849.9); const j = C.view(S, '2027-01'); assert.equal(j.opening, 849.9); assert.equal(j.end, 1929.6); });
test('changer un montant ne réécrit pas le passé', () => { const S = state(); S.items[1].amounts.push({ from: '2027-02', amount: 650 }); assert.equal(C.amountAt(S.items[1], '2027-01'), 600.1); assert.equal(C.amountAt(S.items[1], '2027-03'), 650); });
test('épargne', () => { const S = state(), b = C.savingsBalances(S); assert.deepEqual(['prop', 'half', 'level'].map(k => C.split(300, k, b)), [200, 150, 0]); S.months['2026-12'] = { done: { ep: { at: 1, livret: 200, tirelire: 100 } } }; assert.deepEqual(C.savingsBalances(S), { livret: 1200, tirelire: 600 }); });
test('compte consommation', () => { const S = state(); S.items.push(L('cb', 310, { name: 'Compte dépenses' })); S.conso = { '2026-12': { e: { a: { d: '2026-12-02', a: 50.5, c: 'Courses', at: 1, ok: true }, b: { d: '2026-12-10', a: 9.5, c: 'Restos', at: 2 } } } };
  const v = C.conso(S, '2026-12', '2026-12-22'); assert.deepEqual([v.spent, v.left, v.days, v.perDay, v.checked, v.list[0].id], [60, 250, 10, 25, 50.5, 'b']);
  assert.equal(C.conso(S, '2027-01', '2026-12-22').perDay, 10); assert.equal(C.conso(S, '2026-12', '2027-01-03').perDay, null); assert.equal(C.view(S, '2026-12').end, 789.9); });
test('défis, étoiles et badges', () => {
  const S = state(); S.items.push(L('cb', 310, { name: 'Compte dépenses' })); S.config.goal = { name: 'Voyage', amount: 3000 };
  S.conso = { '2026-12': { e: { a: { d: '2026-12-01', a: 200, c: 'Courses', at: 1 } } } };
  const st = (m, t) => Object.fromEntries(C.missions(S, m, t).map(x => [x.id, x.state]));
  assert.deepEqual(st('2026-12', '2026-12-05'), { budget: 'open', save: 'open', calm: 'open', plus: 'open' });
  assert.equal(C.calmDays(S, '2026-12', '2026-12-05').count, 3); assert.equal(C.pace(S, '2026-12', '2026-12-31'), 110);
  S.months['2026-12'] = { opening: 0, done: { ep: { at: 1, livret: 200, tirelire: 100 } } };
  assert.deepEqual(st('2026-12', '2027-01-02'), { budget: 'done', save: 'done', calm: 'done', plus: 'done' });
  const g = C.game(S, '2027-01-02'); assert.equal(g.stars, 4); assert.equal(g.pct, .6); assert.equal(g.eta, '2027-04'); assert.equal(g.streak, 1); assert.equal(C.game(S, '2026-12-05').eta, '2027-04');
  assert.deepEqual([g.badges.perfect, g.badges.thrifty, g.badges.calm, g.badges.streak, g.badges.arrived], [true, true, true, false, false]);
  S.conso['2026-12'].e.b = { d: '2026-12-20', a: 200, c: 'Shopping', at: 2 }; assert.equal(st('2026-12', '2026-12-21').budget, 'lost');
  assert.equal(C.game({ ...state(), conso: {} }, '2026-11-05').stars, 0); });
test('décembre 2026 est ignoré par défaut', () => { const S = state(); delete S.config.start; S.months['2026-12'] = { opening: -900, done: { ep: { at: 1, livret: 300, tirelire: 0 } } };
  assert.equal(C.firstMonth(S, '2026-12'), '2027-01'); const v = C.view(S, '2027-01'); assert.equal(v.openingKind, 'missing'); assert.equal(v.outs.length, 3);
  assert.deepEqual(C.savingsBalances(S), { livret: 1000, tirelire: 500 }); });
