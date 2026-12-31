'use strict';
process.env.TZ = 'Europe/Zurich';
const test = require('node:test'),
  gleich = require('node:assert/strict');
const { datumCH } = require('../../src/gemeinsam/dom.js');
test('ein Zeitpunkt in Weltzeit zeigt den Schweizer Tag', () => {
  gleich.equal(datumCH('2026-12-28T23:30:00.000Z'), '29.12.2026');
  gleich.equal(datumCH('2026-06-30T22:15:00.000Z'), '01.07.2026');
  gleich.equal(datumCH('2026-12-29T00:30'), '29.12.2026');
  gleich.equal(datumCH('2026-12-29'), '29.12.2026');
  gleich.equal(datumCH(''), '');
});
