'use strict';
const test = require('node:test'),
  gleich = require('node:assert/strict');
const proj4 = (globalThis.proj4 = require('proj4'));
const lade = import('../../src/teile/planquadrat.js'),
  // Kartenfeld von 1000 × 800 m, 1 Punkt sind 2 m
  SW = [2672000, 1250000],
  NO = [2673000, 1250800];
const wgs = p => proj4('EPSG:2056', 'WGS84', p),
  pdf = () => {
    const e = [SW, [SW[0], NO[1]], NO, [NO[0], SW[1]]].map(wgs).map(l => l[1].toFixed(8) + ' ' + l[0].toFixed(8));
    return new TextEncoder().encode(
      `%PDF-1.3 /VP [<</Type /Viewport /Name (Karte) /BBox [160 20.000 660.000 420.000] /Measure <</Type /Measure /Subtype /GEO /Bounds [0 0 0 1 1 1 1 0] /LPTS [0 0 0 1 1 1 1 0] /GPTS [${e.join(' ')}] /GCS <<>>>>>>]`
    );
  };
test('Planquadrat: Die Lage steht im PDF, andere PDF haben keine', async () => {
  const { kartenlage, aufSeite } = await lade,
    l = kartenlage(pdf());
  gleich.ok(Math.abs(l.mpp - 2) < 1e-4);
  const q = aufSeite(l, [2672500, 1250400]);
  gleich.ok(Math.abs(q[0] - 410) < 0.01 && Math.abs(q[1] - 220) < 0.01, String(q));
  gleich.equal(kartenlage(new TextEncoder().encode('%PDF-1.4')), null);
});
test('Planquadrat: Feld, Nachbarn am Rand und Richtung zur Karte', async () => {
  const { kartenlage, standort } = await lade,
    { borsName } = await import('../../src/teile/borsraster.js'),
    l = kartenlage(pdf()),
    bei = (p, genau = 5, m = 100) => standort(l, wgs(p), genau, m);
  const mitte = bei([2672450, 1250350]);
  gleich.equal(mitte.name, borsName([2672450, 1250350]));
  gleich.deepEqual([mitte.nachbarn, mitte.weg, mitte.feld], [[], null, [2672400, 1250300]]);
  gleich.deepEqual(bei([2672497, 1250350]).nachbarn, [borsName([2672550, 1250350])]);
  gleich.equal(bei([2672498, 1250398]).nachbarn.length, 3);
  // Viel zu ungenau: keine Aufzählung von Feldern
  gleich.deepEqual(bei([2672498, 1250398], 80).nachbarn, []);
  gleich.equal(bei([2672450, 1250350], 5, 20).name, borsName([2672450, 1250350], 20));
  const aussen = bei([2671500, 1249500]);
  gleich.equal(aussen.weg.richtung, 'nordöstlich');
  gleich.ok(Math.abs(aussen.weg.weit - 707) < 1);
  gleich.equal(bei([2673200, 1250400]).weg.richtung, 'westlich');
});
