'use strict';
const test = require('node:test'),
  gleich = require('node:assert/strict'),
  { Nummern: N } = require('../../src/gemeinsam/nummern.js');
test('Form prüfen', () => {
  for (const f of ['{PLZ}-{NR:4}', '{ART}_{PLZ}-{NR}', '{JAHR}.{NR:3}', 'FW {NR:5}'])
    gleich.equal(N.formFehler(f), '', f);
  for (const f of [
    '',
    '{PLZ}',
    '{NR}-{NR}',
    '{PLZ}{NR:4}',
    '{ORT}-{NR}',
    '{PLZ:2}-{NR}',
    '{NR}/{PLZ}',
    '{NR:0}',
    ' {NR}',
    '{NR} ',
    '1{NR}',
    '{NR'
  ])
    gleich.notEqual(N.formFehler(f), '', f);
});
test('Form aus bestehenden Nummern', () => {
  gleich.equal(N.formAus(['8953-001', '8953-012', '8953-0003']), '{PLZ}-{NR:3}');
  gleich.equal(N.formAus(['8953-0001']), '{PLZ}-{NR:4}');
  gleich.equal(N.formAus([]), null);
  gleich.equal(N.formAus(['A-1', 'B-2', '8953-001']), null);
});
test('Nummern bauen und lesen', () => {
  gleich.equal(N.bauen(N.STANDARD, { plz: '8953' }, 7), '8953-0007');
  gleich.equal(N.bauen('{ART}-{JAHR}-{NR:3}', { art: 'EP', jahr: 2027 }, 1234), 'EP-2027-1234');
  gleich.deepEqual(N.lesen(N.STANDARD, '8953-049'), { plz: '8953', nr: 49 });
  gleich.equal(N.lesen(N.STANDARD, '8953-12a'), null);
});
test('dreistellig und vierstellig gelten als gleich', () => {
  gleich.equal(N.schluessel('8953-049'), N.schluessel('8953-0049'));
  gleich.notEqual(N.schluessel('8953-049'), N.schluessel('8953-490'));
  gleich.equal(N.schluessel('8953-000'), '8953-0');
});
test('nächste Nummer zählt nur die eigene Ortschaft', () => {
  const da = ['8953-001', '8953-0012', '8952-0099', 'Unsinn'];
  gleich.equal(N.naechste(N.STANDARD, { plz: '8953' }, da), 13);
  gleich.equal(N.naechste(N.STANDARD, { plz: '8000' }, da), 1);
});
test('Beispiele jeder gültigen Form sind als Dateiname brauchbar', () => {
  gleich.ok(N.brauchbar('8953-049'));
  for (const n of ['', '..', 'a/b', '-1', 'abc', '8953-1.']) gleich.ok(!N.brauchbar(n), n);
});
