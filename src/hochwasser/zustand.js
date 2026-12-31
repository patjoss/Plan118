/* Was sich während der Arbeit ändert und mehrere Dateien brauchen */
export const zustand = {
  wurzel: null,
  ziel: null,
  einst: undefined,
  listeAlt: false,
  plaene: [],
  // offener Plan und die Karte seiner Gemeinde
  d: null,
  karte: null,
  reiter: 'karte',
  // Gewähltes: {art: 'vorschlag' | 'schutz' | 'auftrag', id}
  wahl: null,
  // Was der nächste Klick auf die Karte setzt, sonst null
  setzen: null,
  geaendert: false,
  zurueck: [],
  vor: [],
  letzter: '',
  seitAnfang: false,
  // Fotos, die seit dem Öffnen im Plan waren
  fotos: new Set(),
  druckt: false,
  anfang: ''
};
