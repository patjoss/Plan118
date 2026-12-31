/* ---------- Auswahl. «einz» ist gesetzt, wenn genau ein Zeichen gewählt ist. ---------- */
import { meterPx } from '../grundkarten.js';
import { symMass } from '../kartenbild.js';
import { SYM } from '../../teile/signaturen.js';
import { ab } from './ansicht.js';
import { hinweis } from './karte.js';
import { symLeiste } from './leiste.js';
import { male } from './schirm.js';
import { zustand } from '../zustand.js';

export function waehleAlle(l) {
  zustand.gew = l;
  zustand.einz = l.length === 1 ? l[0] : null;
  symLeiste();
  hinweis();
  male();
}
export const waehle = s => waehleAlle(s ? [s] : []);
export function zKasten(s) {
  const [X, Y] = ab([s.lon, s.lat], zustand.doc.karte),
    [w, h] = symMass(s, meterPx(zustand.doc.karte));
  return { X, Y, w, h, rot: SYM[s.typ]?.dreh ? ((s.rot || 0) * Math.PI) / 180 : 0 };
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
export function huelle(s) {
  const p = eckpunkte(zKasten(s)),
    X = p.map(q => q[0]),
    Y = p.map(q => q[1]);
  return { l: Math.min(...X), r: Math.max(...X), o: Math.min(...Y), u: Math.max(...Y) };
}
export const vereint = l =>
  l.reduce((a, b) => ({ l: Math.min(a.l, b.l), r: Math.max(a.r, b.r), o: Math.min(a.o, b.o), u: Math.max(a.u, b.u) }));
export const drehbar = s => !!SYM[s.typ]?.dreh;
export function griffe(s) {
  const b = zKasten(s),
    r = eckpunkte(b, 3 / zustand.S).map((p, i) => ({ art: 'ecke', i, p }));
  if (drehbar(s)) {
    const d = b.h / 2 + 24 / zustand.S;
    r.push({ art: 'dreh', p: [b.X + Math.sin(b.rot) * d, b.Y - Math.cos(b.rot) * d] });
  }
  return r;
}
