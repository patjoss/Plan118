'use strict';
const test = require('node:test'),
  gleich = require('node:assert/strict'),
  { Handy } = require('../../src/gemeinsam/handy.js');
const blatt = {
  nr: 'EK-01',
  titel: 'Ölsperre | Dorfbach',
  unter: '',
  stand: 'Stand 1.1.2027',
  teile: [
    { a: 'titel', t: 'Sofort' },
    {
      a: 'liste',
      haken: true,
      l: [{ t: [{ t: 'Sperre ' }, { t: ' setzen', b: 1, c: 1 }] }, { t: 'mit * Stern', unter: true }]
    },
    { a: 'liste', nummern: true, ab: 3, l: [{ t: 'drei' }, { t: 'vier' }] },
    { a: 'tabelle', kopf: ['A', 'B'], zeilen: [{ balken: [{ t: 'Teil', b: 1 }] }, { l: ['x|y', 'z\nw'] }] },
    { a: 'bild', src: 'data:image/jpeg;base64,AA==', alt: 'Karte' },
    { a: 'absatz', t: '# kein Titel' }
  ]
};
test('Markdown: Haken, fett, Nummern, Tabelle, Bild und Sonderzeichen', () => {
  const { text, bilder } = Handy.markdown(blatt);
  for (const s of [
    '# EK-01 Ölsperre \\| Dorfbach',
    '- [ ] Sperre  **setzen**',
    '    - mit \\* Stern',
    '3. drei\n4. vier',
    '| **Teil** |  |',
    '| x\\|y | z<br>w |',
    '![Karte](bild-1.jpg)',
    '\\# kein Titel'
  ])
    gleich.ok(text.includes(s), s + '\n' + text);
  gleich.deepEqual(bilder, [{ name: 'bild-1.jpg', src: 'data:image/jpeg;base64,AA==' }]);
});
