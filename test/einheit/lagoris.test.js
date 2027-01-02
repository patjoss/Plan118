'use strict';
// Schnittstelle für LAGORIS: eigenes Passwort, das von früher gilt weiter, Liste nur mit Einsatzplänen
const test = require('node:test'),
  gleich = require('node:assert/strict');
const lade = import('../../src/huelle/lagoris.js'),
  salz = Buffer.from('0123456789abcdef').toString('base64');

test('LAGORIS: Ein eigenes Passwort geht vor, das aus dem Kennwort gilt nur, solange es keines gab', async () => {
  const { geltendes, lagorisPasswort, neuesPasswort } = await lade,
    kw = 'Tanne-Brücke-Igel-42',
    pw = neuesPasswort();
  gleich.match(pw, /^([A-HJ-NP-Z2-9]{5}-){5}[A-HJ-NP-Z2-9]{5}$/);
  gleich.notEqual(neuesPasswort(), pw);
  gleich.equal(await geltendes({ salz }, kw, 1000), '');
  gleich.equal(await geltendes({ salz, lagoris: true }, kw, 1000), await lagorisPasswort(kw, salz, 1000));
  gleich.equal(await geltendes({ salz, lagoris: true, lagorisPasswort: pw, lagorisSeit: '' }, kw, 1000), pw);
  // Nach dem Zurücksetzen verloren: lieber keines als ein anderes
  gleich.equal(await geltendes({ salz, lagoris: true, lagorisSeit: '' }, kw, 1000), '');
});
test('LAGORIS: Das Passwort von früher ist auf jedem Computer gleich und wechselt mit dem Kennwort', async () => {
  const { lagorisPasswort } = await lade,
    a = await lagorisPasswort('Tanne-Brücke-Igel-42', salz, 1000);
  gleich.match(a, /^([A-HJ-NP-Z2-9]{5}-){5}[A-HJ-NP-Z2-9]{5}$/);
  gleich.equal(await lagorisPasswort('Tanne-Brücke-Igel-42'.normalize('NFD'), salz, 1000), a);
  gleich.notEqual(await lagorisPasswort('Tanne-Brücke-Igel-43', salz, 1000), a);
  gleich.notEqual(await lagorisPasswort('Tanne-Brücke-Igel-42', Buffer.from('anderes').toString('base64'), 1000), a);
});
test('LAGORIS: Die Liste enthält nur Einsatzpläne, das Dossier zuerst', async () => {
  const { lagorisListe } = await lade,
    x = {
      gruppe: 'Einsatzpläne',
      id: '8999-1',
      nr: '8999-0001',
      name: 'Schulhaus',
      adressen: ['Dorfstrasse 5, 7', 'Schulweg 2'],
      ort: '8999 Untermusterwil',
      fassung: '2026-12-31 10:00',
      datum: '2026-12-31',
      pdf: [
        { art: 'plan', datei: 'plaene/a.bin', gross: 10, mb: '0.1' },
        { art: 'konzept', datei: 'plaene/c.bin', gross: 5 },
        { art: 'dossier', datei: 'plaene/b.bin', gross: 99 }
      ]
    },
    l = lagorisListe([x, { ...x, gruppe: 'Einsatzkonzepte' }]);
  gleich.equal(l.length, 1);
  gleich.deepEqual(l[0].adressen, ['Dorfstrasse 5, 7', 'Schulweg 2']);
  gleich.deepEqual(
    l[0].dateien.map(d => [d.art, d.datei, d.gross]),
    [
      ['dossier', 'plaene/b.bin', 99],
      ['plan', 'plaene/a.bin', 10]
    ]
  );
  gleich.equal(l[0].pos, null);
});
