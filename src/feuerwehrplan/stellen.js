/* ---------- Nummern auf der Karte mit ihrer Liste in der Spalte links ---------- */
import { sichtbar } from './abschnitte.js';
import { alsNummer, aufBlatt } from './geometrie.js';
import { zustand } from './zustand.js';

// Gezählt wird pro Blatt, in der Reihenfolge des Einzeichnens
export const stellen = b =>
  zustand.doc.elemente
    .filter(e => alsNummer(e) && sichtbar(e, b) === 1)
    .map((e, i) => ({ e, nr: String(i + 1), ausserhalb: !!e.ziel && !aufBlatt(e.ziel, b.karte) }));
