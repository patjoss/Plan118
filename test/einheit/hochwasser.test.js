const test = require('node:test');
const assert = require('node:assert/strict');

const quadrat = (x, y, s) => [
  [x, y],
  [x + s, y],
  [x + s, y + s],
  [x, y + s],
  [x, y]
];

test('Wassertiefe unter einer Fläche und um einen Punkt', async () => {
  const { raster, zellen, tiefsteIn, tiefsteUm, packen, entpacken } = await import('../../src/hochwasser/geo.js');
  const R = raster([0, 0, 200, 200]),
    t = new Uint8Array(R.w * R.h);
  zellen(R, [quadrat(50, 50, 20)], i => (t[i] = 4));
  assert.equal(tiefsteIn(R, t, [quadrat(60, 60, 40)]), 4);
  assert.equal(tiefsteIn(R, t, [quadrat(120, 120, 20)]), 0);
  assert.equal(tiefsteUm(R, t, [60, 60], 1), 4);
  assert.equal(tiefsteUm(R, t, [80, 60], 6), 0);
  assert.deepEqual(entpacken(packen(t), t.length), t);
});

test('Vorschläge: nur was nass wird und in der Gemeinde liegt', async () => {
  const { raster, zellen } = await import('../../src/hochwasser/geo.js'),
    { auswerten } = await import('../../src/hochwasser/auswerten.js');
  const R = raster([0, 0, 1000, 1000]),
    tiefen = Object.fromEntries([30, 100, 300, 1000].map(q => [q, new Uint8Array(R.w * R.h)]));
  zellen(R, [quadrat(400, 400, 100)], i => (tiefen[300][i] = tiefen[1000][i] = 5));
  const regen = new Uint8Array(R.w * R.h);
  zellen(R, [quadrat(60, 60, 60), quadrat(560, 560, 60)], i => (regen[i] = 3));
  const schule = (x, y) => ({ gkode: x, gkodn: y, gklas: 1263, strname_deinr: `Schulstrasse ${x}` }),
    l = auswerten({
      R,
      tiefen,
      ohne: new Uint8Array(R.w * R.h),
      regen,
      grenze: [[quadrat(0, 0, 460)]],
      unter: [],
      tunnel: [],
      achsen: [],
      register: [schule(440, 440), schule(480, 480), schule(100, 100), { ...schule(450, 420), gstat: 1007 }],
      schwach: [{ p: [410, 410], ab: 'HQ100', verklaust: true, gewaesser: 'Dorfbach' }],
      orte: []
    });
  assert.deepEqual(l.map(v => [v.art, v.name]).sort(), [
    ['bach', 'Dorfbach'],
    ['haus', 'Schulstrasse 440'],
    ['regen', 'Schulstrasse 100']
  ]);
  assert.match(l.find(v => v.art === 'regen').text, /bei Starkregen 25 bis 50 cm Wasser$/);
});

test('Enklave, Fläche ohne Tiefe, Denkmal erst beim Extremhochwasser', async () => {
  const { raster, zellen } = await import('../../src/hochwasser/geo.js'),
    { auswerten } = await import('../../src/hochwasser/auswerten.js');
  const R = raster([0, 0, 1000, 1000]),
    leer = () => new Uint8Array(R.w * R.h),
    tiefen = Object.fromEntries([30, 100, 300, 1000].map(q => [q, leer()])),
    ohne = leer();
  zellen(R, [quadrat(400, 400, 60)], i => (ohne[i] = 1));
  zellen(R, [quadrat(700, 700, 60)], i => (tiefen[1000][i] = 3));
  zellen(R, [quadrat(100, 700, 60)], i => (tiefen[300][i] = tiefen[1000][i] = 2));
  const haus = (x, y, gbez) => ({
      gkode: x,
      gkodn: y,
      gbez,
      gklas: 1252,
      ggdename: 'Nachbarwil',
      strname_deinr: 'Hof'
    }),
    l = auswerten({
      R,
      tiefen,
      ohne,
      regen: leer(),
      // Das Loch von 400 bis 500 gehört einer anderen Gemeinde
      grenze: [[quadrat(0, 0, 900), quadrat(400, 400, 100)]],
      unter: [],
      tunnel: [],
      achsen: [],
      register: [haus(420, 420), haus(480, 480), haus(730, 730, 'Scheune')],
      schwach: [],
      orte: [
        { art: 'denkmal', name: 'Kloster', text: 'Kulturgut', p: [490, 490] },
        { art: 'denkmal', name: 'Mühle', text: 'Denkmalschutz', p: [800, 800], flaeche: [quadrat(740, 740, 70)] },
        { art: 'halt', name: 'Haltestelle', text: 'Bus', p: [730, 730] },
        { art: 'altlast', text: 'Schadstoffe', flaeche: [quadrat(140, 740, 80)] }
      ]
    });
  assert.deepEqual(l.map(v => [v.name, v.text, v.t[1000], v.t.ohne]).sort(), [
    ['Belasteter Standort', 'Schadstoffe', 2, undefined],
    ['Kloster', 'Kulturgut, 1 von 2 Gebäuden im oder am Wasser, Enklave Nachbarwil', 0, 1],
    ['Mühle', 'Denkmalschutz', 3, undefined]
  ]);
  const { stufe } = await import('../../src/hochwasser/stufen.js');
  assert.deepEqual(
    [stufe({ 1000: 0, ohne: 1 }, 1000)[0], stufe({ 300: 0, ohne: 1 }, 300)[0], stufe({ 1000: 3 }, 1000)[0]],
    ['nass, Tiefe offen', 'trocken', '0.5 bis 0.75 m']
  );
});

test('Alarme des Kantons als Auslöser, nur am passenden Gewässer und nur einmal', async () => {
  const { alarmeFuer, eingetragen, eintragen } = await import('../../src/hochwasser/alarme.js'),
    { neuerPlan } = await import('../../src/hochwasser/plan.js');
  assert.deepEqual(alarmeFuer([{ name: 'Dorfbach' }]), []);
  const d = neuerPlan('1', { name: 'Musterwil' }),
    [a] = alarmeFuer([{ name: 'Limmat' }, { name: 'Limmat' }]);
  assert.equal(eingetragen(d, a), false);
  eintragen(d, a);
  eintragen(d, a);
  assert.equal(eingetragen(d, a), true);
  assert.deepEqual(
    ['gelb', 'orange'].map(p => d.phasen[p].ausloeser.filter(t => /Limmattalalarm/.test(t))),
    [['Limmattalalarm, 350 m³/s'], ['Limmattalalarm, 450 m³/s']]
  );
});

test('Nummern, Bedarf und was noch fehlt', async () => {
  const p = await import('../../src/hochwasser/plan.js');
  const d = p.neuerPlan('1', { name: 'Musterwil' }),
    a = p.neuerAuftrag({ titel: 'A', was: 'x', material: '50 Sandsäcke\nMegafon', personal: 4 }),
    b = p.neuerAuftrag({ titel: 'B', was: 'x', material: '2 x Tauchpumpe\n10 Sandsäcke', phase: 'rot' });
  d.auftraege = [a, p.neuerAuftrag({ titel: 'K', was: 'x', zu: b.id }), b];
  d.bestand = { Sandsäcke: 55 };
  assert.deepEqual(Object.values(p.nummern(d)).sort(), ['1', '2', 'KDO-2']);
  assert.deepEqual(
    p.bedarf(d).map(m => [m.name, m.n, m.da]),
    [
      ['Megafon', 1, undefined],
      ['Sandsäcke', 60, 55],
      ['Tauchpumpe', 2, undefined]
    ]
  );
  assert.equal(p.personalJePhase(d).orange, 6);
  assert.deepEqual(p.fehlt(d), [
    'Es gibt Aufträge in Orange oder Rot, aber keinen Beobachtungsposten in Gelb',
    '1 Mittel reicht nicht'
  ]);
});

test('Bausteine: Vorgabe, Anpassung der Organisation, Auftrag daraus und zurück', async () => {
  const b = await import('../../src/hochwasser/bausteine.js'),
    { ZEICHEN } = await import('../../src/hochwasser/zeichen.js');
  for (const x of b.VORGABE) assert.ok(ZEICHEN[x.sym], x.id);
  const l = b.bausteine({
    hwBausteine: [
      { id: 'sperren', material: '1 Barriere' },
      { id: 'linienschutz', aus: true },
      { id: 'eigen-1', phase: 'rot', titel: 'Sirene {ort}' }
    ]
  });
  assert.equal(l.length, b.VORGABE.length);
  const strasse = { art: 'strasse', name: 'Bachweg', text: '', t: {} },
    erster = b.ersterBaustein(l, strasse);
  assert.deepEqual([erster.id, erster.material, b.kurz(erster)], ['sperren', '1 Barriere', 'Sperrung']);
  // Zu jeder Art gibt es in jeder Phase etwas Passendes
  for (const art of [
    'bach',
    'strasse',
    'unterfuehrung',
    'halt',
    'haus',
    'wohnen',
    'garage',
    'strom',
    'wasser',
    'denkmal',
    'altlast'
  ])
    for (const p of ['gelb', 'orange', 'rot']) assert.ok(b.empfohlen(l, p, [art])?.arten.includes(art), art + p);
  const a = b.auftragAus(erster, { name: 'Bachweg', p: [1, 2], gewaesser: 'Dorfbach' });
  assert.deepEqual(
    [a.titel, a.quelle, a.zeichen[0].sym, a.arten],
    ['Sperrung Bachweg', 'Dorfbach', 'strasse-sperren', undefined]
  );
  assert.equal(b.bausteinAus(a).titel, 'Sperrung {ort}');
});

test('Übungen: gemessene Zeit vor Schätzung, nie Geübtes zuerst', async () => {
  const { aufbauzeit, neueAusbildung, sandsaecke, uebungsplan } = await import('../../src/hochwasser/ausbildung.js');
  const a = { dauer: '40', uebungen: [] };
  assert.deepEqual(aufbauzeit(a), { min: 40, am: '' });
  a.uebungen = [
    { datum: '2026-05-01', dauer: '55' },
    { datum: '2027-03-01', dauer: '30' },
    { datum: '2027-04-01', dauer: '' }
  ];
  assert.deepEqual(aufbauzeit(a), { min: 30, am: '2027-03-01' });
  assert.equal(aufbauzeit({}), null);
  // Die beiden Beispiele aus dem Handbuch des BABS
  assert.equal(sandsaecke({ hoehe: 0.5, laenge: 100, material: '10 Sandsäcke' }), 3500);
  assert.equal(sandsaecke({ hoehe: 1, laenge: 100, material: 'Sandsäcke' }), 14000);
  assert.equal(sandsaecke({ hoehe: 2, laenge: 100, material: 'Sandsäcke' }), 0);
  assert.equal(sandsaecke({ hoehe: 0.5, laenge: 100, material: 'Dammbalken' }), 0);
  const d = {
      ausbildung: { ...neueAusbildung(), proJahr: 2, geprueft: '2025-06-01' },
      auftraege: [
        { id: 'a', uebungen: [{ datum: '2026-05-01' }] },
        { id: 'b' },
        { id: 'k', zu: 'a' },
        { id: 'c', uebungen: [{ datum: '2025-05-01' }] }
      ]
    },
    l = uebungsplan(d, 2027);
  assert.deepEqual(
    l.map(z => z.auftraege.map(x => x.id).join('')),
    ['bc', 'ab', 'ca', 'bc']
  );
  assert.deepEqual(
    l.map(z => z.pruefung),
    [false, false, true, false]
  );
  assert.deepEqual(
    l.map(z => [z.stab, z.verbund]),
    [
      [false, false],
      [true, false],
      [false, false],
      [true, true]
    ]
  );
  // Weniger Aufträge als pro Jahr vorgesehen: keiner doppelt
  d.ausbildung.proJahr = 9;
  assert.equal(uebungsplan(d, 2027)[0].auftraege.length, 3);
});

test('Was fehlt: Hotspot ohne Antwort, niemand beobachtet', async () => {
  const { fehlt, neuerAuftrag, neuerPlan, neuesSchutzgut, ohneAntwort } = await import('../../src/hochwasser/plan.js');
  const d = neuerPlan('243', { name: 'Dietikon' }),
    s = neuesSchutzgut({ bewertung: 'hotspot' });
  d.schutz.push(s);
  assert.equal(ohneAntwort(d).length, 1);
  s.grund = 'Schützt sich selbst';
  assert.equal(ohneAntwort(d).length, 0);
  s.grund = '';
  d.auftraege.push(neuerAuftrag({ phase: 'rot', schutz: s.id }));
  assert.equal(ohneAntwort(d).length, 0);
  assert.ok(fehlt(d).some(t => /Beobachtungsposten/.test(t)));
  d.auftraege.push(neuerAuftrag({ phase: 'gelb' }));
  assert.ok(!fehlt(d).some(t => /Beobachtungsposten/.test(t)));
});
