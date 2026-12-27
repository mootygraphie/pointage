// Contrôle la clé auprès d'Enable Banking avant de l'installer : node verif.js cle.pem identifiant https://adresse/
import { readFileSync } from 'node:fs';
import { client } from './banque.js';
const [file, app, site] = process.argv.slice(2), stop = m => { console.error(m); process.exit(1); };
let a;
try { a = await client({ app, key: readFileSync(file, 'utf8'), fetch, now: Date.now })('GET', '/application'); }
catch (e) { stop(e.status === undefined ? 'Ce fichier .pem n’est pas une clé lisible.' : e.status ? `Enable Banking refuse cette clé (${e.status} ${e.eb}). Vérifie que c’est le bon fichier, sans l’avoir renommé.` : 'Enable Banking est injoignable. Réessaie dans quelques minutes.'); }
if (String(a.environment).toUpperCase() !== 'PRODUCTION') stop('Cette clé est celle d’un accès « Sandbox ». Il faut celui en « Production ».');
if (!a.active) stop('L’accès n’est pas encore « Active » dans Enable Banking.');
if (!a.redirect_urls?.includes(site)) stop(`L’adresse ${site} manque dans « Allowed redirect URLs » d’Enable Banking.`);
console.log('OK : clé valide, accès actif.');
