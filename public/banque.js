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

/** Retour de la banque dans l'adresse : { code, state }, { error } ou null */
export function comeback(search) {
  const q = new URLSearchParams(search), state = q.get('state');
  if (!state) return null;
  return q.get('code') ? { code: q.get('code'), state } : q.get('error') ? { error: q.get('error') } : null;
}
