'use strict';
const test = require('node:test'),
  gleich = require('node:assert/strict');
const lade = import('../../src/gemeinsam/telefon.js');
test('Telefon: Schweizer Nummern werden einheitlich', async () => {
  const { telefonForm } = await lade;
  for (const [ein, aus] of [
    ['0791234567', '+41 79 123 45 67'],
    ['079 123 45 67', '+41 79 123 45 67'],
    ['079/123.45.67', '+41 79 123 45 67'],
    ['+41791234567', '+41 79 123 45 67'],
    ['0041 79 123 45 67', '+41 79 123 45 67'],
    ['+41 (0)79 123 45 67', '+41 79 123 45 67'],
    ['+41 79 123 45 67', '+41 79 123 45 67'],
    ['0800 123 456', '+41 800 123 456'],
    ['044 000 11 22 (24 h)', '+41 44 000 11 22 (24 h)'],
    ['044 000 11 22, 079 123 45 67', '+41 44 000 11 22, +41 79 123 45 67'],
    ['044 000 11 22 / 079 123 45 67', '+41 44 000 11 22 / +41 79 123 45 67']
  ])
    gleich.equal(telefonForm(ein), aus, ein);
});
test('Telefon: Unklares bleibt, wie es ist', async () => {
  const { telefonForm } = await lade;
  for (const t of [
    '',
    '118',
    '1414',
    '+49 171 1234567',
    '044 000',
    'über Zentrale',
    '+33 01 23 45 67 89',
    '0171 1234567',
    '079 123 45 6'
  ])
    gleich.equal(telefonForm(t), t);
  gleich.equal(telefonForm(undefined), '');
});
test('Telefon: Suche findet beide Schreibweisen', async () => {
  const { telefonSuche } = await lade;
  for (const w of ['+41 79', '079 123', '0791234567']) gleich.ok(telefonSuche('0791234567').includes(w), w);
  gleich.equal(telefonSuche('118'), '118');
});
