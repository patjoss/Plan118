/* ---------- Umrisse, Griffe und Treffer im Karteneditor ----------
   Gerechnet wird in Bildpunkten der Zeichenfläche. */
import { $ } from '../grund.js';
import { keMm, keSicht } from './ansicht.js';
import { RANG, textKasten } from './bild.js';
import { KE, keWahl, keWahlen } from './editor.js';
import { abstand } from '../../teile/gewaesser.js';
import { SYM } from '../../teile/signaturen.js';

const umPunkte = p => {
  const x = p.map(a => a[0]),
    y = p.map(a => a[1]);
  return { l: Math.min(...x), o: Math.min(...y), r: Math.max(...x), u: Math.max(...y) };
};
// Halbe Breite und Höhe eines Zeichens oder einer Beschriftung, ungedreht
export function halb(e, mm = keMm()) {
  if (e.art === 'text') {
    const k = textKasten($('ke-c').getContext('2d'), e, mm);
    return [k.w / 2, k.h / 2];
  }
  const d = SYM[e.typ],
    f = 0.15 * mm * (e.gr || 1);
  return [(d?.w || 0) * f, (d?.h || 0) * f];
}
const winkel = e => (SYM[e.typ]?.dreh ? ((e.rot || 0) * Math.PI) / 180 : 0);
const gedreht = ([x, y], w, [X, Y]) => [X + x * Math.cos(w) - y * Math.sin(w), Y + x * Math.sin(w) + y * Math.cos(w)];
// Die vier Ecken, mit dem Zeichen gedreht. rand: Abstand rundum
export function umriss(e, rand = 0, S = keSicht()) {
  const [w, h] = halb(e).map(n => n + rand),
    M = S.ab(e.p);
  return [
    [-w, -h],
    [w, -h],
    [w, h],
    [-w, h]
  ].map(p => gedreht(p, winkel(e), M));
}
export function keRahmen(e, S = keSicht()) {
  if (e.art === 'gewaesser') return umPunkte(e.linien.flat().map(S.ab));
  if (e.art === 'strich') return umPunkte(e.pts.map(S.ab));
  return umPunkte(umriss(e, 0, S));
}
export const vereint = l => ({
  l: Math.min(...l.map(h => h.l)),
  o: Math.min(...l.map(h => h.o)),
  r: Math.max(...l.map(h => h.r)),
  u: Math.max(...l.map(h => h.u))
});
export const mitte = h => [(h.l + h.r) / 2, (h.o + h.u) / 2];
// Ein Gewässer liegt fest, alles andere lässt sich bewegen
export const beweglich = () => keWahlen().filter(e => e.art !== 'gewaesser');

/* Griffe: Ecken für die Grösse, runder Griff zum Drehen, Punkte einer Linie, Ziel einer Beschriftung */
export function keGriffe() {
  const l = beweglich(),
    e = keWahl(),
    S = keSicht(),
    d = devicePixelRatio;
  if (!l.length) return [];
  if (e?.art === 'strich')
    return [
      ...e.pts.map((p, i) => ({ art: 'punkt', p: S.ab(p), i, zeiger: 'move', setze: q => (e.pts[i] = q) })),
      // Kleiner Griff in der Mitte: daran ziehen gibt einen Knick
      ...e.pts.slice(1).map((p, i) => ({
        art: 'knick',
        p: S.ab([(p[0] + e.pts[i][0]) / 2, (p[1] + e.pts[i][1]) / 2]),
        zeiger: 'copy',
        beginne: () => e.pts.splice(i + 1, 0, [0, 0]),
        setze: q => (e.pts[i + 1] = q)
      }))
    ];
  const zeiger = ['nwse-resize', 'nesw-resize', 'nwse-resize', 'nesw-resize'],
    h = vereint(l.map(x => keRahmen(x, S))),
    r = 5 * d,
    ecken = e
      ? umriss(e, r, S)
      : [
          [h.l - r, h.o - r],
          [h.r + r, h.o - r],
          [h.r + r, h.u + r],
          [h.l - r, h.u + r]
        ],
    g = ecken.map((p, i) => ({ art: 'gr', p, zeiger: zeiger[i] }));
  if (e?.art === 'sym' && SYM[e.typ]?.dreh) {
    // Der Griff steht über dem Zeichen und dreht mit. Ist dort kein Platz, steht er darunter.
    const weit = halb(e)[1] + 28 * d,
      M = S.ab(e.p),
      oben = gedreht([0, -weit], winkel(e), M),
      c = $('ke-c'),
      unten = oben[0] < 0 || oben[1] < 0 || oben[0] > c.width || oben[1] > c.height;
    g.push({ art: 'dreh', unten, p: unten ? gedreht([0, weit], winkel(e), M) : oben, zeiger: 'grab' });
  }
  if (e?.art === 'text' && e.ziel) g.push({ art: 'punkt', p: S.ab(e.ziel), zeiger: 'move', setze: q => (e.ziel = q) });
  return g;
}
export function griffBei(p) {
  let best = 11 * devicePixelRatio,
    g = null;
  for (const q of keGriffe()) {
    const a = Math.hypot(q.p[0] - p[0], q.p[1] - p[1]) * (q.art === 'knick' ? 1.4 : 1);
    if (a < best) [best, g] = [a, q];
  }
  return g;
}
export function keTreffer(p) {
  const S = keSicht();
  return [...KE.k.el]
    .sort((a, b) => RANG[a.art] - RANG[b.art])
    .reverse()
    .find(e => {
      if (e.pts || e.linien) return (e.linien || [e.pts]).some(l => abstand(p, l.map(S.ab)) < 8 * devicePixelRatio);
      const [w, h] = halb(e),
        [x, y] = gedreht([p[0] - S.ab(e.p)[0], p[1] - S.ab(e.p)[1]], -winkel(e), [0, 0]);
      return Math.abs(x) <= w + 3 && Math.abs(y) <= h + 3;
    });
}
/* Hilfslinien: Kanten und Mitten der anderen Zeichen */
export function einrasten(h, d) {
  const c = $('ke-c'),
    S = keSicht(),
    andere = KE.k.el
      .filter(e => e.art !== 'gewaesser' && !KE.gew.includes(e.id))
      .map(e => keRahmen(e, S))
      .filter(a => a.r > 0 && a.l < c.width && a.u > 0 && a.o < c.height),
    r = [...d];
  KE.hilfslinien = [];
  for (const [i, a, b, q, s] of [
    [0, 'l', 'r', 'o', 'u'],
    [1, 'o', 'u', 'l', 'r']
  ]) {
    let best = 5 * devicePixelRatio,
      w = null;
    for (const o of andere)
      for (const x of [o[a], (o[a] + o[b]) / 2, o[b]])
        for (const y of [h[a], (h[a] + h[b]) / 2, h[b]]) {
          const n = x - y - d[i];
          if (Math.abs(n) < best) [best, w] = [Math.abs(n), { n, x, o }];
        }
    if (!w) continue;
    r[i] += w.n;
    const m = Math.min(w.o[q], h[q] + d[1 - i]) - 8,
      n = Math.max(w.o[s], h[s] + d[1 - i]) + 8;
    KE.hilfslinien.push(
      i
        ? [
            [m, w.x],
            [n, w.x]
          ]
        : [
            [w.x, m],
            [w.x, n]
          ]
    );
  }
  return r;
}
