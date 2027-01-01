/* Wassertiefen, Ereignisse und Phasen, überall gleich benannt und gefärbt (Farben der Gefahrenkarte des Kantons Zürich) */
export const EREIGNISSE = { 30: 'HQ30', 100: 'HQ100', 300: 'HQ300', 1000: 'EHQ' };
export const STUFEN = [
  ['trocken', '#eef0f3'],
  ['unter 0.25 m', '#c5f7b0'],
  ['0.25 bis 0.5 m', '#93ee6a'],
  ['0.5 bis 0.75 m', '#fff98a'],
  ['0.75 bis 1 m', '#ffd072'],
  ['1 bis 1.5 m', '#ffa36b'],
  ['1.5 bis 2 m', '#ff8a8a'],
  ['über 2 m', '#ff4fa3']
];
export const EHQ_FARBE = '#c9def4';
/* Starkregen: Fliesstiefen des Kantons für ein Ereignis, das alle 100 Jahre vorkommt. Eigene Stufen, feiner als früher die Karte des Bundes. */
export const REGEN = [
  ['trocken', '#eef0f3'],
  ['bis 10 cm', '#e3f0fb'],
  ['10 bis 25 cm', '#c3dcf5'],
  ['25 bis 50 cm', '#8fbcea'],
  ['0.5 bis 1 m', '#5590d6'],
  ['1 bis 2 m', '#3763b4'],
  ['über 2 m', '#3a3f93']
];
// Was als Hintergrund der Karten wählbar ist
export const HINTERGRUND = {
  30: 'Wassertiefen HQ30',
  100: 'Wassertiefen HQ100',
  300: 'Wassertiefen HQ300',
  1000: 'Wassertiefen EHQ',
  regen: 'Starkregen, alle 100 Jahre'
};
export const hintergrund = w => (w === 'regen' ? w : +w || 0);
// Stufe eines Ortes: [Text, Farbe]. Beim Extremhochwasser kennt der Kanton manchmal nur die Fläche, nicht die Tiefe.
export const stufe = (t, q) =>
  +q === 1000 && !t?.[1000] && t?.ohne ? ['nass, Tiefe offen', EHQ_FARBE] : STUFEN[t?.[q] || 0];
export const PHASEN = {
  gelb: { name: 'Gelb', farbe: '#ffd400', schrift: '#16181d' },
  orange: { name: 'Orange', farbe: '#f58a00', schrift: '#16181d' },
  rot: { name: 'Rot', farbe: '#c8102e', schrift: '#ffffff' }
};
