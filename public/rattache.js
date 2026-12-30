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
const back = (S, m, id, v, ...f) => ({ doc: ['conso', m], at: ['r', id, ...f], v, old: pick(S.conso?.[m]?.r?.[id], f) });
const mark = (t, k, v) => ({ doc: ['bankTx', ym(t.d)], at: ['t', t.id, k], v, old: t[k] });

/** À quoi une opération est rattachée : [{ k: 'done', m, id, d, item } | { k: 'move', m, x } | { k: 'buy', m, id, e } | { k: 'back', m, id, e }] */
export function owners(S, id) {
  const out = [], by = new Map(S.items.map(i => [i.id, i]));
  for (const [m, mo] of Object.entries(S.months)) {
    for (const [i, d] of Object.entries(mo.done ?? {})) if (d?.tx?.includes(id) && by.has(i)) out.push({ k: 'done', m, id: i, d, item: by.get(i) });
    if (mo.moves?.[id]) out.push({ k: 'move', m, x: mo.moves[id] });
  }
  for (const [m, x] of Object.entries(S.conso ?? {})) for (const [i, e] of Object.entries(x.e ?? {})) if (e.tx?.includes(id)) out.push({ k: 'buy', m, id: i, e });
  for (const [m, x] of Object.entries(S.conso ?? {})) for (const [i, e] of Object.entries(x.r ?? {})) if (e.tx?.includes(id)) out.push({ k: 'back', m, id: i, e });
  return out;
}
/** Dépense isolée créée d'après cette opération : elle n'existe que par elle */
const born = (o, t) => o.k === 'done' && o.item.count === 1 && o.item.bk === t.id && o.d.tx.length === 1;

/** Défait le lien. Ce qui avait été noté à la main avant l'arrivée de l'opération reste pointé ; ce qui a été pointé d'après elle est dépointé. */
function free(S, t, byId) {
  const out = [];
  for (const o of owners(S, t.id)) {
    if (o.k === 'move') { out.push(put(S, o.m, ['moves', t.id])); continue; }
    if (o.k === 'back') { out.push(back(S, o.m, o.id)); continue; }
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
  if (to.cat && conso && one?.k === 'buy' && !one.e.sub) return [buy(S, one.m, one.id, to.cat, 'c'), ...(one.e.q ? [buy(S, one.m, one.id, undefined, 'q')] : []), ...log, ...rule(t, cfg, { c: to.cat, n: R.niceName(t) })];
  if (to.cat && !conso && one && born(one, t)) return [{ doc: ['items', one.id], at: ['cat'], v: to.cat, old: one.item.cat }, ...log, ...rule(t, cfg, { c: to.cat })];
  out.push(...free(S, t, new Map(txs.map(x => [x.id, x]))), ...unhide, ...log);
  const at = noon(t.d), id = `b${t.id}`;
  if (to.cat && conso) out.push(buy(S, to.at ?? m, id, { d: t.d, a, c: to.cat, ...(to.ask && { q: true }), n: R.niceName(t), at: Date.now(), ok: true, s: null, tx: [t.id], ...lib }), ...(to.ask ? [] : rule(t, cfg, { c: to.cat, n: R.niceName(t) })));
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

/* ---------- Mois où une dépense est comptée ---------- */
const free1 = (S, it, m) => C.active(it, m) && !(C.isSub(it) ? S.conso?.[m]?.e?.[it.id] : S.months[m]?.done?.[it.id] || S.months[m]?.skip?.[it.id]);
/** Ligne ou achat payé derrière une dépense : { k, m, id, item?, d?, e? }, null s'il n'y en a pas ou s'il ne se déplace pas seul */
function holder(S, { t, ref }) {
  const own = t ? owners(S, t.id) : [], o = own.length === 1 ? own[0] : !own.length && ref?.k === 'buy' ? { ...ref, e: S.conso?.[ref.m]?.e?.[ref.id] } : !own.length && ref ? { ...ref, item: S.items.find(i => i.id === ref.id), d: S.months[ref.m]?.done?.[ref.id] } : null;
  if (o?.k === 'buy') return o.e && (o.e.tx?.length ?? 0) < 2 ? { ...o, item: S.items.find(i => i.id === o.id) } : null;
  return o?.k === 'done' && o.d && o.item?.kind === 'line' && o.item.dir !== 'in' && (o.d.tx?.length ?? 0) < 2 ? o : null;
}
/**
 * Mois possibles pour une dépense payée : celui de sa date, celui d'avant et celui d'après. Au-delà, la fin de mois ne saurait plus la retrouver. [] : pas de choix.
 * x : { t, ref }. Avant le premier mois de l'appli, seul le mois de la date est possible, et seulement pour une opération de la banque ou un achat.
 */
export function spots(S, x, first) {
  const h = holder(S, x), t = x.t; if (!h && (!t || owners(S, t.id).length)) return [];
  const day = t?.d ?? h.e?.d ?? C.isoDay(new Date(h.d.at)), base = ym(day), now = h?.m ?? base;
  const l = [-1, 0, 1].map(n => C.add(base, n)).filter(m => m === now || (m >= first ? !h?.item || (h.k === 'done' && h.item.count === 1) || free1(S, h.item, m) : m === base && (t || h.k === 'buy')));
  return l.length > 1 && l.includes(now) ? l : [];
}
/** Compte une dépense dans un autre mois, et nulle part ailleurs. Sa date, son montant et les soldes ne changent pas. as : { cat, id, ask }, le type d'une opération d'avant l'appli. */
export function shift(S, txs, { t, ref, as = {} }, to, { conso, first, cfg = {} }) {
  const h = holder(S, { t, ref }), log = t ? [...forget(S, t, cfg.auto), ...(t.pm && to >= first ? [mark(t, 'pm')] : [])] : [];
  if (!h) { const it = as.id && S.items.find(i => i.id === as.id), ok = it?.kind === 'line' && C.isSub(it) === !!conso && free1(S, it, to); return attach(S, txs, t, ok ? { m: to, id: it.id } : { cat: as.cat, at: to, ask: as.ask }, { m: to, conso, cfg }).concat(t.pm ? [mark(t, 'pm')] : []); }
  const { m, id, item: it } = h; if (m === to) return [];
  if (h.k === 'buy' && !(to < first && t)) return [buy(S, m, id), buy(S, to, id, h.e), ...log];
  const mo = S.months[m] ?? {}, own = mo.amt?.[id], out = h.k === 'buy' ? [buy(S, m, id)] : [put(S, m, ['done', id]), ...(own != null ? [put(S, m, ['amt', id])] : [])];
  if (to < first) {
    // Retour avant l'appli : il ne reste que le type et le nom, notés avec l'opération
    const once = h.k === 'done' && it.count === 1, k = h.k === 'buy' && !h.e.sub ? (h.e.q ? undefined : { c: h.e.c, ok: 1 }) : once ? { c: it.cat, ok: 1 } : { i: id, ok: 1 };
    const name = h.k === 'buy' ? h.e.lib || (!h.e.sub && h.e.n !== R.niceName(t) ? h.e.n : '') : h.d.lib || (once && it.name !== R.niceName(t) ? it.name : '');
    return [...out, ...(once ? [{ doc: ['items', id], at: [], old: without(it, 'id') }] : []), mark(t, 'k', k), mark(t, 'pm', to), ...(name && name !== t.lib ? [mark(t, 'lib', name)] : []), ...log];
  }
  const real = C.amountAt(it, m, mo), next = it.count === 1 ? { ...without(it, 'id'), from: to, amounts: [{ from: to, amount: real }] } : null;
  if (next) out.push({ doc: ['items', id], at: [], v: next, old: without(it, 'id') });
  out.push(put(S, to, ['done', id], h.d)); if (!same(real, C.amountAt(next ?? it, to, S.months[to]))) out.push(put(S, to, ['amt', id], real));
  // Un remboursement lié à cette ligne la suit
  const mine = rb => rb && !rb.t && rb.m === m && rb.id === id;
  for (const [k, x] of Object.entries(S.months)) for (const [i, d] of Object.entries(x.done ?? {})) if (mine(d?.rb)) out.push(put(S, k, ['done', i, 'rb'], { ...d.rb, m: to }));
  for (const [k, x] of Object.entries(S.conso ?? {})) for (const [i, e] of Object.entries(x.r ?? {})) if (mine(e.rb)) out.push(back(S, k, i, { ...e.rb, m: to }, 'rb'));
  for (const x of txs) if (mine(x.rb)) out.push(mark(x, 'rb', { ...x.rb, m: to }));
  return [...out, ...log];
}

/** Dépense isolée derrière un mouvement : { k: 'done', m, id, item, d } sur le compte courant, { k: 'buy', m, id, e } sur le compte conso, sinon null. ref sert quand la banque ne connaît pas l'opération. */
export function oneOff(S, { t, ref }) {
  const o = t ? owners(S, t.id)[0] : ref?.k === 'buy' ? { ...ref, e: S.conso?.[ref.m]?.e?.[ref.id] } : ref && { ...ref, item: S.items.find(i => i.id === ref.id), d: S.months[ref.m]?.done?.[ref.id] };
  return o?.k === 'buy' ? (o.e && !o.e.sub ? o : null) : o?.k === 'done' && o.item?.count === 1 && o.item.kind === 'line' && o.item.dir !== 'in' && !C.isSub(o.item) ? o : null;
}
/**
 * Fait d'une dépense « pas prévue » un abonnement mensuel, dont elle est le premier paiement. x : { t } opération de la banque | { ref } dépense notée à la main.
 * it : { name, cat, day, ess, amount }. id : identifiant du nouvel abonnement. m : son premier mois. old : opération d'avant l'appli, l'abonnement commence au premier mois sans être pointé.
 */
export function subscribe(S, txs, { t, ref }, { amount, ...it }, { id, m, conso, old, cfg = {} }) {
  const o = oneOff(S, { t, ref }), named = t?.lib && !old ? [mark(t, 'lib')] : [], line = (from, x = {}) => ({ ...it, group: null, kind: 'line', dir: 'out', from, to: null, count: null, amounts: [{ from, amount }], order: Date.now(), ...x });
  // Notée à la main, ou reliée après coup : elle garde sa place, un remboursement peut s'y rapporter
  if (o && !(t && o.id === `b${t.id}`)) {
    const learn = t ? rule(t, cfg, { i: o.id }) : [];
    if (o.k === 'buy') return [{ doc: ['items', o.id], at: [], v: line(o.m, { acc: 'conso' }) }, buy(S, o.m, o.id, { ...without(o.e, 'lib', 'q'), n: it.name, c: it.cat, s: it.ess ?? null, sub: true }), ...named, ...learn];
    const real = C.amountAt(o.item, o.m, S.months[o.m]), own = S.months[o.m]?.amt?.[o.id], keep = o.d && !same(real, amount) ? real : undefined;
    return [{ doc: ['items', o.id], at: [], v: line(o.m, { order: o.item.order ?? Date.now() }), old: without(o.item, 'id') }, ...(keep !== own ? [put(S, o.m, ['amt', o.id], keep)] : []), ...(o.d?.lib ? [put(S, o.m, ['done', o.id, 'lib'])] : []), ...named, ...learn];
  }
  const from = o?.m ?? m, item = line(from, conso ? { acc: 'conso' } : {}), next = { ...S, items: [...S.items, { ...item, id }] }, out = [{ doc: ['items', id], at: [], v: item }];
  if (old) return [...out, ...classify(next, t, { id }, cfg)];
  // Les paiements suivants, déjà notés un par un au même montant, sont repris aussi : sinon ils compteraient en double
  const key = R.labelKey(t.n), taken = new Set([from]), later = [];
  if (o) for (const x of [...txs].sort((a, b) => a.d < b.d ? -1 : 1)) { const p = key && x.id !== t.id && x.c === t.c && R.labelKey(x.n) === key && same(x.a, t.a) && oneOff(S, { t: x }); if (p && p.id === `b${x.id}` && p.m > from && !taken.has(p.m)) { taken.add(p.m); later.push([x, p.m]); } }
  for (const [x, k] of [[t, from], ...later]) out.push(...attach(next, txs, x, { m: k, id }, { m: k, conso, cfg }).map(c => c.v?.lib && c.at[1] === id ? { ...c, v: without(c.v, 'lib') } : c), ...(x.lib ? [mark(x, 'lib')] : []));
  return out;
}

/** Ignorer : l'opération ne compte plus nulle part, même si elle était rattachée. L'habitude retenue pour ce nom ne change pas. */
export const ignore = (S, txs, t, cfg = {}) => [...(owners(S, t.id).length ? detach(S, txs, t, cfg).filter(c => c.at[0] !== 'rules' && !(c.at[1] === t.id && c.at[2] === 'l')) : []), mark(t, 'l', 'no')];
/** Remise dans la liste, elle n'est jamais pointée toute seule */
export const recall = t => [mark(t, 'l', 'a')];

/** Achat d'avant le premier mois : son nom et sa catégorie, sans changer aucun mois. cat ou lib absent : inchangé. */
export const retouch = (S, t, { cat, lib }, cfg = {}) => [...(cat ? classify(S, t, { cat }, cfg) : []), ...(lib == null ? [] : [mark(t, 'lib', lib || undefined)])];

/** Opération d'avant le premier mois : on note seulement son type. ok : choisi depuis que le dernier mois avant l'appli est à catégoriser à la main (voir past). Aucun mois ne change, mais l'appli reconnaîtra les suivantes. to absent : on efface. */
export function classify(S, t, to, cfg = {}) {
  const it = to?.id && S.items.find(i => i.id === to.id), learn = to?.cat ? { c: to.cat, n: R.niceName(t) } : it && it.kind !== 'savings' && it.id !== C.consoItem(S)?.id ? { i: it.id } : undefined;
  return [mark(t, 'k', to ? { ...(to.cat ? { c: to.cat } : { i: to.id }), ok: 1 } : undefined), ...(t.l === 'no' ? [mark(t, 'l')] : []), ...(learn || !to ? rule(t, cfg, learn) : [])];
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

/* ---------- Remboursements : lier une rentrée à la dépense qu'elle rembourse ---------- */
/** x et y sont des mouvements passés (V.past) : { d, a, name, acc, cat, tx, ref }. */
const canRb = x => !!x && x.acc !== 'both' && !['Épargne', 'Virement'].includes(x.cat) && !!(x.tx || x.ref);
/** Rentrée qui peut rembourser une dépense : ni le salaire, ni un virement avec l'épargne ou entre les comptes. props : propositions de rapproche.js */
export const isRefund = (S, x, props = []) => canRb(x) && x.a > 0 && !(x.ref?.k === 'done' && S.items.find(i => i.id === x.ref.id)?.kind !== 'line') && !(x.tx && (owners(S, x.tx.id).some(o => o.k === 'move' || (o.k === 'done' && (o.item.kind !== 'line' || o.d.pot))) || props.some(p => ['salary', 'move', 'save'].includes(p.kind) && p.txs.some(t => t.id === x.tx.id))));
export const isPaid = x => canRb(x) && x.a < 0 && x.st !== 'no';

/** Lie la rentrée x à la dépense y. m : mois de la rentrée si elle n'est encore pointée nulle part. old : rentrée d'avant l'appli, seul le lien est noté. */
export function refund(S, txs, x, y, { m, conso, old, cfg = {} }) {
  const rb = { ...(y.tx ? { t: y.tx.id } : { m: y.ref.m, [y.ref.k === 'buy' ? 'buy' : 'id']: y.ref.id }), n: y.name, a: Math.abs(y.a), d: y.d }, t = x.tx;
  if (!t) return [put(S, x.ref.m, ['done', x.ref.id, 'rb'], rb)];
  const unhide = t.l === 'no' ? [mark(t, 'l')] : [], o = owners(S, t.id)[0];
  if (o?.k === 'done') return [put(S, o.m, ['done', o.id, 'rb'], rb)];
  if (o?.k === 'back') return [back(S, o.m, o.id, rb, 'rb')];
  if (old) return [mark(t, 'rb', rb), ...unhide];
  if (conso) return [back(S, m, `b${t.id}`, { d: t.d, a: t.a, n: R.niceName(t), at: noon(t.d), tx: [t.id], rb }), ...unhide];
  return attach(S, txs, t, { cat: 'Rentrées' }, { m, conso, cfg }).map(c => c.at[0] === 'done' ? { ...c, v: { ...c.v, rb } } : c);
}
/** Défait le lien. Sur le compte courant, la rentrée reste pointée et redevient ordinaire. */
export function unlink(S, x) {
  if (!x.tx) return [put(S, x.ref.m, ['done', x.ref.id, 'rb'])];
  const o = owners(S, x.tx.id)[0];
  return o?.k === 'done' ? [put(S, o.m, ['done', o.id, 'rb'])] : o?.k === 'back' ? [back(S, o.m, o.id)] : [mark(x.tx, 'rb')];
}
/** L'autre côté du lien, le plus probable d'abord : le même nom, un montant qui colle, une date proche. x : la rentrée ou la dépense de départ. */
export function partners(S, list, x, props = []) {
  const paid = x.a < 0, left = y => C.r2(Math.abs(y.a) - (y.back ?? 0)), out = [];
  for (const y of list) {
    const [r, e] = paid ? [y, x] : [x, y]; if (y.id === x.id || !isRefund(S, r, props) || !isPaid(e) || (paid && r.rb) || !(left(e) > 0)) continue;
    // Un remboursement arrive après la dépense, à quelques jours près selon les banques
    const n = C.daysBetween(e.d, r.d); if (n < -5) continue;
    const s = (R.nameHit(`${e.name} ${e.tx?.n ?? ''}`, `${r.name} ${r.tx?.n ?? ''}`) ? 4 : 0) + (same(left(e), r.a) ? 3 : r.a < left(e) ? 1 : -1) - Math.min(3, Math.abs(n) / 20);
    out.push({ ...y, left: paid ? y.a : left(y), s });
  }
  return out.sort((a, b) => b.s - a.s || (a.d < b.d ? 1 : -1));
}
