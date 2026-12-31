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
export const PHASEN = {
  gelb: { name: 'Gelb', farbe: '#ffd400', schrift: '#16181d' },
  orange: { name: 'Orange', farbe: '#f58a00', schrift: '#16181d' },
  rot: { name: 'Rot', farbe: '#c8102e', schrift: '#ffffff' }
};
