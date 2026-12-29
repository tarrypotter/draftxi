/* DRAFT XI · 화면은 네트워크 먼저, 끊기면 저장해 둔 것. 버전을 올리면 새로 받는다 */
const VERSION = 'draftxi-v3.0.1';
const CORE = ['./', 'index.html', 'css/plus.css?v=31', 'js/live.js?v=31', 'js/plus.js?v=31', 'js/boot.js?v=31',
  'tournaments/core.js?v=31', 'tournaments/legend-cup.js?v=31', 'tournaments/nat-2627.js?v=31', 'tournaments/nat-legend.js?v=31', 'tournaments/league-2627.js?v=31',
  'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'icons/favicon-32.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(CORE.map(u => new Request(u, {cache:'reload'})))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('draftxi-') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if(r.method !== 'GET' || u.origin !== location.origin || !u.href.startsWith(self.registration.scope)) return;
  if(r.mode === 'navigate'){
    e.respondWith(fetch(r).then(x => { if(x.ok && u.pathname.endsWith('/')){ const c = x.clone(); caches.open(VERSION).then(k => k.put('./', c)); } return x; }).catch(() => caches.match('./', {ignoreSearch:true})));
    return;
  }
  e.respondWith(caches.match(r).then(h => h || fetch(r).then(x => { if(x.ok){ const c = x.clone(); caches.open(VERSION).then(k => k.put(r, c)); } return x; })));
});
