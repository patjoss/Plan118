/* ---------- Übersicht aller Konzepte als PDF und Excel ---------- */
import { offeneRm } from './extras.js';
import { datumCH } from './grund.js';
import { filter, stand } from './uebersicht.js';
import { zuText } from './zuteilung.js';
import { zustand } from './zustand.js';
import { gruppieren } from '../teile/uebersichtsliste.js';

const SPALTEN = [
  { name: 'Nummer', breite: 14, art: 'nr' },
  { name: 'Titel', breite: 38 },
  { name: 'Gilt für', breite: 36 },
  { name: 'Version', breite: 10, art: 'mitte' },
  { name: 'Stand vom', breite: 15 },
  { name: 'Prüfen bis', breite: 15 },
  { name: 'Offene Rückmeldungen', breite: 16, art: 'mitte' },
  { name: 'Stand', breite: 24, art: 'mitte' }
];
const vergleich = new Intl.Collator('de-CH', { numeric: true, sensitivity: 'base' }).compare;
function zeile(d) {
  const [t, farbe] = stand(d);
  return [
    d.nr,
    d.titel || 'Ohne Titel',
    zuText(d) || d.untertitel || '',
    d.version,
    datumCH(d.stand),
    datumCH(d.pruefen),
    offeneRm(d) || '',
    { t, farbe }
  ];
}
export function uebersicht() {
  const l = filter.treffer(zustand.konzepte).sort((a, b) => vergleich(a.art, b.art) || vergleich(a.nr, b.nr)),
    zahl = f => l.filter(d => stand(d)[1] === f).length;
  return {
    titel: 'Übersicht Einsatzkonzepte',
    einzahl: 'Einsatzkonzept',
    mehrzahl: 'Einsatzkonzepte',
    spalten: SPALTEN,
    gruppen: gruppieren(l, d => d.art || 'Ohne Art', zeile),
    zahlen: [
      [zahl('gruen'), 'freigegeben'],
      [zahl('gelb'), 'nicht aktuell'],
      [zahl('rot'), 'Entwurf']
    ]
  };
}
