/* ---------- Koordinaten: alles rechnet in LV95-Metern ---------- */
import { ABC, BORS0, borsName } from '../teile/borsraster.js';
import { rund } from '../teile/kartenblatt.js';
import { BASIS } from './grundkarten.js';

export { kachelAdresse, mercAnpassung, naechster, rund, zoomBei } from '../teile/kartenblatt.js';

export const lv = ll => proj4('WGS84', 'EPSG:2056', [ll[0], ll[1]]),
  wgs = p => proj4('EPSG:2056', 'WGS84', [p[0], p[1]]);
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const laenge = g => {
  let s = 0;
  for (let i = 1; i < g.length; i++) s += dist(g[i - 1], g[i]);
  return s;
};
export const PT = 0.000352778; // Meter pro Punkt auf Papier
// Stück einer Linie zwischen zwei Längen
export function stueck(g, a, b) {
  const r = [];
  let s = 0;
  for (let i = 1; i < g.length; i++) {
    const l = dist(g[i - 1], g[i]);
    if (l) {
      const pt = t =>
        rund([g[i - 1][0] + ((g[i][0] - g[i - 1][0]) * t) / l, g[i - 1][1] + ((g[i][1] - g[i - 1][1]) * t) / l]);
      if (s + l > a && s < b) {
        if (!r.length) r.push(pt(Math.max(0, a - s)));
        r.push(pt(Math.min(l, b - s)));
      }
    }
    s += l;
  }
  return r;
}

export const bors = borsName;
// Umkehrung: «H2 W0 C5», «W0 C5» oder mit 20-m-Feld. Ohne Anfang gilt das Feld, das der Ansicht am nächsten liegt.
export function borsSuchen(t, nah) {
  t = t.trim().toUpperCase().replace(/\s+/g, ' ');
  const g0 = bors(nah, 26000),
    teil = t.split(' '),
    gross =
      teil[0].length === 2 &&
      Math.abs(ABC.indexOf(teil[0][0]) - ABC.indexOf(g0[0])) < 2 &&
      Math.abs(teil[0][1] - g0.slice(1)) < 2 &&
      teil[0][1] > 0 &&
      teil.length > 1; // «W0 C5» beginnt mit dem Kilometerfeld, «H2 W0» mit dem grossen Feld
  const m = (gross ? t : '- ' + t).match(
    /^(?:([A-Z])(\d{1,2})\s+|- )([A-Z])(\d{1,2})(?:\s+([A-J])(\d))?(?:\s+([A-E])([0-4]))?$/
  );
  if (!m || +m[4] > 25) return null;
  const i = c => ABC.indexOf(c);
  const eck = (c, z) => {
    let x = BORS0[0] + c * 26000 + i(m[3]) * 1000,
      y = BORS0[1] - z * 26000 - m[4] * 1000,
      g = 1000;
    if (m[5]) {
      x += i(m[5]) * 100;
      y -= m[6] * 100;
      g = 100;
    }
    if (m[7]) {
      if (!m[5]) return null;
      x += i(m[7]) * 20;
      y -= m[8] * 20;
      g = 20;
    }
    return { x, y: y - g, g, m: [x + g / 2, y - g / 2] };
  };
  if (m[1]) return eck(i(m[1]) - 7, m[2] - 1);
  const c0 = Math.floor((nah[0] - BORS0[0]) / 26000),
    z0 = Math.floor((BORS0[1] - nah[1]) / 26000);
  let b = null;
  for (const c of [c0 - 1, c0, c0 + 1])
    for (const z of [z0 - 1, z0, z0 + 1]) {
      const f = eck(c, z);
      if (f && (!b || dist(f.m, nah) < dist(b.m, nah))) b = f;
    }
  return b;
}
// Hintergrund als Stil: auf Wunsch ohne Namen, damit Raster und Zeichen mehr Platz haben. Nummern und Höhen bleiben.
const stile = {};
export async function stilHolen(k) {
  const q = BASIS[k.basis].style;
  if (typeof q !== 'string') return q;
  const s = structuredClone(
    await (stile[q] ??= fetch(q)
      .then(r => {
        if (!r.ok) throw new Error('Die Basiskarte antwortet nicht.');
        return r.json();
      })
      .catch(e => {
        delete stile[q];
        throw e;
      }))
  );
  if (k.namen === false)
    s.layers = s.layers.filter(
      l => l.type !== 'symbol' || !/label|place|poi|name/i.test(l.id) || /number|contour|spot/i.test(l.id)
    );
  return s;
}
