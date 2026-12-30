// Mouvements des deux comptes, passés et à venir. Calculs purs : rien n'est écrit ici.
import * as C from './calc.js';
import * as R from './rapproche.js';

const SHOWN = ['courant', 'conso'];
const near = (a, b, tol) => Math.abs(a - b) <= tol;
const at = x => C.isoDay(new Date(x.at));

/** Paiements déjà faits que la banque n'a pas encore enregistrés, en positif. Pas les prélèvements annoncés pour plus tard. Lecture ratée : 0, la liste daterait d'une lecture plus ancienne que le solde. */
export const pending = (st, a) => C.r2(-waiting(st, a).reduce((s, t) => s + t.a, 0));
function waiting(st, a) {
  if (st.state !== 'ok') return [];
  const day = C.isoDay(new Date(a.balAt ?? st.lastOk));
  return (st.next ?? []).filter(t => t.c === a.id && t.a < 0 && (t.p || t.d <= day));
}
const KIND = { CLBD: 'Solde comptable', OTHR: 'Solde instantané', XPCD: 'Solde instantané', ITBD: 'Solde du jour', VALU: 'Solde en valeur', CLAV: 'Solde disponible', ITAV: 'Solde disponible' }, SKIP = ['PRCD', 'OPBD', 'OPAV', 'FWAV'];
/** Montants possibles pour un compte, d'après tout ce que sa banque envoie : [{ key, bal, wait, text }], sans doublon. key vaut d'une lecture à l'autre.
    Chaque solde est proposé tel quel, moins les paiements en attente (w), et avec les opérations enregistrées depuis sa date (s). */
export function options(st, a, txs = []) {
  const w = pending(st, a), out = [];
  for (const b of (a.all ?? []).filter(b => !SKIP.includes(b.k))) {
    const s = b.d ? C.r2(txs.filter(t => t.c === a.id && t.b > b.d).reduce((x, t) => x + t.a, 0)) : 0;
    for (const [on, plus] of [[0, 0], [1, 0], [0, 1], [1, 1]]) if ((!on || w) && (!plus || s)) out.push({ key: `${b.k}|${b.n}|${on}${plus}`, bal: C.r2(b.v - on * w + plus * s), wait: on * w,
      text: `${KIND[b.k] ?? (b.n || 'Autre solde')}${plus ? ', opérations récentes comprises' : ''}${on ? ', paiements en attente déduits' : ''}` });
  }
  return out;
}
/** Solde à montrer : { bal, wait, text }. pick : le montant désigné par l'utilisateur, tant que la banque fournit encore ce solde. Un paiement en attente enregistré depuis ne change pas ce choix.
    Sinon le solde instantané, moins les paiements en attente chez Banque Populaire ; celui de Boursorama peut déjà les compter. */
export function shown(k, st, a, pick, txs) {
  if (pick) { const [t, n, f] = pick.split('|'), l = options(st, a, txs).filter(o => o.key.startsWith(`${t}|${n}|`)), ok = o => [0, 1].every(i => +o.key.at(i - 2) <= +f[i]), hit = l.filter(ok).at(-1); if (hit) return { bal: hit.bal, wait: hit.wait, text: hit.text, picked: true }; }
  const wait = k === 'bp' && a.now != null ? pending(st, a) : 0, b = a.now ?? a.bal ?? null;
  return { bal: b == null ? null : C.r2(b - wait), wait, text: `${a.now != null ? 'Solde instantané' : 'Solde comptable'}${wait ? ', paiements en attente déduits' : ''}` };
}

/** Compte de la banque qui tient ce rôle : { bank, id, bal, seen } ou null. bal : solde instantané s'il est connu ; book est alors le solde comptable. seen : heure de lecture de ce solde */
export function account(bank, role, want, { picks = {}, txs = [] } = {}) {
  const look = (k, st, a) => { const x = shown(k, st, a, picks[a.id], txs); return { bal: x.bal, ...((x.picked || a.now != null) && { book: a.bal ?? null, wait: x.wait }) }; };
  const l = Object.entries(bank).filter(([, st]) => st.state !== 'off').flatMap(([k, st]) => (st.accounts ?? []).filter(a => role[a.id] === want).map(a => ({ bank: k, id: a.id, ...look(k, st, a), seen: a.balAt ?? st.lastOk ?? null })));
  return l.find(a => a.bal != null) ?? l[0] ?? null;
}

/** Ce qu'il faut à R.live pour partir du solde affiché sur le compte courant : { txs, seenBal }.
    Un paiement en attente déjà déduit de ce solde est traité comme une opération passée : prévu, il n'est pas retiré une deuxième fois ; imprévu, il baisse la fin de mois. */
export function projection(bank, role, txs, picks = {}) {
  const seenBal = {}, had = new Set(txs.map(t => t.id)), more = [];
  for (const [k, st] of Object.entries(bank)) if (st.state !== 'off') for (const a of st.accounts ?? []) if (role[a.id] === 'courant') {
    const x = shown(k, st, a, picks[a.id], txs); if (x.bal == null) continue;
    seenBal[a.id] = x.bal; if (x.wait) more.push(...waiting(st, a).filter(t => !had.has(t.id)));
  }
  return { txs: more.length ? [...txs, ...more] : txs, seenBal };
}

/** Ce que chaque opération reliée a pointé : id d'opération -> { name, cat, ref, lib }. ref : la ligne ou l'achat qu'elle est seule à pointer, et qui porte donc le même libellé. */
function links(S) {
  const by = new Map(S.items.map(i => [i.id, i])), out = new Map(), rf = C.refunds(S), net = (m, i, mo) => { const u = i.dir === 'in' && rf.used.get(`${m}|${i.id}`), b = i.dir !== 'in' && rf.on.get(`${m}|${i.id}`); return u || b ? { net: C.r2(C.amountAt(i, m, mo) - (u || b)) } : {}; };
  for (const [m, mo] of Object.entries(S.months)) for (const [id, d] of Object.entries(mo.done ?? {})) for (const t of d?.tx ?? []) if (by.has(id)) {
    const alone = d.tx.length === 1 && !out.has(t);
    out.set(t, { name: by.get(id).name, cat: by.get(id).dir === 'in' ? 'Rentrées' : by.get(id).cat, rb: d.rb, extra: C.inExcess({ item: by.get(id), done: d, ...net(m, by.get(id), mo) }), ...(alone && { ref: { k: 'done', m, id }, lib: d.lib }) });
  }
  for (const mo of Object.values(S.months)) for (const [t, x] of Object.entries(mo.moves ?? {})) out.set(t, { name: R.moveName(x), cat: 'Épargne' });
  for (const [m, x] of Object.entries(S.conso ?? {})) for (const [id, e] of Object.entries(x.e ?? {})) for (const t of e.tx ?? []) out.set(t, { name: e.n || e.c, cat: e.c, type: e.sub ? e.n : e.c, ref: { k: 'buy', m, id }, lib: e.lib });
  for (const [m, x] of Object.entries(S.conso ?? {})) for (const e of Object.values(x.r ?? {})) for (const t of e.tx ?? []) out.set(t, { name: e.n, cat: 'Rentrées', rb: e.rb });
  return out;
}

/** Relie entre eux, pour l'affichage, les remboursements et leurs dépenses */
function pairUp(S, list) {
  const tx = new Map(list.filter(x => x.tx).map(x => [x.tx.id, x])), ref = new Map(list.filter(x => x.ref).map(x => [x.ref.k === 'buy' ? x.ref.id : `${x.ref.m}|${x.ref.id}`, x]));
  for (const x of list) {
    const r = x.rb; if (!r || !(r.t || (r.buy ? Object.values(S.conso ?? {}).some(c => c.e?.[r.buy]) : S.months[r.m]?.done?.[r.id]))) { delete x.rb; continue; }
    const y = r.t ? tx.get(r.t) : ref.get(r.buy ?? `${r.m}|${r.id}`); x.rb = { n: y?.name ?? r.n, a: y ? Math.abs(y.a) : r.a, d: y?.d ?? r.d, id: y?.id ?? null };
    if (y) { y.backs = [...(y.backs ?? []), x]; y.back = Math.min(Math.abs(y.a), C.r2((y.back ?? 0) + x.a)); }
  }
  return list;
}

/**
 * Mouvements passés, le plus récent d'abord : [{ id, d, a, acc, name, cat, st, lib, base, tx, ref }].
 * name : le libellé personnalisé (lib) s'il y en a un, sinon base. tx : l'opération de la banque ; ref : la ligne ou l'achat qui porte aussi le libellé.
 * rb : dépense que cette rentrée rembourse { n, a, d, id }, id étant son mouvement s'il est dans la liste ; back : reçu pour cette dépense, backs : les rentrées qui la remboursent.
 * ask : dépense du compte conso dont la catégorie reste à choisir ; hint : { cat, to }, celle que l'appli propose, d'après un choix d'avant ou le nom. Le dernier mois avant l'appli se catégorise entièrement à la main : un choix d'avant (k sans ok) n'y est qu'une proposition.
 * known : rattaché à un type ; type : ce type en clair. extra : en excès, dépense ponctuelle ou rentrée hors salaire. acc : courant | conso | both (virement de l'un à l'autre, compté une fois) ; st : ok | todo (à vérifier) | no (ignoré) | old (avant l'appli) | hand (noté à la main, pas encore vu à la banque).
 */
export function past(S, txs, { bank, chosen, rules = {} }, props = [], today = C.isoDay()) {
  const role = R.roles(bank, chosen), all = R.followed(txs, role), pair = R.pairs(all, role), link = links(S), todo = new Map(), out = [], first = C.firstMonth(S, today.slice(0, 7));
  for (const p of props) for (const t of p.txs) todo.set(t.id, p);
  // Avant l'appli : le type choisi à la main (k), sinon celui retenu pour ce nom
  const kept = t => { const r = rules[R.labelKey(t.n)]; return r?.i || r?.c ? r : null; };
  const named = (lib, base) => ({ name: lib || base, base, lib: lib || '' });
  for (const t of all) {
    if (!SHOWN.includes(role[t.c]) || t.d > today) continue;
    const o = pair.get(t.id), inner = o && SHOWN.includes(role[o.c]); if (inner && role[t.c] === 'conso') continue;
    const l = link.get(t.id), p = todo.get(t.id), old = !l && !p && t.l !== 'no' && t.d.slice(0, 7) < first, mine = old && t.a < 0 && role[t.c] === 'conso' && !inner && C.add(t.d.slice(0, 7), 1) === first, was = old ? t.k ?? kept(t) : null, k = mine && !t.k?.ok ? null : was, it = k?.i && S.items.find(i => i.id === k.i), type = it ? { name: it.name, cat: it.dir === 'in' ? 'Rentrées' : it.cat } : k?.c ? { cat: k.c } : null;
    const ask = (mine && !k) || !!(l?.ref?.k === 'buy' && S.conso[l.ref.m].e[l.ref.id].q), hi = ask && was?.i ? S.items.find(i => i.id === was.i) : null, hc = !ask ? null : was?.c ?? R.guessCat(t, S, rules).c;
    const hint = hi ? { cat: hi.cat, name: hi.name, to: { id: hi.id } } : hc && (hc !== 'Autre' || was?.c) ? { cat: hc, name: hc, to: { cat: hc } } : null;
    out.push({ id: t.id, d: t.d, a: t.a, ...(ask && { ask, hint }), acc: inner ? 'both' : role[t.c], ...named(t.lib || l?.lib, l?.name ?? type?.name ?? (p?.name || R.niceName(t))), tx: t, ref: l?.ref ?? null, known: !ask && !!(l || type), type: l?.type ?? type?.name ?? type?.cat ?? null, cat: ask ? 'Autre' : l?.cat ?? type?.cat ?? (p?.kind === 'move' ? 'Épargne' : inner ? 'Virement' : p?.c ?? p?.e?.c ?? S.items.find(i => i.id === (p?.item?.id ?? p?.ids?.[0]))?.cat ?? (t.a > 0 ? 'Rentrées' : R.guessCat(t, S, rules).c)),
      rb: l ? l.rb : t.l === 'no' ? null : t.rb, st: l ? 'ok' : t.l === 'no' ? 'no' : p ? 'todo' : inner && link.has(o.id) ? 'ok' : old ? 'old' : 'ok', extra: !!l?.extra });
  }
  // Pointé ou noté dans l'appli, sans opération connue. S'il y a déjà une proposition pour le relier, on ne le montre pas deux fois.
  const wait = new Set(props.filter(p => ['link', 'buy', 'sub', 'save'].includes(p.kind)).flatMap(p => (p.ids ?? [p.id ?? p.item?.id]).map(i => `${p.m}|${i}`)));
  for (const m of Object.keys(S.months)) for (const l of C.monthLines(S, m)) if (l.done && !l.done.tx?.length && l.amount && at(l.done) <= today && !wait.has(`${m}|${l.item.id}`)) {
    const both = l.item.id === C.consoItem(S)?.id;
    out.push({ id: `${m}|${l.item.id}`, d: at(l.done), a: l.item.dir === 'in' ? l.amount : -l.amount, acc: both ? 'both' : 'courant', ...named(l.done.lib, l.item.name), ref: { k: 'done', m, id: l.item.id }, known: true, cat: l.item.dir === 'in' ? 'Rentrées' : both ? 'Virement' : l.item.cat, rb: l.done.rb, st: 'hand', extra: C.inExcess(l) });
  }
  for (const [m, x] of Object.entries(S.conso ?? {})) for (const [id, e] of Object.entries(x.e ?? {})) if (!e.tx?.length && e.d <= today && !wait.has(`${m}|${id}`)) out.push({ id: `${m}|${id}`, d: e.d, a: -e.a, acc: 'conso', ...named(e.lib, e.n || e.c), ref: { k: 'buy', m, id }, known: true, cat: e.c, st: 'hand' });
  return pairUp(S, out).sort((x, y) => x.d < y.d ? 1 : x.d > y.d ? -1 : 0);
}

/**
 * Mouvements à venir, le plus proche d'abord : [{ id, d, n, a, acc, name, cat, st }]. n : jours restants, négatif si en retard.
 * st : bank (annoncé par la banque) | app (prévu par l'appli) | about (prévu à peu près). Une dépense prévue que la banque annonce n'apparaît qu'une fois, au jour et au montant de la banque.
 */
export function next(S, txs, { bank, chosen, rules = {}, props = [] }, today = C.isoDay(), span = 31) {
  const role = R.roles(bank, chosen), u = C.upcoming(S, today, span), cb = C.consoItem(S)?.id, seen = new Set(txs.filter(t => t.d <= today).map(t => t.id)), out = [];
  // Déjà arrivée à la banque et proposée au pointage : elle n'est plus à venir
  const here = new Set(props.filter(p => ['line', 'sub', 'save', 'salary'].includes(p.kind)).flatMap(p => (p.ids ?? [p.item.id]).map(i => `${p.m}|${i}`)));
  const plan = [...u.late, ...u.soon].map(e => ({ id: `${e.m}|${e.item.id}`, item: e.item.id, d: e.date, a: e.item.dir === 'in' ? e.amount : -e.amount, acc: C.isSub(e.item) ? 'conso' : e.item.id === cb ? 'both' : 'courant', name: e.item.name, cat: e.item.dir === 'in' ? 'Rentrées' : e.item.id === cb ? 'Virement' : e.item.cat, st: e.sure ? 'app' : 'about' })).filter(e => e.a && !here.has(e.id));
  const told = R.followed(Object.values(bank).filter(b => b.state !== 'off').flatMap(b => b.next ?? []).filter(t => !seen.has(t.id)), role).filter(t => SHOWN.includes(role[t.c]) && C.daysBetween(today, t.d) <= span), pair = R.pairs(told, role);
  for (const t of told) {
    const o = pair.get(t.id), inner = o && SHOWN.includes(role[o.c]); if (inner && role[t.c] === 'conso') continue;
    const acc = inner ? 'both' : role[t.c], key = R.labelKey(t.n), rate = p => {
      if ((p.a > 0) !== (t.a > 0) || (p.acc !== acc && !(p.acc === 'both' && acc === 'courant'))) return 0;
      const exact = near(p.a, t.a, .005), close = near(p.a, t.a, Math.max(2, Math.abs(p.a) * .35)), known = rules[key]?.i === p.item || R.nameHit(p.name, t.n), far = Math.abs(C.daysBetween(p.d, t.d));
      return far <= 12 && (known ? close : exact && far <= 6) ? (known ? 4 : 0) + (exact ? 2 : 0) + 1 - far / 20 : 0;
    };
    const hit = plan.map((p, i) => ({ p, i, s: rate(p) })).sort((x, y) => y.s - x.s)[0], p = hit?.s > 0 ? plan.splice(hit.i, 1)[0] : null;
    out.push({ id: t.id, d: t.d, a: t.a, acc, name: p?.name ?? (inner ? 'Virement vers Conso' : R.niceName(t)), cat: p?.cat ?? (inner ? 'Virement' : t.a > 0 ? 'Rentrées' : R.guessCat(t, S, rules).c), st: 'bank' });
  }
  return [...out, ...plan.map(({ item, ...p }) => p)].map(e => ({ ...e, n: C.daysBetween(today, e.d) })).sort((x, y) => x.d < y.d ? -1 : x.d > y.d ? 1 : 0);
}

/** Dépenses du mois encore à passer dont l'appli ne connaît pas le jour */
export const undated = (S, m) => [...C.monthLines(S, m), ...C.consoSubs(S, m)].filter(l => !l.done && !l.skip && l.item.dir !== 'in' && l.amount && !C.habit(S, l.item, m));

/** Mois où un mouvement du compte conso est compté : celui de l'achat qui le porte, sinon celui que donne la règle du salaire (monthly) */
export const monthOf = (x, at = y => y.d.slice(0, 7)) => ['buy', 'back'].includes(x.ref?.k) ? x.ref.m : at(x.tx ?? x);
/**
 * Dépenses du compte conso d'un mois d'avant l'appli, telles que la banque les donne. list : mouvements passés (past).
 * Un achat noté à la main et la même opération à la banque ne comptent qu'une fois. off : ignorées, ins : argent reçu, aucun des deux n'est compté.
 */
export function oldMonth(list, m, at) {
  const mine = list.filter(x => x.acc === 'conso' && monthOf(x, at) === m), off = mine.filter(x => x.st === 'no'), on = mine.filter(x => x.st !== 'no'), used = new Set();
  // La banque peut dater l'achat du mois suivant : on cherche dans toute la liste, ignorées comprises
  const twin = h => { const b = list.find(x => x.tx && x.acc === 'conso' && !used.has(x.id) && near(x.a, h.a, .005) && C.daysBetween(h.d, x.d) >= -3 && C.daysBetween(h.d, x.d) <= 7); if (b) used.add(b.id); return !!b; };
  const outs = on.filter(x => x.a < 0).filter(x => x.tx || !twin(x)).map(x => ({ ...x, net: C.r2(-x.a - (x.back ?? 0)) }));
  return { outs, off, ins: on.filter(x => x.a > 0), spent: C.r2(outs.reduce((s, x) => s + x.net, 0)) };
}

export const inAcc = (x, f) => f === 'all' || x.acc === f || x.acc === 'both';
/** Montant vu du compte choisi : un virement vers Conso y arrive en plus */
export const seenFrom = (x, f) => x.acc === 'both' && f === 'conso' ? -x.a : x.a;
/** Total des sorties et rentrées. Toutes banques réunies, un virement entre les deux comptes ne compte pas. */
export const total = (l, f) => C.r2(l.filter(x => inAcc(x, f) && !(f === 'all' && x.acc === 'both')).reduce((s, x) => s + seenFrom(x, f), 0));
