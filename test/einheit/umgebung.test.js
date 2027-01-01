'use strict';
const test = require('node:test'),
  gleich = require('node:assert/strict'),
  { gwrEntscheiden } = require('../../src/einsatzplan/gwrvergleich.js'),
  {
    abstand,
    hydrantenText,
    hydrantenVergleichen,
    inhalt,
    kennzeichen,
    leitungenText,
    leitungenVergleichen,
    umgebungVergleichen
  } = require('../../src/einsatzplan/umgebung.js');
const quadrat = (x, y, s) => ({
    type: 'Polygon',
    coordinates: [
      [
        [x, y],
        [x + s, y],
        [x + s, y + s],
        [x, y + s],
        [x, y]
      ]
    ]
  }),
  f = (geometry, properties = {}) => ({ geometry, properties }),
  finde = (funde, p = {}, egids = ['1']) => umgebungVergleichen(p, [[0, 0]], egids, funde),
  saetze = (...a) => finde(...a).map(z => z.soll);

test('Abstand zu Flächen mit Loch, Linien und Punkten, Fläche ohne Loch', () => {
  const q = quadrat(0, 0, 10),
    loch = { ...q, coordinates: [...q.coordinates, quadrat(4, 4, 2).coordinates[0]] };
  gleich.equal(abstand([1, 1], loch), 0);
  gleich.equal(abstand([5, 5], loch), 1);
  gleich.equal(abstand([13, 14], q), 5);
  gleich.equal(abstand([5, 3], { type: 'LineString', coordinates: [[0, 0], [10, 0]] }), 3); // prettier-ignore
  gleich.equal(abstand([3, 4], { type: 'Point', coordinates: [0, 0] }), 5);
  gleich.equal(inhalt(loch), 96);
});
test('Tiefgarage: nur grosse, nahe und noch nicht erwähnte', () => {
  const gross = f(quadrat(5, 0, 20));
  gleich.deepEqual(saetze({ 'u-tief': [gross] }), [
    'Grosses unterirdisches Gebäude (rund 400 m²), möglicherweise Tiefgarage'
  ]);
  gleich.deepEqual(saetze({ 'u-tief': [f(quadrat(5, 0, 10)), f(quadrat(50, 0, 40))] }), []);
  gleich.deepEqual(saetze({ 'u-tief': [gross] }, { infos: 'Zufahrt Tiefgarage von Norden' }), []);
});
test('Hochwasser nennt die grösste Tiefe beim Gebäude', () => {
  const t = (n, txt, x = 0) => f(quadrat(x, 0, 5), { tiefe_100: n, tiefe_100_txt: txt, gewaessername: 'Limmat' });
  gleich.deepEqual(saetze({ 'u-hoch': [t(1, '< 0.25 m'), t(2, '0.25 - 0.50 m', 2), t(7, '>= 2.00 m', 40)] }), [
    'Hochwassergefahr (Limmat): beim Gebäude 0.25 bis 0.50 m Wasser bei einem Ereignis, wie es alle 100 Jahre vorkommt'
  ]);
  gleich.match(saetze({ 'u-hoch': [t(7, '>= 2.00 m')] })[0], /2\.00 m und mehr Wasser/);
  gleich.match(saetze({ 'u-hoch': [t(1, '< 0.25 m')] })[0], /weniger als 0\.25 m Wasser/);
  gleich.match(saetze({ 'u-hoch': [t(8, 'Einwirkung vorhanden')] })[0], /Wasser möglich/);
});
test('Starkregen zählt erst ab 25 cm', () => {
  const r = (n, txt) => f(quadrat(8, 0, 5), { waterlevel_code: n, waterlevel_txt: txt });
  gleich.deepEqual(saetze({ 'u-regen': [r(2, '0.1 - 0.25 m'), r(99, 'Gewässer')] }), []);
  gleich.match(
    saetze({ 'u-regen': [r(3, '0.25 - 0.5 m'), r(4, '0.5 - 1.0 m')] })[0],
    /beim Gebäude 0\.5 bis 1\.0 m Wasser/
  );
});
test('Leitungen mit Abstand, Denkmalschutz nur am selben Gebäude, Altlast mit Art', () => {
  const linie = (y, p) => f({ type: 'LineString', coordinates: [[-50, y], [50, y]] }, p); // prettier-ignore
  gleich.deepEqual(
    saetze({
      'u-gas': [linie(22, { art: 'Gas', betreiber: 'Muster AG' }), linie(80, { art: 'Gas' })],
      'u-strom': [
        linie(3, { betriebsstatus: 'ausserBetrieb' }),
        linie(-31, { leitung_typ: 'Kabelleitung', spannung1: 110, eigentuemer1: 'Netz AG' })
      ],
      'u-denkmal': [
        f({ type: 'Point', coordinates: [1, 1] }, { egid: 9, objekt: 'Nachbar' }),
        f({ type: 'Point', coordinates: [5, 5] }, { egid: 1, objekt: 'Mühle', einstufung: 'kantonal' })
      ],
      'u-altlast': [f(quadrat(-5, -5, 10), { katasternummer: '0245/I.0001-000' })]
    }),
    [
      'Gas-Transportleitung (Muster AG) rund 20 m neben dem Gebäude',
      'Hochspannungskabel im Boden 110 kV (Netz AG) rund 30 m neben dem Gebäude',
      'Denkmalschutz (kantonale Bedeutung): Mühle',
      'Belasteter Standort (Betriebsstandort), Kataster Nr. 0245/I.0001-000'
    ]
  );
});
test('Übernehmen ergänzt die Hinweise, später wird nur diese Zeile ersetzt, Verworfenes bleibt weg', () => {
  const p = { hinweise: 'Hund im Hof', bausteine: ['sofort'], pv: 'Nein' },
    g = { haeuser: [], fehlt: [] },
    lauf = (betreiber, wahl) => {
      const l = finde({ 'u-gas': [f({ type: 'Point', coordinates: [20, 0] }, { art: 'Gas', betreiber })] }, p);
      for (const z of l) z.wahl = wahl;
      return [l, gwrEntscheiden(p, l, g)];
    };
  gleich.equal(lauf('A', 'ja')[1].druck, 1);
  gleich.equal(p.hinweise, 'Hund im Hof\nGas-Transportleitung (A) rund 20 m neben dem Gebäude');
  gleich.deepEqual(p.bausteine, ['sofort', 'hinweise']);
  gleich.deepEqual(lauf('A', '')[0], []);
  gleich.equal(lauf('B', 'ja')[0][0].ist, 'Gas-Transportleitung (A) rund 20 m neben dem Gebäude');
  gleich.equal(p.hinweise, 'Hund im Hof\nGas-Transportleitung (B) rund 20 m neben dem Gebäude');
  gleich.equal(lauf('C', 'nein')[1].druck, 0);
  gleich.equal(lauf('C', '')[0][0].verworfen, true);
  gleich.equal(lauf('D', '')[0][0].verworfen, false);
});
test('Hydranten: neu, entfernt, versetzt, andere Nummer', () => {
  const m = 1 / 111195,
    alt = [[8, 47, '1'], [8, 47 + 100 * m, '2'], [8, 47 + 200 * m, '3'], [8, 47 + 300 * m, '4']], // prettier-ignore
    neu = [[8, 47 + 0.5 * m, '1'], [8, 47 + 130 * m, '2'], [8, 47 + 200 * m, '33'], [8, 47 + 900 * m, '5']]; // prettier-ignore
  gleich.equal(hydrantenText(hydrantenVergleichen(alt, alt)), '');
  gleich.equal(
    hydrantenText(hydrantenVergleichen(alt, neu)),
    '1 neu (Nr. 5), 1 entfernt (Nr. 4), 1 versetzt (Nr. 2), 1 mit anderer Nummer (Nr. 33)'
  );
  // ohne Nummern zählt nur die Lage
  gleich.equal(hydrantenText(hydrantenVergleichen([[8, 47]], [[8, 47 + 50 * m]])), '1 neu, 1 entfernt');
});
test('Leitungen: Lage und Angaben, neu vergebene Kennungen zählen nicht', () => {
  const o = (i, w) => ({ t: 'l', c: [[i, 0], [i, 10]], b: [i, 0, i, 10], w }), // prettier-ignore
    alt = Array.from({ length: 10 }, (_, i) => o(i, { id: i, dn: 100 })),
    gleiche = alt.map((x, i) => o(i + 0.01, { id: 500 + i, dn: 100 }));
  gleich.equal(leitungenText(leitungenVergleichen(alt, gleiche)), '');
  const neu = [...gleiche.slice(1), o(50, { id: 9, dn: 200 })];
  neu[0].w.dn = 150;
  const r = leitungenVergleichen(alt, neu);
  gleich.equal(leitungenText(r), '1 neu, 1 entfernt, 1 mit anderen Angaben');
  // Dasselbe Ergebnis trägt dasselbe Kennzeichen, ein anderes nicht
  gleich.equal(kennzeichen(r), kennzeichen(leitungenVergleichen(alt, neu.toReversed())));
  gleich.notEqual(kennzeichen(r), kennzeichen(leitungenVergleichen(alt, gleiche.slice(2))));
});
