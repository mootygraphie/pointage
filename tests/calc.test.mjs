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
  const v = C.conso(S, '2026-12', '2026-12-22'); assert.deepEqual([v.spent, v.left, v.checked, v.list[0].id], [60, 250, 50.5, 'b']);
  assert.equal(C.view(S, '2026-12').end, 789.9); });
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
test('habitudes et annonces', () => {
  const S = state(), at = (y, m, d) => new Date(y, m - 1, d, 14).getTime(), loyer = S.items[1], tick = (m, t) => { (S.months[m] ??= { done: {} }).done.loyer = { at: t }; };
  assert.equal(C.habit(S, loyer, '2027-01'), null); assert.equal(C.upcoming(S, '2027-01-03').soon.length, 0);
  tick('2026-12', at(2026, 12, 5)); let h = C.habit(S, loyer, '2027-01'); assert.deepEqual([h.date, h.sure, h.n], ['2027-01-05', false, 1]);
  assert.deepEqual(C.upcoming(S, '2027-01-03').soon.map(e => [e.item.id, e.n]), [['loyer', 2]]); assert.deepEqual(C.upcoming(S, '2027-01-08').late.map(e => e.n), [-3]);
  tick('2027-01', at(2027, 1, 6)); tick('2027-02', at(2027, 2, 5)); h = C.habit(S, loyer, '2027-03'); assert.deepEqual([h.date, h.sure], ['2027-03-05', true]);
  assert.deepEqual(C.upcoming(S, '2027-02-27').soon.map(e => [e.m, e.n]), [['2027-03', 6]]);
  tick('2027-02', at(2027, 6, 5)); assert.equal(C.habit(S, loyer, '2027-03').n, 2);
  // payé fin janvier pour février ; et jour 31 en février
  S.months = { '2026-12': { done: { loyer: { at: at(2026, 11, 29) } } } }; assert.equal(C.habit(S, loyer, '2027-02').date, '2027-01-30');
  S.months = { '2027-01': { done: { loyer: { at: at(2027, 1, 31) } } } }; assert.equal(C.habit(S, loyer, '2027-02').date, '2027-02-28');
  assert.equal(C.habit(S, { ...loyer, day: 31 }, '2027-02').date, '2027-02-28');
  S.months = { '2026-12': { done: { loyer: { at: at(2026, 12, 5) } } }, '2027-01': { opening: -1900, done: { sal: { at: 1 } } } }; assert.equal(C.upcoming(S, '2027-01-03').short, 500.1); });
test('essentiel et non-essentiel', () => {
  const S = state(); S.items.push(L('cb', 310, { name: 'Compte dépenses', cat: 'Vie courante' }), L('tv', 30, { cat: 'Abonnements' }), L('box', 35, { name: 'Box', cat: 'Abonnements' }), L('don', 10, { cat: 'Dons', ess: true })); S.items[1].cat = 'Logement';
  S.conso = { '2026-12': { e: { a: { d: '2026-12-02', a: 60, c: 'Courses', at: 1 }, b: { d: '2026-12-03', a: 40, c: 'Restos', n: 'Paul', at: 2 }, c: { d: '2026-12-04', a: 10, c: 'Restos', n: 'paul', at: 3 }, d: { d: '2026-12-05', a: 20, c: 'Restos', n: 'Paul', at: 4, s: true } } } };
  const a = C.analysis(S, ['2026-12']); assert.deepEqual([a.non, a.ess, a.open, a.monthly], [80, 725.1, 180, 30]); assert.deepEqual(a.list.map(x => [x.name.toLowerCase(), x.n, x.total]), [['paul', 2, 50], ['tv', 1, 30]]);
  assert.deepEqual(a.top, ['Restos', 50]); assert.equal(a.place.n, 3); assert.equal(a.day, null); });
test('santé du mois et avancement', () => {
  const S = state(); assert.equal(C.health(S, '2026-12', '2026-12-05').state, 'unknown');
  S.months['2026-12'] = { opening: 0 }; const e = C.view(S, '2026-12').end; assert.equal(C.health(S, '2026-12', '2026-12-05').state, 'good');
  S.months['2026-12'].opening = 10 - e; assert.deepEqual([C.health(S, '2026-12', '2026-11-05').state, C.health(S, '2026-12', '2026-11-05').why], ['warn', 'thin']);
  S.items.push({ id: 'prime', name: 'Prime', cat: 'Revenus', kind: 'line', dir: 'in', from: '2026-12', to: null, count: 1, amounts: [{ from: '2026-12', amount: 500 }], order: 9 });
  // Une prime attendue ne compte pas ; reçue, elle compte
  assert.equal(C.health(S, '2026-12', '2026-11-05').why, 'thin'); S.months['2026-12'].done = { prime: { at: 1 } };
  assert.equal(C.health(S, '2026-12', '2026-11-05').state, 'good'); assert.equal(C.view(S, '2027-01').income, C.view(S, '2026-12').income - 500);
  S.months['2026-12'].opening = -e - 600; const h = C.health(S, '2026-12', '2026-11-05'); assert.deepEqual([h.state, h.end], ['bad', -100]);
  const l = (amount, done) => ({ amount, done }); assert.equal(C.progress([l(999, {}), l(1, null)]).pct, 99); assert.equal(C.progress([l(5, {}), l(1, {})]).pct, 100); assert.equal(C.progress([l(5, null)]).pct, 0); });
test('roue, bilan, et si, agenda, fusée', async () => {
  const S = state(); S.items.push(L('cb', 310, { name: 'Compte dépenses' }), L('tv', 30, { cat: 'Abonnements' })); S.config.goal = { name: 'x', amount: 3000 };
  assert.equal(C.monday('2026-12-13'), '2026-12-07'); assert.equal(C.monday('2026-12-07'), '2026-12-07');
  const buy = (id, d, a, c, x = {}) => { ((S.conso ??= {})[d.slice(0, 7)] ??= { e: {} }).e[id] = { d, a, c, at: 1, ...x }; };
  buy('a', '2026-12-02', 40, 'Courses'); buy('b', '2026-12-08', 30, 'Shopping'); buy('c', '2026-12-09', 12, 'Courses');
  const pool = C.wheelPool(S, '2026-12-09'); assert.equal(pool.length, 6); assert.equal(pool[0].k, 'zero:Shopping'); assert.deepEqual(pool[4], { k: 'cap', v: 55 }); assert.ok(!C.winnable(S, pool, '2026-12-09').includes(0));
  const w = (k, today, x) => C.spin(S, '2026-12-07', today, { k, ...x }).state;
  assert.deepEqual([w('zero:Restos', '2026-12-10'), w('zero:Restos', '2026-12-14'), w('zero:Shopping', '2026-12-08'), w('cap', '2026-12-14', { v: 55 }), w('cap', '2026-12-10', { v: 40 }), w('calm', '2026-12-10'), w('calm', '2026-12-12'), w('home', '2026-12-10'), w('home', '2026-12-14'), w('home', '2026-12-20', { ok: true })], ['open', 'done', 'lost', 'done', 'lost', 'open', 'done', 'open', 'lost', 'done']);
  const g0 = C.game(S, '2026-12-14').stars; S.config.wheel = { '2026-12-07': { k: 'zero:Restos' } }; assert.equal(C.game(S, '2026-12-14').stars, g0 + 1);
  const r = C.recap(S, '2026-12-13'); assert.deepEqual([r.mon, r.spent, r.budget, r.non, r.calm, r.calmPrev, r.top.name], ['2026-12-07', 42, 70, 30, 5, null, 'Shopping']); assert.equal(C.recap(S, '2026-12-15').mon, '2026-12-07'); assert.equal(C.recap(S, '2026-12-03'), null); });
test('et si, agenda, fusée', async () => {
  const S = state(); S.items.push(L('cb', 310, { name: 'Compte dépenses' }), L('tv', 30, { cat: 'Abonnements', day: 31 })); S.config.goal = { name: 'x', amount: 3000 };
  S.conso = { '2026-12': { e: { a: { d: '2026-12-02', a: 60, c: 'Restos', at: 1 } } } };
  assert.deepEqual(C.levers(S, '2026-12-20').map(x => [x.key, x.amount]).filter(x => /cb:|tv/.test(x[0])), [['cb:Restos', 61], ['tv', 30]]);
  assert.deepEqual([C.arrival(S, 0, '2026-12-05').month, C.arrival(S, 200, '2026-12-05').month], ['2027-04', '2027-02']);
  const R = C.reminders(S, '2026-12-05'); assert.ok(R.undated.includes('loyer')); const tv = R.list.find(x => x.name === 'tv'); assert.deepEqual([tv.date, tv.count], ['2026-12-31', null]);
  const { ics, rule, google } = await import('../public/agenda.js'); assert.equal(rule(tv), 'FREQ=MONTHLY;BYMONTHDAY=28,29,30,31;BYSETPOS=-1'); assert.equal(rule({ date: '2027-01-05', count: 3 }), 'FREQ=MONTHLY;BYMONTHDAY=5;COUNT=3'); assert.equal(rule({ date: '2027-01-05', count: 1 }), null);
  const f = ics([{ ...tv, title: 'Télé, 30 €; ' + 'é'.repeat(60) }]); assert.ok(f.includes('DTEND;VALUE=DATE:20270101')); assert.ok(f.split('\r\n').every(l => Buffer.byteLength(l) <= 75)); assert.ok(f.includes('Télé\\, 30 €\\;')); assert.ok(google({ ...tv, title: 'a&b' }).includes('text=a%26b'));
  const lv = x => C.level(x).k; assert.deepEqual([C.LEVELS.length, lv(-20), lv(0), lv(99), lv(100), lv(1450), lv(1449), lv(5000), lv(9999)], [20, 0, 0, 0, 1, 9, 8, 19, 19]); assert.deepEqual([C.level(250).p, C.level(250).next, C.level(5000).next], [.5, C.LEVELS[3], null]); });

test('réglages : seuils du bouton et heure du rappel', async () => {
  const S = state(), at = x => { S.months['2026-12'] = { opening: 0 }; S.months['2026-12'].opening = x - C.view(S, '2026-12').end; const h = C.health(S, '2026-12', '2026-11-05'); return [h.state, h.why]; };
  S.config.set = { red: 50, green: 300 };
  assert.deepEqual([at(300), at(299), at(50), at(49), at(-1)], [['good', null], ['warn', 'thin'], ['warn', 'thin'], ['bad', 'low'], ['bad', 'end']]);
  S.config.set = { red: -200, green: 0 }; assert.deepEqual([at(0), at(-150), at(-201)], [['good', null], ['warn', 'end'], ['bad', 'end']]);
  const { ics } = await import('../public/agenda.js'), e = [{ id: 'a', title: 'A', date: '2027-01-05', count: 1 }];
  assert.match(ics(e), /TRIGGER:-PT6H/); assert.match(ics(e, { days: 0, hour: 8 }), /TRIGGER:PT8H/); assert.match(ics(e, { days: 2, hour: 9 }), /TRIGGER:-PT39H/);
});

test('découvert autorisé et marge du bouton', () => {
  const S = state(), at = x => { S.months['2026-12'] = { opening: 0 }; S.months['2026-12'].opening = x - C.view(S, '2026-12').end; const h = C.health(S, '2026-12', '2026-11-05'); return [h.state, Math.round(C.margin(h, h.lim) * 100)]; };
  S.config.set = { od: 400, green: 200 }; assert.equal(C.limits(S, 3000).red, -400);
  assert.deepEqual([at(800), at(200), at(-100), at(-400), at(-600)], [['good', 100], ['good', 33], ['warn', 17], ['warn', 0], ['bad', 50]]);
  assert.equal(C.limits({ config: { set: { od: 400, red: -100 } } }, 3000).red, -100);
});
test('abonnement du compte conso : dans le budget CB, jamais dans le compte courant', () => {
  const S = state(); S.items.push(L('cb', 310, { name: 'Compte dépenses' })); const end = C.view(S, '2027-01').end; S.items.push(L('tv', 20, { name: 'Conso TV', cat: 'Abonnements', acc: 'conso', day: 8 }));
  assert.equal(C.view(S, '2027-01').end, end); assert.equal(C.stats(S, ['2027-01']).cats.some(c => c.name === 'Abonnements'), false);
  let v = C.conso(S, '2027-01', '2027-01-05'); assert.deepEqual([v.spent, v.due, v.left, v.free], [0, 20, 310, 290]);
  let u = C.upcoming(S, '2027-01-05'); assert.deepEqual([u.soon.map(e => e.item.id), u.total, u.need], [['tv'], 20, 0]); assert.equal(C.reminders(S, '2027-01-05').list[0].id, 'tv');
  S.months['2027-01'] = { skip: { tv: true } }; assert.equal(C.conso(S, '2027-01', '2027-01-05').due, 0); delete S.months['2027-01'];
  S.conso = { '2027-01': { e: { b: { d: '2027-01-02', a: 10, c: 'Courses', at: 1 }, tv: { d: '2027-01-08', a: 21, c: 'Abonnements', n: 'Conso TV', at: 2, ok: true, sub: true } } } };
  v = C.conso(S, '2027-01', '2027-01-10'); assert.deepEqual([v.spent, v.due, v.subs[0].amount], [31, 0, 21]); assert.equal(C.view(S, '2027-01').end, end);
  assert.equal(C.calmDays(S, '2027-01', '2027-01-10').count, 7); assert.equal(C.pace(S, '2027-01', '2027-01-31'), 279); assert.equal(C.habit(S, { ...S.items.at(-1), day: null }, '2027-02').date, '2027-02-08');
  const a = C.analysis(S, ['2027-01']); assert.equal(a.monthly, 621.1); assert.equal(a.place, null); assert.equal(C.levers(S, '2027-01-10').filter(x => x.cat === 'Abonnements').length, 1); });
test('dépenses ponctuelles : en excès, rangées par catégorie, sans changer les totaux', () => {
  const S = state(), once = (id, a, x = {}) => L(id, a, { from: '2027-01', count: 1, amounts: [{ from: '2027-01', amount: a }], ...x }), before = C.view(S, '2027-01');
  S.items.push(once('pneu', 180, { cat: 'Voiture' }), once('cadeau', 45, { cat: 'Dons' }), once('fleurs', 20.5, { cat: 'Dons' }), once('prime', 90, { dir: 'in' }), once('report', 33, { plan: true }), once('extra', 50, { kind: 'savings' }), once('cb', 9, { acc: 'conso' }), once('zappé', 12));
  assert.equal(C.extras(S, ['2027-01']).n, 0); S.months['2027-01'] = { done: { pneu: { at: 1 }, cadeau: { at: 1 }, fleurs: { at: 1 }, prime: { at: 1 }, report: { at: 1 } }, skip: { 'zappé': true } };
  const x = C.extras(S, ['2027-01']); assert.deepEqual([x.n, x.total, x.cats.map(c => [c.name, c.total])], [3, 245.5, [['Voiture', 180], ['Dons', 65.5]]]); assert.deepEqual(x.cats[1].items.map(i => i.name), ['cadeau', 'fleurs']);
  assert.equal(C.extras(S, ['2027-02']).n, 0); assert.equal(C.isExtra(S.items.find(i => i.id === 'x3')), false);
  const v = C.view(S, '2027-01'); assert.equal(C.progress(v.outs).over, 245.5); assert.equal(v.out, C.r2(before.out + 180 + 45 + 20.5 + 33 + 50));
});
test('avancement : dépasse 100 % une fois l’excès pointé', () => {
  const l = (amount, done, count = null) => ({ amount, done, item: { kind: 'line', dir: 'out', count } }), p = (...x) => { const r = C.progress(x); return [r.pct, r.full, r.over]; };
  assert.deepEqual(p(l(400, {}), l(35, null, 1)), [91, false, 0]); assert.deepEqual(p(l(400, {}), l(35, {}, 1)), [108, true, 35]);
  assert.deepEqual(p(l(45, null), l(60, {}, 1)), [133, false, 60]); assert.deepEqual(p(l(180, {}, 1)), [null, false, 180]); assert.equal(C.progress([{ amount: 180, done: {}, item: { kind: 'line', dir: 'out', count: 1 } }]).free, true); assert.deepEqual(p(l(900, {}), l(1, {}, 1)), [101, true, 1]);
});
test('rentrées : hors salaire en excès positif, salaire seulement au-delà de l’habituel', () => {
  const S = state(), M = ['2027-01'], inn = (id, a) => L(id, a, { dir: 'in', from: '2027-01', count: 1, amounts: [{ from: '2027-01', amount: a }] }); S.items.push(inn('prime', 90), inn('vente', 40), inn('repris', 50));
  const p = () => { const r = C.progress(C.view(S, M[0]).ins); return [r.pct, r.full, r.over]; };
  S.months[M[0]] = { done: { sal: { at: 1 } } }; assert.equal(C.extras(S, M, 'in').n, 0); assert.deepEqual(p(), [91, false, 0]);
  S.months[M[0]].done = { sal: { at: 1 }, prime: { at: 1 }, vente: { at: 1 }, repris: { at: 1, pot: 'tirelire' } }; assert.deepEqual(p(), [106, true, 130]);
  S.months[M[0]].amt = { sal: 2100 }; const x = C.extras(S, M, 'in'); assert.deepEqual([x.n, x.total, x.cats.length, x.cats[0].items[0]], [3, 230, 1, { name: 'sal', amount: 100, m: M[0] }]);
  assert.equal(C.extras(S, M).n, 0); S.months[M[0]].amt = { sal: 1900 }; assert.equal(C.extras(S, M, 'in').total, 130);
});

test('bouton central : solde actuel, sans projection', () => {
  const S = state(), m = '2026-12'; assert.equal(C.current(S, m).state, 'unknown');
  S.config = { ...S.config, set: { od: 200, red: -200, green: 100 } };
  assert.deepEqual([500, 100, 99, -200, -201].map(b => C.current(S, m, b).state), ['good', 'good', 'warn', 'warn', 'bad']);
  // Fin de mois dans le rouge, mais compte encore bien garni : le bouton reste vert
  S.months[m] = { opening: 0 }; S.months[m].opening = -900 - C.view(S, m).end;
  assert.equal(C.health(S, m, '2026-11-05').state, 'bad'); assert.equal(C.current(S, m, 800).state, 'good');
  assert.equal(C.current(S, m).end, C.view(S, m).balance);
});
test('fin de mois : hors salaire, aucune rentrée comptée avant d’être reçue', () => {
  const S = state(), m = '2026-12', inn = (id, x = {}) => L(id, 100, { dir: 'in', count: 1, ...x }); S.months[m] = { opening: 0 }; const e = C.view(S, m).end, next = C.view(S, '2027-01').end;
  S.items.push(inn('prime'), inn('aide', { count: null })); assert.deepEqual([C.view(S, m).end, C.view(S, '2027-01').end], [e, next]);
  S.months[m].done = { aide: { at: 1 } }; assert.deepEqual([C.view(S, m).end, C.view(S, '2027-01').end], [C.r2(e + 100), C.r2(next + 100)]);
  // Une prime annoncée ne cache plus un manque avant le salaire
  const T = state(); T.months[m] = { opening: 0, done: { sal: { at: 1 } } }; T.items[1].day = 5; T.items.push(inn('prime', { day: 6 })); T.months[m].opening = -1900; assert.equal(C.upcoming(T, '2026-12-03').short, 500.1);
});
test('« Crédits » est lu « Banque »', () => {
  assert.deepEqual(C.recat({ id: 'a', cat: 'Crédits', group: 'Crédits' }, 'cat'), { id: 'a', cat: 'Banque', group: 'Crédits' }); assert.equal(C.recat({ cat: 'Dons' }, 'cat').cat, 'Dons');
  assert.deepEqual(C.recatAll({ x: 1, rules: { A: { c: 'Crédits' }, B: { i: 'eau' } } }, 'rules'), { x: 1, rules: { A: { c: 'Banque' }, B: { i: 'eau' } } }); assert.deepEqual(C.recatAll({}, 'e'), {});
  assert.equal(C.isEssential('Prêt', 'Banque'), true); });

test('compte conso : montant par semaine jusqu’à la paie, sur le vrai solde', () => {
  const sub = (id, amount, day) => ({ id, name: id, kind: 'line', dir: 'out', acc: 'conso', from: '2027-01', day, amounts: [{ from: '2027-01', amount }] });
  const S = { items: [], months: {}, conso: {}, config: {} }, T = { ...S, items: [sub('a', 10, 15), sub('b', 5, 29), sub('c', 14, null)] };
  const w = (...a) => { const x = C.weekly(...a); return x && [x.days, x.due, x.short, x.late, x.sum]; };
  assert.deepEqual(w(S, 290, '2027-01', '2026-12-30'), [29, 0, false, false, 70]);
  assert.deepEqual(w(T, 314, '2027-01', '2026-12-30'), [29, 24, false, false, 70]);
  assert.deepEqual(w(S, 70, '2027-01', '2027-01-21'), [7, 0, false, false, 70]); assert.deepEqual(w(S, 50, '2027-01', '2027-01-27'), [1, 0, true, false, 50]);
  assert.deepEqual(w(T, 50, '2027-01', '2027-01-28'), [0, 24, true, true, 26]); assert.deepEqual(w(T, 50, '2027-01', '2027-01-30'), [0, 29, true, true, 21]);
  assert.deepEqual(w(S, -20, '2027-01', '2027-01-05'), [23, 0, false, false, 0]); assert.equal(w(S, 50, '2026-12', '2027-01-01'), null);
});
