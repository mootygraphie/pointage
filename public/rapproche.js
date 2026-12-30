// Rapprochement : relie les opérations de la banque à ce qui est saisi ou prévu dans l'appli.
// Calculs purs. Rien n'est écrit ici : l'appli pointe ce qui est sûr, et demande pour le reste.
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

/** Épargne reconnue au nom du compte. Le type annoncé ne suffit pas : une banque peut présenter une tirelire comme un compte courant. */
const potName = a => /tirelire/i.test(a.name) ? 'tirelire' : /livret|\bldd|\blep\b|[ée]pargne/i.test(a.name) ? 'livret' : null;
const guessRole = (b, a) => b === 'boursorama' ? (a.type === 'CACC' ? 'conso' : 'none') : potName(a) ?? (a.type === 'CACC' ? 'courant' : a.type === 'SVGS' ? 'tirelire' : 'none');
/** Rôle de chaque compte : choisi à la main, sinon déduit. Les cartes répètent des achats déjà débités du compte. */
export function roles(bank, chosen = {}) {
  const out = {};
  for (const [b, st] of Object.entries(bank)) for (const a of st.accounts ?? []) out[a.id] = chosen?.[a.id] ?? guessRole(b, a);
  return out;
}
/** Vrai si l'utilisateur a dit lui-même quel compte est son compte courant, ou qu'aucun ne l'est */
export function confirmed(bank, chosen = {}) {
  const l = bank.bp?.accounts ?? [], r = roles(bank, chosen), main = l.filter(a => r[a.id] === 'courant');
  return !l.length || (l.some(a => chosen?.[a.id]) && main.length <= 1 && main.every(a => chosen?.[a.id] === 'courant'));
}
/** Rôles des comptes de Banque Populaire une fois le compte courant désigné. S'il en reste un seul de type compte, c'est la Tirelire. */
export function rolesFor(accounts, main) {
  const rest = accounts.filter(a => a.id !== main), free = rest.filter(a => !potName(a) && ['CACC', 'SVGS'].includes(a.type)), has = rest.some(a => potName(a) === 'tirelire');
  return Object.fromEntries(accounts.map(a => [a.id, a.id === main ? 'courant' : potName(a) ?? (!has && free.length === 1 && free[0] === a ? 'tirelire' : 'none')]));
}

/** Opérations déjà reliées : on le lit dans les pointages, donc dépointer les libère */
export function used(S) {
  const u = new Set();
  for (const mo of Object.values(S.months)) { for (const d of Object.values(mo.done ?? {})) for (const t of d?.tx ?? []) u.add(t); for (const t of Object.keys(mo.moves ?? {})) u.add(t); }
  for (const x of Object.values(S.conso ?? {})) for (const e of Object.values(x.e ?? {})) for (const t of e.tx ?? []) u.add(t);
  for (const x of Object.values(S.conso ?? {})) for (const e of Object.values(x.r ?? {})) for (const t of e.tx ?? []) u.add(t);
  return u;
}

const MCC = { 5411: 'Courses', 5499: 'Courses', 5451: 'Courses', 5462: 'Courses', 5541: 'Essence', 5542: 'Essence', 5812: 'Restos', 5813: 'Restos', 5814: 'Restos', 5912: 'Santé', 8011: 'Santé', 8021: 'Santé', 7832: 'Loisirs', 5651: 'Shopping', 5732: 'Shopping' };
const WORDS = [['Courses', /CARREFOUR|LECLERC|AUCHAN|LIDL|ALDI|INTERMARCHE|MONOPRIX|FRANPRIX|CASINO|SUPER U|HYPER U|PICARD|BIOCOOP|BOULANGER(IE|Y)/], ['Essence', /TOTAL ?ENERGIES|\bESSO\b|\bSHELL\b|\bAVIA\b|STATION|CARBURANT/], ['Restos', /MCDO|MC DONALD|BURGER|KFC|PIZZA|PIZZERIA|SUSHI|RESTAURANT|BRASSERIE|UBER ?EATS|DELIVEROO/], ['Santé', /PHARMA|DOCTEUR|MEDECIN|DENTISTE|LABORATOIRE/], ['Loisirs', /CINEMA|\bUGC\b|PATHE|STEAM|FNAC|CULTURA/], ['Shopping', /AMAZON|ZALANDO|DECATHLON|\bIKEA\b|\bZARA\b|\bACTION\b|VINTED/]];
export function guessCat(t, S, rules = {}) {
  const r = rules[labelKey(t.n)]; if (r?.c) return { c: r.c, n: r.n, known: true };
  const n = plain(t.n); for (const [k, p] of C.places(S)) if (k.length > 2 && n.includes(plain(k))) return { c: p.cat, n: p.name, known: true };
  return { c: MCC[t.mcc] ?? WORDS.find(([, re]) => re.test(n))?.[0] ?? 'Autre', n: niceName(t), known: false };
}

/** Tous les mots du nom de l'employeur sont dans le libellé */
const paidBy = (sal, label) => { const w = plain(sal.payer).match(/[A-Z0-9]+/g) ?? [], l = new Set(plain(label).match(/[A-Z0-9]+/g)); return w.length > 0 && w.every(x => l.has(x)); };
export const nameHit = (name, label) => { const l = new Set(words(label)); return words(name).some(w => w.length > 2 && l.has(w)); };

/** Part du nom retrouvée dans le libellé, de 0 à 1 : « Musique Plus » passe devant « Vidéo Plus » */
const nameFit = (name, label) => { const l = new Set(words(label)), w = words(name).filter(x => x.length > 2); return w.length ? w.filter(x => l.has(x)).length / w.length : 0; };

const POTS = ['tirelire', 'livret'];
const count = l => l.reduce((m, w) => m.set(w, (m.get(w) ?? 0) + 1), new Map());
/** Nombre de mots du libellé donné s'ils sont tous dans l'opération, répétitions comprises. 0 sinon. */
const fits = (name, label) => { const w = words(name), l = count(words(label)); return w.length && [...count(w)].every(([x, n]) => (l.get(x) ?? 0) >= n) ? w.length : 0; };
/** Épargne désignée par les libellés que l'utilisateur a donnés dans Réglages. Le plus précis gagne ; à égalité, on ne tranche pas. */
export function namedPot(t, names = {}) {
  const l = new Set(words(t.n)), full = t.w && !words(t.w).every(w => l.has(w)) ? [t.n, `${t.w} ${t.n}`] : [t.n];
  for (const x of full) { const [a, b] = POTS.map(k => fits(names?.[k], x)); if (a !== b) return a > b ? 'tirelire' : 'livret'; if (a) return null; }
  return null;
}
/** Épargne touchée par une opération du compte courant : { to, clear }. clear : pas de doute possible */
const potFinder = (pair, role, rules, names) => t => {
  const n = namedPot(t, names); if (n) return { to: n, clear: true };
  const o = pair.has(t.id) ? role[pair.get(t.id).c] : null; if (o) return { to: POTS.includes(o) ? o : null, clear: true };
  const r = rules[labelKey(t.n)]?.s; if (r) return { to: r, clear: true };
  return { to: /LIVRET|EPARGNE|\bLDD|\bLEP\b/.test(plain(t.n)) ? 'livret' : /TIRELIRE/.test(plain(t.n)) ? 'tirelire' : null, clear: false };
};
/** Part d'un versement pointé que les opérations reliées expliquent */
function covered(d, byId, potOf) {
  const c = { livret: 0, tirelire: 0 };
  for (const id of d?.tx ?? []) { const t = byId.get(id); if (t) { const to = potOf(t).to ?? 'livret'; c[to] = C.r2(c[to] - t.a); } }
  return c;
}
export const moveName = x => `${x.livret + x.tirelire > 0 ? 'Vers' : 'Depuis'} ${x.livret ? 'le livret' : 'la Tirelire'}`;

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
 *  salary {item, amount, opening} ; save {item, livret, tirelire, set} : set est le versement complet du mois ; move {livret, tirelire} virement avec l'épargne hors versement ;
 *  line {ids, name, amount, real, add?, pot?} ; link : déjà pointé à la main ;
 *  sub {item, amount, real, done} abonnement du compte conso, à venir ou déjà pointé ; buy {e} achat déjà saisi ; new {c, n} achat à créer ; other {c?} : rien trouvé, c est la catégorie choisie la dernière fois.
 *  sure : peut être pointé sans demander. Une opération marquée l: 'a' l'a déjà été puis annulée : on redemande.
 */
export function propose(S, txs, { bank, chosen, rules = {}, names }, today = C.isoDay()) {
  const role = roles(bank, chosen), done = used(S), first = C.firstMonth(S, today.slice(0, 7)), last = C.add(today.slice(0, 7), 1), out = [];
  const all = followed(txs, role), pair = pairs(all, role), free = t => !done.has(t.id) && t.l !== 'no' && !(t.pm < first), of = (t, r) => role[t.c] === r;
  const other = t => pair.has(t.id) ? role[pair.get(t.id).c] : null;
  const taken = new Set(), take = p => { p.txs.forEach(t => taken.add(t.id)); out.push(p); };
  const at = x => C.isoDay(new Date(x.at)), byId = new Map(txs.map(t => [t.id, t])), potOf = potFinder(pair, role, rules, names);

  /* Salaire : il ouvre le mois, parfois quelques jours avant le 1er */
  const sal = S.items.find(i => i.kind === 'salary'), start = {};
  if (sal) {
    for (const [m, mo] of Object.entries(S.months)) if (mo.done?.[sal.id]) start[m] = byId.get(mo.done[sal.id].tx?.[0])?.d ?? at(mo.done[sal.id]);
    for (const t of all.filter(t => of(t, 'courant') && t.a > 0 && !other(t) && !potOf(t).to && free(t))) {
      const m = +t.d.slice(8) >= 20 ? C.add(ym(t.d), 1) : ym(t.d);
      if (m < first || m > last || !C.active(sal, m) || taken.has(t.id)) continue;
      const mo = S.months[m] ?? {}, want = C.amountAt(sal, m, mo), rule = rules[labelKey(t.n)]?.i === sal.id, word = /SALAIRE|\bPAIE\b|\bPAYE\b|REMUNERATION|TRAITEMENT/.test(plain(t.n)), near = want > 0 && Math.abs(t.a - want) <= want * .3;
      // Employeur indiqué par l'utilisateur : le salaire peut être bien plus haut que d'habitude, pas un petit remboursement
      const boss = paidBy(sal, t.n) && t.a >= want * .7;
      if (!(boss || rule || same(t.a, want) || (word && (near || !want)))) continue;
      if (mo.done?.[sal.id]) { if (!mo.done[sal.id].tx && gap(start[m], t.d) <= 10) { start[m] = t.d; take({ kind: 'link', txs: [t], m, ids: [sal.id], name: sal.name, sure: true }); } continue; }
      if (start[m]) continue;
      start[m] = t.d;
      take({ kind: 'salary', txs: [t], m, item: sal, name: sal.name, amount: t.a, opening: mo.opening == null ? before(t) : null, sure: boss || (near && (word || rule)) });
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
  const cour = all.filter(t => of(t, 'courant') && free(t) && !taken.has(t.id) && cyc(t.d) >= first), pots = new Map(), tot = x => C.r2(x.livret + x.tirelire);
  for (const t of cour.filter(t => t.a < 0)) {
    const { to, clear } = potOf(t); if (!to) continue;
    const m = cyc(t.d), ls = C.monthLines(S, m).filter(l => l.item.kind === 'savings' && !l.skip), l = ls.find(l => plain(l.item.name).includes(to.toUpperCase())) ?? ls[0]; if (!l) continue;
    const k = `${m}|${l.item.id}`, g = pots.get(k) ?? pots.set(k, { m, l, txs: [], livret: 0, tirelire: 0, clear: true }).get(k);
    g.txs.push(t); g[to] = C.r2(g[to] - t.a); g.clear &&= clear;
  }
  for (const { m, l, clear, ...g } of pots.values()) {
    const d = l.done, c = covered(d, byId, potOf), now = { livret: C.r2(c.livret + g.livret), tirelire: C.r2(c.tirelire + g.tirelire) }, p = { txs: g.txs, m, item: l.item, name: l.item.name, amount: tot(g), livret: g.livret, tirelire: g.tirelire };
    // Déjà pointé pour ce montant ou plus : on relie sans rien ajouter, même si toutes les opérations ne sont pas encore là
    if (d && tot(now) <= tot(d) + .004) take({ ...p, kind: 'link', ids: [l.item.id], sure: !!d.tx || gap(at(d), g.txs.at(-1).d) <= 15 });
    else if (d) { const known = same(tot(c), tot(d)); take({ ...p, kind: 'save', add: d, set: known ? now : { livret: Math.max(d.livret, now.livret), tirelire: Math.max(d.tirelire, now.tirelire) }, sure: known && clear }); }
    // Une partie seulement du versement prévu : on attend la suite avant de le dire passé
    else take({ ...p, kind: 'save', plan: l.amount, set: { livret: g.livret, tirelire: g.tirelire }, sure: clear && tot(g) >= l.amount - .004 });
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
    const { to } = potOf(t), o = to ?? other(t); if (taken.has(t.id) || (o && !to && !(o === 'conso' && t.a < 0))) continue;
    const c0 = cyc(t.d), a = Math.abs(t.a), key = labelKey(t.n);
    for (const m of [c0, C.add(c0, -1), C.add(c0, 1)]) {
      if (m < first || m > last) continue;
      for (const u of cache[m] ??= units(m)) {
        if ((u.dir === 'in') !== t.a > 0) continue;
        const toCb = o === 'conso'; if (toCb !== (u.ids[0] === cb && toCb)) continue;
        const rule = rules[key]?.i === u.ids[0] && !u.whole, name = nameHit(u.name, t.n) || (!!u.alt && nameHit(u.alt, t.n)), exact = same(a, u.amount), near = u.amount > 0 && Math.abs(a - u.amount) <= Math.max(2, u.amount * .35);
        // Virement avec l'épargne : seulement une ligne qui en porte le nom, ou déjà pointée au même montant
        if (to && (u.ids[0] === cb || !(u.done ? exact : (rule || name || nameHit(u.name, to)) && near))) continue;
        if (u.done) {
          if (u.done.tx) { if (toCb && m === c0) cand.push({ t, u, m, s: 4, add: true, sure: false }); continue; }
          if (gap(at(u.done), t.d) <= 10 && (exact || ((rule || name || toCb) && near))) cand.push({ t, u, m, s: 9 + (exact ? 2 : 0) + (name || rule ? 1 : 0) - gap(at(u.done), t.d) / 20, link: true, sure: exact && (name || rule || toCb || gap(at(u.done), t.d) <= 4) });
          continue;
        }
        const h = C.habit(S, u.it, m), far = h ? gap(h.date, t.d) : null;
        if (m > c0 && !(far != null && far <= 6)) continue;
        if (u.whole ? !exact : !(rule || toCb || exact || ((name || to) && near))) continue;
        // Un montant identique sans nom ni date connue ne suffit pas à relier un virement quelconque
        const s = (rule ? 6 : 0) + (name || to ? 3 : 0) + (toCb ? 5 : 0) + (exact ? 3 : near ? 1 : -2) + (far == null ? 0 : far <= 4 ? 2 : far <= 8 ? 1 : far > 15 ? -2 : 0) + (m === c0 ? 1 : -1);
        if (s >= 3) cand.push({ t, u, m, s, sure: (rule || toCb || (exact && (name || !!to))) && (exact || (near && rule)) });
      }
    }
  }
  cand.sort((x, y) => y.s - x.s || (x.t.d < y.t.d ? -1 : 1));
  const lineTaken = new Set();
  for (const c of cand) {
    const k = c.u.ids.map(i => `${c.m}|${i}`); if (taken.has(c.t.id) || (!c.add && k.some(x => lineTaken.has(x)))) continue;
    const rival = cand.some(x => x !== c && x.s > c.s - 1 && ((x.t === c.t && !taken.has(x.t.id) && x.u.ids[0] !== c.u.ids[0]) || (x.t !== c.t && x.m === c.m && x.u.ids[0] === c.u.ids[0] && !taken.has(x.t.id))));
    k.forEach(x => lineTaken.add(x));
    take({ kind: c.link ? 'link' : 'line', txs: [c.t], m: c.m, ids: c.u.ids, name: c.u.name, amount: c.u.amount, real: Math.abs(c.t.a), add: !!c.add, dir: c.u.dir, ...(!c.link && !c.u.whole && potOf(c.t).to && { pot: potOf(c.t).to }), sure: c.sure && !rival });
  }
  for (const t of cour) if (!taken.has(t.id)) {
    const { to, clear } = potOf(t), x = { livret: 0, tirelire: 0 }; if (!to) { const c = t.a < 0 && rules[labelKey(t.n)]?.c; take({ kind: 'other', txs: [t], m: cyc(t.d), ...(c && { c }), sure: false }); continue; }
    x[to] = C.r2(-t.a); take({ kind: 'move', txs: [t], m: cyc(t.d), ...x, name: moveName(x), sure: clear });
  }

  /* Compte conso : abonnements, puis achats déjà saisis, puis achats à créer */
  const buys = [], cons = all.filter(t => of(t, 'conso') && free(t) && cyc(t.d) >= first && !other(t));
  const subs = [], sTaken = new Set();
  for (const t of cons.filter(t => t.a < 0)) for (const [m, c0] of [0, -1, 1].map(n => [C.add(cyc(t.d), n), cyc(t.d)])) {
    if (m < first) continue;
    for (const l of C.consoSubs(S, m)) {
      if (l.skip || l.done?.tx) continue;
      const a = -t.a, rule = rules[labelKey(t.n)]?.i === l.item.id, name = nameFit(l.item.name, t.n), exact = same(a, l.amount), near = Math.abs(a - l.amount) <= Math.max(2, l.amount * .35);
      const h = C.habit(S, l.item, m), far = l.done ? gap(l.done.d, t.d) : h ? gap(h.date, t.d) : null, known = rule || name > 0;
      // Déjà pointé, ou d'un autre mois : seulement si les dates sont proches
      if (l.done ? far > 10 : m !== c0 && !(far != null && far <= 6)) continue;
      // Sans nom reconnu, il faut le montant exact, et une date qui ne dit pas le contraire
      if (!(known ? near : exact && (far == null || far <= 4))) continue;
      subs.push({ t, m, l, known, k: `${m}|${l.item.id}`, s: (rule ? 6 : 0) + name * 3 + (exact ? 3 : 0) + (l.done ? 2 : 0) + (far == null ? 0 : far <= 4 ? 2 : -far / 10) + (m === c0 ? 1 : 0), sure: rule || (exact && (name > 0 || !!l.done)) });
    }
  }
  subs.sort((x, y) => y.s - x.s);
  const takeSubs = known => { for (const c of subs) {
    if (c.known !== known || taken.has(c.t.id) || sTaken.has(c.k)) continue;
    const rival = subs.some(x => x !== c && !taken.has(x.t.id) && !sTaken.has(x.k) && x.s > c.s - 1 && (x.t === c.t) !== (x.k === c.k));
    sTaken.add(c.k); take({ kind: 'sub', txs: [c.t], m: c.m, item: c.l.item, name: c.l.item.name, amount: c.l.amount, real: -c.t.a, done: c.l.done, sure: c.sure && !rival });
  } };
  takeSubs(true);
  for (const t of cons.filter(t => t.a < 0)) for (const m of [-1, 0, 1].map(n => C.add(ym(t.d), n))) for (const [id, e] of Object.entries(S.conso?.[m]?.e ?? {})) {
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
  for (const t of cons) if (!taken.has(t.id)) { if (t.a > 0) take({ kind: 'other', txs: [t], m: cyc(t.d), refund: true, sure: false }); else {
    // Une opération datée d'avant l'appli se catégorise à la main, même si son nom est connu
    const mine = t.k?.ok && t.k.c, g0 = guessCat(t, S, rules), g = mine ? { ...g0, c: mine, known: true } : ym(t.d) < first ? { ...g0, known: false } : g0, twin = [-1, 0, 1].map(n => C.add(ym(t.d), n)).some(m => Object.values(S.conso?.[m]?.e ?? {}).some(e => !e.tx && !e.sub && gap(e.d, t.d) <= 4 && Math.abs(e.a + t.a) <= Math.max(1, e.a * .2)));
    // Un achat saisi à la main lui ressemble : c'est peut-être le même, au montant près.
    // Sinon c'est une vraie dépense, comptée même si sa catégorie reste à choisir (q). Un virement inconnu se vérifie : il peut aller vers un autre compte.
    take({ kind: 'new', txs: [t], m: cyc(t.d), c: g.c, ...(!g.known && { q: true }), name: g.n || niceName(t), amount: -t.a, sure: (g.known || g.c !== 'Autre' || !/^VIR(EMENT)?\b/.test(plain(t.n))) && !twin });
  } }

  for (const p of out) if (p.txs.some(t => t.l === 'a')) p.sure = false;
  return out.sort((x, y) => (x.txs[0]?.d ?? '9') < (y.txs[0]?.d ?? '9') ? -1 : 1);
}

/** Mois où compte une dépense, sur les deux comptes : dès que le salaire du mois suivant est arrivé, c'est ce mois-là. Rend une fonction d'une opération ou d'une date.
    pm, noté avec l'opération : mois d'avant l'appli choisi à la main. */
export function monthly(S, txs) {
  const sal = S.items.find(i => i.kind === 'salary'), by = new Map(txs.map(t => [t.id, t])), start = {};
  if (sal) for (const [m, mo] of Object.entries(S.months)) { const d = mo.done?.[sal.id]; if (d) start[m] = by.get(d.tx?.[0])?.d ?? C.isoDay(new Date(d.at)); }
  return x => { if (x.pm) return x.pm; const d = x.d ?? x, n = C.add(ym(d), 1); return start[n] && d >= start[n] ? n : ym(d); };
}

const LAG = 5; // jours pendant lesquels une opération pointée à la main peut manquer à la banque
/**
 * Ce que la banque dit du mois en cours, à poser dans S.live avant les calculs : { m, bal, at, seen, wait, pot: { bal, wait, at } }, ou null.
 * seenBal : solde affiché de chaque compte ({ id: montant }), quand il diffère du solde comptable. Les paiements en attente qu'il déduit doivent alors être dans txs et props (voir projection dans mouvements.js).
 * seen : déjà passé à la banque, pas encore pointé. wait : pointé à la main, pas encore passé à la banque. Clés « mois|ligne », valeurs en euros.
 */
export function live(S, txs, { bank, chosen, rules = {}, names, seenBal = {} }, props = [], today = C.isoDay()) {
  const role = roles(bank, chosen), accs = Object.values(bank).filter(b => b.state !== 'off').flatMap(b => (b.accounts ?? []).filter(a => a.bal != null).map(a => ({ ...a, bal: seenBal[a.id] ?? a.bal, at: a.balAt ?? b.lastOk ?? null })));
  const of = r => { const l = accs.filter(a => role[a.id] === r); return l.length ? { bal: C.r2(l.reduce((s, a) => s + a.bal, 0)), at: l.map(a => a.at).sort((x, y) => x - y)[0] } : null; };
  const main = of('courant'), pot = of('tirelire'); if (!main && !pot) return null;
  const now = today.slice(0, 7), first = C.firstMonth(S, now), n = now < first ? first : now, nx = C.add(n, 1), sal = S.items.find(i => i.kind === 'salary'), m = sal && S.months[nx]?.done?.[sal.id] ? nx : n;
  const all = followed(txs, role), byId = new Map(txs.map(t => [t.id, t])), pair = pairs(all, role), potOf = potFinder(pair, role, rules, names), done = used(S), seen = {}, wait = {}, linked = new Set();
  for (const p of props) {
    if (p.kind === 'line' && !p.add) for (const i of p.ids) seen[`${p.m}|${i}`] = Infinity;
    else if (p.kind === 'salary') seen[`${p.m}|${p.item.id}`] = Infinity;
    else if (p.kind === 'save' && !p.add) seen[`${p.m}|${p.item.id}`] = p.amount;
    else if (p.kind === 'link') for (const i of p.ids) linked.add(`${p.m}|${i}`);
  }
  const read = C.isoDay(new Date(main?.at ?? pot.at ?? Date.now())), cour = all.filter(t => role[t.c] === 'courant' && !done.has(t.id));
  // Même montant vu à la banque autour de cette date, même sans être relié : c'est passé
  const found = (a, d) => cour.some(t => same(t.a, a) && gap(t.d, d) <= 10);
  let potWait = 0;
  for (const k of [C.add(m, -1), m, nx, C.add(m, 1)].filter((x, i, l) => x >= first && l.indexOf(x) === i)) {
    const ls = C.monthLines(S, k).filter(l => l.done && !l.skip);
    for (const l of ls) {
      const key = `${k}|${l.item.id}`, d = C.isoDay(new Date(l.done.at)); if (linked.has(key) || C.daysBetween(d, read) > LAG) continue;
      if (l.item.kind === 'savings') {
        const c = covered(l.done, byId, potOf), miss = p => { const a = C.r2(l.done[p] - c[p]); return a > 0 && !found(-a, d) && !found(-l.amount, d) ? a : 0; }, li = miss('livret'), ti = miss('tirelire');
        // Tout est expliqué par la banque, même réparti autrement
        if (c.livret + c.tirelire >= l.amount - .004 || !(li + ti)) continue;
        wait[key] = C.r2(li + ti); potWait = C.r2(potWait + ti);
      } else if (!l.done.tx?.length) {
        const s = l.item.dir === 'in' ? 1 : -1, group = l.item.group ? ls.filter(x => x.item.group === l.item.group).reduce((t, x) => t + x.amount, 0) : l.amount;
        if (!found(s * l.amount, d) && !found(s * group, d)) wait[key] = l.amount;
      }
    }
  }
  return { m, bal: main?.bal ?? null, at: main?.at ?? null, seen, wait, pot: pot && { ...pot, wait: potWait } };
}

/** Pointages reliés à une opération qui ne vient pas du compte courant : [{ m, id, drop, keep, amt, txs }] ou { m, move, txs }. drop : pointé d'après cette opération, donc à retirer. */
export function misplaced(S, txs, { bank, chosen }) {
  const role = roles(bank, chosen), byId = new Map(txs.map(t => [t.id, t])), bad = id => { const t = byId.get(id); return t && role[t.c] && role[t.c] !== 'courant' ? t : null; }, out = [];
  for (const [m, mo] of Object.entries(S.months)) {
    for (const [id, d] of Object.entries(mo.done ?? {})) {
      const l = (d?.tx ?? []).map(bad).filter(Boolean); if (!l.length) continue;
      const keep = d.tx.filter(t => !bad(t)), day = C.isoDay(new Date(d.at));
      out.push({ m, id, keep, txs: l, drop: !keep.length && new Date(d.at).getHours() === 12 && d.at % 36e5 === 0 && l.some(t => t.d === day), amt: l.some(t => same(Math.abs(t.a), mo.amt?.[id] ?? -1)) });
    }
    for (const id of Object.keys(mo.moves ?? {})) { const t = bad(id); if (t) out.push({ m, move: id, txs: [t] }); }
  }
  return out;
}

/** Pointages automatiques encore en place, le plus récent d'abord. can : rien n'a été ajouté dessus depuis, donc annulable */
export function autoDone(S, log = {}) {
  const u = used(S), ends = Object.values(S.months).flatMap(mo => Object.values(mo.done ?? {})).map(d => d?.tx).filter(Boolean);
  return Object.entries(log).map(([id, e]) => ({ id, ...e })).filter(e => e.tx.every(t => u.has(t))).map(e => ({ ...e, can: ends.every(l => !l.some(t => e.tx.includes(t)) || e.tx.includes(l.at(-1))) })).sort((x, y) => x.d < y.d ? 1 : x.d > y.d ? -1 : 0);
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
