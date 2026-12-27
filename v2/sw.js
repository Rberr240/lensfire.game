// Installation sur l'écran d'accueil et jeu hors ligne (solo).
// Réseau d'abord : une nouvelle version publiée est toujours prise ; le cache ne sert que sans connexion.
const CACHE = 'lensfire-v1';
const CORE = ['./', 'index.html', 'css/style.css', 'manifest.webmanifest', 'assets/icon-192.png', 'js/main.js'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k.startsWith('lensfire-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin || r.headers.has('range')) return;
  if (/\/vendor\/(tasks-vision|models|spark)\//.test(u.pathname)) return; // très lourds : cache normal du navigateur
  const key = r.mode === 'navigate' ? new URL('./', self.registration.scope).href : r;
  // Code et pages toujours revérifiés : sinon, juste après une mise à jour, d'anciens et de nouveaux fichiers se mélangent.
  const code = r.mode === 'navigate' || /\.(m?js|css|html|json|webmanifest)$/.test(u.pathname);
  e.respondWith((code ? fetch(r, { cache: 'no-cache' }) : fetch(r)).then((res) => {
    if (res.ok && res.type === 'basic') { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(key, copy)).catch(() => {})); }
    return res;
  }).catch(async () => (await caches.match(key)) || Response.error()));
});
