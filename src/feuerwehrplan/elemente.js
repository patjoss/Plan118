/* ---------- Zeichnen: dieselbe Funktion für Bildschirm und PDF ---------- */
import { abschnittName, sichtbar } from './abschnitte.js';
import { zeichneBors } from './bors.js';
import { BORSQUELLE, borsStufe } from '../teile/borsraster.js';
import { zeichneRaster } from './extras.js';
import { BASIS } from '../teile/grundkarten.js';
import { PT, ab, anzahlText, dicht, laenge, masstab, rund10, schlaeuche, sicht, spur, vorz } from './geometrie.js';
import { datumCH } from './grund.js';
import { BH, BW } from './plan.js';
import { hydranten } from './planliste.js';
import { zustand } from './zustand.js';
import { ebZeilen } from '../teile/ebenen/bild.js';
import { ebenenQuellen } from '../teile/ebenen/grund.js';
import { ROT, SYM, Z } from '../teile/signaturen.js';
import { FLAECHEN, LINIEN, MITTEL, TEXTE } from '../teile/zeichen.js';
import { umrissMit } from '../teile/umriss.js';

export const umriss = umrissMit('Arial');
export const messX = document.createElement('canvas').getContext('2d');
export function textMasse(e, g) {
  const z = (e.text || ' ').split('\n'),
    px = 11 * g * (e.gr || 1);
  let w = 0;
  z.forEach((t, i) => {
    messX.font = `${i && e.stil !== 'blau' ? '' : 'bold '}${px}px Arial`;
    w = Math.max(w, messX.measureText(t).width);
  });
  return { z, px, w: w + px * 1.1, h: z.length * px * 1.25 + px * 0.5 };
}
export function schriftzug(e) {
  // Beschriftung bei Linien und Abschnitten
  if (e.art === 'flaeche') return [e.text || (e.typ === 'abschnitt' ? abschnittName(e.abschnitt) : '')].filter(Boolean);
  if (!LINIEN[e.typ].mass || !e.mass) return e.text ? [e.text] : [];
  const t = [(e.text ? e.text + ', ' : '') + `ca. ${rund10(laenge(e))} Meter`];
  t.push(anzahlText(schlaeuche(laenge(e))));
  if (e.hoeheZeigen && e.hoehe?.spur === spur(e)) t.push(`${vorz(e.hoehe.diff)} m Höhe`);
  return t;
}
export function schriftOrt(e, k) {
  if (e.lp) return ab(e.lp, k);
  const p = dicht(e).map(q => ab(q, k));
  if (e.art === 'flaeche') {
    const o = p.reduce((a, b) => (b[1] < a[1] ? b : a));
    return [o[0], o[1] - 13];
  }
  const m = p[Math.floor(p.length / 2)];
  return p.length === 2 ? [(p[0][0] + p[1][0]) / 2 + 48, (p[0][1] + p[1][1]) / 2] : [m[0] + 48, m[1]];
}
export const linienFarbe = e => e.farbe || (e.art === 'linie' ? LINIEN : FLAECHEN)[e.typ].farbe;
export function zeichneElement(x, e, k, g) {
  if (e.art === 'sym') {
    const d = SYM[e.typ];
    if (!d) return;
    const [X, Y] = ab([e.lon, e.lat], k),
      f = g * (e.gr || 1);
    x.save();
    x.translate(X, Y);
    if (d.kreis) {
      const r = (e.r || 50) / masstab(k) / PT;
      x.setLineDash([9, 6]);
      Z.kreis(x, 0, 0, r, '#e306130d', ROT, 2.2);
      x.setLineDash([]);
      Z.kreis(x, 0, 0, 2.6 * g, ROT);
      umriss(x, `${e.text ? e.text + ' ' : ''}${e.r || 50} m`, 12 * f, ROT, 0, -r);
      x.restore();
      return;
    }
    if (d.masse) {
      x.rotate(((e.rot || 0) * Math.PI) / 180);
      const p = 1 / masstab(k) / PT;
      Z.stell(x, Math.max(6, (e.l || 11) * p), Math.max(4, (e.b || 6) * p));
    } else {
      x.scale(f, f);
      if (d.dreh) x.rotate(((e.rot || 0) * Math.PI) / 180);
      d.z(x, { ...e, text: e.text ?? d.text });
    }
    x.restore();
    return;
  }
  if (e.art === 'text') {
    const m = textMasse(e, g),
      [X, Y] = ab([e.lon, e.lat], k),
      [fond, schrift, rand] = TEXTE[e.stil];
    if (e.ziel) {
      const [a, b] = ab(e.ziel, k),
        farbe = e.stil === 'rot' ? ROT : e.stil === 'blau' ? MITTEL : '#111';
      // Der Hinweispfeil beginnt am Rand des Kastens
      const dx = a - X,
        dy = b - Y,
        t = Math.min(m.w / 2 / Math.abs(dx || 1e-9), m.h / 2 / Math.abs(dy || 1e-9));
      if (t < 1) {
        for (const [c, lw] of e.stil === 'gelb'
          ? [
              ['#111', 4.2],
              ['#ffe600', 2.4]
            ]
          : [[farbe, 1.8]])
          pfeilLinie(
            x,
            [
              [X + dx * t, Y + dy * t],
              [a, b]
            ],
            c,
            lw * g,
            'offen',
            g
          );
      }
    }
    if (fond) {
      x.fillStyle = fond;
      x.fillRect(X - m.w / 2, Y - m.h / 2, m.w, m.h);
      x.strokeStyle = rand;
      x.lineWidth = 1;
      x.strokeRect(X - m.w / 2, Y - m.h / 2, m.w, m.h);
    }
    m.z.forEach((t, i) => {
      const y = Y - m.h / 2 + m.px * (0.92 + i * 1.25);
      if (!fond) return umriss(x, t, m.px, schrift, X, y);
      x.font = `${i ? '' : 'bold '}${m.px}px Arial`;
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.fillStyle = schrift;
      x.fillText(t, X, y);
    });
    return;
  }
  const p = dicht(e).map(q => ab(q, k)),
    farbe = linienFarbe(e);
  if (!p.length) return;
  if (e.art === 'flaeche') {
    const d = FLAECHEN[e.typ];
    x.save();
    x.beginPath();
    p.forEach((q, i) => (i ? x.lineTo(...q) : x.moveTo(...q)));
    if (p.length > 2) x.closePath();
    if (d.fuell && p.length > 2) {
      x.fillStyle = farbe + '22';
      x.fill();
    }
    x.lineJoin = 'round';
    if (d.strich) x.setLineDash(d.strich);
    x.strokeStyle = farbe;
    x.lineWidth = d.lw;
    x.stroke();
    x.restore();
  } else {
    const d = LINIEN[e.typ];
    if (d.zeichen && p.length > 1) {
      pfeilLinie(x, p, farbe, d.lw, d.spitze, g);
      x.save();
      x.setLineDash([]);
      umriss(x, d.zeichen, 15 * g, farbe, ...sichtbareMitte(p));
      x.restore();
    } else if (p.length > 1) pfeilLinie(x, p, farbe, d.lw, d.spitze, g);
  }
  const t = schriftzug(e);
  if (t.length) {
    const [X, Y] = schriftOrt(e, k),
      px = (e.art === 'flaeche' ? 14 : 11.5) * g * (e.gr || 1);
    t.forEach((s, i) => umriss(x, s, i ? px * 0.85 : px, farbe, X, Y + i * px * 1.15));
  }
}
// Mitte des Teils einer Linie, der im Kartenfeld liegt
function sichtbareMitte(p) {
  const r = [];
  for (let i = 1; i < p.length; i++) {
    const [a, b] = [p[i - 1], p[i]],
      n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4));
    for (let j = 0; j < n; j++) r.push([a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n]);
  }
  const s = r.filter(([X, Y]) => X > 8 && Y > 8 && X < BW - 8 && Y < BH - 8),
    m = s.length ? s : r;
  return m[Math.floor(m.length * 0.4)];
}
export function pfeilLinie(x, p, farbe, lw, spitze, g) {
  x.save();
  x.strokeStyle = x.fillStyle = farbe;
  x.lineWidth = lw;
  x.lineJoin = 'round';
  x.lineCap = 'round';
  const e = p.at(-1);
  let v = p.at(-2);
  for (let i = p.length - 2; i >= 0 && Math.hypot(e[0] - v[0], e[1] - v[1]) < 9 * g; i--) v = p[i];
  const a = Math.atan2(e[1] - v[1], e[0] - v[0]),
    L = (spitze === 'voll' ? 11 : 14) * g;
  const s = w => [e[0] - L * Math.cos(a + w), e[1] - L * Math.sin(a + w)];
  x.beginPath();
  p.forEach((q, i) =>
    i
      ? i === p.length - 1 && spitze === 'voll'
        ? x.lineTo(e[0] - L * 0.8 * Math.cos(a), e[1] - L * 0.8 * Math.sin(a))
        : x.lineTo(...q)
      : x.moveTo(...q)
  );
  x.stroke();
  if (spitze === 'band') {
    x.lineCap = 'butt';
    x.strokeStyle = '#fff';
    x.lineWidth = lw * 0.6;
    x.setLineDash([7 * g, 7 * g]);
    x.beginPath();
    p.forEach((q, i) => (i ? x.lineTo(...q) : x.moveTo(...q)));
    x.stroke();
  }
  if (spitze === 'offen') {
    x.beginPath();
    x.moveTo(...s(0.5));
    x.lineTo(...e);
    x.lineTo(...s(-0.5));
    x.stroke();
  }
  if (spitze === 'voll') {
    x.beginPath();
    x.moveTo(...e);
    x.lineTo(...s(0.42));
    x.lineTo(...s(-0.42));
    x.closePath();
    x.fill();
  }
  x.restore();
}
export const REIHE = { flaeche: 0, linie: 1, sym: 2, text: 3 };
const rang = e => (SYM[e.typ]?.kreis ? 0.5 : REIHE[e.art]); // Absperrkreise liegen unter allen Zeichen
export const geordnet = () =>
  zustand.doc.elemente
    .map((e, i) => [e, i])
    .sort((a, b) => rang(a[0]) - rang(b[0]) || a[1] - b[1])
    .map(a => a[0]);
export function zeichneBlatt(x, b) {
  const k = b.karte;
  zeichneBors(x, b); // unter allen Zeichen
  for (const e of geordnet().filter(e => e.art === 'flaeche')) mitDeckung(x, e, b);
  if (b.hydranten)
    for (const h of hydranten) {
      const [X, Y] = ab(h.p, k);
      if (X < -9 || Y < -9 || X > BW + 9 || Y > BH + 9) continue;
      x.save();
      x.translate(X, Y);
      x.scale(0.62 * b.gr, 0.62 * b.gr);
      SYM.hydrant.z(x);
      x.restore();
      if (h.nr && masstab(k) <= 2600) umriss(x, h.nr, 8 * b.gr, '#2d4a9b', X + 7.5 * b.gr, Y - 5 * b.gr, 'left');
    }
  for (const e of geordnet().filter(e => e.art !== 'flaeche')) mitDeckung(x, e, b);
}
function mitDeckung(x, e, b) {
  const s = sichtbar(e, b);
  if (!s) return;
  x.save();
  x.globalAlpha = s;
  zeichneElement(x, sicht(e, b), b.karte, b.gr);
  x.restore();
}
export function beiwerk(x, b) {
  // Nordpfeil, Massstab und Quelle
  if (b.raster === true) zeichneRaster(x, b.karte);
  const k = b.karte,
    q = [BASIS[k.basis].quelle];
  if (b.hydranten) {
    const da = new Set(
      hydranten
        .filter(h => {
          const [a, c] = ab(h.p, k);
          return a > 0 && c > 0 && a < BW && c < BH;
        })
        .map(h => h.q)
    );
    if (da.size) q.push('Hydranten: ' + [...da].map(h => `${h.name} ${datumCH(h.stand)}`).join(', '));
  }
  if (borsStufe(b)) q.push(BORSQUELLE);
  q.push(...ebenenQuellen(b.ebenen));
  x.font = '8px Arial';
  const qz = ebZeilen(x, q, BW - 20),
    hoch = (qz.length - 1) * 10;
  const mpp = masstab(k) * PT,
    L = [5, 10, 20, 50, 100, 200, 500, 1000].filter(n => n / mpp <= 150).pop() || 5,
    w = L / mpp,
    X = BW - w - 26;
  x.save();
  x.translate(0, -hoch);
  x.fillStyle = '#ffffffe8';
  x.fillRect(X - 10, BH - 50, w + 26, 34);
  x.strokeStyle = '#111';
  x.lineWidth = 2;
  x.beginPath();
  x.moveTo(X, BH - 30);
  x.lineTo(X, BH - 24);
  x.lineTo(X + w, BH - 24);
  x.lineTo(X + w, BH - 30);
  x.stroke();
  x.fillStyle = '#111';
  x.font = 'bold 11px Arial';
  x.textAlign = 'center';
  x.textBaseline = 'alphabetic';
  x.fillText(L + ' m', X + w / 2, BH - 33);
  x.restore();
  x.save();
  x.translate(BW - 26, 34);
  x.fillStyle = '#ffffffe8';
  x.fillRect(-15, -26, 30, 52);
  Z.poly(
    x,
    [
      [0, -22],
      [8, 0],
      [0, -5],
      [-8, 0]
    ],
    '#111'
  );
  x.font = 'bold 18px Arial';
  x.fillStyle = '#111';
  x.fillText('N', 0, 19);
  x.restore();
  x.font = '8px Arial';
  x.textAlign = 'right';
  qz.reverse().forEach((t, i) => {
    const tw = x.measureText(t).width,
      y = BH - i * 10;
    x.fillStyle = '#ffffffe8';
    x.fillRect(BW - tw - 10, y - 13, tw + 10, i ? 10 : 13);
    x.fillStyle = '#333';
    x.fillText(t, BW - 5, y - 3.8);
  });
}
