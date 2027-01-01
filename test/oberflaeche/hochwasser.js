'use strict';
// Einsatzplan Hochwasser: Gemeinde laden, Vorschläge prüfen, Aufträge, Einsatz, Pakete, veröffentlichen und online
const gleich = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  fflate = require('fflate'),
  { PDFDocument } = require('pdf-lib'),
  h = require('./start');
module.exports = async schritt => {
  const o = h.ordner('hw'),
    hw = path.join(o, 'Arbeitsordner', 'hochwasser'),
    ziel = path.join(o, 'Veröffentlicht', 'Einsatzpläne Hochwasser', 'Dietikon'),
    plan = () => JSON.parse(fs.readFileSync(path.join(hw, 'HW_243.json'), 'utf8')),
    seiten = async b => (await PDFDocument.load(b)).getPageCount(),
    a = await h.start({ ordner: [o] }),
    { app, s, hw: w } = a,
    // Ganz heruntergeladen, wenn das Ende der Datei da ist
    geladen = n => {
      const p = path.join(o, n);
      return fs.existsSync(p) && /%%EOF|PK\x05\x06/.test(fs.readFileSync(p).subarray(-60).toString('latin1'));
    },
    teil = n => w.locator('#teile').getByRole('button', { name: n }).click(),
    zeile = t => w.locator('.zeilenknopf', { hasText: t }).click(),
    // Klick auf eine Stelle der Karte in LV95
    klick = async (x, y) => {
      const b = await w.locator('#punkte').boundingBox(),
        [q, p] = await a
          .hwRahmen()
          .evaluate(([x, y]) => [(x - V.m[0]) / V.mpp + V.w / 2, V.h / 2 - (y - V.m[1]) / V.mpp], [x, y]);
      await s.mouse.click(b.x + q, b.y + p);
    };
  try {
    await h.einrichten(a);
    await schritt('eine Gemeinde ausserhalb des Kantons Zürich gibt es nicht', async () => {
      await s.getByRole('button', { name: 'Neuer Hochwasserplan' }).click();
      await w.getByLabel('Gemeinde').fill('Nirgendwo');
      await w.getByRole('button', { name: 'Laden', exact: true }).click();
      await h.meldung(w, /keine Gemeinde im Kanton Zürich/);
      a.fehler.length = 0; // Die Ablehnung steht auch in der Konsole
    });
    await schritt('Karte laden, Vorschläge aus Wassertiefen, Schwachstellen und Gebäuderegister', async () => {
      await w.getByRole('button', { name: 'Neue Gemeinde' }).click();
      await w.getByLabel('Gemeinde').fill('Dietikon');
      await w.getByRole('button', { name: 'Laden', exact: true }).click();
      await w.getByText('Wo sind Probleme zu erwarten?').waitFor({ timeout: 60000 });
      await h.kopfEnde(w);
      const namen = await w.locator('.zeilenknopf .was b').allTextContents();
      gleich.ok(
        namen.some(n => /^Dorfbach/.test(n)),
        namen.join()
      );
      gleich.ok(
        namen.some(n => /Schulstrasse 6/.test(n)),
        namen.join()
      );
      gleich.ok(
        namen.some(n => /^Untergeschoss/.test(n)),
        namen.join()
      );
      // Das Kloster liegt in einer Enklave. Dort ist beim Extremhochwasser nur die Fläche bekannt.
      await zeile('Kloster Au');
      await w
        .locator('.genauer .stufen')
        .getByText(/EHQ.*nass, Tiefe offen/)
        .waitFor();
      await w.getByText(/Entwurf «Kulturgut schützen Kloster Au»/).waitFor();
      await zeile('Kloster Au');
      await w.getByLabel('Wassertiefe auf der Karte').selectOption('regen');
      gleich.deepEqual(
        await a.hwRahmen().evaluate(() => [karte.regenAn([2672230, 1251230]), karte.tief.regen[3].length]),
        [4, 1]
      );
      await w.getByLabel('Wassertiefe auf der Karte').selectOption('300');
      gleich.equal(await a.hwRahmen().evaluate(() => karte.pfeile.length), 1);
      // Jenseits der Kantonsgrenze kommen Häuser und Strassen vom Bund
      gleich.ok(
        await a.hwRahmen().evaluate(
          () =>
            karte.fern.wege.length === 1 &&
            karte.ebenen.haus
              .map(f => f[1])
              .join('')
              .match(/M/g).length > 1
        )
      );
      gleich.ok(fs.statSync(path.join(hw, 'HW_243.karte')).size > 100);
      gleich.deepEqual([plan().gemeinde.name, plan().blatt.format, plan().blatt.mst], ['Dietikon', 'A3', 5000]);
      await h.bild(s, 'hw-vorschlaege');
    });
    await schritt('auf einem scharfen Bildschirm liegt die Karte genau unter den Punkten', async () => {
      const c = await s.context().newCDPSession(s);
      await c.send('Emulation.setDeviceMetricsOverride', {
        width: 1500,
        height: 900,
        deviceScaleFactor: 2,
        mobile: false
      });
      await h.bis(() => a.hwRahmen().evaluate(() => $('ebene').width === Math.round(V.w * 2)));
      gleich.deepEqual(await w.locator('#ebene').boundingBox(), await w.locator('#punkte').boundingBox());
      await c.send('Emulation.clearDeviceMetricsOverride');
      await h.bis(() => a.hwRahmen().evaluate(() => $('ebene').width === Math.round(V.w)));
    });
    await schritt('«Ja» legt Auftrag und Schutzgut an, «Nein» und «Vor Ort prüfen» bleiben gemerkt', async () => {
      await zeile('Dorfbach');
      await w.getByRole('button', { name: 'Ja', exact: true }).click();
      await zeile('Schulstrasse 6');
      gleich.match(await w.locator('.genauer .stufen').textContent(), /HQ300.25 bis 0.5 m.*HQ1000.75 bis 1 m/);
      await w.getByRole('button', { name: 'Ja', exact: true }).click();
      await zeile('Untergeschoss');
      await w.getByRole('button', { name: 'Vor Ort prüfen' }).click();
      await h.gespeichert(w);
      await h.bis(() => Object.keys(plan().antworten).length === 3);
      const d = plan();
      gleich.deepEqual(
        d.auftraege.map(x => [x.titel.split(' ')[0], x.phase]),
        [
          ['Beobachtung', 'gelb'],
          ['Evakuierung', 'rot']
        ]
      );
      gleich.equal(d.schutz.length, 1);
      gleich.equal(d.schutz[0].t[300], 5);
    });
    await schritt('eine Massnahme für mehrere Vorschläge, je Phase ein Auftrag, dann zurück', async () => {
      await zeile('Schulstrasse 6');
      const nah = w.locator('.gemeinsam');
      await nah.locator('summary').click();
      await nah.getByLabel(/Untergeschoss/).check();
      await nah.getByRole('button', { name: '2 Vorschläge mit einer Massnahme erledigen' }).click();
      await w.locator('.zeilenknopf', { hasText: 'Erledigt mit «Evakuierung' }).waitFor();
      await w.getByLabel('Baustein Phase Orange').selectOption({ label: 'Auspumpen' });
      await w.getByRole('button', { name: 'Auftrag in Phase Orange hinzufügen' }).click();
      await w.locator('.stelle').getByText('Auspumpen').first().waitFor();
      await h.bild(s, 'hw-gemeinsam');
      await h.bis(() => plan().auftraege.length === 3);
      const [, e, p] = plan().auftraege;
      gleich.equal(e.deckt.length, 1);
      gleich.equal(plan().antworten[e.deckt[0]], 'ja');
      gleich.deepEqual([p.phase, p.stelle, p.baustein], ['orange', e.aus, 'auspumpen']);
      gleich.notEqual(p.w, e.w);
      await w.getByRole('button', { name: 'Rückgängig' }).click();
      await w.getByRole('button', { name: 'Rückgängig' }).click();
      await h.bis(() => plan().auftraege.length === 2 && !plan().auftraege[1].deckt?.length);
    });
    await schritt('eigener Punkt: Plan118 nennt mögliche Gründe', async () => {
      await w.getByRole('button', { name: '+ Eigener Punkt' }).click();
      await a.hwRahmen().evaluate(() => {
        V.m = [2671820, 1251000];
        V.mpp = 0.5;
        male();
      });
      await klick(2671830, 1251015);
      await w.getByLabel('Was ist hier schon passiert?').fill('Keller voll <2021>');
      await w
        .locator('.gruende')
        .getByText(/Schwachstelle am Gewässer/)
        .waitFor();
      await w
        .locator('.gruende')
        .getByText(/ab HQ30 Wasser/)
        .waitFor();
      await h.bild(s, 'hw-eigen');
      await h.bis(() => plan().eigene[0]?.text === 'Keller voll <2021>');
      await w.getByRole('button', { name: 'Punkt löschen' }).click();
      await w.locator('#d-frage').getByRole('button', { name: 'Löschen' }).click();
      await h.bis(() => plan().eigene.length === 0);
    });
    await schritt('Workshop: Karte und Liste, beide nicht im Dossier', async () => {
      await w.getByRole('button', { name: 'Für Workshop drucken' }).click();
      await w.locator('#vor[src^=blob]').waitFor();
      gleich.match(await w.locator('#vor-wahl option:checked').textContent(), /^Workshop, Karte/);
      await w.getByRole('button', { name: 'Schliessen' }).click();
    });
    await schritt('Auftrag auf der Karte setzen, Posten mit Foto, Zeichen, rückgängig', async () => {
      await teil('Aufträge');
      await w.getByRole('button', { name: '+ Auftrag' }).click();
      await a.hwRahmen().evaluate(() => {
        V.m = [2672000, 1251000];
        V.mpp = 0.5;
        male();
      });
      await klick(2672100, 1251000);
      await w.getByLabel('Titel').fill('Linienschutz <Bachweg>');
      await w.getByLabel('Was', { exact: true }).fill('Sandsäcke legen');
      await w.getByLabel('Material, je Zeile').fill('50 Sandsäcke\n2 Tauchpumpen');
      await w.getByRole('button', { name: 'Objektschutz', exact: true }).click();
      await klick(2672110, 1251010);
      await w.getByRole('button', { name: '+ Posten' }).click();
      await klick(2672080, 1250990);
      await w.getByLabel('Posten 1').fill('Pegel ablesen');
      const foto = s.waitForEvent('filechooser');
      await w.getByRole('button', { name: 'Foto wählen' }).click();
      await (await foto).setFiles(path.join(__dirname, '../../docs/bilder/startseite.webp'));
      await w.locator('.foto img').waitFor();
      await h.bis(() => plan().auftraege[2]?.posten[0]?.foto);
      const x = plan().auftraege[2];
      gleich.deepEqual(x.p.map(Math.round), [2672100, 1251000]);
      gleich.equal(x.zeichen[0].sym, 'objektschutz');
      gleich.ok(fs.existsSync(path.join(hw, 'fotos', x.posten[0].foto + '.jpg')));
      const viele = s.waitForEvent('filechooser');
      await w.getByRole('button', { name: '+ Bilder' }).click();
      await (
        await viele
      ).setFiles(['startseite', 'titel'].map(n => path.join(__dirname, `../../docs/bilder/${n}.webp`)));
      await w.getByLabel('Bild 2').fill('Zufahrt');
      await h.bis(() => plan().auftraege[2].bilder[1]?.text === 'Zufahrt');
      await h.bild(s, 'hw-auftrag');
      await w.getByRole('button', { name: '+ Posten' }).click();
      await klick(2672060, 1250990);
      gleich.equal(await w.getByLabel(/^Posten \d/).count(), 2);
      await w.getByRole('button', { name: 'Rückgängig' }).click();
      gleich.equal(await w.getByLabel(/^Posten \d/).count(), 1);
    });
    await schritt('Aufträge ziehen: Die Nummern folgen der Reihenfolge', async () => {
      const zeilen = w.locator('.eintrag'),
        titel = () => plan().auftraege.map(x => x.titel),
        vorher = titel(),
        phasen = () => Object.fromEntries(plan().auftraege.map(x => [x.titel, x.phase])),
        phasenVorher = phasen();
      // Ziehen über die Phasen hinweg ändert nur die Nummer
      gleich.notEqual(phasenVorher[vorher[0]], phasenVorher[vorher[2]]);
      await w.locator('.eintrag.an > .zeilenknopf').click();
      await w.locator('.eintrag[draggable=true]').nth(2).waitFor();
      // Nach Phase gruppiert: zwischen den Gruppen lässt sich nichts ablegen, die Nummern zählen durch
      const koepfe = await w.locator('.gruppenkopf').allTextContents();
      gleich.equal(koepfe.length, new Set(Object.values(phasenVorher)).size);
      gleich.match(koepfe[0], /^Phase (Gelb|Orange)/);
      await h.bild(s, 'hw-gruppen');
      await zeilen.filter({ hasText: vorher[2] }).dragTo(zeilen.filter({ hasText: vorher[0] }));
      gleich.deepEqual([titel(), phasen()], [vorher, phasenVorher]);
      await w.getByRole('button', { name: 'Nach Nummer' }).click();
      gleich.equal(await w.locator('.gruppenkopf').count(), 0);
      const ziehen = zeilen.filter({ hasText: vorher[2] });
      await ziehen.dragTo(zeilen.filter({ hasText: vorher[0] }), { targetPosition: { x: 80, y: 4 } });
      await h.bis(() => titel()[0] === vorher[2]);
      gleich.deepEqual(titel(), [vorher[2], vorher[0], vorher[1]]);
      gleich.deepEqual(phasen(), phasenVorher);
      await h.bild(s, 'hw-ziehen');
      gleich.match(await zeilen.filter({ hasText: vorher[2] }).textContent(), /^1/);
      gleich.match(await zeilen.filter({ hasText: vorher[0] }).textContent(), /^2/);
      await w.getByRole('button', { name: 'Rückgängig' }).click();
      await h.bis(() => titel()[2] === vorher[2]);
      await w.getByRole('button', { name: 'Nach Phase' }).click();
      await w.locator('.gruppenkopf').first().waitFor();
    });
    await schritt('Schutzgut bewerten, Mittel gegen Bestand, Notfallroute', async () => {
      await teil('Schutzgüter');
      await zeile('Schulstrasse 6');
      await w.getByLabel('Bewertung').selectOption('hotspot');
      await teil('Mittel');
      await w.getByLabel('Bestand Sandsäcke').fill('20');
      await w.getByText('30 fehlen').waitFor();
      await teil('Karte');
      await w.getByRole('button', { name: 'Strassen anklicken' }).click();
      await klick(2672000, 1250970);
      await w.locator('.marken').getByText('Bachweg').waitFor();
      await h.bis(() => plan().routen[0] === 'Bachweg' && plan().bestand['Sandsäcke'] === 20);
      // Fliesspfeile des Kantons nur auf Wunsch
      await a.hwRahmen().evaluate(() => {
        V.m = [2671900, 1251000];
        male();
      });
      const pfeile = w.locator('#punkte path[fill="#1c2f9c"]');
      gleich.equal(await pfeile.count(), 0);
      await w.getByLabel('Fliesspfeile aus der Gefahrenkarte').selectOption('ja');
      await h.bis(async () => (await pfeile.count()) === 1);
      await h.bis(() => plan().fliesspfeile === 'ja');
      await w.getByLabel('Hintergrund der gedruckten Karten').selectOption('1000');
      await h.bis(() => plan().tiefe === 1000);
      await h.bild(s, 'hw-karte');
    });
    await schritt('Masse, Richtwert für Sandsäcke, Übung mit gemessener Zeit, Beilagen', async () => {
      await teil('Aufträge');
      await zeile('Linienschutz');
      await w.getByLabel('Länge in m').fill('100');
      await w.getByLabel('Höhe in m').fill('0.5');
      await w.getByLabel('Aufbauzeit in min').fill('60');
      await w.getByText(/rund 3.500 Sandsäcke/).waitFor();
      await w.getByLabel('Hintergrund auf diesem Blatt').selectOption('regen');
      await h.bis(() => plan().auftraege[2].tiefe === 'regen' && plan().auftraege[2].laenge === '100');
      await teil('Ausbildung');
      await zeile('Linienschutz');
      await w.getByRole('button', { name: 'Übung eintragen' }).click();
      await w.getByLabel('Aufbauzeit in Minuten').fill('35');
      await w.getByLabel('Was hat gefehlt').fill('Schaufeln <2>');
      await h.bis(() => plan().auftraege[2].uebungen?.[0]?.lehren === 'Schaufeln <2>');
      await h.bild(s, 'hw-ausbildung');
      await w.getByRole('button', { name: 'Übungsblatt ansehen' }).click();
      await w.locator('#vor[src^=blob]').waitFor();
      gleich.match(await w.locator('#vor-wahl option:checked').textContent(), /^Übungsblatt 3, Linienschutz/);
      // Risikokarte, Mitteltabelle, Konzept, drei Übungsblätter, Schwachstellen, Früherkennung und fünf Karten
      const werte = await w.locator('#vor-wahl option').evaluateAll(l => l.map(o => o.value));
      gleich.equal(werte.filter(i => /^(ueb-|gd-|risiko|mitteltabelle|konzept)/.test(i)).length, 13);
      await w.getByRole('button', { name: 'Schliessen' }).click();
    });
    await schritt('PDF ansehen zeigt das Blatt, an dem man arbeitet', async () => {
      await teil('Aufträge');
      await zeile('Linienschutz');
      await w.getByRole('button', { name: 'PDF ansehen' }).click();
      await w.locator('#vor[src^=blob]').waitFor();
      gleich.match(await w.locator('#vor-wahl option:checked').textContent(), /^Auftragsblatt 3, Linienschutz/);
      gleich.equal(
        await a
          .hwRahmen()
          .evaluate(async () => (await PDFLib.PDFDocument.load(await pdfDatei()[0].arrayBuffer())).getPageCount()),
        2
      );
      await w.getByRole('button', { name: 'Schliessen' }).click();
    });
    await schritt('das Druckfenster führt nichts aus und lädt nichts nach', async () => {
      const gefragt = await a.hwRahmen().evaluate(async () => {
        const n = await auftrag(
          'drucken',
          '<body><script>document.title=1</script><img src="https://example.ch/x.png"><iframe src="file:///etc/hosts"></iframe><img src="file://server/x.png">Text</body>'
        );
        return new Uint8Array(n).length;
      });
      gleich.ok(gefragt > 500 && gefragt < 60000);
      gleich.equal(fs.readdirSync(require('node:os').tmpdir()).filter(n => n.startsWith('plan118-druck-')).length, 0);
    });
    await schritt('Gesamtpaket als ZIP und PDF mit neun Registern', async () => {
      await teil('Pakete');
      const lade = async (name, datei) => {
        await w.getByRole('button', { name }).click();
        await w.getByRole('button', { name: 'Erstellen', exact: true }).click();
        await h.meldung(w, /^Fertig$/);
        await h.bis(() => geladen(datei));
        return fs.readFileSync(path.join(o, datei));
      };
      await app.evaluate(({ session }, d) => {
        session.defaultSession.on('will-download', (_, x) => {
          x.setSavePath(d + '/' + x.getFilename());
        });
      }, o);
      await w.getByRole('button', { name: 'Gefährdungsdossier erstellen' }).click();
      await h.meldung(w, /^Fertig$/);
      // Ohne UTF-8 in der Umgebung heisst eine Datei mit Umlaut nur «download»
      const gd = () => fs.readdirSync(o).find(n => /^(Gefährdungsdossier Hochwasser Dietikon\.pdf|download)$/.test(n));
      await h.bis(() => gd() && geladen(gd()));
      gleich.equal(await seiten(fs.readFileSync(path.join(o, gd()))), 7);
      const z = await lade('ZIP erstellen', 'Einsatzplanung Hochwasser Dietikon.zip');
      const l = Object.keys(fflate.unzipSync(z));
      gleich.ok(
        l.includes('Interventionskarte.pdf') && l.includes('Aufträge/Auftrag 3 Linienschutz -Bachweg-.pdf'),
        l.join()
      );
      const p = await lade('PDF mit Register erstellen', 'Einsatzplanung Hochwasser Dietikon.pdf');
      // Deckblatt, 9 Register, Ablauf, Meldeweg, 3 Karten, Schutzgüter, 4 Seiten Aufträge, Mittel, Mitteltabelle, Formular, Konzept mit 2 Seiten
      gleich.equal(await seiten(p), 25);
      if (process.env.PLAN118_BILDER) fs.writeFileSync(path.join(process.env.PLAN118_BILDER, 'hw-ordner.pdf'), p);
    });
    await schritt('veröffentlichen legt alles ab, ein gelöschter Auftrag verschwindet beim nächsten Mal', async () => {
      const pub = async () => {
        await w.getByRole('button', { name: 'Veröffentlichen', exact: true }).first().click();
        await w.locator('#d-frage').getByRole('button', { name: 'Veröffentlichen' }).click();
        await h.meldung(w, /PDF veröffentlicht in/);
      };
      await pub();
      gleich.equal(fs.readdirSync(path.join(ziel, 'Aufträge')).length, 3);
      await w.getByText(/^Veröffentlicht am/).waitFor();
      await h.bis(() => w.locator('#b-pub').isDisabled());
      await teil('Aufträge');
      await zeile('Evakuierung');
      await w.locator('.genauer').getByRole('button', { name: 'Löschen' }).click();
      await w.locator('#d-frage').getByRole('button', { name: 'Löschen' }).click();
      await w.getByText(/^Seit dem Veröffentlichen/).waitFor();
      await pub();
      await w.getByText(/^Veröffentlicht am/).waitFor();
      gleich.deepEqual(fs.readdirSync(path.join(ziel, 'Aufträge')).sort(), [
        'Auftrag 1 Beobachtung Dorfbach.pdf',
        'Auftrag 2 Linienschutz -Bachweg-.pdf'
      ]);
    });
    await schritt(
      'im Einsatz Phase und Auftrag auslösen, der Verlauf wird abgelegt, der Plan bleibt aktuell',
      async () => {
        await teil('Einsatz');
        await w.getByRole('button', { name: 'Übung beginnen' }).click();
        await w.getByRole('button', { name: 'Gelb', exact: true }).click();
        await w.getByRole('button', { name: 'Auslösen' }).click();
        await w.getByRole('button', { name: 'Erledigt', exact: true }).waitFor();
        await w.getByLabel('Meldung oder Entscheid').fill('Pegel steigt');
        await s.keyboard.press('Enter');
        await w.locator('.verlauf').getByText('Pegel steigt').waitFor();
        gleich.equal(await w.locator('.verlauf li').count(), 4);
        await h.bild(s, 'hw-einsatz');
        await w.getByRole('button', { name: 'Übung beenden' }).click();
        await w.getByRole('button', { name: 'Beenden', exact: true }).click();
        await h.meldung(w, /^Verlauf abgelegt/);
        gleich.equal(fs.readdirSync(path.join(ziel, 'Verlauf')).length, 1);
        await w.getByText(/^Veröffentlicht am/).waitFor();
      }
    );
    await schritt('Online-Paket: Phasen, Aufträge mit Karte und Foto, PDF verlinkt', async () => {
      await w.getByRole('button', { name: 'Liste' }).click();
      await w.locator('#tab').getByText('Aktuell').waitFor();
      const { l, weg } = await a.hwRahmen().evaluate(async () => {
        const { l, weg } = await Werkzeug.paket();
        return {
          weg,
          l: await Promise.all(
            l.map(async x => ({
              gruppe: x.gruppe,
              pos: x.pos,
              blatt: await x.blatt(),
              pdf: await Promise.all(x.pdf.map(async p => [p.name, p.art, (await p.hole()).size > 1000]))
            }))
          )
        };
      });
      gleich.deepEqual(weg, []);
      gleich.equal(l[0].gruppe, 'Einsatzpläne Hochwasser');
      gleich.ok(Math.abs(l[0].pos[0] - 8.4) < 0.1 && Math.abs(l[0].pos[1] - 47.4) < 0.1, l[0].pos.join());
      const t = l[0].blatt.teile;
      gleich.equal(t.filter(x => x.a === 'titel').length, 3);
      gleich.equal(t.filter(x => x.a === 'bild').length, 6); // Übersicht, zwei Aufträge, drei Bilder
      gleich.ok(t.filter(x => x.a === 'bild').every(x => x.src.startsWith('data:image/')));
      gleich.ok(l[0].pdf.length >= 7 && l[0].pdf.every(p => p[2]), JSON.stringify(l[0].pdf));
      if (process.env.PLAN118_BILDER)
        t.filter(x => x.a === 'bild').forEach((x, i) =>
          fs.writeFileSync(
            path.join(process.env.PLAN118_BILDER, `hw-online-${i}.jpg`),
            Buffer.from(x.src.split(',')[1], 'base64')
          )
        );
    });
    await schritt('Bausteine der Organisation anpassen, ausschalten und neu anlegen', async () => {
      await s.getByRole('button', { name: 'Einstellungen' }).click();
      await s.locator('#e-inhalt .einstwahl button', { hasText: 'Hochwasserpläne' }).click();
      await zeile('Objektschutz');
      await w.getByLabel('Standort Material').fill('Depot 2');
      await w.getByRole('button', { name: 'Speichern' }).click();
      await h.meldung(w, /^Gespeichert/);
      await zeile('Linienschutz');
      await w.getByRole('button', { name: 'Nicht verwenden' }).click();
      await w.locator('.zeilenknopf', { hasText: 'Ausgeschaltet' }).waitFor();
      await w.getByRole('button', { name: 'Baustein für Phase Rot hinzufügen' }).click();
      await w.getByLabel('Titel').fill('Sirene {ort}');
      await h.bild(s, 'hw-bausteine');
      await w.getByRole('button', { name: 'Speichern' }).click();
      await w.locator('.zeilenknopf', { hasText: 'Sirene' }).waitFor();
      const l = JSON.parse(fs.readFileSync(path.join(o, 'Arbeitsordner', 'einstellungen.json'), 'utf8')).hwBausteine;
      gleich.deepEqual(
        l.map(b => [b.titel, b.standort || '', !!b.aus]),
        [
          ['Objektschutz {ort}', 'Depot 2', false],
          ['Linienschutz {ort}', '', true],
          ['Sirene {ort}', '', false]
        ]
      );
      await s.getByRole('button', { name: 'Hochwasserpläne' }).first().click();
    });
    await schritt('löschen nimmt Karte und Fotos mit', async () => {
      await w.locator('#tab').getByRole('button', { name: 'Löschen' }).click();
      await w.locator('#d-frage').getByRole('button', { name: 'Löschen' }).click();
      await w.getByText('Noch kein Hochwasserplan').waitFor();
      gleich.deepEqual(fs.readdirSync(hw), ['fotos']);
      gleich.deepEqual(fs.readdirSync(path.join(hw, 'fotos')), []);
    });
    gleich.deepEqual(a.fehler, []);
  } catch (e) {
    await h.bild(s, 'hw-fehler');
    console.log(a.fehler.slice(0, 5));
    throw e;
  } finally {
    await app.close().catch(() => {});
    fs.rmSync(o, { recursive: true, force: true });
  }
};
