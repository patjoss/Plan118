'use strict';
// Eine Vektorkachel wie vom Bund: 25 Gebäude im Raster und eine Strasse quer hindurch
const zahl = n => {
    const b = [];
    for (; n > 127; n = Math.floor(n / 128)) b.push((n % 128) | 128);
    return [...b, n];
  },
  feld = (nr, l) => [...zahl(nr * 8 + 2), ...zahl(l.length), ...l],
  wert = (nr, n) => [...zahl(nr * 8), ...zahl(n)],
  text = (nr, t) => feld(nr, [...Buffer.from(t)]),
  zz = n => zahl(n < 0 ? -2 * n - 1 : 2 * n);
const linie = (punkte, zu) => {
  let [x, y] = [0, 0];
  const schritte = punkte.map(([a, b]) => {
    const s = [...zz(a - x), ...zz(b - y)];
    [x, y] = [a, b];
    return s;
  });
  return [9, ...schritte[0], ...zahl(((punkte.length - 1) << 3) | 2), ...schritte.slice(1).flat(), ...(zu ? [15] : [])];
};
const ebene = (name, art, formen, klasse) =>
  feld(3, [
    ...text(1, name),
    ...formen.flatMap(f => feld(2, [...feld(2, [0, 0]), ...wert(3, art), ...feld(4, linie(f, art === 3))])),
    ...text(3, 'class'),
    ...feld(4, text(1, klasse)),
    ...wert(5, 4096),
    ...wert(15, 2)
  ]);
const haeuser = [];
for (let x = 400; x < 4096; x += 800)
  for (let y = 400; y < 4096; y += 800)
    haeuser.push([
      [x, y],
      [x + 40, y],
      [x + 40, y + 40],
      [x, y + 40]
    ]);
module.exports = Buffer.from([
  ...ebene('building', 3, haeuser, 'house'),
  ...ebene(
    'transportation',
    2,
    [
      [
        [0, 2000],
        [4096, 2000]
      ]
    ],
    'minor'
  )
]);
