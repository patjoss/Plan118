'use strict';
const test = require('node:test'),
  gleich = require('node:assert/strict');
const lade = import('../../src/teile/ebenen/normfarben.js');
test('Normfarben: Nutzungsarten von Abwasser', async () => {
  const { nutzungsfarbe } = await lade;
  for (const [text, farbe] of [
    ['Schmutzabwasser', '#ff0000'],
    ['Industrieabwasser', '#ff0000'],
    ['Mischabwasser', '#660066'],
    ['Entlastetes_Mischabwasser', '#00ff00'],
    ['Regenabwasser', '#0000ff'],
    ['Reinabwasser', '#0000ff'],
    ['Bachwasser', '#0000ff'],
    ['unbekannt', '']
  ])
    gleich.equal(nutzungsfarbe(text), farbe, text);
});
test('Normfarben: ganze Netze nach SIA 2015, eigene Farbe geht vor', async () => {
  const { grundfarbe } = await lade;
  gleich.equal(grundfarbe({ name: 'Wasserleitungen' }), '#0000f5');
  gleich.equal(grundfarbe({ name: 'Abwasser Dietikon' }), '#f500ff');
  gleich.equal(grundfarbe({ name: 'Gas' }), '#7b1fa2');
  gleich.equal(grundfarbe({ name: 'Wasserleitungen', farbe: '#123456' }), '#123456');
});
test('Normfarben: frühere Vorschläge werden ersetzt, eigene Farben bleiben', async () => {
  const { mitNormfarben, normfarbenSetzen } = await lade;
  const e = mitNormfarben({
    name: 'Kanalisation',
    farben: { Mischabwasser: '#7b1fa2', Regenabwasser: '#123456', Drainage: '#616161' }
  });
  gleich.deepEqual(e.farben, { Mischabwasser: '#660066', Regenabwasser: '#123456', Drainage: '#616161' });
  normfarbenSetzen(e);
  gleich.equal(e.farben.Regenabwasser, '#0000ff');
  gleich.equal(e.farben.Drainage, '#616161');
});
