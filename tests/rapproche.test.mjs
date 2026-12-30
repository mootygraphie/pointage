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
test('salaire : reconnu par son nom, solde saisi respecté, déjà coché : seulement relié', () => {
  const x = t('cc', '2027-01-04', 2100, 'VIR SALAIRE'), S = state(); let p = run(S, [x])[0]; assert.equal(p.kind, 'salary'); assert.equal(p.sure, true); assert.equal(run(state(), [t('cc', '2027-01-04', 2000, 'VIR X')])[0].sure, false); assert.equal(p.amount, 2100);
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
test('virements avec l’épargne : retrouvés par leur libellé, mots répétés compris', () => {
  const names = { tirelire: 'Zoé Martin Alpes', livret: 'Zoé Martin Zoé' }, N = (n, w) => R.namedPot({ n, w }, names);
  assert.deepEqual([N('VIR INST ZOE MARTIN ALPES'), N('VIR SEPA ZOE MARTIN ZOE 0127'), N('VIR ZOE MARTIN'), N('ALPES', 'Zoe Martin'), N('VIR ZOE MARTIN', 'ZOE MARTIN'), N('ZOE MARTIN ALPES ZOE')], ['tirelire', 'livret', null, 'tirelire', null, null]);
  assert.equal(R.namedPot({ n: 'VIR ZOE' }), null); assert.equal(R.namedPot({ n: 'VIR ZOE' }, { tirelire: '', livret: ' ' }), null);
});
const NM = { tirelire: 'Zoé Martin Alpes', livret: 'Zoé Martin Zoé' }, go = (S, l, o = {}, d) => R.propose(S, l, { bank: bank(1500, 600), names: NM, ...o }, d ?? '2027-01-20');
test('épargne déjà pointée : reliée sans rien ajouter, même en plusieurs virements', () => {
  const S = state(), a = t('cc', '2027-01-05', -100, 'VIR ZOE MARTIN ALPES'), b = t('cc', '2027-01-06', -200, 'VIR ZOE MARTIN ZOE'); S.months['2027-01'] = { done: { ep: { at: at('2027-01-05'), livret: 200, tirelire: 100 } } };
  let p = go(S, [a]); assert.deepEqual(p.map(x => [x.kind, x.sure]), [['link', true]]); assert.deepEqual(go(S, [a, b]).map(x => [x.kind, x.txs.length]), [['link', 2]]);
  S.months['2027-01'].done.ep.tx = [a.id]; assert.deepEqual(go(S, [a, b]).map(x => [x.kind, x.sure]), [['link', true]]);
  // Tout est déjà expliqué : un virement de plus s'ajoute
  S.months['2027-01'].done.ep.tx = [a.id, b.id]; p = go(S, [a, b, t('cc', '2027-01-15', -50, 'VIR ZOE MARTIN ZOE')])[0]; assert.deepEqual([p.kind, p.sure, p.set], ['save', true, { livret: 250, tirelire: 100 }]);
  // Pointée à la main, mais la banque dit plus : on demande
  delete S.months['2027-01'].done.ep.tx; p = go(S, [a, b, t('cc', '2027-01-07', -40, 'VIR ZOE MARTIN ZOE')])[0]; assert.deepEqual([p.kind, p.sure, p.set], ['save', false, { livret: 240, tirelire: 100 }]);
});
test('épargne : une partie seulement attend la suite', () => { const p = go(state(), [t('cc', '2027-01-05', -100, 'VIR ZOE MARTIN ALPES')])[0]; assert.deepEqual([p.kind, p.sure, p.plan], ['save', false, 300]); });
test('argent qui revient de la tirelire : ni salaire ni rentrée, ou relié à la rentrée déjà pointée', () => {
  const S = state(), a = t('cc', '2027-01-08', 80, 'VIR ZOE MARTIN ALPES'), b = t('ti', '2027-01-08', -80, 'VIR'); let p = go(S, [a, b]); assert.deepEqual(p.map(x => [x.kind, x.tirelire, x.sure, x.name]), [['move', -80, true, 'Depuis la Tirelire']]);
  assert.equal(R.propose(S, [a, b], { bank: bank() }, '2027-01-20')[0].kind, 'move');
  S.months['2027-01'] = { moves: { [a.id]: { at: 1, livret: 0, tirelire: -80 } } }; assert.equal(go(S, [a, b]).length, 0); assert.equal(C.savingsBalances(S).tirelire, 420); assert.equal(C.view(S, '2027-01').balance, 80);
  S.items.push(L('ret', 'Retrait épargne', 80, { dir: 'in' })); S.months['2027-01'] = { done: { ret: { at: at('2027-01-08') } } }; p = go(S, [a, b]); assert.deepEqual(p.map(x => [x.kind, x.ids?.[0], x.sure]), [['link', 'ret', true]]);
});
test('annulée une fois : l’appli redemande', () => assert.equal(run(state(), [t('cc', '2027-01-05', -600, 'LOYER', { l: 'a' })])[0].sure, false));
const live = (S, l, { bal = 1500, pot = 500, day = '2027-01-20', names = NM } = {}) => { const b = bank(bal, pot); b.bp.lastOk = at(day); const o = { bank: b, names }; S.live = null; S.live = R.live(S, l, o, R.propose(S, l, o, day), day); return C.view(S, '2027-01'); };
test('solde de la banque : la projection n’enlève que ce qui doit encore passer', () => {
  const S = state(), out = C.r2(C.monthLines(S, '2027-01').filter(l => l.item.dir !== 'in').reduce((s, l) => s + l.amount, 0)); let v = live(S, []);
  assert.deepEqual([v.balance, v.end, v.openingKind], [1500, C.r2(1500 + 2000 - out), 'bank']); assert.equal(C.view(S, '2027-02').opening, v.end);
  // Pointé et vu, vu mais pas pointé (montant à confirmer), pointé trop tôt pour la banque : jamais deux fois
  const a = t('cc', '2027-01-05', -600, 'LOYER'), e = t('cc', '2027-01-08', -92.4, 'PRLV EDF'); S.months['2027-01'] = { done: { loyer: { at: at('2027-01-05'), tx: [a.id] }, sal: { at: at('2027-01-01') }, video: { at: at('2027-01-20') } } };
  v = live(S, [a, e]); assert.equal(v.balance, 1500); assert.equal(v.end, C.r2(1500 - (out - 600 - 80))); assert.equal(S.live.wait['2027-01|video'], 9.99);
  // Même montant vu à la banque, même sous un autre nom : passé
  v = live(S, [a, e, t('cc', '2027-01-19', -9.99, 'ZZZ')]); assert.equal(v.end, C.r2(1500 - (out - 600 - 80 - 9.99)));
  // Une dépense imprévue baisse le solde et la fin de mois, sans autre effet
  assert.equal(live(S, [a, e], { bal: 1450 }).end, C.r2(1450 - (out - 600 - 80)));
});
test('solde de la banque : versement partiel, tirelire lue, virement du mois suivant', () => {
  const S = state(), a = t('cc', '2027-01-05', -100, 'VIR ZOE MARTIN ALPES'), v0 = live(S, []).end; assert.equal(live(S, [a], { bal: 1400, pot: 600 }).end, v0); assert.deepEqual(C.savingsBalances(S), { livret: 1000, tirelire: 600 });
  S.months['2027-01'] = { done: { ep: { at: at('2027-01-20'), livret: 200, tirelire: 100 } } }; assert.equal(live(S, []).end, v0); assert.deepEqual(C.savingsBalances(S), { livret: 1200, tirelire: 600 });
  live(S, [a, t('cc', '2027-01-05', -200, 'VIR ZOE MARTIN ZOE')], { bal: 1200, pot: 600 }); assert.deepEqual(C.savingsBalances(S), { livret: 1200, tirelire: 600 }); assert.equal(C.view(S, '2027-01').end, v0);
  const T = state(), x = t('cc', '2027-01-29', -600, 'LOYER'); T.months['2027-02'] = { done: { loyer: { at: at('2027-01-29'), tx: [x.id] } } }; assert.equal(live(T, [x], { bal: 900, day: '2027-01-29' }).end, v0);
  T.live = null; assert.equal(C.view(T, '2027-01').openingKind, 'missing'); const off = bank(); off.bp.state = 'off'; assert.equal(R.live(T, [], { bank: off }, []), null);
});
test('pointages automatiques : le dernier ajouté s’annule en premier', () => {
  const S = state(), E = (d, tx) => ({ d, tx, at: 1 }); S.months['2027-01'] = { done: { ep: { at: 1, livret: 1, tirelire: 1, tx: ['a', 'b'] } } };
  assert.deepEqual(R.autoDone(S, { a: E('2027-01-01', ['a']), b: E('2027-01-02', ['b']), z: E('2027-01-03', ['z']) }).map(e => [e.id, e.can]), [['b', true], ['a', false]]);
});
test('achats : saisi d’abord, sinon à créer, doublon de carte écarté', () => {
  const S = state(); S.conso['2027-01'] = { e: { e1: { d: '2027-01-10', a: 23.5, c: 'Courses', n: 'Lidl', at: 1 } } };
  const x = t('bo', '2027-01-12', -23.5, 'CB LIDL 1234'), p = run(S, [x, { ...x, id: 'dup', c: 'ca' }, t('bo', '2027-01-13', -12, 'CB PIZZA ROMA')]); assert.deepEqual(p.map(y => [y.kind, y.sure]), [['buy', true], ['new', true]]); assert.equal(p[1].c, 'Restos');
  S.conso['2027-01'].e.e2 = { d: '2027-01-11', a: 23.5, c: 'Restos', n: '', at: 2 }; const q = run(S, [t('bo', '2027-01-12', -23.5, 'CB ZZZ')]); assert.equal(q[0].kind, 'buy'); assert.equal(q[0].sure, false);
});
test('ignorée : ne revient pas', () => assert.equal(run(state(), [t('bo', '2027-01-12', -5, 'CB', { l: 'no' })]).length, 0));
test('groupe payé en une fois', () => { const S = state(); S.items.push(L('p1', 'Prêt A', 100, { group: 'Crédits' }), L('p2', 'Prêt B', 50.5, { group: 'Crédits' })); const p = run(S, [t('cc', '2027-01-05', -150.5, 'PRLV CREDITS')]); assert.deepEqual(p[0].ids, ['p1', 'p2']); });
test('jours de passage appris dans les anciennes opérations', () => {
  const l = ['2026-10-05', '2026-11-05', '2026-12-07'].flatMap(d => [t('cc', d, -600, 'PRLV AGENCE IMMO'), t('cc', d, -9.99, 'PRLV VIDEO PLUS')]); const r = R.learnDays(state(), l, { bank: bank() }, '2026-12-27');
  assert.deepEqual(r.map(x => [x.item.id, x.day]).sort(), [['loyer', 5], ['video', 5]]); assert.equal(R.learnDays(state(), l.slice(0, 2), { bank: bank() }, '2026-12-27').length, 0);
});
test('abonnement du compte conso : reconnu avant de créer un achat', () => {
  const S = state(); S.items.push(L('mus', 'Musique Plus', 11, { acc: 'conso', cat: 'Abonnements', day: 6 })); const x = t('bo', '2027-01-07', -11, 'PRLV MUSIQUE'), go = (l, o) => run(S, l, o).map(p => [p.kind, p.item?.id, p.sure]);
  assert.deepEqual(go([x]), [['sub', 'mus', true]]);
  // Nouveau prix : à confirmer, puis reconnu par la règle apprise ; trop différent : un achat
  const y = t('bo', '2027-01-07', -12.5, 'PRLV MUSIQUE'); assert.deepEqual(go([y]), [['sub', 'mus', false]]); assert.deepEqual(go([y], { rules: { [R.labelKey(y.n)]: { i: 'mus' } } }), [['sub', 'mus', true]]);
  assert.equal(go([t('bo', '2027-01-07', -60, 'CB MUSIQUE')])[0][0], 'new');
  // Montant seul : proposé près de la date, jamais loin
  assert.deepEqual(go([t('bo', '2027-01-07', -11, 'CB ZZZ')]), [['sub', 'mus', false]]); assert.equal(go([t('bo', '2027-01-18', -11, 'CB ZZZ')])[0][0], 'new');
  // Deux noms qui se ressemblent : le plus complet gagne
  S.items.push(L('vid', 'Cinéma Plus', 12, { acc: 'conso', day: 7 })); assert.equal(go([t('bo', '2027-01-07', -11.5, 'PRLV MUSIQUE PLUS')])[0][1], 'mus'); S.items.pop();
  // Même prélèvement sur le compte courant : ce n'est pas cet abonnement
  assert.equal(go([t('cc', '2027-01-07', -11, 'PRLV MUSIQUE')])[0][0], 'other');
  // Pointé à la main, même à un autre montant : relié, puis plus rien, et un second achat reste un achat
  S.conso['2027-01'] = { e: { mus: { d: '2027-01-06', a: 11, c: 'Abonnements', n: 'Musique Plus', at: 1, ok: true, sub: true } } }; let p = run(S, [y]); assert.deepEqual([p.length, p[0].kind, p[0].real, p[0].done.a], [1, 'sub', 12.5, 11]);
  S.conso['2027-01'].e.mus.tx = [x.id]; assert.equal(run(S, [x]).length, 0); assert.equal(go([x, t('bo', '2027-01-09', -11, 'CB MUSIQUE')])[0][0], 'new');
});
test('abonnement du compte conso : prélevé en avance pour le mois suivant, achat saisi prioritaire, jour appris', () => {
  const S = state(); S.items.push(L('mus', 'Musique Plus', 11, { acc: 'conso', day: 1 })); S.conso['2027-01'] = { e: { mus: { d: '2027-01-02', a: 11, c: 'A', n: 'Musique Plus', at: 1, sub: true, tx: ['z'] } } };
  const p = run(S, [t('bo', '2027-01-30', -11, 'PRLV MUSIQUE')], {}, '2027-01-31'); assert.deepEqual([p[0].kind, p[0].m], ['sub', '2027-02']);
  S.conso['2027-01'] = { e: { a: { d: '2027-01-02', a: 11, c: 'Restos', n: 'Zola', at: 1 } } }; assert.equal(run(S, [t('bo', '2027-01-02', -11, 'CB ZOLA')])[0].kind, 'buy');
  S.items.at(-1).day = null; const l = c => ['2026-11-05', '2026-12-05'].map(d => t(c, d, -11, 'PRLV MUSIQUE')); assert.deepEqual(R.learnDays(S, l('bo'), { bank: bank() }, '2026-12-27').map(x => [x.item.id, x.day]), [['mus', 5]]); assert.equal(R.learnDays(S, l('cc'), { bank: bank() }, '2026-12-27').length, 0);
});
test('tirelire présentée comme un compte courant : l’utilisateur tranche, une fois', () => {
  const b = (x = '') => ({ bp: { accounts: [{ id: 'ti', type: 'CACC', name: x, bal: 50 }, { id: 'cc', type: 'CACC', name: 'Compte', bal: 900 }] } }), l = b().bp.accounts;
  assert.equal(R.confirmed(b()), false); assert.equal(R.confirmed({}), true); assert.equal(R.confirmed(b('Tirelire')), false); assert.deepEqual(R.roles(b('Compte Tirelire')), { ti: 'tirelire', cc: 'courant' });
  const c = R.rolesFor(l, 'cc'); assert.deepEqual(c, { ti: 'tirelire', cc: 'courant' }); assert.ok(R.confirmed(b(), c)); assert.ok(!R.confirmed(b(), { cc: 'courant' }));
  assert.deepEqual(R.rolesFor([l[0]], undefined), { ti: 'tirelire' }); assert.ok(R.confirmed({ bp: { accounts: [l[0]] } }, { ti: 'tirelire' }));
  // Le vrai compte courant arrive plus tard : on redemande
  assert.equal(R.confirmed(b(), { ti: 'tirelire' }), false);
});
test('pointé depuis le mauvais compte : retiré, ou seulement délié s’il était pointé à la main', () => {
  const S = state(), a = t('ti', '2027-01-05', 100, 'VIR'), b = t('ti', '2027-01-06', -600, 'VIR'), c = t('cc', '2027-01-07', -80, 'EDF'), o = { bank: bank() };
  S.months['2027-01'] = { amt: { sal: 100 }, done: { sal: { at: at('2027-01-05'), tx: [a.id] }, loyer: { at: at('2027-01-06') + 5e3, tx: [b.id] }, elec: { at: at('2027-01-07'), tx: [c.id] } }, moves: { [a.id]: { at: 1, livret: 0, tirelire: 1 }, [c.id]: { at: 1, livret: 0, tirelire: 1 } } };
  assert.deepEqual(R.misplaced(S, [a, b, c], o).map(x => [x.id ?? x.move, !!x.drop, !!x.amt]), [['sal', true, true], ['loyer', false, false], [a.id, false, false]]);
});
test('salaire : reconnu à l’employeur, même bien plus haut que d’habitude, pas un petit remboursement', () => {
  const S = state(); S.items[0].payer = 'Société Martin'; const go = (...x) => run(S, x);
  let p = go(t('cc', '2027-01-04', 3000, 'VIR SEPA SOCIETE MARTIN REF 88')); assert.deepEqual([p[0].kind, p[0].sure, p[0].amount], ['salary', true, 3000]);
  p = go(t('cc', '2027-01-04', 45, 'VIR SEPA SOCIETE MARTIN FRAIS')); assert.ok(!p.some(x => x.kind === 'salary'));
  assert.ok(!go(t('cc', '2027-01-04', 3000, 'VIR SEPA MARTIN PAUL')).some(x => x.kind === 'salary'));
});
test('solde de la banque : une rentrée hors salaire n’ajoute rien à la fin de mois', () => {
  const S = state(), v0 = live(S, []).end; S.items.push(L('prime', 'Prime', 90, { dir: 'in', count: 1 })); assert.equal(live(S, []).end, v0);
  // Pointée à la main, pas encore à la banque : signalée, pas comptée
  S.months['2027-01'] = { done: { prime: { at: at('2027-01-19') } } }; assert.equal(live(S, []).end, v0); assert.equal(S.live.wait['2027-01|prime'], 90);
  // Arrivée : elle est dans le solde, une seule fois
  assert.equal(live(S, [t('cc', '2027-01-19', 90, 'VIR PRIME')], { bal: 1590 }).end, C.r2(v0 + 90));
});

test('compte conso : une vraie dépense est comptée même sans catégorie connue, un virement inconnu se vérifie', () => {
  const bank = { boursorama: { state: 'ok', accounts: [{ id: 'bo', type: 'CACC', name: 'Compte' }] } }, S = { items: [], months: {}, config: {}, conso: { '2027-01': { e: { h: { d: '2027-01-08', a: 10, c: 'Restos', n: '', at: 1 } } } } };
  const T = (id, a, n, d = '2027-01-08') => ({ id, c: 'bo', d, b: d, a, n });
  const l = R.propose(S, [T('1', -5, 'CB KIOSQUE', '2027-01-20'), T('2', -20, 'CB CARREFOUR'), T('3', -50, 'VIR INCONNU', '2027-01-20'), T('4', -10.5, 'CB BISTROT'), T('5', -80, 'CB JARDIN')], { bank, rules: { JARDIN: { c: 'Jardin', n: 'Jardin' } } }, '2027-01-21');
  assert.deepEqual(l.map(p => [p.txs[0].id, p.kind, p.sure, !!p.q]).sort(), [['1', 'new', true, true], ['2', 'new', true, true], ['3', 'new', false, true], ['4', 'new', false, true], ['5', 'new', true, false]]);
});

test('salaire arrivé : les dépenses des deux comptes passent au mois suivant, sauf choix à la main', () => {
  const bank = { bp: { state: 'ok', accounts: [{ id: 'cc', type: 'CACC', name: '' }] }, boursorama: { state: 'ok', accounts: [{ id: 'bo', type: 'CACC', name: '' }] } }, T = (id, c, d, a, n, x = {}) => ({ id, c, d, b: d, a, n, ...x });
  const S = { items: [{ id: 's', name: 'Salaire', kind: 'salary', dir: 'in', from: '2027-01', amounts: [{ from: '2027-01', amount: 2000 }] }], conso: {}, config: {}, months: { '2027-01': { done: { s: { at: 0, tx: ['0'] } } }, '2027-02': { done: { s: { at: new Date('2027-01-29T12:00').getTime() } } } } };
  const txs = [T('0', 'cc', '2026-12-28', 2000, 'VIR SALAIRE'), T('1', 'bo', '2026-12-27', -5, 'CB KIOSQUE'), T('2', 'bo', '2026-12-28', -6, 'CB CARREFOUR'), T('3', 'bo', '2026-12-29', -7, 'CB CAFE', { pm: '2026-12' }), T('4', 'bo', '2027-01-28', -8, 'CB AAA'), T('5', 'bo', '2027-01-30', -9, 'CB BBB'), T('6', 'cc', '2026-12-29', -10, 'CB CCC'), T('7', 'cc', '2026-12-29', -11, 'CB DDD', { pm: '2026-12' }), T('8', 'bo', '2026-12-30', -12, 'CB EEE', { k: { c: 'Restos', ok: 1 } })];
  const l = R.propose(S, txs, { bank, rules: { CARREFOUR: { c: 'Courses', n: 'Carrefour' } } }, '2027-01-30');
  assert.deepEqual(l.map(p => [p.txs[0].id, p.m, !!p.q, p.c ?? null]).sort(), [['2', '2027-01', true, 'Courses'], ['4', '2027-01', true, 'Autre'], ['5', '2027-02', true, 'Autre'], ['6', '2027-01', false, null], ['8', '2027-01', false, 'Restos']]);
  const m = R.monthly(S, txs); assert.deepEqual([m('2026-12-27'), m('2026-12-28'), m(txs[3]), m('2027-01-30')], ['2026-12', '2027-01', '2026-12', '2027-02']);
});

test('un achat encore à catégoriser n’apprend rien à l’appli', () => {
  const S = { items: [], months: {}, config: {}, conso: { '2027-01': { e: { b1: { d: '2027-01-02', a: 5, c: 'Autre', q: true, n: 'Carrefour', at: 1, tx: ['1'] } } } } };
  assert.deepEqual(R.guessCat({ n: 'CB CARREFOUR' }, S), { c: 'Courses', n: 'Carrefour', known: false });
});
