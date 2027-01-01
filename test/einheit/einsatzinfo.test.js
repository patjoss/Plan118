const test = require('node:test');
const assert = require('node:assert/strict');

const d = {
  id: 'ab12',
  ab: '2027-01-11T07:00',
  bis: '2027-01-13T17:00',
  ort: 'Schulstrasse 6, 8953 Dietikon',
  revision: 3
};

test('Zeitraum: geplant, gilt jetzt, vorbei', async () => {
  const { lage, zeitFehler, tagLang, uhr } = await import('../../src/einsatzinfo/zeit.js');
  assert.equal(lage(d, '2027-01-11T06:59'), 'geplant');
  assert.equal(lage(d, '2027-01-11T07:00'), 'jetzt');
  assert.equal(lage(d, '2027-01-13T17:01'), 'vorbei');
  assert.equal(lage({ ab: '', bis: '' }), 'offen');
  assert.equal(zeitFehler(d), '');
  assert.match(zeitFehler({ ab: d.bis, bis: d.ab }), /Ende/);
  assert.equal(tagLang(d.ab), 'Mo, 11. Januar 2027');
  assert.equal(uhr(d.ab), '07.00 Uhr');
});

test('Gruppen und Reihenfolge der Liste', async () => {
  const { phase, neusteZuerst } = await import('../../src/einsatzinfo/zeit.js');
  const v = { ...d, veroeffentlicht: { revision: 1 } };
  assert.equal(phase(v, '2027-01-12T07:00'), 'aktuell');
  assert.equal(phase(v, '2027-01-01T07:00'), 'zukunft');
  assert.equal(phase(d, '2027-01-12T07:00'), 'entwurf');
  assert.equal(phase(d, '2027-02-01T07:00'), 'vorbei');
  assert.equal(phase({ ...v, bis: '' }), 'entwurf');
  const l = [{ ab: '2026-12-01T07:00' }, { ab: '2027-03-01T07:00' }, { ab: '' }, { ab: '2027-01-01T07:00' }];
  assert.deepEqual(
    neusteZuerst(l).map(x => x.ab.slice(0, 7)),
    ['', '2027-03', '2027-01', '2026-12']
  );
});

test('Kalenderdatei: Zeilen gefaltet, Sonderzeichen geschützt, PDF vollständig', async () => {
  const { icsBauen } = await import('../../src/einsatzinfo/ics.js');
  const pdf = Buffer.from('x'.repeat(5000)).toString('base64');
  const t = icsBauen({
    d,
    titel: 'Schulstrasse gesperrt; Zufahrt',
    text: 'Länge '.repeat(30) + '\nZeile 2',
    pdf,
    name: 'a.pdf'
  });
  for (const z of t.split('\r\n')) assert.ok(Buffer.byteLength(z) <= 75, z);
  const ganz = t.replace(/\r\n /g, '');
  assert.match(ganz, /SUMMARY:Schulstrasse gesperrt\\; Zufahrt\r\n/);
  assert.match(ganz, /LOCATION:Schulstrasse 6\\, 8953 Dietikon/);
  assert.match(ganz, /\\nZeile 2/);
  assert.ok(ganz.includes(':' + pdf + '\r\n'));
  const start = ganz
    .match(/DTSTART:(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z/)
    .slice(1)
    .map(Number);
  assert.equal(Date.UTC(start[0], start[1] - 1, ...start.slice(2)), new Date(d.ab).getTime());
});
