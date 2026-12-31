// Calculs purs (sans affichage ni base de données). Un mois s'écrit "2026-12".
export const r2 = n => Math.round((n + Number.EPSILON) * 100) / 100;
export const idx = m => +m.slice(0, 4) * 12 + +m.slice(5, 7) - 1;
export const ymOf = i => `${Math.floor(i / 12)}-${String(i % 12 + 1).padStart(2, '0')}`;
export const add = (m, n) => ymOf(idx(m) + n);
export const nowMonth = (d = new Date()) => ymOf(d.getFullYear() * 12 + d.getMonth());
export const range = (a, b) => { const o = []; for (let i = idx(a); i <= idx(b); i++) o.push(ymOf(i)); return o; };

/** "1 234,56" ou "-12.5" -> nombre, sinon null */
export function parseAmount(s) {
  const t = String(s).replace(/[\s\u00a0\u202f€]/g, '').replace('−', '-').replace(',', '.');
  return /^-?(\d+\.?\d*|\.\d+)$/.test(t) ? r2(+t) : null;
}

export const active = (it, m) => {
  const k = idx(m) - idx(it.from);
  return k >= 0 && (!it.count || k < it.count) && !(it.to && m > it.to);
};

/** Montant en vigueur : exception du mois, sinon dernier montant connu à cette date */
export function amountAt(it, m, month) {
  if (month?.amt?.[it.id] != null) return month.amt[it.id];
  const a = [...it.amounts].sort((x, y) => x.from < y.from ? -1 : 1);
  let v = a[0]?.amount ?? 0;
  for (const x of a) if (x.from <= m) v = x.amount;
  return v;
}

/** L'appli commence en janvier 2027 : tout ce qui précède est ignoré, sans être effacé */
export const START = '2027-01';
const startOf = S => S.config?.start ?? START;
const monthsOf = S => Object.entries(S.months).filter(([m]) => m >= startOf(S)).map(([, mo]) => mo);

export function firstMonth(S, fallback) {
  const l = [...S.items.map(i => i.from), ...Object.keys(S.months)].sort();
  const f = l[0] ?? fallback, a = startOf(S);
  return f < a ? a : f;
}

/** Abonnement payé avec le compte conso : il compte dans le budget CB, jamais dans le compte courant */
export const isSub = i => i.acc === 'conso';

/** Libellé personnalisé (lib) d'une ligne pointée ou d'un achat, sinon son nom. Il ne vaut que pour cette fois. */
export const lineName = l => l.done?.lib || l.item.name;
export const buyName = e => e.lib || e.n || e.c;
/** Dans les totaux, une dépense qui revient garde un seul nom */
const totalName = l => l.item.count === 1 ? lineName(l) : l.item.name;

/* ---------- Remboursements ---------- */
/**
 * Une rentrée liée à une dépense n'est pas un gain : elle réduit cette dépense, dans le mois de la dépense. Les soldes, eux, suivent l'argent là où il arrive et le jour où il arrive.
 * Le lien (rb) est gardé avec la rentrée : months.done[id].rb, conso.r[id] pour l'argent reçu sur le compte conso, bankTx.rb avant le premier mois.
 * rb : { t } dépense connue de la banque | { m, id } ligne notée à la main | { m, buy } achat noté à la main ; avec n, a, d : son nom, son montant et sa date au moment du lien.
 * Rend { used, on, shift }. used : part de chaque rentrée qui rembourse, le surplus reste une rentrée. on : reçu pour chaque dépense. shift : argent passé d'un compte à l'autre par ce biais, à compter avec le virement vers Conso.
 * Clés « mois|ligne » pour le compte courant, « c|mois|achat » pour le compte conso.
 */
export function refunds(S) {
  const l = [], used = new Map(), on = new Map(), shift = {}, by = new Map(), it = new Map(S.items.map(i => [i.id, i]));
  for (const [m, mo] of Object.entries(S.months)) for (const [id, d] of Object.entries(mo.done ?? {})) if (d?.rb && it.get(id)?.dir === 'in') l.push({ k: `${m}|${id}`, a: amountAt(it.get(id), m, mo), at: d.at, rb: d.rb });
  for (const [m, x] of Object.entries(S.conso ?? {})) for (const [id, e] of Object.entries(x.r ?? {})) l.push({ k: `r|${m}|${id}`, a: e.a, at: e.at, rb: e.rb, cb: true });
  if (!l.length) return { used, on, shift };
  const cb = consoItem(S)?.id, line = (m, id) => { const i = it.get(id); return i && i.kind === 'line' && i.dir !== 'in' && !isSub(i) && id !== cb && active(i, m) ? { k: `${m}|${id}`, m, a: amountAt(i, m, S.months[m]) } : null; };
  const buy = (m, id) => { const e = S.conso[m].e[id]; return { k: `c|${m}|${id}`, m, a: e.a, cb: true }; }, add = (t, x) => x && (by.get(t) ?? by.set(t, []).get(t)).push(x);
  for (const [m, mo] of Object.entries(S.months)) for (const [id, d] of Object.entries(mo.done ?? {})) for (const t of d?.tx ?? []) add(t, line(m, id));
  for (const [m, x] of Object.entries(S.conso ?? {})) for (const [id, e] of Object.entries(x.e ?? {})) { add(`b|${id}`, buy(m, id)); for (const t of e.tx ?? []) add(t, buy(m, id)); }
  // Une dépense rattachée à rien, ou d'avant le premier mois : le lien vaut quand même. Une dépense supprimée ou dépointée : la rentrée redevient ordinaire.
  const to = rb => rb.t ? by.get(rb.t) ?? [{ k: `t|${rb.t}`, a: rb.a }] : rb.buy ? by.get(`b|${rb.buy}`) ?? [] : S.months[rb.m]?.done?.[rb.id] ? [line(rb.m, rb.id)].filter(Boolean) : [];
  for (const x of l.sort((a, b) => a.at - b.at || (a.k < b.k ? -1 : 1))) {
    let left = x.a;
    for (const t of to(x.rb)) {
      const u = r2(Math.min(left, Math.max(0, t.a - (on.get(t.k) ?? 0)))); if (!(u > 0)) continue;
      left = r2(left - u); on.set(t.k, r2((on.get(t.k) ?? 0) + u));
      if (t.m && !!t.cb !== !!x.cb) shift[t.m] = r2((shift[t.m] ?? 0) + (x.cb ? u : -u));
    }
    used.set(x.k, r2(x.a - left));
  }
  return { used, on, shift };
}
/** Montant qui compte dans les dépenses et les rentrées, remboursements déduits */
export const net = l => l.net ?? l.amount;

/** Lignes du compte courant. net : montant après remboursement, s'il y en a un ; back : ce qui a été remboursé. */
export function monthLines(S, m, rf = refunds(S)) {
  const mo = S.months[m] ?? {};
  return S.items.filter(i => active(i, m) && !isSub(i)).map(i => {
    const done = mo.done?.[i.id] ?? null;
    const amount = i.kind === 'savings' && done ? r2(done.livret + done.tirelire) : amountAt(i, m, mo);
    const back = done ? (i.dir === 'in' ? rf.used : rf.on).get(`${m}|${i.id}`) : 0;
    return { item: i, amount, done, ...(back && { back, net: r2(amount - back) }), skip: !!mo.skip?.[i.id], nth: i.count > 1 ? idx(m) - idx(i.from) + 1 : 0, ...(i.kind === 'salary' && { usual: amountAt(i, m, null) }) };
  });
}

/** Virements entre le compte courant et l'épargne faits en dehors du versement prévu : positif vers l'épargne, négatif quand l'argent en revient */
export const moved = (S, m) => r2(Object.values(S.months[m]?.moves ?? {}).reduce((s, x) => s + x.livret + x.tirelire, 0));

const sum = l => r2(l.reduce((s, x) => s + x.amount, 0));
const netSum = l => r2(l.reduce((s, x) => s + net(x), 0));

/** Part d'une ligne déjà visible dans le solde lu à la banque. Pointée à la main trop récemment, elle n'y est pas encore ; reconnue sans être pointée, elle y est déjà. */
const inBank = (L, m, l) => { const k = `${m}|${l.item.id}`; return l.done ? r2(l.amount - Math.min(l.amount, L.wait?.[k] ?? 0)) : Math.min(l.amount, L.seen?.[k] ?? 0); };
const way = l => l.item.dir === 'in' ? 1 : -1;
/** Seul le salaire se compte d'avance. Toute autre rentrée (prime, vente, remboursement) attend d'être là. */
export const awaited = l => l.item.dir === 'in' && l.item.kind !== 'salary';
/** Mois en cours avec le solde de la banque : la projection part de ce solde, celui qui est affiché, et n'ajoute que ce qui doit encore passer.
    gap : ce qui sépare end de « solde moins à passer », à dire à l'écran : [{ k, a }], de somme end - (bal - todoSum). */
function fromBank(S, v, first) {
  const L = S.live, m = v.m, prev = add(m, -1), flow = (l, f) => r2(l.reduce((s, x) => s + way(x) * f(x), 0));
  // Une rentrée hors salaire est dans ce solde ou n'est pas arrivée, même pointée à la main : elle n'ajoute rien
  const rest = flow(v.lines.filter(l => !awaited(l)), l => l.amount - inBank(L, m, l));
  // Dépenses du mois d'avant jamais passées, et paiements du mois d'après déjà sortis
  const late = prev < first ? 0 : flow(monthLines(S, prev).filter(l => !l.skip && l.item.dir !== 'in'), l => l.amount - inBank(L, prev, l));
  const early = flow(monthLines(S, add(m, 1)).filter(l => !l.skip), l => inBank(L, add(m, 1), l));
  const typed = v.openingKind === 'typed', gone = flow(v.lines, l => l.done ? inBank(L, m, l) : 0);
  const part = f => r2(v.lines.filter(l => !awaited(l)).reduce((s, l) => s + f(l), 0)), out = l => l.item.dir !== 'in';
  const gap = [['out', part(l => out(l) && !l.done ? inBank(L, m, l) : 0)], ['wait', -part(l => out(l) && l.done ? l.amount - inBank(L, m, l) : 0)], ['pay', part(l => out(l) ? 0 : l.amount - inBank(L, m, l))], ['late', late], ['early', -early]].filter(x => x[1]).map(([k, a]) => ({ k, a }));
  return { ...v, gap, balance: L.bal, end: r2(L.bal + rest + late - early), bank: { at: L.at }, ...(!typed && { openingKind: 'bank', opening: r2(L.bal - gone - early + moved(S, m)) }) };
}

/** opening : solde juste avant le salaire. S'il n'est pas saisi, on reprend la fin estimée du mois précédent.
    S.live, posé par l'appli quand la banque est reliée : { m, bal, at, seen, wait, pot } (voir rapproche.js) */
export function view(S, m) {
  const first = firstMonth(S, m), rf = refunds(S), cb = consoItem(S)?.id;
  let est = null, v;
  for (const k of idx(m) <= idx(first) ? [m] : range(first, m)) {
    const all = monthLines(S, k, rf), lines = all.filter(l => !l.skip);
    const typed = S.months[k]?.opening ?? null;
    const opening = typed ?? est ?? 0;
    const ins = lines.filter(l => l.item.dir === 'in'), outs = lines.filter(l => l.item.dir !== 'in');
    const todo = outs.filter(l => !l.done), passed = outs.filter(l => l.done);
    v = {
      m: k, lines, skipped: all.filter(l => l.skip), ins, outs, todo, passed, opening,
      openingKind: typed != null ? 'typed' : est != null ? 'estimated' : 'missing',
      income: sum(ins), out: sum(outs),
      // Hors remboursements : ce qui a vraiment été gagné et dépensé
      gain: netSum(ins), cost: r2(netSum(outs) + (outs.some(l => l.item.id === cb) ? rf.shift[k] ?? 0 : 0)), todoSum: sum(todo), passedSum: sum(passed),
      savings: sum(outs.filter(l => l.item.kind === 'savings')),
      balance: r2(opening + sum(ins.filter(l => l.done)) - sum(passed) - moved(S, k)),
      end: r2(opening + sum(ins.filter(l => l.done || !awaited(l))) - sum(outs) - moved(S, k)),
    };
    if (S.live?.m === k && S.live.bal != null) v = fromBank(S, v, first);
    // Sans aucun solde saisi jusque-là, on n'invente pas de report
    est = v.openingKind === 'missing' ? null : v.end;
  }
  return v;
}

export function savingsBalances(S) {
  let livret = S.config.livret ?? 0, tirelire = S.config.tirelire ?? 0;
  for (const [m, mo] of Object.entries(S.months).filter(([m]) => m >= startOf(S))) {
    for (const i of S.items) {
      const d = mo.done?.[i.id]; if (!d) continue;
      if (i.kind === 'savings') { livret += d.livret; tirelire += d.tirelire; }
      // Dépense ou rentrée ordinaire reconnue comme un virement avec l'épargne
      else if (d.pot) { const a = amountAt(i, m, mo) * (i.dir === 'in' ? -1 : 1); if (d.pot === 'livret') livret += a; else tirelire += a; }
    }
    for (const x of Object.values(mo.moves ?? {})) { livret += x.livret; tirelire += x.tirelire; }
  }
  // La banque connaît le vrai solde de la Tirelire
  const pot = S.live?.pot; return { livret: r2(livret), tirelire: r2(pot ? pot.bal + pot.wait : tirelire) };
}

/** Part du livret proposée pour un versement */
export function split(total, mode, b) {
  const clamp = x => r2(Math.min(total, Math.max(0, x))), t = b.livret + b.tirelire;
  if (mode === 'half') return clamp(total / 2);
  if (mode === 'livret') return total;
  if (mode === 'tirelire') return 0;
  if (mode === 'level') return clamp((total + b.tirelire - b.livret) / 2);
  return clamp(t > 0 ? total * b.livret / t : total / 2);
}

export function stats(S, months, doneOnly = false) {
  const cats = {}, perMonth = [], rf = refunds(S), cb = consoItem(S)?.id; let income = 0, out = 0, savings = 0, back = 0;
  for (const m of months) {
    const byCat = {}; let tot = 0;
    for (const l of monthLines(S, m, rf)) {
      if (l.skip || (doneOnly && !l.done)) continue;
      if (l.item.dir === 'in') { income += net(l); back += l.back ?? 0; continue; }
      const a = net(l) + (l.item.id === cb ? rf.shift[m] ?? 0 : 0); if (!a && l.amount) continue;
      const c = cats[l.item.cat] ??= { total: 0, items: {} };
      c.total += a; c.items[totalName(l)] = (c.items[totalName(l)] ?? 0) + a;
      byCat[l.item.cat] = (byCat[l.item.cat] ?? 0) + a;
      out += a; tot += a;
      if (l.item.kind === 'savings') savings += a;
    }
    perMonth.push({ m, total: r2(tot), byCat });
  }
  return { income: r2(income), back: r2(back), out: r2(out), savings: r2(savings), perMonth,
    cats: Object.entries(cats).map(([name, c]) => ({ name, total: r2(c.total),
      items: Object.entries(c.items).map(([n, v]) => [n, r2(v)]).sort((a, b) => b[1] - a[1]) })).sort((a, b) => b.total - a.total) };
}

/* ---------- Dépenses en excès ---------- */
/** Dépense ponctuelle du compte courant : rien ne la prévoyait. Une fois pointée, tout son montant est en excès. C'est une étiquette, elle ne change aucun total.
    plan : paiement prévu devenu unique (reporté d'un mois, dernière mensualité changée de compte). */
export const isExtra = i => i.kind === 'line' && i.dir !== 'in' && i.count === 1 && !isSub(i) && !i.plan;
export const inExcess = l => !!l.done && !!l.item && l.net !== 0 && (isExtra(l.item) || isGain(l));
/** Rentrée autre que le salaire : excès positif. L'argent repris sur l'épargne et les remboursements n'en sont pas. */
const isGain = l => l.item.kind === 'line' && l.item.dir === 'in' && !l.done.pot;
/** Part en excès d'une ligne : tout son montant, ou ce que le salaire dépasse de son montant habituel */
export const excess = l => inExcess(l) ? net(l) : l.done && l.usual != null ? r2(Math.max(0, l.amount - l.usual)) : 0;
/** dir : 'out' pour les dépenses par catégorie, 'in' pour les rentrées, toutes ensemble */
export function extras(S, months, dir = 'out') {
  const cats = new Map(), rf = refunds(S); let n = 0;
  for (const m of months) for (const l of monthLines(S, m, rf)) {
    const amount = excess(l), c = dir === 'in' ? 'Rentrées' : l.item.cat; if (l.skip || !amount || (l.item.dir === 'in') !== (dir === 'in')) continue;
    (cats.get(c) ?? cats.set(c, []).get(c)).push({ name: lineName(l), amount, m }); n++;
  }
  const out = [...cats].map(([name, items]) => ({ name, total: sum(items), items: items.sort((a, b) => b.amount - a.amount) })).sort((a, b) => b.total - a.total);
  return { n, total: r2(out.reduce((s, c) => s + c.total, 0)), cats: out };
}

/* ---------- Compte consommation (CB) ---------- */
export const daysIn = m => new Date(+m.slice(0, 4), +m.slice(5), 0).getDate();
export const isoDay = (d = new Date()) => `${nowMonth(d)}-${String(d.getDate()).padStart(2, '0')}`;

/** Ligne mensuelle qui alimente le compte (« Compte dépenses ») */
export const consoItem = S => S.items.find(i => i.id === S.config.conso) ?? S.items.find(i => i.dir === 'out' && !isSub(i) && /^compte (d[ée]penses|conso)/i.test(i.name));

/** Abonnements du compte conso. Pointer en crée l'achat, rangé sous l'identifiant de l'abonnement : done est cet achat. */
export function consoSubs(S, m) {
  const mo = S.months[m] ?? {}, e = S.conso?.[m]?.e ?? {};
  return S.items.filter(i => isSub(i) && active(i, m)).map(i => {
    const done = e[i.id] ?? null;
    return { item: i, amount: done ? done.a : amountAt(i, m, mo), done, skip: !done && !!mo.skip?.[i.id], nth: i.count > 1 ? idx(m) - idx(i.from) + 1 : 0 };
  });
}
/** Jour où une dépense est passée au mois m, ou null */
const paidOn = (S, it, m) => { if (isSub(it)) return S.conso?.[m]?.e?.[it.id]?.d ?? null; const d = S.months[m]?.done?.[it.id]; return d ? isoDay(new Date(d.at)) : null; };

/** Dernier mois à garder pour une dépense supprimée au mois m : un paiement déjà passé reste dans son mois. null : elle n'a jamais servi, elle peut disparaître. */
export function lastKept(S, it, m) {
  const paid = (isSub(it) ? Object.entries(S.conso ?? {}).filter(([, x]) => x.e?.[it.id]) : Object.entries(S.months).filter(([, x]) => x.done?.[it.id])).map(([k]) => k).sort().at(-1), before = add(m, -1), k = paid > before ? paid : before;
  return paid || k >= it.from ? k : null;
}

/** Achats du mois comparés au budget. Ils ne touchent pas au compte principal : le virement y est déjà compté. */
export function conso(S, m, today = isoDay()) {
  const rf = refunds(S), l = monthLines(S, m, rf).find(x => x.item.id === consoItem(S)?.id && !x.skip);
  const list = Object.entries(S.conso?.[m]?.e ?? {}).map(([id, e]) => { const b = rf.on.get(`c|${m}|${id}`); return { id, ...e, ...(b && { back: b, net: r2(e.a - b) }) }; }).sort((a, b) => a.d < b.d ? 1 : a.d > b.d ? -1 : b.at - a.at);
  // spent : sorti du compte ce mois-ci, moins ce qui y est revenu. real : ce que les achats du mois ont vraiment coûté.
  const refs = Object.entries(S.conso?.[m]?.r ?? {}).map(([id, e]) => ({ id, ...e })).sort((a, b) => a.d < b.d ? 1 : -1);
  const budget = l ? l.amount : null, spent = r2(list.reduce((s, e) => s + e.a, 0) - refs.reduce((s, e) => s + e.a, 0)), real = r2(list.reduce((s, e) => s + (e.net ?? e.a), 0)), cats = {};
  for (const e of list) if (e.net !== 0) cats[e.c] = r2((cats[e.c] ?? 0) + (e.net ?? e.a));
  const left = budget == null ? null : r2(budget - spent);
  const subs = consoSubs(S, m), due = sum(subs.filter(x => !x.done && !x.skip)), free = left == null ? null : r2(left - due);
  return { list, refs, budget, spent, real, left, subs, due, free,
    checked: sum(list.filter(e => e.ok).map(e => ({ amount: e.a }))),
    cats: Object.entries(cats).map(([name, total]) => ({ name, total })).sort((a, b) => b.total - a.total) };
}
/** La paie arrive entre le 25 et le 28 : on compte jusqu'au 27 */
export const PAYDAY = 27;
/** Ce qu'on peut dépenser par semaine jusqu'à la paie du mois m, aujourd'hui compris, d'après le vrai solde. due : abonnements prévus d'ici là, ou sans jour connu, mis de côté.
    Moins de 7 jours : tout ce qui reste. late : le 27 est passé, la paie se fait attendre. null : mois fini. */
export function weekly(S, bal, m, today = isoDay()) {
  if (today > `${m}-${daysIn(m)}`) return null;
  const end = `${m}-${PAYDAY}`, late = today > end, by = late ? today : end, days = late ? 0 : daysBetween(today, end) + 1;
  const due = sum(consoSubs(S, m).filter(x => !x.done && !x.skip && (habit(S, x.item, m)?.date ?? '') <= by)), free = Math.max(0, r2(bal - due));
  return { end, late, days, due, short: days < 7, sum: days < 7 ? free : Math.floor(r2(free / days * 7 * 100)) / 100 };
}
export function consoRange(S, months) {
  const all = months.map(m => conso(S, m)), cats = {};
  for (const v of all) for (const c of v.cats) cats[c.name] = r2((cats[c.name] ?? 0) + c.total);
  return { spent: r2(all.reduce((s, v) => s + v.real, 0)), budget: r2(all.reduce((s, v) => s + (v.budget ?? 0), 0)), cats: Object.entries(cats).map(([name, total]) => ({ name, total })).sort((a, b) => b.total - a.total) };
}

/* ---------- Défis : tout se déduit des données, rien n'est stocké à part l'objectif ---------- */
export const CALM = 10; // jours sans achat visés par mois
export const RANKS = [[0, 'Cadet'], [5, 'Pilote'], [12, 'Capitaine'], [24, 'Commandant'], [40, 'Amiral']];

/** Premier achat jamais noté : avant, l'absence d'achat ne prouve rien */
const firstBuy = S => Object.values(S.conso ?? {}).flatMap(x => Object.values(x.e ?? {}).filter(e => !e.sub).map(e => e.d)).filter(d => d >= startOf(S)).sort()[0] ?? null;

/** Jours écoulés du mois sans achat noté : { count, best } */
export function calmDays(S, m, today = isoDay()) {
  const f = firstBuy(S), days = new Set(buysBetween(S, `${m}-01`, `${m}-31`).map(e => e.d)); let count = 0, run = 0, best = 0;
  if (f) for (let i = 1; i <= daysIn(m); i++) {
    const d = `${m}-${String(i).padStart(2, '0')}`;
    if (d < f || d >= today) continue;
    if (days.has(d)) run = 0; else { count++; run++; best = Math.max(best, run); }
  }
  return { count, best };
}

/** state : 'done' (étoile gagnée), 'open' (en cours) ou 'lost' */
export function missions(S, m, today = isoDay()) {
  const past = m < today.slice(0, 7), out = [], c = conso(S, m, today), v = view(S, m);
  if (c.budget > 0) out.push({ id: 'budget', p: Math.min(1, c.spent / c.budget), left: c.left, budget: c.budget,
    state: c.left < 0 ? 'lost' : past ? (c.list.length ? 'done' : 'lost') : 'open' });
  const sv = v.lines.filter(l => l.item.kind === 'savings' && !(l.item.count === 1)), plan = r2(sv.reduce((s, l) => s + amountAt(l.item, m, null), 0));
  const put = sum(v.passed.filter(l => l.item.kind === 'savings'));
  if (plan > 0) out.push({ id: 'save', p: Math.min(1, put / plan), put, plan, state: put >= plan ? 'done' : past ? 'lost' : 'open' });
  const q = calmDays(S, m, today).count, rest = m > today.slice(0, 7) ? daysIn(m) : past ? 0 : daysIn(m) - +today.slice(8) + 1;
  out.push({ id: 'calm', p: Math.min(1, q / CALM), days: q, state: q >= CALM ? 'done' : q + rest < CALM ? 'lost' : 'open' });
  const known = v.openingKind !== 'missing', over = past || (v.outs.length > 0 && !v.todo.length && v.ins.every(l => l.done || awaited(l)));
  out.push({ id: 'plus', p: known && v.end >= 0 ? 1 : 0, end: v.end, known, state: over && known && v.end >= 0 ? 'done' : past ? 'lost' : 'open' });
  return out;
}

export function game(S, today = isoDay()) {
  const now = today.slice(0, 7), first = firstMonth(S, now), months = first <= now ? range(first, now) : [];
  let stars = 0, run = 0, streak = 0, bestStreak = 0, perfect = false, thrifty = false, calmRun = 0, saved = 0;
  for (const m of months) {
    const ms = missions(S, m, today), b = ms.find(x => x.id === 'budget'), done = ms.filter(x => x.state === 'done').length;
    stars += done; if (ms.length === 4 && done === 4) perfect = true;
    if (m < now) { if (b?.state === 'done') { run++; if (b.left >= b.budget * .2) thrifty = true; } else run = 0; bestStreak = Math.max(bestStreak, run); streak = run; }
    calmRun = Math.max(calmRun, calmDays(S, m, today).best);
  }
  for (const mo of monthsOf(S)) for (const i of S.items) if (i.kind === 'savings' && mo.done?.[i.id]) saved += mo.done[i.id].livret + mo.done[i.id].tirelire;
  stars += Object.keys(S.config.wheel ?? {}).filter(w => spin(S, w, today)?.state === 'done').length;
  const b = savingsBalances(S), total = r2(b.livret + b.tirelire), goal = S.config.goal ?? null, pct = goal?.amount > 0 ? Math.max(0, Math.min(1, total / goal.amount)) : 0;
  const k = RANKS.findLastIndex(r => stars >= r[0]);
  return { stars, streak, rank: RANKS[k][1], next: RANKS[k + 1] ?? null, from: RANKS[k][0], total, saved: r2(saved), goal, pct, eta: arrival(S, 0, today)?.month ?? null,
    badges: { liftoff: saved > 0, calm: calmRun >= 7, thrifty, streak: bestStreak >= 3, perfect, half: pct >= .5, thousand: saved >= 1000, arrived: pct >= 1 } };
}

/** Avance (+) ou retard (-) sur une dépense régulière du budget, abonnements à part ; seulement pour le mois en cours */
export function pace(S, m, today = isoDay()) {
  const c = conso(S, m, today); if (m !== today.slice(0, 7) || !(c.budget > 0)) return null;
  const subs = sum(c.subs.filter(x => !x.skip)), paid = sum(c.list.filter(e => e.sub).map(e => ({ amount: e.a })));
  return r2(Math.max(0, c.budget - subs) * +today.slice(8) / daysIn(m) - (c.spent - paid));
}

/* ---------- Habitudes : l'appli apprend les jours où les paiements passent ---------- */
const dateAt = (m, off) => isoDay(new Date(+m.slice(0, 4), +m.slice(5) - 1, 1 + off));
const toDate = d => new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8));
export const daysBetween = (a, b) => Math.round((toDate(b) - toDate(a)) / 864e5);

/** Date attendue d'un paiement au mois m : jour saisi à la main, sinon médiane des 6 derniers pointages.
    sure = au moins 3 mois observés, à 3 jours près. null tant que rien n'est connu. */
export function habit(S, it, m) {
  if (it.day) return { date: dateAt(m, Math.min(it.day, daysIn(m)) - 1), manual: true, sure: true, n: 0 };
  const offs = Object.keys(isSub(it) ? S.conso ?? {} : S.months).filter(k => k >= startOf(S) && k < m && paidOn(S, it, k)).sort().slice(-6)
    // Un pointage fait des semaines après coup n'apprend rien sur la vraie date
    .map(k => daysBetween(`${k}-01`, paidOn(S, it, k))).filter(o => o >= -15 && o <= 40).sort((a, b) => a - b);
  if (!offs.length) return null;
  const mid = offs[Math.floor((offs.length - 1) / 2)], off = mid >= 0 && mid < 31 ? Math.min(mid, daysIn(m) - 1) : mid;
  return { date: dateAt(m, off), manual: false, sure: offs.length >= 3 && offs.at(-1) - offs[0] <= 3, n: offs.length };
}

/** Paiements attendus dans les prochains jours, et ceux qui auraient déjà dû passer. need : la part du compte courant. */
export function upcoming(S, today = isoDay(), span = S.config.set?.span ?? 7) {
  const now = today.slice(0, 7), first = firstMonth(S, now), late = [], soon = [];
  for (const m of [now, add(now, 1)].filter(x => x >= first)) for (const l of [...monthLines(S, m), ...consoSubs(S, m)]) {
    if (l.done || l.skip || S.live?.seen?.[`${m}|${l.item.id}`] >= l.amount) continue;
    const h = habit(S, l.item, m); if (!h) continue;
    const n = daysBetween(today, h.date), e = { m, item: l.item, amount: l.amount, date: h.date, n, sure: h.sure };
    if (n < 0) late.push(e); else if (n <= span) soon.push(e);
  }
  const by = (a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.item.order - b.item.order;
  const out = l => l.filter(e => e.item.dir !== 'in'), v = now >= first ? view(S, now) : null;
  const all = [...out(late), ...out(soon)], need = sum(all.filter(e => !isSub(e.item))), payday = [...late, ...soon].some(e => e.item.kind === 'salary');
  return { late: late.sort(by), soon: soon.sort(by), total: sum(all), need, short: v && v.openingKind !== 'missing' && !payday && v.balance + (S.config.set?.od ?? 0) < need ? r2(need - v.balance - (S.config.set?.od ?? 0)) : 0 };
}

/** Lieux déjà notés -> dernière catégorie utilisée */
export function places(S) {
  const p = new Map();
  for (const e of Object.values(S.conso ?? {}).flatMap(x => Object.values(x.e ?? {})).sort((a, b) => a.at - b.at)) if (e.n && !e.sub && !e.q) p.set(e.n.toLowerCase(), { name: e.n, cat: e.c });
  return p;
}

/* ---------- Essentiel ou non ---------- */
/** « Crédits » s'appelle « Banque » depuis le 30/12/2026 : ce qui est enregistré sous l'ancien nom est lu sous le nouveau. x[k] = catégorie */
export const recat = (x, k = 'c') => x?.[k] === 'Crédits' ? { ...x, [k]: 'Banque' } : x;
/** Même chose pour chaque entrée de o[f] */
export const recatAll = (o, f) => o[f] ? { ...o, [f]: Object.fromEntries(Object.entries(o[f]).map(([id, x]) => [id, recat(x)])) } : o;
const NEEDS = new Set(['Logement', 'Vie courante', 'Voiture', 'Banque', 'Prévoyance', 'Courses', 'Essence', 'Santé']);
/** Choix fait à la main (flag), sinon déduit de la catégorie. Téléphone et internet comptent comme essentiels. */
export const isEssential = (name, cat, flag) => flag ?? (NEEDS.has(cat) || (cat === 'Abonnements' && /mobile|t[ée]l[ée]phone|forfait|\bbox\b|internet|fibre/i.test(name)));

/** Répartit les dépenses hors épargne. Le virement vers le compte conso est remplacé par le détail des achats CB. */
export function analysis(S, months, doneOnly = false, today = isoDay()) {
  const cb = consoItem(S)?.id, g = new Map(), places = new Map(), week = Array(7).fill(0); let ess = 0, non = 0, open = 0, buys = 0;
  const put = (key, name, cat, a, e, fixed) => {
    if (a <= 0) return; if (e) { ess += a; return; }
    non += a; const x = g.get(key) ?? g.set(key, { name, cat, fixed, n: 0, total: 0 }).get(key); x.n++; x.total = r2(x.total + a);
  };
  for (const m of months) {
    for (const l of monthLines(S, m)) {
      if (l.skip || l.item.dir === 'in' || l.item.kind === 'savings' || (doneOnly && !l.done)) continue;
      if (l.item.id === cb) { open += Math.max(0, l.amount - conso(S, m, today).spent); continue; }
      put(l.item.id, totalName(l), l.item.cat, net(l), isEssential(l.item.name, l.item.cat, l.item.ess), true);
    }
    for (const e of conso(S, m, today).list) {
      const name = buyName(e), a = e.net ?? e.a; put(`cb:${name.toLowerCase()}|${e.c}`, name, e.c, a, isEssential(e.n || e.c, e.c, e.s), !!e.sub);
      if (e.sub) continue;
      buys++; week[toDate(e.d).getDay()] += a;
      if (e.n) { const p = places.get(e.n.toLowerCase()) ?? places.set(e.n.toLowerCase(), { name: e.n, n: 0, total: 0 }).get(e.n.toLowerCase()); p.n++; p.total = r2(p.total + a); }
    }
  }
  const last = months.at(-1), subs = last ? [...monthLines(S, last), ...consoSubs(S, last)].filter(l => !l.skip && l.item.dir !== 'in' && l.item.kind !== 'savings' && !l.item.count && l.item.id !== cb && !isEssential(l.item.name, l.item.cat, l.item.ess)) : [];
  const list = [...g.values()].sort((a, b) => b.total - a.total), cats = {}; for (const x of list) cats[x.cat] = r2((cats[x.cat] ?? 0) + x.total);
  return { ess: r2(ess), non: r2(non), open: r2(open), total: r2(ess + non), list, monthly: sum(subs), subs: subs.length,
    top: Object.entries(cats).sort((a, b) => b[1] - a[1])[0] ?? null, place: [...places.values()].filter(p => p.n >= 3).sort((a, b) => b.total - a.total)[0] ?? null,
    day: buys >= 10 ? week.indexOf(Math.max(...week)) : null };
}

/* ---------- Santé du mois : la carte d'humeur (fin de mois) et le bouton central (solde actuel) ---------- */
/** state : 'unknown' (solde de départ absent), 'good', 'warn' ou 'bad'. why : première raison, la plus grave. */
/** Seuils du bouton : vert à partir de green, rouge sous red, orange entre les deux */
export function limits(S, income) { const c = S.config.set ?? {}, od = c.od ?? 0, red = (c.red ?? -od) || 0; return { od, red, green: Math.max(red, c.green ?? Math.round(income * .03)), early: c.early !== false }; }
/** Marge de 0 à 1 : 0 au seuil rouge, un tiers au seuil vert. En rouge, profondeur du dépassement. */
export function margin(h, l) {
  const k = x => Math.max(0, Math.min(1, x));
  if (h.state === 'unknown') return 0; if (h.end < l.red) return k((l.red - h.end) / 400);
  return h.end < l.green ? k((h.end - l.red) / (l.green - l.red)) / 3 : k(1 / 3 + (h.end - l.green) / 600);
}
/** Bouton central : le solde actuel du compte courant, sans rien prévoir. bal : solde lu à la banque, sinon celui de l'appli */
export function current(S, m, bal = null) {
  const v = view(S, m), lim = limits(S, v.income), end = bal ?? v.balance;
  return { state: bal == null && v.openingKind === 'missing' ? 'unknown' : end < lim.red ? 'bad' : end < lim.green ? 'warn' : 'good', end, lim };
}
export function health(S, m, today = isoDay()) {
  const v = view(S, m), c = conso(S, m, today), over = Math.max(0, -(c.left ?? 0)), end = r2(v.end - over);
  if (v.openingKind === 'missing') return { state: 'unknown', end, over, why: 'opening' };
  const lim = limits(S, v.income);
  if (end < lim.red) return { state: 'bad', end, over, why: end < 0 ? 'end' : 'low', lim };
  const now = m === today.slice(0, 7), short = now ? upcoming(S, today).short : 0, p = now ? pace(S, m, today) : null;
  if (lim.early && short > 0) return { state: 'warn', end, over, why: 'short', amount: short };
  if (lim.early && over > 0) return { state: 'warn', end, over, why: 'over', amount: over };
  if (lim.early && p != null && p < -c.budget * .1) return { state: 'warn', end, over, why: 'pace', amount: -p };
  if (end < lim.green) return { state: 'warn', end, over, why: end < 0 ? 'end' : 'thin', lim };
  return { state: 'good', end, over, why: null, lim };
}

/** Avancement d'une section, en montant. full : tout est passé. over : dépenses en excès déjà passées ; comparé au seul prévu, pct peut alors dépasser 100. null si rien n'était prévu. */
/** Une catégorie sans aucune dépense prévue n'est jamais finie (free) : elle reste ouverte aux suivantes */
export function progress(lines) {
  const n = lines.length, k = lines.filter(l => l.done).length, tot = netSum(lines), ok = netSum(lines.filter(l => l.done));
  const over = r2(lines.reduce((s, l) => s + excess(l), 0)), base = r2(tot - over), all = n > 0 && k === n, free = all && lines.every(l => l.item && isExtra(l.item)), full = all && !free, p = base > 0 ? Math.floor(r2(ok / base * 100)) : null;
  return { n, k, tot, ok, over, full, free, left: r2(tot - ok), pct: free ? null : over ? p && full ? Math.max(101, p) : p : full ? 100 : Math.min(99, Math.floor(tot > 0 ? ok / tot * 100 : n ? k / n * 100 : 0)) };
}

/** Mois d'arrivée à l'objectif si on verse extra de plus chaque mois. null sans objectif, sans versement ou au-delà de 50 ans. */
export function arrival(S, extra = 0, today = isoDay()) {
  const goal = S.config.goal, b = savingsBalances(S), total = b.livret + b.tirelire, now = today.slice(0, 7), first = firstMonth(S, now), ref = now < first ? first : now;
  const plan = r2(S.items.filter(i => i.kind === 'savings' && !i.count && active(i, ref)).reduce((s, i) => s + amountAt(i, ref, null), 0) + extra);
  if (!goal || total >= goal.amount || !(plan > 0)) return null;
  const n = Math.ceil(r2(goal.amount - total) / plan); if (n > 600) return null;
  // Versement du mois déjà fait : le prochain est le mois suivant
  const paid = monthLines(S, ref).some(l => l.item.kind === 'savings' && l.done);
  return { n, plan, month: add(ref, n - (paid ? 0 : 1)) };
}

/* ---------- Et si… : ce qu'on pourrait réduire ---------- */
/** Dépenses non essentielles ramenées au mois : fixes en cours, et achats CB des 90 derniers jours par catégorie */
export function levers(S, today = isoDay()) {
  const now = today.slice(0, 7), first = firstMonth(S, now), ref = now < first ? first : now, cb = consoItem(S)?.id, out = [], cats = {};
  for (const l of [...monthLines(S, ref), ...consoSubs(S, ref)]) if (!l.skip && l.item.kind === 'line' && l.item.dir !== 'in' && !l.item.count && l.item.id !== cb && !isEssential(l.item.name, l.item.cat, l.item.ess)) out.push({ key: l.item.id, name: l.item.name, cat: l.item.cat, amount: l.amount, fixed: true });
  const f = firstBuy(S);
  if (f && f <= today) {
    const from = addDays(today, -89) > f ? addDays(today, -89) : f, span = Math.max(30, daysBetween(from, today) + 1);
    for (const e of buysBetween(S, from, today)) if (!isEssential(e.n || e.c, e.c, e.s)) cats[e.c] = (cats[e.c] ?? 0) + e.a;
    for (const [c, a] of Object.entries(cats)) out.push({ key: `cb:${c}`, name: c, cat: c, amount: Math.round(a / span * 30.44), fixed: false });
  }
  return out.filter(x => x.amount > 0).sort((a, b) => b.amount - a.amount);
}

/* ---------- Semaines : roue des défis et bilan ---------- */
export const addDays = (d, n) => isoDay(new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8) + n));
export const monday = (d = isoDay()) => addDays(d, -((toDate(d).getDay() + 6) % 7));
/** Achats choisis : un abonnement qui passe tout seul ne casse ni un défi ni un jour sans achat */
// Un achat peut être compté le mois d'avant ou d'après sa date
const buysBetween = (S, a, b) => range(add(a.slice(0, 7), -1), add(b.slice(0, 7), 1)).flatMap(m => Object.values(S.conso?.[m]?.e ?? {})).filter(e => !e.sub && e.d >= a && e.d <= b);
/** Jours finis de la semaine sans achat noté */
const quiet = (S, mon, today) => { const f = firstBuy(S), days = new Set(buysBetween(S, mon, addDays(mon, 6)).map(e => e.d)); let n = 0; if (f) for (let i = 0; i < 7; i++) { const d = addDays(mon, i); if (d >= f && d < today && !days.has(d)) n++; } return n; };

/** Les 6 cases de la semaine, adaptées aux dépenses des 60 derniers jours */
export function wheelPool(S, today = isoDay()) {
  const non = {}; for (const e of buysBetween(S, addDays(today, -60), today)) if (!isEssential(e.n || e.c, e.c, e.s)) non[e.c] = (non[e.c] ?? 0) + e.a;
  const top = [...Object.keys(non).sort((a, b) => non[b] - non[a]), 'Restos', 'Shopping', 'Loisirs'].filter((c, i, l) => l.indexOf(c) === i).slice(0, 2);
  const m = today.slice(0, 7), v = conso(S, m, today).budget, cap = v > 0 ? Math.max(5, Math.floor(v * 7 / daysIn(m) * .8 / 5) * 5) : null;
  return [{ k: `zero:${top[0]}` }, { k: 'calm' }, { k: 'home' }, { k: `zero:${top[1]}` }, cap ? { k: 'cap', v: cap } : { k: 'list' }, { k: 'save' }];
}
/** État d'un défi tiré. Les défis « à la main » (home, list, save) se valident d'un bouton ; les autres se jugent sur les achats notés. */
export function spin(S, mon, today = isoDay(), w = S.config.wheel?.[mon]) {
  if (!w) return null;
  const end = addDays(mon, 6), over = today > end, bs = buysBetween(S, mon, end), f = firstBuy(S), used = !!f && f <= end, [k, cat] = w.k.split(':');
  const r = (state, p, x = {}) => ({ ...w, kind: k, cat, end, state, p: Math.max(0, Math.min(1, p)), ...x }), gone = Math.min(7, Math.max(0, daysBetween(mon, today))) / 7;
  if (k === 'zero') return bs.some(e => e.c === cat) ? r('lost', gone) : r(over ? (used ? 'done' : 'lost') : 'open', gone);
  if (k === 'cap') { const s = r2(bs.reduce((t, e) => t + e.a, 0)); return r(s > w.v ? 'lost' : over ? (used ? 'done' : 'lost') : 'open', s / w.v, { spent: s }); }
  if (k === 'calm') { const n = quiet(S, mon, today), left = over ? 0 : 7 - Math.max(0, daysBetween(mon, today)); return r(n >= 3 ? 'done' : n + left < 3 ? 'lost' : 'open', n / 3, { days: n }); }
  return r(w.ok ? 'done' : over ? 'lost' : 'open', w.ok ? 1 : 0, { manual: true });
}
/** Cases encore gagnables : on ne tire jamais un défi déjà perdu */
export const winnable = (S, pool, today = isoDay()) => pool.map((w, i) => [w, i]).filter(([w]) => spin(S, monday(today), today, w).state === 'open').map(x => x[1]);

/** Bilan d'une semaine : celle qui finit ce dimanche, sinon la précédente. null avant la première semaine. */
export function recap(S, today = isoDay()) {
  const m0 = monday(today), mon = toDate(today).getDay() === 0 ? m0 : addDays(m0, -7), end = addDays(mon, 6), start = `${startOf(S)}-01`; if (end < start) return null;
  const from = mon < start ? start : mon, bs = buysBetween(S, from, end), prev = addDays(mon, -7), eve = addDays(end, 1);
  const ticked = monthsOf(S).flatMap(mo => Object.entries(mo.done ?? {})).filter(([, d]) => { const x = isoDay(new Date(d.at)); return x >= from && x <= end; });
  const days = {}; for (let i = 0; i < 7; i++) { const d = addDays(mon, i), m = d.slice(0, 7); if (d >= start) days[m] = (days[m] ?? 0) + 1; }
  const budget = Object.entries(days).reduce((s, [m, n]) => { const b = conso(S, m, today).budget; return b == null || s == null ? null : s + b / daysIn(m) * n; }, 0);
  const spent = r2(bs.reduce((s, e) => s + e.a, 0)), top = [...bs].sort((a, b) => b.a - a.a)[0] ?? null;
  return { mon, end, any: bs.length + ticked.length > 0, calm: quiet(S, mon, eve), calmPrev: prev >= start ? quiet(S, prev, mon) : null, buys: bs.length, spent, budget: budget == null ? null : r2(budget),
    non: r2(bs.filter(e => !isEssential(e.n || e.c, e.c, e.s)).reduce((s, e) => s + e.a, 0)), top: top && { name: buyName(top), a: top.a, ess: isEssential(top.n || top.c, top.c, top.s) },
    ticked: new Set(ticked.map(x => x[0])).size, saved: r2(ticked.reduce((s, [, d]) => s + (d.livret ?? 0) + (d.tirelire ?? 0), 0)), next: upcoming(S, today, 7).soon };
}

/** Paiements à dater dans l'agenda : prochain passage, et mensualités restantes. undated : ceux dont le jour est inconnu. */
export function reminders(S, today = isoDay()) {
  const now = today.slice(0, 7), first = firstMonth(S, now), from = now < first ? first : now, g = new Map(), undated = new Set();
  for (const i of S.items) {
    if (i.dir === 'in' || (i.to && i.to < from)) continue;
    const m = [from, add(from, 1), i.from].filter(x => x >= from && active(i, x)).sort().find(x => { const h = habit(S, i, x); return !h || (h.date >= today && !paidOn(S, i, x) && !S.months[x]?.skip?.[i.id]); });
    if (!m) continue;
    const h = habit(S, i, m), name = i.group || i.name; if (!h) { undated.add(name); continue; }
    const last = i.count ? add(i.from, i.count - 1) : i.to, count = last ? idx(last) - idx(m) + 1 : null, k = `${name}|${h.date}|${count}`;
    const x = g.get(k) ?? g.set(k, { id: i.group ? `g-${i.group}` : i.id, name, date: h.date, amount: 0, count }).get(k); x.amount = r2(x.amount + amountAt(i, m, S.months[m]));
  }
  return { list: [...g.values()].sort((a, b) => a.date < b.date ? -1 : 1), undated: [...undated] };
}

/* ---------- Station spatiale : un module par palier d'épargne versée ---------- */
export const LEVELS = [[0, 'Capsule'], [100, 'Réacteur allumé'], [200, 'Ailerons'], [300, 'Hublot'], [450, 'Antenne'], [600, 'Nez renforcé'], [800, 'Boosters'], [1000, 'Panneaux solaires'], [1200, 'Feux de position'], [1450, 'Peinture galactique'],
  [1700, 'Triple réacteur'], [1950, 'Bouclier thermique'], [2250, 'Premier drone compagnon'], [2550, 'Serre et 2e drone'], [2900, 'Moteurs ioniques et 3e drone'], [3250, 'Doubles boosters et 4e drone'], [3650, 'Observatoire'], [4050, 'Soute'], [4500, 'Ailes delta'], [5000, 'Anneau de vie et propulsion plasma']];
/** Palier de la fusée selon l'épargne réelle : k de 0 à 19, prochain palier et avancement vers lui */
export function level(total) { const t = Math.max(0, total), k = LEVELS.filter(l => t >= l[0]).length - 1, next = LEVELS[k + 1] ?? null, from = LEVELS[k][0]; return { k, next, p: next ? (t - from) / (next[0] - from) : 1 }; }
