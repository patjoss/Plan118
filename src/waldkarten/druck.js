/* ---------- PDF: Hintergrund als Bild, alles andere als Vektoren, mit Koordinaten (GeoPDF) ---------- */
import { hinweis } from '../gemeinsam/lizenz.js';
import { ebenenDruck, ebenenMalen } from '../teile/ebenen/bild.js';
import { ebenenQuellen } from '../teile/ebenen/grund.js';
import { LOGO, orgName } from '../teile/organisation.js';
import { hintergrundBild } from '../teile/kartenblatt.js';
import { PT, stilHolen, wgs } from './geo.js';
import { datumCH, heute, jsPDF } from './grund.js';
import { BASIS } from './grundkarten.js';
import { KLASSEN, KL_IDS } from './kategorien.js';
import { da, schneidet } from './wege.js';
import {
  RASTERROT,
  ZEICHEN,
  alleHydranten,
  ausschnitt,
  kartenZeichen,
  pdfStift,
  pfeilForm,
  punktIn,
  strichweise,
  zName,
  zeichneInhalt
} from './zeichnen.js';
import { zustand } from './zustand.js';

// falt: Anzahl Felder quer und hoch. Die erste Spalte trägt Titel, Legende und Schadenplatz, je auf einer eigenen Faltfläche.
export const FORMATE = {
  gross: { name: '780 × 570 mm', w: 2211, h: 1616, falt: [7, 3] },
  A4: { name: 'A4 quer', w: 841.89, h: 595.28, s: 150 },
  A3: { name: 'A3 quer', w: 1190.55, h: 841.89, s: 192, falt: [4, 2] },
  A2: { name: 'A2 quer', w: 1683.78, h: 1190.55, s: 250, falt: [5, 2] },
  A1: { name: 'A1 quer', w: 2383.94, h: 1683.78, s: 308, falt: [7, 3] },
  A0: { name: 'A0 quer', w: 3370.39, h: 2383.94, s: 400, falt: [11, 4] }
};
export const MM = 72 / 25.4,
  RAND = 14,
  gefaltet = k => !!FORMATE[k.format].falt && (k.falten ?? k.format !== 'A3');
export const spaltenBreite = k => {
  const f = FORMATE[k.format];
  return gefaltet(k) || !f.s ? f.w / f.falt[0] : f.s;
};
// Beim Falten liegt das Kartenfeld 2.2 mm neben dem ersten Falz, oben Platz für die Marken
export const feld = k => {
  const f = FORMATE[k.format],
    s = spaltenBreite(k);
  if (gefaltet(k)) return { x: s + 2.2 * MM, y: 6.4 * MM, w: f.w - s - 5.7 * MM, h: f.h - 11.3 * MM };
  return { x: s + RAND, y: RAND, w: f.w - s - 2 * RAND, h: f.h - 2 * RAND };
};
export const blattSicht = k => {
  const f = feld(k);
  return { m: k.mitte, mpp: k.massstab * PT, w: f.w, h: f.h };
};
export const groesse = k => (k.gr || 1) * ({ A4: 0.62, A3: 0.75, A2: 0.9 }[k.format] || 1);
export async function hintergrund(k, V, f) {
  const c = await hintergrundBild(await stilHolen(k), V, f),
    p = c.width / V.w,
    s = Math.min(p, 1.4 * p * groesse(k)),
    P = punktIn(V);
  ebenenMalen(c.getContext('2d'), await ebenenDruck(k.ebenen, ausschnitt(V), c.width, s), z => P(z).map(v => v * p));
  return c;
}
// Lage für Karten-Apps: Rahmen des Kartenfelds und seine vier Ecken in WGS84
function geoAngaben(k, F, V) {
  const b = ausschnitt(V),
    n = v => v.toFixed(8),
    e = [
      [b[0], b[1]],
      [b[0], b[3]],
      [b[2], b[3]],
      [b[2], b[1]]
    ]
      .map(wgs)
      .map(l => n(l[1]) + ' ' + n(l[0]))
      .join(' '),
    H = FORMATE[k.format].h;
  return `/VP [<</Type /Viewport /Name (Karte) /BBox [${F.x} ${(H - F.y - F.h).toFixed(3)} ${(F.x + F.w).toFixed(3)} ${(H - F.y).toFixed(3)}] /Measure <</Type /Measure /Subtype /GEO /Bounds [0 0 0 1 1 1 1 0] /LPTS [0 0 0 1 1 1 1 0] /GPTS [${e}] /GCS <</Type /GEOGCS /EPSG 4326 /WKT (GEOGCS["WGS 84",DATUM["WGS_1984",SPHEROID["WGS 84",6378137,298.257223563]],PRIMEM["Greenwich",0],UNIT["degree",0.0174532925199433]])>> /PDU [/M /SQM /DEG]>>>>]`;
}
function quellen(k, V) {
  const q = [`Karte: ${BASIS[k.basis].quelle}`, 'Wege: © swisstopo (swissTLM3D)', ...ebenenQuellen(k.ebenen)],
    b = ausschnitt(V),
    h = new Set(
      alleHydranten()
        .filter(z => z.q && z.p[0] > b[0] && z.p[0] < b[2] && z.p[1] > b[1] && z.p[1] < b[3])
        .map(z => z.q)
    );
  if (h.size) q.push('Hydranten: ' + [...h].map(h => `${h.name} ${datumCH(h.stand)}`).join(', '));
  if (da(zustand.gel.abschnitte).some(s => s.osm && s.k && schneidet(s.g, b)))
    q.push('Einzelne Wege: © OpenStreetMap-Mitwirkende');
  if (k.raster) q.push('BORS-Führungsraster nach Stadt Zürich');
  if (hinweis()) q.push(hinweis());
  return q;
}
// Was in der Legende steht: nur, was im Ausschnitt vorkommt und nicht ausgeblendet ist
export function legendenInhalt(k, V) {
  const b = ausschnitt(V),
    drin = z => z.p[0] > b[0] && z.p[0] < b[2] && z.p[1] > b[1] && z.p[1] < b[3],
    aus = k.aus || [],
    typen = new Set(
      kartenZeichen(k)
        .filter(drin)
        .map(z => z.typ)
    ),
    kl = new Set(
      da(zustand.gel.abschnitte)
        .filter(s => schneidet(s.g, b))
        .map(s => s.k)
    );
  return {
    zeichen: ZEICHEN.filter(t => t !== 'text' && t !== 'hydrant' && typen.has(t)),
    hydranten: !aus.includes('hydrant') && alleHydranten().some(drin),
    wege: KL_IDS.filter(n => kl.has(n) && !aus.includes(n))
  };
}
export function spalte(d, S, k, V) {
  if (gefaltet(k)) return spalteFalten(d, S, k, V);
  const f = FORMATE[k.format],
    sb = spaltenBreite(k),
    u = sb / 308,
    x0 = 14 * u,
    b = sb - 14 * u,
    t = (s, y, px, o = {}) => {
      d.setFont('helvetica', o.fett ? 'bold' : 'normal');
      d.setFontSize(px * u);
      d.setTextColor(o.f || '#111111');
      const z = d.splitTextToSize(s, b - (o.x || 0) * u - x0);
      d.text(z, x0 + (o.x || 0) * u, y);
      return y + z.length * px * u * 1.18;
    },
    strich = y =>
      S.linie(
        [
          [0, y],
          [sb - 6 * u, y]
        ],
        '#111111',
        0.9 * u
      );
  d.addImage(
    LOGO.png,
    'PNG',
    x0 + 4 * u,
    20 * u,
    ...(() => {
      const p = d.getImageProperties(LOGO.png),
        h = 100 * u;
      return [(h * p.width) / p.height, h];
    })(),
    'logo',
    'FAST'
  );
  let y = 175 * u;
  y = t(k.titel || 'Waldbrandkarte', y, 28, { fett: 1 });
  y = t(k.name, y + 2 * u, 22);
  y = t(orgName(), y + 22 * u, 14);
  y = t('Einsatzplanung', y, 14);
  y = t(`1:${k.massstab}`, y + 22 * u, 14);
  y = t(`Stand ${datumCH(heute())}`, y, 14);
  y += 8 * u;
  strich(y);
  y += 30 * u;
  y = t('Legende', y, 16, { fett: 1 });
  const g = Math.min(1, u * 1.05),
    { zeichen, hydranten, wege } = legendenInhalt(k, V),
    zeile = (s, mal) => {
      y += 5 * u;
      mal(x0 + 18 * u, y);
      d.setTextColor('#111111');
      y = t(s, y + 4.5 * u, 13, { x: 46 }) + 4 * u;
    };
  if (k.raster)
    zeile(`BORS-Raster ${k.raster >= 1000 ? k.raster / 1000 + ' km' : k.raster + ' × ' + k.raster + ' m'}`, (x, y) =>
      S.flaeche(
        [
          [x - 9 * u, y - 6 * u],
          [x + 9 * u, y - 6 * u],
          [x + 9 * u, y + 6 * u],
          [x - 9 * u, y + 6 * u]
        ],
        null,
        RASTERROT,
        0.9
      )
    );
  for (const z of zeichen) {
    y += z === 'zufahrt' ? 6 * u : 4 * u;
    zeile(z === 'zufahrt' ? 'Zufahrt mit Nummer' : zName(z), (x, y) =>
      z === 'zufahrt' ? S.flaeche(pfeilForm(x, y, 0, 0.8 * u), '#e31a1c') : S.bild(z, x, y, 0.72 * u)
    );
    y += 2 * u;
  }
  if (hydranten) zeile('Hydrant', (x, y) => S.kreis(x, y, 4.3 * u, '#2323ff', '#111a66', 0.7 * u));
  y += 6 * u;
  y = t('Wege, befahrbar für', y + 6 * u, 13, { fett: 1 }) + 2 * u;
  for (const n of wege) {
    const c = KLASSEN[n];
    zeile(c.name, (x, y) =>
      S.linie(
        [
          [x - 15 * u, y],
          [x + 15 * u, y]
        ],
        c.f,
        c.w * g,
        strichweise(c, g)
      )
    );
  }
  y = t('Wege ohne Farbe sind nicht beurteilt.', y + 8 * u, 11, { f: '#444444' });
  y += 6 * u;
  strich(y);
  // Unten: Schadenplatzorganisation, Quellen
  let u0 = f.h - 14 * u;
  d.setFontSize(8.5 * u);
  d.setFont('helvetica', 'normal');
  const qz = quellen(k, V).flatMap(q => d.splitTextToSize(q, b - x0));
  u0 -= qz.length * 10 * u;
  d.setTextColor('#444444');
  qz.forEach((q, i) => d.text(q, x0, u0 + (i + 1) * 10 * u));
  if (zustand.SKIZZE && k.skizze !== false) {
    const p = d.getImageProperties(zustand.SKIZZE.bild),
      w = b - x0,
      h = (w * p.height) / p.width;
    if (u0 - h - 12 * u > y) d.addImage(zustand.SKIZZE.bild, 'JPEG', x0, u0 - h - 4 * u, w, h, 'skizze', 'FAST');
  }
  if (k.notiz) t(k.notiz, y + 20 * u, 12);
}
/* Gefaltetes Blatt: Masse in mm. Jede Faltfläche der ersten Spalte hat ihren Inhalt:
   1 Titelseite, 2 Legende, 3 Schadenplatz (quer). Marken oben und rechts zeigen, wo gefaltet wird. */
function faltMasse(k) {
  const f = FORMATE[k.format],
    [n, m] = f.falt;
  return { n, m, b: f.w / n, h: f.h / m, q: Math.min(1, f.w / n / (111.4 * MM), f.h / m / (190 * MM)) };
}
function spalteFalten(d, S, k, V) {
  const f = FORMATE[k.format],
    { n, m, b, h, q } = faltMasse(k),
    e = q * MM,
    rand = b - 5.3 * e,
    t = (s, x, y, px, o = {}) => {
      d.setFont('helvetica', o.fett ? 'bold' : 'normal');
      const p = px * q;
      d.setFontSize(p);
      d.setTextColor(o.f || '#111111');
      const z = d.splitTextToSize(s, rand - x * e);
      d.text(z, x * e, y);
      return (z.length - 1) * p * 1.15;
    };
  for (let i = 1; i < n; i++)
    S.linie(
      [
        [i * b, 0.8 * MM],
        [i * b, 3.2 * MM]
      ],
      '#111111',
      0.7
    );
  for (let j = 1; j < m; j++) {
    S.linie(
      [
        [0, j * h],
        [b - 1 * MM, j * h]
      ],
      '#111111',
      0.7
    );
    S.linie(
      [
        [f.w - 2.6 * MM, j * h],
        [f.w - 0.6 * MM, j * h]
      ],
      '#111111',
      0.7
    );
  }
  // 1 Titelseite
  const lp = d.getImageProperties(LOGO.png),
    lh = 36 * e;
  d.addImage(LOGO.png, 'PNG', 7.9 * e, 8 * e, (lh * lp.width) / lp.height, lh, 'logo', 'FAST');
  let v = t(k.titel || 'Waldbrandkarte', 5, 77.2 * e, 28, { fett: 1 });
  v += t(k.name, 5, 87.4 * e + v, 23);
  t(orgName() + '\nEinsatzplanung', 5, 112.1 * e + v, 14);
  if (k.notiz) t(k.notiz, 5, 128 * e + v, 12);
  t(`1:${k.massstab}`, 5, 174 * e, 12);
  t(datumCH(heute()), 5, 179 * e, 12);
  // 2 Legende. Bei vielen Zeichen rücken die Zeilen zusammen, damit alles auf der Faltfläche bleibt.
  const { zeichen, hydranten, wege } = legendenInhalt(k, V),
    l = [];
  if (k.raster)
    l.push([
      9.6,
      `BORS Raster ${k.raster >= 1000 ? k.raster / 1000 + ' km' : k.raster + ' x ' + k.raster}`,
      (x, y) =>
        S.flaeche(
          [
            [x - 3.4 * e, y - 2 * e],
            [x + 3.4 * e, y - 2 * e],
            [x + 3.4 * e, y + 2 * e],
            [x - 3.4 * e, y + 2 * e]
          ],
          null,
          RASTERROT,
          0.8
        )
    ]);
  for (const z of zeichen)
    l.push(
      z === 'zufahrt'
        ? [10.6, 'Zufahrten', (x, y) => S.flaeche(pfeilForm(x, y, 0, 0.95 * q), '#e31a1c')]
        : [8.4, zName(z), (x, y) => S.bild(z, x, y, 0.72 * q)]
    );
  if (hydranten) l.push([8.8, 'Hydranten', (x, y) => S.kreis(x, y, 4.3 * q, '#2323ff', '#111a66', 0.7)]);
  if (wege.length) {
    l.push([7, 'Strassen, befahrbar für']);
    for (const n of wege) {
      const c = KLASSEN[n];
      l.push([
        6.5,
        c.name,
        (x, y) =>
          S.linie(
            [
              [x - 3.4 * e, y],
              [x + 3.4 * e, y]
            ],
            c.f,
            c.w * q,
            strichweise(c, q)
          )
      ]);
    }
  }
  const y0 = h + 16.9 * e;
  t('Legende', 7, y0, 16, { fett: 1 });
  d.setFont('helvetica', 'normal');
  d.setFontSize(7 * q);
  const qz = quellen(k, V).flatMap(s => d.splitTextToSize(s, rand - 7 * e)),
    qh = qz.length * 8.4 * q,
    summe = l.reduce((s, z) => s + z[0], 0) * e,
    frei = 2 * h - 3 * e - qh - 9 * e - y0,
    eng = Math.min(1, frei / summe);
  let y = y0 - 2.4 * e;
  for (const [zh, s, mal] of l) {
    y += zh * e * eng;
    if (mal) {
      mal(10.3 * e, y);
      t(s, 16.2, y + 1.5 * e, 12);
    } else t(s, 7, y + 1.5 * e, 12, { fett: 1 });
  }
  t('Wege ohne Farbe sind nicht beurteilt.', 7, y + 8.5 * e * eng, 10, { f: '#444444' });
  y += 8.5 * e * eng;
  d.setFont('helvetica', 'normal');
  d.setFontSize(7 * q);
  d.setTextColor('#444444');
  qz.forEach((s, i) => d.text(s, 7 * e, 2 * h - 3 * e - qh + (i + 1) * 8.4 * q));
  // 3 Schadenplatz. Bei nur zwei Reihen aufrecht unter der Legende, wenn dort Platz ist.
  if (zustand.SKIZZE && k.skizze !== false) {
    if (m > 2) {
      const p = d.getImageProperties(zustand.SKIZZE.quer),
        w = 104.7 * e,
        hh = (w * p.height) / p.width;
      d.addImage(zustand.SKIZZE.quer, 'JPEG', 5.7 * e, 2 * h + (h - hh) / 2 + 3 * e, w, hh, 'skizzeq', 'FAST');
    } else {
      const p = d.getImageProperties(zustand.SKIZZE.bild),
        oben = y + 4 * e,
        platz = 2 * h - 5 * e - qh - oben,
        w = Math.min(rand - 7 * e, (platz * p.width) / p.height);
      if (w > 55 * e)
        d.addImage(zustand.SKIZZE.bild, 'JPEG', 7 * e, oben, w, (w * p.height) / p.width, 'skizze', 'FAST');
    }
  }
}
export function massbalken(S, V, u) {
  const mpp = V.mpp,
    L = [100, 200, 250, 500, 1000, 2000].filter(n => n / mpp < 220 * u).pop() || 50,
    w = L / mpp,
    X = V.w - w - 16,
    Y = V.h - 14;
  S.flaeche(
    [
      [X - 10, Y - 22],
      [V.w, Y - 22],
      [V.w, V.h],
      [X - 10, V.h]
    ],
    '#ffffff'
  );
  S.linie(
    [
      [X, Y - 6],
      [X, Y],
      [X + w, Y],
      [X + w, Y - 6]
    ],
    '#111111',
    1.6
  );
  S.text(L + ' m', X + w / 2, Y - 10, 10, '#111111', { ohne: 1 });
}
export async function pdfErstellen(k, aufloesung = 3) {
  const f = FORMATE[k.format],
    F = feld(k),
    V = blattSicht(k),
    c = await hintergrund(k, V, aufloesung),
    d = new jsPDF({ unit: 'pt', format: [f.w, f.h], orientation: 'landscape', compress: true });
  d.setProperties({ title: `${k.titel || 'Waldbrandkarte'} ${k.name}`, author: orgName() });
  d.internal.events.subscribe('putPage', () => d.internal.write(geoAngaben(k, F, V)));
  const S0 = pdfStift(d);
  d.saveGraphicsState();
  d.rect(F.x, F.y, F.w, F.h, null);
  d.clip();
  d.discardPath();
  d.addImage(c.toDataURL('image/jpeg', 0.88), 'JPEG', F.x, F.y, F.w, F.h, 'karte', 'NONE');
  // Kartenfeld verschieben: alle Punkte um F.x/F.y
  const v = p => [p[0] + F.x, p[1] + F.y],
    S = {
      linie: (p, ...r) => S0.linie(p.map(v), ...r),
      flaeche: (p, ...r) => S0.flaeche(p.map(v), ...r),
      kreis: (a, b, ...r) => S0.kreis(a + F.x, b + F.y, ...r),
      text: (t, a, b, ...r) => S0.text(t, a + F.x, b + F.y, ...r),
      bild: (t, a, b, ...r) => S0.bild(t, a + F.x, b + F.y, ...r)
    };
  zeichneInhalt(S, V, k, groesse(k));
  massbalken(S, V, spaltenBreite(k) / 308);
  d.restoreGraphicsState();
  S0.flaeche(
    [
      [F.x, F.y],
      [F.x + F.w, F.y],
      [F.x + F.w, F.y + F.h],
      [F.x, F.y + F.h]
    ],
    null,
    '#111111',
    0.8
  );
  spalte(d, S0, k, V);
  return d.output('blob');
}
export const pdfName = k => `${k.titel || 'Waldbrandkarte'}_${k.name}`.replace(/[^\p{L}\p{N}_-]+/gu, '_') + '.pdf';
