'use strict';
// GWR-Abgleich über mehrere Einsatzpläne: vergleichen, entscheiden, speichern, Verworfenes merken
const gleich = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  h = require('./start');
module.exports = async schritt => {
  const o = h.ordner('gwr'),
    daten = h.ordner('gwr-daten'),
    arbeit = path.join(o, 'Arbeitsordner', 'daten'),
    datei = nr => path.join(arbeit, `EP_${nr}.json`),
    lies = nr => JSON.parse(fs.readFileSync(datei(nr), 'utf8'));
  let a = await h.start({ ordner: [o], daten });
  try {
    await h.einrichten(a);
    const nr = await h.neuerPlan(a, 'Schulhaus');
    await a.t.locator('#b-speichern').click();
    await h.meldung(a.t, /Veröffentlicht in Dietikon/);
    await a.app.close();
    // Ein Hydrant und eine Leitung, wie sie früher geholt wurden
    const wurzel = path.join(o, 'Arbeitsordner'),
      wurzelDatei = n => JSON.parse(fs.readFileSync(path.join(wurzel, n), 'utf8')),
      { lon, lat } = lies(nr).karte,
      einst = wurzelDatei('einstellungen.json');
    einst.dienste = [{ id: 'hy', name: 'Dietikon', url: 'https://hydranten.example/', layer: 'hydrant' }];
    einst.ebenen = [
      { id: 'lw', name: 'Wasserleitungen', art: 'wfs', url: 'https://leitungen.example/', layer: ['ltg'] }
    ];
    fs.writeFileSync(path.join(wurzel, 'einstellungen.json'), JSON.stringify(einst));
    fs.writeFileSync(
      path.join(wurzel, 'hydranten.json'),
      JSON.stringify({
        quellen: [
          { id: 'hy', art: 'wfs', name: 'Dietikon', stand: '2026-02-01', nrGesucht: true, punkte: [[lon, lat, '1']] }
        ]
      })
    );
    const ltg = (...l) =>
      JSON.stringify({
        type: 'FeatureCollection',
        features: l.map(x => ({
          type: 'Feature',
          properties: { dn: 150 },
          geometry: { type: 'LineString', coordinates: [[x, 1250000], [x, 1250100]] } // prettier-ignore
        }))
      });
    fs.writeFileSync(path.join(wurzel, 'kartenebene_lw.json'), ltg(2672000));
    const ep = lies(nr),
      gwr = { stand: '2026-10-01', egid: ['1'], fehlt: [], werte: { geschosse: '3', baujahr: '1966' } };
    // Der erste ist veröffentlicht und trägt alte Werte aus dem Register, der zweite eigene, der dritte liegt an einer unbekannten Adresse
    fs.writeFileSync(
      datei(nr),
      JSON.stringify({ ...ep, nutzung: 'Schule', geschosse: '3', baujahr: '1966', wohnungen: '', gwr })
    );
    for (const [n, dazu] of [
      ['8953-0002', { name: 'Werkhof', geschosse: '9', nutzung: 'Schule', baujahr: '1966', heizung: 'Heizöl' }],
      ['8953-0003', { name: 'Scheune', strasse: 'Feldweg 99' }]
    ]) {
      const p = { ...ep, uid: 'u' + n, nr: n, ...dazu };
      delete p.veroeffentlicht;
      delete p.gwr;
      fs.writeFileSync(datei(n), JSON.stringify(p));
    }
    a = await h.start({ ordner: [o], daten });
    const { s, t } = a;
    await s.getByRole('heading', { name: 'Zuletzt bearbeitet' }).waitFor();
    await s.locator('#nav').getByRole('button', { name: 'Einsatzpläne' }).click();
    await t.locator('#tab tr.plan').nth(2).waitFor();
    await a.rahmen().evaluate(
      ({ lon, lat, leitungen }) => {
        const alt = window.fetch;
        const punkt = (nr, lat) => ({
          type: 'Feature',
          properties: { nummer: nr },
          geometry: { type: 'Point', coordinates: [lon, lat] }
        });
        window.register = { egid: '1', gstat: 1004, gklas: 1263, gastw: 4, gbauj: 1966, genh1: 7530 };
        Object.assign(window.register, { gdekt: 'ZH', gkode: 2672000, gkodn: 1250000 });
        window.fetch = (u, ...r) => {
          u = String(u);
          if (/hydranten\.example/.test(u))
            return Promise.resolve(
              Response.json({ type: 'FeatureCollection', features: [punkt('1', lat), punkt('2', lat + 0.0003)] })
            );
          if (/leitungen\.example/.test(u))
            return Promise.resolve(new Response(/hits/.test(u) ? '<x numberMatched="2"/>' : leitungen));
          if (/maps\.zh\.ch/.test(u)) {
            const gas = /rohrleitungen/.test(u),
              features = [
                {
                  type: 'Feature',
                  properties: { art: 'Gas', betreiber: 'Muster AG' },
                  geometry: { type: 'Point', coordinates: [2672020, 1250000] }
                }
              ];
            // Ein Dienst fällt aus, der Rest geht trotzdem
            if (/altlast|al_kbs/.test(u)) return Promise.resolve(new Response('', { status: 404 }));
            return Promise.resolve(Response.json({ features: gas ? features : [] }));
          }
          if (/gebaeude_wohnungs_register\//.test(u))
            return Promise.resolve(Response.json({ feature: { attributes: window.register } }));
          if (/elektrizitaetsproduktionsanlagen/.test(u))
            return Promise.resolve(
              Response.json({
                results: [
                  {
                    attributes: {
                      sub_category_de: 'Photovoltaik',
                      total_power: '12 kW',
                      beginning_of_operation: '01.05.2024'
                    }
                  }
                ]
              })
            );
          return alt(u, ...r);
        };
      },
      { lon, lat, leitungen: ltg(2672000, 2672010) }
    );
    const d = t.locator('#d-gwr'),
      zeilen = () =>
        t
          .locator('#g-tab tr:not(.g-plan)')
          .evaluateAll(l =>
            l.map(z => [
              ...[...z.cells].slice(0, 3).map(c => c.firstChild.textContent),
              z.querySelector('[aria-pressed=true]')?.textContent || ''
            ])
          );

    await schritt('Themen wählen, die Auswahl bleibt gespeichert', async () => {
      await h.mehr(t, 'b-gwralle');
      await t.locator('#d-themen').waitFor();
      await h.bild(s, 'gwr-themen');
      gleich.equal(await t.locator('#t-themen input[value]:checked').count(), 17);
      await t.getByLabel('Gefahren und Hinweise: alle').uncheck();
      await t.getByLabel('Hydranten und Leitungen: alle').uncheck();
      await t.getByRole('checkbox', { name: 'Nutzung' }).uncheck();
      // Auch ohne Start bleibt es beim nächsten Mal so
      await t.locator('#t-nein').click();
      await h.bis(() => wurzelDatei('einstellungen.json').abgleich?.aus.length === 10);
      await h.mehr(t, 'b-gwralle');
      gleich.equal(await t.locator('#t-themen input[value]:checked').count(), 7);
      await t.getByRole('checkbox', { name: 'Nutzung' }).check();
    });
    await schritt('alle Pläne vergleichen, nichts ist schon geändert', async () => {
      await t.locator('#t-ja').click();
      await d.waitFor();
      await h.bild(s, 'gwr-abgleich');
      gleich.deepEqual(await zeilen(), [
        ['Geschosse', '3', '4', 'Übernehmen'],
        ['Heizung', '(leer)', 'Heizöl', 'Übernehmen'],
        ['PV-Anlage', 'Nein', 'Ja, 12 kW', ''],
        ['Geschosse', '9', '4', ''],
        ['PV-Anlage', 'Nein', 'Ja, 12 kW', '']
      ]);
      gleich.match(await t.locator('#g-text').textContent(), /^Abweichungen in 2 von 2 Plänen\./);
      await t.locator('#g-fehler-n').getByText('Nicht abgeglichen: 1').click();
      await t.locator('#g-fehler-l').getByText('8953-0003').waitFor();
      gleich.equal(lies(nr).geschosse, '3');
    });
    await schritt('nach Art eingrenzen und gemeinsam entscheiden', async () => {
      await t.locator('#g-arten').getByRole('button', { name: 'Von Hand abweichend (3)' }).click();
      gleich.equal((await zeilen()).length, 3);
      await t.locator('#g-allenein').click();
      await t.getByRole('button', { name: new RegExp(`^Übernehmen: PV-Anlage, .*${nr}`) }).click();
      gleich.equal(await t.locator('#g-stand').textContent(), '3 übernehmen, 2 verwerfen, 0 offen');
      await h.bild(s, 'gwr-entscheid');
      // Schliessen fragt nach, wenn schon etwas entschieden ist
      await t.locator('#g-nein').click();
      await t.locator('#f-nein').click();
      gleich.ok(await d.isVisible());
    });
    await schritt('speichern und den veröffentlichten Plan auswählen', async () => {
      await t.locator('#g-ja').click();
      await t
        .locator('#f-text')
        .getByText('3 Angaben übernommen, 2 verworfen. 1 veröffentlichter Plan zeigt noch die alten Angaben.')
        .waitFor();
      await t.locator('#f-ja').click();
      await t.locator('#serie-n').getByText('1 Plan gewählt').waitFor();
      const p = lies(nr),
        q = lies('8953-0002');
      gleich.deepEqual(
        [p.geschosse, p.heizung, p.pv, p.pvBund.kw, p.pdfOffen, p.revision],
        ['4', 'Heizöl', 'Ja', 12, true, ep.revision + 1]
      );
      // Nur Verworfenes: Auf dem Blatt ändert sich nichts
      gleich.deepEqual([q.geschosse, q.pv, q.pdfOffen], ['9', 'Nein', ep.pdfOffen]);
      gleich.deepEqual(q.gwr.verworfen, { geschosse: '4', pv: 'Ja, 12 kW' });
      await t.locator('#b-wahlweg').click();
    });
    await schritt('Verworfenes kommt nicht wieder, bis das Register sich ändert', async () => {
      await h.mehr(t, 'b-gwralle');
      await t.locator('#t-ja').click();
      await d.waitFor();
      gleich.deepEqual(await zeilen(), []);
      await t.locator('#g-alt').check();
      gleich.equal((await zeilen()).length, 2);
      await t.locator('#g-nein').click();
      await d.waitFor({ state: 'hidden' });
      await a.rahmen().evaluate(() => (window.register.gastw = 5));
      await t
        .locator('#tab')
        .getByLabel(/8953-0002 auswählen/)
        .check();
      await t.locator('#b-gwrserie').click();
      await t.locator('#t-ja').click();
      await d.waitFor();
      gleich.deepEqual(await zeilen(), [['Geschosse', '9', '5', '']]);
      await s.keyboard.press('Escape');
      await d.waitFor({ state: 'hidden' });
    });
    await schritt('offene Geodaten, Hydranten und Leitungen', async () => {
      await t.locator('#b-gwrserie').click();
      await t.getByLabel('Gebäuderegister und Solaranlagen: alle').uncheck();
      await t.getByLabel('Gefahren und Hinweise: alle').check();
      await t.getByLabel('Hydranten und Leitungen: alle').check();
      await t.locator('#t-ja').click();
      await d.waitFor();
      await h.bild(s, 'gwr-geodaten');
      const gas = 'Gas-Transportleitung (Muster AG) rund 20 m neben dem Gebäude';
      gleich.deepEqual(await zeilen(), [
        ['Hydranten', '1 Hydrant, Stand 01.02.2026', '2 Hydranten: 1 neu (Nr. 2)', 'Übernehmen'],
        ['Leitungen', '1 Objekt', '2 Objekte: 1 neu', 'Übernehmen'],
        ['Gas-Transportleitung', '(leer)', gas, '']
      ]);
      gleich.match(await t.locator('#g-tab').textContent(), /Betrifft 3 Pläne: .*Betrifft keinen Einsatzplan\./);
      gleich.match(await t.locator('#g-fehler-l').textContent(), /Belasteter Standort: Der Dienst .* antwortet nicht/);
      gleich.equal(wurzelDatei('hydranten.json').quellen[0].punkte.length, 1);
      await t.getByRole('button', { name: /^Übernehmen: Gas-Transportleitung/ }).click();
      await t.getByRole('button', { name: /^Verwerfen: Leitungen/ }).click();
      await t.locator('#g-ja').click();
      await h.meldung(t, /^2 Angaben übernommen, 1 verworfen\./);
      gleich.equal(wurzelDatei('hydranten.json').quellen[0].punkte.length, 2);
      gleich.equal(wurzelDatei('kartenebene_lw.json').features.length, 1);
      const q = lies('8953-0002');
      gleich.ok(q.hinweise.split('\n').includes(gas));
      // Das abgewählte Register bleibt offen
      gleich.equal(q.gwr.verworfen.geschosse, '4');
      gleich.equal(lies(nr).pdfOffen, true);
    });
    gleich.deepEqual(a.fehler, []);
  } finally {
    await a.app.close().catch(() => {});
  }
};
