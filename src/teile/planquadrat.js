/* ---------- Standort und BORS-Feld auf der Online-Seite ----------
   Jedes PDF einer Waldbrandkarte trägt die Lage seines Kartenfelds in sich (waldkarten/druck.js, geoAngaben).
   Daraus ergibt sich, wo auf der Seite man steht. Der Name des Felds kommt aus derselben Rechnung wie das gedruckte Raster. */
import '../gemeinsam/projektion.js';
import { borsName } from './borsraster.js';

const lv = p => proj4('WGS84', 'EPSG:2056', [p[0], p[1]]);

// daten: Inhalt des PDF. Liefert das Kartenfeld in Punkten ab der Ecke unten links und in LV95, oder null.
export function kartenlage(daten) {
  const t = new TextDecoder('latin1').decode(daten),
    m = t.match(
      /\/Name \(Karte\)\s*\/BBox \[([\d.\s-]+)\][^\]]*\/Bounds \[[^\]]*\]\s*\/LPTS \[[^\]]*\]\s*\/GPTS \[([\d.\s-]+)\]/
    );
  if (!m) return null;
  const [x0, y0, x1, y1] = m[1].trim().split(/\s+/).map(Number),
    g = m[2].trim().split(/\s+/).map(Number),
    sw = lv([g[1], g[0]]),
    no = lv([g[5], g[4]]);
  if (g.length !== 8 || ![x0, y0, x1, y1, ...sw, ...no].every(Number.isFinite)) return null;
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0, sw, no, mpp: (no[0] - sw[0]) / (x1 - x0) };
}
// Stelle in LV95 als Punkt auf der Seite, ab der Ecke unten links
export const aufSeite = (l, p) => [l.x + (p[0] - l.sw[0]) / l.mpp, l.y + (p[1] - l.sw[1]) / l.mpp];

const HIMMEL = [
  'nördlich',
  'nordöstlich',
  'östlich',
  'südöstlich',
  'südlich',
  'südwestlich',
  'westlich',
  'nordwestlich'
];

/* pos: [Länge, Breite], genau: Umkreis in Metern, m: Seitenlänge des Felds.
   nachbarn: Felder, in denen man wegen der Ungenauigkeit auch stehen könnte.
   weg: nur ausserhalb der Karte, wie weit und in welcher Richtung von hier aus die Karte liegt. */
export function standort(l, pos, genau, m) {
  const p = lv(pos),
    feld = [Math.floor(p[0] / m) * m, Math.floor(p[1] / m) * m],
    nachbarn = [];
  if (genau <= m / 2)
    for (const dy of [1, 0, -1])
      for (const dx of [-1, 0, 1]) {
        if (!dx && !dy) continue;
        const x = feld[0] + dx * m,
          y = feld[1] + dy * m,
          nx = Math.max(x, Math.min(p[0], x + m)),
          ny = Math.max(y, Math.min(p[1], y + m));
        if (Math.hypot(nx - p[0], ny - p[1]) < genau) nachbarn.push(borsName([x + m / 2, y + m / 2], m));
      }
  const zur = [0, 1].map(i => Math.max(l.sw[i], Math.min(p[i], l.no[i])) - p[i]),
    weit = Math.hypot(...zur);
  return {
    p,
    feld,
    name: borsName([feld[0] + m / 2, feld[1] + m / 2], m),
    nachbarn: nachbarn.filter(Boolean),
    weg: weit ? { weit, richtung: HIMMEL[(Math.round((Math.atan2(zur[0], zur[1]) * 4) / Math.PI) + 8) % 8] } : null
  };
}
