'use strict';
// «Ordner drucken»: Was gilt in welcher Ortschaft?
const test = require('node:test'),
  gleich = require('node:assert/strict');
const ORTE = ['8000 Musterdorf', '8953 Dietikon'],
  PLAENE = [{ ort: '8953 Dietikon', konzepte: ['EK-05'] }];

test('Einsatzkonzepte: Zuteilung, verknüpfter Einsatzplan, Titel, sonst unklar', async () => {
  const { zuordnung } = await import('../../src/huelle/mappenwahl.js'),
    z = (gilt, name = '', schluessel = 'EK-09') => {
      const r = zuordnung({ orte: ['8000 Musterdorf'] }, 'einsatzkonzept', { gilt, name, schluessel }, ORTE, PLAENE);
      return r.unklar ? 'unklar' : r.dabei;
    };
  gleich.equal(z({ art: 'gebiet', text: '' }), true);
  gleich.equal(z({ art: 'ortschaft', text: 'Musterdorf' }), true);
  gleich.equal(z({ art: 'ortschaft', text: 'Musterdorf, Dietikon' }), true);
  gleich.equal(z({ art: 'ortschaft', text: 'Dietikon' }), false);
  gleich.equal(z({ art: 'ortschaft', text: 'Anderswo' }), false);
  gleich.equal(z({ art: 'strasse', text: 'Schulstrasse, Dietikon' }), false);
  gleich.equal(z(null, 'Notfalltreffpunkt Musterdorf'), true);
  gleich.equal(z(null, 'Notfalltreffpunkt Dietikon'), false);
  gleich.equal(z(null, 'Notfalltreffpunkt Obermusterdorf'), 'unklar');
  gleich.equal(z(null, 'Ölsperre', 'EK-05'), false);
  gleich.equal(z(null, 'Ölsperre'), 'unklar');
});
test('andere Register, Wahl von Hand und Dossier ohne Ortschaft', async () => {
  const { zuordnung } = await import('../../src/huelle/mappenwahl.js'),
    m = { orte: ['8000 Musterdorf'], wahl: { 'einsatzplan:1': true, 'hochwasser:7': false } },
    z = (art, x, d = m) => zuordnung(d, art, { name: '', ort: '', schluessel: '9', ...x }, ORTE, PLAENE);
  gleich.equal(z('feuerwehrplan', { ort: 'Musterdorf' }).dabei, true);
  gleich.equal(z('feuerwehrplan', { ort: '8953 Dietikon' }).dabei, false);
  gleich.equal(z('feuerwehrplan', {}).unklar, true);
  gleich.equal(z('einsatzplan', { ort: '8953 Dietikon', schluessel: '1' }).dabei, true);
  gleich.equal(z('waldkarten', { name: 'Wald Dietikon' }).dabei, false);
  gleich.equal(z('hochwasser', { ort: 'Dietikon (ZH)', schluessel: '8/Karte.pdf' }).dabei, false);
  gleich.equal(z('hochwasser', { ort: 'Musterdorf', schluessel: '7/Karte.pdf' }).dabei, false);
  gleich.equal(z('feuerwehrplan', { ort: '8953 Dietikon' }, { orte: [] }).dabei, true);
});

test('Nur ausgewählte Pläne: Ortschaft und Gebiet zählen nicht, nur die Wahl', async () => {
  const { zuordnung } = await import('../../src/huelle/mappenwahl.js'),
    m = { nurWahl: true, orte: ['8000 Musterdorf'], wahl: { 'einsatzplan:1': true } },
    z = (art, x) => zuordnung(m, art, { name: '', ort: '8000 Musterdorf', schluessel: '9', ...x }, ORTE, PLAENE);
  gleich.equal(z('einsatzplan', { schluessel: '1' }).dabei, true);
  gleich.equal(z('einsatzplan', {}).dabei, false);
  gleich.deepEqual([z('einsatzkonzept', {}).dabei, z('einsatzkonzept', {}).unklar], [false, false]);
});
