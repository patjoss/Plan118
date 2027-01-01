/* ---------- Treffer und Fang ---------- */
import { sichtbar } from '../abschnitte.js';
import { geordnet, messX, schriftOrt, schriftzug } from '../elemente.js';
import { ab, auf, dicht, sicht } from '../geometrie.js';
import { $ } from '../grund.js';
import { BH, BW } from '../blattmass.js';
import { hydranten } from '../planliste.js';
import { alleSichtbaren } from './auswahl.js';
import { huelle, kasten } from './schirm.js';
import { zustand } from '../zustand.js';
import { SYM } from '../../teile/signaturen.js';
import { ausrichten } from '../../teile/hilfslinien.js';

const abstand = (p, a, b) => {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
};
function trifft(e, p) {
  const k = zustand.blatt.karte;
  if (SYM[e.typ]?.kreis) {
    const b = kasten(e),
      n = Math.hypot(p[0] - b.X, p[1] - b.Y);
    return Math.abs(n - b.w / 2) < 7 / zustand.S || n < 8 / zustand.S ? 'ganz' : null;
  }
  if (!e.pts) {
    const b = kasten(e),
      c = Math.cos(-b.rot),
      s = Math.sin(-b.rot),
      dx = p[0] - b.X,
      dy = p[1] - b.Y;
    return Math.abs(dx * c - dy * s) <= b.w / 2 + 4 / zustand.S && Math.abs(dx * s + dy * c) <= b.h / 2 + 4 / zustand.S
      ? 'ganz'
      : null;
  }
  const t = schriftzug(e);
  if (t.length) {
    const [X, Y] = schriftOrt(e, k),
      px = (e.art === 'flaeche' ? 14 : 11.5) * zustand.blatt.gr * (e.gr || 1);
    messX.font = `bold ${px}px Arial`;
    const w = Math.max(...t.map(s => messX.measureText(s).width));
    if (Math.abs(p[0] - X) < w / 2 + 3 && p[1] > Y - px * 0.7 && p[1] < Y + px * (1.15 * t.length - 0.4))
      return 'schrift';
  }
  const q = dicht(e).map(r => ab(r, k));
  if (e.art === 'flaeche') q.push(q[0]);
  for (let i = 1; i < q.length; i++) if (abstand(p, q[i - 1], q[i]) < 7 / zustand.S) return 'ganz';
  return null;
}
export const alleTreffer = p =>
  geordnet()
    .reverse()
    .filter(e => sichtbar(e, zustand.blatt) === 1)
    .map(e => ({ e, t: trifft(sicht(e, zustand.blatt), p) }))
    .filter(t => t.t);
export const treffer = p => alleTreffer(p)[0] || null;
export const rahmenPunkt = ev => {
  const r = $('ebene').getBoundingClientRect();
  return [ev.clientX - r.left, ev.clientY - r.top];
};
export const planPunkt = ev => {
  const [x, y] = rahmenPunkt(ev);
  return [(x - zustand.VX) / zustand.S, (y - zustand.VY) / zustand.S];
};
export function naheHydrant(p, px = 11) {
  let b = null,
    d = px / zustand.S;
  const alle = [
    ...(zustand.blatt.hydranten ? hydranten : []),
    ...zustand.doc.elemente
      .filter(e => e.typ === 'hydrant' && sichtbar(e, zustand.blatt))
      .map(e => ({ p: [e.lon, e.lat], nr: e.text || '' }))
  ];
  for (const h of alle) {
    const q = ab(h.p, zustand.blatt.karte),
      n = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (n < d) {
      d = n;
      b = h;
    }
  }
  return b;
}
// Leitungen docken an Hydranten und an den vier Seiten von Zeichen an
function dock(p) {
  let b = null,
    d = 10 / zustand.S;
  for (const e of alleSichtbaren()) {
    if (e.art !== 'sym' || e.typ === 'hydrant' || SYM[e.typ].kreis) continue;
    const k = kasten(sicht(e, zustand.blatt)),
      c = Math.cos(k.rot),
      s = Math.sin(k.rot);
    for (const [x, y] of [
      [k.w / 2, 0],
      [-k.w / 2, 0],
      [0, k.h / 2],
      [0, -k.h / 2]
    ]) {
      const q = [k.X + x * c - y * s, k.Y + x * s + y * c],
        n = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (n < d) {
        d = n;
        b = q;
      }
    }
  }
  return b;
}
export function fang(p, e, ev, vorher) {
  if (ev?.altKey) return auf(p, zustand.blatt.karte);
  if (e.art === 'linie') {
    const h = naheHydrant(p);
    if (h) return [...h.p];
    const q = dock(p);
    if (q) return auf(q, zustand.blatt.karte);
  }
  if (ev?.shiftKey && vorher) {
    const a = ab(vorher, zustand.blatt.karte),
      w = (Math.round(Math.atan2(p[1] - a[1], p[0] - a[0]) / (Math.PI / 4)) * Math.PI) / 4,
      l = (p[0] - a[0]) * Math.cos(w) + (p[1] - a[1]) * Math.sin(w);
    p = [a[0] + l * Math.cos(w), a[1] + l * Math.sin(w)];
  }
  return auf(p, zustand.blatt.karte);
}
// Hilfslinien: Kanten und Mitten der anderen Zeichen und Texte
export function ausrichtFang(h, d, ausser) {
  const andere = alleSichtbaren()
      .filter(e => !e.pts && !ausser.has(e))
      .map(e => huelle(sicht(e, zustand.blatt)))
      .filter(a => a.r > 0 && a.l < BW && a.u > 0 && a.o < BH),
    { verschiebung, linien } = ausrichten(h, d, andere, zustand.S);
  zustand.linienHilfe = linien;
  return verschiebung;
}
