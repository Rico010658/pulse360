export const dynamic = 'force-static';
const SW = `
const V = '${process.env.NEXT_PUBLIC_VERSION}', APP = 'c360-app-' + V, PHOTOS = 'c360-photos', DONNEES = 'c360-donnees';
const FIXES = ['/', '/manifest.webmanifest', '/icones/icone-192.png', '/icones/apple.png'];
self.addEventListener('install', (e) => e.waitUntil((async () => {
  const c = await caches.open(APP);
  const r = await fetch('/', { cache: 'reload' }); if (!r.ok) throw new Error('page indisponible');
  const html = await r.clone().text(); await c.put('/', r);
  const js = [...new Set([...html.matchAll(/\\/_next\\/static\\/[^"'\\\\\\s)]+/g)].map((m) => m[0]))];
  await c.addAll([...FIXES.slice(1), ...js]);
})()));
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('c360-app-') && k !== APP) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('message', (e) => { if (e.data === 'appliquer') self.skipWaiting(); });
const garder = async (nom, req, r, max) => { const c = await caches.open(nom); await c.put(req, r); if (max) { const k = await c.keys(); for (const x of k.slice(0, Math.max(0, k.length - max))) await c.delete(x); } };
self.addEventListener('fetch', (e) => {
  const q = e.request, u = new URL(q.url);
  if (q.method !== 'GET') return;
  if (u.origin === location.origin) {
    if (u.pathname.startsWith('/admin') || (u.pathname.startsWith('/api/') && u.pathname !== '/api/recettes' && !u.pathname.startsWith('/api/photos/'))) return;
    if (q.mode === 'navigate') { e.respondWith(caches.match('/', { cacheName: APP }).then((r) => r || fetch(q))); return; }
    if (u.pathname.startsWith('/_next/static/') || FIXES.includes(u.pathname) || u.pathname.startsWith('/icones/')) {
      e.respondWith(caches.match(q).then((r) => r || fetch(q).then((n) => { if (n.ok) e.waitUntil(garder(APP, q, n.clone())); return n; }))); return;
    }
    if (u.pathname.startsWith('/data/') || u.pathname === '/api/recettes') {
      e.respondWith(fetch(q).then((n) => { if (n.ok) e.waitUntil(garder(DONNEES, u.pathname, n.clone())); return n; }).catch(() => caches.match(u.pathname, { cacheName: DONNEES }).then((r) => r || Response.error()))); return;
    }
  }
  if (q.destination === 'image' && (u.pathname.startsWith('/api/photos/') || u.pathname.startsWith('/photos/') || u.origin !== location.origin))
    e.respondWith(caches.match(q, { cacheName: PHOTOS }).then((r) => r || fetch(q).then((n) => { if (n.ok || n.type === 'opaque') e.waitUntil(garder(PHOTOS, q, n.clone(), 400)); return n; })));
});
`;
export const GET = () => new Response(SW, { headers: { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-cache' } });
