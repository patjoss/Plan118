/* ---------- Übersicht aller Karten als PDF und Excel ---------- */
import { STAND, filter, planStand } from './bestand.js';
import { FORMATE } from './druck.js';
import { datumCH } from './grund.js';
import { zustand } from './zustand.js';

const SPALTEN = [
  { name: 'Karte', breite: 44, art: 'nr' },
  { name: 'Massstab', breite: 14 },
  { name: 'Format', breite: 18 },
  { name: 'Geändert', breite: 14 },
  { name: 'Geändert von', breite: 26 },
  { name: 'Veröffentlicht', breite: 16 },
  { name: 'Stand', breite: 28, art: 'mitte' }
];
const zeile = k => [
  k.name,
  '1:' + k.massstab,
  FORMATE[k.format].name,
  datumCH(k.t),
  k.von || '',
  datumCH(k.veroeffentlicht?.zeit),
  { t: STAND[planStand(k)], farbe: planStand(k) }
];
export function uebersicht() {
  const l = filter.treffer(zustand.karten).sort((a, b) => a.name.localeCompare(b.name, 'de-CH', { numeric: true }));
  return {
    titel: 'Übersicht Waldbrandkarten',
    einzahl: 'Waldbrandkarte',
    mehrzahl: 'Waldbrandkarten',
    spalten: SPALTEN,
    gruppen: [{ name: 'Alle Karten', zeilen: l.map(zeile) }],
    zahlen: Object.entries(STAND).map(([s, t]) => [l.filter(k => planStand(k) === s).length, t.toLowerCase()])
  };
}
