// Keeps a copy so the app opens without internet. Online it always takes the newest file,
// so nobody is stuck on an old version. Other apps' copies on this address are left alone.
const BUILD = '20270101-j1', MINE = 'sandwake-', SHELF = MINE + BUILD;
const CORE = ['./', 'style.css', 'app.webmanifest', 'logo.svg', ...['app', 'deck', 'words', 'route', 'shapes', 'letters', 'keep', 'live', 'trace', 'photo', 'helper'].map(n => `js/${n}.js`),
  'fonts/ComicRelief-Bold.ttf', 'sounds/heart-stethoscope.wav', 'sounds/heart-close.wav', 'gallery/index.json', 'gallery/level.thr'];

oninstall = e => { skipWaiting(); e.waitUntil(caches.open(SHELF).then(s => Promise.allSettled(CORE.map(async f => { const r = await fetch(f, { cache: 'no-cache' }); if (r.ok) await s.put(f, r); })))); };
onactivate = e => e.waitUntil((async () => {
  for (const name of await caches.keys()) if (name.startsWith(MINE) && name !== SHELF) await caches.delete(name);
  await clients.claim();
})());
onfetch = e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(registration.scope)) return;
  const plain = e.request.url.split('?')[0];
  e.respondWith((async () => {
    const shelf = await caches.open(SHELF);
    try {
      const fresh = await fetch(plain, { cache: 'no-cache' });          // asks "changed?", so it stays cheap
      if (fresh.ok) e.waitUntil(shelf.put(plain, fresh.clone()));
      return fresh;
    } catch (offline) {
      const kept = await shelf.match(plain) || (e.request.mode === 'navigate' && await shelf.match('./'));
      if (kept) return kept;
      throw offline;
    }
  })());
};
// A tap on "finished" brings the app forward.
onnotificationclick = e => { e.notification.close(); e.waitUntil((async () => { const open = await clients.matchAll({ type: 'window', includeUncontrolled: true }), here = open.find(c => c.url.startsWith(registration.scope)); return here ? here.focus() : clients.openWindow('./'); })()); };
