'use strict';
const test = require('node:test'),
  gleich = require('node:assert/strict'),
  { gwrEintragen, gwrEntscheiden, gwrVergleichen } = require('../../src/einsatzplan/gwrvergleich.js');
const haus = (o = {}) => ({
    egid: '1',
    nrn: ['13'],
    status: 1004,
    klasse: 1122,
    geschosse: 4,
    wohnungen: 8,
    baujahr: 1966,
    energie: ['Heizöl'],
    ...o
  }),
  reg = (...h) => ({ haeuser: h, fehlt: [] }),
  plan = (o = {}) => ({ name: 'Wohnhaus', pv: 'Nein', erdgas: 'Nein', ...o }),
  // Ein Plan, der den heutigen Stand des Registers trägt
  abgeholt = (g = reg(haus()), o) => {
    const p = plan(o);
    gwrEintragen(p, g);
    return p;
  },
  kurz = l => l.map(z => [z.k, z.ist, z.soll, z.art, z.vorschlag]),
  offen = l => l.filter(z => !z.verworfen),
  entscheide = (p, g, wahl, pv) => {
    const l = gwrVergleichen(p, g, pv);
    for (const z of l) z.wahl = wahl[z.k] || '';
    return gwrEntscheiden(p, l, g, pv);
  };

test('Stimmt alles überein, gibt es nichts zu entscheiden', () => {
  gleich.deepEqual(gwrVergleichen(abgeholt(), reg(haus()), null), []);
});
test('Leeres wird ergänzt, Geändertes vorgeschlagen, von Hand Eingetragenes nur gezeigt', () => {
  const p = abgeholt();
  p.wohnungen = '9';
  p.heizung = '';
  delete p.gwr.werte.heizung;
  gleich.deepEqual(kurz(gwrVergleichen(p, reg(haus({ geschosse: 5 })), null)), [
    ['geschosse', '4', '5', 'geaendert', true],
    ['wohnungen', '9', '8', 'eigen', false],
    ['heizung', '', 'Heizöl', 'ergaenzt', true]
  ]);
});
test('Im Plan gelöschte Werte gelten als eigener Entscheid', () => {
  const p = abgeholt();
  p.baujahr = '';
  gleich.deepEqual(kurz(gwrVergleichen(p, reg(haus()), null)), [['baujahr', '', '1966', 'eigen', false]]);
});
test('Ausgeschriebene Geschosse zählen gleich viel wie die Zahl des Registers', () => {
  const art = t => gwrVergleichen(abgeholt(reg(haus()), { geschosse: t }), reg(haus()), null).length;
  gleich.equal(art('2 UG, EG, 3 OG'), 0);
  gleich.equal(art('EG, 2 OG, DG'), 0);
  gleich.equal(art('EG, 2 OG'), 1);
  gleich.equal(art('UG'), 1);
});
test('Verschwindet ein Wert aus dem Register, ist das nur ein Hinweis ohne Vorschlag', () => {
  gleich.deepEqual(kurz(gwrVergleichen(abgeholt(), reg(haus({ baujahr: null })), null)), [
    ['baujahr', '1966', '', 'geaendert', false]
  ]);
});
test('Verworfenes kommt erst wieder, wenn das Register etwas anderes meldet', () => {
  const p = abgeholt(),
    g = reg(haus({ geschosse: 5 }));
  gleich.deepEqual(entscheide(p, g, { geschosse: 'nein' }), { ja: 0, nein: 1, druck: 0, ueberholt: [] });
  gleich.equal(p.geschosse, '4');
  gleich.equal(offen(gwrVergleichen(p, g, null)).length, 0);
  gleich.equal(gwrVergleichen(p, g, null).length, 1);
  // Auch «Aus Gebäuderegister holen» im Plan lässt es stehen
  gwrEintragen(p, g);
  gleich.equal(p.geschosse, '4');
  gleich.equal(offen(gwrVergleichen(p, g, null)).length, 0);
  const [z] = offen(gwrVergleichen(p, reg(haus({ geschosse: 6 })), null));
  gleich.deepEqual([z.soll, z.art, z.info], ['6', 'eigen', 'Das Register meldete bisher «5».']);
});
test('Ein verworfenes leeres Feld füllt sich nicht von selbst wieder', () => {
  const p = plan(),
    g = reg(haus());
  entscheide(p, g, { baujahr: 'nein' });
  gwrEintragen(p, g);
  gleich.equal(p.baujahr || '', '');
  gleich.equal(p.geschosse, '4');
});
test('Was offen bleibt, kommt beim nächsten Mal genau gleich', () => {
  const p = abgeholt(),
    g = reg(haus({ geschosse: 5, baujahr: 1970 })),
    vorher = gwrVergleichen(p, g, null).find(z => z.k === 'baujahr');
  entscheide(p, g, { geschosse: 'ja' });
  gleich.equal(p.geschosse, '5');
  gleich.deepEqual(gwrVergleichen(p, g, null), [vorher]);
});
test('Inzwischen im Plan Geändertes bleibt stehen', () => {
  const p = abgeholt(),
    g = reg(haus({ geschosse: 5 })),
    l = gwrVergleichen(p, g, null);
  l[0].wahl = 'ja';
  p.geschosse = '7';
  gleich.deepEqual(gwrEntscheiden(p, l, g, null), { ja: 0, nein: 0, druck: 0, ueberholt: ['Geschosse'] });
  gleich.equal(p.geschosse, '7');
});
test('Der Name folgt der Nutzung nur, wenn ihn niemand selbst gesetzt hat', () => {
  const g = reg(haus({ klasse: 1220 }));
  for (const [name, danach] of [
    ['', 'Büro'],
    ['Villa Muster', 'Villa Muster']
  ]) {
    const p = abgeholt(reg(haus()), { name });
    entscheide(p, g, { nutzung: 'ja' });
    gleich.equal(p.name, danach);
    gleich.equal(p.nutzung, 'Büro');
  }
});
test('PV: «Nein» ändert sich nie ungefragt, eine andere Leistung wird vorgeschlagen', () => {
  const pv = { stand: '2027-01-01', kw: 12, anzahl: 1, seit: '2024' },
    p = abgeholt(),
    [z] = gwrVergleichen(p, reg(haus()), pv);
  gleich.deepEqual(kurz([z]), [['pv', 'Nein', 'Ja, 12 kW', 'eigen', false]]);
  gleich.equal(gwrVergleichen({ ...p, pv: 'unbekannt' }, reg(haus()), pv)[0].vorschlag, true);
  entscheide(p, reg(haus()), { pv: 'ja' }, pv);
  gleich.equal(p.pv, 'Ja');
  gleich.deepEqual(gwrVergleichen(p, reg(haus()), pv), []);
  gleich.deepEqual(kurz(gwrVergleichen(p, reg(haus()), { ...pv, kw: 30 })), [
    ['pv', 'Ja, 12 kW', 'Ja, 30 kW', 'geaendert', true]
  ]);
  // Fehlt der Eintrag oder die Antwort, heisst das nichts
  gleich.deepEqual(gwrVergleichen(p, reg(haus()), null), []);
  gleich.deepEqual(gwrVergleichen(p, reg(haus()), undefined), []);
});
test('Gasheizung bei «Erdgas Nein» fällt auf', () => {
  const g = reg(haus({ energie: ['Gas'] })),
    p = abgeholt(g);
  gleich.deepEqual(kurz(gwrVergleichen(p, g, null)), [['erdgas', 'Nein', 'Ja', 'eigen', false]]);
  entscheide(p, g, { erdgas: 'nein' });
  gleich.equal(offen(gwrVergleichen(p, g, null)).length, 0);
});
test('Ersatzneubau: Hinweis, nichts vorgeschlagen, als Auftrag notiert', () => {
  const p = abgeholt(),
    g = reg(haus({ egid: '2', status: 1003, geschosse: 6 })),
    l = gwrVergleichen(p, g, null);
  gleich.deepEqual(
    l.map(z => [z.k, z.vorschlag]),
    [
      ['geschosse', false],
      ['gebaeude', false]
    ]
  );
  gleich.match(l[1].soll, /neu im Register \(EGID 2\).*nicht mehr an dieser Adresse \(EGID 1\).*im Bau/);
  // Offen gelassen: Der Hinweis bleibt, auch wenn anderes entschieden ist
  entscheide(p, g, { geschosse: 'nein' });
  gleich.equal(offen(gwrVergleichen(p, g, null))[0].soll, l[1].soll);
  gleich.equal(entscheide(p, g, { gebaeude: 'ja' }).druck, 0);
  gleich.match(p.offen, /^Gebäuderegister: Nr\. 13 ist neu/);
  gleich.equal(offen(gwrVergleichen(p, g, null)).length, 0);
  // Ist das Haus fertig, gibt es nichts mehr zu melden
  gleich.equal(offen(gwrVergleichen(p, reg(haus({ egid: '2', geschosse: 6 })), null)).length, 0);
});
test('Fehlt eine Hausnummer, wird nichts vorgeschlagen', () => {
  const p = abgeholt(),
    l = gwrVergleichen(p, { haeuser: [haus({ geschosse: 5 })], fehlt: ['15'] }, null);
  gleich.ok(l.every(z => !z.vorschlag));
  gleich.match(l.at(-1).soll, /Nicht im Register gefunden: Nr\. 15/);
});
