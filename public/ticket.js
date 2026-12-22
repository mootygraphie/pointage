// Lecture d'un ticket de caisse, entièrement sur l'appareil (Tesseract, hébergé avec l'appli) : la photo n'est envoyée nulle part.
const SHOPS = [
  [/carrefour/i, 'Carrefour', 'Courses'], [/leclerc/i, 'E.Leclerc', 'Courses'], [/intermarch/i, 'Intermarché', 'Courses'], [/auchan/i, 'Auchan', 'Courses'], [/\blidl\b/i, 'Lidl', 'Courses'], [/\baldi\b/i, 'Aldi', 'Courses'], [/monoprix/i, 'Monoprix', 'Courses'], [/franprix/i, 'Franprix', 'Courses'], [/(super|hyper|march[ée]) ?u\b|\bu express/i, 'Super U', 'Courses'], [/\bcasino\b/i, 'Casino', 'Courses'], [/\bcora\b/i, 'Cora', 'Courses'], [/\bmatch\b/i, 'Match', 'Courses'], [/picard/i, 'Picard', 'Courses'], [/biocoop/i, 'Biocoop', 'Courses'], [/grand frais/i, 'Grand Frais', 'Courses'], [/boulanger(ie|e)\b/i, 'Boulangerie', 'Courses'],
  [/total ?energies|\btotal access/i, 'TotalEnergies', 'Essence'], [/\besso\b/i, 'Esso', 'Essence'], [/\bshell\b/i, 'Shell', 'Essence'], [/\bavia\b/i, 'Avia', 'Essence'],
  [/mc ?donald/i, 'McDonald’s', 'Restos'], [/burger king/i, 'Burger King', 'Restos'], [/\bkfc\b/i, 'KFC', 'Restos'], [/\bpaul\b/i, 'Paul', 'Restos'], [/starbucks/i, 'Starbucks', 'Restos'],
  [/pharmacie/i, 'Pharmacie', 'Santé'], [/decathlon/i, 'Decathlon', 'Shopping'], [/\bfnac\b/i, 'Fnac', 'Shopping'], [/\bikea\b/i, 'Ikea', 'Shopping'], [/leroy ?merlin/i, 'Leroy Merlin', 'Shopping'], [/castorama/i, 'Castorama', 'Shopping'], [/\baction\b/i, 'Action', 'Shopping'], [/\bzara\b/i, 'Zara', 'Shopping'], [/kiabi/i, 'Kiabi', 'Shopping'], [/sephora/i, 'Sephora', 'Shopping'], [/cultura/i, 'Cultura', 'Loisirs'], [/cin[ée]ma|\bugc\b|path[ée]\b|kinepolis/i, 'Cinéma', 'Loisirs'],
];
const HINTS = [[/sans[ -]plomb|\bsp ?9[58]\b|gazole|gasoil|carburant|\be10\b|litres/i, 'Essence'], [/couverts?\b|restaurant|brasserie|pizz|\bmenu\b|dessert|\bbar\b/i, 'Restos'], [/ordonnance|m[ée]dicament/i, 'Santé']];

// 1 234,56 ; 12.50 ; 12 ,50 ; 45€90
const MONEY = /(?<![\d.,])(\d{1,3}(?:[ .]\d{3})+|\d{1,5}) ?(?:[.,]|€) ?(\d{2})(?!\d|[.,]\d)/g;
const amounts = l => [...l.replace(/(\d)[oO](?=\d|\b)/g, '$10').matchAll(MONEY)].map(m => +(m[1].replace(/[ .]/g, '') + '.' + m[2]));

export function parseDate(text, today) {
  const M = ['jan', 'f[ée]v', 'mar', 'avr', 'mai', 'juin', 'juil', 'ao[ûu]', 'sep', 'oct', 'nov', 'd[ée]c'];
  const ok = (y, m, d) => { y = +y < 100 ? 2000 + +y : +y; const t = new Date(y, m - 1, d); return t.getMonth() === m - 1 && t.getDate() === +d && y >= 2020 ? `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` : null; };
  const all = [...text.matchAll(/(?<!\d)(\d{1,2})[/.\- ](\d{1,2})[/.\- ](20\d\d|\d\d)(?!\d)/g)].map(m => ok(m[3], +m[2], +m[1]));
  for (const m of text.matchAll(/(?<!\d)(\d{1,2}) ([a-zéûôA-ZÉÛ]{3,9})\.? (20\d\d)/g)) { const i = M.findIndex(x => new RegExp('^' + x, 'i').test(m[2])); if (i >= 0) all.push(ok(m[3], i + 1, +m[1])); }
  // Une date future est une erreur de lecture (ou une date limite de consommation)
  return all.filter(d => d && d <= today).sort().at(-1) ?? null;
}

/** Texte lu -> { amount, date, name, cat }, null pour ce qui est illisible. known : lieux déjà notés dans l'appli. */
export function parse(text, today, known = new Map()) {
  const lines = text.split('\n').map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const skip = /sous[ -]?total|total h\.?t|\bht\b|\btva\b|t\.v\.a|taxe|remise|avantage|[ée]conomi|fid[ée]lit|cagnott|rendu|monnaie|\barticles? ?:|points|ticket[- ]?resto/i;
  // Par ordre de confiance ; le montant peut être sur la ligne suivante
  const ranks = [/net [àa] payer|[àa] payer|montant (r[ée]el|d[ûu]|total)|total ttc|ttc total/i, /t[o0]ta[l1i]\b/i, /carte bancaire|\bcb\b|\bemv\b|sans contact|montant/i];
  let amount = null;
  for (const r of ranks) {
    const c = [];
    lines.forEach((l, i) => { if (!r.test(l) || skip.test(l) || /total ?energies/i.test(l)) return; const a = amounts(l), b = a.length ? a : amounts(lines[i + 1] ?? ''); if (b.length) c.push(b.at(-1)); });
    if (c.length) { amount = Math.max(...c); break; }
  }
  if (amount == null) { const c = lines.filter(l => !skip.test(l) && !/esp[èe]ces|re[çc]u/i.test(l)).flatMap(amounts); if (c.length) amount = Math.max(...c); }
  const low = lines.join('\n').toLowerCase(), head = lines.slice(0, 8);
  const mine = [...known.values()].filter(p => p.name.length > 3 && low.includes(p.name.toLowerCase())).sort((a, b) => b.name.length - a.name.length)[0];
  const shop = SHOPS.find(s => head.some(l => s[0].test(l))) ?? SHOPS.find(s => !/action|match|casino|paul/.test(s[0].source) && s[0].test(low));
  const first = head.find(l => { const n = (l.match(/\p{L}/gu) ?? []).length; return n >= 4 && n / l.length > .65 && !/ticket|facture|bienvenue|merci|t[ée]l|\brue\b|avenue|client|siret|caisse|date/i.test(l); });
  const name = mine?.name ?? shop?.[1] ?? (first ? first.replace(/[^\p{L}\d' &.-]/gu, '').trim().toLowerCase().replace(/(^|[ -])\p{L}/gu, c => c.toUpperCase()).slice(0, 40) : null);
  return { amount: amount > 0 ? amount : null, date: parseDate(lines.join('\n'), today), name: name || null, cat: mine?.cat ?? shop?.[2] ?? HINTS.find(h => h[0].test(low))?.[1] ?? null };
}

/** Photo -> image grise, redressée en lumière (les ombres gênent la lecture) */
async function prepare(file) {
  const img = await createImageBitmap(file, { imageOrientation: 'from-image' }), k = Math.min(1, 1500 / img.width, 3000 / img.height), w = Math.round(img.width * k), h = Math.round(img.height * k);
  const cv = Object.assign(document.createElement('canvas'), { width: w, height: h }), x = cv.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, w, h); img.close?.();
  const d = x.getImageData(0, 0, w, h), p = d.data, g = new Float32Array(w * h), I = new Float64Array((w + 1) * (h + 1));
  for (let i = 0; i < g.length; i++) g[i] = p[i * 4] * .3 + p[i * 4 + 1] * .59 + p[i * 4 + 2] * .11;
  for (let y = 0; y < h; y++) { let s = 0; for (let i = 0; i < w; i++) { s += g[y * w + i]; I[(y + 1) * (w + 1) + i + 1] = I[y * (w + 1) + i + 1] + s; } }
  const r = Math.max(12, Math.round(w / 28));
  for (let y = 0; y < h; y++) for (let i = 0; i < w; i++) {
    const a = Math.max(0, i - r), b = Math.min(w, i + r + 1), c = Math.max(0, y - r), e = Math.min(h, y + r + 1), W = w + 1;
    const m = (I[e * W + b] - I[c * W + b] - I[e * W + a] + I[c * W + a]) / ((b - a) * (e - c)), v = Math.max(0, Math.min(255, (g[y * w + i] / m - .55) * 640)), o = (y * w + i) * 4;
    p[o] = p[o + 1] = p[o + 2] = v;
  }
  x.putImageData(d, 0, 0); return cv;
}

let engine = null, tell = () => {};
/** onStep(0..1) suit le chargement puis la lecture */
export async function read(file, onStep, today, known) {
  tell = onStep;
  const base = new URL('ocr/', document.baseURI).href, cv = await prepare(file);
  engine ??= import('./ocr/tesseract.esm.min.js').then(m => (m.createWorker ?? m.default.createWorker)('fra', 1, { workerPath: base + 'worker.min.js', corePath: base + 'tesseract-core-simd-lstm.wasm.js', langPath: base.replace(/\/$/, ''), workerBlobURL: false,
    logger: m => tell(m.status === 'recognizing text' ? .3 + m.progress * .7 : Math.min(.28, .1 + m.progress * .15)) })).then(async w => { await w.setParameters({ tessedit_pageseg_mode: '6', preserve_interword_spaces: '1' }); return w; });
  try { const w = await engine, { data } = await w.recognize(cv); return parse(data.text, today, known); }
  catch (e) { engine = null; throw e; }
}
