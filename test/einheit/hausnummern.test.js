'use strict';
// «Siehe auch» im Dossier: Nur gleiche Strasse und gleiche Nummer gehören zusammen
const test = require('node:test'),
  gleich = require('node:assert/strict');

test('Hausnummern gehören immer zu ihrem Ort und ihrer Strasse', async () => {
  const { hausnummern } = await import('../../src/huelle/hausnummern.js'),
    h = adresse => hausnummern('8000 Musterdorf', adresse).map(x => x.replace('8000 musterdorf|', '')),
    trifft = (a, b) => h(a).some(x => h(b).includes(x));
  gleich.deepEqual(h('Schulstrasse 7, 9a + 11, Dorfbach 2'), [
    'schulstrasse 7',
    'schulstrasse 9a',
    'schulstrasse 11',
    'dorfbach 2'
  ]);
  gleich.deepEqual(h('Schulstrasse 1-7'), ['schulstrasse 1', 'schulstrasse 3', 'schulstrasse 5', 'schulstrasse 7']);
  gleich.deepEqual(h('Schulstrasse 7–10'), ['schulstrasse 7', 'schulstrasse 8', 'schulstrasse 9', 'schulstrasse 10']);
  gleich.deepEqual(
    h('Schulstrasse 9 A und 13'),
    ['schulstrasse 9 a', 'schulstrasse 13'].map(t => t.replace('9 a', '9a'))
  );
  gleich.deepEqual(h('4, 6'), []);
  gleich.deepEqual(h('Waldhütte'), []);
  gleich.ok(!trifft('Schulstrasse 1,2,4,6', 'Dorfbach 7-19, Obere Au 4, 6, 8'));
  gleich.ok(!trifft('Schulstrasse 9a, 9b, 9c', 'Dorfbach 1, 9b'));
  gleich.notDeepEqual(hausnummern('8000 Musterdorf', 'Schulstrasse 1'), hausnummern('8953 Dietikon', 'Schulstrasse 1'));
  gleich.ok(trifft('Schulstrasse 1,2,4', 'Dorfbach 3, Schulstrasse 4'));
});
