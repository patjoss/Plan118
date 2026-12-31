/* ---------- Treffer und Einrasten ---------- */
import { $ } from '../grund.js';
import { BW, symbole } from './ansicht.js';
import { huelle, zKasten } from './auswahl.js';
import { zustand } from '../zustand.js';
import { ausrichten } from '../../teile/hilfslinien.js';

function trifft(s, p) {
  const b = zKasten(s),
    c = Math.cos(-b.rot),
    n = Math.sin(-b.rot),
    dx = p[0] - b.X,
    dy = p[1] - b.Y;
  return Math.abs(dx * c - dy * n) <= b.w / 2 + 4 / zustand.S && Math.abs(dx * n + dy * c) <= b.h / 2 + 4 / zustand.S;
}
export const alleTreffer = p => [...symbole()].reverse().filter(s => trifft(s, p)),
  treffer = p => alleTreffer(p)[0] || null;
export const rahmenPunkt = ev => {
  const r = $('ebene').getBoundingClientRect();
  return [ev.clientX - r.left, ev.clientY - r.top];
};
export const planPunkt = ev => {
  const [x, y] = rahmenPunkt(ev);
  return [(x - zustand.VX) / zustand.S, (y - zustand.VY) / zustand.S];
};
// Hilfslinien: Kanten und Mitten der anderen Zeichen
export function einrasten(h, d, ausser) {
  const andere = symbole()
      .filter(s => !ausser.has(s))
      .map(huelle)
      .filter(a => a.r > 0 && a.l < BW && a.u > 0 && a.o < zustand.BH),
    { verschiebung, linien } = ausrichten(h, d, andere, zustand.S);
  zustand.hilfslinien = linien;
  return verschiebung;
}
