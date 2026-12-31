'use strict';
// Kennwort der Online-Seite: Naheliegendes fällt durch, Vorschläge nie
const test = require('node:test'),
  gleich = require('node:assert/strict');
const lade = import('../../src/huelle/kennwort.js'),
  wer = { org: 'Feuerwehr Musterwil', orte: ['8999 Untermusterwil', '8000 Zürich', '8804 Au ZH'] };

test('Kennwort: Organisation, Ortschaft, Postleitzahl und 118 gehen nicht', async () => {
  const { mangel } = await lade;
  for (const [kw, grund] of [
    ['musterwil118', /mindestens 16/],
    ['aaaaaaaaaaaaaaaaaaaa', /verschiedenen/],
    ['Tanne-Igel-Segel-118', /«118»/],
    ['Tanne-Igel-Segel-1-1-8', /«118»/],
    ['Tanne-Igel-MUSTERWIL', /«Musterwil»/],
    ['Tanne-Unter-musterwil-Igel', /«Musterwil»/],
    ['Tanne-Igel-Segel-8999', /«8999»/],
    ['Tanne-Igel-Zuerich-Mond', /«Zürich»/],
    ['Tanne-Igel-zurich-Mond', /«Zürich»/],
    ['Tanne-Igel-Segel-Au5', /«Au»/],
    ['Tanne-Feuerwehr-Igel-Mond', /«Feuerwehr»/],
    ['Mein-Passwort-Igel-Mond', /«passwort»/]
  ])
    gleich.match(mangel(kw, wer), grund, kw);
  for (const kw of ['Tanne-Brücke-Igel-Segel-Mond-42', 'Laub-Strauss-Mauer-Pfau-17', 'x7#Lq9!vT2$mR4&zK'])
    gleich.equal(mangel(kw, wer), '', kw);
  gleich.equal(mangel('Tanne-Brücke-Igel-Segel-Mond-42'), ''); // ohne Einstellungen
});
test('Kennwort: Vorschläge bestehen immer', async () => {
  const { mangel, vorschlag } = await lade,
    w = { org: 'Feuerwehr Brunnen', orte: ['6440 Brunnen'] };
  for (let i = 0; i < 500; i++) {
    const kw = vorschlag(w);
    gleich.match(kw, /^(\p{L}+-){6}\d\d$/u);
    gleich.equal(mangel(kw, w), '');
  }
});
