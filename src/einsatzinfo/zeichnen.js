/* Formen auf der Karte: gleich im Editor, im Mail, im PDF und online */
import { punktIn, strecke } from '../teile/kartenblatt.js';
import { SYM } from '../teile/signaturen.js';
import '../teile/verkehr.js'; // ergänzt SYM

export const FARBE = { rot: '#e30613', zufahrt: '#f07d00', umleitung: '#1766c2', einbahn: '#00803a' };
export const FORMEN = {
  strecke: { name: 'Strecke sperren', punkte: 2, hilfe: 'Der Strasse entlang klicken, Doppelklick oder Enter beendet' },
  flaeche: { name: 'Fläche sperren', punkte: 3, hilfe: 'Ecken klicken, Doppelklick oder Enter beendet' },
  einbahn: {
    name: 'Einbahn',
    punkte: 2,
    hilfe: 'Der Strasse entlang in der befahrbaren Richtung klicken, Doppelklick oder Enter beendet'
  },
  zufahrt: { name: 'Zufahrt', punkte: 2, hilfe: 'Anfahrt in Fahrtrichtung klicken, Doppelklick oder Enter beendet' },
  umleitung: {
    name: 'Umleitung',
    punkte: 2,
    hilfe: 'Umleitung in Fahrtrichtung klicken, Doppelklick oder Enter beendet'
  }
};
export const SIGNALE = [
  'vfahrverbot',
  'veinfahrt',
  'vumleitung',
  'vumpfeil',
  'vgefahr',
  'vlatte',
  'vkegel',
  'vblock',
  'vdienst',
  'sammel'
];
export const betrifft = f => f.typ === 'einbahn' || f.typ === 'strecke' || f.typ === 'flaeche';
export const punkteVon = f => f.g || [f.p];

const FELD = 592; // Breite der Karte im Mail. Darauf beziehen sich alle Strichstärken.
export const KARTE = { w: FELD, h: 388 };
// So weit, dass man die Umgebung erkennt: mindestens so viele Meter und so viel mal grösser als das Gezeichnete
const BREITE = 400,
  UMGEBUNG = 2.2;
// Ausschnitt rund um alles Gezeichnete, oder von Hand gewählt
export function feldVon(d) {
  if (d.ausschnitt) return { m: d.ausschnitt.m, mpp: d.ausschnitt.breite / KARTE.w, ...KARTE };
  const p = d.formen.flatMap(punkteVon);
  if (!p.length) return null;
  const x = p.map(q => q[0]),
    y = p.map(q => q[1]),
    b = Math.max(...x) - Math.min(...x),
    h = Math.max(...y) - Math.min(...y),
    breite = Math.max(BREITE, b * UMGEBUNG, (h * UMGEBUNG * KARTE.w) / KARTE.h);
  return {
    m: [(Math.max(...x) + Math.min(...x)) / 2, (Math.max(...y) + Math.min(...y)) / 2],
    mpp: breite / KARTE.w,
    ...KARTE
  };
}

const weg = (x, p, zu) => {
  x.beginPath();
  p.forEach((q, i) => (i ? x.lineTo(...q) : x.moveTo(...q)));
  if (zu) x.closePath();
};
function pfeil(x, p, farbe, s, gestrichelt) {
  if (p.length < 2) return;
  const [ax, ay] = p.at(-2),
    [ex, ey] = p.at(-1),
    l = Math.hypot(ex - ax, ey - ay) || 1,
    ux = (ex - ax) / l,
    uy = (ey - ay) / l,
    k = 26 * s, // Länge der Spitze
    b = 15 * s,
    fuss = [ex - ux * k, ey - uy * k];
  x.save();
  x.lineJoin = 'round';
  x.lineCap = 'butt';
  for (const [f, w] of [
    ['#ffffff', 13 * s],
    [farbe, 9 * s]
  ]) {
    x.setLineDash(gestrichelt && f !== '#ffffff' ? [16 * s, 8 * s] : []);
    weg(x, [...p.slice(0, -1), [fuss[0] + ux * 2 * s, fuss[1] + uy * 2 * s]]);
    x.strokeStyle = f;
    x.lineWidth = w;
    x.stroke();
  }
  x.setLineDash([]);
  weg(
    x,
    [
      [ex, ey],
      [fuss[0] - uy * b, fuss[1] + ux * b],
      [fuss[0] + uy * b, fuss[1] - ux * b]
    ],
    true
  );
  x.strokeStyle = '#fff';
  x.lineWidth = 3 * s;
  x.stroke();
  x.fillStyle = farbe;
  x.fill();
  x.restore();
}
const MAL = {
  flaeche(x, p, f, s) {
    weg(x, p, true);
    x.fillStyle = FARBE.rot + '80';
    x.fill();
    x.lineJoin = 'round';
    x.strokeStyle = FARBE.rot;
    x.lineWidth = 3 * s;
    x.stroke();
  },
  // So breit wie eine Strasse, aber nie so schmal, dass man die Sperrung übersieht
  strecke(x, p, f, s, mpp) {
    const w = Math.max(12 * s, 7 / mpp);
    x.save();
    x.lineCap = 'butt';
    x.lineJoin = 'round';
    weg(x, p);
    x.strokeStyle = FARBE.rot;
    x.lineWidth = w;
    x.stroke();
    x.strokeStyle = '#fff';
    x.lineWidth = w * 0.45;
    x.setLineDash([9 * s, 9 * s]);
    x.stroke();
    x.restore();
  },
  // Weisse Winkel zeigen die befahrbare Richtung, am Ende steht «Einfahrt verboten»
  einbahn(x, p, f, s, mpp) {
    const w = Math.max(14 * s, 7 / mpp),
      k = w * 0.26;
    x.save();
    x.lineJoin = 'round';
    weg(x, p);
    x.strokeStyle = '#fff';
    x.lineWidth = w + 4 * s;
    x.stroke();
    x.strokeStyle = FARBE.einbahn;
    x.lineWidth = w;
    x.stroke();
    x.strokeStyle = '#fff';
    x.lineWidth = w * 0.17;
    x.lineCap = 'round';
    const lang = p.slice(1).reduce((l, q, i) => l + strecke(p[i], q), 0),
      n = Math.max(1, Math.floor(lang / (w * 1.9)));
    let i = 1,
      vor = 0;
    for (let j = 0; j < n; j++) {
      const ziel = ((j + 0.5) * lang) / n;
      while (i < p.length - 1 && vor + strecke(p[i - 1], p[i]) < ziel) vor += strecke(p[i - 1], p[i++]);
      const [ax, ay] = p[i - 1],
        l = strecke(p[i - 1], p[i]) || 1,
        ux = (p[i][0] - ax) / l,
        uy = (p[i][1] - ay) / l,
        cx = ax + ux * (ziel - vor),
        cy = ay + uy * (ziel - vor);
      weg(x, [
        [cx - ux * k - uy * k, cy - uy * k + ux * k],
        [cx + ux * k, cy + uy * k],
        [cx - ux * k + uy * k, cy - uy * k - ux * k]
      ]);
      x.stroke();
    }
    const [ax, ay] = p.at(-2),
      [ex, ey] = p.at(-1),
      l = strecke(p.at(-2), p.at(-1)) || 1;
    x.translate(ex + ((ex - ax) / l) * 15 * s, ey + ((ey - ay) / l) * 15 * s);
    x.scale(s * 0.8, s * 0.8);
    SYM.veinfahrt.z(x, {});
    x.restore();
  },
  zufahrt: (x, p, f, s) => pfeil(x, p, FARBE.zufahrt, s),
  umleitung: (x, p, f, s) => pfeil(x, p, FARBE.umleitung, s, true),
  zeichen(x, [[a, b]], f, s) {
    x.save();
    x.translate(a, b);
    x.scale(s * (f.gr || 1), s * (f.gr || 1));
    x.rotate(((f.rot || 0) * Math.PI) / 180);
    SYM[f.sym]?.z(x, {});
    x.restore();
  },
  text(x, [[a, b]], f, s) {
    const g = 15 * s * (f.gr || 1);
    x.font = `bold ${g}px Arial,Helvetica,sans-serif`;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.lineJoin = 'round';
    x.strokeStyle = '#fff';
    x.lineWidth = g * 0.3;
    (f.text || 'Text').split('\n').forEach((t, i) => {
      x.strokeText(t, a, b + i * g * 1.2);
      x.fillStyle = '#111';
      x.fillText(t, a, b + i * g * 1.2);
    });
  }
};
const STRASSE = ['strecke', 'einbahn']; // so breit wie eine Strasse
const REIHE = ['flaeche', 'strecke', 'einbahn', 'umleitung', 'zufahrt', 'zeichen', 'text'];
// s: Strichgrösse, 1 = wie im Mail
export function formenMalen(x, V, formen, s) {
  const P = punktIn(V);
  for (const t of REIHE) for (const f of formen) if (f.typ === t) MAL[t](x, punkteVon(f).map(P), f, s, V.mpp);
}

// Was eine Strassenbezeichnung verdecken würde. Halbe Breiten wie oben gezeichnet. s: Strichgrösse
const BREIT = { strecke: 6, einbahn: 9, flaeche: 2, zufahrt: 7, umleitung: 7 };
export const hindernisse = (formen, s = 1) =>
  formen.flatMap(f => {
    if (f.g)
      return { p: f.g, zu: f.typ === 'flaeche', halb: BREIT[f.typ] * s, meter: STRASSE.includes(f.typ) ? 3.5 : 0 };
    return f.typ === 'zeichen' ? { p: [f.p], halb: 17 * s * (f.gr || 1) } : [];
  });

/* ---------- Treffen mit der Maus ---------- */
function abstandZu(g, p, zu) {
  const l = zu ? [...g, g[0]] : g;
  let b = Infinity;
  for (let i = 1; i < l.length; i++) {
    const [ax, ay] = l[i - 1],
      dx = l[i][0] - ax,
      dy = l[i][1] - ay,
      q = dx * dx + dy * dy,
      t = q ? Math.max(0, Math.min(1, ((p[0] - ax) * dx + (p[1] - ay) * dy) / q)) : 0;
    b = Math.min(b, strecke(p, [ax + t * dx, ay + t * dy]));
  }
  return b;
}
function drinnen(g, [x, y]) {
  let r = false;
  for (let i = 0, j = g.length - 1; i < g.length; j = i++)
    if (g[i][1] > y !== g[j][1] > y && x < ((g[j][0] - g[i][0]) * (y - g[i][1])) / (g[j][1] - g[i][1]) + g[i][0])
      r = !r;
  return r;
}
// Entfernung eines Orts zum betroffenen Bereich in Metern, 0 = mittendrin
export function zurSperrung(formen, p) {
  return Math.min(
    ...formen
      .filter(betrifft)
      .map(f => (f.typ === 'flaeche' && drinnen(f.g, p) ? 0 : abstandZu(f.g, p, f.typ === 'flaeche'))),
    Infinity
  );
}
export function treffer(formen, p, mpp, s) {
  for (const t of [...REIHE].reverse())
    for (const f of [...formen].reverse()) {
      if (f.typ !== t) continue;
      if (f.p) {
        if (strecke(f.p, p) < 17 * s * (f.gr || 1) * mpp) return f;
      } else if (f.typ === 'flaeche' && drinnen(f.g, p)) return f;
      else if (abstandZu(f.g, p, f.typ === 'flaeche') < Math.max(10 * mpp, STRASSE.includes(f.typ) ? 4 : 0)) return f;
    }
  return null;
}
