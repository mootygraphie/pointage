import test from 'node:test'; import assert from 'node:assert/strict'; import { parse } from '../public/ticket.js';
const T = '2027-02-20', p = (s, k) => { const { amount, date, name, cat } = parse(s, T, k); return [amount, date, name, cat]; };
test('tickets de caisse', () => {
  assert.deepEqual(p('CARREFOUR MARKET\n12 rue des Lilas\nPATES 1,35 €\nCAFE 4,89 €\nSOUS TOTAL 22,34\nTOTAL 3 ARTICLES 22,34 €\nTVA 5,5% 1,16\nCB 22,34\nLe 14/02/2027 18:32'), [22.34, '2027-02-14', 'Carrefour', 'Courses']);
  assert.deepEqual(p('LE PETIT BISTROT\n2 couverts\nMenu 2 x 19.50 39.00\nTOTAL HT 35.45\nTVA 10% 3.55\nTOTAL TTC 39.00 EUR\n03-02-27'), [39, '2027-02-03', 'Le Petit Bistrot', 'Restos']);
  assert.deepEqual(p('TotalEnergies\nSP95-E10 28,41 L x 1,799\nMONTANT REEL 51,11 EUR\n1 fév 2027'), [51.11, '2027-02-01', 'TotalEnergies', 'Essence']);
  assert.deepEqual(p('LIDL\nTotal\n1 204,90\nEspèces 1250,00\nRendu 45,10\nDLC 30/06/2027'), [1204.9, null, 'Lidl', 'Courses']);
  assert.deepEqual(p('CHEZ NOUS SARL\nTOTAL 1O,50', new Map([['chez nous', { name: 'Chez nous', cat: 'Loisirs' }]])), [10.5, null, 'Chez nous', 'Loisirs']);
  assert.deepEqual(p('~~ ..'), [null, null, null, null]);
});
