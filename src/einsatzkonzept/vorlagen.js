/* Vorlagen und Bausteine */
import { heute, ichBin, klon, neueId } from './grund.js';

export const ABSCHNITTE = {
  Was: ['Was:', 'schwarz', 'nummern'],
  Wo: ['Wo:', 'schwarz', 'text'],
  Womit: ['Womit:', 'schwarz', 'haken'],
  Sicherheit: ['Sicherheit:', 'rot', 'punkte'],
  Eskalation: ['Eskalation:', 'schwarz', 'text'],
  Kommunikation: ['Kommunikation:', 'schwarz', 'punkte'],
  Eigener: ['Neuer Abschnitt', 'schwarz', 'punkte']
};
export const absch = (n, text = '') => ({
  titel: ABSCHNITTE[n][0],
  farbe: ABSCHNITTE[n][1],
  art: ABSCHNITTE[n][2],
  text
});
export const sofort = (text = '') => ({ titel: 'Sofortmassnahmen', farbe: 'rot', art: 'haken', icon: 'uhr', text }),
  sicher = (text = '') => ({ titel: 'Sicherheit', farbe: 'schwarz', art: 'punkte', icon: 'warn', text });
export const BAUSTEINE = {
  auftrag: [
    'Auftragsblatt',
    'Karte, Was, Wo, Womit, Eskalation',
    () => ({
      typ: 'blatt',
      titel: 'Neuer Auftrag',
      funk: true,
      karte: null,
      mitKarte: true,
      abschnitte: ['Was', 'Wo', 'Womit', 'Eskalation'].map(n => absch(n))
    })
  ],
  checkliste: [
    'Checkliste',
    'Punkte zum Abhaken',
    () => ({
      typ: 'blatt',
      titel: 'Checkliste',
      abschnitte: [{ titel: 'Aufgaben:', farbe: 'schwarz', art: 'haken', text: '' }]
    })
  ],
  text: [
    'Text',
    'Freie Abschnitte',
    () => ({
      typ: 'blatt',
      titel: 'Neuer Text',
      neueSeite: false,
      abschnitte: [{ titel: 'Abschnitt', farbe: 'schwarz', art: 'text', text: '' }]
    })
  ],
  material: [
    'Materialliste',
    'Anzahl, Material, Standort',
    () => ({
      typ: 'tabelle',
      titel: 'Material',
      spalten: [
        { t: 'Anzahl', b: 12 },
        { t: 'Material', b: 48 },
        { t: 'Standort', b: 28 },
        { t: 'Geladen', b: 12, box: true }
      ],
      zeilen: [['', '', '', '[]']],
      leer: 0
    })
  ],
  phasen: [
    'Phasen',
    'Auslöser und Massnahmen je Phase',
    () => ({
      typ: 'tabelle',
      titel: 'Phasen',
      spalten: [
        { t: 'Phase', b: 14 },
        { t: 'Auslöser', b: 43 },
        { t: 'Massnahmen', b: 43 }
      ],
      zeilen: [
        ['Grün', 'Normalzustand', 'Lage beobachten'],
        ['Gelb', 'Warnung', 'Erhöhte Aufmerksamkeit, Entscheid Aufgebot'],
        ['Orange', 'Lage entwickelt sich', 'Sofortmassnahmen'],
        ['Rot', 'Lage eskaliert, Einsatzkräfte gefährdet', 'Rückzug, Evakuierung']
      ],
      leer: 0
    })
  ],
  tabelle: [
    'Tabelle',
    'Eigene Spalten, z. B. Übersicht',
    () => ({
      typ: 'tabelle',
      titel: 'Übersicht',
      spalten: [
        { t: 'Nr.', b: 12 },
        { t: 'Standort', b: 40 },
        { t: 'Bemerkung', b: 48 }
      ],
      zeilen: [['', '', '']],
      leer: 0
    })
  ],
  bilder: [
    'Bilder',
    'Fotos mit Pfeilen und Text',
    () => ({ typ: 'bilder', titel: 'Bildanleitung', spalten: 2, bilder: [] })
  ],
  karte: [
    'Karte gross',
    'Ganze Seite, A4 oder A3',
    () => ({ typ: 'karte', titel: 'Karte', format: 'a4q', karte: null })
  ],
  journal: [
    'Journal',
    'Leere Zeilen zum Ausfüllen',
    () => ({
      typ: 'tabelle',
      titel: 'Journal',
      spalten: [
        { t: 'Zeit', b: 11 },
        { t: 'Von / An', b: 20 },
        { t: 'Meldung, Entscheid', b: 49 },
        { t: 'Erledigt', b: 20 }
      ],
      zeilen: [],
      leer: 22
    })
  ],
  personen: [
    'Personenerfassung',
    'Formular für Personen',
    () => ({
      typ: 'tabelle',
      titel: 'Personenerfassung',
      spalten: [
        { t: 'Zeit', b: 10 },
        { t: 'Name, Vorname', b: 32 },
        { t: 'Jahrgang', b: 12 },
        { t: 'Adresse', b: 28 },
        { t: 'Verbleib', b: 18 }
      ],
      zeilen: [],
      leer: 22
    })
  ],
  protokoll: [
    'Protokoll',
    'Übergabe mit Unterschrift',
    () => ({
      typ: 'tabelle',
      titel: 'Übergabeprotokoll',
      spalten: [
        { t: 'Angabe', b: 35 },
        { t: 'Eintrag', b: 65 }
      ],
      zeilen: [
        ['Datum, Zeit', ''],
        ['Übergeben durch (Name, Funktion)', ''],
        ['Übernommen durch (Name, Funktion)', ''],
        ['Lage, offene Punkte', '\n\n\n\n'],
        ['Unterschrift Übergabe', '\n\n'],
        ['Unterschrift Übernahme', '\n\n']
      ],
      leer: 0
    })
  ]
};
export const gehoertNachOben = b => b.neueSeite === false && !b.titel.trim();
export const baustein = (art, o = {}) => ({ id: neueId(), neueSeite: true, ...BAUSTEINE[art][2](), ...o });
export function neuesKonzept(nr, titel, art = 'leer') {
  const v = VORLAGEN[art],
    S = v.seite1 || {};
  return {
    nr,
    titel,
    untertitel: '',
    art: v.name,
    etikett: v.etikett || '',
    version: '1.0',
    stand: heute(),
    pruefen: heute(1),
    gezeichnet: ichBin(),
    ablage: '',
    freigabe: null,
    revision: 0,
    seite1: {
      karte: null,
      legende: '',
      kennzahlen: (S.kennzahlen || []).map(t => ({ t, w: '' })),
      funk: S.funk || ['F-ELZ', 'F-OF'],
      eigen: 'F-OF',
      kontakt: '',
      abschnitte: S.abschnitte ? klon(S.abschnitte) : [sofort(S.sofort), sicher(S.sicher)],
      zeilen: (
        S.zeilen || [
          ['Auslöser', S.ausloeser],
          ['Auftrag', S.auftrag],
          ['Eskalation', '']
        ]
      ).map(([t, text]) => ({ t, text: text || '' })),
      inhalt: false
    },
    bausteine: (v.bausteine || []).map(([a, o]) => baustein(a, klon(o || {}))),
    schluss: {
      ohne: !!v.einseitig, // ohne Abschlussseite
      abschnitte: [
        {
          titel: 'Rückmeldung an Einsatzleitung:',
          farbe: 'schwarz',
          art: 'haken',
          text: v.rueck || 'Auftrag erledigt um (Zeit), Wirkung, Bedarf'
        },
        {
          titel: 'Retablierung:',
          farbe: 'schwarz',
          art: 'haken',
          text: 'Material kontrollieren, reinigen, auffüllen\nVerbrauchtes oder defektes Material dem Materialwart melden\nVerbesserungen am Konzept an Einsatzplanung melden'
        }
      ],
      versionen: [{ v: '1.0', d: heute(), t: 'Erste Fassung' }]
    }
  };
}
export const VORLAGEN = {
  oel: {
    name: 'Ölsperre',
    rueck: 'Sperre Nr. steht um (Zeit), Wirkung, Materialbedarf\nStoff, Menge, betroffene Strecke',
    seite1: {
      kennzahlen: ['Sperrstandorte', 'Ölaufsaugsperren', 'Ölauffangsperren', 'Personal pro Sperre'],
      sofort:
        'Stoff und Quelle feststellen, Austritt stoppen\nÖlfront suchen und erste Sperre flussabwärts davon setzen\nZweite Sperre gleichzeitig vorbereiten\nELZ über {F-ELZ} informieren. Gewässerschutzpikett des Kantons verlangen.',
      sicher:
        'Am Ufer Schwimmweste, nie allein arbeiten.\nDämpfe beachten: Zündquellen fernhalten, bei Benzin Ex-Messung.',
      ausloeser: 'Öl, Treibstoff oder andere aufschwimmende Stoffe auf …',
      auftrag: 'Erstellen Ölsperren. Ziel: Ausbreitung stoppen.'
    },
    bausteine: [
      [
        'tabelle',
        {
          titel: 'Sperren im Überblick',
          spalten: [
            { t: 'Sperre', b: 10 },
            { t: 'Standort', b: 29 },
            { t: 'Gewässer', b: 21 },
            { t: 'Material', b: 27 },
            { t: 'Nächste', b: 13 }
          ],
          zeilen: [['1', '', '', '', '']]
        }
      ],
      [
        'auftrag',
        {
          titel: 'Sperre 1: Standort',
          abschnitte: [
            absch(
              'Was',
              '# Erstellen Ölsperre\nSperre schräg zur Strömung legen, beidseits am Ufer dicht verankern\nZweite Sperre mit Abstand dahinter\nLaufend beobachten, gesättigte Sperren ersetzen'
            ),
            absch('Wo'),
            absch('Womit', 'Ölaufsaugsperren\n1 Chargierter, 3 AdF\nSchwimmwesten, Leinen, Erdnägel / Pflöcke, Hammer'),
            absch('Eskalation')
          ]
        }
      ]
    ]
  },
  hw: {
    name: 'Hochwasser',
    seite1: {
      kennzahlen: ['Abfluss', 'Kontrollposten', 'Personal', 'Intervall'],
      ausloeser: 'Gefahrenstufe … ab … m³/s',
      auftrag: ''
    },
    rueck: 'Posten kontrolliert um (Zeit), Pegel, Veränderung seit letzter Kontrolle',
    bausteine: [
      ['checkliste', { titel: 'Aufgaben' }],
      [
        'tabelle',
        {
          titel: 'Kontrollposten',
          spalten: [
            { t: 'Nr.', b: 8 },
            { t: 'Standort', b: 30 },
            { t: 'Was kontrollieren', b: 38 },
            { t: 'Zeit', b: 12 },
            { t: 'i. O.', b: 12 }
          ],
          zeilen: [['1', '', '', '', '[]']]
        }
      ],
      ['journal']
    ]
  },
  ntp: {
    name: 'Notfalltreffpunkt',
    seite1: {
      kennzahlen: ['Standort', 'Personal', 'Einrichten in'],
      auftrag: 'Notfalltreffpunkt in Betrieb nehmen und betreiben, bis die Ablösung übernimmt.'
    },
    rueck: 'Treffpunkt in Betrieb seit (Zeit), Anzahl Personen, Bedarf',
    bausteine: [
      ['checkliste', { titel: 'Inbetriebnahme' }],
      ['material'],
      ['bilder'],
      ['journal'],
      ['personen'],
      ['protokoll']
    ]
  },
  merk: {
    name: 'Merkblatt',
    etikett: 'Merkblatt',
    einseitig: true,
    seite1: {
      funk: [],
      abschnitte: [
        { titel: 'Vorgehen', farbe: 'rot', art: 'nummern', text: '' },
        { titel: 'Hinweise', farbe: 'schwarz', art: 'punkte', text: '' }
      ],
      zeilen: [['Auslöser', '']]
    }
  },
  leer: { name: 'Allgemein' }
};
// Anfangsbestand. «…» muss jede Organisation selbst ausfüllen, vorher lässt sich kein Konzept veröffentlichen.
export const STAMM_START = {
  revision: 0,
  eintraege: [
    { k: 'F-ELZ', art: 'funk', a: '…', b: 'Einsatzleitzentrale' },
    { k: 'F-OF', art: 'funk', a: '…', b: 'Ortsfeuerwehr' },
    { k: 'POLIZEI', art: 'kontakt', a: 'Polizei', b: '117' },
    { k: 'SANITAET', art: 'kontakt', a: 'Sanitätsnotruf', b: '144' },
    { k: 'TOX', art: 'kontakt', a: 'Tox Info Suisse', b: '145' },
    { k: 'REGA', art: 'kontakt', a: 'Rega', b: '1414' }
  ],
  vorlagen: []
};
