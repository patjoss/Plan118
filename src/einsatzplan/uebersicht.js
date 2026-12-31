/* ---------- Übersicht aller Pläne als PDF und Excel ---------- */
import { auswahl, lies, natuerlich } from './planliste.js';
import { gefiltert } from './plansuche.js';
import { STAND, planStand } from './uebersichtskarte.js';
import { zustand } from './zustand.js';
import { epNr } from '../teile/organisation.js';
import { gruppieren } from '../teile/uebersichtsliste.js';

export const UEB_FELDER = ['uName', 'uNotiz', 'uErstellt', 'uZugaenge', 'uKontrolliert'];
const SPALTEN = [
    { name: 'EP-Nummer', breite: 17, art: 'nr' },
    { name: 'Strasse', breite: 24 },
    { name: 'Nr', breite: 11 },
    { name: 'Name', breite: 34 },
    { name: 'PV', breite: 11, art: 'mitte' },
    { name: 'Schlüsselrohr', breite: 17, art: 'mitte' },
    { name: 'Notizen', breite: 30 },
    { name: 'Einsatzplan erstellt', breite: 15, art: 'mitte' },
    { name: 'Zugänge kontrolliert', breite: 15, art: 'mitte' },
    { name: 'Einsatzplan kontrolliert', breite: 15, art: 'mitte' },
    { name: 'Stand', breite: 21, art: 'mitte' }
  ],
  STAND_KURZ = { gruen: 'Aktuell', gelb: 'Nicht aktuell', rot: 'Offen' };
// Einträge aus der alten Liste (uebersicht.json) gelten, bis der Plan im Tool gespeichert wird
export let uebAlt = {};
export async function uebersichtLaden() {
  uebAlt = {};
  try {
    uebAlt = JSON.parse((await lies(zustand.wurzel, 'uebersicht.json')) || '{}');
  } catch (e) {
    console.warn(e);
  }
}
const strasseUndNr = p => {
  const m = p.strasse.trim().match(/^(\D*?)\s*(\d.*)$/);
  return m ? [m[1], /^\d{1,6}$/.test(m[2]) ? +m[2] : m[2]] : [p.strasse.trim(), ''];
};
const zeile = p => [
  epNr(p.nr),
  ...strasseUndNr(p),
  (p.uName || p.name || '').trim(),
  p.pv === 'Ja' || p.pv === 'unbekannt' ? p.pv : '',
  p.schluesselrohr === 'Ja' ? 'Ja' : '',
  (p.uNotiz || '').trim(),
  p.uErstellt || (p.veroeffentlicht ? 'Ja' : ''),
  p.uZugaenge || '',
  p.uKontrolliert || '',
  { t: STAND_KURZ[planStand(p)], farbe: planStand(p) }
];
// Gewählte Pläne, sonst alle angezeigten. Eine Gruppe pro Ortschaft, sortiert nach Nummer.
export function uebersicht() {
  const w = auswahl(),
    l = [...(w.length ? w : gefiltert())].sort((a, b) => natuerlich(a.nr, b.nr)),
    zahl = f => l.filter(f).length;
  return {
    titel: 'Übersicht Einsatzpläne',
    einzahl: 'Einsatzplan',
    mehrzahl: 'Einsatzpläne',
    spalten: SPALTEN,
    gruppen: gruppieren(l, p => p.ort.trim().replace(/^\d{4}\s*/, '') || 'Ohne Ortschaft', zeile),
    zahlen: [
      ...Object.entries(STAND).map(([k, s]) => [zahl(p => planStand(p) === k), s.name.toLowerCase()]),
      [zahl(p => p.pv === 'Ja'), 'mit Photovoltaik'],
      [zahl(p => p.schluesselrohr === 'Ja'), 'mit Schlüsselrohr']
    ]
  };
}
