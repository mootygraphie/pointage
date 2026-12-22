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

export function firstMonth(S, fallback) {
  const l = [...S.items.map(i => i.from), ...Object.keys(S.months)].sort();
  return l[0] ?? fallback;
}

export function monthLines(S, m) {
  const mo = S.months[m] ?? {};
  return S.items.filter(i => active(i, m)).map(i => {
    const done = mo.done?.[i.id] ?? null;
    const amount = i.kind === 'savings' && done ? r2(done.livret + done.tirelire) : amountAt(i, m, mo);
    return { item: i, amount, done, skip: !!mo.skip?.[i.id], nth: i.count > 1 ? idx(m) - idx(i.from) + 1 : 0 };
  });
}

const sum = l => r2(l.reduce((s, x) => s + x.amount, 0));

/** opening : solde juste avant le salaire. S'il n'est pas saisi, on reprend la fin estimée du mois précédent. */
export function view(S, m) {
  const first = firstMonth(S, m);
  let est = null, v;
  for (const k of idx(m) <= idx(first) ? [m] : range(first, m)) {
    const all = monthLines(S, k), lines = all.filter(l => !l.skip);
    const typed = S.months[k]?.opening ?? null;
    const opening = typed ?? est ?? 0;
    const ins = lines.filter(l => l.item.dir === 'in'), outs = lines.filter(l => l.item.dir !== 'in');
    const todo = outs.filter(l => !l.done), passed = outs.filter(l => l.done);
    v = {
      m: k, lines, skipped: all.filter(l => l.skip), ins, outs, todo, passed, opening,
      openingKind: typed != null ? 'typed' : est != null ? 'estimated' : 'missing',
      income: sum(ins), out: sum(outs), todoSum: sum(todo), passedSum: sum(passed),
      savings: sum(outs.filter(l => l.item.kind === 'savings')),
      balance: r2(opening + sum(ins.filter(l => l.done)) - sum(passed)),
      end: r2(opening + sum(ins) - sum(outs)),
    };
    // Sans aucun solde saisi jusque-là, on n'invente pas de report
    est = v.openingKind === 'missing' ? null : v.end;
  }
  return v;
}

export function savingsBalances(S) {
  let livret = S.config.livret ?? 0, tirelire = S.config.tirelire ?? 0;
  for (const mo of Object.values(S.months)) for (const i of S.items)
    if (i.kind === 'savings' && mo.done?.[i.id]) { livret += mo.done[i.id].livret; tirelire += mo.done[i.id].tirelire; }
  return { livret: r2(livret), tirelire: r2(tirelire) };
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
  const cats = {}, perMonth = []; let income = 0, out = 0, savings = 0;
  for (const m of months) {
    const byCat = {}; let tot = 0;
    for (const l of monthLines(S, m)) {
      if (l.skip || (doneOnly && !l.done)) continue;
      if (l.item.dir === 'in') { income += l.amount; continue; }
      const c = cats[l.item.cat] ??= { total: 0, items: {} };
      c.total += l.amount; c.items[l.item.name] = (c.items[l.item.name] ?? 0) + l.amount;
      byCat[l.item.cat] = (byCat[l.item.cat] ?? 0) + l.amount;
      out += l.amount; tot += l.amount;
      if (l.item.kind === 'savings') savings += l.amount;
    }
    perMonth.push({ m, total: r2(tot), byCat });
  }
  return { income: r2(income), out: r2(out), savings: r2(savings), perMonth,
    cats: Object.entries(cats).map(([name, c]) => ({ name, total: r2(c.total),
      items: Object.entries(c.items).map(([n, v]) => [n, r2(v)]).sort((a, b) => b[1] - a[1]) })).sort((a, b) => b.total - a.total) };
}

/* ---------- Compte consommation (CB) ---------- */
export const daysIn = m => new Date(+m.slice(0, 4), +m.slice(5), 0).getDate();
export const isoDay = (d = new Date()) => `${nowMonth(d)}-${String(d.getDate()).padStart(2, '0')}`;

/** Ligne mensuelle qui alimente le compte (« Compte dépenses ») */
export const consoItem = S => S.items.find(i => i.id === S.config.conso) ?? S.items.find(i => i.dir === 'out' && /^compte (d[ée]penses|conso)/i.test(i.name));

/** Achats du mois comparés au budget. Ils ne touchent pas au compte principal : le virement y est déjà compté. */
export function conso(S, m, today = isoDay()) {
  const l = monthLines(S, m).find(x => x.item.id === consoItem(S)?.id && !x.skip);
  const list = Object.entries(S.conso?.[m]?.e ?? {}).map(([id, e]) => ({ id, ...e })).sort((a, b) => a.d < b.d ? 1 : a.d > b.d ? -1 : b.at - a.at);
  const budget = l ? l.amount : null, spent = sum(list.map(e => ({ amount: e.a }))), cats = {};
  for (const e of list) cats[e.c] = r2((cats[e.c] ?? 0) + e.a);
  const now = today.slice(0, 7), days = m > now ? daysIn(m) : m === now ? daysIn(m) - +today.slice(8) + 1 : 0;
  const left = budget == null ? null : r2(budget - spent);
  return { list, budget, spent, left, days, perDay: left > 0 && days ? Math.floor(left / days * 100) / 100 : null,
    checked: sum(list.filter(e => e.ok).map(e => ({ amount: e.a }))),
    cats: Object.entries(cats).map(([name, total]) => ({ name, total })).sort((a, b) => b.total - a.total) };
}
export function consoRange(S, months) {
  const all = months.map(m => conso(S, m)), cats = {};
  for (const v of all) for (const c of v.cats) cats[c.name] = r2((cats[c.name] ?? 0) + c.total);
  return { spent: r2(all.reduce((s, v) => s + v.spent, 0)), budget: r2(all.reduce((s, v) => s + (v.budget ?? 0), 0)), cats: Object.entries(cats).map(([name, total]) => ({ name, total })).sort((a, b) => b.total - a.total) };
}
