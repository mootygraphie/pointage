import { initializeApp } from 'firebase-admin/app';
import { getFirestore, FieldPath, FieldValue } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { defineSecret, defineString } from 'firebase-functions/params';
import * as logger from 'firebase-functions/logger';
import { client, service, Refus, API } from './banque.js';

initializeApp();
const db = getFirestore(), KEY = defineSecret('BANQUE_CLE');
// Remplis par banque.sh dans functions/.env, jamais envoyé sur GitHub
const APP = defineString('BANQUE_APP'), OWNER = defineString('PROPRIETAIRE'), SITE = defineString('SITE_URL');
const opts = { region: 'europe-west1', secrets: [KEY], maxInstances: 2, memory: '256MiB', timeoutSeconds: 300 };

const store = {
  get: async p => (await db.doc(p).get()).data() ?? null,
  set: (p, d) => db.doc(p).set(d),
  merge: (p, d) => db.doc(p).set(d, { merge: true }),
  del: p => db.doc(p).delete(),
  once: (p, fn) => db.runTransaction(async t => { const r = db.doc(p), v = fn((await t.get(r)).data() ?? null); if (v === null) t.delete(r); else if (v !== undefined) t.set(r, v); }),
};

/** Notification sur les appareils inscrits. false si aucun n'a pu la recevoir. */
async function push({ key, title, body }) {
  const ref = db.doc('config/push'), tokens = Object.entries((await ref.get()).data()?.t ?? {});
  let ok = 0;
  for (const [id, x] of tokens) {
    try { await getMessaging().send({ token: x.token, data: { key, title, body, url: '/#mois' }, webpush: { headers: { Urgency: 'high', TTL: '259200' } } }); ok++; }
    catch (e) { if (e.code === 'messaging/registration-token-not-registered') await ref.update(new FieldPath('t', id), FieldValue.delete()); else logger.warn('push', e.code); }
  }
  return ok > 0;
}

const make = () => service({ store, push, redirect: SITE.value(),
  api: client({ app: APP.value(), key: KEY.value(), fetch, now: Date.now, base: process.env.FUNCTIONS_EMULATOR === 'true' && process.env.FAUSSE_BANQUE || API }) });

/** Même règle que firestore.rules : un seul compte Google */
const mine = fn => onCall({ ...opts, cors: true }, async r => {
  const t = r.auth?.token;
  if (!t || t.email !== OWNER.value() || t.email_verified !== true || t.firebase?.sign_in_provider !== 'google.com') throw new HttpsError('permission-denied', 'Accès refusé.');
  try { return await fn(make(), r.data ?? {}); }
  catch (e) {
    if (e instanceof Refus) throw new HttpsError(e.code, e.message);
    logger.error('banque', { status: e.status ?? null, code: e.eb ?? e.code ?? e.name });
    throw new HttpsError('unavailable', 'Enable Banking ne répond pas comme prévu.', { code: e.eb ?? '' });
  }
});

export const banqueListe = mine((s, d) => s.list(d.bank));
export const banqueConnecter = mine((s, d) => s.connect(d.bank, d.name));
export const banqueTerminer = mine((s, d) => s.finish(d.code, d.state));
export const banqueDeconnecter = mine((s, d) => s.disconnect(d.bank));
export const banqueLire = mine(s => s.all());
// Deux lectures automatiques par jour, à heure fixe. Elles ne dépendent pas de celles du bouton « Actualiser ».
export const banqueAuto = onSchedule({ ...opts, schedule: '0 9,18 * * *', timeZone: 'Europe/Paris', retryCount: 0 }, async () => {
  const r = await make().all(true); logger.info('banque', Object.fromEntries(Object.entries(r).map(([k, v]) => [k, `${v.state} +${v.added}`])));
});
