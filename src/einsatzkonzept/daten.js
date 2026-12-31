/* ---------- Hydranten und BORS-Führungsraster zeigen ----------
   Hydranten liegen im Arbeitsordner und gelten für alle Werkzeuge. Das Raster wird gerechnet. */
import '../gemeinsam/projektion.js';
import { datumCH, lies } from './grund.js';
import { zustand } from './zustand.js';
import { BORSFARBE, borsName, borsStufe, borsStufen, stufeName } from '../teile/borsraster.js';
import { ebenenLaden } from '../teile/ebenen/grund.js';
import { SYM } from '../teile/signaturen.js';
import { umrissMit } from '../teile/umriss.js';

export let hydrQuellen = [],
  hydranten = [],
  datenStand = 0; // hydranten: {p:[E,N], nr, q}
export async function datenLaden() {
  const j = JSON.parse((await lies(zustand.wurzel, 'hydranten.json')) || '{}');
  hydrQuellen =
    j.quellen ||
    (j.punkte?.length
      ? [{ id: 'alt', art: 'datei', name: 'früher eingelesen', stand: j.stand, punkte: j.punkte }]
      : []);
  await ebenenLaden();
  hydrantenBauen();
}
// Derselbe Hydrant aus zwei Quellen erscheint einmal, der WFS geht vor
function hydrantenBauen() {
  hydranten = [];
  for (const q of [...hydrQuellen].sort((a, b) => (a.art !== 'wfs') - (b.art !== 'wfs'))) {
    const bisher = hydranten.slice();
    for (const p of q.punkte) {
      const e = proj4('WGS84', 'EPSG:2056', [p[0], p[1]]);
      if (!bisher.some(h => Math.hypot(h.p[0] - e[0], h.p[1] - e[1]) < 8))
        hydranten.push({ p: e, nr: p[2] != null ? String(p[2]) : '', q });
    }
  }
  datenStand++;
}
// Genauste Bezeichnung für einen Punkt
export const borsBei = p => borsName(p, 20);
const umriss = umrissMit('EK');
export function malRaster(x, k, S, w, h, mm) {
  const s = borsStufe(k);
  if (!s) return;
  const px = s.m * S.m,
    P = (X, Y) => S.ab([X, Y]),
    [xa, yo] = S.auf([0, 0]),
    [xb, yu] = S.auf([w, h]);
  const hinweis = t => {
    x.font = `bold ${2.8 * mm}px EK`;
    const b = x.measureText(t).width + 4 * mm;
    x.fillStyle = '#ffe600';
    x.fillRect(2 * mm, 2 * mm, b, 5 * mm);
    x.fillStyle = '#111';
    x.textAlign = 'left';
    x.textBaseline = 'middle';
    x.fillText(t, 4 * mm, 4.6 * mm);
  };
  if (px < 2.8 * mm) return hinweis(`Raster ${stufeName(s.m)} ist für diesen Ausschnitt zu fein`);
  const i0 = Math.max(0, Math.floor((xa - s.x0) / s.m)),
    i1 = Math.min(s.nx, Math.ceil((xb - s.x0) / s.m)),
    j0 = Math.max(0, Math.floor((yu - s.y0) / s.m)),
    j1 = Math.min(s.ny, Math.ceil((yo - s.y0) / s.m));
  if (i0 >= i1 || j0 >= j1) return;
  const oben = borsStufen.filter(o => o.m > s.m).at(-1),
    X = i => s.x0 + i * s.m,
    Y = j => s.y0 + j * s.m,
    dickX = v => !!oben && (v - oben.x0) % oben.m === 0,
    dickY = v => !!oben && (v - oben.y0) % oben.m === 0;
  x.save();
  x.strokeStyle = BORSFARBE;
  for (const dick of [false, true]) {
    x.beginPath();
    for (let i = i0; i <= i1; i++)
      if (dickX(X(i)) === dick) {
        x.moveTo(...P(X(i), Y(j0)));
        x.lineTo(...P(X(i), Y(j1)));
      }
    for (let j = j0; j <= j1; j++)
      if (dickY(Y(j)) === dick) {
        x.moveTo(...P(X(i0), Y(j)));
        x.lineTo(...P(X(i1), Y(j)));
      }
    x.globalAlpha = dick ? 0.9 : 0.55;
    x.lineWidth = (dick ? 0.55 : 0.25) * mm;
    x.stroke();
  }
  x.globalAlpha = 1;
  const gross = px >= 21 * mm,
    gr = Math.min(px * 0.28, 4 * mm);
  if (gr >= 1.6 * mm)
    for (let j = j0; j < j1; j++)
      for (let i = i0; i < i1; i++) {
        const t = s.name(i, j);
        const l = t.split(' ').at(-1);
        if (gross) {
          const [a, c] = P(X(i), Y(j) + s.m);
          umriss(x, l, gr, BORSFARBE, a + 1.4 * mm, c + gr * 0.8 + 0.7 * mm, 'left');
        } else umriss(x, l, gr, BORSFARBE, ...P(X(i) + s.m / 2, Y(j) + s.m / 2));
      }
  for (const o of borsStufen.filter(o => o.m > s.m && o.m <= 1000).reverse())
    for (let j = Math.floor((Y(j0) - o.y0) / o.m); o.y0 + j * o.m < Y(j1); j++)
      for (let i = Math.floor((X(i0) - o.x0) / o.m); o.x0 + i * o.m < X(i1); i++) {
        const v = o.name(i, j);
        const a = P(o.x0 + i * o.m, o.y0 + (j + 1) * o.m),
          c = P(o.x0 + (i + 1) * o.m, o.y0 + j * o.m),
          l = Math.max(0, a[0]),
          r = Math.min(w, c[0]),
          ob = Math.max(0, a[1]),
          u = Math.min(h, c[1]);
        if (r - l < 14 * mm || u - ob < 5 * mm) continue;
        const t = o.m >= 1000 ? v : v.split(' ').at(-1),
          g = (o.m >= 1000 ? 3.6 : 3) * mm,
          m = (l + r) / 2,
          yy = Math.max(3.2 * mm, ob) + (o.m < 1000 && ob <= 0 ? 6 * mm : 0);
        x.font = `bold ${g}px EK`;
        const b = x.measureText(t).width + 2.8 * mm;
        x.fillStyle = BORSFARBE;
        x.fillRect(m - b / 2, yy - g * 0.7, b, g * 1.4);
        x.fillStyle = '#fff';
        x.textAlign = 'center';
        x.textBaseline = 'middle';
        x.fillText(t, m, yy + 0.1 * mm);
      }
  x.restore();
}
/* ---------- Hydranten auf der Karte ---------- */
const imBild = (k, S, w, h) =>
  hydranten.filter(y => {
    const [a, b] = S.ab(y.p);
    return a > 0 && b > 0 && a < w && b < h;
  });
export function malHydranten(x, k, S, w, h, mm) {
  for (const y of imBild(k, S, w, h)) {
    const [X, Y] = S.ab(y.p);
    x.save();
    x.translate(X, Y);
    x.scale(0.2 * mm, 0.2 * mm);
    SYM.hydrant.z(x);
    x.restore();
    if (y.nr && S.m / mm >= 0.13) umriss(x, y.nr, 2.3 * mm, '#2d4a9b', X, Y + 3.1 * mm);
  }
}
export const hydQuellen = (k, S, w, h) =>
  [...new Set(imBild(k, S, w, h).map(y => y.q))].map(q => `${q.name} ${datumCH(q.stand)}`).join(', ');
