/* Karten in Schweizer Koordinaten (LV95). karte={e,n,b,basis,el:[],bg:{id,e,n,b,v},eigen}. Eigene Bilder nutzen denselben Aufbau mit gedachten Metern. */
import { ROTB } from '../farben.js';
import { OSM_MAX, OSM_QUELLE, OSM_URL } from '../../teile/grundkarten.js';
import { EB } from '../../teile/ebenen/anschluss.js';
import { SYM } from '../../teile/signaturen.js';
import '../../teile/verkehr.js'; // ergänzt SYM
import { el, lies, neueId, schreibe } from '../grund.js';
import { KE, keHolen } from './editor.js';
import { keFeld } from './felder.js';
import { zustand } from '../zustand.js';
import { gebiet, zugaengeErgaenzen } from '../../teile/organisation.js';

const OSM_GROSS = 1.5;
export const BASEN = {
  basemap: ['Basiskarte (Basemap)', 'ch.swisstopo.basemap.vt', '© swisstopo'],
  hell: ['Basiskarte hell', 'ch.swisstopo.lightbasemap.vt', '© swisstopo'],
  av: ['AV hell', 'ch.kantone.cadastralwebmap-farbe', 'Amtliche Vermessung: © Kantone, swisstopo'],
  avf: ['AV farbig', 'ch.kantone.cadastralwebmap-farbe', 'Amtliche Vermessung: © Kanton Zürich, Kantone, swisstopo'],
  landes: ['Landeskarte', 'ch.swisstopo.pixelkarte-farbe', '© swisstopo'],
  osm: ['Swiss OSM', '', OSM_QUELLE],
  luft: ['Luftbild', 'ch.swisstopo.swissimage', '© swisstopo']
};
export const STRICHE = { sperre: ['Sperre', ROTB], linie: ['Linie', '#111111'], pfeil: ['Pfeil', ROTB] };
// Bis 0.12.1 speicherte die Auswahl «Rot» den Text «undefined»
export const strichfarbe = e => (e.farbe === 'undefined' ? ROTB : e.farbe || STRICHE[e.typ]?.[1]);
export const FARBEN = [
  [ROTB, 'Rot'],
  ['#111111', 'Schwarz'],
  ['#0070c0', 'Blau'],
  ['#00943d', 'Grün'],
  ['#ee7f00', 'Orange']
];
export const KARTENSYM = Object.entries(SYM).filter(([, d]) => !d.kreis && !d.masse && d.z);
export const bilder = new Map(); // id -> {url, bild}
export async function bildLaden(id, url) {
  if (bilder.get(id)?.bild) return bilder.get(id);
  const b = { url, bild: await createImageBitmap(await (await fetch(url)).blob()) };
  bilder.set(id, b);
  return b;
}
export const bildDazu = async url => {
  const id = neueId();
  await bildLaden(id, url);
  return id;
};
// Swiss OSM gibt es nur als Web-Mercator-Kacheln: jede einzeln laden und an ihre Lage in LV95 zeichnen (im kleinen Ausschnitt genügt affin)
const lvVonKachel = (x, y, z) => {
  const n = 2 ** z;
  return proj4('EPSG:4326', 'EPSG:2056', [
    (x / n) * 360 - 180,
    (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / n))) * 180) / Math.PI
  ]);
};
export async function osmBild(k, h, px, H, signal) {
  const S = px / k.b,
    wgs = (e, n) => proj4('EPSG:2056', 'EPSG:4326', [e, n]),
    kachel = ([lon, lat], z) => {
      const n = 2 ** z,
        b = (lat * Math.PI) / 180;
      return [((lon + 180) / 360) * n, ((1 - Math.asinh(Math.tan(b)) / Math.PI) / 2) * n];
    };
  const z = Math.min(
    OSM_MAX,
    Math.max(8, Math.round(Math.log2((40075017 * Math.cos((47.4 * Math.PI) / 180) * S) / (256 * OSM_GROSS))))
  );
  const ecken = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1]
    ].map(([a, b]) => kachel(wgs(k.e + (a * k.b) / 2, k.n + (b * h) / 2), z)),
    r = i => [Math.floor(Math.min(...ecken.map(p => p[i]))), Math.floor(Math.max(...ecken.map(p => p[i])))],
    [x0, x1] = r(0),
    [y0, y1] = r(1);
  const c = el('canvas', { width: px, height: H }),
    x = c.getContext('2d');
  x.fillStyle = '#fff';
  x.fillRect(0, 0, px, H);
  x.imageSmoothingQuality = 'high';
  const auf = ([e, n]) => [(e - k.e) * S + px / 2, (k.n - n) * S + H / 2],
    l = [];
  for (let X = x0; X <= x1; X++) for (let Y = y0; Y <= y1; Y++) l.push([X, Y]);
  await Promise.all(
    l.map(async ([X, Y]) => {
      let a;
      try {
        a = await fetch(OSM_URL.replace('{z}', z).replace('{x}', X).replace('{y}', Y), { signal });
      } catch (e) {
        if (e.name === 'AbortError') throw e;
        throw new Error('Swiss OSM ist nicht erreichbar. Besteht eine Internetverbindung?', { cause: e });
      }
      if (!a.ok || !/image/.test(a.headers.get('content-type')))
        throw new Error('Swiss OSM liefert für diesen Ausschnitt keine Karte.');
      const b = await createImageBitmap(await a.blob()),
        p = auf(lvVonKachel(X, Y, z)),
        q = auf(lvVonKachel(X + 1, Y, z)),
        s = auf(lvVonKachel(X, Y + 1, z)),
        w = b.width;
      x.setTransform((q[0] - p[0]) / w, (q[1] - p[1]) / w, (s[0] - p[0]) / w, (s[1] - p[1]) / w, p[0], p[1]);
      x.drawImage(b, 0, 0, w + 0.6, w + 0.6);
    })
  ); // leicht überlappend, sonst feine Fugen
  x.setTransform(1, 0, 0, 1, 0, 0);
  return c;
}
// Die Basemap gibt es nur als Vektorkarte: MapLibre zeichnet sie unsichtbar, danach wird sie genau auf LV95 gelegt
export async function vektorBild(k, h, px, H, signal) {
  const F = 2,
    rand = 1.03,
    W = Math.round((px / F) * rand),
    HH = Math.round((H / F) * rand),
    wgs = (a, b) => proj4('EPSG:2056', 'EPSG:4326', [k.e + a, k.n + b]),
    mitte = wgs(0, 0),
    kos = Math.cos((mitte[1] * Math.PI) / 180),
    nord = wgs(0, 100);
  const drehung = (Math.atan2((nord[0] - mitte[0]) * kos, nord[1] - mitte[1]) * 180) / Math.PI,
    zoom = Math.log2((40075017 * kos * (px / F)) / (512 * k.b)),
    div = el('div');
  div.style.cssText = `position:fixed;left:-9000px;top:0;width:${W}px;height:${HH}px`;
  document.body.append(div);
  let m;
  try {
    m = new maplibregl.Map({
      container: div,
      style: `https://vectortiles.geo.admin.ch/styles/${BASEN[k.basis][1]}/style.json`,
      center: mitte,
      zoom,
      bearing: drehung,
      maxZoom: 24,
      interactive: false,
      attributionControl: false,
      fadeDuration: 0,
      pixelRatio: F,
      canvasContextAttributes: { preserveDrawingBuffer: true }
    });
    await new Promise((r, x) => {
      const weg = () => x(new DOMException('abgebrochen', 'AbortError')),
        t = setTimeout(
          () => x(new Error('Die Basiskarte wurde nicht rechtzeitig geladen. Bitte nochmals versuchen.')),
          45000
        );
      if (signal?.aborted) weg();
      signal?.addEventListener(
        'abort',
        () => {
          clearTimeout(t);
          weg();
        },
        { once: true }
      );
      m.on('error', e => {
        console.warn(e.error);
        clearTimeout(t);
        x(new Error('Die Basiskarte von swisstopo ist nicht vollständig geladen. Besteht eine Internetverbindung?'));
      });
      m.once('idle', () => {
        clearTimeout(t);
        r();
      });
    });
    const c = el('canvas', { width: px, height: H }),
      x = c.getContext('2d'),
      q = m.getCanvas(),
      f = q.width / W,
      pt = (a, b) => {
        const p = m.project(wgs(a, b));
        return [p.x * f, p.y * f];
      },
      o = pt(-k.b / 2, h / 2),
      r = pt(k.b / 2, h / 2),
      u = pt(-k.b / 2, -h / 2);
    x.fillStyle = '#fff';
    x.fillRect(0, 0, px, H);
    x.setTransform(
      new DOMMatrix([
        (r[0] - o[0]) / px,
        (r[1] - o[1]) / px,
        (u[0] - o[0]) / H,
        (u[1] - o[1]) / H,
        o[0],
        o[1]
      ]).inverse()
    );
    x.drawImage(q, 0, 0);
    x.setTransform(1, 0, 0, 1, 0, 0);
    return c;
  } finally {
    m?.remove();
    div.remove();
  }
}
// Ausschnitt bei swisstopo holen. v = Höhe geteilt durch Breite
// Eigene Kartenebenen werden wie die Grundkarte fest ins Bild gezeichnet: ein freigegebenes Konzept ändert sich nicht, wenn der Dienst ändert
Object.assign(EB, {
  orte: () => zustand.einst.orte || [],
  lies: (n, frisch) => lies(zustand.wurzel, n, frisch),
  schreibe: (n, t) => schreibe(zustand.wurzel, n, t).then(() => parent.Huelle?.grundlagenGeaendert('einsatzkonzept')),
  dienste: zugaengeErgaenzen,
  gebiet: () => gebiet(),
  geaendert() {
    if (KE.k && !KE.k.eigen) {
      if (KE.k.ebenen?.length) delete KE.k.bg;
      keFeld();
      keHolen();
    }
  },
  probe: () =>
    KE.k && !KE.k.eigen
      ? [KE.k.e - KE.k.b / 2, KE.k.n - (KE.k.b * KE.v) / 2, KE.k.e + KE.k.b / 2, KE.k.n + (KE.k.b * KE.v) / 2]
      : null
});
