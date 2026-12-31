/* Was sich während der Arbeit ändert und mehrere Dateien brauchen */
export const zustand = {
  wurzel: null,
  einst: undefined,
  ziel: null,
  hydranten: [],
  hydrQuellen: [],
  hydrHerkunft: new Map(),
  neueDateien: new Map(),
  wegDateien: [],
  plaene: [],
  plaeneDa: false, // alle Pläne sind gelesen
  doc: null,
  istNeu: false,
  geaendert: false,
  druckNeu: false,
  karte: null,
  setzen: null,
  // ein Plan wurde gespeichert, die Liste zeigt noch den Stand davor
  listeAlt: false,
  BH: 560,
  S: 1,
  VX: 0,
  VY: 0,
  raum: false,
  hand: false,
  gebaeudeWahl: false,
  gesperrt: true,
  stumm: false,
  gew: [],
  einz: null,
  ueber: null,
  geist: null,
  zug: null,
  hilfslinien: [],
  ablage: [],
  ablagePlan: '',
  // Angaben, Karte oder beides nebeneinander. Gilt nur für die Ansicht auf diesem Computer, nie für das PDF.
  // Die Karte bleibt auch auf der Seite «Angaben» ausserhalb des Bildschirms stehen, damit Ausschnitt und Zeichen immer stimmen.
  teil: ['angaben', 'karte', 'beides'].find(t => t === localStorage.getItem('planTeil')) || 'angaben',
  schreibt: null,
  // Arbeitskopie auf der Einstellungsseite
  dienste: [],
  // anfang: Stand beim Öffnen oder letzten Veröffentlichen, zum Verwerfen
  anfang: null,
  seitAnfang: false,
  abbruch: false,
  // Nummern der Pläne, die gerade im Hintergrund veröffentlicht werden
  inArbeit: new Set(),
  // reserviert: {nr, uid}; nrFrei: in dieser Sitzung angelegt, noch nie veröffentlicht
  nrAuto: false,
  nrFrei: false,
  // einst.ortsziele nennt für alle, welche Ortschaft einen eigenen Ordner hat. Den Ordner selbst wählt jede Person auf ihrem Computer.
  // Darin beginnt die Ablage direkt mit den Strassen. Der gemeinsame Veröffentlichungsordner bleibt immer die Grundlage.
  ortsOrdner: {}
};
