/* Jenseits der Kantonsgrenze: Gebäude, Strassen und Gewässer aus der Basiskarte des Bundes, damit dort kein weisser Fleck bleibt.
   Wassertiefen gibt es dort nicht. */
import { VectorTile } from '@mapbox/vector-tile';
import Pbf from 'pbf';
import { ZELLE, kasten } from './geo.js';
import { kachel, nebeneinander } from './quellen.js';

const ZOOM = 14,
  WELT = 20037508.342789244,
  SEITE = (2 * WELT) / 2 ** ZOOM;
// Breite in Metern. Was fehlt, wird nicht gezeichnet.
const BREITE = {
  motorway: 10,
  trunk: 10,
  primary: 8,
  secondary: 7,
  tertiary: 6,
  minor: 5,
  service: 4,
  track: 3,
  footway: 2,
  path: 1.5
};
// Teile einer Linie, die im weissen Fleck liegen. Geprüft wird etwa jede Rasterzelle.
function stuecke(l, weiss) {
  const aus = [];
  let da = null;
  const ende = () => {
    if (da?.length > 1) aus.push(da);
    da = null;
  };
  for (let i = 1; i < l.length; i++) {
    const [a, b] = l[i - 1],
      [c, d] = l[i],
      n = Math.max(1, Math.ceil(Math.hypot(c - a, d - b) / ZELLE));
    for (let s = i > 1 ? 1 : 0; s <= n; s++) {
      const p = [a + ((c - a) * s) / n, b + ((d - b) * s) / n];
      if (weiss(p)) (da ??= []).push(p);
      else ende();
    }
  }
  ende();
  return aus;
}
/* gedeckt: Raster R mit 1, wo der Kanton Flächen liefert. Liefert {haus, wasser: Ringe, bach: Linien, weg: {Breite: Linien}, bahn: Linien} */
export async function bundLaden(R, gedeckt) {
  const { g } = R,
    zelle = ([x, y]) => {
      const i = Math.floor((x - g[0]) / ZELLE),
        j = Math.floor((g[3] - y) / ZELLE);
      return i < 0 || j < 0 || i >= R.w || j >= R.h ? -1 : j * R.w + i;
    },
    weiss = p => {
      const z = zelle(p);
      return z >= 0 && !gedeckt[z];
    },
    welt = p => proj4('EPSG:2056', 'EPSG:3857', p),
    lv = p => proj4('EPSG:3857', 'EPSG:2056', p),
    aus = { haus: [], wasser: [], bach: [], weg: {}, bahn: [] },
    kacheln = new Set();
  // Feine Nähte zwischen den Flächen des Kantons zählen nicht als Fleck
  for (let y = g[1] + 12; y < g[3] - 12; y += 20)
    for (let x = g[0] + 12; x < g[2] - 12; x += 20)
      if (
        [
          [0, 0],
          [8, 0],
          [-8, 0],
          [0, 8],
          [0, -8]
        ].every(([a, b]) => weiss([x + a, y + b]))
      ) {
        const [e, n] = welt([x, y]);
        kacheln.add(`${Math.floor((e + WELT) / SEITE)}/${Math.floor((WELT - n) / SEITE)}`);
      }
  await nebeneinander([...kacheln], 4, async k => {
    const [kx, ky] = k.split('/').map(Number),
      t = new VectorTile(new Pbf(new Uint8Array(await kachel(ZOOM, kx, ky)))),
      jede = (name, f) => {
        const e = t.layers[name];
        for (let i = 0; i < (e?.length || 0); i++) {
          const o = e.feature(i),
            m = SEITE / e.extent;
          f(
            o.properties,
            o.loadGeometry().map(r => r.map(p => lv([kx * SEITE - WELT + p.x * m, WELT - ky * SEITE - p.y * m]))),
            o.type
          );
        }
      };
    jede('building', (p, l) => {
      const b = kasten(l[0]);
      if (weiss([(b[0] + b[2]) / 2, (b[1] + b[3]) / 2])) aus.haus.push(l);
    });
    jede('water', (p, l) => p.class !== 'pool' && l.some(r => r.some(weiss)) && aus.wasser.push(l));
    jede('waterway', (p, l) => {
      if (['stream', 'river'].includes(p.class) && !p.brunnel) aus.bach.push(...l.flatMap(r => stuecke(r, weiss)));
    });
    jede('transportation', (p, l) => {
      if (p.brunnel === 'tunnel' || p.subclass === 'steps') return;
      const teile = () => l.flatMap(r => stuecke(r, weiss));
      if (['rail', 'transit'].includes(p.class)) aus.bahn.push(...teile());
      else if (BREITE[p.class]) (aus.weg[BREITE[p.class]] ??= []).push(...teile());
    });
  });
  return aus;
}
