// Montants et libellés fictifs
import test from 'node:test'; import assert from 'node:assert/strict';
import * as V from '../public/mouvements.js'; import * as R from '../public/rapproche.js'; import * as C from '../public/calc.js';
const L = (id, name, amount, x = {}) => ({ id, name, cat: 'A', kind: 'line', dir: 'out', from: '2027-01', to: null, count: null, day: null, group: null, order: 1, amounts: [{ from: '2027-01', amount }], ...x });
const state = () => ({ config: { livret: 0, tirelire: 0 }, conso: {}, months: {}, items: [L('loyer', 'Loyer', 600, { day: 5 }), L('box', 'Box internet', 30, { day: 16 }), L('cb', 'Compte conso', 400, { day: 12 }), L('mus', 'Musique', 11, { acc: 'conso', day: 18, cat: 'Abonnements' }), L('div', 'Divers', 20)] });
const bank = (next = {}) => ({ bp: { state: 'ok', lastOk: 1, accounts: [{ id: 'cc', type: 'CACC', name: '', bal: 900 }, { id: 'ti', type: 'SVGS', name: 'Tirelire', bal: 50 }], next: next.bp }, boursorama: { state: 'ok', lastOk: 2, accounts: [{ id: 'bo', type: 'CACC', name: '', bal: 250 }], next: next.bo } });
const t = (id, c, d, a, n, x = {}) => ({ id, c, d, b: d, a, n, ...x }), T = '2027-01-14';
const past = (S, txs, b = bank()) => V.past(S, txs, { bank: b }, R.propose(S, txs, { bank: b }, T), T), next = (S, b = bank(), txs = []) => V.next(S, txs, { bank: b }, T);
const at = d => new Date(`${d}T12:00`).getTime();

test('solde lu : le bon compte de la bonne banque, rien si elle est déconnectée', () => {
  const b = bank(), r = R.roles(b); assert.deepEqual(V.account(b, r, 'courant'), { bank: 'bp', id: 'cc', bal: 900, seen: 1 }); assert.equal(V.account(b, r, 'conso').bal, 250);
  // Le solde instantané passe devant, avec l'heure à laquelle ce compte a été lu
  Object.assign(b.bp.accounts.find(x => x.id === 'cc'), { now: 0, balAt: 5 }); assert.deepEqual(V.account(b, r, 'courant'), { bank: 'bp', id: 'cc', bal: 0, book: 900, wait: 0, seen: 5 });
  b.bp.state = 'off'; assert.equal(V.account(b, r, 'courant'), null);
});
test('un virement entre les deux comptes n’apparaît qu’une fois, et compte zéro au total', () => {
  const l = past(state(), [t('1', 'cc', '2027-01-12', -400, 'VIR CONSO'), t('2', 'bo', '2027-01-12', 400, 'VIR RECU'), t('3', 'bo', '2027-01-13', -20, 'CB CARREFOUR')]);
  assert.deepEqual(l.map(x => [x.acc, x.a]), [['conso', -20], ['both', -400]]); assert.equal(V.total(l, 'all'), -20); assert.equal(V.total(l, 'courant'), -400); assert.equal(V.total(l, 'conso'), 380);
});
test('à vérifier, relié, ignoré, d’avant l’appli', () => {
  const S = state(); S.months['2027-01'] = { done: { box: { at: at('2027-01-10'), tx: ['2'] } } };
  const l = past(S, [t('1', 'cc', '2027-01-05', -600, 'PRLV LOYER'), t('2', 'cc', '2027-01-10', -30, 'PRLV XZ'), t('3', 'bo', '2027-01-11', -5, 'CB BAR', { l: 'no' }), t('4', 'bo', '2026-12-11', -5, 'CB BAR')]);
  assert.deepEqual(l.map(x => [x.id, x.st, x.name]), [['3', 'no', 'Bar'], ['2', 'ok', 'Box internet'], ['1', 'todo', 'Loyer'], ['4', 'old', 'Bar']]);
});
test('pointé à la main : montré sans la banque, une seule fois quand la banque l’envoie', () => {
  const S = state(); S.months['2027-01'] = { done: { loyer: { at: at('2027-01-05') } } }; S.conso['2027-01'] = { e: { a: { d: '2027-01-08', a: 12, c: 'Restos', n: 'Pizza', at: 1 } } };
  assert.deepEqual(past(S, [], {}).map(x => [x.name, x.a, x.st]), [['Pizza', -12, 'hand'], ['Loyer', -600, 'hand']]);
  const l = past(S, [t('1', 'cc', '2027-01-06', -600, 'PRLV LOYER'), t('2', 'bo', '2027-01-09', -12, 'CB PIZZA')]); assert.deepEqual(l.map(x => [x.name, x.st]), [['Pizza', 'todo'], ['Loyer', 'todo']]);
});
test('à venir sans annonce de la banque : tout vient de l’appli, retards compris', () => {
  const l = next(state()); assert.deepEqual(l.slice(0, 4).map(x => [x.name, x.acc, x.n, x.st]), [['Loyer', 'courant', -9, 'app'], ['Compte conso', 'both', -2, 'app'], ['Box internet', 'courant', 2, 'app'], ['Musique', 'conso', 4, 'app']]);
  assert.deepEqual(next(state(), {}).length, l.length); assert.deepEqual(V.undated(state(), '2027-01').map(x => x.item.id), ['div']);
});
test('annoncé par la banque : la dépense prévue n’est pas doublée', () => {
  const l = next(state(), bank({ bp: [t('n1', 'cc', '2027-01-17', -31.5, 'PRLV BOX INTERNET'), t('n2', 'cc', '2027-01-20', -77, 'PRLV MUTUELLE'), t('n3', 'ti', '2027-01-20', 9, 'X')] }));
  assert.deepEqual(l.filter(x => x.st === 'bank').map(x => [x.name, x.d, x.a]), [['Box internet', '2027-01-17', -31.5], ['Mutuelle', '2027-01-20', -77]]); assert.equal(l.filter(x => x.name === 'Box internet' && x.d < '2027-02').length, 1);
});
test('annonce déjà passée dans les opérations : elle disparaît', () => { const x = t('n1', 'cc', '2027-01-14', -77, 'PRLV MUTUELLE'); assert.ok(!next(state(), bank({ bp: [x] }), [x]).some(e => e.st === 'bank')); });
test('nom proche mais autre compte ou autre sens : pas confondu', () => { const l = next(state(), bank({ bo: [t('n1', 'bo', '2027-01-16', -30, 'CB BOX INTERNET')], bp: [t('n2', 'cc', '2027-01-16', 25, 'REMB BOX INTERNET')] })); assert.equal(l.filter(x => x.st === 'bank').length, 2); assert.ok(l.some(x => x.st === 'app' && x.name === 'Box internet')); });
test('déjà proposée au pointage : elle quitte les mouvements à venir', () => { const S = state(), b = bank(), txs = [t('1', 'cc', '2027-01-05', -600, 'PRLV LOYER')], props = R.propose(S, txs, { bank: b }, T); assert.ok(next(S).some(x => x.name === 'Loyer' && x.n < 0)); assert.ok(!V.next(S, txs, { bank: b, props }, T).some(x => x.name === 'Loyer' && x.n < 0)); });
test('libellé personnalisé : il remplace le nom, sinon le nom d’origine reste', () => {
  const S = state(); S.months['2027-01'] = { done: { box: { at: at('2027-01-10'), tx: ['2'], lib: 'Box du chalet' }, div: { at: at('2027-01-09'), lib: 'Piles' } } }; S.conso['2027-01'] = { e: { a: { d: '2027-01-08', a: 12, c: 'Restos', n: 'Pizza', at: 1, lib: 'Anniversaire' } } };
  const l = past(S, [t('1', 'cc', '2027-01-05', -600, 'PRLV LOYER', { lib: 'Loyer studio' }), t('2', 'cc', '2027-01-10', -30, 'PRLV XZ'), t('3', 'bo', '2027-01-11', -5, 'CB BAR')]);
  assert.deepEqual(l.map(x => [x.name, x.base, x.ref?.k ?? null, x.tx?.id ?? null]), [['Bar', 'Bar', null, '3'], ['Box du chalet', 'Box internet', 'done', '2'], ['Piles', 'Divers', 'done', null], ['Anniversaire', 'Pizza', 'buy', null], ['Loyer studio', 'Loyer', null, '1']]);
});
test('libellé : une opération qui pointe tout un groupe ne renomme aucune de ses lignes', () => {
  const S = state(); S.months['2027-01'] = { done: { box: { at: at('2027-01-10'), tx: ['1'] }, div: { at: at('2027-01-10'), tx: ['1'] } } };
  const [x] = past(S, [t('1', 'cc', '2027-01-10', -50, 'PRLV GROUPE', { lib: 'Maison' })]); assert.deepEqual([x.name, x.ref], ['Maison', null]);
});

test('paiements en attente : déduits du solde instantané de Banque Populaire seulement', () => {
  const at = new Date('2027-01-14T09:00').getTime(), a = { id: 'cc', bal: 120, now: 100, balAt: at }, t = (d, a, x = {}) => ({ id: d + a, c: 'cc', d, a, ...x });
  const st = { state: 'ok', next: [t('2027-01-14', -10.5), t('2027-01-16', -5, { p: 1 }), t('2027-01-20', -40), t('2027-01-14', 30), t('2027-01-14', -7, { c: 'ti' })] }, bal = (...x) => V.shown(...x).bal;
  assert.equal(bal('bp', st, a), 84.5); assert.equal(V.shown('bp', st, a).wait, 15.5);
  assert.equal(bal('boursorama', st, a), 100); assert.equal(bal('bp', { ...st, state: 'error' }, a), 100);
  assert.equal(bal('bp', st, { ...a, now: null }), 120); assert.equal(bal('bp', { state: 'ok' }, { id: 'cc' }), null);
});
test('solde désigné par l’utilisateur : suivi d’une lecture à l’autre, abandonné si la banque ne le donne plus', () => {
  const a = { id: 'bo', bal: 120, now: null, balAt: new Date('2027-01-14T09:00').getTime(), all: [{ k: 'CLBD', n: 'Solde', v: 120, d: '2027-01-12' }, { k: 'PRCD', n: '', v: 5, d: null }] };
  const st = { state: 'ok', next: [{ c: 'bo', d: '2027-01-14', a: -10 }] }, txs = [{ c: 'bo', b: '2027-01-13', a: -20 }, { c: 'bo', b: '2027-01-12', a: -3 }, { c: 'cc', b: '2027-01-13', a: -9 }];
  const l = V.options(st, a, txs); assert.deepEqual(l.map(o => o.bal), [120, 110, 100, 90]);
  const pick = l[3].key, see = (s2, a2, t2) => V.shown('boursorama', s2, a2, pick, t2).bal;
  assert.equal(see(st, a, txs), 90); assert.equal(V.shown('boursorama', st, a, l[1].key, txs).bal, 110);
  // Plus rien en attente, puis plus rien de récent : le même choix tient
  assert.equal(see({ ...st, next: [] }, a, txs), 100); assert.equal(see(st, a, []), 110); assert.equal(see({ ...st, next: [] }, a, []), 120);
  assert.equal(see(st, { ...a, all: [{ k: 'XPCD', n: '', v: 7, d: null }] }, txs), 120);
  assert.equal(V.account({ boursorama: { ...st, accounts: [a] } }, { bo: 'conso' }, 'conso', { picks: { bo: pick }, txs }).bal, 90);
});
test('fin de mois : part du solde affiché, un paiement en attente compte une seule fois', () => {
  const at = d => new Date(d + 'T12:00').getTime(), L = (id, name, amount, x = {}) => ({ id, name, cat: 'A', kind: 'line', dir: 'out', from: '2027-01', to: null, count: null, day: null, group: null, order: 1, amounts: [{ from: '2027-01', amount }], ...x });
  const go = ({ done = {}, next = [], txs = [], now = 1000, bal = 990, pick } = {}) => {
    const S = { config: {}, conso: {}, months: { '2027-01': { done: { sal: { at: at('2027-01-01') }, ...done } } }, items: [L('sal', 'Salaire', 2000, { kind: 'salary', dir: 'in' }), L('loyer', 'Loyer', 600), L('ess', 'Essence', 50)] };
    const bank = { bp: { state: 'ok', lastOk: at('2027-01-20'), accounts: [{ id: 'cc', type: 'CACC', name: '', bal, now, all: [{ k: 'OTHR', n: '', v: now, d: null }] }], next } }, role = R.roles(bank), p = V.projection(bank, role, txs, pick && { cc: pick }), o = { bank, seenBal: p.seenBal };
    S.live = R.live(S, p.txs, o, R.propose(S, p.txs, o, '2027-01-20'), '2027-01-20'); const v = C.view(S, '2027-01');
    // Les chiffres de l'écran se recoupent toujours
    assert.equal(v.end, C.r2(v.balance - v.todoSum + v.gap.reduce((s, g) => s + g.a, 0))); assert.equal(v.balance, V.account(bank, role, 'courant', { picks: pick && { cc: pick } }).bal);
    return [v.balance, v.todoSum, v.end, v.gap.map(g => g.k).join()];
  }, w = (a, n) => ({ id: `w${n}`, c: 'cc', d: '2027-01-20', b: '2027-01-20', a, n, p: 1 });
  assert.deepEqual(go(), [1000, 650, 350, '']);
  // Imprévu : il baisse la fin de mois. Prévu, pointé ou non : elle ne bouge pas.
  assert.deepEqual(go({ next: [w(-82, 'CB GARAGE')] }), [918, 650, 268, '']);
  assert.deepEqual(go({ next: [w(-50, 'CB ESSENCE')] }), [950, 650, 350, 'out']);
  assert.deepEqual(go({ next: [w(-50, 'CB ESSENCE')], done: { ess: { at: at('2027-01-20') } } }), [950, 600, 350, '']);
  assert.deepEqual(go({ done: { ess: { at: at('2027-01-20') } } }), [1000, 600, 350, 'wait']);
  // Solde comptable en retard sur l'instantané : sans effet
  assert.deepEqual(go({ now: 400, bal: 1000, txs: [{ ...w(-600, 'PRLV LOYER'), p: undefined }] }), [400, 650, 350, 'out']);
  // Montant désigné sans déduction : la fin de mois part de ce montant
  assert.deepEqual(go({ next: [w(-82, 'CB GARAGE')], pick: 'OTHR||00' }), [1000, 650, 350, '']);
});

test('compte conso avant l’appli : tout le dernier mois est à catégoriser, rien n’est perdu ni compté deux fois', () => {
  const bank = { boursorama: { state: 'ok', accounts: [{ id: 'bo', type: 'CACC', name: 'Compte' }] } }, rules = { CARREFOUR: { c: 'Courses', n: 'Carrefour' } };
  const S = { items: [], months: {}, config: {}, conso: { '2026-12': { e: { h: { d: '2026-12-10', a: 30, c: 'Restos', n: 'Pizzeria', at: 1 }, g: { d: '2026-12-12', a: 7, c: 'Autre', n: 'Marché', at: 1 } } } } };
  const T = (id, d, a, n, x = {}) => ({ id, c: 'bo', d, b: d, a, n, ...x });
  const txs = [T('1', '2026-12-05', -20, 'CB CARREFOUR'), T('2', '2026-12-06', -5, 'CB KIOSQUE'), T('3', '2026-12-11', -30, 'CB PIZZERIA'), T('4', '2026-12-13', -9, 'CB KFC', { k: { c: 'Restos' } }), T('5', '2026-12-14', -11, 'CB JARDIN', { k: { c: 'Jardin', ok: 1 } }), T('6', '2026-12-15', -99, 'CB IGNOREE', { l: 'no' }), T('7', '2026-11-05', -20, 'CB CARREFOUR'), T('8', '2026-12-16', 12, 'AVOIR SPORT')];
  const all = V.past(S, txs, { bank, rules }, [], '2026-12-30'), v = V.oldMonth(all, '2026-12'), of = id => all.find(x => x.id === id);
  assert.deepEqual(v.outs.filter(x => x.ask).map(x => [x.id, x.hint?.name ?? null]).sort(), [['1', 'Courses'], ['2', null], ['3', 'Restos'], ['4', 'Restos']]);
  assert.deepEqual([v.spent, v.outs.length, v.off.length, v.ins.length], [82, 6, 1, 1]);
  assert.deepEqual([of('5').cat, of('5').ask, of('7').cat, of('7').ask], ['Jardin', undefined, 'Courses', undefined]);
});
