/* App und Offline: lädt die verschlüsselten Dateien aufs Gerät und hält sie aktuell.
   Alles liegt in einem Lager. «offline/stand» sagt, welches Paket vollständig da ist, und wird erst am Schluss geschrieben.
   Bricht das Laden ab, gilt darum weiter der bisherige Stand, und beim nächsten Mal fehlt nur noch der Rest. */
/* exported Offline */
/* global Offline:off */
const Offline = (() => {
  const BEREICH = new URL('./', location.href).href,
    NAME = 'plan118 ' + BEREICH,
    KARTE = NAME + ' karte',
    ORT = BEREICH + 'offline/',
    KARTENDIENST = /^https:\/\/vectortiles\d?\.geo\.admin\.ch\//,
    geht = 'serviceWorker' in navigator && 'caches' in window;
  let stand = null;

  if (geht) navigator.serviceWorker.register('sw.js').catch(e => console.warn(e));

  async function lesen() {
    if (!geht) return null;
    const r = (await caches.has(NAME)) && (await (await caches.open(NAME)).match(ORT + 'stand'));
    stand = r ? await r.json() : null;
    return stand;
  }
  const kurz = n => n.split('/').pop(),
    ordnen = n => (n.endsWith('.bin') ? kurz(n) : n);

  // Alle Dateien eines Pakets, mit Grösse in Bytes
  function dateien(paket, V, umfang) {
    const l = [[paket.verzeichnis, 0], ...paket.seite];
    for (const x of V.l) {
      if (x.blatt) l.push([x.blatt, x.gross || 0]);
      if (umfang === 'alles') for (const p of x.pdf) l.push([p.datei, p.mb * 1e6]);
    }
    return l;
  }
  async function fehlend(paket, V, umfang) {
    // Öffnen würde ein leeres Lager anlegen, auch wenn niemand etwas laden will
    const vorhanden = (await caches.has(NAME)) ? await (await caches.open(NAME)).keys() : [],
      da = new Set(vorhanden.map(q => q.url)),
      l = dateien(paket, V, umfang).filter(([n]) => !da.has(ORT + ordnen(n)));
    return { l, gross: l.reduce((a, x) => a + x[1], 0) };
  }

  /* ---------- Basiskarte ----------
     Rund um die Pläne kommt die Karte von swisstopo mit. Fehlt sie, zeigt die Seite ohne Internet nur die Punkte. */
  const ohneNummer = u => u.replace(KARTENDIENST, 'https://vectortiles.geo.admin.ch/');
  function kacheln(orte, bis) {
    const l = [];
    if (!orte.length) return l;
    const xs = orte.map(p => p[0]),
      ys = orte.map(p => p[1]),
      rand = 0.02,
      spalte = (x, n) => Math.floor(((x + 180) / 360) * n),
      zeile = (y, n) => Math.floor(((1 - Math.asinh(Math.tan((y * Math.PI) / 180)) / Math.PI) / 2) * n);
    for (let z = 0; z <= bis; z++) {
      const n = 2 ** z,
        neu = [];
      for (let x = spalte(Math.min(...xs) - rand, n); x <= spalte(Math.max(...xs) + rand, n); x++)
        for (let y = zeile(Math.max(...ys) + rand, n); y <= zeile(Math.min(...ys) - rand, n); y++) neu.push([z, x, y]);
      if (l.length + neu.length > 500) break; // ein sehr grosses Gebiet kommt gröber mit
      l.push(...neu);
    }
    return l;
  }
  const schriften = o =>
    Array.isArray(o)
      ? o.length && o.every(x => typeof x === 'string') && !/^(get|literal|match|zoom)$/.test(o[0])
        ? [o.join(',')]
        : o.flatMap(schriften)
      : [];
  async function karteLaden(adresse, orte, signal) {
    const lager = await caches.open(KARTE),
      hol = async u => {
        const r = await fetch(u, { signal });
        if (r.ok) await lager.put(ohneNummer(u), r.clone());
        return r;
      },
      stil = await (await hol(adresse)).json(),
      l = [];
    for (const q of Object.values(stil.sources)) {
      const t = q.url ? await (await hol(q.url)).json() : q;
      if (t.tiles)
        for (const [z, x, y] of kacheln(orte, Math.min(t.maxzoom ?? 14, 14)))
          if (z >= (t.minzoom || 0)) l.push(t.tiles[0].replace('{z}', z).replace('{x}', x).replace('{y}', y));
    }
    for (const s of [stil.sprite].flat().filter(Boolean))
      for (const e of ['.json', '.png', '@2x.json', '@2x.png']) l.push((s.url || s) + e);
    if (stil.glyphs)
      for (const f of new Set(stil.layers.flatMap(x => schriften(x.layout?.['text-font']))))
        for (const b of ['0-255', '256-511', '8192-8447'])
          l.push(stil.glyphs.replace('{fontstack}', encodeURI(f)).replace('{range}', b));
    await nacheinander(l, 6, u => hol(u).catch(e => signal.aborted && Promise.reject(e)));
  }
  // Fragt die Karte nach einer Datei, kommt sie vom Gerät, sonst aus dem Netz
  let protokoll = false;
  function karteUmleiten() {
    if (!stand?.karte) return undefined;
    if (!protokoll) {
      protokoll = true;
      maplibregl.addProtocol('geraet', async ({ url, type }, abbruch) => {
        const u = url.replace('geraet://', 'https://'),
          r = (await (await caches.open(KARTE)).match(ohneNummer(u))) || (await fetch(u, { signal: abbruch.signal }));
        if (!r.ok) throw new Error('Karte: Fehler ' + r.status);
        return { data: type === 'json' ? await r.json() : await r.arrayBuffer() };
      });
    }
    return u => ({ url: KARTENDIENST.test(u) ? u.replace('https://', 'geraet://') : u });
  }

  async function nacheinander(l, zugleich, f) {
    const rest = l.values();
    await Promise.all(
      Array.from({ length: zugleich }, async () => {
        for (const x of rest) await f(x);
      })
    );
  }
  async function laden({ paket, V, umfang, karte, melden, signal }) {
    const lager = await caches.open(NAME),
      { l, gross } = await fehlend(paket, V, umfang);
    let fertig = 0,
      wach = null;
    try {
      // Mit dunklem Bildschirm hält das Handy den Download an
      wach = await navigator.wakeLock?.request('screen').catch(() => null);
      await navigator.storage?.persist?.().catch(() => false);
      melden(0, gross);
      await nacheinander(l, 4, async ([n, b]) => {
        const r = await fetch(n === 'seite-' + paket.fassung ? './' : n, {
          cache: n.endsWith('.bin') ? 'no-store' : 'no-cache',
          headers: { 'x-laden': '1' },
          signal
        });
        if (!r.ok) throw new Error('Auf dem Webserver fehlt eine Datei. Bitte später nochmals versuchen.');
        const d = await r.blob();
        if (n.startsWith('seite-') && !(await d.text()).includes('v=' + paket.fassung))
          throw new Error('Auf dem Webserver wird gerade ein neues Paket abgelegt. Bitte später nochmals versuchen.');
        await lager.put(
          ORT + ordnen(n),
          new Response(d, { headers: { 'content-type': r.headers.get('content-type') || '' } })
        );
        fertig += b;
        melden(fertig, gross);
      });
      const mitKarte = await karteLaden(karte, V.l.map(x => x.pos).filter(Boolean), signal).then(
        () => true,
        e => {
          if (signal.aborted) throw e;
          console.warn(e);
          return !!stand?.karte;
        }
      );
      const neu = { paket, umfang, stand: V.stand, karte: mitKarte };
      await lager.put(ORT + 'stand', Response.json(neu));
      stand = neu;
      const noetig = new Set([ORT + 'stand', ...dateien(paket, V, umfang).map(([n]) => ORT + ordnen(n))]);
      for (const q of await lager.keys()) if (!noetig.has(q.url)) await lager.delete(q);
    } catch (e) {
      if (e.name === 'QuotaExceededError')
        throw new Error('Auf dem Gerät ist zu wenig Platz. Bitte Platz schaffen oder ohne PDF laden.', { cause: e });
      if (e instanceof TypeError)
        throw new Error('Die Verbindung ist abgebrochen. Beim nächsten Mal fehlt nur noch der Rest.', { cause: e });
      throw e;
    } finally {
      wach?.release().catch(() => {});
    }
  }
  async function loeschen() {
    stand = null;
    await Promise.all([caches.delete(NAME), caches.delete(KARTE)]);
  }
  return { geht, lesen, laden, loeschen, fehlend, karteUmleiten, stand: () => stand };
})();
