'use strict';
// Startet Plan118 mit eigenem Datenverzeichnis. Karten und Adressen kommen aus einem Nachbau, damit die Tests ohne Internet laufen.
const gleich = require('node:assert/strict'),
  { _electron } = require('playwright-core'),
  fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path');
const KACHEL = require('../kachel-nachbau');
const WURZEL = path.join(__dirname, '..', '..');
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==';
const ADRESSE = { label: 'Schulstrasse 13 <b>8953 Dietikon</b>', lat: 47.4055, lon: 8.4022, featureId: '1' };
// Heisst «Plan118», damit «Arbeitsordner» und «Veröffentlicht» direkt darin entstehen
exports.ordner = name => {
  const o = path.join(fs.mkdtempSync(path.join(os.tmpdir(), `plan118-${name}-`)), 'Plan118');
  fs.mkdirSync(o);
  return o;
};
exports.start = async ({
  daten = exports.ordner('daten'),
  ordner = [],
  google,
  zugang,
  eingebaut,
  vorgaben,
  schliessen,
  lizenz,
  schluesselbund, // nachgebildet: Anmeldung und Schlüssel überstehen den Neustart
  echt = false,
  fein = echt // Karten in voller Druckauflösung, ohne Grafikkarte sehr langsam
} = {}) => {
  const arg = [
    WURZEL,
    // Sonst zeichnen verdeckte Fenster nur einmal pro Sekunde
    '--disable-backgrounding-occluded-windows',
    '--disable-features=CalculateNativeWinOcclusion',
    ...(process.platform === 'linux' && process.getuid() === 0 ? ['--no-sandbox'] : []),
    ...(process.platform === 'linux' ? ['--password-store=basic', '--enable-unsafe-swiftshader'] : [])
  ];
  if (echt && process.env.HTTPS_PROXY)
    arg.push('--proxy-server=' + process.env.HTTPS_PROXY, '--proxy-bypass-list=127.0.0.1');
  const app = await _electron.launch({
    args: arg,
    env: {
      ...process.env,
      PLAN118_TEST: JSON.stringify({
        daten,
        ordner,
        google,
        zugang,
        eingebaut,
        vorgaben,
        schliessen,
        lizenz,
        schluesselbund
      })
    }
  });
  const fehler = [];
  if (!echt)
    await app.evaluate(
      ({ session }, { png, adresse, kachel }) => {
        const antwort = q => {
          const u = new URL(q.url),
            kopf = { 'access-control-allow-origin': '*' },
            json = o => Response.json(o, { headers: kopf });
          if (u.pathname.endsWith('SearchServer')) {
            if (u.searchParams.get('origins') !== 'zipcode') return json({ results: [{ attrs: adresse }] });
            return json({
              results:
                u.searchParams.get('searchText') === '8953'
                  ? [
                      {
                        attrs: {
                          label: '<b>8953 - Dietikon</b>',
                          geom_st_box2d: 'BOX(2669737 1247547,2675125 1253450)'
                        }
                      }
                    ]
                  : []
            });
          }
          if (/ortschaftenverzeichnis/.test(u.searchParams.get('layer')))
            return json({
              results: [
                { attributes: { plz: 8962, langtext: 'Bergdietikon' } },
                { attributes: { plz: 8953, langtext: 'Dietikon' } }
              ]
            });
          if (/swissboundaries/.test(u.searchParams.get('layers')))
            return json({
              results: [
                {
                  properties: { gemname: 'Dietikon' },
                  geometry: {
                    type: 'Polygon',
                    coordinates: [
                      [
                        [2669737, 1247547],
                        [2672730, 1247547],
                        [2672730, 1253450],
                        [2669737, 1253450],
                        [2669737, 1247547]
                      ]
                    ]
                  }
                }
              ]
            });
          if (u.searchParams.get('searchField') === 'egid')
            return json({
              results:
                u.searchParams.get('searchText') === '77'
                  ? [
                      {
                        attributes: {
                          sub_category_de: 'Photovoltaik',
                          total_power: '12.81 kW',
                          beginning_of_operation: '10.12.2013'
                        }
                      }
                    ]
                  : []
            });
          // Amtliche Vermessung: ein Haus von 20 m und darunter eine grössere Tiefgarage
          if (u.hostname === 'maps.zh.ch') {
            const ebene = u.searchParams.get('TYPENAMES');
            // «Hochwasser»: eine kleine Gemeinde, quer hindurch ein Bach, der ab HQ30 über die Ufer tritt
            const kasten = (properties, x0, y0, x1, y1) => ({
              properties: { geodb_oid: properties.nr || 1, ...properties },
              geometry: {
                type: 'Polygon',
                coordinates: [
                  [
                    [x0, y0],
                    [x1, y0],
                    [x1, y1],
                    [x0, y1],
                    [x0, y0]
                  ]
                ]
              }
            });
            if (/gemeinden_f/.test(ebene)) {
              if (!/<Literal>Dietikon</.test(u.searchParams.get('FILTER'))) return json({ features: [] });
              const f = kasten({ name: 'Dietikon', bfsnr: 243 }, 2671500, 1250600, 2672500, 1251400);
              // Mittendrin ein Kloster, das zu einer anderen Gemeinde gehört
              f.geometry.coordinates.push(kasten({}, 2671620, 1250960, 2671680, 1251040).geometry.coordinates[0]);
              return json({ features: [f] });
            }
            if (/fliesstiefen/.test(ebene))
              return json({ features: [kasten({ waterlevel_code: 4 }, 2672200, 1251200, 2672260, 1251260)] });
            const hq = /hw_ik(\d+)_f/.exec(ebene)?.[1];
            if (hq)
              return json({
                features: [
                  kasten(
                    { nr: 1, ['tiefe_' + hq]: { 30: 2, 100: 4, 300: 5, 1000: 7 }[hq] },
                    2671700,
                    1250950,
                    2672300,
                    1251050
                  ),
                  // Ausserhalb des untersuchten Gebiets kennt der Kanton nur die Fläche
                  ...(hq === '1000' ? [kasten({ nr: 2, tiefe_1000: 8 }, 2671640, 1250980, 2671660, 1251020)] : [])
                ]
              });
            if (/schwachstellen_p/.test(ebene))
              return json({
                features: [
                  {
                    properties: { jaehrlichkeit_txt: 'HQ30', szenarium_txt: 'verklaust' },
                    geometry: { type: 'Point', coordinates: [2671800, 1251000] }
                  }
                ]
              });
            if (/fliessgewaesser_l/.test(ebene))
              return json({
                features: [
                  {
                    properties: { gewaessername: 'Dorfbach', offen_eingedolt_txt: 'offen' },
                    geometry: {
                      type: 'LineString',
                      coordinates: [
                        [2671500, 1251000],
                        [2672500, 1251000]
                      ]
                    }
                  }
                ]
              });
            if (/fliessricht/.test(ebene))
              return json({
                features: [
                  { properties: { dir: 90, score: 1 }, geometry: { type: 'Point', coordinates: [2671900, 1251001] } }
                ]
              });
            if (
              /schwachstellen_l|statistiken_ha|stromanlagen|haltestellen|denkmalschutz|grundwasserfassungen|isz_objekte|kbs_f/.test(
                ebene
              )
            )
              return json({ features: [] });
            if (/lokalisationsname/.test(ebene))
              return json({
                features: [
                  {
                    properties: { lokalisationsname: 'Schulstrasse', ori: 0 },
                    geometry: { type: 'Point', coordinates: [2672000, 1251030] }
                  }
                ]
              });
            // Hausnummer im Haus, eine Mauer daneben und eine Achse, deren Strasse keine amtliche Namensstelle hat
            const [ost, nord] = [2672000, 1251000],
              punkt = (properties, x, y) => ({
                properties: { ori: 0, hali: 1, vali: 2, ...properties },
                geometry: { type: 'Point', coordinates: [ost + x, nord + y] }
              }),
              linie = (properties, ...k) => ({
                properties,
                geometry: { type: 'LineString', coordinates: k.map(([x, y]) => [ost + x, nord + y]) }
              });
            // Der Dienst ist beim ersten Mal überlastet
            if (/hausnummer/.test(ebene) && !globalThis.avGefragt) {
              globalThis.avGefragt = true;
              return new Response('', { status: 502, headers: kopf });
            }
            if (/hausnummer/.test(ebene))
              return json({ features: [punkt({ objectid: 7, typ: 'Nummer', beschriftung: '13' }, 5, 5)] });
            if (/bodenbedeckung_pos/.test(ebene))
              return json({
                features: [
                  punkt({ typ: 'Nummer (GVZ)', beschriftung: '777' }, 0, 0),
                  punkt({ typ: 'Name (Obj)', beschriftung: 'Turnhalle' }, 0, -5)
                ]
              });
            if (/strassenachsen/.test(ebene))
              return json({ features: [linie({ text: 'Bachweg' }, [-50, -30], [50, -30])] });
            if (/einzelobjekte_l/.test(ebene))
              return json({ features: [linie({ art: 'Mauer' }, [-45, -20], [-45, 20])] });
            if (/bodenbedeckung_proj|einzelobjekte_fpos|nomenklatur/.test(ebene)) return json({ features: [] });
            const unter = /einzelobjekte/.test(ebene),
              r = unter ? 40 : 10,
              [e, n] = [2672000, 1251000];
            return json({
              features: [
                {
                  properties: {
                    objid: '1',
                    art: unter ? 'unterirdisches Gebäude' : 'Gebäude',
                    artzh: unter ? 'Unterirdisches Gebäude' : 'Gebäude Wohnen'
                  },
                  geometry: {
                    type: 'Polygon',
                    coordinates: [
                      [
                        [e - r, n - r],
                        [e + r, n - r],
                        [e + r, n + r],
                        [e - r, n + r],
                        [e - r, n - r]
                      ]
                    ]
                  }
                }
              ]
            });
          }
          // Strassenverzeichnis: eine Strasse genau dort, wo gesucht wird
          if (/amtliches-strassenverzeichnis/.test(u.search)) {
            const g = u.searchParams.get('geometry').split(',').map(Number),
              [e, n] = [(g[0] + g[2]) / 2, (g[1] + g[3]) / 2];
            return json({
              results: [
                {
                  properties: { stn_label: 'Schulstrasse' },
                  geometry: {
                    type: 'GeometryCollection',
                    geometries: [
                      {
                        type: 'MultiLineString',
                        coordinates: [
                          [
                            [e - 300, n - 80],
                            [e, n],
                            [e + 300, n + 40]
                          ]
                        ]
                      }
                    ]
                  }
                }
              ]
            });
          }
          // Gewässernetz: ein Bach quer durch die Karte, in zwei Teilen, 120 m nördlich ein zweiter
          if (/gewaessernetz/.test(u.search)) {
            const teil = (x, y, n = 1250500, gwl_nr = 'CH1', name = 'Dorfbach') => ({
              id: x,
              properties: { gwl_nr, name },
              geometry: {
                type: 'MultiLineString',
                coordinates: [
                  [
                    [x, n],
                    [y, n]
                  ]
                ]
              }
            });
            return json({
              results: [
                teil(2671000, 2672400),
                teil(2672400, 2674000),
                teil(2671000, 2674000, 1250620, 'CH2', 'Mühlebach')
              ].filter(f => [null, f.properties.gwl_nr].includes(u.searchParams.get('searchText')))
            });
          }
          // Gebäuderegister in einem Rechteck: zwei Häuser in dessen Mitte
          if (u.searchParams.get('geometryType') === 'esriGeometryEnvelope' && /gebaeude_wohn/.test(u.search)) {
            const g = u.searchParams.get('geometry').split(',').map(Number);
            return json({
              results: ['6', '12'].map((deinr, i) => ({
                geometry: { type: 'Point', coordinates: [(g[0] + g[2]) / 2 + i * 8, (g[1] + g[3]) / 2 + 9] },
                properties: {
                  strname: ['Schulstrasse'],
                  deinr,
                  dplz4: 8953,
                  dplzname: 'Dietikon',
                  // Für «Hochwasser»: ein Schulhaus am Bach
                  ...(i
                    ? {}
                    : { ggdenr: 243, gklas: 1263, gkode: 2672050, gkodn: 1251010, strname_deinr: 'Schulstrasse 6' })
                }
              }))
            });
          }
          if (/base\.vt\/.*\.pbf$/.test(u.pathname) && u.hostname === 'vectortiles.geo.admin.ch')
            return new Response(Buffer.from(kachel, 'base64'), { headers: kopf });
          if (/kulturgueter/.test(u.search))
            return json({
              results: [
                {
                  attributes: { beschreibung: 'Kloster Au (Hof 1-9)', kgs_kategorie: 'A.A', x: 2671650, y: 1251000 }
                }
              ]
            });
          if (u.hostname === 'api3.geo.admin.ch') return json({ results: [] });
          if (u.pathname.endsWith('style.json'))
            return json({
              version: 8,
              sources: {},
              layers: [{ id: 'h', type: 'background', paint: { 'background-color': '#dfe8d8' } }]
            });
          return new Response(Buffer.from(png, 'base64'), { headers: { ...kopf, 'content-type': 'image/png' } });
        };
        // Die zweite Sitzung ist der Browser, in dem online.js die Seite öffnet
        for (const x of [session.defaultSession, session.fromPartition('handy')]) x.protocol.handle('https', antwort);
      },
      { png: PNG, adresse: ADRESSE, kachel: KACHEL.toString('base64') }
    );
  const s = await app.firstWindow();
  if (!fein) {
    const grob = r => r.evaluate(() => (globalThis.testFein = 1)).catch(() => {});
    s.on('framenavigated', grob);
    await Promise.all(s.frames().map(grob));
  }
  s.setDefaultTimeout(60000);
  await s.setViewportSize({ width: 1600, height: 1000 }); // überall gleich gross, auch auf kleinen Bildschirmen
  s.on('pageerror', e => fehler.push(String(e.stack || e)));
  s.on('console', m => {
    if (m.type() === 'error') fehler.push(m.text() + ' ' + (m.location().url || ''));
  });
  const rahmen = () => s.frames().find(f => f.url().includes('/einsatzplan/'));
  return {
    app,
    s,
    daten,
    fehler,
    rahmen,
    t: s.frameLocator('#w-einsatzplan'),
    f: s.frameLocator('#w-feuerwehrplan'),
    fpRahmen: () => s.frames().find(f => f.url().includes('/feuerwehrplan/')),
    k: s.frameLocator('#w-einsatzkonzept'),
    w: s.frameLocator('#w-waldkarten'),
    hw: s.frameLocator('#w-hochwasser'),
    hwRahmen: () => s.frames().find(f => f.url().includes('/hochwasser/')),
    ei: s.frameLocator('#w-einsatzinfo'),
    eiRahmen: () => s.frames().find(f => f.url().includes('/einsatzinfo/')),
    wkRahmen: () => s.frames().find(f => f.url().includes('/waldkarten/')),
    ekRahmen: () => s.frames().find(f => f.url().includes('/einsatzkonzept/'))
  };
};
// Ortschaft und Kennwort, die letzten Schritte der Einrichtung
exports.abschliessen = async (s, schutz = false) => {
  await s.getByLabel('Ortschaft 1', { exact: true }).fill('8953 Dietikon');
  await s.getByRole('button', { name: 'Weiter' }).click();
  await s.getByLabel('Kennwort der Organisation').waitFor();
  await s.getByRole('button', { name: 'Fertigstellen' }).click();
  await s.getByRole('button', { name: 'Plan118 öffnen' }).waitFor();
  // Die meisten Reihen starten mehrmals und greifen direkt auf die Dateien zu. Das Kennwort prüft «zugang».
  if (!schutz)
    await s.evaluate(async () => {
      const ort = ['arbeit', ['einstellungen.json']],
        e = JSON.parse(new TextDecoder().decode((await plan118.auftrag('lesen', ...ort)).wert.inhalt));
      delete e.schutz;
      await plan118.auftrag('schreiben', ...ort, new TextEncoder().encode(JSON.stringify(e, null, 2)));
    });
};
// Richtet eine erfundene Feuerwehr ein
exports.einrichten = async (
  { s },
  { art = 'Ordner', name = 'Feuerwehr Musterwil', person = 'Anna', schutz = false } = {}
) => {
  const los = s.getByRole('button', { name: 'Ja, neu einrichten' });
  // Ganz selten blieb das erste Fenster leer. Der Fehler soll dann zeigen, woran es lag.
  await los.waitFor().catch(async e => {
    const stand = s.evaluate(() => [
      location.href,
      document.readyState,
      document.body?.innerText.slice(0, 200),
      performance.getEntriesByType('resource').map(r => `${r.name} ${r.responseStatus} ${Math.round(r.duration)}`)
    ]);
    // Neuer Fehler: Den Text eines vorhandenen zeigt die Ausgabe nicht, sie nimmt e.stack
    throw new Error(
      e.message +
        '\nFenster: ' +
        JSON.stringify(await Promise.race([stand, new Promise(r => setTimeout(r, 5000, 'antwortet nicht'))]))
    );
  });
  await los.click();
  await s.getByLabel('Name').first().fill(name);
  await s.getByRole('button', { name: 'Weiter' }).click();
  await s.getByRole('button', { name: art, exact: false }).first().click();
  await s.getByRole('button', { name: 'Ordner wählen' }).click();
  await s.getByText(/^Darin entsteh/).waitFor();
  await s.getByRole('button', { name: 'Weiter' }).click();
  await exports.abschliessen(s, schutz);
  await s.getByLabel('Dein Name').fill(person);
  await s.getByRole('button', { name: 'Plan118 öffnen' }).click();
  await s.getByRole('heading', { name: 'Zuletzt bearbeitet' }).waitFor();
};
exports.mitmachen = async ({ s }, person) => {
  await s.getByRole('button', { name: 'Nein, meine Feuerwehr' }).click();
  await s.getByRole('button', { name: 'Ordner Netzlaufwerk' }).click();
  await s.getByRole('button', { name: 'Ordner wählen' }).click();
  await s.getByRole('button', { name: 'Weiter' }).click();
  await s.getByLabel('Dein Name').fill(person);
  await s.getByRole('button', { name: 'Plan118 öffnen' }).click();
  await s.getByRole('heading', { name: 'Zuletzt bearbeitet' }).waitFor();
};
// Öffnet einen Teil der Einstellungen über die Übersicht
exports.einstellung = async (s, name) => {
  await s.locator('#nav').getByRole('button', { name: 'Einstellungen' }).click();
  await s.locator('#e-inhalt').getByRole('button', { name, exact: true }).click();
  await s.locator('#e-titel').getByRole('heading', { name, exact: true }).waitFor();
};
// Beantwortet die Frage nach dem Speicherort ohne Fenster. Ohne Pfad: Abbrechen.
exports.speicherort = (app, pfad) =>
  app.evaluate(({ dialog }, p) => {
    dialog.showSaveDialog = async () => ({ canceled: !p, filePath: p || '' });
  }, pfad);
// Wo die Karte im Karteneditor des Einsatzkonzepts auf dem Bildschirm liegt
exports.blatt = async k => {
  const b = await k.locator('#ke-c').boundingBox(),
    s = await k.locator('#ke-c').evaluate(() => {
      const q = keSeite();
      return [q.x, q.y, q.w, q.h].map(n => n / devicePixelRatio);
    });
  return { x: b.x + s[0], y: b.y + s[1], width: s[2], height: s[3] };
};
exports.neuerPlan = async ({ s, t }, name) => {
  await s.getByRole('button', { name: 'Startseite' }).click();
  // Ist noch ein Plan offen, geht der zuerst zu: warten, bis wirklich der neue da ist
  const knopf = s.getByRole('button', { name: 'Neuer Einsatzplan' });
  await knopf.click({ trial: true });
  const r = s.frames().find(f => f.url().includes('/einsatzplan/'));
  await r.evaluate(() => (window.vorher = doc));
  await knopf.click();
  await r.waitForFunction(() => doc && doc !== window.vorher);
  await t.locator('#adresse').fill('Schulstrasse 13');
  await t.locator('#treffer button').first().click();
  await t.locator('#nr-stand').getByText('Reserviert').waitFor();
  await t.locator('[name=name]').fill(name);
  return t.locator('[name=nr]').inputValue();
};
// Wartet, bis der offene Plan von selbst gespeichert ist
// Oben rechts steht in jedem Editor dasselbe am selben Ort
exports.kopfEnde = async t => {
  const [knoepfe, rechts, oben] = await t.locator('.kopf-ende:visible').evaluate(e => {
    const r = e.lastElementChild.getBoundingClientRect();
    return [
      [...e.children].slice(-2).map(b => b.textContent),
      Math.round(innerWidth - r.right),
      Math.round(r.top - e.parentElement.getBoundingClientRect().top)
    ];
  });
  gleich.deepEqual({ knoepfe, rechts, oben }, { knoepfe: ['PDF ansehen', 'Veröffentlichen'], rechts: 20, oben: 12 });
};
// Ein Eintrag im Menü «Mehr» über der Liste
exports.mehr = async (t, id) => {
  await t.locator('#b-export').click();
  await t.locator('#' + id).click();
};
exports.piktogramm = async (t, name) => {
  await t.locator('.marke-wahl summary').click();
  await t.locator('.marke-raster').scrollIntoViewIfNeeded();
  await exports.bild(t.owner?.().page() || t.page(), 'marke-raster');
  await t.locator('.marke-raster').getByRole('button', { name, exact: true }).click();
};
exports.gespeichert = t =>
  t
    .locator('#sicher')
    .getByText(/^Gespeichert um/)
    .waitFor();
// Wartet, bis f() stimmt. Für Dateien, die gleich nach der Anzeige geschrieben oder entfernt werden.
exports.bis = async (f, frist = 60000) => {
  for (let i = 0; i < frist / 50; i++) {
    if (await f()) return;
    await new Promise(r => setTimeout(r, 50));
  }
  throw new Error('Nicht eingetroffen: ' + f);
};
exports.meldung = async (t, muster) => {
  await t.locator('#meldung').getByText(muster).waitFor({ timeout: 60000 });
};
// Bildschirmfotos zum Anschauen, nur wenn PLAN118_BILDER einen Ordner nennt
exports.bild = async (s, name) => {
  if (process.env.PLAN118_BILDER)
    await s.screenshot({ path: path.join(process.env.PLAN118_BILDER, name + '.png') }).catch(() => {});
};
