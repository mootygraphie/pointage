// Lecture seule des comptes bancaires par Enable Banking. Aucune fonction de paiement ici.
// Sans dépendance : la base, le réseau et l'heure sont fournis par index.js, ou par les tests.
import { createHash, createSign, randomBytes } from 'node:crypto';

export const API = 'https://api.enablebanking.com';
export const DAY = 864e5, HOUR = 36e5;
export const BANKS = {
  boursorama: { label: 'Boursorama', match: n => /bourso/i.test(n) },
  bp: { label: 'Banque Populaire', match: n => /banque populaire|^bred\b/i.test(n) },
};
const WARN = [14, 7, 3, 1]; // jours avant la fin de l'accord
// La banque permet 4 lectures par 24 h : les 2 automatiques (9 h et 18 h) sont toujours gardées, il en reste 2 à la main
const BY_HAND = 2;
const FIRST = 88, BACK = 10; // jours relus la première fois, puis à chaque passage

export class Refus extends Error { constructor(code, message) { super(message); this.code = code; } }
const b64 = x => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url');
const sha = (s, n = 24) => createHash('sha256').update(s).digest('hex').slice(0, n);
const iso = t => new Date(t).toISOString().slice(0, 10);

export function jwt(app, key, now) {
  const s = Math.floor(now / 1000), body = `${b64({ typ: 'JWT', alg: 'RS256', kid: app })}.${b64({ iss: 'enablebanking.com', aud: 'api.enablebanking.com', iat: s, exp: s + 600 })}`;
  return `${body}.${createSign('RSA-SHA256').update(body).sign(key, 'base64url')}`;
}

export function client({ app, key, fetch, now, base = API }) {
  return async (method, path, body) => {
    const auth = `Bearer ${jwt(app, key, now())}`; let r;
    try { r = await fetch(base + path, { method, headers: { Authorization: auth, ...(body && { 'Content-Type': 'application/json' }) }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(45e3) }); }
    catch { throw Object.assign(new Error('réseau'), { status: 0, eb: 'NETWORK' }); }
    const j = await r.json().catch(() => ({}));
    // Le message d'origine peut contenir des données : on ne garde que le code
    if (!r.ok) throw Object.assign(new Error(`Enable Banking ${r.status}`), { status: r.status, eb: String(j.error ?? '').slice(0, 60) });
    return j;
  };
}

/** Une opération de la banque, réduite à ce dont l'appli a besoin */
export function normalize(t, account, nth = 0) {
  const d = t.transaction_date ?? t.booking_date ?? t.value_date, out = t.credit_debit_indicator !== 'CRDT', a = Math.abs(+t.transaction_amount?.amount);
  if (!d || !Number.isFinite(a)) return null;
  const raw = [t.remittance_information].flat().filter(Boolean).join(' '), who = (out ? t.creditor : t.debtor)?.name;
  const n = (raw || who || t.bank_transaction_code?.description || 'Opération').replace(/\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){3,7}(?: ?[A-Z0-9]{1,3})?\b/g, '…').replace(/\s+/g, ' ').trim().slice(0, 140);
  const id = sha(t.entry_reference ? `${account}|${t.entry_reference}` : `${account}|${d}|${out}|${a}|${raw}|${nth}`);
  return { id, c: account, d, b: t.booking_date ?? d, a: Math.round((out ? -a : a) * 100) / 100, n, ...(who && { w: who.slice(0, 80) }), ...(t.merchant_category_code && { mcc: t.merchant_category_code }) };
}

const future = (t, today) => (t.booking_date ?? t.transaction_date ?? t.value_date ?? '') > today;
/** Opérations passées et comptabilisées seulement : les autres changent encore */
export const normalizeAll = (list, account, today = '9999') => rowsOf(list.filter(t => (!t.status || t.status === 'BOOK') && !future(t, today)), account);
/** En attente ou annoncées par la banque. À afficher seulement : elles ne vont jamais dans bankTx. */
export const upcoming = (list, account, today) => rowsOf(list.filter(t => !['CNCL', 'RJCT'].includes(t.status) && ((t.status && t.status !== 'BOOK') || future(t, today)))
  // Pour un prélèvement annoncé, la date utile est celle du passage, pas celle de l'annonce
  .map(t => { const d = [t.booking_date, t.value_date, t.transaction_date].filter(x => x > today).sort()[0]; return d ? { ...t, transaction_date: d } : t; }), account, true);
/** wait : p: 1 sur un paiement déjà fait que la banque n'a pas encore enregistré, à distinguer d'un prélèvement annoncé */
function rowsOf(list, account, wait = false) {
  const seen = new Map();
  return list.flatMap(t => {
    const k = JSON.stringify([t.transaction_date ?? t.booking_date ?? t.value_date, t.credit_debit_indicator, t.transaction_amount?.amount, t.remittance_information]), nth = seen.get(k) ?? 0;
    seen.set(k, nth + 1);
    const r = normalize(t, account, nth); return r ? wait && ['PDNG', 'HOLD'].includes(t.status) ? { ...r, p: 1 } : r : [];
  });
}

const account = x => ({ id: sha(x.identification_hash, 16), type: x.cash_account_type ?? 'OTHR', name: (x.product || x.details || '').slice(0, 60), end: x.account_id?.iban?.replace(/\s/g, '').slice(-4) ?? '', cur: x.currency ?? 'EUR' });
/** Solde comptabilisé d'abord, puis disponible */
const pickBalance = l => { const b = ['CLBD', 'ITBD', 'CLAV', 'ITAV', 'XPCD'].map(k => l.find(x => x.balance_type === k)).find(Boolean) ?? l[0]; return b ? { v: Math.round(+b.balance_amount.amount * 100) / 100, k: b.balance_type ?? '' } : null; };

/** Solde instantané, s'il est fourni. Banque Populaire le range sous OTHR (« Solde TP »), les autres banques françaises sous XPCD. Le solde comptable, lui, s'arrête à la dernière clôture. */
const LIVE = { bp: ['OTHR'], boursorama: ['XPCD', 'ITBD'] };
const instant = (bank, a, l) => { const b = a.type !== 'CARD' && LIVE[bank].map(k => l.find(x => x.balance_type === k)).find(Boolean), v = b ? +b.balance_amount.amount : NaN; return Number.isFinite(v) ? Math.round(v * 100) / 100 : null; };

/** Tous les soldes que la banque fournit : k son type, n le nom qu'elle lui donne, d sa date. L'utilisateur peut désigner celui qu'il voit chez elle. */
const everyBalance = l => l.flatMap(x => { const v = +x.balance_amount?.amount; return Number.isFinite(v) ? { k: x.balance_type ?? '', n: (x.name ?? '').replace(/\|/g, ' ').slice(0, 40), v: Math.round(v * 100) / 100, d: x.reference_date ?? null } : []; });

/** Ce que l'appli doit annoncer. key évite d'envoyer deux fois la même alerte. */
export function alertFor(st, label, now) {
  if (st.state === 'cut') return { key: `cut|${st.cutAt}`, title: `${label} est déconnectée`, body: 'Reconnecte-la dans Mooty Money pour continuer à recevoir tes opérations.' };
  if (st.state === 'error' && st.failSince && now - st.failSince > 2 * DAY) return { key: `panne|${st.failSince}`, title: `${label} ne répond plus`, body: 'Aucune opération reçue depuis plus de 2 jours. L’appli continue d’essayer.' };
  if (st.state === 'ok' || st.state === 'error') {
    const left = Math.ceil((st.until - now) / DAY), step = WARN.filter(w => left <= w).at(-1);
    if (step) return { key: `fin|${st.until}|${step}`, title: `${label} : accord à renouveler`, body: left <= 1 ? 'Il se termine d’ici demain. Deux minutes suffisent dans Mooty Money.' : `Il se termine dans ${left} jours. Deux minutes suffisent dans Mooty Money.` };
  }
  return null;
}

/**
 * store : get(path), set(path, data) remplace, merge(path, data), del(path), et once(path, fn) : fn reçoit le document et rend sa nouvelle version, sans concurrence.
 * push(alerte) prévient le téléphone.
 */
export function service({ api, store, push = async () => {}, now = Date.now, redirect }) {
  const known = b => { if (!Object.hasOwn(BANKS, b)) throw new Refus('invalid-argument', 'Banque inconnue.'); return BANKS[b]; };

  async function list(bank) {
    const k = known(bank), { aspsps } = await api('GET', '/aspsps?country=FR&psu_type=personal&service=AIS');
    return aspsps.filter(x => k.match(x.name)).map(x => ({ name: x.name, max: x.maximum_consent_validity ?? 90 * 86400 }));
  }

  async function connect(bank, name) {
    const a = (await list(bank)).find(x => x.name === name);
    if (!a) throw new Refus('invalid-argument', 'Cette banque n’est pas dans la liste.');
    const state = randomBytes(24).toString('hex');
    // Une heure de marge : la banque refuse une durée au-delà de son maximum
    const until = new Date(now() + Math.min(a.max, 180 * 86400) * 1000 - HOUR).toISOString();
    const r = await api('POST', '/auth', { access: { valid_until: until, balances: true, transactions: true }, aspsp: { name, country: 'FR' }, state, redirect_url: redirect, psu_type: 'personal', language: 'fr' });
    await store.set(`bankAuth/${bank}`, { state, name, at: now() });
    return { url: r.url };
  }

  async function finish(code, state) {
    if (typeof code !== 'string' || !code || typeof state !== 'string' || !state) throw new Refus('invalid-argument', 'Retour de la banque incomplet.');
    let bank = null, name;
    for (const b of Object.keys(BANKS)) {
      await store.once(`bankAuth/${b}`, d => { if (d?.state !== state) return undefined; bank = null; if (now() - d.at < HOUR) { bank = b; name = d.name; } return null; });
      if (bank) break;
    }
    if (!bank) throw new Refus('failed-precondition', 'Cette demande a expiré. Relance la connexion.');
    const old = await store.get(`bankKeys/${bank}`), s = await api('POST', '/sessions', { code });
    const accounts = s.accounts.filter(x => x.uid).map(x => ({ ...account(x), uid: x.uid }));
    await store.set(`bankKeys/${bank}`, { session: s.session_id, uids: Object.fromEntries(accounts.map(x => [x.id, x.uid])) });
    const prev = await store.get(`bank/${bank}`) ?? {};
    await store.set(`bank/${bank}`, { name, state: 'ok', since: now(), until: Date.parse(s.access.valid_until), man: prev.man ?? prev.reads ?? [], aut: prev.aut ?? [], lastOk: prev.lastOk ?? null, ...(prev.v && { v: prev.v }),
      accounts: accounts.map(({ uid, ...x }) => ({ ...prev.accounts?.find(p => p.id === x.id), ...x })) });
    if (old?.session) await api('DELETE', `/sessions/${old.session}`).catch(() => {});
    return { bank, accounts: accounts.length };
  }

  async function disconnect(bank) {
    known(bank);
    const k = await store.get(`bankKeys/${bank}`);
    if (k) {
      // On oublie l'accès même si Enable Banking répond mal, mais on le dit
      let closed = true;
      await api('DELETE', `/sessions/${k.session}`).catch(e => { closed = e.eb === 'EXPIRED_SESSION' || e.status === 404; });
      await store.del(`bankKeys/${bank}`); await store.merge(`bank/${bank}`, { state: 'off', next: [] });
      return { closed };
    }
    return { closed: true };
  }

  async function save(rows) {
    const byMonth = {}; let added = 0;
    for (const { id, ...r } of rows) (byMonth[r.d.slice(0, 7)] ??= {})[id] = r;
    for (const [m, t] of Object.entries(byMonth)) await store.once(`bankTx/${m}`, d => {
      // Ce qui est déjà là n'est pas réécrit : l'appli peut y avoir noté un lien
      const had = d?.t ?? {}, fresh = Object.entries(t).filter(([id]) => !had[id]);
      added = added + fresh.length;
      return fresh.length ? { ...d, t: { ...had, ...Object.fromEntries(fresh) } } : undefined;
    });
    return added;
  }

  async function read(uid, id, from) {
    const rows = []; let next = null;
    for (let i = 0; i < 40; i++) {
      const q = new URLSearchParams({ date_from: from, ...(next && { continuation_key: next }) }), p = await api('GET', `/accounts/${encodeURIComponent(uid)}/transactions?${q}`);
      rows.push(...(p.transactions ?? [])); next = p.continuation_key; if (!next) return { past: normalizeAll(rows, id, iso(now())), next: upcoming(rows, id, iso(now())) };
    }
    throw Object.assign(new Error('trop de pages'), { status: 0, eb: 'TOO_MANY_PAGES' });
  }

  async function sync(bank, auto = false) {
    const label = known(bank).label, keys = await store.get(`bankKeys/${bank}`); let st = await store.get(`bank/${bank}`);
    if (!keys || !st || st.state === 'off' || st.state === 'cut') return { state: st?.state ?? 'off', added: 0 };
    let allowed = false;
    // Réservé avant la lecture : deux appareils ne peuvent pas dépasser le quota ensemble
    await store.once(`bank/${bank}`, ({ reads, ...d }) => {
      const man = (d.man ?? reads ?? []).filter(t => now() - t < DAY), aut = (d.aut ?? []).filter(t => now() - t < DAY);
      // Une heure de marge : la lecture automatique ne tombe pas toujours à la même seconde
      allowed = auto ? aut.filter(t => now() - t < DAY - HOUR).length < 2 : man.length < BY_HAND || d.v !== 2;
      // v : une lecture de plus, une seule fois, pour recevoir tout de suite la liste des soldes
      return allowed ? { ...d, v: 2, man: auto ? man : [...man, now()], aut: auto ? [...aut, now()] : aut } : undefined;
    });
    if (!allowed) return { state: st.state, added: 0, quota: true };
    let added = 0; const accounts = structuredClone(st.accounts), next = [];
    try {
      const s = await api('GET', `/sessions/${keys.session}`);
      if (s.status !== 'AUTHORIZED') throw Object.assign(new Error('session fermée'), { eb: 'EXPIRED_SESSION' });
      for (const a of accounts) {
        const uid = keys.uids[a.id]; if (!uid) continue;
        const l = (await api('GET', `/accounts/${encodeURIComponent(uid)}/balances`)).balances ?? [], b = pickBalance(l);
        // now : solde à montrer. bal : solde comptable, celui qui correspond aux opérations lues, pour les calculs
        a.now = instant(bank, a, l); a.all = everyBalance(l);
        if (b) { a.bal = b.v; a.balKind = b.k; a.balAt = now(); }
        const full = a.readTo ? Math.min(FIRST, Math.ceil((now() - a.readTo) / DAY) + BACK) : FIRST;
        let rows; try { rows = await read(uid, a.id, iso(now() - full * DAY)); }
        catch (e) { if (e.eb !== 'WRONG_TRANSACTIONS_PERIOD') throw e; rows = await read(uid, a.id, iso(now() - 30 * DAY)); }
        added += await save(rows.past); next.push(...rows.next); a.readTo = now();
      }
      await store.merge(`bank/${bank}`, { state: 'ok', accounts, next, lastOk: now(), failSince: null, why: null });
    } catch (e) {
      const cut = e.eb === 'EXPIRED_SESSION' || st.until <= now();
      await store.merge(`bank/${bank}`, { accounts, state: cut ? 'cut' : 'error', why: e.eb || `HTTP_${e.status ?? '?'}`, ...(cut ? { cutAt: now(), next: [] } : { failSince: st.failSince ?? now() }) });
    }
    st = await store.get(`bank/${bank}`);
    return { state: st.state, added, label };
  }

  async function warn() {
    let sent = 0;
    for (const [b, { label }] of Object.entries(BANKS)) {
      const st = await store.get(`bank/${b}`), a = st && alertFor(st, label, now());
      if (!a || st.told === a.key) continue;
      // Notée comme dite seulement si l'envoi a réussi, pour réessayer au passage suivant
      if (await push(a) !== false) { await store.merge(`bank/${b}`, { told: a.key }); sent++; }
    }
    return sent;
  }

  const all = async (auto = false) => { const out = {}; for (const b of Object.keys(BANKS)) out[b] = await sync(b, auto); await warn(); return out; };
  return { list, connect, finish, disconnect, sync, warn, all };
}
