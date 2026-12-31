'use strict';
const test = require('node:test'),
  gleich = require('node:assert/strict');
const lade = import('../../src/teile/gewaesser.js');
test('Gewässer: gerade Strecken werden einfacher, Kurven bleiben', async () => {
  const { einfacher } = await lade;
  gleich.deepEqual(
    einfacher([
      [0, 0],
      [10, 0.3],
      [20, 0],
      [20, 30]
    ]),
    [
      [0, 0],
      [20, 0],
      [20, 30]
    ]
  );
});
test('Gewässer: der nächste Bach zählt und kommt mit allen Teilen', async () => {
  const { gewaesserAn } = await lade,
    echt = globalThis.fetch,
    f = (gwl_nr, name, y, x = 0) => ({
      properties: { gwl_nr, name },
      geometry: {
        type: 'MultiLineString',
        coordinates: [
          [
            [x, y],
            [x + 100, y]
          ]
        ]
      }
    });
  try {
    globalThis.fetch = async u =>
      Response.json({
        results: u.includes('/identify')
          ? [f('A', 'Dorfbach', 8), f('B', 'Mühlebach', 3)]
          : [f('B', 'Mühlebach', 3), f('B', 'Mühlebach', 3, 100), f('B', 'Mühlebach', 3, 90000)]
      });
    const g = await gewaesserAn([50, 0], 10);
    gleich.equal(g.name, 'Mühlebach');
    gleich.equal(g.linien.length, 2);
    gleich.equal(await gewaesserAn([50, 0], 2), null);
  } finally {
    globalThis.fetch = echt;
  }
});
test('Strassen: ganze Länge aus dem Strassenverzeichnis, sonst das Wegstück', async () => {
  const { strasseAn } = await lade,
    echt = globalThis.fetch,
    linie = [
      [0, 3],
      [100, 3]
    ];
  let verzeichnis = true;
  try {
    globalThis.fetch = async u =>
      Response.json({
        results: !u.includes('strassenverzeichnis')
          ? [{ properties: { strassenname: null }, geometry: { type: 'LineString', coordinates: linie } }]
          : verzeichnis
            ? [
                {
                  properties: { stn_label: 'Schulstrasse' },
                  geometry: {
                    type: 'GeometryCollection',
                    geometries: [
                      { type: 'Point', coordinates: [0, 0] },
                      { type: 'MultiLineString', coordinates: [linie, linie] }
                    ]
                  }
                }
              ]
            : []
      });
    gleich.deepEqual(await strasseAn([50, 0], 5), { name: 'Schulstrasse', linien: [linie, linie] });
    verzeichnis = false;
    gleich.deepEqual(await strasseAn([50, 0], 5), { name: '', linien: [linie] });
    gleich.equal(await strasseAn([50, 0], 1), null);
  } finally {
    globalThis.fetch = echt;
  }
});
