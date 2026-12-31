/* ---------- Übersicht aller Pläne als PDF und Excel ---------- */
import { datumCH } from './grund.js';
import { faellig, pruefenBis } from './planliste.js';
import { gefiltert, natuerlich } from './plansuche.js';
import { STAND, planStand } from './uebersichtskarte.js';
import { fpNr } from '../teile/organisation.js';
import { gruppieren } from '../teile/uebersichtsliste.js';

const SPALTEN = [
  { name: 'Nummer', breite: 17, art: 'nr' },
  { name: 'Objekt', breite: 34 },
  { name: 'Strasse', breite: 26 },
  { name: 'Blätter', breite: 36 },
  { name: 'Datum', breite: 15 },
  { name: 'Prüfen bis', breite: 13 },
  { name: 'Freigabe', breite: 26 },
  { name: 'Stand', breite: 24, art: 'mitte' }
];
const monat = d => `${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`,
  zeile = p => [
    fpNr(p.nr),
    p.name,
    p.strasse,
    p.blaetter.map(b => b.titel).join(', '),
    datumCH(p.datum),
    monat(pruefenBis(p)),
    p.freigabe ? `${datumCH(p.freigabe.datum)}, ${p.freigabe.von}` : '',
    { t: STAND[planStand(p)].name, farbe: planStand(p) }
  ];
export function uebersicht() {
  const l = gefiltert().sort((a, b) => natuerlich(a.nr, b.nr)),
    zahl = f => l.filter(f).length;
  return {
    titel: 'Übersicht Feuerwehrpläne',
    einzahl: 'Feuerwehrplan',
    mehrzahl: 'Feuerwehrpläne',
    spalten: SPALTEN,
    gruppen: gruppieren(l, p => p.ort.trim().replace(/^\d{4}\s*/, '') || 'Ohne Ortschaft', zeile),
    zahlen: [
      ...Object.entries(STAND).map(([k, s]) => [zahl(p => planStand(p) === k), s.name.toLowerCase()]),
      [zahl(faellig), 'zur Prüfung fällig']
    ]
  };
}
