/* Bausteine für Aufträge. {ort} und {gewässer} werden beim Anlegen ersetzt.
   Was die Organisation anpasst, steht in einstellungen.json unter «hwBausteine»: Einträge mit derselben id ersetzen die Vorgabe, andere kommen dazu. */
import { neueId } from '../gemeinsam/dom.js';
import { neuerAuftrag } from './plan.js';

const HAUS = ['haus', 'wohnen', 'garage', 'strom', 'wasser', 'denkmal', 'altlast'],
  WEG = ['strasse', 'unterfuehrung', 'halt'];
// Je Phase steht das Naheliegende zuerst
export const VORGABE = [
  {
    id: 'beobachten',
    phase: 'gelb',
    arten: ['bach', ...WEG],
    titel: 'Beobachtung {ort}',
    absicht: 'Hochwasser früh erkennen',
    was: 'Meldung an die Einsatzleitung, wenn die Markierung überschritten ist oder Schwemmholz staut',
    personal: 2,
    material: '2 Funkgeräte',
    besonderes: 'Verbindung zur Einsatzleitung halten',
    sicherheit: 'Abstand zum Ufer halten. Schwemmholz nicht von Hand entfernen.',
    sym: 'beobachten'
  },
  {
    id: 'informieren',
    phase: 'gelb',
    arten: HAUS,
    titel: 'Information {ort}',
    absicht: 'Betroffene schützen sich früh selbst',
    was: 'Eigentümerschaft oder Hauswart informieren: Fahrzeuge und Wertvolles aus dem Untergeschoss, Türen und Tore schliessen',
    personal: 2,
    material: '1 Funkgerät',
    besonderes: 'Festhalten, wer informiert ist und wer nicht erreichbar war',
    sicherheit: '',
    sym: 'sonderrisiko'
  },
  {
    id: 'bereitstellen',
    phase: 'gelb',
    arten: [...HAUS, 'bach', ...WEG],
    titel: 'Material bereitstellen {ort}',
    absicht: 'In Phase Orange sofort handeln können',
    was: 'Material für die nächste Massnahme zum Einsatzort bringen und bereitlegen',
    personal: 2,
    material: '50 Sandsäcke\n4 Absperrlatten',
    besonderes: 'Zufahrt offen halten, Material über der erwarteten Wassertiefe lagern',
    sicherheit: 'Warnweste tragen, Verkehr beachten',
    sym: 'warteraum'
  },
  {
    id: 'kulturgut',
    phase: 'gelb',
    arten: ['denkmal'],
    titel: 'Kulturgut schützen {ort}',
    absicht: 'Wertvolles ist in Sicherheit, bevor das Wasser kommt',
    was: 'Zuständige Person und Kulturgüterschutz aufbieten. Bewegliche Kulturgüter nach ihrer Liste aus den tiefen Räumen nach oben bringen.',
    personal: 4,
    material: '1 Funkgerät\n10 Transportkisten',
    besonderes:
      'Reihenfolge der Rettung vorher mit der Eigentümerschaft festlegen. Nasses nicht selbst trocknen oder reinigen.',
    sicherheit: 'Untergeschosse nicht betreten, sobald Wasser eindringt',
    sym: 'objektschutz'
  },
  {
    id: 'stoffe',
    phase: 'orange',
    arten: ['altlast', 'garage', 'wasser'],
    titel: 'Schadstoffe zurückhalten {ort}',
    absicht: 'Öl und Chemikalien gelangen nicht ins Gewässer',
    was: 'Behälter sichern oder wegbringen, Abläufe abdichten, Ölsperre bereitlegen',
    personal: 3,
    material: '1 Ölsperre\n2 Schachtabdeckungen\n1 Ölbinder',
    besonderes: 'Pikett Gewässerschutz des Kantons über die Einsatzleitung informieren',
    sicherheit: 'Unbekannte Flüssigkeiten nicht berühren, Abstand halten',
    sym: 'sonderrisiko'
  },
  {
    id: 'verlegen',
    phase: 'orange',
    arten: ['halt'],
    titel: 'Verlegung {ort}',
    absicht: 'Niemand wartet im Wasser',
    was: 'Verkehrsbetrieb über die Einsatzleitung informieren, Haltestelle sperren und Hinweis anbringen',
    personal: 2,
    material: '2 Absperrlatten',
    besonderes: 'Ersatzhaltestelle mit dem Verkehrsbetrieb absprechen',
    sicherheit: 'Warnweste tragen, Verkehr beachten',
    sym: 'warnung-verkehrsteilnehmer'
  },
  {
    id: 'sperren',
    phase: 'orange',
    arten: [...WEG, 'bach'],
    titel: 'Sperrung {ort}',
    absicht: 'Niemand fährt oder geht ins Wasser',
    was: 'Beide Seiten sperren und Umleitung signalisieren',
    personal: 2,
    material: '4 Absperrlatten\n2 Faltsignale',
    besonderes: '',
    sicherheit: 'Warnweste tragen, Verkehr beachten',
    sym: 'strasse-sperren'
  },
  {
    id: 'objektschutz',
    phase: 'orange',
    arten: HAUS,
    titel: 'Objektschutz {ort}',
    absicht: 'Wasser vom Gebäude fernhalten',
    was: 'Eingänge und tief liegende Öffnungen abdichten',
    personal: 4,
    material: '1 Wassersperre\n50 Sandsäcke\n1 Tauchpumpe',
    besonderes: '',
    sicherheit: 'Untergeschosse nicht betreten, sobald Wasser eindringt. Auf Strom achten.',
    sym: 'objektschutz'
  },
  {
    id: 'linienschutz',
    phase: 'orange',
    arten: ['bach', 'strasse', 'wohnen'],
    titel: 'Linienschutz {ort}',
    absicht: 'Wasser am Austritt hindern oder am Quartier vorbeileiten',
    was: 'Wassersperre aufbauen, Lücken mit Sandsäcken schliessen',
    personal: 6,
    material: '1 Wassersperre\n100 Sandsäcke',
    besonderes: 'Prüfen, wohin das Wasser stattdessen fliesst',
    sicherheit: 'Nicht zwischen Sperre und Wasser aufhalten',
    sym: 'wassersperre-fw'
  },
  {
    id: 'schwemmholz',
    phase: 'orange',
    arten: ['bach', 'unterfuehrung'],
    titel: 'Schwemmholz entfernen {ort}',
    absicht: 'Durchfluss bei Brücke, Durchlass oder Rechen frei halten',
    was: 'Schwemmholz mit Bagger oder Kran vom Ufer aus entfernen',
    personal: 2,
    material: '1 Bagger',
    besonderes: 'Bagger früh aufbieten, Zufahrt und Ablageplatz festlegen',
    sicherheit: 'Nie von Hand und nie im Bachbett arbeiten. Brücke bei Druck durch Schwemmholz räumen.',
    sym: 'maschineneinsatz'
  },
  {
    id: 'auspumpen',
    phase: 'orange',
    arten: ['garage', 'unterfuehrung', 'haus', 'wohnen'],
    titel: 'Auspumpen {ort}',
    absicht: 'Schaden im Untergeschoss begrenzen',
    was: 'Wasser abpumpen, solange der Zufluss kleiner ist als die Pumpleistung',
    personal: 3,
    material: '2 Tauchpumpen\n1 Notstromgruppe',
    besonderes: 'Klären, wohin das Wasser gepumpt wird. Auf Öl und Chemikalien achten.',
    sicherheit: 'Erst nach dem Abschalten des Stroms betreten',
    sym: 'motorspritze'
  },
  {
    id: 'evakuieren',
    phase: 'rot',
    arten: ['haus', 'wohnen'],
    titel: 'Evakuierung {ort}',
    absicht: 'Personen in Sicherheit bringen',
    was: 'Personen auf dem Sammelplatz besammeln und an einen sicheren Ort führen',
    personal: 6,
    material: '2 Funkgeräte\n1 Megafon',
    besonderes: '',
    sicherheit: 'Untergeschosse nicht betreten, sobald Wasser eindringt',
    sym: 'sammelplatz'
  },
  {
    id: 'strom',
    phase: 'rot',
    arten: ['strom', 'garage', 'haus', 'wohnen', 'wasser', 'denkmal', 'altlast'],
    titel: 'Strom abschalten {ort}',
    absicht: 'Keine Gefahr durch Strom im Wasser',
    was: 'Abschaltung beim Elektrizitätswerk verlangen und bestätigen lassen',
    personal: 2,
    material: '1 Funkgerät',
    besonderes: 'Abschaltung der Einsatzleitung melden, Lifte und Pumpen beachten',
    sicherheit: 'Bis zur Bestätigung nicht ins Wasser treten',
    sym: 'sonderrisiko'
  },
  {
    id: 'rueckzug',
    phase: 'rot',
    arten: ['bach', ...WEG, 'garage'],
    titel: 'Rückzug und Absperrung {ort}',
    absicht: 'Einsatzkräfte und Bevölkerung aus dem Gefahrenbereich halten',
    was: 'Einsatzkräfte zurückziehen, Bereich grossräumig absperren und von sicherem Ort beobachten',
    personal: 4,
    material: '6 Absperrlatten\n2 Funkgeräte',
    besonderes: 'Vollzähligkeit prüfen und melden',
    sicherheit: 'Kein Material auf Kosten der Sicherheit bergen',
    sym: 'fluchtweg'
  }
];
export const FELDER = [
  'phase',
  'arten',
  'titel',
  'absicht',
  'was',
  'personal',
  'material',
  'besonderes',
  'sicherheit',
  'standort',
  'sym'
];
export const leer = () => ({
  id: 'eigen-' + neueId(),
  phase: 'orange',
  arten: [],
  titel: '',
  absicht: '',
  was: '',
  personal: 2,
  material: '',
  besonderes: '',
  sicherheit: '',
  standort: '',
  sym: ''
});
// Vorgabe und Eigenes zusammen, auch die ausgeschalteten
export function alleBausteine(einst) {
  const eigen = Array.isArray(einst?.hwBausteine) ? einst.hwBausteine : [],
    l = VORGABE.map(b => ({ standort: '', ...b, ...eigen.find(e => e.id === b.id) }));
  return [...l, ...eigen.filter(e => !VORGABE.some(b => b.id === e.id)).map(e => ({ ...leer(), ...e }))];
}
export const bausteine = einst => alleBausteine(einst).filter(b => !b.aus && b.titel);
export const kurz = b => b.titel.replace(/[\s,:]*\{(ort|gewässer)\}/g, '').trim() || b.titel;

const arten = v => v.arten || [v.art];
export const passt = (b, l) => !l.length || !b.arten.length || b.arten.some(a => l.includes(a));
export const artenVon = l => [...new Set(l.flatMap(arten))];
// Was sich für eine Stelle in einer Phase anbietet. Ein eigener Baustein ohne Einschränkung steht hinter den passenden.
export const empfohlen = (liste, phase, l) => {
  const p = liste.filter(b => b.phase === phase && passt(b, l));
  return p.find(b => b.arten.some(a => l.includes(a))) || p[0];
};
// Der erste Auftrag bei «Ja»
export function ersterBaustein(liste, v) {
  const l = arten(v),
    id =
      v.art === 'haus' && /Schule|Heim/.test(v.text) && v.t[300] > 2
        ? 'evakuieren'
        : l[0] === 'bach'
          ? 'beobachten'
          : WEG.includes(l[0])
            ? 'sperren'
            : { denkmal: 'kulturgut', altlast: 'stoffe' }[l[0]] || 'objektschutz';
  return liste.find(b => b.id === id) || ['orange', 'gelb', 'rot'].map(p => empfohlen(liste, p, l)).find(Boolean);
}
/* ort: {name, p, gewaesser} */
export function auftragAus(b, ort, werte = {}) {
  if (!b) return neuerAuftrag({ wo: ort.name, quelle: ort.gewaesser || '', p: ort.p, ...werte });
  const { id, arten: _, sym, aus: __, ...rest } = b,
    ein = t =>
      typeof t === 'string' ? t.replaceAll('{ort}', ort.name).replaceAll('{gewässer}', ort.gewaesser || 'Gewässer') : t;
  return neuerAuftrag({
    wo: ort.name,
    quelle: ort.gewaesser || '',
    ...Object.fromEntries(Object.entries(rest).map(([k, t]) => [k, ein(t)])),
    baustein: id,
    p: ort.p,
    zeichen: sym && ort.p ? [{ id: neueId(), sym, p: ort.p }] : [],
    ...werte
  });
}
// Umgekehrt: Ein ausgearbeiteter Auftrag wird zum Baustein
export function bausteinAus(a) {
  const weg = t => (a.wo ? (t || '').replaceAll(a.wo, '{ort}') : t || '');
  return {
    ...leer(),
    ...(a.baustein && { id: a.baustein }),
    phase: a.phase,
    titel: weg(a.titel),
    absicht: weg(a.absicht),
    was: weg(a.was),
    personal: a.personal,
    material: a.material,
    besonderes: weg(a.besonderes),
    sicherheit: weg(a.sicherheit),
    standort: a.standort,
    sym: a.zeichen[0]?.sym || ''
  };
}
