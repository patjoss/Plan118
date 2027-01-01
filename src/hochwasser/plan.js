/* Aufbau eines Einsatzplans Hochwasser und was sich daraus ergibt */
import { neueAusbildung } from './ausbildung.js';
import { PHASEN } from './stufen.js';
import { einreihen, rundgang } from '../gemeinsam/rundgang.js';

const uid = () => crypto.randomUUID().slice(0, 8);
// Vorschlag nach dem Leitfaden des Kantons Zürich, frei anpassbar
export const neuerPlan = (id, gemeinde) => ({
  id,
  gemeinde,
  organe: ['Gemeindeführungsorgan', 'Feuerwehr', 'Polizei'],
  blatt: { format: 'A2', mst: 5000, m: null },
  tiefe: 300,
  routen: [],
  antworten: {},
  eigene: [],
  schutz: [],
  auftraege: [],
  phasen: {
    gelb: {
      ausloeser: ['Gewitterwarnung Stufe 3', 'Niederschlagswarnung', 'Einschätzung Kommando Feuerwehr'],
      entscheid: ['Lage laufend verfolgen', 'Erhöhte Aufmerksamkeit', 'Entscheid Aufgebot Feuerwehr']
    },
    orange: {
      ausloeser: ['Entwicklung des Wetters', 'Meldungen aus Aufträgen'],
      entscheid: ['Lage laufend verfolgen', 'Einsatzführung', 'Entscheid Sofortmassnahmen']
    },
    rot: { ausloeser: ['Gefährdung der Einsatzkräfte', 'Lage eskaliert'], entscheid: ['Einsatzführung'] }
  },
  meldeweg: [
    ['Feuerwehr', 'Einsatzleitung'],
    ['Polizei', 'Verkehr und Sicherheit'],
    ['Gemeindeführungsorgan', 'Koordination in der Gemeinde'],
    ['Werke', 'Strom, Wasser, Abwasser'],
    ['Bauunternehmung', 'Bagger und Transport']
  ],
  bestand: {},
  ausbildung: neueAusbildung(),
  personal: '',
  online: true,
  einsatz: null
});

/* Nummern ergeben sich aus der Reihenfolge. Ein Auftrag des Kommandos trägt die Nummer des Auftrags, zu dem er gehört. */
export function nummern(d) {
  const n = {};
  let i = 0;
  for (const a of d.auftraege) if (!a.zu) n[a.id] = String(++i);
  for (const a of d.auftraege) if (a.zu) n[a.id] = 'KDO-' + (n[a.zu] || '?');
  return n;
}
export const neuerAuftrag = (werte = {}) => ({
  id: uid(),
  phase: 'orange',
  titel: '',
  quelle: '',
  p: null,
  w: 45,
  zu: '',
  meldung: '',
  von: '',
  absicht: '',
  was: '',
  wo: '',
  personal: 2,
  wer: '',
  dauer: '', // Aufbauzeit in Minuten, geschätzt
  hoehe: '',
  laenge: '',
  tiefe: '', // eigener Hintergrund der Karte, leer: wie im ganzen Plan
  material: '',
  besonderes: '',
  sicherheit: '',
  standort: '',
  zeichen: [],
  posten: [],
  bilder: [],
  ...werte
});
export const neuesSchutzgut = (werte = {}) => ({
  id: uid(),
  name: '',
  art: '',
  p: null,
  w: 90,
  t: null,
  bewertung: '',
  passieren: '',
  nicht: '',
  tun: '',
  vorhanden: '', // bestehender Gebäudeschutz
  grund: '', // warum es für einen Hotspot keinen Auftrag gibt
  begehung: '',
  ...werte
});
export const BEWERTUNG = { '': 'Noch offen', hotspot: 'Hotspot', tragbar: 'Tragbar' };

/* Vorschläge: die aus offenen Daten und die eigenen Punkte aus Erfahrung, der Reihe nach durchs Gebiet */
const gereiht = new WeakMap();
export function vorschlaegeVon(d, k) {
  if (!gereiht.has(k.vorschlaege)) gereiht.set(k.vorschlaege, rundgang(k.vorschlaege));
  return einreihen(gereiht.get(k.vorschlaege), d.eigene || []);
}
export const offeneVorschlaege = (d, k) => vorschlaegeVon(d, k).filter(v => !d.antworten[v.id]).length;
// Ein Auftrag kann mehrere Vorschläge erledigen: aus ist der erste, deckt sind die übrigen
export const erledigt = (a, id) => a.aus === id || !!a.deckt?.includes(id);
// Aufträge für denselben Ort in verschiedenen Phasen
export const stelleVon = a => a.stelle || a.aus || a.id;
export const mitSchutzgut = v => !(v.arten || [v.art]).some(a => ['bach', 'strasse'].includes(a));
export const schutzgutAus = v => neuesSchutzgut({ name: v.name, art: v.text, p: v.p, t: v.t, aus: v.id });

/* Material steht pro Auftrag als «2 Funkgeräte» auf je einer Zeile */
const materialLesen = text =>
  (text || '')
    .split('\n')
    .map(z => /^\s*(\d+)?\s*[x×]?\s*(.*?)\s*$/.exec(z))
    .filter(m => m[2])
    .map(m => ({ n: +(m[1] || 1), name: m[2] }));
export function bedarf(d) {
  const l = new Map();
  for (const a of d.auftraege) for (const { n, name } of materialLesen(a.material)) l.set(name, (l.get(name) || 0) + n);
  return [...l]
    .map(([name, n]) => ({ name, n, da: d.bestand[name] }))
    .sort((a, b) => a.name.localeCompare(b.name, 'de-CH'));
}
export const personalJePhase = d =>
  Object.fromEntries(
    Object.keys(PHASEN).map(p => [
      p,
      d.auftraege.filter(a => a.phase === p).reduce((s, a) => s + (+a.personal || 0), 0)
    ])
  );
export const auftraegeZu = (d, s) => d.auftraege.filter(a => (s.aus && erledigt(a, s.aus)) || a.schutz === s.id);
// Hotspots ohne Auftrag und ohne Begründung. Der Leitfaden nennt das «Phase Weiss».
export const ohneAntwort = d =>
  d.schutz.filter(s => s.bewertung === 'hotspot' && !s.grund && !auftraegeZu(d, s).length);
// Was vor dem Einsatz noch fehlt
export function fehlt(d) {
  const l = [];
  const n = d.schutz.filter(s => !s.bewertung).length;
  if (n) l.push(`${n} ${n === 1 ? 'Schutzgut ist' : 'Schutzgüter sind'} noch nicht bewertet`);
  const hot = ohneAntwort(d).length;
  if (hot) l.push(`${hot} ${hot === 1 ? 'Hotspot hat' : 'Hotspots haben'} weder einen Auftrag noch eine Begründung`);
  // Ohne jemanden, der beobachtet, löst niemand Orange oder Rot aus
  if (d.auftraege.some(a => a.phase !== 'gelb') && !d.auftraege.some(a => a.phase === 'gelb'))
    l.push('Es gibt Aufträge in Orange oder Rot, aber keinen Beobachtungsposten in Gelb');
  const leer = d.auftraege.filter(a => !a.titel || !a.was).length;
  if (leer) l.push(`${leer} ${leer === 1 ? 'Auftrag hat' : 'Aufträge haben'} keinen Titel oder Inhalt`);
  const zuWenig = bedarf(d).filter(m => m.da != null && m.da < m.n).length;
  if (zuWenig) l.push(`${zuWenig} ${zuWenig === 1 ? 'Mittel reicht' : 'Mittel reichen'} nicht`);
  return l;
}
