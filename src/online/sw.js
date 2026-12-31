/* Dienst der Online-Seite: zeigt ohne Internet, was die Seite aufs Gerät geladen hat (offline.js).
   Er speichert selbst nichts. Alle Pläne liegen auch auf dem Gerät verschlüsselt. */
const BEREICH = self.registration.scope,
  LAGER = 'plan118 ' + BEREICH,
  FRIST = 4000; // bei schwachem Empfang nicht ewig warten

addEventListener('install', () => self.skipWaiting());
addEventListener('activate', e => e.waitUntil(self.clients.claim()));

async function vomGeraet(name) {
  if (!(await caches.has(LAGER))) return undefined;
  const lager = await caches.open(LAGER),
    stand = await lager.match(BEREICH + 'offline/stand');
  if (!stand) return undefined;
  const { paket } = await stand.json();
  if (name === 'paket.json')
    return Response.json(paket, { headers: { 'x-plan118': 'lokal', 'cache-control': 'no-store' } });
  // Teile von pdf.js fragt die Bibliothek ohne Fassung an
  const n = !name ? 'seite-' + paket.fassung : /\?|\.bin$/.test(name) ? name : `${name}?v=${paket.fassung}`;
  return lager.match(BEREICH + 'offline/' + n);
}
async function zuerstNetz(q, name) {
  let uhr;
  try {
    const r = await Promise.race([
      fetch(q),
      new Promise((_, f) => {
        uhr = setTimeout(f, FRIST, new Error('Frist'));
      })
    ]);
    if (r.ok || r.type === 'opaqueredirect') return r;
    return (await vomGeraet(name)) || r;
  } catch {
    return (await vomGeraet(name)) || fetch(q);
  } finally {
    clearTimeout(uhr);
  }
}

addEventListener('fetch', e => {
  const q = e.request,
    u = new URL(q.url);
  if (q.method !== 'GET' || !q.url.startsWith(BEREICH) || q.headers.has('x-laden')) return;
  const name = u.href.slice(BEREICH.length).split('#')[0];
  if (q.mode === 'navigate') {
    if (/^(index\.html)?(\?|$)/.test(name)) e.respondWith(zuerstNetz(q, ''));
  } else if (u.pathname.endsWith('/paket.json')) e.respondWith(zuerstNetz(q, 'paket.json'));
  // Diese Dateien ändern sich unter demselben Namen nie: Pläne heissen nach ihrem Inhalt, die Teile der Seite tragen ihre Fassung
  else if (name.endsWith('.bin')) e.respondWith(vomGeraet(name.split('/').pop()).then(r => r || fetch(q)));
  else e.respondWith(vomGeraet(name).then(r => r || fetch(q)));
});
