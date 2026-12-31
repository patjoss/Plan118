/* ---------- Zeichnen: dieselben Funktionen für Bildschirm (Canvas) und PDF (Vektoren) ---------- */
import { ausschnitt, punktIn } from '../teile/kartenblatt.js';
import { GRUEN, ROT, SYM, Z } from '../teile/signaturen.js';
import { bors, dist } from './geo.js';
import { el } from './grund.js';
import { KLASSEN, KL_IDS } from './kategorien.js';
import { da, schneidet } from './wege.js';
import { zustand } from './zustand.js';

export { ausschnitt, canvasStift, punktIn, zurueckIn } from '../teile/kartenblatt.js';

const symBilder = {};
function symBild(typ, rot) {
  const k = typ + (rot || 0);
  if (symBilder[k]) return symBilder[k];
  const d = SYM[typ],
    g = Math.ceil(Math.hypot(d.w, d.h)) + 4,
    c = el('canvas', { width: g * 6, height: g * 6 }),
    x = c.getContext('2d');
  x.scale(6, 6);
  x.translate(g / 2, g / 2);
  x.rotate(((rot || 0) * Math.PI) / 180);
  d.z(x, {});
  return (symBilder[k] = { url: c.toDataURL('image/png'), g, k });
}
export function pdfStift(d) {
  const pfad = p => p.forEach((q, i) => (i ? d.lineTo(q[0], q[1]) : d.moveTo(q[0], q[1]))),
    strich = (f, w, s) => {
      d.setDrawColor(f);
      d.setLineWidth(w);
      d.setLineDashPattern(s || [], 0);
      d.setLineCap('round');
      d.setLineJoin('round');
    };
  return {
    linie(p, f, w, s) {
      if (p.length < 2) return;
      strich(f, w, s);
      pfad(p);
      d.stroke();
    },
    flaeche(p, f, s, w) {
      if (f) d.setFillColor(f);
      if (s) strich(s, w);
      pfad(p);
      d.close();
      f && s ? d.fillStroke() : f ? d.fill() : d.stroke();
    },
    kreis(a, b, r, f, s, w) {
      if (f) d.setFillColor(f);
      if (s) strich(s, w);
      d.circle(a, b, r, f && s ? 'FD' : f ? 'F' : 'S');
    },
    text(t, a, b, px, f, o = {}) {
      d.setFont('helvetica', o.normal ? 'normal' : 'bold');
      d.setFontSize(px);
      const w = d.getTextWidth(t),
        X = (o.align || 'center') === 'center' ? a - w / 2 : o.align === 'right' ? a - w : a,
        Y = b + px * 0.36;
      if (!o.ohne) {
        strich('#ffffff', px * 0.24);
        d.text(t, X, Y, { renderingMode: 'stroke' });
      }
      d.setTextColor(f);
      d.text(t, X, Y, { renderingMode: 'fill' });
    },
    bild(typ, a, b, s, rot) {
      const q = symBild(typ, rot),
        g = q.g * s;
      d.addImage(q.url, 'PNG', a - g / 2, b - g / 2, g, g, q.k, 'FAST');
    }
  };
}

/* Zeichen für den Waldbrand, zusätzlich zu denen der Einsatzpläne */
const BLAUZ = '#1f2fd0';
Object.assign(SYM, {
  wende: {
    name: 'Wendeplatz TLF',
    w: 28,
    h: 28,
    z(x) {
      Z.kreis(x, 0, 0, 12.5, '#fff', '#1e7a1a', 2.4);
      x.strokeStyle = '#1e7a1a';
      x.lineWidth = 2.4;
      x.beginPath();
      x.arc(0, 1, 5.6, Math.PI * 0.95, Math.PI * 2.05);
      x.stroke();
      Z.linie(
        x,
        [
          [-5.6, 1],
          [-5.6, 7]
        ],
        '#1e7a1a',
        2.4
      );
      Z.poly(
        x,
        [
          [5.6, 7.5],
          [1.8, 1.6],
          [9.4, 1.6]
        ],
        '#1e7a1a'
      );
    }
  },
  schranke: {
    name: 'Schranke, Tor',
    w: 34,
    h: 18,
    z(x) {
      Z.feld(x, 32, 16, '#fff', '#111', 1);
      for (let i = 0; i < 4; i++) {
        x.fillStyle = i % 2 ? '#fff' : ROT;
        x.fillRect(-13 + i * 6.5, -3, 6.5, 6);
      }
      x.strokeStyle = '#111';
      x.lineWidth = 0.8;
      x.strokeRect(-13, -3, 26, 6);
    }
  },
  engpass: {
    name: 'Engpass, Gewicht',
    w: 28,
    h: 28,
    z(x) {
      Z.kreis(x, 0, 0, 11.5, '#fff', ROT, 3.2);
      Z.poly(
        x,
        [
          [-8, 0],
          [-3, -3.6],
          [-3, 3.6]
        ],
        '#111'
      );
      Z.poly(
        x,
        [
          [8, 0],
          [3, -3.6],
          [3, 3.6]
        ],
        '#111'
      );
    }
  },
  heli: {
    name: 'Landeplatz Heli',
    w: 28,
    h: 28,
    z(x) {
      Z.kreis(x, 0, 0, 12.5, '#fff', '#111', 2);
      Z.text(x, 'H', 15, '#111', 0.8);
    }
  },
  warte: {
    name: 'Warteraum',
    w: 28,
    h: 28,
    z(x) {
      Z.feld(x, 26, 26, '#fff', ROT, 2.2);
      Z.text(x, 'W', 15, ROT, 0.8);
    }
  },
  treff: {
    name: 'Treffpunkt Rettung',
    w: 28,
    h: 28,
    z(x) {
      Z.feld(x, 26, 26, GRUEN, null);
      x.fillStyle = '#fff';
      x.fillRect(-2.6, -9, 5.2, 18);
      x.fillRect(-9, -2.6, 18, 5.2);
    }
  },
  becken: {
    name: 'Löschwasserbecken',
    w: 34,
    h: 24,
    z(x) {
      Z.feld(x, 32, 20, '#fff', BLAUZ, 2.2);
      x.fillStyle = BLAUZ;
      x.fillRect(-13, 0, 26, 7.5);
    }
  }
});
export const ZEICHEN = [
  'zufahrt',
  'hydrant',
  'wbz',
  'becken',
  'wende',
  'schranke',
  'engpass',
  'warte',
  'treff',
  'heli',
  'gfachtung',
  'text'
];
export const zName = t => (t === 'zufahrt' ? 'Zufahrt' : t === 'text' ? 'Text' : SYM[t].name);

export const RASTERROT = '#d8171d';
function zeichneRaster(S, V, o) {
  const P = punktIn(V),
    b = ausschnitt(V),
    m = o.raster,
    px = m / V.mpp;
  if (!m || px < 7) return px < 7 && m ? 'zu fein' : '';
  for (const gross of [false, true]) {
    for (let x = Math.ceil(b[0] / m) * m; x <= b[2]; x += m)
      if ((x % 1000 === 0 && m < 1000) === gross) {
        const a = P([x, 0])[0];
        S.linie(
          [
            [a, 0],
            [a, V.h]
          ],
          RASTERROT,
          gross ? 1.9 : 0.7
        );
      }
    for (let y = Math.ceil(b[1] / m) * m; y <= b[3]; y += m)
      if ((y % 1000 === 0 && m < 1000) === gross) {
        const a = P([0, y])[1];
        S.linie(
          [
            [0, a],
            [V.w, a]
          ],
          RASTERROT,
          gross ? 1.9 : 0.7
        );
      }
  }
  const lang = m === 20 ? 11 : m === 100 ? 8 : m === 1000 ? 5 : 2,
    voll = o.rasterText !== 'kurz' && Math.min(9, (px * 0.92) / (lang * 0.6)),
    kurz = Math.min(10, px * 0.3),
    g = voll >= 4.4 ? voll : kurz;
  if (g < 4.4) return '';
  for (let x = Math.floor(b[0] / m) * m; x < b[2]; x += m)
    for (let y = Math.floor(b[1] / m) * m; y < b[3]; y += m) {
      const t = bors([x + m / 2, y + m / 2], m);
      if (!t) continue;
      const q = P([x + m / 2, y + m]),
        Y = o.rasterLage === 'mitte' ? q[1] + px / 2 : q[1] + g * 0.75 + 1;
      if (q[0] < px * 0.45 || q[0] > V.w - px * 0.45 || Y < g * 0.6 || Y > V.h - g * 0.6) continue;
      S.text(voll >= 4.4 ? t : t.split(' ').at(-1), q[0], Y, g, RASTERROT);
    }
  if (!(voll >= 4.4) && m < 1000) {
    const M = 1000;
    for (let x = Math.floor(b[0] / M) * M; x < b[2]; x += M)
      for (let y = Math.floor(b[1] / M) * M; y < b[3]; y += M) {
        const l = P([x, y + M]),
          r = P([x + M, y]),
          X = (Math.max(0, l[0]) + Math.min(V.w, r[0])) / 2,
          Y = (Math.max(0, l[1]) + Math.min(V.h, r[1])) / 2;
        if (Math.min(V.w, r[0]) - Math.max(0, l[0]) > 70 && Math.min(V.h, r[1]) - Math.max(0, l[1]) > 30)
          S.text(bors([x + 500, y + 500], M), X, Y, 18, RASTERROT);
      }
  }
  return '';
}
export function pfeilForm(X, Y, rot, s) {
  const w = ((rot || 0) * Math.PI) / 180,
    c = Math.cos(w),
    n = Math.sin(w);
  return [
    [0, -14],
    [11.2, -2.8],
    [4.8, -2.8],
    [4.8, 14],
    [-4.8, 14],
    [-4.8, -2.8],
    [-11.2, -2.8]
  ].map(([a, b]) => [X + (a * c - b * n) * s, Y + (a * n + b * c) * s]);
}
export const strichweise = (k, g) => k.d?.map(v => v * g);
function zeichneAbschnitt(S, V, s, g) {
  const P = punktIn(V),
    k = KLASSEN[s.k];
  if (k) S.linie(s.g.map(P), k.f, k.w * g, strichweise(k, g));
}
// Beschriftung einer Zufahrt: ohne eigene Lage hinter dem Pfeil
export const schriftPunkt = (z, V, g) => {
  if (z.lp) return punktIn(V)(z.lp);
  const [X, Y] = punktIn(V)(z.p),
    w = ((z.rot || 0) * Math.PI) / 180;
  return z.typ === 'zufahrt'
    ? [X - Math.sin(w) * 25 * g, Y + Math.cos(w) * 25 * g]
    : [X + (SYM[z.typ] ? SYM[z.typ].w * 0.4 : 0) * g + 7 * g, Y - 9 * g];
};
function zeichneZeichen(S, V, z, g) {
  const [X, Y] = punktIn(V)(z.p),
    G = g * (z.gr || 1);
  if (z.typ === 'zufahrt') {
    S.flaeche(pfeilForm(X, Y, z.rot, G), '#e31a1c', '#ffffff', 0.6 * G);
    if (z.nr) S.text(z.nr, ...schriftPunkt(z, V, G), 14.5 * G, '#e31a1c');
  } else if (z.typ === 'hydrant') zeichneHydrant(S, V, z.p, z.nr, G);
  else if (z.typ === 'text')
    (z.nr || 'Text').split('\n').forEach((t, i) => S.text(t, X, Y + i * 13 * G, 11 * G, z.farbe || '#111111'));
  else {
    S.bild(z.typ, X, Y, 0.85 * G, z.rot);
    if (z.nr) S.text(z.nr, X, Y + ((SYM[z.typ].h / 2) * 0.85 + 7) * G, 9.5 * G, '#111111');
  }
}
function zeichneHydrant(S, V, p, nr, g) {
  const [X, Y] = punktIn(V)(p);
  S.kreis(X, Y, 4.3 * g, '#2323ff', '#111a66', 0.7 * g);
  if (nr) S.text(nr, X + 5.5 * g, Y - 6 * g, 9 * g, '#2323ff', { align: 'left' });
}
export const alleHydranten = () => {
  const e = da(zustand.gel.zeichen).filter(
      z => z.typ === 'hydrant' && !zustand.hydranten.some(h => dist(h.p, z.p) < 8)
    ),
    alt = da(zustand.gel.zeichen).filter(z => z.typ === 'hydrant');
  return [
    ...zustand.hydranten.map(h => ({ p: h.p, nr: h.nr || alt.find(z => dist(z.p, h.p) < 8)?.nr || '', q: h.q })),
    ...e
  ];
};
export const kartenZeichen = o =>
  da(zustand.gel.zeichen).filter(z => z.typ !== 'hydrant' && !(o.aus || []).includes(z.typ));
// Der ganze Karteninhalt über dem Hintergrund
export function zeichneInhalt(S, V, o, g) {
  const r = ausschnitt(V, 60 * V.mpp),
    drin = p => p[0] > r[0] && p[0] < r[2] && p[1] > r[1] && p[1] < r[3];
  const h = zeichneRaster(S, V, o);
  const l = da(zustand.gel.abschnitte).filter(s => s.k && schneidet(s.g, r));
  for (const k of KL_IDS)
    if (!(o.aus || []).includes(k)) for (const s of l) if (s.k === k) zeichneAbschnitt(S, V, s, g);
  if (!(o.aus || []).includes('hydrant'))
    for (const z of alleHydranten()) if (drin(z.p)) zeichneHydrant(S, V, z.p, z.nr, g);
  for (const z of kartenZeichen(o)) if (drin(z.p)) zeichneZeichen(S, V, z, g);
  return h;
}

export function einrichten() {
  SYM.wbz.name = 'Wasserbezug offen';

  SYM.gfachtung.name = 'Gefahr';
}
