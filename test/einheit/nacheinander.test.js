'use strict';
const test = require('node:test'),
  gleich = require('node:assert/strict'),
  { nacheinander } = require('../../src/gemeinsam/nacheinander.js');
const warte = ms => new Promise(r => setTimeout(r, ms));
test('gleichzeitige Aufrufe laufen einer nach dem anderen', async () => {
  let liste = [];
  const lade = nacheinander(async was => {
    liste = [];
    for (const x of [1, 2, 3]) {
      await warte(2);
      liste.push(x);
    }
    if (was === 'fehler') throw new Error('kaputt');
    return was;
  });
  const [a, b, c] = await Promise.allSettled([lade('a'), lade('fehler'), lade('c')]);
  gleich.equal(a.value, 'a');
  gleich.equal(b.reason.message, 'kaputt');
  gleich.equal(c.value, 'c');
  gleich.deepEqual(liste, [1, 2, 3]);
});
