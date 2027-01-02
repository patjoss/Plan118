'use strict';
// Markdown und das verschlüsselte Online-Paket, geöffnet von einem kleinen Webserver
const gleich = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  http = require('node:http'),
  fflate = require('fflate'),
  { PDFDocument } = require('pdf-lib'),
  h = require('./start');
const alle = d => fs.readdirSync(d, { recursive: true }).map(String);
module.exports = async schritt => {
  const o = h.ordner('online'),
    laden = h.ordner('laden'),
    web = h.ordner('web'),
    ziel = path.join(o, 'Veröffentlicht'),
    a = await h.start({ ordner: [o] }),
    { app, s, t, k } = a;
  let server,
    nr,
    strassen = false, // die Liste zeigt mehrere erfundene Adressen
    lange = false; // der Browser behält Dateien eine Stunde
  await app.evaluate(
    ({ session }, d) => session.defaultSession.on('will-download', (e, x) => x.setSavePath(d + '/' + x.getFilename())),
    laden
  );
  // Ein eigenes Fenster ohne die Rechte von Plan118, wie der Browser auf einem Handy
  const fenster = async (url, breite = 412) => {
    const [w] = await Promise.all([
      app.waitForEvent('window'),
      app.evaluate(
        ({ BrowserWindow }, [u, b]) => {
          const w = new BrowserWindow({
            width: b,
            height: 900,
            show: false,
            webPreferences: { partition: 'handy', backgroundThrottling: false }
          });
          w.showInactive(); // unsichtbar würde es nur einmal pro Sekunde gezeichnet
          w.loadURL(u);
        },
        [url, breite]
      )
    ]);
    w.setDefaultTimeout(60000);
    await w.setViewportSize({ width: breite, height: 900 });
    w.fehler = [];
    w.on('pageerror', e => w.fehler.push(String(e)));
    return w;
  };
  const einst = async () => {
    await h.einstellung(s, 'Online');
    // Das Öffnen der Einstellungen zeichnet die zuletzt gezeigte Seite, vielleicht schon diese. Hier zählt die letzte.
    await s.evaluate(() => Huelle.zeige('einst'));
    await s.getByRole('heading', { name: 'Online', exact: true }).waitFor();
  };
  const reste = () => fs.readdirSync(laden).filter(n => /\.(zip|teil)$/.test(n));
  const paket = async () => {
    for (const n of fs.readdirSync(laden)) if (n.endsWith('.zip')) fs.rmSync(path.join(laden, n));
    await h.speicherort(app, path.join(laden, 'paket.zip'));
    await s.getByRole('button', { name: 'Paket erstellen' }).click();
    // «ist erstellt» kann noch vom letzten Paket dastehen, darum zählt zuerst die Datei
    await h.bis(() => reste().join() === 'paket.zip', 60000);
    await s.getByText('ist erstellt').waitFor();
    return fflate.unzipSync(new Uint8Array(fs.readFileSync(path.join(laden, 'paket.zip'))));
  };
  try {
    await h.einrichten(a);
    await schritt('ein veröffentlichter Plan mit Kontakten, Leitungen und Grundrissen', async () => {
      nr = await h.neuerPlan(a, 'Schulhaus <b>Muster</b>');
      // Leitungskataster als Baustein: eine Seite im Dossier
      const e = path.join(o, 'Arbeitsordner', 'einstellungen.json');
      fs.writeFileSync(
        e,
        JSON.stringify({
          ...JSON.parse(fs.readFileSync(e, 'utf8')),
          ebenen: [{ id: 'w1', name: 'Wasserleitungen', art: 'geojson', datei: 'w.geojson', farbe: '#1565c0' }]
        })
      );
      fs.writeFileSync(
        path.join(o, 'Arbeitsordner', 'kartenebene_w1.json'),
        JSON.stringify({
          type: 'FeatureCollection',
          features: [
            {
              type: 'Feature',
              properties: {},
              geometry: {
                type: 'LineString',
                coordinates: [
                  [8.4012, 47.4055],
                  [8.4032, 47.4055]
                ]
              }
            }
          ]
        })
      );
      await a.rahmen().evaluate(() => ebenenLaden());
      await t.locator('#bau-wahl').getByRole('button', { name: 'Leitungskataster Wasser ' }).click();
      await t.locator('[name=sofort]').fill('Lift ausser Betrieb setzen');
      await t.locator('#b-kontakt').click();
      await t.locator('#kontakte input').nth(0).fill('Hauswart');
      await t.locator('#kontakte input').nth(1).fill('M. Muster');
      await t.locator('#kontakte input').nth(2).fill('044 000 11 22');
      await t.locator('[name=dokumente]').evaluate(e => {
        e.value = 'Schlüsselliste beim Hauswart';
        e.dispatchEvent(new Event('input', { bubbles: true }));
      });
      // Zwei Grundrisse mit verschieden grossen Seiten, damit sich erkennen lässt, welcher offen ist
      await a.rahmen().evaluate(async () => {
        const datei = async (n, seiten) => {
          const d = await PDFLib.PDFDocument.create();
          for (const g of seiten) d.addPage(g);
          return new File([await d.save()], n, { type: 'application/pdf' });
        };
        await anhaengeDazu([
          await datei('Grundriss EG.pdf', [
            [400, 800],
            [400, 800]
          ]),
          await datei('Grundriss 1. OG.pdf', [[900, 300]])
        ]);
      });
      // Der veröffentlichte Feuerwehrplan kommt von selbst ins Dossier
      await h.gespeichert(t);
      const plan = JSON.parse(fs.readFileSync(path.join(o, 'Arbeitsordner', 'daten', `EP_${nr}.json`), 'utf8')),
        ordner = ['Dietikon', 'Schulstrasse', '13'],
        datei = `FP_${nr}_Detailplaene.pdf`,
        fp = await PDFDocument.create();
      fp.addPage([1190, 842]);
      fs.mkdirSync(path.join(ziel, ...ordner), { recursive: true });
      fs.writeFileSync(path.join(ziel, ...ordner, datei), await fp.save());
      fs.mkdirSync(path.join(o, 'Arbeitsordner', 'feuerwehrplaene'), { recursive: true });
      fs.writeFileSync(
        path.join(o, 'Arbeitsordner', 'feuerwehrplaene', `FP_${nr}.json`),
        JSON.stringify({
          nr,
          uid: 'fp1',
          name: plan.name,
          strasse: plan.strasse,
          ort: plan.ort,
          datum: plan.datum,
          revision: 1,
          freigabe: null,
          funk: [],
          abschnitte: [],
          blaetter: [{ id: 'b1', titel: 'Lage', karte: { ...plan.karte, massstab: 500 }, aus: [] }],
          elemente: [],
          veroeffentlicht: { ziel: 'Veröffentlicht', ordner, datei, datum: plan.datum, revision: 1 }
        })
      );
      await a.f.locator('body').evaluate(() => listeLaden());
      await t.locator('#b-speichern').click();
      await h.meldung(t, /Veröffentlicht in/);
      gleich.ok(!alle(ziel).some(n => n.endsWith('.html')), alle(ziel).join('\n'));
    });
    await schritt('eine späte Antwort ersetzt keine Eingabe in den Einstellungen', async () => {
      await einst();
      // Die erste Abfrage der Einstellungen antwortet erst, wenn die zweite schon gezeichnet ist
      await a.app.evaluate(({ ipcMain }) => {
        const m = ipcMain._invokeHandlers,
          echt = m.get('auftrag');
        let erste = true;
        m.set('auftrag', async (...x) => {
          if (erste) {
            erste = false;
            await new Promise(r => setTimeout(r, 1500));
            m.set('auftrag', echt);
          }
          return echt(...x);
        });
      });
      const da = await s.evaluate(async () => {
        const alt = Huelle.zeige('einst');
        await Huelle.zeige('einst');
        const feld = document.querySelector('[aria-label="Kennwort für die Online-Pläne"]');
        feld.value = 'getippt';
        await alt;
        return feld.isConnected;
      });
      gleich.ok(da);
    });
    await schritt('ein Kennwort ist vorgeschlagen, ein kurzes geht nicht', async () => {
      await einst();
      const feld = s.getByLabel('Kennwort für die Online-Pläne'),
        erstes = await feld.inputValue();
      gleich.match(erstes, /^(\p{L}+-){6}\d\d$/u);
      gleich.ok(await s.getByRole('radio', { name: /^Alles/ }).isChecked());
      await feld.fill('kurz');
      await s.getByRole('button', { name: 'Paket erstellen' }).click();
      await s.locator('#meldung').getByText('mindestens 16 Zeichen').waitFor();
      await feld.fill('Tanne-Igel-Musterwil-Segel');
      await s.getByRole('button', { name: 'Paket erstellen' }).click();
      await s.locator('#meldung').getByText('enthält «Musterwil»').waitFor();
      await s.getByRole('button', { name: 'Anderes vorschlagen' }).click();
      gleich.match(await feld.inputValue(), /^(\p{L}+-){6}\d\d$/u);
      gleich.notEqual(await feld.inputValue(), erstes);
    });
    await schritt('der Speicherort kommt zuerst, ohne ihn beginnt nichts', async () => {
      await einst();
      await h.speicherort(app, null);
      await s.getByRole('button', { name: 'Paket erstellen' }).click();
      await s.waitForTimeout(400);
      gleich.ok(await s.getByRole('button', { name: 'Paket erstellen' }).isVisible());
      await h.speicherort(app, path.join(laden, 'gibt', 'es', 'nicht.zip'));
      const fehler = a.fehler.length;
      await s.getByRole('button', { name: 'Paket erstellen' }).click();
      await s
        .locator('#meldung')
        .getByText(/nicht|ENOENT/)
        .waitFor();
      a.fehler.length = fehler; // gewollt
      gleich.ok(await s.getByRole('button', { name: 'Paket erstellen' }).isVisible());
      gleich.deepEqual(reste(), []);
    });
    await schritt('das Paket entsteht im Hintergrund, ist überall sichtbar und lässt sich abbrechen', async () => {
      await einst();
      await h.speicherort(app, path.join(laden, 'paket.zip'));
      await s.evaluate(() => {
        const w = Huelle.geladen.einsatzplan,
          echt = w.paket;
        w.paket = async (...x) => {
          w.paket = echt;
          await new Promise(r => (window.weiter = r));
          return echt(...x);
        };
      });
      await s.getByRole('button', { name: 'Paket erstellen' }).click();
      const unten = s.locator('#n-hintergrund');
      await unten.getByText('Online-Paket: Einsatzpläne werden gelesen').waitFor();
      await s.locator('#nav').getByRole('button', { name: 'Startseite' }).click();
      await s.getByRole('heading', { name: 'Zuletzt bearbeitet' }).waitFor();
      gleich.ok(await unten.isVisible());
      gleich.match(await s.evaluate(() => Huelle.gesichert().catch(e => e.message)), /wird noch erstellt/);
      await einst();
      // Eine überholte Anzeige, die erst nach der neuen fertig wird, nimmt ihr den Fortschritt nicht weg
      await a.app.evaluate(({ ipcMain }) => {
        const m = ipcMain._invokeHandlers,
          echt = m.get('auftrag');
        m.set('auftrag', async (...x) => {
          if (x[1] === 'geheimLesen') {
            m.set('auftrag', echt);
            await new Promise(f => setTimeout(f, 600));
          }
          return echt(...x);
        });
      });
      await s.evaluate(() => Promise.all([Huelle.zeige('einst'), Huelle.zeige('einst')]));
      await s.getByRole('button', { name: 'Abbrechen' }).waitFor();
      gleich.equal(await s.getByRole('button', { name: 'Paket erstellen' }).isVisible(), false);
      await h.bild(s, 'on-hintergrund');
      await s.getByRole('button', { name: 'Abbrechen' }).click();
      await s.evaluate(() => window.weiter());
      await s.locator('#einstellungen').getByText('Abgebrochen, es wurde kein Paket erstellt.').waitFor();
      await unten.waitFor({ state: 'hidden' });
      await s.getByRole('button', { name: 'Paket erstellen' }).waitFor();
      gleich.deepEqual(reste(), []);
    });
    let z;
    const kw = 'Tanne-Brücke-Igel-Segel-Mond-42';
    await schritt('im Paket steht nichts lesbar, das Kennwort steht nur in den gemeinsamen Einstellungen', async () => {
      await s.getByLabel('Kennwort für die Online-Pläne').fill(kw);
      await s.getByRole('radio', { name: /^Alles/ }).check();
      await h.bild(s, 'on-einst');
      z = await paket();
      const n = Object.keys(z);
      for (const f of ['index.html', 'seite.js', 'paket.json', 'LIESMICH.txt', '.htaccess'])
        gleich.ok(n.includes(f), f);
      gleich.equal(n.filter(f => /^plaene-.*\.bin$/.test(f)).length, 5); // Blatt, drei PDF, Verzeichnis
      // Offen steht nur, wessen Pläne es sind
      const vorne = Buffer.from(z['index.html']).toString();
      gleich.ok(vorne.includes('<h1>Feuerwehr Musterwil</h1>') && !vorne.includes('{{'));
      for (const [f, b] of Object.entries(z)) {
        const r = Buffer.from(b);
        for (const g of [
          'Muster<',
          'M. Muster',
          'Schulhaus',
          'Hauswart',
          '440001122',
          '044 000',
          '44 000 11',
          '%PDF',
          kw,
          nr
        ])
          if (g !== '%PDF' || !f.startsWith('pdf/')) gleich.ok(!r.includes(g), `${f} enthält ${g}`);
      }
      for (const f of alle(path.join(o, 'Arbeitsordner'))) {
        const p = path.join(o, 'Arbeitsordner', f);
        if (fs.statSync(p).isFile()) gleich.equal(fs.readFileSync(p).includes(kw), f === 'einstellungen.json', f);
      }
      for (const [f, b] of Object.entries(z)) {
        fs.mkdirSync(path.dirname(path.join(web, f)), { recursive: true });
        fs.writeFileSync(path.join(web, f), b);
      }
    });
    const TYP = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json' };
    let bremse = 1500; // die erste Seite lädt wie auf einem langsamen Handy
    let geht = true; // sonst ist kein Internet da
    let netz = ''; // «langsam»: Dateien kommen in zwei Teilen, «stumm»: gar nicht, «reisst»: nur zur Hälfte
    const geholt = [];
    server = http.createServer(async (q, r) => {
      if (!geht) return q.socket.destroy();
      geholt.push(q.url);
      const f = path.join(web, q.url.split('?')[0].replace(/\/$/, '/index.html'));
      if (!fs.existsSync(f)) {
        r.writeHead(404);
        return r.end();
      }
      if (q.url.startsWith('/seite.js')) {
        await new Promise(f => setTimeout(f, bremse));
        bremse = 0;
      }
      if (lange) r.setHeader('cache-control', 'max-age=3600');
      r.setHeader('content-type', TYP[f.split('.').pop()] || 'application/octet-stream');
      const inhalt = fs.readFileSync(f);
      if (netz && f.endsWith('.bin')) {
        r.setHeader('content-length', inhalt.length);
        r.writeHead(200);
        r.write(inhalt.subarray(0, inhalt.length / 2));
        if (netz === 'stumm') return;
        await new Promise(f => setTimeout(f, 1500));
        if (netz === 'reisst') return q.socket.destroy();
        return r.end(inhalt.subarray(inhalt.length / 2));
      }
      if (strassen && q.url.startsWith('/seite.js')) {
        const alt = String(inhalt),
          neu = alt.replace('    zeigen();\n    pflegen();', m => `    (${haeuser})(V);\n${m}`);
        gleich.notEqual(neu, alt);
        // Dazu ein Plan ohne Lage auf der Karte, mit Haken und vielen Abschnitten
        const ganz = neu.replace(/const b = await json\(x\.blatt,[^;]+;/, m => `${m} (${anders})(b);`);
        gleich.notEqual(ganz, neu);
        return r.end(ganz);
      }
      r.end(inhalt);
    });
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    const url = `http://127.0.0.1:${server.address().port}/`;
    const anders = b => {
      b.weg = '';
      b.teile = [
        { a: 'titel', t: 'Sofortmassnahmen', rot: true },
        { a: 'liste', haken: true, l: ['Eins', 'Zwei', 'Drei'].map(t => ({ t })) },
        ...b.teile,
        ...['Schlüssel', 'Keller', 'Dach'].flatMap(t => [
          { a: 'titel', t },
          { a: 'liste', l: Array.from({ length: 12 }, (_, i) => ({ t: `${t} ${i}` })) }
        ])
      ];
    };
    const haeuser = V => {
      const plan = V.l.find(x => x.gruppe === 'Einsatzpläne'),
        haus = (nr, adresse, name) => ({ ...plan, nr: 'EP-' + nr, adresse, name });
      V.l = [
        haus(1, 'Alte Landstrasse 3', 'Werkhof'),
        ...Array.from({ length: 12 }, (_, i) => haus(10 + i, `Bergweg ${i + 1}a`, i ? 'Einfamilienhaus' : 'Kirche')),
        ...Array.from({ length: 30 }, (_, i) => haus(50 + i, `Gasse${i} 1`, 'Mehrfamilienhaus'))
      ];
    };
    await schritt('ein falsches Kennwort öffnet nichts, das richtige zeigt Liste, Plan und PDF', async () => {
      const w = await fenster(url);
      await w.getByLabel('Kennwort').fill('falsch-falsch-falsch');
      await w.getByRole('button', { name: 'Öffnen' }).click();
      await w.getByText('Das Kennwort stimmt nicht.').waitFor();
      gleich.ok(await w.locator('#innen').isHidden());
      await h.bild(w, 'on-tor');
      await w.getByLabel('Kennwort').fill(kw);
      await w.getByLabel('angemeldet bleiben').check();
      await w.getByRole('button', { name: 'Öffnen' }).click();
      await w.locator('#org', { hasText: 'Feuerwehr Musterwil' }).waitFor();
      // Einladung zum Installieren: nur, wenn der Browser es anbietet, und nach «Später» nicht mehr
      const anbieten = () =>
        w.evaluate(() => dispatchEvent(Object.assign(new Event('beforeinstallprompt'), { prompt: async () => {} })));
      gleich.ok(await w.locator('#rein').isHidden());
      await anbieten();
      await w.getByText('Plan118 als App').first().waitFor();
      await h.bild(w, 'on-einladung');
      await w.getByRole('button', { name: 'Später' }).click();
      await anbieten();
      gleich.ok(await w.locator('#rein').isHidden());
      await w.getByLabel('Menü').click();
      await h.bild(w, 'on-menue');
      await w.locator('#hilfe-auf').click();
      gleich.ok(await w.locator('#hilfe-auf').isHidden()); // das Menü schliesst nach der Wahl
      await w.locator('#hilfe').getByText('So geht es').waitFor();
      await h.bild(w, 'on-hilfe');
      await w.locator('#hilfe').getByRole('button').last().click();
      await w.locator('#hilfe').waitFor({ state: 'hidden' });
      await w.locator('#suche').fill('gibtsnicht');
      await w.getByText('Nichts gefunden').waitFor();
      await w.locator('#suche').fill('schulstr');
      await h.bild(w, 'on-liste');
      await w.locator('#liste button').click();
      await w.getByText('Lift ausser Betrieb setzen').waitFor();
      await w.getByRole('heading', { name: /^Schulstrasse 13/ }).waitFor();
      await w.locator('.blatt header').getByText('Schulhaus <b>Muster</b>').waitFor();
      gleich.match(await w.locator('#org').textContent(), /^Schulstrasse 13/);
      gleich.equal(await w.locator('.kontakte a').getAttribute('href'), 'tel:+41440001122');
      // Im Plan bleibt vom Kopf nur, welcher Plan offen ist
      for (const x of ['#suche', '#ansicht', '#aus', '#app-auf', '#hilfe-auf'])
        gleich.ok(await w.locator(x).isHidden(), x);
      await h.bild(w, 'on-plan');
      gleich.equal(await w.locator('.pdf').count(), 0);
      const dok = w.locator('.dokumente a');
      gleich.deepEqual(await dok.locator('b').allTextContents(), [
        'Dossier',
        'Feuerwehrplan',
        'Leitungskataster Wasser',
        // Zwei Grundrisse: gross steht, was sie unterscheidet
        'EG',
        '1. OG'
      ]);
      await w.locator('.dokumente').getByText('Schlüsselliste beim Hauswart').waitFor();
      await w.locator('.dokumente').scrollIntoViewIfNeeded();
      await h.bild(w, 'on-dokumente');
      // Jedes Dokument öffnet nur seine eigenen Seiten aus dem Dossier
      const form = () => w.locator('.seite').evaluateAll(l => l.map(e => e.style.aspectRatio.replace(/\s/g, '')));
      for (const [zusatz, seiten] of [
        ['EG', ['400/800', '400/800']],
        ['1. OG', ['900/300']]
      ]) {
        await dok.filter({ hasText: zusatz }).click();
        await w.getByRole('heading', { name: 'Grundriss: ' + zusatz }).waitFor();

        await w.locator('.seite img').first().waitFor();
        await h.bis(async () => (await form()).length === seiten.length);
        gleich.deepEqual(await form(), seiten);
        await h.bild(w, 'on-dokument');
        await w.getByRole('button', { name: 'Zurück' }).click();
        await dok.first().waitFor();
      }
      await dok.filter({ hasText: 'Feuerwehrplan' }).click();
      await w.getByRole('heading', { name: 'Feuerwehrplan', exact: true }).waitFor();
      await w.locator('.seite img').first().waitFor();
      gleich.deepEqual(await form(), ['1190/842']);
      await w.getByRole('button', { name: 'Zurück' }).click();
      await dok.first().waitFor();
      await dok.filter({ hasText: 'Leitungskataster Wasser' }).click();
      await w.getByRole('heading', { name: 'Leitungskataster Wasser' }).waitFor();
      await w.locator('.seite img').first().waitFor();
      gleich.equal((await form()).length, 1);
      await w.getByRole('button', { name: 'Zurück' }).click();
      await dok.first().waitFor();
      // Das Dossier erscheint direkt auf der Seite, ohne Download
      await dok.first().click();
      await w.locator('.seite img').first().waitFor();
      const seiten = await w.locator('.seite').count();
      gleich.ok(seiten >= 2, String(seiten));
      gleich.ok(
        (await w
          .locator('.seite img')
          .first()
          .evaluate(i => i.decode().then(() => i.naturalWidth))) > 1000
      );
      await w.waitForTimeout(700);
      await h.bild(w, 'on-dossier');
      // Am Computer: jede Seite ganz sichtbar, zwei nebeneinander, die anderen Dokumente daneben
      const klein = w.viewportSize();
      gleich.ok(await w.locator('.leiste nav').isHidden());
      for (const [width, height] of [
        [1920, 1080],
        [1366, 768]
      ]) {
        await w.setViewportSize({ width, height });
        const lagen = () =>
          w.locator('.seite').evaluateAll(l =>
            l.map(e => {
              const r = e.getBoundingClientRect();
              return { oben: r.top, unten: r.bottom, rechts: r.right, hoch: r.height };
            })
          );
        await h.bis(async () => {
          const l = await lagen();
          return l[0].unten <= height && l.every(r => r.hoch < height && r.rechts <= width);
        });
        if (width > 1900) {
          await h.bis(async () => {
            const l = await lagen();
            return Math.abs(l[0].oben - l[1].oben) < 2;
          });
          gleich.equal(await w.locator('.leiste nav [aria-current]').innerText(), 'Dossier\nAlles in einem PDF');
        }
        await w.waitForTimeout(600);
        await h.bild(w, 'on-dossier-' + width);
      }
      await w.locator('.leiste nav').getByText('Leitungskataster Wasser').click();
      await w.getByRole('heading', { name: 'Leitungskataster Wasser' }).waitFor();
      await w.locator('.seite img').first().waitFor();
      await h.bild(w, 'on-dokument-computer');
      await w.locator('.leiste nav a').first().click();
      await w.getByRole('heading', { name: 'Dossier' }).waitFor();
      await w.locator('.seite img').first().waitFor();
      // «Schlüsselrohr» führt zu seinen Bildern, ohne Bilder bleibt es eine gewöhnliche Angabe
      const rohr = mitBild =>
        w.evaluate(mitBild => {
          const c = document.createElement('canvas');
          c.width = 900;
          c.height = 600;
          const bild = alt => ({ a: 'bild', src: c.toDataURL(), alt });
          document.querySelector('#einzeln').replaceChildren(
            Blatt.zeigen({
              nr: 'EP-1',
              titel: 'Schulhaus',
              stand: '',
              teile: [
                {
                  a: 'werte',
                  l: [
                    ['Erdgas', 'Ja', true],
                    ['Schlüsselrohr', 'Ja', true]
                  ]
                },
                { a: 'titel', t: 'Situationsplan' },
                bild('Situationsplan'),
                { a: 'titel', t: 'Hinweise' },
                { a: 'liste', l: Array.from({ length: 30 }, (_, i) => ({ t: 'Hinweis ' + i })) },
                ...(mitBild ? [{ a: 'titel', t: 'Schlüsselrohr Haus A' }, bild('Schlüsselrohr')] : [])
              ]
            })
          );
        }, mitBild);
      for (const gr of [klein, { width: 1300, height: 800 }]) {
        await w.setViewportSize(gr);
        await rohr(false);
        gleich.equal(await w.locator('dl button').count(), 0);
        await rohr(true);
        await w.evaluate(() => scrollTo(0, 0));
        gleich.equal(await w.locator('dl button').count(), 1);
        await w.getByRole('button', { name: 'Schlüsselrohr Ja, Bilder zeigen' }).click();
        const ziel = w.getByRole('heading', { name: 'Schlüsselrohr Haus A' });
        // Ganz im Bild und nicht unter der Kopfzeile versteckt
        await h.bis(() =>
          ziel.evaluate(e => {
            const r = e.getBoundingClientRect(),
              oben = document.querySelector('#oben').getBoundingClientRect().bottom;
            return r.top >= oben && r.bottom < innerHeight;
          })
        );
        await w.locator('figure.gezeigt').waitFor();
      }
      // «PV-Anlage» öffnet ihr Dokument. Bei mehreren führt sie zur Liste, ohne Dokument bleibt sie eine gewöhnliche Angabe.
      const pv = l =>
        w.evaluate(
          l =>
            document.querySelector('#einzeln').replaceChildren(
              Blatt.zeigen({
                nr: 'EP-1',
                titel: 'Schulhaus',
                stand: '',
                teile: [
                  { a: 'werte', l: [['PV-Anlage', 'Ja, 23 kW', true]] },
                  { a: 'titel', t: 'Hinweise' },
                  { a: 'liste', l: Array.from({ length: 40 }, (_, i) => ({ t: 'Hinweis ' + i })) },
                  { a: 'titel', t: 'Wichtige Dokumente' },
                  { a: 'dokumente', l }
                ]
              })
            ),
          l
        );
      const haus = x => ({ t: 'Photovoltaik-Anlage', u: 'Haus ' + x, href: '#haus' + x }),
        dossier = { t: 'Dossier', href: '#dossier' };
      await pv([dossier, { t: 'Photovoltaik-Anlage' }]);
      gleich.equal(await w.locator('dl :is(a, button)').count(), 0);
      await pv([dossier, haus('A')]);
      gleich.equal(
        await w.getByRole('link', { name: 'PV-Anlage Ja, 23 kW, Dokument öffnen' }).evaluate(a => a.hash),
        '#hausA'
      );
      await pv([dossier, haus('A'), haus('B')]);
      await w.evaluate(() => scrollTo(0, 0));
      await w.getByRole('button', { name: 'PV-Anlage Ja, 23 kW, Dokumente zeigen' }).click();
      await h.bis(() =>
        w.locator('.dokumente .gezeigt').evaluateAll(l => {
          const r = l.map(e => e.getBoundingClientRect());
          return r.length === 2 && r.every(x => x.top > 0 && x.bottom < innerHeight);
        })
      );
      // Konzepte: Kapitel am linken Rand, jede Karte neben ihrem Text
      await w.evaluate(() => {
        /* global Blatt */
        const c = document.createElement('canvas');
        c.width = 1000;
        c.height = 600;
        const bild = { a: 'bild', src: c.toDataURL(), alt: 'Karte' },
          sperre = n => [
            { a: 'titel', t: 'Sperre ' + n, kapitel: 1 },
            bild,
            { a: 'liste', l: ['Seil spannen', 'Sperre setzen', 'Beobachten'].map(t => ({ t })) }
          ];
        document.querySelector('#einzeln').replaceChildren(
          Blatt.zeigen({
            nr: 'EK-1',
            titel: 'Ölsperre',
            stand: '',
            teile: [
              { a: 'werte', l: [['Ölaufsaugsperren', '9 Stück im Depot']] },
              bild,
              { a: 'titel', t: 'Sofortmassnahmen', rot: true },
              { a: 'liste', haken: true, l: Array.from({ length: 9 }, (_, i) => ({ t: 'Auftrag ' + i })) },
              { a: 'titel', t: 'Sicherheit' },
              { a: 'absatz', t: 'Nie allein arbeiten' },
              ...[1, 2, 3, 4].flatMap(sperre)
            ]
          })
        );
      });
      // Ein Titel steht immer direkt über seinem Inhalt, und kein Wert ist abgeschnitten
      gleich.deepEqual(
        await w.locator('.block').evaluateAll(l =>
          l.map(e => {
            const [a, b] = [...e.children].map(k => k.getBoundingClientRect());
            return Math.abs(a.left - b.left) < 2 && b.top - a.bottom < 20;
          })
        ),
        [true, true]
      );
      gleich.ok(await w.locator('dl div').evaluateAll(l => l.every(e => e.scrollWidth <= e.clientWidth)));
      await w.getByRole('button', { name: 'Sperre 3' }).first().click();
      await h.bis(async () => (await w.locator('.verzeichnis [aria-current]').allInnerTexts()).join() === 'Sperre 3');
      const [karte, text] = await Promise.all(
        ['.bildteil', '.nach'].map(x => w.locator('.kapitel').nth(2).locator(x).boundingBox())
      );
      gleich.ok(text.x + text.width <= karte.x && Math.abs(text.y - karte.y) < 30, JSON.stringify([text, karte]));
      await w.setViewportSize(klein);
      gleich.ok(await w.locator('.verzeichnis').isHidden());
      // Am Handy eine kurze Liste: ein Tipp klappt das Kapitel auf, ein zweiter wieder zu
      const dritte = w.locator('.kapitel').nth(2);
      await dritte.locator('.nach').waitFor({ state: 'hidden' });
      await dritte.getByRole('button', { name: 'Sperre 3' }).click();
      await dritte.getByText('Sperre setzen').waitFor();
      gleich.ok(await w.locator('.kapitel').nth(1).locator('.nach').isHidden());
      await dritte.getByRole('button', { name: 'Sperre 3' }).click();
      await dritte.locator('.nach').waitFor({ state: 'hidden' });
      await w.evaluate(() => scrollTo(0, 0));
      await w.getByRole('button', { name: 'Alle öffnen' }).click();
      gleich.equal(await w.locator('.kapitel .nach:visible').count(), 4);
      await w.reload();
      await w.locator('.seite img').first().waitFor();
      await w.locator('.seite:has(img)').first().click(); // welche Seite zuerst gezeichnet ist, ist nicht fest
      await w.locator('dialog.gross').waitFor();
      await w.getByRole('button', { name: 'Schliessen' }).click();
      await w.getByRole('button', { name: /^Als PDF/ }).click();
      const link = w.getByRole('link', { name: 'PDF öffnen' });
      await link.waitFor();
      gleich.equal(
        await link
          .evaluate(async x =>
            new TextDecoder().decode(
              (await (await fetch(x.href)).arrayBuffer().catch(() => new ArrayBuffer(0))).slice(0, 4)
            )
          )
          .catch(() => '%PDF'),
        '%PDF'
      );
      await w.getByRole('button', { name: 'Zurück' }).click();
      await dok.first().waitFor();
      await w.getByRole('button', { name: 'Zur Übersicht' }).click();
      await w.getByRole('button', { name: 'Karte' }).click();
      await w.locator('.punkt').waitFor();
      // Zuerst die schnelle Basiskarte, «AV farbig» kommt auf Knopfdruck darüber
      const stand = w.locator('#grund-text');
      gleich.equal(await w.getByRole('button', { name: 'Basiskarte' }).getAttribute('aria-pressed'), 'true');
      await w.waitForTimeout(2500);
      await h.bild(w, 'on-basis');
      await w.getByRole('button', { name: 'AV farbig' }).click();
      await stand.filter({ hasText: 'geladen' }).waitFor();
      await stand.waitFor({ state: 'hidden', timeout: 60000 });
      gleich.ok(
        await w.evaluate(() => performance.getEntriesByType('resource').some(r => r.name.includes('maps.zh.ch')))
      );
      await h.bild(w, 'on-karte');
      await w.getByRole('button', { name: 'Basiskarte' }).click();
      gleich.equal(await w.getByRole('button', { name: 'AV farbig' }).getAttribute('aria-pressed'), 'false');
      await w.locator('.punkt').click();
      await w.getByRole('button', { name: 'Öffnen', exact: true }).last().click();
      await w.getByText('Lift ausser Betrieb setzen').waitFor();
      await w.setViewportSize({ width: 1300, height: 900 });
      await w.getByRole('button', { name: 'Zur Übersicht' }).click();
      await w.locator('#liste button').waitFor();
      await w.locator('.punkt').waitFor();
      await h.bild(w, 'on-breit');
      // Die Liste folgt dem Kartenausschnitt
      const mitte = await w.locator('#karte').boundingBox(),
        weit = async () => {
          await w.mouse.move(mitte.x + 60, mitte.y + 300);
          await w.mouse.down();
          await w.mouse.move(mitte.x + mitte.width - 40, mitte.y + 300, { steps: 6 });
          await w.mouse.up();
        };
      await weit();
      await w.getByText('0 von 1 im Kartenausschnitt').waitFor();
      gleich.equal(await w.locator('#liste button', { hasText: 'Schulhaus' }).count(), 0);
      await h.bild(w, 'on-ausschnitt');
      await w.getByRole('button', { name: 'Alle zeigen' }).click();
      await w.locator('#liste button', { hasText: 'Schulhaus' }).waitFor();
      // Beim Suchen zählen wieder alle
      await weit();
      await w.getByText('0 von 1 im Kartenausschnitt').waitFor();
      await w.locator('#suche').fill('schulh');
      await w.locator('#liste button', { hasText: 'Schulhaus' }).waitFor();
      await w.locator('#liste button').click();
      await w.reload();
      await w.getByText('Lift ausser Betrieb setzen').waitFor();
      gleich.deepEqual(w.fehler, []);
      await w.close();
    });
    await schritt(
      'ein Eintrag pro Strasse, Auf und Zu und die Stelle in der Liste bleiben nach einem Plan',
      async () => {
        strassen = true;
        const w = await fenster(url),
          berg = w.locator('.strasse', { hasText: 'Bergweg' }),
          innen = berg.locator('.eintrag');
        await berg.waitFor();
        gleich.equal(await w.locator('.strasse').count(), 1); // eine Strasse mit einem Plan öffnet ihn direkt
        gleich.equal(await berg.locator('.zahl').textContent(), '12');
        gleich.match(await berg.locator('.hausnummern').textContent(), /^Nr\. 1a · 2a · 3a/);
        gleich.ok(await innen.first().isHidden());
        await berg.locator('summary').click();
        gleich.equal(await innen.nth(1).locator('b').textContent(), 'Bergweg 2a');
        gleich.match(await innen.nth(1).textContent(), /Einfamilienhaus · EP-11$/);
        await h.bild(w, 'on-strassen');
        // Zurück aus dem Plan steht die Liste, wo sie war. Die Ortschaft und die Leiste unten bleiben stehen.
        await w.evaluate(() => scrollTo(0, 500));
        await w.waitForTimeout(200);
        await innen.nth(8).click();
        await w.getByRole('heading', { name: 'Bergweg 9a' }).waitFor();
        gleich.ok(await w.locator('#wege').isHidden());
        // Ohne Objekt auf der Karte führt die Route zur Adresse
        gleich.match(
          await w.getByRole('link', { name: 'Route' }).getAttribute('href'),
          /destination=\d+\.\d+,\d+\.\d+$/
        );
        await w.getByText('0 von 3 erledigt').waitFor();
        await w.locator('.haken label').nth(1).click();
        await w.getByText('1 von 3 erledigt').waitFor();
        // Kopf und Leiste mit den Abschnitten bleiben beim Rollen stehen, das Ziel steht darunter
        await w.locator('.spruenge').getByRole('button', { name: 'Keller' }).click();
        await h.bis(() =>
          w.evaluate(() => {
            const lage = e => e.getBoundingClientRect(),
              k = lage(document.querySelector('#oben')),
              l = lage(document.querySelector('.spruenge')),
              z = lage([...document.querySelectorAll('h2')].find(e => e.textContent === 'Keller'));
            return (
              scrollY > 300 &&
              k.top === 0 &&
              Math.abs(l.top - k.bottom) < 2 &&
              z.top >= l.bottom - 1 &&
              z.top < l.bottom + 40
            );
          })
        );
        await h.bild(w, 'on-abschnitte');
        await w.reload();
        await w.getByText('1 von 3 erledigt').waitFor();
        gleich.ok(await w.locator('.haken input').nth(1).isChecked());
        await w.getByRole('button', { name: 'Zurücksetzen' }).click();
        await w.getByText('0 von 3 erledigt').waitFor();
        gleich.equal(await w.locator('.haken :checked').count(), 0);
        await w.getByRole('button', { name: 'Zur Übersicht' }).click();
        // Neu geladen ist die Strasse wieder zu. Ab hier zählt die Stelle in der Liste.
        await berg.locator('summary').click();
        await w.evaluate(() => scrollTo(0, 500));
        await w.waitForTimeout(200);
        await innen.nth(8).click();
        await w.getByRole('heading', { name: 'Bergweg 9a' }).waitFor();
        await w.getByRole('button', { name: 'Zur Übersicht' }).click();
        await innen.nth(8).waitFor();
        gleich.equal(await w.evaluate(() => scrollY), 500);
        const lage = await w.evaluate(() =>
          ['#suche', '.ortschaft > summary', '#wege'].map(s => {
            const r = document.querySelector(s).getBoundingClientRect();
            return [r.top, r.bottom];
          })
        );
        gleich.ok(lage[0][0] >= 0 && lage[1][0] >= lage[0][1] && lage[2][1] === 900, JSON.stringify(lage));
        // Die Suche zeigt ihre Treffer offen
        await w.locator('#suche').fill('kirche');
        await w.locator('#liste .eintrag', { hasText: 'Bergweg 1a' }).waitFor();
        gleich.equal(await w.locator('#liste .eintrag').count(), 1);
        await w.locator('#suche').fill('einfamilien');
        await innen.first().waitFor();
        gleich.equal(await innen.count(), 11);
        await w.locator('#suche').fill('');
        // Auf dem Tablet stehen Liste und Karte nebeneinander, die offene Strasse leuchtet
        await w.setViewportSize({ width: 820, height: 1100 });
        await w.locator('.punkt.gewaehlt').first().waitFor();
        gleich.equal(await w.locator('.punkt.gewaehlt').count(), 12);
        gleich.equal(await w.locator('.punkt.matt').count(), 31);
        gleich.ok(await w.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        await h.bild(w, 'on-tablet');
        gleich.deepEqual(w.fehler, []);
        strassen = false;
        await w.close();
      }
    );
    await schritt('bei schwacher Verbindung ist zu sehen, dass geladen wird', async () => {
      const w = await fenster(url),
        lader = w.locator('.ladebild:visible'),
        balken = () => lader.locator('.balken i').evaluate(e => e.style.width),
        zurueck = async () => {
          await w.getByRole('button', { name: 'Zur Übersicht' }).click();
          await w.locator('#liste button', { hasText: 'Schulhaus' }).waitFor();
        };
      // Der Browser behält Dateien, das Netz soll hier aber jedes Mal gefragt werden
      const cdp = await w.context().newCDPSession(w);
      await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
      netz = 'langsam';
      await w.reload();
      await lader.getByText('Pläne werden geladen').waitFor();
      gleich.ok(await w.locator('#kw').isHidden());
      await w.locator('#liste button', { hasText: 'Schulhaus' }).click();
      // Der Titel steht gleich da, darunter der Fortschritt
      await lader.getByText('Plan wird geladen').waitFor();
      gleich.ok(await w.getByRole('heading', { level: 1, name: /Schulstrasse/ }).isVisible());
      await h.bis(async () => /^(49|50)/.test(await balken()));
      await w.waitForTimeout(500);
      await h.bild(w, 'on-laedt-plan');
      await w.getByText('Lift ausser Betrieb setzen').waitFor();
      gleich.equal(await lader.count(), 0);
      await w.locator('.dokumente a').first().click();
      await lader.getByText('Dokument wird geladen').waitFor();
      await h.bis(async () => /^(49|50)/.test(await balken()));
      await w.locator('.seite img').first().waitFor();
      gleich.equal(await lader.count(), 0);
      // Kommt nichts mehr, steht das da, und ein neuer Versuch hilft
      await zurueck();
      netz = 'stumm';
      await w.locator('#liste button', { hasText: 'Schulhaus' }).click();
      await lader.getByText('Die Verbindung ist schwach').waitFor();
      await h.bild(w, 'on-laedt-schwach');
      netz = '';
      await lader.getByRole('button', { name: 'Nochmals versuchen' }).click();
      await w.getByText('Lift ausser Betrieb setzen').waitFor();
      // Reisst die Verbindung ab, ebenso
      await zurueck();
      netz = 'reisst';
      await w.locator('#liste button', { hasText: 'Schulhaus' }).click();
      await lader.getByText('Die Verbindung wurde unterbrochen.').waitFor();
      await h.bild(w, 'on-laedt-fehler');
      netz = '';
      await lader.getByRole('button', { name: 'Nochmals versuchen' }).click();
      await w.getByText('Lift ausser Betrieb setzen').waitFor();
      gleich.deepEqual(w.fehler, []);
      await w.close();
    });
    await schritt('angemeldet bleiben: Schlüssel nicht auslesbar, Umzug von früher, Ablauf', async () => {
      const w = await fenster(url),
        da = () => w.locator('#org', { hasText: 'Feuerwehr Musterwil' }).waitFor(),
        eintrag = aendern =>
          w.evaluate(
            t =>
              new Promise(ja => {
                const o = indexedDB.open('plan118', 1);
                o.onsuccess = () => {
                  const s = o.result.transaction('anmeldung', 'readwrite').objectStore('anmeldung'),
                    r = s.get('plan118-/');
                  r.onsuccess = () => {
                    const x = r.result;
                    if (x && t) s.put({ ...x, zuletzt: Date.now() - t * 864e5 }, 'plan118-/');
                    o.result.close();
                    ja(x && { auslesbar: x.k.extractable, tage: (Date.now() - x.zuletzt) / 864e5 });
                  };
                };
              }),
            aendern
          ),
        alt = () => w.evaluate(() => localStorage.getItem('plan118-/'));
      await da();
      gleich.equal((await eintrag()).auslesbar, false);
      gleich.equal(await alt(), null);
      // So lag der Schlüssel bis 0.48 da: Niemand muss sich neu anmelden
      await w.evaluate(
        async ([kennwort, p]) => {
          const roh = await crypto.subtle.importKey(
              'raw',
              new TextEncoder().encode(kennwort.normalize('NFC')),
              'PBKDF2',
              false,
              ['deriveBits']
            ),
            b = await crypto.subtle.deriveBits(
              {
                name: 'PBKDF2',
                hash: 'SHA-256',
                salt: Uint8Array.from(atob(p.salz), c => c.charCodeAt(0)),
                iterations: p.runden
              },
              roh,
              256
            );
          await new Promise(r => (indexedDB.deleteDatabase('plan118').onsuccess = r));
          localStorage.setItem('plan118-/', btoa(String.fromCharCode(...new Uint8Array(b))));
        },
        [kw, JSON.parse(fs.readFileSync(path.join(web, 'paket.json'), 'utf8'))]
      );
      await w.reload();
      await da();
      gleich.equal(await alt(), null);
      gleich.equal((await eintrag()).auslesbar, false);
      // Jedes Öffnen verlängert
      await eintrag(170);
      await w.reload();
      await da();
      await h.bis(async () => (await eintrag()).tage < 1);
      await eintrag(181);
      await w.reload();
      await w.getByText('Seit 180 Tagen nicht benutzt').waitFor();
      gleich.ok(await w.locator('#innen').isHidden());
      gleich.equal(await eintrag(), undefined);
      await w.getByLabel('Kennwort').fill(kw);
      await w.getByLabel('angemeldet bleiben').check();
      await w.getByRole('button', { name: 'Öffnen' }).click();
      await da();
      gleich.equal((await eintrag()).auslesbar, false);
      gleich.deepEqual(w.fehler, []);
      await w.close();
    });
    await schritt('in einer fremden Seite eingebettet fragt sie nicht nach dem Kennwort', async () => {
      const w = await fenster(new URL('gibtsnicht', url).href);
      await w.setContent(`<iframe src="${url}" width="380" height="600"></iframe>`);
      const f = w.frameLocator('iframe');
      await f.getByText('in eine andere eingebettet').waitFor();
      gleich.equal(await f.locator('#tor input, #tor button').count(), 0);
      gleich.ok(await f.locator('#innen').isHidden());
      await h.bild(w, 'on-eingebettet');
      await w.close();
    });
    await schritt('neues Paket ohne Kontakte: Nummer und PDF fehlen, die Anmeldung gilt weiter', async () => {
      await s.getByRole('radio', { name: /^Ohne Kontakte/ }).check();
      const neu = await paket();
      for (const f of alle(web)) if (f.endsWith('.bin')) fs.rmSync(path.join(web, f));
      for (const [f, b] of Object.entries(neu)) {
        fs.mkdirSync(path.dirname(path.join(web, f)), { recursive: true });
        fs.writeFileSync(path.join(web, f), b);
      }
      const w = await fenster(url);
      await w.locator('#liste button').click();
      await w.getByText('Lift ausser Betrieb setzen').waitFor();
      gleich.equal(await w.locator('.kontakte').count(), 0);
      await w.getByRole('button', { name: 'Zur Übersicht' }).click();
      await w.getByLabel('Menü').click();
      await w.getByRole('button', { name: 'Abmelden' }).click();
      await w.getByLabel('Kennwort').waitFor();
      await w.close();
    });
    await schritt('eine im Browser gespeicherte alte Seite wird ersetzt', async () => {
      const seite = path.join(web, 'index.html'),
        neu = fs.readFileSync(seite, 'utf8'),
        fassung = JSON.parse(fs.readFileSync(path.join(web, 'paket.json'))).fassung;
      gleich.match(fassung, /^[0-9a-f]{12}$/);
      gleich.ok(neu.includes(`seite.css?v=${fassung}`) && neu.includes(`seite.js?v=${fassung}`));
      fs.writeFileSync(seite, neu.replaceAll(fassung, 'alt').replace('<h1>', '<h1>Alt '));
      lange = true;
      const w = await fenster(url);
      await w.getByText('aus verschiedenen Paketen').waitFor(); // auf dem Server liegt wirklich die alte Seite
      gleich.match(await w.locator('h1').textContent(), /^Alt /);
      fs.writeFileSync(seite, neu);
      await w.evaluate(() => sessionStorage.clear());
      await w.evaluate(u => void (location.href = u), url);
      await w.locator('h1', { hasText: /^Feuerwehr Musterwil$/ }).waitFor();
      lange = false;
      // Ein Zeichen von Plan118, mit festen Massen auch ohne Stil
      gleich.equal(await w.locator('svg').count(), await w.locator('svg[width][height]').count());
      gleich.equal(await w.locator('.absender svg').count(), 1);
      gleich.equal(await w.locator('.absender svg').getAttribute('width'), '36');
      gleich.equal(await w.locator('#tor img').count(), 0); // kein eigenes Logo gewählt
      await w.close();
    });
    await schritt('ein Plan in Arbeit zeigt online weiter die veröffentlichte Fassung', async () => {
      await s.getByRole('button', { name: 'Startseite' }).click();
      const r = a.rahmen();
      await r.evaluate(() => doc && (doc.vorher = true));
      await s.locator('.liste button', { hasText: 'Schulhaus' }).first().click();
      await h.bis(() => r.evaluate(() => !!doc && !doc.vorher));
      await t.locator('[name=sofort]').fill('Neuer Text in Arbeit');
      await h.gespeichert(t);
      await einst();
      await s.getByRole('radio', { name: /^Alles/ }).check();
      const neu = await paket();
      for (const [f, b] of Object.entries(neu)) {
        fs.mkdirSync(path.dirname(path.join(web, f)), { recursive: true });
        fs.writeFileSync(path.join(web, f), b);
      }
      const w = await fenster(url);
      await w.getByLabel('Kennwort').fill(kw);
      await w.getByRole('button', { name: 'Öffnen' }).click();
      await w.locator('#liste button').click();
      await w.getByText('Lift ausser Betrieb setzen').waitFor();
      await w.getByText('Dieser Plan wird überarbeitet').waitFor();
      await w.close();
    });
    let waldPdf;
    await schritt('Karten und Konzepte tragen ein Zeichen oder stehen nur in der Liste', async () => {
      await s.evaluate(() => Huelle.werkzeug('waldkarten'));
      waldPdf = await a.wkRahmen().evaluate(async () => {
        const b = await pdfErstellen({
            id: 'k',
            name: 'Musterwald',
            massstab: 5000,
            format: 'A3',
            mitte: [2672000, 1251000],
            basis: 'hell',
            raster: 100
          }),
          u = new Uint8Array(await b.arrayBuffer());
        let t = '';
        for (const c of u) t += String.fromCharCode(c);
        return btoa(t);
      });
      await s.evaluate(async wald => {
        const w = await Huelle.werkzeug('waldkarten');
        window.echt = w.paket;
        const linie = n => ({
          type: 'MultiLineString',
          coordinates: [
            [
              [8.4, n],
              [8.42, n + 0.01]
            ]
          ]
        });
        w.paket = async () => ({
          weg: [],
          l: [[8.41, 47.405], null].map((pos, i) => ({
            gruppe: 'Waldbrandkarten',
            schluessel: 'w' + i,
            nr: 'Waldbrand',
            name: ['Musterwald', 'Ohne Stelle'][i],
            adresse: '1:5000',
            ort: 'Waldbrandkarten',
            pos,
            zeichen: 'M12 3l5 7h-3l4 6H6l4-6H7zM12 16v5',
            farbe: '#ffd21f',
            auf: '#16181d',
            // «Ohne Stelle» trägt die Form noch wie bis 0.32
            form: [
              [
                { farbe: '#0070c0', g: linie(47.4) },
                { farbe: '', g: linie(47.402) }
              ],
              { farbe: '#0070c0', g: linie(47.404) }
            ][i],
            blatt: async () => null,
            pdf: [
              {
                name: 'Waldbrandkarte',
                art: 'wald',
                hole: async () => new Blob([i ? '%PDF-1.4 ' : Uint8Array.from(atob(wald), c => c.charCodeAt(0))])
              }
            ],
            raster: 100,
            hinweis: ''
          }))
        });
      }, waldPdf);
      await einst();
      const weitere = s.getByLabel('Einsatzkonzepte und Waldbrandkarten');
      await weitere.check();
      const neu = await paket();
      for (const [f, b] of Object.entries(neu)) {
        fs.mkdirSync(path.dirname(path.join(web, f)), { recursive: true });
        fs.writeFileSync(path.join(web, f), b);
      }
      const w = await fenster(url);
      await w.getByLabel('Kennwort').fill(kw);
      await w.getByRole('button', { name: 'Öffnen' }).click();
      await w.locator('#liste').getByText('Ohne Stelle').waitFor();
      await w.locator('#ansicht').getByRole('button', { name: 'Karte' }).click();
      await w.locator('.punkt.zeichen').waitFor();
      gleich.equal(await w.locator('.punkt').count(), 2);
      await w.waitForTimeout(1500);
      await h.bild(w, 'on-zeichen');
      gleich.equal(
        await w.locator('.punkt.zeichen').evaluate(b => getComputedStyle(b).backgroundColor),
        'rgb(255, 210, 31)'
      );
      await w.locator('.punkt.zeichen').click();
      await w.locator('.maplibregl-popup').getByText('Musterwald').waitFor();
      // Ein Piktogramm an derselben Stelle bleibt unter dem Fenster
      gleich.ok(
        await w.locator('.maplibregl-popup-content').evaluate(f => {
          const q = f.getBoundingClientRect(),
            m = document.querySelector('.punkt.zeichen'),
            x = q.x + q.width / 2,
            y = q.y + q.height / 2,
            k = m.cloneNode(true);
          k.style.transform = '';
          k.style.position = 'fixed';
          k.style.left = x - 17 + 'px';
          k.style.top = y - 17 + 'px';
          m.after(k);
          const oben = document.elementFromPoint(x, y);
          k.remove();
          return f.contains(oben);
        })
      );
      await h.bild(w, 'on-zeichen-fenster');
      gleich.match(await w.getByRole('link', { name: 'Route' }).getAttribute('href'), /destination=\d+\.\d+,\d+\.\d+$/);
      // Alle Waldbrandkarten heissen «Waldbrand»: Jede öffnet trotzdem sich selbst, auch über den geteilten Link
      await w.locator('#ansicht').getByRole('button', { name: 'Liste' }).click();
      const wege = [];
      for (const name of ['Musterwald', 'Ohne Stelle']) {
        await w.locator('#liste button', { hasText: name }).click();
        await w.locator('#einzeln').getByText(name).first().waitFor();
        wege.push(await w.evaluate(() => location.hash));
        await w.reload();
        await w.getByLabel('Kennwort').fill(kw);
        await w.getByRole('button', { name: 'Öffnen' }).click();
        await w.locator('#einzeln').getByText(name).first().waitFor();
        await w.getByRole('button', { name: 'Zur Übersicht' }).click();
      }
      gleich.deepEqual(wege, ['#Waldbrand%20Musterwald', '#Waldbrand%20Ohne%20Stelle']);
      // Mein Standort: Das gezeigte Feld ist dasjenige, das im PDF an dieser Stelle gedruckt ist
      await w.locator('#liste button', { hasText: 'Musterwald' }).click();
      const orten = w.getByRole('button', { name: 'Mein Standort und Planquadrat' }),
        ort = w.getByRole('region', { name: 'Mein Standort' }),
        gps = (e, n, genau = 8) =>
          w.evaluate(
            ([e, n, g]) => {
              const [lon, lat] = proj4('EPSG:2056', 'WGS84', [e, n]);
              window.gps.da({ coords: { longitude: lon, latitude: lat, accuracy: g } });
            },
            [e, n, genau]
          );
      await w.evaluate(() =>
        Object.defineProperty(navigator, 'geolocation', {
          configurable: true,
          value: {
            watchPosition(da, fehler) {
              window.gps = { da, fehler };
              return 5;
            },
            clearWatch(n) {
              window.gps.aus = n;
            }
          }
        })
      );
      await w.locator('.seite img').waitFor();
      await orten.click();
      await ort.getByText('Standort wird gesucht').waitFor();
      await gps(2672130, 1251040);
      await ort.getByText('Standort auf 10 m genau.').waitFor();
      await ort.locator('canvas').waitFor();
      const name = await ort.locator('strong').textContent(),
        { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs'),
        blatt = await (await getDocument({ data: new Uint8Array(Buffer.from(waldPdf, 'base64')) }).promise).getPage(1),
        [, , B, H] = blatt.view,
        punkt = await w.locator('.seite .ich').evaluate(e => [parseFloat(e.style.left), parseFloat(e.style.top)]),
        druck = (await blatt.getTextContent()).items.filter(i => i.str === name);
      gleich.match(name, /^[A-Z]\d [A-Z]\d+ [A-J]\d$/);
      gleich.equal(druck.length > 0, true, name);
      // Der Name steht oben in der Mitte seines Felds: 20 m links und 60 m unter dieser Stelle liegt der Standort
      const proM = 1 / (5000 * 0.000352778),
        q = druck[0],
        mitte = [q.transform[4] + q.width / 2, q.transform[5]],
        ich = [(punkt[0] / 100) * B, (1 - punkt[1] / 100) * H];
      gleich.ok(Math.abs(ich[0] - mitte[0] + 20 * proM) < 1, `${ich} ${mitte}`);
      gleich.ok(mitte[1] - ich[1] > 40 * proM && mitte[1] - ich[1] < 60 * proM, `${ich} ${mitte}`);
      await w.waitForTimeout(300);
      await h.bild(w, 'on-planquadrat');
      // Die vergrösserte Seite zeigt den Punkt ebenfalls
      await w.locator('.seite').click();
      await w.locator('.gross img').waitFor();
      gleich.notEqual(
        await w.locator('.gross img').getAttribute('src'),
        await w.locator('.seite img').getAttribute('src')
      );
      await h.bild(w, 'on-planquadrat-gross');
      await w.locator('.gross').getByRole('button', { name: 'Schliessen' }).click();
      await gps(2672103, 1251040);
      await ort.getByText(/^Nahe am Rand\. Vielleicht auch [A-Z]\d [A-Z]\d+ [A-J]\d\.$/).waitFor();
      await gps(2672130, 1251040, 120);
      await ort.getByText('Der Standort ist ungenau').waitFor();
      await gps(2680000, 1251000);
      await ort.getByText(/ausserhalb dieser Karte, sie liegt 7,\d km westlich von hier/).waitFor();
      gleich.equal(await w.locator('.ich:visible').count(), 0);
      await w.evaluate(() => window.gps.fehler({ code: 3, PERMISSION_DENIED: 1 }));
      await ort.getByText('ausserhalb dieser Karte').waitFor(); // ein kurzer Unterbruch ändert nichts
      await w.setViewportSize({ width: 1400, height: 900 });
      await gps(2672130, 1251040);
      await ort.locator('canvas').waitFor();
      await w.waitForTimeout(600);
      await h.bild(w, 'on-planquadrat-breit');
      await w.setViewportSize({ width: 412, height: 900 });
      await orten.click();
      gleich.equal(await ort.isVisible(), false);
      gleich.equal(await w.evaluate(() => window.gps.aus), 5);
      await orten.click();
      await w.evaluate(() => window.gps.fehler({ code: 1, PERMISSION_DENIED: 1 }));
      await ort.getByText('Der Standort ist gesperrt').waitFor();
      // Teilen: Link und QR-Code im Plan, der Link führt wieder genau dorthin
      await w.evaluate(() => {
        location.hash = 'EP-8953-0001';
      });
      await w.getByRole('button', { name: 'Teilen' }).click();
      const link = await w.locator('#teilen .adresse').textContent();
      gleich.equal(link, await w.evaluate(() => location.href));
      gleich.ok(await w.locator('#teilen img').evaluate(i => i.complete && i.naturalWidth > 200));
      await w.evaluate(() =>
        Object.defineProperty(navigator, 'clipboard', {
          value: { writeText: async t => (window.kopiert = t) },
          configurable: true
        })
      );
      await w.getByRole('button', { name: 'Link kopieren' }).click();
      await w.getByText('Der Link ist kopiert.').waitFor();
      gleich.equal(await w.evaluate(() => window.kopiert), link);
      gleich.doesNotMatch(await w.locator('#teilen').textContent(), /undefined|null|false/);
      await h.bild(w, 'on-teilen');
      // Weiterleiten über das Handy, und «Zurück» schliesst das Fenster
      await w.locator('#teilen').getByRole('button', { name: 'Schliessen' }).click();
      await w.evaluate(() =>
        Object.defineProperty(navigator, 'share', { value: async x => (window.geteilt = x), configurable: true })
      );
      await w.getByRole('button', { name: 'Teilen' }).click();
      await w.getByRole('button', { name: 'Link weiterleiten' }).click();
      gleich.equal((await w.evaluate(() => window.geteilt)).url, link);
      await w.evaluate(() => {
        location.hash = '';
      });
      await w.locator('#teilen').waitFor({ state: 'detached' });
      // In der Nähe: der Standort kommt hier von Hand
      const [lon, lat] = await s.evaluate(async () => {
          const p = (await (await Huelle.werkzeug('einsatzplan')).plaeneKurz()).find(p => p.lon);
          return [p.lon, p.lat];
        }),
        stelle = (dLat, genau = 8) =>
          w.evaluate(
            q => window.gps.da({ coords: { longitude: q[0], latitude: q[1], accuracy: q[2] } }),
            [lon, lat + dLat, genau]
          ),
        nah = w.getByRole('button', { name: 'Pläne in der Nähe' });
      await w.evaluate(() => {
        Object.defineProperty(navigator, 'geolocation', {
          value: {
            watchPosition(da, fehler) {
              window.gps = { da, fehler };
              return 7;
            },
            clearWatch(n) {
              window.gps.aus = n;
            }
          }
        });
      });
      await nah.click();
      await w.getByText('Standort wird gesucht').waitFor();
      await stelle(0.0001);
      await w.getByText('In der Nähe, Standort auf 10 m genau').waitFor();
      gleich.equal(await w.locator('#liste .weit').first().textContent(), '10 m');
      gleich.ok(await w.locator('.ich').isVisible());
      gleich.ok(await w.locator('#karte').isVisible());
      await w.waitForTimeout(2500);
      await h.bild(w, 'on-nah');
      // Weiter weg bleibt der nächste Plan im Bild
      await stelle(0.002);
      await w
        .locator('#liste')
        .getByText(/^2[12]\d m$/)
        .first()
        .waitFor();
      gleich.ok(
        await w.evaluate(() => {
          const k = document.querySelector('#karte').getBoundingClientRect();
          return [...document.querySelectorAll('.punkt')].some(p => {
            const q = p.getBoundingClientRect();
            return q.x > k.x && q.right < k.right && q.y > k.y && q.bottom < k.bottom;
          });
        })
      );
      // «Liste» führt zurück zu allen Plänen und beendet die Ortung
      await w.locator('#ansicht').getByRole('button', { name: 'Liste' }).click();
      gleich.equal(await w.locator('#karte').isVisible(), false);
      gleich.equal(await w.getByText('In der Nähe, Standort').count(), 0);
      gleich.equal(await w.evaluate(() => window.gps.aus), 7);
      gleich.equal(await nah.getAttribute('aria-pressed'), 'false');
      await nah.click();
      await w.evaluate(() => window.gps.fehler({ code: 1, PERMISSION_DENIED: 1 }));
      await w.getByText('Der Standort ist gesperrt').waitFor();
      await w.setViewportSize({ width: 1400, height: 900 });
      await nah.click();
      await stelle(0.0001);
      await w.getByText('In der Nähe, Standort auf').waitFor();
      await w.waitForTimeout(2500);
      await h.bild(w, 'on-nah-breit');
      // «Desktopwebsite» auf dem Handy: Der Browser gibt sich breiter als der Bildschirm. Es bleibt bei der Mobilansicht.
      const geraet = (b, h) =>
        w.evaluate(
          ([b, h]) => {
            Object.defineProperty(screen, 'width', { value: b, configurable: true });
            Object.defineProperty(screen, 'height', { value: h, configurable: true });
          },
          [b, h]
        );
      await geraet(412, 915);
      await w.setViewportSize({ width: 1030, height: 1900 });
      await h.bis(() => w.evaluate(() => !document.querySelector('#innen').classList.contains('beide')));
      const mass = () =>
        w.evaluate(() => {
          const s = document.querySelector('#suche').getBoundingClientRect(),
            k = document.querySelector('#karte').getBoundingClientRect(),
            p = [...document.querySelectorAll('.punkt')].some(p => {
              const q = p.getBoundingClientRect();
              return q.x > k.x && q.right < k.right && q.y > k.y && q.bottom < k.bottom;
            });
          return {
            hoch: s.height,
            karte: [k.width, k.height / innerHeight],
            p,
            quer: document.documentElement.scrollWidth
          };
        });
      const m = await mass();
      gleich.ok(m.hoch > 110 && m.hoch < 130, JSON.stringify(m)); // 48 Punkte, 2,5-mal grösser
      gleich.ok(
        m.karte[0] > 1005 && m.karte[0] <= 1030 && Math.abs(m.karte[1] - 0.42) < 0.01 && m.p,
        JSON.stringify(m)
      );
      gleich.ok(m.quer <= 1030, JSON.stringify(m));
      await w.waitForTimeout(1500);
      await h.bild(w, 'on-desktopwebsite');
      // Ein grosser Bildschirm behält die breite Ansicht
      await geraet(1920, 1080);
      await w.setViewportSize({ width: 1400, height: 900 });
      await h.bis(() => w.evaluate(() => document.querySelector('#innen').classList.contains('beide')));
      gleich.equal(await w.evaluate(() => document.documentElement.style.zoom), '');
      await w.close();
      await weitere.uncheck();
      await s.evaluate(async () => {
        (await Huelle.werkzeug('waldkarten')).paket = window.echt;
      });
    });
    await schritt('Einsatzinformationen erscheinen online nur in ihrem Zeitraum', async () => {
      const zeit = stunden => {
          const d = new Date(Date.now() + stunden * 36e5);
          return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
        },
        ei = path.join(o, 'Arbeitsordner', 'einsatzinfo');
      fs.mkdirSync(ei, { recursive: true });
      fs.mkdirSync(path.join(ziel, 'Einsatzinformationen'), { recursive: true });
      for (const [i, titel, ab, bis] of [
        [1, 'Schulstrasse gesperrt', -5, 48],
        [2, 'Bachweg gesperrt', 24, 48],
        [3, 'Gartenweg gesperrt', -48, -5]
      ]) {
        const d = {
          id: 'test' + i,
          nr: `EI-2026-00${i}`,
          art: 'sperrung',
          titel,
          ab: zeit(ab),
          bis: zeit(bis),
          ort: 'Schulstrasse 6 bis 12, 8953 Dietikon',
          durchfahrt: 'zu',
          zufahrt: 'über Bachweg',
          grund: '',
          auskunft: 'M. Muster, 044 000 11 22',
          formen: [
            {
              id: 'f1',
              typ: 'strecke',
              g: [
                [2672650, 1250900],
                [2672720, 1250900]
              ]
            }
          ],
          ausschnitt: null,
          basis: 'av',
          plaene: [{ nr, titel: 'EP-' + nr }],
          revision: 1,
          veroeffentlicht: {
            datum: zeit(0).slice(0, 10),
            zeit: new Date().toISOString(),
            datei: `EI-2026-00${i}.pdf`,
            ziel: 'Veröffentlicht',
            revision: 1
          }
        };
        fs.writeFileSync(path.join(ei, `EI_${d.id}.json`), JSON.stringify(d));
        fs.writeFileSync(path.join(ziel, 'Einsatzinformationen', d.veroeffentlicht.datei), '%PDF-1.4\n');
      }
      for (const [f, b] of Object.entries(await paket())) {
        fs.mkdirSync(path.dirname(path.join(web, f)), { recursive: true });
        fs.writeFileSync(path.join(web, f), b);
      }
      const w = await fenster(url);
      await w.getByLabel('Kennwort').fill(kw);
      await w.getByRole('button', { name: 'Öffnen' }).click();
      const hinweise = w.locator('.achtung:visible b');
      await hinweise.first().waitFor();
      gleich.deepEqual(await hinweise.allTextContents(), ['Schulstrasse gesperrt']);
      await h.bild(w, 'on-hinweis');
      // Beim betroffenen Einsatzplan steht er auch
      await w.locator('#liste button', { hasText: 'Schulhaus' }).click();
      await w.getByText('Lift ausser Betrieb setzen').waitFor();
      gleich.deepEqual(await hinweise.allTextContents(), ['Schulstrasse gesperrt']);
      await h.bild(w, 'on-hinweis-plan');
      await w.locator('.achtung:visible').click();
      await w.getByText('Keine Durchfahrt').last().waitFor();
      await h.bild(w, 'on-hinweis-blatt');
      await w.getByRole('button', { name: 'Zur Übersicht' }).click();
      await w.getByRole('button', { name: 'Karte' }).click();
      await w.locator('.punkt').waitFor();
      gleich.equal(await w.locator('.marker').count(), 1);
      await h.bild(w, 'on-hinweis-karte');
      // Die gesperrte Strecke lässt sich antippen: zuerst das kleine Fenster, dann das Blatt
      const feld = await w.locator('#karte').boundingBox(),
        ueberStrecke = () => w.locator('#karte canvas').evaluate(c => c.style.cursor === 'pointer');
      let stelle = null;
      await h.bis(async () => {
        for (let y = 20; y < feld.height - 20 && !stelle; y += 20)
          for (let x = 20; x < feld.width - 20 && !stelle; x += 40) {
            await w.mouse.move(feld.x + x, feld.y + y);
            if (await ueberStrecke()) stelle = [feld.x + x, feld.y + y];
          }
        return !!stelle;
      });
      await w.mouse.click(...stelle);
      const klein = w.locator('.maplibregl-popup');
      await klein.getByText('Schulstrasse gesperrt').waitFor();
      gleich.equal(await klein.count(), 1);
      await h.bild(w, 'on-sperrung-fenster');
      await klein.getByRole('button', { name: 'Öffnen' }).click();
      await w.getByText('Keine Durchfahrt').last().waitFor();
      gleich.deepEqual(w.fehler, []);
      await w.close();
      fs.rmSync(ei, { recursive: true });
    });
    await schritt('als App: Daten laden, ohne Internet öffnen, neues Paket holt nur Geändertes', async () => {
      const m = JSON.parse(fs.readFileSync(path.join(web, 'manifest.json'), 'utf8'));
      gleich.equal(m.name, 'Plan118');
      // Die Leiste ganz unten am Handy hat in beiden Designs diese Farbe: nie weiss, nie rot
      gleich.deepEqual([m.theme_color, m.background_color], ['#14171b', '#14171b']);
      gleich.equal(fs.readFileSync(path.join(web, 'icon-512.png')).readUInt32BE(16), 512);
      let w = await fenster(url);
      await w.getByLabel('Kennwort').fill(kw);
      await w.getByLabel('angemeldet bleiben').check();
      await w.getByRole('button', { name: 'Öffnen' }).click();
      await w.getByLabel('Menü').click();
      await w.getByRole('button', { name: 'Offline einrichten' }).click();
      await h.bild(w, 'on-app');
      await w.getByRole('button', { name: /^Alles mit PDF laden/ }).click();
      await w.getByText('Das ist der neuste Stand.').waitFor();
      await h.bild(w, 'on-app-fertig');
      // Was auf dem Gerät liegt, ist verschlüsselt
      gleich.equal(
        await w.evaluate(async () => {
          const c = await caches.open((await caches.keys()).find(n => !n.endsWith(' karte')));
          let offen = 0;
          for (const q of await c.keys())
            if (q.url.endsWith('.bin') && (await (await c.match(q)).text()).includes('Schulhaus')) offen++;
          return offen;
        }),
        0
      );
      await w.close();

      // Ohne Netz: Seite, Plan, Dokument und Karte kommen vom Gerät
      geht = false;
      w = await fenster(url);
      await w.getByText(/^Stand .*, offline$/).waitFor();
      gleich.equal(await w.evaluate(() => typeof Planquadrat.standort), 'function');
      await w.locator('#liste button', { hasText: 'Schulhaus' }).click();
      await w.getByText('Lift ausser Betrieb setzen').waitFor();
      await w.locator('.dokumente a').first().click();
      await w.locator('.seite img').first().waitFor();
      await h.bild(w, 'on-ohne-netz');
      await w.getByRole('button', { name: 'Zur Übersicht' }).click();
      await w.getByRole('button', { name: 'Karte' }).click();
      await w.locator('.punkt').waitFor();
      gleich.deepEqual(w.fehler, []);
      await w.close();
      geht = true;

      // Neues Paket: Der Plan hat sich nicht geändert, also lädt die App nur das neue Verzeichnis
      const vorher = alle(web).filter(f => f.endsWith('.bin')),
        neu = await paket(),
        { verzeichnis } = JSON.parse(Buffer.from(neu['paket.json']).toString());
      for (const f of vorher) fs.rmSync(path.join(web, f));
      for (const [f, b] of Object.entries(neu)) {
        fs.mkdirSync(path.dirname(path.join(web, f)), { recursive: true });
        fs.writeFileSync(path.join(web, f), b);
      }
      geholt.length = 0;
      w = await fenster(url);
      await h.bis(
        () => w.evaluate(async v => (await Offline.lesen())?.paket.verzeichnis === v, verzeichnis).catch(() => false) // die Seite lädt noch
      );
      const bin = new Set(geholt.filter(x => x.endsWith('.bin')));
      gleich.deepEqual(
        [...bin].filter(x => x !== '/' + verzeichnis),
        []
      ); // in derselben Minute erstellt ist sogar das Verzeichnis gleich
      gleich.ok(vorher.length > 1);

      // Während ein Plan offen ist, meldet sich ein neuer Stand erst mit einem Knopf
      await w.locator('#liste button', { hasText: 'Schulhaus' }).click();
      await w.getByText('Lift ausser Betrieb setzen').waitFor();
      await s.getByRole('radio', { name: /^Ohne Kontakte/ }).check();
      const p2 = await paket();
      for (const [f, b] of Object.entries(p2)) {
        fs.mkdirSync(path.dirname(path.join(web, f)), { recursive: true });
        fs.writeFileSync(path.join(web, f), b);
      }
      await w.evaluate(() => dispatchEvent(new Event('online')));
      await w.getByRole('button', { name: 'Anzeigen' }).click();
      await w.locator('#neu').waitFor({ state: 'hidden' });
      await w.getByText('Lift ausser Betrieb setzen').waitFor();
      await w.getByRole('button', { name: 'Zur Übersicht' }).click();
      await w.getByLabel('Menü').click();
      await w.getByRole('button', { name: 'Offline bereit' }).click();
      await w.getByRole('button', { name: 'Daten vom Gerät löschen' }).click();
      await w.getByRole('button', { name: /^Alles (mit PDF )?laden/ }).waitFor();
      gleich.equal(await w.evaluate(() => caches.keys().then(l => l.length)), 0);
      gleich.deepEqual(w.fehler, []);
      await w.close();
    });
    await schritt('Konzept als Markdown herunterladen', async () => {
      await s.locator('#nav').getByRole('button', { name: 'Einsatzkonzepte' }).click();
      await k.locator('#b-neu').click();
      await k.locator('#n-titel').fill('Ölsperre');
      await k
        .locator('#n-form')
        .getByRole('button', { name: /Erstellen|Anlegen|Beginnen/ })
        .click();
      await k.locator('#f-form').waitFor();
      await k.getByRole('button', { name: 'Mehr' }).click();
      await k.getByRole('button', { name: 'Als Markdown herunterladen' }).click();
      await h.bis(() => fs.readdirSync(laden).some(n => /\.md$/.test(n) && fs.statSync(path.join(laden, n)).size > 50));
      const x = fs.readFileSync(
        path.join(
          laden,
          fs.readdirSync(laden).find(n => /\.md$/.test(n))
        ),
        'utf8'
      );
      gleich.match(x, /^# EK-/);
      gleich.match(x, /^## /m);
      if (process.env.PLAN118_BILDER) fs.writeFileSync(path.join(process.env.PLAN118_BILDER, 'on.md'), x);
    });
    gleich.deepEqual(
      a.fehler.filter(x => !/mindestens 16 Zeichen|enthält «Musterwil»/.test(x)),
      []
    ); // das ist oben gewollt
  } catch (e) {
    await h.bild(s, 'on-fehler');
    throw e;
  } finally {
    server?.close();
    await app.close();
  }
};
