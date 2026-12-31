'use strict';
const test = require('node:test'),
  gleich = require('node:assert/strict'),
  { nachgefuehrt } = require('../../src/gemeinsam/nachgefuehrt.js');
const alt = nr => ({ nr, stand: 'alt' }),
  neu = nr => ({ nr, stand: 'neu' });
test('was während des Lesens gespeichert wird, steht einmal in der Liste und bleibt neu', () => {
  const vorher = [alt('1'), alt('2')];
  gleich.deepEqual(nachgefuehrt([alt('1'), alt('2')], vorher, [neu('1'), vorher[1]]), [alt('2'), neu('1')]);
});
test('Dazugekommenes bleibt, Gelöschtes kommt nicht zurück, Neues von anderen erscheint', () => {
  const vorher = [alt('1'), alt('2')];
  gleich.deepEqual(nachgefuehrt([alt('1'), alt('2'), alt('4')], vorher, [vorher[1], neu('3')]), [
    alt('2'),
    alt('4'),
    neu('3')
  ]);
});
test('beim ersten Lesen gilt das Gelesene', () => {
  gleich.deepEqual(nachgefuehrt([alt('1')], [], []), [alt('1')]);
});
