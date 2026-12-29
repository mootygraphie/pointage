// Rattacher à la main une opération de la banque : à une dépense prévue, à une catégorie, à un abonnement ou à un achat.
// Calculs purs : on rend une liste de changements { doc, at, v, old }. at : champ visé, [] pour tout le document. v absent : à effacer. old remet tout comme avant.
import * as C from './calc.js';
import * as R from './rapproche.js';

const same = (a, b) => Math.abs(a - b) < .005;
const ym = d => d.slice(0, 7);
const noon = d => new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8), 12).getTime();
const pick = (o, at) => at.reduce((x, k) => x?.[k], o);
const without = (o, ...ks) => Object.fromEntries(Object.entries(o).filter(([k]) => !ks.includes(k)));
const put = (S, m, at, v) => ({ doc: ['months', m], at, v, old: pick(S.months[m], at) });
const buy = (S, m, id, v, ...f) => ({ doc: ['conso', m], at: ['e', id, ...f], v, old: pick(S.conso?.[m]?.e?.[id], f) });
const mark = (t, k, v) => ({ doc: ['bankTx', ym(t.d)], at: ['t', t.id, k], v, old: t[k] });

/** À quoi une opération est rattachée : [{ k: 'done', m, id, d, item } | { k: 'move', m, x } | { k: 'buy', m, id, e }] */
export function owners(S, id) {
  const out = [], by = new Map(S.items.map(i => [i.id, i]));
  for (const [m, mo] of Object.entries(S.months)) {
    for (const [i, d] of Object.entries(mo.done ?? {})) if (d?.tx?.includes(id) && by.has(i)) out.push({ k: 'done', m, id: i, d, item: by.get(i) });
    if (mo.moves?.[id]) out.push({ k: 'move', m, x: mo.moves[id] });
  }
  for (const [m, x] of Object.entries(S.conso ?? {})) for (const [i, e] of Object.entries(x.e ?? {})) if (e.tx?.includes(id)) out.push({ k: 'buy', m, id: i, e });
  return out;
}
/** Dépense isolée créée d'après cette opération : elle n'existe que par elle */
const born = (o, t) => o.k === 'done' && o.item.count === 1 && o.item.bk === t.id && o.d.tx.length === 1;

/** Défait le lien. Ce qui avait été noté à la main avant l'arrivée de l'opération reste pointé ; ce qui a été pointé d'après elle est dépointé. */
function free(S, t, byId) {
  const out = [];
  for (const o of owners(S, t.id)) {
    if (o.k === 'move') { out.push(put(S, o.m, ['moves', t.id])); continue; }
    if (o.k === 'buy') { const rest = o.e.tx.filter(x => x !== t.id), mine = o.id === `b${t.id}` || o.e.bk; out.push(buy(S, o.m, o.id, rest.length ? { ...o.e, tx: rest } : mine ? undefined : without(o.e, 'tx', ...(o.e.lib === t.lib ? ['lib'] : [])))); continue; }
    // Un versement d'épargne réunit plusieurs virements : on les libère ensemble
    const all = o.item.kind === 'savings', rest = all ? [] : o.d.tx.filter(x => x !== t.id), amt = S.months[o.m].amt?.[o.id], day = C.isoDay(new Date(o.d.at));
    if (rest.length) { out.push(put(S, o.m, ['done', o.id], { ...o.d, tx: rest })); if (amt != null) out.push(put(S, o.m, ['amt', o.id], C.r2(Math.max(0, amt - Math.abs(t.a))))); continue; }
    const drop = new Date(o.d.at).getHours() === 12 && o.d.at % 36e5 === 0 && o.d.tx.some(x => byId.get(x)?.d === day);
    out.push(put(S, o.m, ['done', o.id], drop ? undefined : without(o.d, 'tx', 'pot', ...(o.d.lib === t.lib ? ['lib'] : []))));
    if (drop && amt != null && same(amt, Math.abs(t.a))) out.push(put(S, o.m, ['amt', o.id]));
    if (born(o, t)) out.push({ doc: ['items', o.id], at: [], old: without(o.item, 'id') });
    if (all) for (const x of o.d.tx) if (x !== t.id && byId.get(x)) out.push(mark(byId.get(x), 'l', 'a'));
  }
  return out;
}
/** La liste « Pointées par l'appli » ne doit plus proposer d'annuler un lien qui a changé */
const forget = (S, t, log = {}) => { const mine = new Set([t.id, ...owners(S, t.id).filter(o => o.item?.kind === 'savings').flatMap(o => o.d.tx)]); return Object.entries(log).filter(([, e]) => e?.tx?.some(x => mine.has(x))).map(([k, old]) => ({ doc: ['config', 'bank'], at: ['auto', k], old })); };
const rule = (t, cfg, v) => { const key = R.labelKey(t.n), old = cfg.rules?.[key]; return key && (v || old) ? [{ doc: ['config', 'bank'], at: ['rules', key], v, old }] : []; };

/** Détacher sans rien mettre à la place : l'opération revient « à vérifier », et l'appli ne la repointe pas toute seule */
export function detach(S, txs, t, cfg = {}) {
  const l = owners(S, t.id), known = cfg.rules?.[R.labelKey(t.n)], wrong = known && (known.c ? l.some(o => o.k === 'buy') || l.some(o => born(o, t)) : l.some(o => o.id === known.i));
  return [...free(S, t, new Map(txs.map(x => [x.id, x]))), mark(t, 'l', 'a'), ...forget(S, t, cfg.auto), ...(wrong ? rule(t, cfg) : [])];
}

/**
 * Rattacher, en défaisant d'abord le lien d'avant. to : { cat } catégorie | { m, id } dépense prévue ou abonnement | { m, buy } achat déjà saisi.
 * m : mois d'une dépense créée. conso : l'opération vient du compte conso. Le choix est retenu pour les prochaines opérations du même nom.
 */
export function attach(S, txs, t, to, { m, conso, cfg = {} }) {
  const a = Math.abs(t.a), own = owners(S, t.id), out = [], lib = t.lib ? { lib: t.lib } : {}, unhide = t.l === 'no' ? [mark(t, 'l')] : [], log = forget(S, t, cfg.auto), one = own.length === 1 ? own[0] : null;
  // Seule la catégorie change : l'achat ou la dépense isolée reste en place
  if (to.cat && conso && one?.k === 'buy' && !one.e.sub) return [buy(S, one.m, one.id, to.cat, 'c'), ...log, ...rule(t, cfg, { c: to.cat, n: one.e.n || R.niceName(t) })];
  if (to.cat && !conso && one && born(one, t)) return [{ doc: ['items', one.id], at: ['cat'], v: to.cat, old: one.item.cat }, ...log, ...rule(t, cfg, { c: to.cat })];
  out.push(...free(S, t, new Map(txs.map(x => [x.id, x]))), ...unhide, ...log);
  const at = noon(t.d), id = `b${t.id}`;
  if (to.cat && conso) out.push(buy(S, ym(t.d), id, { d: t.d, a, c: to.cat, n: R.niceName(t), at: Date.now(), ok: true, s: null, tx: [t.id], ...lib }), ...rule(t, cfg, { c: to.cat, n: R.niceName(t) }));
  else if (to.cat) out.push({ doc: ['items', id], at: [], v: { name: R.niceName(t), cat: t.a > 0 ? 'Revenus' : to.cat, group: null, day: null, ess: null, kind: 'line', dir: t.a > 0 ? 'in' : 'out', from: m, to: null, count: 1, amounts: [{ from: m, amount: a }], order: Date.now(), bk: t.id } },
    put(S, m, ['done', id], { at, tx: [t.id], ...lib }), ...(t.a < 0 ? rule(t, cfg, { c: to.cat }) : []));
  else if (to.buy) { const e = S.conso[to.m].e[to.buy]; out.push(buy(S, to.m, to.buy, { ...e, ok: true, tx: [t.id], ...(!e.lib && lib) }), ...rule(t, cfg, { c: e.c, n: e.n || R.niceName(t) })); }
  else {
    const it = S.items.find(i => i.id === to.id), mo = S.months[to.m] ?? {};
    if (C.isSub(it)) { const e = S.conso?.[to.m]?.e?.[it.id]; out.push(buy(S, to.m, it.id, e ? { ...e, a, ok: true, tx: [t.id], ...(!e.lib && lib) } : { d: t.d, a, c: it.cat, n: it.name, at: Date.now(), ok: true, s: it.ess ?? null, sub: true, bk: true, tx: [t.id], ...lib })); }
    else {
      const d = mo.done?.[it.id], sum = d?.tx?.length ? C.r2(C.amountAt(it, to.m, mo) + a) : a;
      out.push(put(S, to.m, ['done', it.id], d ? { ...d, tx: [...(d.tx ?? []), t.id], ...(!d.tx?.length && !d.lib && lib) } : { at, tx: [t.id], ...lib }));
      if (it.kind !== 'savings' && !same(sum, C.amountAt(it, to.m, mo))) out.push(put(S, to.m, ['amt', it.id], sum));
    }
    if (it.kind !== 'savings' && it.id !== C.consoItem(S)?.id) out.push(...rule(t, cfg, { i: it.id }));
  }
  return out;
}

/** Ignorer : l'opération ne compte plus nulle part, même si elle était rattachée. L'habitude retenue pour ce nom ne change pas. */
export const ignore = (S, txs, t, cfg = {}) => [...(owners(S, t.id).length ? detach(S, txs, t, cfg).filter(c => c.at[0] !== 'rules' && !(c.at[1] === t.id && c.at[2] === 'l')) : []), mark(t, 'l', 'no')];
/** Remise dans la liste, elle n'est jamais pointée toute seule */
export const recall = t => [mark(t, 'l', 'a')];

/** Opération d'avant le premier mois : on note seulement son type. Aucun mois ne change, mais l'appli reconnaîtra les suivantes. to absent : on efface. */
export function classify(S, t, to, cfg = {}) {
  const it = to?.id && S.items.find(i => i.id === to.id), learn = to?.cat ? { c: to.cat, n: R.niceName(t) } : it && it.kind !== 'savings' && it.id !== C.consoItem(S)?.id ? { i: it.id } : undefined;
  return [mark(t, 'k', to ? (to.cat ? { c: to.cat } : { i: to.id }) : undefined), ...(t.l === 'no' ? [mark(t, 'l')] : []), ...(learn || !to ? rule(t, cfg, learn) : [])];
}

/** Choix possibles, les plus proches d'abord : [{ to, name, cat, amount, m, done, item, s }]. m absent : opération d'avant l'appli. */
export function choices(S, t, { m, conso, old }) {
  const a = Math.abs(t.a), first = C.firstMonth(S, m), base = old ? first : m, mine = new Set(owners(S, t.id).map(o => `${o.m}|${o.id}`)), out = [];
  for (const k of old ? [base] : [base, C.add(base, -1), C.add(base, 1)].filter(x => x >= first)) {
    for (const l of conso ? C.consoSubs(S, k) : C.monthLines(S, k).filter(l => (l.item.dir === 'in') === t.a > 0)) {
      if (l.skip || mine.has(`${k}|${l.item.id}`) || (conso && l.done?.tx && !old) || (l.item.kind === 'salary' && l.done?.tx && !old) || (l.item.bk && l.done)) continue;
      out.push({ to: { m: k, id: l.item.id }, name: l.item.name, cat: l.item.dir === 'in' ? 'Rentrées' : l.item.cat, amount: l.amount, m: k, done: l.done, item: l.item });
    }
    if (conso && !old) for (const [id, e] of Object.entries(S.conso?.[k]?.e ?? {})) if (!e.tx && !e.sub) out.push({ to: { m: k, buy: id }, name: C.buyName(e), cat: e.c, amount: e.a, m: k, d: e.d, e });
  }
  const gap = x => Math.abs(x.amount - a) / Math.max(a, 1);
  for (const x of out) x.s = (R.nameHit(x.name, t.n) ? 4 : 0) + (gap(x) < .001 ? 3 : gap(x) < .35 ? 1 - gap(x) : 0) - (x.m === base ? 0 : 1.5) - (x.done?.tx?.length ? 2 : 0);
  return out.sort((x, y) => y.s - x.s);
}
