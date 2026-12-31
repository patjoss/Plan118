'use strict';
const test = require('node:test'),
  gleich = require('node:assert/strict');
const lade = import('../../src/teile/vermessung.js');
// Der Dienst wird nur im Kanton Zürich gefragt, die Beispiele liegen darum dort
const O = 2680000,
  N = 1250000,
  dort = r => r.map(([x, y]) => [O + x, N + y]);
const quadrat = (a, b) => [
  [a, a],
  [b, a],
  [b, b],
  [a, b],
  [a, a]
];
test('Vermessung: Stelle im Gebäude, im Innenhof und daneben', async () => {
  const { imGebaeude } = await lade,
    g = { flaechen: [[quadrat(0, 10), quadrat(4, 6)], [quadrat(20, 30)]] };
  gleich.equal(imGebaeude([2, 2], g), true);
  gleich.equal(imGebaeude([5, 5], g), false);
  gleich.equal(imGebaeude([25, 25], g), true);
  gleich.equal(imGebaeude([15, 15], g), false);
});
test('Vermessung: Haus und Tiefgarage an derselben Stelle, Fehler des Dienstes wird gemeldet', async () => {
  const { gebaeudeAn } = await lade,
    echt = globalThis.fetch;
  try {
    globalThis.fetch = async u => {
      const unter = new URL(u).searchParams.get('FILTER').includes('unterirdisches');
      return Response.json({
        features: [
          {
            properties: { objid: '7', art: unter ? 'unterirdisches Gebäude' : 'Gebäude', artzh: 'Text' },
            geometry: { type: 'Polygon', coordinates: [dort(quadrat(0, unter ? 30 : 10))] }
          }
        ]
      });
    };
    gleich.deepEqual(
      (await gebaeudeAn([O + 5, N + 5])).map(g => [g.id, !!g.unter]),
      [
        ['o7', false],
        ['u7', true]
      ]
    );
    gleich.deepEqual(
      (await gebaeudeAn([O + 20, N + 20])).map(g => g.id),
      ['u7']
    );
    globalThis.fetch = async () => new Response('', { status: 503 });
    await gleich.rejects(gebaeudeAn([O + 5, N + 5]), /Fehler 503/);
  } finally {
    globalThis.fetch = echt;
  }
});

test('AV farbig: Die Karte des Bundes bekommt unsere Farben, Weiss und Linien bleiben', async () => {
  const { umfaerben } = await import('../../src/teile/avton.js'),
    farben = { haus: '#fcd5ce', wasser: '#c7e8f0', wald: '#d8eab8', strasse: '#d2c7c5' },
    um = (...f) => {
      const p = [...f, 255];
      umfaerben(p, farben);
      return p;
    };
  gleich.deepEqual(um(255, 200, 200), [252, 213, 206, 255]);
  gleich.deepEqual(um(150, 200, 255), [199, 232, 240, 255]);
  gleich.deepEqual(um(160, 240, 160), [216, 234, 184, 255]);
  gleich.deepEqual(um(220, 220, 220), [210, 199, 197, 255]);
  gleich.deepEqual(um(255, 255, 255), [255, 255, 255, 255]);
  gleich.deepEqual(um(10, 10, 10), [10, 10, 10, 255]);
});
