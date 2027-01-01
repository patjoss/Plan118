/* ---------- Bildschirm zeichnen ---------- */
import { mitBasis } from '../../teile/ebenen/grund.js';
import { textMasse, zeichneBlatt, zeichneElement } from '../elemente.js';
import { NUMMER, PT, ab, alsNummer, anzahlText, auf, dicht, laenge, masstab, schlaeuche, sicht } from '../geometrie.js';
import { $ } from '../grund.js';
import { ebAuf, ebBlatt } from '../kartenebenen.js';
import { BH, BW } from '../blattmass.js';
import { spalteZeigen } from '../spalte.js';
import { stellen } from '../stellen.js';
import { FB, FH } from './ansicht.js';
import { vorlage } from './einsetzen.js';
import { werkzeugleiste } from './leiste.js';
import { zustand } from '../zustand.js';
import { ebenenMalen, ebenenSchirm } from '../../teile/ebenen/bild.js';
import { SYM, Z } from '../../teile/signaturen.js';
import { LINIEN } from '../../teile/zeichen.js';

let malt = 0;
export function male() {
  if (malt) return;
  malt = requestAnimationFrame(() => {
    malt = 0;
    if (!zustand.doc || $('v-edit').hidden) return;
    const c = $('ebene'),
      x = c.getContext('2d'),
      f = c.width / FB;
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.clearRect(0, 0, c.width, c.height);
    x.setTransform(f * zustand.S, 0, 0, f * zustand.S, zustand.VX * f, zustand.VY * f);
    ebenenMalen(
      x,
      ebenenSchirm(
        mitBasis(zustand.blatt.karte, zustand.blatt.ebenen),
        ebBlatt(zustand.blatt.karte),
        1800,
        1800 / BW,
        male
      ),
      ebAuf(zustand.blatt.karte)
    );
    zeichneBlatt(x, zustand.blatt);
    // Ausserhalb des Blatts abgedunkelt: Das wird nicht gedruckt
    x.save();
    x.beginPath();
    x.rect(-zustand.VX / zustand.S - 2, -zustand.VY / zustand.S - 2, FB / zustand.S + 4, FH / zustand.S + 4);
    x.rect(0, 0, BW, BH);
    x.fillStyle = '#d9d9d5cc';
    x.fill('evenodd');
    x.strokeStyle = '#111';
    x.lineWidth = 1 / zustand.S;
    x.strokeRect(0, 0, BW, BH);
    x.restore();
    spalteZeigen();
    if (zustand.gesperrt) {
      if (zustand.ueber && !zustand.zug && !zustand.setzen && !zustand.gewaehlt.includes(zustand.ueber))
        umrande(x, sicht(zustand.ueber, zustand.blatt), 1.2, '#2f6fd099');
      for (const e of zustand.gewaehlt) umrande(x, sicht(e, zustand.blatt), 1.8, '#2f6fd0');
      if (zustand.wahl) zeichneGriffe(x);
    }
    if (zustand.zug?.art === 'zeichnen') zeichneEntwurf(x);
    if (zustand.geist && zustand.setzen) zeichneGeist(x);
    x.lineWidth = 1 / zustand.S;
    x.strokeStyle = '#e0007a';
    for (const [a, b] of zustand.linienHilfe) {
      x.beginPath();
      x.moveTo(...a);
      x.lineTo(...b);
      x.stroke();
    }
    if (zustand.zug?.art === 'rahmen' && zustand.zug.bis) {
      const [a, b] = [zustand.zug.von, zustand.zug.bis];
      x.fillStyle = '#2f6fd022';
      x.strokeStyle = '#2f6fd0';
      x.fillRect(a[0], a[1], b[0] - a[0], b[1] - a[1]);
      x.strokeRect(a[0], a[1], b[0] - a[0], b[1] - a[1]);
    }
    if (zustand.zug?.text) schild(x, zustand.zug.text, zustand.zug.maus0);
    werkzeugleiste();
  });
}
function schild(x, t, p) {
  if (!p) return;
  const h = 20 / zustand.S,
    px = 12.5 / zustand.S;
  x.font = `bold ${px}px Arial`;
  const w = x.measureText(t).width + 12 / zustand.S,
    X = p[0] + 14 / zustand.S,
    Y = p[1] + 16 / zustand.S;
  x.fillStyle = '#111';
  x.fillRect(X, Y, w, h);
  x.fillStyle = '#fff';
  x.textAlign = 'left';
  x.textBaseline = 'middle';
  x.fillText(t, X + 6 / zustand.S, Y + h / 2);
}
function umrande(x, e, lw, farbe) {
  x.save();
  x.strokeStyle = farbe;
  x.lineWidth = lw / zustand.S;
  if (e.pts) {
    const p = dicht(e).map(q => ab(q, zustand.blatt.karte));
    x.beginPath();
    p.forEach((q, i) => (i ? x.lineTo(...q) : x.moveTo(...q)));
    if (e.art === 'flaeche') x.closePath();
    x.lineWidth = 8 / zustand.S;
    x.lineJoin = 'round';
    x.strokeStyle = '#2f6fd040';
    x.stroke();
  } else {
    const b = kasten(e);
    x.translate(b.X, b.Y);
    x.rotate(b.rot);
    x.strokeRect(-b.w / 2 - 3 / zustand.S, -b.h / 2 - 3 / zustand.S, b.w + 6 / zustand.S, b.h + 6 / zustand.S);
  }
  x.restore();
}
function zeichneEntwurf(x) {
  const e = { ...zustand.zug.e, pts: zustand.zug.maus ? [...zustand.zug.e.pts, zustand.zug.maus] : zustand.zug.e.pts };
  if (e.pts.length > 1) zeichneElement(x, { ...e, mass: false, text: '' }, zustand.blatt.karte, zustand.blatt.gr);
  zustand.zug.e.pts.forEach((p, i) =>
    Z.kreis(
      x,
      ...ab(p, zustand.blatt.karte),
      (zustand.zug.zu && !i ? 7 : 4) / zustand.S,
      zustand.zug.zu && !i ? '#2f6fd0' : '#fff',
      '#2f6fd0',
      2 / zustand.S
    )
  );
  if (e.art === 'linie' && e.pts.length > 1 && zustand.zug.maus) {
    const m = laenge(e);
    schild(
      x,
      `${Math.round(m)} m${LINIEN[e.typ].mass ? ', ' + anzahlText(schlaeuche(m)) : ''}`,
      ab(zustand.zug.maus, zustand.blatt.karte)
    );
  }
}
function zeichneGeist(x) {
  if (zustand.setzen.art !== 'sym' && zustand.setzen.art !== 'text') return;
  const [lon, lat] = auf(zustand.geist, zustand.blatt.karte);
  x.save();
  x.globalAlpha = 0.6;
  const e = vorlage(zustand.setzen, lon, lat, zustand.geist);
  if (alsNummer(e)) e.nr = String(stellen(zustand.blatt).length + 1);
  zeichneElement(x, sicht(e, zustand.blatt), zustand.blatt.karte, zustand.blatt.gr);
  x.restore();
}
export function kasten(e) {
  const k = zustand.blatt.karte,
    g = zustand.blatt.gr;
  if (alsNummer(e)) {
    const [X, Y] = ab([e.lon, e.lat], k),
      d = 2 * NUMMER * g * (e.gr || 1);
    return { X, Y, w: d, h: d, rot: 0 };
  }
  if (e.art === 'text') {
    const m = textMasse(e, g),
      [X, Y] = ab([e.lon, e.lat], k);
    return { X, Y, w: m.w, h: m.h, rot: 0 };
  }
  const d = SYM[e.typ],
    [X, Y] = ab([e.lon, e.lat], k),
    f = g * (e.gr || 1),
    p = 1 / masstab(k) / PT;
  if (d.kreis) {
    const w = (e.r || 50) * 2 * p;
    return { X, Y, w, h: w, rot: 0 };
  }
  return {
    X,
    Y,
    w: d.masse ? (e.l || 11) * p : d.w * f,
    h: d.masse ? (e.b || 6) * p : d.h * f,
    rot: d.dreh ? ((e.rot || 0) * Math.PI) / 180 : 0
  };
}
const eckpunkte = (b, r = 0) =>
  [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1]
  ].map(([i, j]) => {
    const x = i * (b.w / 2 + r),
      y = j * (b.h / 2 + r),
      c = Math.cos(b.rot),
      s = Math.sin(b.rot);
    return [b.X + x * c - y * s, b.Y + x * s + y * c];
  });
export function huelle(e) {
  const p = e.pts ? dicht(e).map(q => ab(q, zustand.blatt.karte)) : eckpunkte(kasten(e)),
    X = p.map(q => q[0]),
    Y = p.map(q => q[1]);
  return { l: Math.min(...X), r: Math.max(...X), o: Math.min(...Y), u: Math.max(...Y) };
}
export const vereint = l =>
  l.reduce((a, b) => ({ l: Math.min(a.l, b.l), r: Math.max(a.r, b.r), o: Math.min(a.o, b.o), u: Math.max(a.u, b.u) }));
export function griffe(e) {
  e = sicht(e, zustand.blatt);
  const k = zustand.blatt.karte,
    r = [];
  if (e.pts) {
    e.pts.forEach((p, i) => r.push({ art: 'punkt', i, p: ab(p, k) }));
    const n = e.art === 'flaeche' ? e.pts.length : e.pts.length - 1;
    for (let i = 0; i < n; i++) {
      const a = ab(e.pts[i], k),
        b = ab(e.pts[(i + 1) % e.pts.length], k);
      if (Math.hypot(a[0] - b[0], a[1] - b[1]) > 30 / zustand.S)
        r.push({ art: 'neu', i: i + 1, p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] });
    }
  }
  if (e.ziel) r.push({ art: 'ziel', p: ab(e.ziel, k) });
  if (!e.pts) {
    const b = kasten(e);
    eckpunkte(b, 3 / zustand.S).forEach((p, i) => r.push({ art: 'ecke', i, p }));
    if (SYM[e.typ]?.dreh) {
      const d = b.h / 2 + 24 / zustand.S;
      r.push({ art: 'dreh', p: [b.X + Math.sin(b.rot) * d, b.Y - Math.cos(b.rot) * d] });
    }
  }
  return r;
}
function zeichneGriffe(x) {
  x.save();
  for (const g of griffe(zustand.wahl)) {
    if (g.art === 'ecke') {
      const a = 7 / zustand.S;
      x.fillStyle = '#fff';
      x.strokeStyle = '#2f6fd0';
      x.lineWidth = 1.6 / zustand.S;
      x.fillRect(g.p[0] - a / 2, g.p[1] - a / 2, a, a);
      x.strokeRect(g.p[0] - a / 2, g.p[1] - a / 2, a, a);
    } else
      Z.kreis(
        x,
        ...g.p,
        (g.art === 'neu' ? 3.6 : 5.5) / zustand.S,
        g.art === 'neu' ? '#ffffffaa' : g.art === 'dreh' ? '#2f6fd0' : '#fff',
        '#2f6fd0',
        1.8 / zustand.S
      );
  }
  x.restore();
}
