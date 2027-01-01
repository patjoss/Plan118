/* ---------- Übersicht aller Einsatzinformationen als PDF und Excel ---------- */
import { STAND, filter, gruppen, infoStand, sortiert } from './bestand.js';
import { ARTEN, DURCHFAHRT } from './texte.js';
import { zeitraum } from './zeit.js';
import { zustand } from './zustand.js';

const SPALTEN = [
  { name: 'Nummer', breite: 16, art: 'nr' },
  { name: 'Was', breite: 34 },
  { name: 'Ortschaft', breite: 20 },
  { name: 'Art', breite: 13 },
  { name: 'Zeitraum', breite: 26 },
  { name: 'Durchfahrt', breite: 17 },
  { name: 'Zufahrt', breite: 32 },
  { name: 'Stand', breite: 27, art: 'mitte' }
];
const zeile = d => [
  d.nr || '',
  d.titel || 'Ohne Titel',
  d.ort || '',
  ARTEN[d.art],
  zeitraum(d),
  DURCHFAHRT[d.durchfahrt].name,
  (d.zufahrt || '').trim(),
  { t: STAND[infoStand(d)], farbe: infoStand(d) }
];
export function uebersicht() {
  const g = gruppen(sortiert(filter.treffer(zustand.infos)));
  return {
    titel: 'Übersicht Einsatzinformationen',
    einzahl: 'Einsatzinformation',
    mehrzahl: 'Einsatzinformationen',
    spalten: SPALTEN,
    gruppen: g.map(([name, l]) => ({ name: name || 'Alle Einsatzinformationen', zeilen: l.map(zeile) })),
    zahlen: g.filter(([name]) => name).map(([name, l]) => [l.length, name.toLowerCase()])
  };
}
