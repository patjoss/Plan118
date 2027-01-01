/* ---------- Masse des Blatts ---------- */
import { PMM } from '../teile/plankopf.js';

// Die Karte füllt das ganze Blatt A3 quer. Links liegt die Spalte mit Plankopf und Legende darauf, darum steht die Mitte
// des Ausschnitts (blatt.karte) in der Mitte des freien Teils. Angaben in Punkten.
export const BW = 1190.55,
  BH = 841.89,
  LINKS = (28 + 490) * (72 / 25.4 / PMM);
