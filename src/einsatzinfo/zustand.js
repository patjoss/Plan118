/* Was sich während der Arbeit ändert und mehrere Dateien brauchen */
export const zustand = {
  wurzel: null,
  ziel: null,
  einst: undefined,
  listeAlt: false,
  infos: [],
  // Einsatzpläne in Kurzform, für «Betroffene Einsatzpläne»
  plaene: [],
  // offene Einsatzinformation
  d: null,
  // ihre Dokumente beim Öffnen und alle seither abgelegten
  dokumente: [],
  karte: null,
  modus: 'wahl',
  // Kennung der gewählten Form
  wahl: '',
  zug: null,
  // Punkte der Form, die gerade entsteht
  neu: null,
  geaendert: false,
  zurueck: [],
  vor: [],
  letzter: '',
  istNeu: false,
  seitAnfang: false,
  anfang: ''
};
