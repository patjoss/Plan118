import { eigenschaften } from './eigenschaften.js';
import { ausw } from '../gemeinsam/felder.js';
import { umriss } from './elemente.js';
import { PT, ab, auf, lv, masstab } from './geometrie.js';
import { el } from './grund.js';
import { BH, BW, LINKS } from './blattmass.js';
import { merke } from './plan.js';
import { male } from './zeichenflaeche/schirm.js';
import { BORSFARBE, borsName, borsStufe, borsStufen, stufeName } from '../teile/borsraster.js';

// Genauste Bezeichnung für einen Punkt
export const borsBei = ll => borsName(lv(ll), 20);
const borsPt = (s, k) => s.m / (masstab(k) * PT); // Feldgrösse auf dem Plan in Punkten
export const wgs = (x, y) => proj4('EPSG:2056', 'WGS84', [x, y]);
// Das Raster steht auf den Landeskoordinaten und liegt darum gegenüber der Karte leicht schräg
export function zeichneBors(x, b) {
  const s = borsStufe(b),
    k = b.karte;
  if (!s) return;
  const px = borsPt(s, k),
    P = (X, Y) => ab(wgs(X, Y), k),
    e = [
      [0, 0],
      [BW, 0],
      [BW, BH],
      [0, BH]
    ].map(p => lv(auf(p, k))),
    xs = e.map(p => p[0]),
    ys = e.map(p => p[1]);
  if (px < 8) {
    hinweisBalken(x, `Raster ${stufeName(s.m)} ist für diesen Massstab zu fein`);
    return;
  }
  const i0 = Math.max(0, Math.floor((Math.min(...xs) - s.x0) / s.m)),
    i1 = Math.min(s.nx, Math.ceil((Math.max(...xs) - s.x0) / s.m)),
    j0 = Math.max(0, Math.floor((Math.min(...ys) - s.y0) / s.m)),
    j1 = Math.min(s.ny, Math.ceil((Math.max(...ys) - s.y0) / s.m));
  if (i0 >= i1 || j0 >= j1) return;
  const oben = borsStufen.filter(o => o.m > s.m).at(-1),
    X = i => s.x0 + i * s.m,
    Y = j => s.y0 + j * s.m,
    grob = v => oben && v % oben.m === 0;
  x.save();
  x.beginPath();
  x.rect(0, 0, BW, BH);
  x.clip();
  x.strokeStyle = BORSFARBE;
  for (const dick of [false, true]) {
    x.beginPath();
    for (let i = i0; i <= i1; i++)
      if (!!grob(X(i) - (oben ? oben.x0 % oben.m : 0)) === dick) {
        x.moveTo(...P(X(i), Y(j0)));
        x.lineTo(...P(X(i), Y(j1)));
      }
    for (let j = j0; j <= j1; j++)
      if (!!grob(Y(j) - (oben ? oben.y0 % oben.m : 0)) === dick) {
        x.moveTo(...P(X(i0), Y(j)));
        x.lineTo(...P(X(i1), Y(j)));
      }
    x.globalAlpha = dick ? 0.9 : 0.55;
    x.lineWidth = dick ? 1.6 : 0.7;
    x.stroke();
  }
  x.globalAlpha = 1;
  // Im Feld steht der letzte Teil der Bezeichnung, bei grossen Feldern oben links, damit die Mitte frei bleibt
  const gross = px >= 60,
    gr = Math.min(px * 0.28, s.m >= 1000 ? 20 : 12);
  if (gr >= 4.5)
    for (let j = j0; j < j1; j++)
      for (let i = i0; i < i1; i++) {
        const t = s.name(i, j);
        const l = t.split(' ').at(-1);
        if (gross) {
          const [a, c] = P(X(i), Y(j) + s.m);
          umriss(x, l, gr, BORSFARBE, a + 4, c + gr * 0.8 + 2, 'left');
        } else umriss(x, l, gr, BORSFARBE, ...P(X(i) + s.m / 2, Y(j) + s.m / 2));
      }
  // Gröbere Stufen in der Mitte ihrer Oberkante: ab 1 km die volle Bezeichnung, darunter nur der letzte Teil
  for (const o of borsStufen.filter(o => o.m > s.m && o.m <= 1000).reverse())
    for (let j = Math.floor((Y(j0) - o.y0) / o.m); o.y0 + j * o.m < Y(j1); j++)
      for (let i = Math.floor((X(i0) - o.x0) / o.m); o.x0 + i * o.m < X(i1); i++) {
        const v = o.name(i, j);
        const a = P(o.x0 + i * o.m, o.y0 + (j + 1) * o.m),
          c = P(o.x0 + (i + 1) * o.m, o.y0 + j * o.m),
          l = Math.max(LINKS, a[0]),
          r = Math.min(BW, c[0]),
          ob = Math.max(0, a[1]),
          u = Math.min(BH, c[1]);
        if (r - l < 40 || u - ob < 14) continue;
        const t = o.m >= 1000 ? v : v.split(' ').at(-1),
          g = o.m >= 1000 ? 12 : 10,
          m = (l + r) / 2,
          yy = Math.max(9, ob) + (o.m < 1000 && ob <= 0 ? 17 : 0);
        x.font = `bold ${g}px Arial`;
        const w = x.measureText(t).width + 8;
        x.fillStyle = BORSFARBE;
        x.fillRect(m - w / 2, yy - g * 0.7, w, g * 1.4);
        x.fillStyle = '#fff';
        x.textAlign = 'center';
        x.textBaseline = 'middle';
        x.fillText(t, m, yy + 0.5);
      }
  x.restore();
}
function hinweisBalken(x, t) {
  x.save();
  x.font = 'bold 11px Arial';
  const w = x.measureText(t).width + 16;
  x.fillStyle = '#ffe600';
  x.fillRect(LINKS + 12, BH - 26, w, 18);
  x.fillStyle = '#111';
  x.textAlign = 'left';
  x.textBaseline = 'middle';
  x.fillText(t, LINKS + 20, BH - 16.5);
  x.restore();
}
export function rasterFelder(b) {
  const wert = b.raster === true ? 'feld' : b.raster || '',
    s = borsStufe(b);
  return [
    ausw(
      'Raster',
      [
        ['', 'Kein Raster'],
        ['feld', 'Einfache Felder (A1, B2 …)'],
        ...borsStufen
          .filter(q => q.m < 26000 || q === s)
          .map(q => ['bors' + q.m, `BORS-Führungsraster ${stufeName(q.m)}`])
      ],
      wert,
      v => {
        merke();
        b.raster = v === 'feld' ? true : v;
        male();
        eigenschaften();
      }
    ),
    ...(s && borsPt(s, b.karte) < 14
      ? [
          el(
            'p',
            { className: 'klein' },
            `Bei 1:${Math.round(masstab(b.karte))} sind die Felder klein. Eine gröbere Stufe ist besser lesbar.`
          )
        ]
      : [])
  ];
}
