/* Was sich während der Arbeit ändert und mehrere Dateien brauchen */
export const zustand = {
  wurzel: null,
  ziel: null,
  einst: undefined,
  listeAlt: false,
  hydranten: [],
  hydrQuellen: [],
  karten: [],
  // eigenes Bild neben der Karte: {bild, quer} als JPEG
  SKIZZE: null,
  // Gelände: gilt für alle Karten
  gel: { abschnitte: [], zeichen: [] },
  vsGrund: null,
  k: null,
  karte: null,
  modus: 'wahl',
  wahl: null,
  ueber: null,
  zug: null,
  neuerWeg: null,
  geaendert: false,
  zurueck: [],
  vor: [],
  letzter: '',
  suchTimer: undefined,
  // anfang: Stand beim Öffnen oder letzten Veröffentlichen, zum Verwerfen
  anfang: '',
  seitAnfang: false,
  istNeu: false,
  anfangGruen: false
};
