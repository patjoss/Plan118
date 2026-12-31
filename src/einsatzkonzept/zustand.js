/* Was sich während der Arbeit ändert und mehrere Dateien brauchen */
export const zustand = {
  wurzel: null,
  ziel: null,
  einst: undefined,
  listeAlt: false,
  /* Fertige Kartenbilder und Zeichen, nach Schlüssel */
  fertigMax: 60,
  logoBild: null,
  listeAkt: [],
  ablage: null,
  stamm: undefined,
  konzepte: [],
  doc: null,
  wahl: 'seite1',
  offen: false,
  /* Automatisch speichern (gemeinsam/autospeichern.js) */
  // anfang: Stand beim Öffnen oder letzten Veröffentlichen, zum Verwerfen
  anfang: null,
  seitAnfang: false,
  zoom: 1,
  zug: null,
  epSuche: ''
};
