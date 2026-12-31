/* ---------- Auswahl. «wahl» ist gesetzt, wenn genau ein Element gewählt ist. ---------- */
import { sichtbar } from '../abschnitte.js';
import { eigenschaften } from '../eigenschaften.js';
import { hinweis } from './karte.js';
import { male } from './schirm.js';
import { zustand } from '../zustand.js';

export function waehleAlle(l) {
  zustand.gewaehlt = l;
  zustand.wahl = l.length === 1 ? l[0] : null;
  eigenschaften();
  hinweis();
  male();
}
export const waehle = e => waehleAlle(e ? [e] : []);
export const alleSichtbaren = () => zustand.doc.elemente.filter(e => sichtbar(e, zustand.blatt) === 1);
