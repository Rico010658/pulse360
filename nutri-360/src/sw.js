/* Service worker de NUTRI 360. Ne met en cache que les fichiers de l'application : jamais de réponse d'API ni de donnée personnelle. */
const PRE = 'nutri360-', NOM = PRE + '__VERSION__', SOCLE = __SOCLE__, SUITE = __SUITE__;
const remplir = async (l) => { const c = await caches.open(NOM); for (let i = 0; i < l.length; i += 12) await Promise.all(l.slice(i, i + 12).map(async (u) => { if (await c.match(u)) return; const r = await fetch(u, { cache: 'no-cache' }); if (!r.ok) throw new Error(u); await c.put(u, r); })); };
self.addEventListener('install', (e) => e.waitUntil(remplir(SOCLE)));
self.addEventListener('activate', (e) => e.waitUntil((async () => { for (const k of await caches.keys()) if (k.startsWith(PRE) && k !== NOM) await caches.delete(k); await self.clients.claim(); })()));
self.addEventListener('message', (e) => { if (e.data === 'activer') self.skipWaiting(); });
let enCours = false;
const manque = async () => (await (await caches.open(NOM)).keys()).length < SOCLE.length + SUITE.length;
self.addEventListener('fetch', (e) => {
  const r = e.request, u = new URL(r.url), portee = new URL(self.registration.scope); if (r.method !== 'GET' || u.origin !== portee.origin || !u.pathname.startsWith(portee.pathname)) return;
  e.respondWith((async () => {
    const c = await caches.open(NOM), cle = r.mode === 'navigate' ? './' : u.pathname.slice(portee.pathname.length), v = await c.match(cle); if (v) return v;
    const n = await fetch(r); if (n.ok && (SOCLE.includes(cle) || SUITE.includes(cle))) await c.put(cle, n.clone()); return n;
  })());
  // Une autre application du même domaine peut avoir vidé les caches : on reconstruit le nôtre sans bloquer l'affichage.
  if (r.mode === 'navigate' && !enCours) { enCours = true; e.waitUntil(manque().then((m) => m && remplir([...SOCLE, ...SUITE])).catch(() => undefined).then(() => { enCours = false; })); }
});
