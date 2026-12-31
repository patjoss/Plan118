const test = require('node:test'),
  gleich = require('node:assert/strict');

test('Stellen folgen sich ohne Sprünge, neue reihen sich ein', async () => {
  const { rundgang, einreihen } = await import('../../src/gemeinsam/rundgang.js'),
    v = (id, x, y) => ({ id, p: [x, y] }),
    ids = l => l.map(x => x.id).join('');
  // Zwei Quartiere, durcheinander angeliefert
  const l = [v('d', 1000, 0), v('a', 0, 0), v('e', 1050, 10), v('b', 50, 10), v('f', 1100, 0), v('c', 100, 0)],
    r = rundgang(l);
  gleich.equal(ids(r), 'abcdef');
  gleich.equal(ids(l), 'daebfc');
  gleich.equal(ids(einreihen(r, [v('X', 60, 12)])), 'abXcdef');
  gleich.equal(ids(einreihen([], [v('X', 1, 1)])), 'X');
  gleich.deepEqual(rundgang([]), []);
  // Ein Gitter von 200 Stellen: der Weg bleibt nahe am kürzesten und die Rechnung schnell
  const viele = Array.from({ length: 200 }, (_, i) =>
      v(i, (((i * 73) % 200) % 20) * 100, Math.floor(((i * 73) % 200) / 20) * 100)
    ),
    g = rundgang(viele);
  gleich.equal(new Set(g).size, 200);
  let m = 0;
  for (let i = 1; i < g.length; i++) m += Math.hypot(g[i].p[0] - g[i - 1].p[0], g[i].p[1] - g[i - 1].p[1]);
  gleich.ok(m < 199 * 100 * 1.15, 'Weg: ' + m);
});
