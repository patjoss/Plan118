'use strict';
// Ausgefüllte Vorlagen kommen von aussen: Nur Geprüftes darf in einen Plan
const test = require('node:test'),
  gleich = require('node:assert/strict'),
  lade = import('../../src/gemeinsam/einlesen.js');

test('Datei: reines JSON oder Codeblock, sonst eine klare Meldung', async () => {
  const { dateiLesen, planTeil, vorlage } = await lade,
    v = JSON.stringify(vorlage('einsatzplan', { plan: { name: 'A' } }));
  gleich.deepEqual(planTeil(dateiLesen(v), 'einsatzplan'), { name: 'A' });
  gleich.deepEqual(planTeil(dateiLesen('\uFEFF```json\n' + v + '\n```\n'), 'einsatzplan'), { name: 'A' });
  // Antworten anderer KI: Sätze darum herum, mit und ohne Codeblock, ein Beispiel davor
  for (const t of [
    'Gerne {hier}:\n\n```json\n' + v + '\n```\nEs fehlt: Gas.',
    'Hier ist die Datei:\n' + v + '\nEs fehlt: Gas.',
    '```json\n{"a":1}\n```\n```\n' + v + '\n```'
  ])
    gleich.deepEqual(planTeil(dateiLesen(t), 'einsatzplan'), { name: 'A' });
  gleich.throws(() => dateiLesen('Hier ist die Datei: {'), /lässt sich nicht lesen/);
  gleich.throws(() => dateiLesen('[1]'), /keine Vorlage/);
  gleich.throws(() => planTeil(dateiLesen('{"a":1}'), 'einsatzplan'), /keine Vorlage/);
  gleich.throws(() => planTeil({ plan118: 'constructor', plan: {} }, 'einsatzplan'), /keine Vorlage/);
  gleich.throws(() => planTeil(dateiLesen(v), 'einsatzinfo'), /Vorlage für «Einsatzplan»/);
  gleich.throws(() => planTeil({ ...JSON.parse(v), fassung: 2 }, 'einsatzplan'), /neuere Fassung/);
});
test('Text: Listen werden Zeilen, ß wird ss, Steuerzeichen und Objekte fallen weg', async () => {
  const L = (await lade).leser();
  gleich.equal(L.text(['Strasse', 'Straße\u0000\u202e', 3], 'X'), 'Strasse\nStrasse\n3');
  gleich.equal(L.zeile('a\r\n b', 'X'), 'a, b');
  gleich.equal(L.text(null, 'X'), '');
  gleich.deepEqual(L.hinweise, []);
  gleich.equal(L.text({ a: 1 }, 'X'), '');
  gleich.equal(L.text('abcdef', 'Y', 3), 'abc');
  gleich.deepEqual(L.hinweise, ['X: kein Text, weggelassen', 'Y: zu lang, gekürzt']);
});
test('Auswahl, Zahlen, Ja und Nein', async () => {
  const L = (await lade).leser();
  gleich.equal(L.wahl('ROT', 'Farbe', ['schwarz', 'rot'], 'schwarz'), 'rot');
  gleich.equal(L.wahl('', 'Farbe', ['schwarz'], 'schwarz'), 'schwarz');
  gleich.equal(L.wahl('__proto__', 'Farbe', ['schwarz'], ''), '');
  gleich.equal(L.zahl('12', 'Breite', 0, 20, 5), 12);
  gleich.equal(L.zahl(Infinity, 'Breite', 0, 20, 5), 5);
  gleich.equal(L.zahl([3], 'Breite', 0, 20, 5), 5);
  gleich.equal(L.janein(true, 'J'), true);
  gleich.equal(L.janein('nein', 'J', true), false);
  gleich.equal(L.janein(undefined, 'J', true), true);
  gleich.equal(L.hinweise.length, 3);
});
test('Lagen gelten nur in LV95, Zeiten nur, wenn es sie gibt', async () => {
  const L = (await lade).leser();
  gleich.deepEqual(L.ort([2672000.123, 1251000], 'Ort'), [2672000.1, 1251000]);
  gleich.equal(L.ort([], 'Ort'), null);
  gleich.equal(L.hinweise.length, 0);
  gleich.equal(L.ort([8.4, 47.4], 'Ort'), null);
  gleich.equal(L.ort([1251000, 2672000], 'Ort'), null);
  gleich.equal(L.orte([[2672000, 1251000]], 'Linie', 2), null);
  gleich.equal(
    L.orte(
      [
        [2672000, 1251000],
        [0, 0]
      ],
      'Linie',
      2
    ),
    null
  );
  gleich.equal(L.zeit('2027-01-11 07:00:00', 'Von'), '2027-01-11T07:00');
  gleich.equal(L.zeit('2027-02-30T07:00', 'Von'), '');
  gleich.equal(L.zeit('11.01.2027', 'Von'), '');
});
test('unbekannte Felder werden genannt, nicht übernommen', async () => {
  const L = (await lade).leser();
  L.nur({ titel: 1, freigabe: {} }, ['titel'], 'Konzept');
  gleich.deepEqual(L.hinweise, ['Konzept: Das Feld «freigabe» gibt es nicht']);
  gleich.deepEqual(L.liste('x', 'Liste'), []);
  gleich.deepEqual(L.objekt([1], 'Teil'), {});
});
