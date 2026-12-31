/* ---------- Arbeitsfläche ----------
   Die Karte liegt wie ein Blatt auf der grauen Fläche. Vergrössern und Schieben ändern nur die Ansicht.
   Was gedruckt wird, also der Ausschnitt, ändert sich nur im Modus «Ausschnitt ändern» (KE.ausschnitt). */
import { $ } from '../grund.js';
import { sicht } from './bild.js';
import { KE, keMal } from './editor.js';

const RAND = 28,
  ZOOM = [0.25, 8];
// Das Blatt in Bildpunkten der Zeichenfläche. x, y und z stehen in KE.ansicht, z = 1 heisst eingepasst.
export function keSeite() {
  const { x, y, z, w } = KE.ansicht;
  return { x, y, w: w * z, h: w * z * KE.v };
}
export function keSicht() {
  const s = keSeite(),
    S = sicht(KE.k, s.w, s.h);
  return {
    m: S.m,
    ab(p) {
      const [a, b] = S.ab(p);
      return [a + s.x, b + s.y];
    },
    auf: ([a, b]) => S.auf([a - s.x, b - s.y])
  };
}
export const keMm = () => keSeite().w / KE.mm;
function einpassen() {
  const c = $('ke-c'),
    r = 2 * RAND * devicePixelRatio,
    w = Math.max(80, Math.min(c.width - r, (c.height - r) / KE.v));
  KE.ansicht = { w, z: 1, x: (c.width - w) / 2, y: (c.height - w * KE.v) / 2, passt: true };
  zoomZeigen();
}
// Fläche an das Fenster anpassen. Wer nichts verstellt hat, sieht weiterhin die ganze Karte.
export function keGroesse() {
  const p = $('ke-flaeche').getBoundingClientRect(),
    c = $('ke-c');
  c.width = Math.round(p.width * devicePixelRatio);
  c.height = Math.round(p.height * devicePixelRatio);
  if (!KE.ansicht || KE.ansicht.passt) einpassen();
  else halten();
}
// Ein Stück der Karte bleibt immer im Bild
function halten() {
  const a = KE.ansicht,
    s = keSeite(),
    c = $('ke-c'),
    r = 60 * devicePixelRatio;
  a.x = Math.min(c.width - r, Math.max(r - s.w, a.x));
  a.y = Math.min(c.height - r, Math.max(r - s.h, a.y));
}
export function schieben(x, y) {
  Object.assign(KE.ansicht, { x, y, passt: false });
  halten();
}
// Ohne Stelle bleibt die Mitte stehen
export function zoomen(f, p) {
  const a = KE.ansicht,
    c = $('ke-c'),
    [px, py] = p || [c.width / 2, c.height / 2],
    z = Math.max(ZOOM[0], Math.min(ZOOM[1], a.z * f)),
    g = z / a.z;
  Object.assign(a, { z, x: px - (px - a.x) * g, y: py - (py - a.y) * g, passt: false });
  halten();
  zoomZeigen();
  keMal();
}
export function ganzeKarte() {
  einpassen();
  keMal();
}
const zoomZeigen = () => ($('ke-zoom').textContent = Math.round(KE.ansicht.z * 100) + ' %');
