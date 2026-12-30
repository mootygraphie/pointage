// Verrou de l'appli : code à 6 chiffres, et Face ID / empreinte en option.
// C'est un verrou d'écran. La vraie barrière reste la connexion Google et les règles de la base.
const b64 = u => btoa(String.fromCharCode(...new Uint8Array(u))), raw = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const rnd = n => crypto.getRandomValues(new Uint8Array(n));
const box = { get: k => { try { return JSON.parse(localStorage[k] ?? 'null'); } catch { return null; } }, set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage[k] = JSON.stringify(v); } catch { /* stockage bloqué */ } } };
export const store = box;
/** Longueur des nouveaux codes. Un code créé avant, sans longueur enregistrée, en a 4. */
export const LEN = 6, size = lock => lock?.len ?? 4;

async function derive(pin, salt) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  return b64(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: raw(salt), iterations: 200000 }, k, 256));
}
export async function makeLock(pin) { const salt = b64(rnd(16)); return { salt, hash: await derive(pin, salt), len: pin.length }; }

/** Essais ratés : 5 libres, puis une attente qui double de 30 s à 15 min */
export const wait = () => Math.max(0, Math.ceil(((box.get('pinTries')?.until ?? 0) - Date.now()) / 1000));
export async function check(pin, lock) {
  if (wait()) return false;
  if (await derive(pin, lock.salt) === lock.hash) { box.set('pinTries', null); return true; }
  const n = (box.get('pinTries')?.n ?? 0) + 1;
  box.set('pinTries', { n, until: n >= 5 ? Date.now() + Math.min(900, 30 * 2 ** (n - 5)) * 1000 : 0 });
  return false;
}

/** Durée sans activité avant de redemander le code */
export const IDLE = 4 * 6e4;
/** Laissez-passer d'une actualisation : propre à l'onglet, lu une seule fois, valable tant que les 4 minutes ne sont pas écoulées */
export const keepPass = (lock, at) => { try { sessionStorage.pass = JSON.stringify({ at, salt: lock.salt }); } catch { /* stockage bloqué */ } };
export function takePass() {
  try { const p = JSON.parse(sessionStorage.pass ?? 'null'); sessionStorage.removeItem('pass'); return performance.getEntriesByType('navigation')[0]?.type === 'reload' ? p : null; } catch { return null; }
}
export const passOk = (p, lock) => !!p && p.salt === lock.salt && Date.now() - p.at < IDLE;

export const bioReady = async () => { try { return !!window.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); } catch { return false; } };
export const bioOn = lock => { const b = box.get('bio'); return !!b && b.salt === lock?.salt; };
export const bioOff = () => box.set('bio', null);
export async function bioAdd(lock) {
  const c = await navigator.credentials.create({ publicKey: { challenge: rnd(32), rp: { name: 'Mooty Money' }, user: { id: rnd(16), name: 'Mooty Money', displayName: 'Mooty Money' },
    pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required' }, timeout: 60000 } });
  box.set('bio', { id: b64(c.rawId), salt: lock.salt });
}
export async function bioAsk() {
  try { return !!await navigator.credentials.get({ publicKey: { challenge: rnd(32), allowCredentials: [{ type: 'public-key', id: raw(box.get('bio').id), transports: ['internal'] }], userVerification: 'required', timeout: 60000 } }); }
  catch { return false; }
}

export const FINGER = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.900 11.500a9.200 9.200 0 0 1 18.300 1.500c0 1.600-.1 3-.4 4.400M5.500 18.500c.7-1.700 1-3.500 1-5.500a5.500 5.500 0 0 1 11 0c0 2.700-.4 5.200-1.300 7.500M8.700 20.800c1-2.400 1.500-5 1.500-7.800a1.800 1.800 0 0 1 3.600 0c0 3.100-.5 6-1.600 8.700"/></svg>';
/** Clavier : résout avec le code saisi. onPin renvoie null si c'est bon, sinon le message à afficher. */
export function pad(root, { title, text = '', extra = '', onPin, len = LEN, bio = false, actions = {} }) {
  let v = '', busy = false, tick;
  root.innerHTML = `<div class="pin"><h1>${title}</h1><p id="pinMsg" role="status">${text}</p><div class="dots" role="img" aria-label="Code">${'<i></i>'.repeat(len)}</div>
    <div class="keys">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button data-n="${n}">${n}</button>`).join('')}${bio ? `<button class="bio" data-p="bio" aria-label="Ouvrir avec l’empreinte ou Face ID">${FINGER}</button>` : '<span></span>'}<button data-n="0">0</button><button data-n="x" aria-label="Effacer"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5.500h11v13H9L3 12zM12 9.500l5 5M17 9.500l-5 5"/></svg></button></div><div class="pinx">${extra}</div></div>`;
  const msg = root.querySelector('#pinMsg'), dots = [...root.querySelectorAll('.dots i')], draw = () => dots.forEach((d, i) => d.classList.toggle('on', i < v.length));
  const hold = () => { clearInterval(tick); const f = () => { const s = wait(); if (!root.contains(msg)) return clearInterval(tick); if (s) msg.textContent = `Trop d’essais. Réessaie dans ${s > 90 ? `${Math.ceil(s / 60)} min` : `${s} s`}.`; else { msg.textContent = text; clearInterval(tick); } }; f(); tick = setInterval(f, 1000); };
  async function key(k) {
    if (busy) return;
    if (k === 'x') v = v.slice(0, -1); else if (v.length < len) v += k;
    draw(); if (v.length < len || k === 'x') return;
    busy = true; const e = await onPin(v); busy = false; if (e == null) return;
    v = ''; draw(); msg.textContent = e; const d = root.querySelector('.dots'); d?.classList.remove('no'); void d?.offsetWidth; d?.classList.add('no'); if (wait()) hold();
  }
  root.onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.n) key(b.dataset.n); else actions[b.dataset.p]?.(msg); };
  root.onkey = e => { if (/^\d$/.test(e.key)) key(e.key); else if (e.key === 'Backspace') key('x'); };
  if (wait() && actions.timed) hold();
}
