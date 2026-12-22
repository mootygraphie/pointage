// Dessins du bouton central. s : unknown | good | warn | bad ; p : marge de 0 (seuil rouge) à 1 (très à l'aise)
const C = { good: ['#4fd8b4', '#1b9f86', '#c9fff0'], warn: ['#ffc44d', '#d9861f', '#fff0c4'], bad: ['#ff7d9c', '#c22f5c', '#ffd9e2'], unknown: ['#a98be8', '#6a48c0', '#e9deff'] };
export const ORBS = { anneau: 'Anneau en orbite', planete: 'Planète vivante', bulle: 'Réservoir d’énergie' };
const CAL = '<g fill="none" stroke="#f6effc" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round"><rect x="25" y="27" width="22" height="20" rx="4"/><path d="M25 34h22M31 24v5M41 24v5"/></g>';
const SKY = '<circle cx="36" cy="36" r="31.500" fill="#170a35"/><g fill="#fff"><circle cx="17" cy="27" r=".9"/><circle cx="53" cy="22" r="1.100"/><circle cx="56" cy="45" r=".8"/><circle cx="22" cy="51" r=".9"/><circle cx="34" cy="11" r=".8"/></g>';
let n = 0;
const shade = (i, a, c) => `<radialGradient id="${i}" cx=".32" cy=".28"><stop stop-color="${c}"/><stop offset=".65" stop-color="${a}"/></radialGradient>`;
const D = {
  anneau(s, p, i) {
    const [a, , c] = C[s], L = 2 * Math.PI * 28, q = Math.max(.06, Math.min(.97, p)), t = (s === 'bad' ? -q : q) * 2 * Math.PI;
    return [shade(i, a, c), `<circle cx="36" cy="36" r="32" fill="#170a35"/><circle cx="36" cy="36" r="28" fill="none" stroke="#46307a" stroke-width="4"/>${s === 'unknown' ? `<g class="spin"><circle cx="36" cy="8" r="4" fill="${a}"/></g>${CAL}`
      : `<circle cx="36" cy="36" r="28" fill="none" stroke="${a}" stroke-width="4" stroke-linecap="round" stroke-dasharray="${q * L} ${L}" transform="rotate(-90 36 36)${s === 'bad' ? ' translate(0 72) scale(1 -1)' : ''}"/><circle cx="${36 + 28 * Math.sin(t)}" cy="${36 - 28 * Math.cos(t)}" r="5" fill="#fff" stroke="${a}" stroke-width="2.500"/><circle cx="36" cy="36" r="17" fill="${a}" opacity=".16"/><circle ${s === 'bad' ? 'class="pulse"' : ''} cx="36" cy="36" r="11" fill="url(#${i})"/>`}`];
  },
  planete(s, p, i) {
    const [a, b, c] = C[s], ring = k => `<path d="M-28.500 0A28.500 7.500 0 0 ${k} 28.500 0" transform="translate(36 35) rotate(-22)" fill="none" stroke="${k ? '#6fbfae' : c}" stroke-width="3"/>`, crack = 'M34 14l-5 10 7 5-6 9 8 5-4 13M36 29l11-4M30 38l-12 3M38 43l11 5';
    const land = { good: `<path d="M14 30q9-7 17-1t13-3 14 2v7q-8 4-15 0t-14 3-15-1z" fill="${b}" opacity=".55"/><path d="M20 45q9-4 16 0t18-2v14H20z" fill="${b}" opacity=".4"/>`, warn: `<path d="M14 27q12 5 22 0t24 1v4q-12 4-22 0t-24 1zM14 41q11-4 22 0t24-1v4q-12 4-24 1t-22 0z" fill="${b}" opacity=".6"/><circle cx="43" cy="24" r="3" fill="${b}" opacity=".5"/>`,
      bad: `<g fill="none" stroke-linejoin="round"><path d="${crack}" stroke="#5c0d2a" stroke-width="3.200"/><path class="pulse" d="${crack}" stroke="#ffe08a" stroke-width="1.200"/></g>`, unknown: '' }[s];
    return [shade(i, a, c) + `<clipPath id="${i}c"><circle cx="36" cy="35" r="19"/></clipPath>`, `${SKY}${s === 'good' ? ring(1) : ''}<circle cx="36" cy="35" r="19" fill="url(#${i})"/><g clip-path="url(#${i}c)">${land}<path d="M46 14a22 22 0 01-14 41 24 24 0 0030-20 24 24 0 00-16-21z" fill="#170a35" opacity=".32"/></g>${s === 'good' ? ring(0) : s === 'unknown' ? `<circle cx="36" cy="35" r="25" fill="none" stroke="${c}" stroke-width="1.400" stroke-dasharray="2 5" stroke-linecap="round"/>` : ''}`];
  },
  bulle(s, p, i) {
    const [a] = C[s], h = s === 'unknown' ? 46 : s === 'bad' ? 62 : 58 - p * 42, w = (y, o) => `<path class="wave" d="M-2 ${y}q9-5 18 0t18 0 18 0 18 0 18 0 18 0V76H-2z" fill="${a}" opacity="${o}"/>`;
    return [`<clipPath id="${i}"><circle cx="36" cy="36" r="31"/></clipPath>`, `<g clip-path="url(#${i})"><rect width="72" height="72" fill="#170a35"/>${w(h - 3, .45)}${w(h, 1)}<ellipse cx="25" cy="17" rx="9" ry="5" fill="#fff" opacity=".28" transform="rotate(-32 25 17)"/></g><circle ${s === 'bad' ? 'class="pulse"' : ''} cx="36" cy="36" r="31.500" fill="none" stroke="${a}" stroke-width="2.200"/>${s === 'unknown' ? CAL : ''}`];
  },
};
export function orb(kind, s, p) { const [defs, body] = (D[kind] ?? D.anneau)(s, p, `orb${n++}`); return `<svg viewBox="0 0 72 72" aria-hidden="true"><defs>${defs}</defs>${body}</svg>`; }
