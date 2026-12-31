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
  assert.deepEqual(p.fehlt(d), ['1 Mittel reicht nicht']);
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
    'denkmal'
  ])
    for (const p of ['gelb', 'orange', 'rot']) assert.ok(b.empfohlen(l, p, [art])?.arten.includes(art), art + p);
  const a = b.auftragAus(erster, { name: 'Bachweg', p: [1, 2], gewaesser: 'Dorfbach' });
  assert.deepEqual(
    [a.titel, a.quelle, a.zeichen[0].sym, a.arten],
    ['Sperrung Bachweg', 'Dorfbach', 'strasse-sperren', undefined]
  );
  assert.equal(b.bausteinAus(a).titel, 'Sperrung {ort}');
});
