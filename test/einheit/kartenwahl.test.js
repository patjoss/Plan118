const test = require('node:test');
const assert = require('node:assert/strict');

const info = (id, ab, bis, mehr) => ({ id, ab, bis, art: 'sperrung', durchfahrt: 'zu', veroeffentlicht: {}, ...mehr });
const alle = { arten: { sperrung: true }, durchfahrt: { zu: true }, ohne: new Set(), entwurf: false };

test('Zeitraum: Der erste und der letzte Tag zählen ganz dazu', async () => {
  const { imZeitraum } = await import('../../src/einsatzinfo/kartenwahl.js');
  const d = info('a', '2027-01-11T07:00', '2027-01-13T17:00');
  assert.ok(imZeitraum(d, '2027-01-13', '2027-01-20'));
  assert.ok(imZeitraum(d, '2027-01-01', '2027-01-11'));
  assert.ok(imZeitraum(d, '2027-01-12', '2027-01-12'));
  assert.ok(!imZeitraum(d, '2027-01-14', '2027-01-20'));
  assert.ok(!imZeitraum(d, '2027-01-01', '2027-01-10'));
  assert.ok(imZeitraum(d, '', ''));
  assert.ok(!imZeitraum(info('b', '', ''), '', ''));
});

test('Auswahl: Themen, Entwürfe, abgewählte, älteste zuerst', async () => {
  const { auswahl } = await import('../../src/einsatzinfo/kartenwahl.js');
  const l = [
    info('spaet', '2027-02-01T07:00', '2027-02-02T07:00'),
    info('frueh', '2027-01-01T07:00', '2027-01-02T07:00'),
    info('fest', '2027-01-05T07:00', '2027-01-06T07:00', { art: 'anlass' }),
    info('neu', '2027-01-07T07:00', '2027-01-08T07:00', { veroeffentlicht: undefined })
  ];
  const ids = w => auswahl(l, { ...alle, ...w }).gezeigt.map(d => d.id);
  assert.deepEqual(ids({}), ['frueh', 'spaet']);
  assert.deepEqual(ids({ entwurf: true, ohne: new Set(['spaet']) }), ['frueh', 'neu']);
  assert.equal(auswahl(l, alle).entwuerfe, 1);
});

test('Ausschnitt: alles im freien Teil, runder Massstab', async () => {
  const { einpassen, ankerpunkt } = await import('../../src/einsatzinfo/kartenwahl.js');
  const formen = [{ typ: 'strecke', g: [[2671000, 1250000], [2673000, 1251000]] }], // prettier-ignore
    blatt = { w: 2100, h: 1485, pmm: 5, frei: [600, 100, 2000, 1385] },
    { m, mst } = einpassen(formen, blatt);
  assert.equal(mst, 7500);
  for (const [x, y] of formen[0].g) {
    const q = [(x - m[0]) / (mst / 5000) + 1050, 742.5 - (y - m[1]) / (mst / 5000)];
    assert.ok(q[0] >= 600 && q[0] <= 2000 && q[1] >= 100 && q[1] <= 1385, q);
  }
  assert.equal(einpassen([], blatt), null);
  assert.deepEqual(ankerpunkt(formen), [2672000, 1250500]);
  assert.equal(ankerpunkt([]), null);
});
