/* Änderungen am offenen Plan: Rückgängig, Speichern anstossen, was gewählt ist */
import { $ } from './grund.js';
import { selbst, standZeigen } from './werkzeug.js';
import { zeigen } from './ansichten.js';
import { vorschlaegeVon } from './plan.js';
import { zustand } from './zustand.js';
import { verlauf } from '../gemeinsam/verlauf.js';

export const stand = () => JSON.stringify(zustand.d);
export function gewaehlt() {
  const { d, karte, wahl } = zustand;
  if (!wahl || !d) return null;
  return (
    { vorschlag: karte && vorschlaegeVon(d, karte), schutz: d.schutz, auftrag: d.auftraege }[wahl.art]?.find(
      x => x.id === wahl.id
    ) || null
  );
}
export const { merke, schritt } = verlauf({
  zustand,
  stand: () => stand(),
  setzen: t => standSetzen(t),
  angefasst: () => angefasst()
});
// Nur Änderungen am Plan zählen für «Seither geändert», ein laufender Einsatz nicht
export function angefasst(plan = true) {
  if (plan) zustand.d.fassung = (zustand.d.fassung || 0) + 1;
  zustand.geaendert = zustand.seitAnfang = true;
  knoepfe();
  standZeigen();
  selbst.angestossen();
}
export function knoepfe() {
  $('b-undo').disabled = !zustand.zurueck.length;
  $('b-redo').disabled = !zustand.vor.length;
}
export function standSetzen(text) {
  const { revision, fassung, veroeffentlicht, einsatz } = zustand.d;
  zustand.d = { ...JSON.parse(text), revision, fassung, veroeffentlicht, einsatz };
  zustand.letzter = '';
  zustand.setzen = null;
  if (!gewaehlt()) zustand.wahl = null;
  angefasst();
  zeigen();
}
