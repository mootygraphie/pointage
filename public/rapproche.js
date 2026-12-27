// Rapprochement : relie les opérations de la banque à ce qui est saisi ou prévu dans l'appli.
// Calculs purs. Rien n'est écrit ici : l'appli propose, et l'utilisateur valide.
import * as C from './calc.js';

const plain = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
const NOISE = new Set('CB CARTE VIR VIREMENT SEPA PRLV PRELEVEMENT INST INSTANTANE RECU EMIS FACT FACTURE PAIEMENT ACHAT ECH ECHEANCE REF MANDAT DE DU DES LA LE LES EN AU AUX ET VERS POUR PAR M MR MME SAS SARL SA FR FRA FRANCE EUR'.split(' '));
const words = s => plain(s).split(/[^A-Z0-9]+/).filter(w => w.length > 1 && !/\d/.test(w) && !NOISE.has(w));
/** Libellé sans dates, numéros ni mots de banque : le même d'un mois à l'autre */
export const labelKey = n => words(n).slice(0, 4).join(' ');
export const niceName = t => { const w = labelKey(t.n).split(' ').slice(0, 3).join(' ').toLowerCase(); return w ? w[0].toUpperCase() + w.slice(1) : 'Achat'; };
const same = (a, b) => Math.abs(a - b) < .005;
const gap = (a, b) => Math.abs(C.daysBetween(a, b));
const ym = d => d.slice(0, 7);

/** Rôle de chaque compte : choisi à la main, sinon déduit. Les cartes répètent des achats déjà débités du compte. */
export function roles(bank, chosen = {}) {
  const out = {};
  for (const [b, st] of Object.entries(bank)) for (const a of st.accounts ?? []) out[a.id] = chosen[a.id] ?? (b === 'boursorama' ? (a.type === 'CACC' ? 'conso' : 'none') : a.type === 'CACC' ? 'courant' : a.type === 'SVGS' ? (/livret|ldd|lep/i.test(a.name) && !/tirelire/i.test(a.name) ? 'livret' : 'tirelire') : 'none');
  return out;
}

/** Opérations déjà reliées : on le lit dans les pointages, donc dépointer les libère */
export function used(S) {
  const u = new Set();
  for (const mo of Object.values(S.months)) for (const d of Object.values(mo.done ?? {})) for (const t of d?.tx ?? []) u.add(t);
  for (const x of Object.values(S.conso ?? {})) for (const e of Object.values(x.e ?? {})) for (const t of e.tx ?? []) u.add(t);
  return u;
}

const MCC = { 5411: 'Courses', 5499: 'Courses', 5451: 'Courses', 5462: 'Courses', 5541: 'Essence', 5542: 'Essence', 5812: 'Restos', 5813: 'Restos', 5814: 'Restos', 5912: 'Santé', 8011: 'Santé', 8021: 'Santé', 7832: 'Loisirs', 5651: 'Shopping', 5732: 'Shopping' };
const WORDS = [['Courses', /CARREFOUR|LECLERC|AUCHAN|LIDL|ALDI|INTERMARCHE|MONOPRIX|FRANPRIX|CASINO|SUPER U|HYPER U|PICARD|BIOCOOP|BOULANGER(IE|Y)/], ['Essence', /TOTAL ?ENERGIES|\bESSO\b|\bSHELL\b|\bAVIA\b|STATION|CARBURANT/], ['Restos', /MCDO|MC DONALD|BURGER|KFC|PIZZA|SUSHI|RESTAURANT|BRASSERIE|UBER ?EATS|DELIVEROO/], ['Santé', /PHARMA|DOCTEUR|MEDECIN|DENTISTE|LABORATOIRE/], ['Loisirs', /CINEMA|\bUGC\b|PATHE|STEAM|FNAC|CULTURA/], ['Shopping', /AMAZON|ZALANDO|DECATHLON|\bIKEA\b|\bZARA\b|\bACTION\b|VINTED/]];
export function guessCat(t, S, rules = {}) {
  const r = rules[labelKey(t.n)]; if (r?.c) return { c: r.c, n: r.n, known: true };
  const n = plain(t.n); for (const [k, p] of C.places(S)) if (k.length > 2 && n.includes(plain(k))) return { c: p.cat, n: p.name, known: true };
  return { c: MCC[t.mcc] ?? WORDS.find(([, re]) => re.test(n))?.[0] ?? 'Autre', n: niceName(t), known: false };
}

export const nameHit = (name, label) => { const l = new Set(words(label)); return words(name).some(w => w.length > 2 && l.has(w)); };

/** Part du nom retrouvée dans le libellé, de 0 à 1 : « Musique Plus » passe devant « Vidéo Plus » */
const nameFit = (name, label) => { const l = new Set(words(label)), w = words(name).filter(x => x.length > 2); return w.length ? w.filter(x => l.has(x)).length / w.length : 0; };

/** Un virement interne apparaît sur deux comptes : on associe les deux côtés */
export function pairs(list, role) {
  const p = new Map(), ins = list.filter(t => t.a > 0);
  for (const o of list.filter(t => t.a < 0)) {
    const i = ins.filter(x => !p.has(x.id) && role[x.c] !== role[o.c] && same(x.a, -o.a) && gap(x.d, o.d) <= 4 && !(role[o.c] === 'conso' && role[x.c] === 'conso')).sort((a, b) => gap(a.d, o.d) - gap(b.d, o.d))[0];
    if (i) { p.set(o.id, i); p.set(i.id, o); }
  }
  return p;
}

/** Opérations des comptes suivis, par date. Certaines banques répètent un achat dans un sous-compte carte : même jour, même montant, même libellé, autre compte */
export function followed(txs, role) {
  const seen = new Map();
  return txs.filter(t => role[t.c] && role[t.c] !== 'none').sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : a.id < b.id ? -1 : 1).filter(t => { const k = `${role[t.c]}|${t.d}|${t.a}|${t.n}`, c = seen.get(k); if (c == null) seen.set(k, t.c); return c == null || c === t.c; });
}

/**
 * txs : [{id, c, d, b, a, n, l?}]. Rend une liste de propositions { kind, txs, sure, m, ... } :
 *  salary {item, amount, opening} ; save {item, livret, tirelire} ; line {ids, name, amount, real, add?} ; link : déjà pointé à la main ;
 *  sub {item, amount, real, done} abonnement du compte conso, à venir ou déjà pointé ; buy {e} achat déjà saisi ; new {c, n} achat à créer ; other : rien trouvé ; pot {diff, bal}
 */
export function propose(S, txs, { bank, chosen, rules = {} }, today = C.isoDay()) {
  const role = roles(bank, chosen), done = used(S), first = C.firstMonth(S, today.slice(0, 7)), last = C.add(today.slice(0, 7), 1), out = [];
  const all = followed(txs, role), pair = pairs(all, role), free = t => !done.has(t.id) && t.l !== 'no', of = (t, r) => role[t.c] === r;
  const other = t => pair.has(t.id) ? role[pair.get(t.id).c] : null;
  const taken = new Set(), take = p => { p.txs.forEach(t => taken.add(t.id)); out.push(p); };
  const at = x => C.isoDay(new Date(x.at));

  /* Salaire : il ouvre le mois, parfois quelques jours avant le 1er */
  const sal = S.items.find(i => i.kind === 'salary'), start = {};
  if (sal) {
    for (const [m, mo] of Object.entries(S.months)) if (mo.done?.[sal.id]) start[m] = at(mo.done[sal.id]);
    for (const t of all.filter(t => of(t, 'courant') && t.a > 0 && !other(t) && free(t))) {
      const m = +t.d.slice(8) >= 20 ? C.add(ym(t.d), 1) : ym(t.d);
      if (m < first || m > last || !C.active(sal, m) || taken.has(t.id)) continue;
      const mo = S.months[m] ?? {}, want = C.amountAt(sal, m, mo), rule = rules[labelKey(t.n)]?.i === sal.id, word = /SALAIRE|\bPAIE\b|\bPAYE\b|REMUNERATION|TRAITEMENT/.test(plain(t.n)), near = want > 0 && Math.abs(t.a - want) <= want * .3;
      if (!(rule || same(t.a, want) || (word && (near || !want)))) continue;
      if (mo.done?.[sal.id]) { if (!mo.done[sal.id].tx && gap(start[m], t.d) <= 10) take({ kind: 'link', txs: [t], m, ids: [sal.id], name: sal.name, sure: true }); continue; }
      if (start[m]) continue;
      start[m] = t.d;
      take({ kind: 'salary', txs: [t], m, item: sal, name: sal.name, amount: t.a, opening: mo.opening == null ? before(t) : null, sure: false });
    }
  }
  /** Solde de la banque moins tout ce qui est passé depuis le salaire, salaire compris */
  function before(t) {
    const a = Object.values(bank).flatMap(b => b.accounts ?? []).find(x => x.id === t.c);
    return a?.bal == null ? null : C.r2(a.bal - txs.filter(x => x.c === t.c && x.b >= t.b).reduce((s, x) => s + x.a, 0));
  }
  /** Mois budgétaire d'une date : le suivant dès que son salaire est arrivé */
  const cyc = d => { const n = C.add(ym(d), 1); return start[n] && d >= start[n] ? n : ym(d); };

  /* Épargne : tous les virements du mois forment un seul versement */
  const cour = all.filter(t => of(t, 'courant') && free(t) && !taken.has(t.id) && cyc(t.d) >= first), pots = new Map();
  const savings = m => C.monthLines(S, m).filter(l => l.item.kind === 'savings' && !l.skip);
  for (const t of cour.filter(t => t.a < 0)) {
    const o = other(t), r = rules[labelKey(t.n)]?.s, to = ['tirelire', 'livret'].includes(o) ? o : o ? null : r ?? (/LIVRET|EPARGNE|\bLDD|\bLEP\b/.test(plain(t.n)) ? 'livret' : /TIRELIRE/.test(plain(t.n)) ? 'tirelire' : null);
    if (!to) continue;
    const m = cyc(t.d), g = pots.get(m) ?? pots.set(m, { txs: [], livret: 0, tirelire: 0, clear: true }).get(m);
    g.txs.push(t); g[to] = C.r2(g[to] - t.a); if (!o && !r) g.clear = false;
  }
  for (const [m, g] of pots) {
    const l = savings(m)[0]; if (!l) continue;
    const sum = C.r2(g.livret + g.tirelire), p = { txs: g.txs, m, item: l.item, name: l.item.name, amount: sum, livret: g.livret, tirelire: g.tirelire };
    if (l.done && !l.done.tx && same(l.amount, sum)) take({ ...p, kind: 'link', ids: [l.item.id], sure: true });
    else if (l.done) take({ ...p, kind: 'save', add: l.done, sure: false });
    else take({ ...p, kind: 'save', plan: l.amount, sure: g.clear && same(sum, l.amount) });
  }

  /* Dépenses et rentrées prévues : on note chaque paire possible, puis on garde les meilleures */
  const cb = C.consoItem(S)?.id, cand = [];
  const units = m => {
    const ls = C.monthLines(S, m).filter(l => !l.skip && l.item.kind === 'line'), g = {};
    for (const l of ls) if (l.item.group) (g[l.item.group] ??= []).push(l);
    return [...ls.map(l => ({ ids: [l.item.id], ls: [l], name: l.item.name, alt: l.item.group ?? '', amount: l.amount, dir: l.item.dir, it: l.item, done: l.done })),
      ...Object.entries(g).filter(([, x]) => x.length > 1 && x.every(l => !l.done)).map(([name, x]) => ({ ids: x.map(l => l.item.id), ls: x, name, alt: '', amount: C.r2(x.reduce((s, l) => s + l.amount, 0)), dir: x[0].item.dir, it: x[0].item, whole: true }))];
  };
  const cache = {};
  for (const t of cour) {
    const o = other(t); if (taken.has(t.id) || (o && !(o === 'conso' && t.a < 0))) continue;
    const c0 = cyc(t.d), a = Math.abs(t.a), key = labelKey(t.n);
    for (const m of [c0, C.add(c0, -1), C.add(c0, 1)]) {
      if (m < first || m > last) continue;
      for (const u of cache[m] ??= units(m)) {
        if ((u.dir === 'in') !== t.a > 0) continue;
        const toCb = o === 'conso'; if (toCb !== (u.ids[0] === cb && toCb)) continue;
        const rule = rules[key]?.i === u.ids[0] && !u.whole, name = nameHit(u.name, t.n) || (!!u.alt && nameHit(u.alt, t.n)), exact = same(a, u.amount), near = u.amount > 0 && Math.abs(a - u.amount) <= Math.max(2, u.amount * .35);
        if (u.done) {
          if (u.done.tx) { if (toCb && m === c0) cand.push({ t, u, m, s: 4, add: true, sure: false }); continue; }
          if (gap(at(u.done), t.d) <= 10 && (exact || ((rule || name || toCb) && near))) cand.push({ t, u, m, s: 9 + (exact ? 2 : 0) + (name || rule ? 1 : 0) - gap(at(u.done), t.d) / 20, link: true, sure: exact && (name || rule || toCb || gap(at(u.done), t.d) <= 4) });
          continue;
        }
        const h = C.habit(S, u.it, m), far = h ? gap(h.date, t.d) : null;
        if (m > c0 && !(far != null && far <= 6)) continue;
        if (u.whole ? !exact : !(rule || toCb || exact || (name && near))) continue;
        // Un montant identique sans nom ni date connue ne suffit pas à relier un virement quelconque
        const s = (rule ? 6 : 0) + (name ? 3 : 0) + (toCb ? 5 : 0) + (exact ? 3 : near ? 1 : -2) + (far == null ? 0 : far <= 4 ? 2 : far <= 8 ? 1 : far > 15 ? -2 : 0) + (m === c0 ? 1 : -1);
        if (s >= 3) cand.push({ t, u, m, s, sure: (rule || toCb || (exact && name)) && (exact || (near && rule)) });
      }
    }
  }
  cand.sort((x, y) => y.s - x.s || (x.t.d < y.t.d ? -1 : 1));
  const lineTaken = new Set();
  for (const c of cand) {
    const k = c.u.ids.map(i => `${c.m}|${i}`); if (taken.has(c.t.id) || (!c.add && k.some(x => lineTaken.has(x)))) continue;
    const rival = cand.some(x => x !== c && x.s > c.s - 1 && ((x.t === c.t && !taken.has(x.t.id) && x.u.ids[0] !== c.u.ids[0]) || (x.t !== c.t && x.m === c.m && x.u.ids[0] === c.u.ids[0] && !taken.has(x.t.id))));
    k.forEach(x => lineTaken.add(x));
    take({ kind: c.link ? 'link' : 'line', txs: [c.t], m: c.m, ids: c.u.ids, name: c.u.name, amount: c.u.amount, real: Math.abs(c.t.a), add: !!c.add, dir: c.u.dir, sure: c.sure && !rival });
  }
  for (const t of cour) if (!taken.has(t.id) && !['tirelire', 'livret'].includes(other(t))) take({ kind: 'other', txs: [t], m: cyc(t.d), sure: false });

  /* Compte conso : abonnements, puis achats déjà saisis, puis achats à créer */
  const buys = [], cons = all.filter(t => of(t, 'conso') && free(t) && ym(t.d) >= first && !other(t));
  const subs = [], sTaken = new Set();
  for (const t of cons.filter(t => t.a < 0)) for (const m of [ym(t.d), C.add(ym(t.d), -1), C.add(ym(t.d), 1)]) {
    if (m < first) continue;
    for (const l of C.consoSubs(S, m)) {
      if (l.skip || l.done?.tx) continue;
      const a = -t.a, rule = rules[labelKey(t.n)]?.i === l.item.id, name = nameFit(l.item.name, t.n), exact = same(a, l.amount), near = Math.abs(a - l.amount) <= Math.max(2, l.amount * .35);
      const h = C.habit(S, l.item, m), far = l.done ? gap(l.done.d, t.d) : h ? gap(h.date, t.d) : null, known = rule || name > 0;
      // Déjà pointé, ou d'un autre mois : seulement si les dates sont proches
      if (l.done ? far > 10 : m !== ym(t.d) && !(far != null && far <= 6)) continue;
      // Sans nom reconnu, il faut le montant exact, et une date qui ne dit pas le contraire
      if (!(known ? near : exact && (far == null || far <= 4))) continue;
      subs.push({ t, m, l, known, k: `${m}|${l.item.id}`, s: (rule ? 6 : 0) + name * 3 + (exact ? 3 : 0) + (l.done ? 2 : 0) + (far == null ? 0 : far <= 4 ? 2 : -far / 10) + (m === ym(t.d) ? 1 : 0), sure: rule || (exact && (name > 0 || !!l.done)) });
    }
  }
  subs.sort((x, y) => y.s - x.s);
  const takeSubs = known => { for (const c of subs) {
    if (c.known !== known || taken.has(c.t.id) || sTaken.has(c.k)) continue;
    const rival = subs.some(x => x !== c && !taken.has(x.t.id) && !sTaken.has(x.k) && x.s > c.s - 1 && (x.t === c.t) !== (x.k === c.k));
    sTaken.add(c.k); take({ kind: 'sub', txs: [c.t], m: c.m, item: c.l.item, name: c.l.item.name, amount: c.l.amount, real: -c.t.a, done: c.l.done, sure: c.sure && !rival });
  } };
  takeSubs(true);
  for (const t of cons.filter(t => t.a < 0)) for (const m of new Set([ym(C.addDays(t.d, -7)), ym(t.d), ym(C.addDays(t.d, 3))])) for (const [id, e] of Object.entries(S.conso?.[m]?.e ?? {})) {
    const n = C.daysBetween(e.d, t.d); if (e.tx || e.sub || taken.has(t.id) || !same(e.a, -t.a) || n < -3 || n > 7) continue;
    buys.push({ t, m, id, e, s: (e.n && nameHit(e.n, t.n) ? 5 : 0) - Math.abs(n) / 2 });
  }
  buys.sort((x, y) => y.s - x.s); const eTaken = new Set();
  for (const b of buys) {
    if (taken.has(b.t.id) || eTaken.has(b.id)) continue;
    const rival = b.s < 3 && buys.some(x => x !== b && !taken.has(x.t.id) && !eTaken.has(x.id) && ((x.t === b.t && x.id !== b.id) || (x.id === b.id && x.t !== b.t)));
    eTaken.add(b.id); take({ kind: 'buy', txs: [b.t], m: b.m, id: b.id, e: b.e, name: b.e.n || b.e.c, amount: b.e.a, sure: !rival });
  }
  takeSubs(false);
  for (const t of cons) if (!taken.has(t.id)) { if (t.a > 0) take({ kind: 'other', txs: [t], m: ym(t.d), refund: true, sure: false }); else { const g = guessCat(t, S, rules); take({ kind: 'new', txs: [t], m: ym(t.d), c: g.c, name: g.n || niceName(t), amount: -t.a, sure: g.known }); } }

  /* Tirelire : la banque connaît le vrai solde. On attend qu'aucun virement d'épargne ne soit en attente. */
  const pot = Object.values(bank).flatMap(b => b.accounts ?? []).filter(a => role[a.id] === 'tirelire' && a.bal != null);
  if (pot.length === 1 && !out.some(p => p.kind === 'save') && !cour.some(t => other(t) === 'tirelire' && !taken.has(t.id))) {
    const have = C.savingsBalances(S).tirelire, diff = C.r2(pot[0].bal - have);
    if (!same(diff, 0)) out.push({ kind: 'pot', txs: [], m: today.slice(0, 7), name: 'Tirelire', diff, have, bal: pot[0].bal, sure: false });
  }
  return out.sort((x, y) => (x.txs[0]?.d ?? '9') < (y.txs[0]?.d ?? '9') ? -1 : 1);
}

/** Jours de passage lus dans les anciennes opérations : même libellé et même montant sur deux mois ou plus */
export function learnDays(S, txs, { bank, chosen }, today = C.isoDay()) {
  const role = roles(bank, chosen), now = C.firstMonth(S, today.slice(0, 7)) > today.slice(0, 7) ? C.firstMonth(S, today.slice(0, 7)) : today.slice(0, 7), g = new Map();
  for (const t of txs) if (['courant', 'conso'].includes(role[t.c]) && t.a < 0) { const k = `${labelKey(t.n)}|${t.a}|${role[t.c]}`; (g.get(k) ?? g.set(k, []).get(k)).push(t); }
  const series = [...g].map(([k, l]) => ({ key: k.split('|')[0], cb: role[l[0].c] === 'conso', a: -l[0].a, n: l[0].n, days: l.map(t => +t.d.slice(8)).sort((x, y) => x - y), months: new Set(l.map(t => ym(t.d))).size, count: l.length })).filter(s => s.key && s.months >= 2 && s.count === s.months && s.days.at(-1) - s.days[0] <= 6 && s.days.at(-1) <= 25);
  const lines = [...C.monthLines(S, now), ...C.consoSubs(S, now)].filter(l => l.item.kind === 'line' && l.item.dir !== 'in' && !l.skip), free = lines.filter(l => !C.habit(S, l.item, now)), out = [];
  for (const l of free) {
    const hit = series.filter(s => same(s.a, l.amount) && s.cb === C.isSub(l.item)), named = hit.filter(s => nameHit(l.item.name, s.n)), s = named.length === 1 ? named[0] : hit.length === 1 && lines.filter(x => same(x.amount, l.amount) && C.isSub(x.item) === C.isSub(l.item)).length === 1 ? hit[0] : null;
    if (s && !out.some(o => o.key === s.key && o.a === s.a)) out.push({ item: l.item, key: s.key, label: s.n, a: s.a, day: s.days[Math.floor((s.days.length - 1) / 2)], months: s.months });
  }
  return out;
}
