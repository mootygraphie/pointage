// Notifications locales. L'appli dépose la liste des rappels, le téléphone réveille ce fichier de temps en temps. Seules les alertes de déconnexion bancaire viennent du serveur (événement push).
const BOX = 'mooty-rappels', KEY = '/rappels.json';
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const read = async (c, k) => (await c.match(k))?.json().catch(() => null);
async function check() {
  const c = await caches.open(BOX), x = await read(c, KEY); if (!x) return;
  const now = new Date(), today = iso(now), seen = new Set(await read(c, '/vus.json') ?? []), limit = iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() + x.days)), out = [];
  for (const e of x.list) if (e.date >= today && e.date <= limit) out.push([`${e.date}|${e.title}`, e.title, `Prévu le ${new Date(`${e.date}T12:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}`, '/#mois']);
  if (x.recap && now.getDay() === 0 && today >= x.from) out.push([`bilan|${today}`, 'Ton bilan de la semaine est prêt', 'Moins d’une minute à parcourir', '/#defis']);
  for (const [k, title, body, url] of out) if (!seen.has(k)) { await self.registration.showNotification(title, { body, tag: k, icon: '/icon-192.png', lang: 'fr', data: url }); seen.add(k); }
  await c.put('/vus.json', new Response(JSON.stringify([...seen].slice(-60))));
}
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('periodicsync', e => { if (e.tag === 'rappels') e.waitUntil(check()); });
self.addEventListener('push', e => {
  const d = e.data?.json()?.data ?? {};
  e.waitUntil(self.registration.showNotification(d.title || 'Mooty Money', { body: d.body || 'Ouvre l’appli pour voir l’état de tes banques.', tag: d.key || 'banque', icon: '/icon-192.png', lang: 'fr', data: '/#mois' }));
});
self.addEventListener('notificationclick', e => { e.notification.close(); e.waitUntil(self.clients.matchAll({ type: 'window' }).then(l => l[0] ? l[0].focus() : self.clients.openWindow(e.notification.data || '/'))); });
