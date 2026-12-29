// Liaison bancaire côté appli : textes et retour de la banque. La lecture se fait sur le serveur (dossier functions).
const DAY = 864e5;
export const BANKS = { boursorama: 'Boursorama', bp: 'Banque Populaire' };
const TYPES = { CACC: 'Compte courant', SVGS: 'Épargne', CARD: 'Carte', LOAN: 'Crédit' };
const day = t => new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });

/** Nom lisible d'un compte, avec les quatre derniers chiffres s'ils sont connus */
export const accountName = a => { const t = TYPES[a.type]; return (a.name || t || 'Compte') + (a.end ? ` ··${a.end}` : ''); };
export const linked = st => !!st && st.state !== 'off';
const left = (st, now) => Math.ceil((st.until - now) / DAY);

/** Ligne d'état sous le nom de la banque */
export function status(st, now = Date.now()) {
  if (!linked(st)) return 'Pas encore reliée';
  if (st.state === 'cut' || st.until <= now) return 'Déconnectée';
  const seen = st.lastOk ? `lue le ${day(st.lastOk)} à ${new Date(st.lastOk).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}` : 'pas encore lue';
  return st.state === 'error' ? `Lecture impossible pour l’instant, ${seen}` : `Accord jusqu’au ${day(st.until)}, ${seen}`;
}

/** Ce qu'il faut signaler sur l'accueil, la coupure d'abord. null si tout va bien. */
export function notice(st, label, now = Date.now()) {
  if (!linked(st)) return null;
  if (st.state === 'cut' || st.until <= now) return { text: `${label} est déconnectée. Tes nouvelles opérations n’arrivent plus.`, act: 'Reconnecter' };
  if (st.state === 'error' && st.failSince && now - st.failSince > 2 * DAY) return { text: `${label} ne répond plus depuis plus de 2 jours. L’appli continue d’essayer.`, act: 'Voir' };
  const n = left(st, now);
  return n <= 14 ? { text: `L’accord avec ${label} se termine ${n <= 1 ? 'd’ici demain' : `dans ${n} jours`}.`, act: 'Renouveler' } : null;
}
export const needsLink = (st, now = Date.now()) => !linked(st) || st.state === 'cut' || st.until <= now;

const BY_HAND = 2;
export const hm = t => new Date(t).toLocaleTimeString('fr-FR', { hour: 'numeric', minute: '2-digit' }).replace(':', ' h ').replace(' h 00', ' h');
/** Prochaine lecture automatique : 9 h ou 18 h */
export function nextAuto(now = Date.now()) { const h = new Date(now).getHours(); return h < 9 ? 'aujourd’hui à 9 h' : h < 18 ? 'aujourd’hui à 18 h' : 'demain à 9 h'; }
/** Lectures à la main encore possibles sur 24 h : { left, text } */
export function byHand(bank, now = Date.now()) {
  const l = Object.values(bank).filter(st => linked(st) && st.man), used = l.map(st => st.man.filter(t => now - t < DAY).sort((a, b) => a - b));
  // Serveur pas encore mis à jour : il ne distingue pas les lectures à la main
  if (!l.length) return { left: 1, text: 'La banque limite à 4 lectures par jour' };
  const left = Math.max(0, ...used.map(u => BY_HAND - u.length)); if (left) return { left, text: `Encore ${left} à la main. Prochaine lecture automatique ${nextAuto(now)}.` };
  // Une seule fois, pour recevoir tout de suite la liste des soldes ; le serveur le note dans v
  if (l.some(st => st.accounts && st.v !== 2)) return { left: 1, text: `Une lecture de plus, si le serveur est à jour. Prochaine lecture automatique ${nextAuto(now)}.` };
  const at = Math.min(...used.map(u => u.at(-BY_HAND) + DAY)), today = new Date(at).toDateString() === new Date(now).toDateString();
  return { left, text: `Plus de lecture à la main avant ${today ? '' : 'demain '}${hm(at)}. Prochaine lecture automatique ${nextAuto(now)}.` };
}

/** Retour de la banque dans l'adresse : { code, state }, { error } ou null */
export function comeback(search) {
  const q = new URLSearchParams(search), state = q.get('state');
  if (!state) return null;
  return q.get('code') ? { code: q.get('code'), state } : q.get('error') ? { error: q.get('error') } : null;
}
