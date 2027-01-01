'use strict';
// Ein Konzept aus Word oder PDF einlesen, fehlende Angaben ergänzen und als Entwurf anlegen
const gleich = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  { strToU8, unzipSync, zipSync } = require('fflate'),
  { PDFDocument, StandardFonts } = require('pdf-lib'),
  h = require('./start');

const NS =
    'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture" xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape"',
  MM = 36000,
  p = (t, { fett, gross, stil, liste } = {}, mehr = '') =>
    `<w:p><w:pPr>${stil ? `<w:pStyle w:val="${stil}"/>` : ''}${liste ? '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>' : ''}</w:pPr><w:r><w:rPr>${fett ? '<w:b/>' : ''}${gross ? `<w:sz w:val="${gross}"/>` : ''}</w:rPr><w:t>${t}</w:t></w:r>${mehr}</w:p>`,
  tab = (...zeilen) =>
    `<w:tbl><w:tblGrid>${zeilen[0].map(() => '<w:gridCol w:w="3000"/>').join('')}</w:tblGrid>${zeilen
      .map(z => `<w:tr>${z.map(c => `<w:tc>${c}</w:tc>`).join('')}</w:tr>`)
      .join('')}</w:tbl>`,
  bild = (b, hoch) =>
    `<w:r><w:drawing><wp:inline><wp:extent cx="${b * MM}" cy="${hoch * MM}"/><pic:blipFill><a:blip r:embed="r1"/></pic:blipFill></wp:inline></w:drawing></w:r>`,
  // Ein Strich quer durch die Mitte des Bildes
  strich = `<w:r><w:drawing><wp:anchor><wp:positionH relativeFrom="column"><wp:posOffset>${40 * MM}</wp:posOffset></wp:positionH><wp:positionV relativeFrom="paragraph"><wp:posOffset>${40 * MM}</wp:posOffset></wp:positionV><wp:extent cx="${80 * MM}" cy="0"/><wps:wsp><wps:spPr><a:prstGeom prst="line"/><a:ln><a:solidFill><a:srgbClr val="FF0000"/></a:solidFill></a:ln></wps:spPr></wps:wsp></wp:anchor></w:drawing></w:r>`,
  docx = (inhalt, png) =>
    Buffer.from(
      zipSync({
        'word/document.xml': strToU8(`<w:document ${NS}><w:body>${inhalt}</w:body></w:document>`),
        'word/numbering.xml': strToU8(
          `<w:numbering ${NS}><w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>`
        ),
        'word/styles.xml': strToU8(
          `<w:styles ${NS}><w:style w:type="paragraph" w:styleId="berschrift1"><w:name w:val="heading 1"/></w:style></w:styles>`
        ),
        'word/_rels/document.xml.rels': strToU8(
          '<Relationships><Relationship Id="r1" Target="media/b.png"/></Relationships>'
        ),
        'word/media/b.png': png
      })
    );

module.exports = async schritt => {
  const o = h.ordner('ke'),
    arbeit = path.join(o, 'Arbeitsordner'),
    lies = n => JSON.parse(fs.readFileSync(path.join(arbeit, 'einsatzkonzepte', n + '.json'), 'utf8')),
    a = await h.start({ ordner: [o] }),
    { s, k } = a,
    d = k.locator('#d-uebernehmen'),
    geben = async (name, buffer) => {
      const [wahl] = await Promise.all([
        s.waitForEvent('filechooser'),
        d.getByRole('button', { name: 'Word oder PDF wählen' }).click()
      ]);
      await wahl.setFiles({ name, mimeType: 'application/octet-stream', buffer });
    },
    feld = n => d.getByRole('textbox', { name: n, exact: true }),
    anlegen = async nr => {
      await d.getByRole('button', { name: 'Als Entwurf anlegen' }).click();
      await h.meldung(k, new RegExp(`${nr} ist als Entwurf angelegt`));
      await h.bis(() => fs.existsSync(path.join(arbeit, 'einsatzkonzepte', nr + '.json')));
    };
  try {
    await h.einrichten(a);
    const png = await s.evaluate(async () => {
      const c = new OffscreenCanvas(400, 200),
        z = c.getContext('2d');
      z.fillStyle = '#9ac';
      z.fillRect(0, 0, 400, 200);
      return [...new Uint8Array(await (await c.convertToBlob()).arrayBuffer())];
    });
    await s.locator('#nav').getByRole('button', { name: 'Einsatzkonzepte', exact: true }).click();
    await schritt('Alte und fremde Dateien: klare Meldung, das Fenster bleibt offen', async () => {
      await k.locator('#b-neu').click();
      await k.locator('#n-import').click();
      await geben('alt.doc', Buffer.from('x'));
      await h.meldung(k, /alte Word-Format/);
      await geben('kaputt.docx', Buffer.from('x'));
      await h.meldung(k, /lässt sich nicht lesen/);
      await geben('kaputt.pdf', Buffer.from('x'));
      await h.meldung(k, /PDF lässt sich nicht lesen/);
    });
    await schritt('Word: Titel, Aufträge, Karte mit Strich und Tabelle kommen an ihren Platz', async () => {
      const auftrag = (n, ort) =>
        p(`Sperre ${n}`, { fett: 1 }) +
        p(ort, { fett: 1 }) +
        tab([p('Karte:', { fett: 1 }) + p('', {}, bild(160, 80) + strich)]) +
        tab([p('Was:', { fett: 1 })], [p('Sperre setzen')]) +
        tab([p('Womit:', { fett: 1 })], [p('2 Sperren', { liste: 1 }) + p('Seil', { liste: 1 })]);
      await geben(
        'Oelsperre.docx',
        docx(
          p('Feuerwehr Musterwil') +
            p('Konzept') +
            p('Ölsperre Dorfbach', { fett: 1, gross: 48 }) +
            p('Version 2.1') +
            p('Sicherheit', { stil: 'berschrift1' }) +
            p('Schwimmweste tragen', { liste: 1 }) +
            p('Nie allein', { liste: 1 }) +
            p('Zufahrt Werkhof', { stil: 'berschrift1' }) +
            p('Schlüssel beim Werkmeister holen {F-ELZ}') +
            auftrag(1, 'Schulsteg') +
            auftrag(2, 'Mühle') +
            p('Kontrolle', { stil: 'berschrift1' }) +
            tab([p('Ort', { fett: 1 }), p('Zeit', { fett: 1 })], [p('Schulsteg'), p('')], [p(''), p('')]),
          new Uint8Array(png)
        )
      );
      await d.getByText('Noch das Wichtigste').waitFor();
      await h.bild(s, 'ke-fenster');
      gleich.equal(await feld('Titel').inputValue(), 'Ölsperre Dorfbach');
      gleich.equal(await feld('Sicherheit').inputValue(), 'Schwimmweste tragen\nNie allein');
      gleich.equal(await d.locator('.import-stand.fehlt').count(), 3);
      gleich.deepEqual(await d.locator('.import-teile b').allTextContents(), [
        'Zufahrt Werkhof',
        'Sperre 1: Schulsteg',
        'Sperre 2: Mühle',
        'Kontrolle'
      ]);
      gleich.deepEqual(await d.locator('.import-hinweise li').allTextContents(), [
        'Der Briefkopf (Feuerwehr Musterwil)'
      ]);
    });
    await schritt('Das Fenster ergänzt Fehlendes, hängt Teile um und lässt weg', async () => {
      await d.locator('.import-feld', { hasText: 'Auslöser' }).getByRole('button').click();
      gleich.match(await feld('Auslöser').inputValue(), /Öl/);
      await feld('Auftrag').fill('Öl zurückhalten');
      const wohin = d.getByRole('combobox', { name: /Zufahrt Werkhof/ });
      await wohin.selectOption({ label: 'Seite 1: Sofortmassnahmen' });
      gleich.equal(await feld('Sofortmassnahmen').inputValue(), 'Schlüssel beim Werkmeister holen F-ELZ');
      await wohin.selectOption({ label: 'Eigener Baustein' });
      gleich.equal(await feld('Sofortmassnahmen').inputValue(), '');
      await wohin.selectOption({ label: 'Seite 1: Sofortmassnahmen' });
      await d.getByRole('combobox', { name: /Sperre 2/ }).selectOption({ label: 'Weglassen' });
      await anlegen('EK-01');
      await h.bis(() => Object.keys(lies('EK-01').bilder || {}).length === 1);
      const e = lies('EK-01');
      gleich.equal(e.titel, 'Ölsperre Dorfbach');
      gleich.equal(e.freigabe, null);
      gleich.deepEqual(
        e.seite1.abschnitte.map(x => x.text),
        ['Schlüssel beim Werkmeister holen F-ELZ', 'Schwimmweste tragen\nNie allein']
      );
      gleich.equal(e.seite1.zeilen[1].text, 'Öl zurückhalten');
      gleich.deepEqual(
        e.bausteine.map(b => [b.typ, b.titel]),
        [
          ['blatt', 'Sperre 1: Schulsteg'],
          ['tabelle', 'Kontrolle']
        ]
      );
      const [b, t] = e.bausteine;
      gleich.deepEqual(
        b.abschnitte.map(x => [x.titel, x.art, x.text]),
        [
          ['Was:', 'text', 'Sperre setzen'],
          ['Womit:', 'haken', '2 Sperren\nSeil']
        ]
      );
      // Das Bild ist 160 mal 80 mm, der Strich geht von einem Viertel bis drei Viertel durch die Mitte
      gleich.deepEqual(
        b.karte.el.map(x => [x.art, x.pts, x.farbe]),
        [
          [
            'strich',
            [
              [-250, 0],
              [250, 0]
            ],
            '#ff0000'
          ]
        ]
      );
      gleich.deepEqual([t.spalten.map(x => x.t), t.zeilen, t.leer], [['Ort', 'Zeit'], [['Schulsteg', '']], 1]);
      await h.bild(s, 'ke-konzept');
      await k.locator('#b-zurueck').click();
    });
    await schritt('PDF: die Seiten kommen unverändert dazu', async () => {
      const pdf = await PDFDocument.create(),
        schrift = await pdf.embedFont(StandardFonts.Helvetica);
      for (const [t, masse] of [
        ['Hochwasser Musterwil', [595, 842]],
        ['Lageplan', [842, 595]]
      ]) {
        const seite = pdf.addPage(masse);
        seite.drawText(t, { x: 60, y: 500, size: 28, font: schrift });
        seite.drawText('Kleiner Text', { x: 60, y: 400, size: 11, font: schrift });
      }
      await h.mehr(k, 'b-import');
      await geben('hw.pdf', Buffer.from(await pdf.save()));
      await d.getByText('Noch das Wichtigste').waitFor();
      gleich.equal(await feld('Titel').inputValue(), 'Hochwasser Musterwil');
      await anlegen('EK-02');
      await h.bis(() => Object.keys(lies('EK-02').bilder || {}).length === 2);
      const e = lies('EK-02');
      gleich.equal(e.art, 'Hochwasser');
      gleich.deepEqual(
        e.bausteine.map(b => [b.typ, b.titel, b.format, b.karte.eigen]),
        [
          ['karte', 'Hochwasser Musterwil', 'a4h', true],
          ['karte', 'Lageplan', 'a4q', true]
        ]
      );
      await k.locator('#b-zurueck').click();
    });
    await schritt(
      'PDF mit Text, auch aus einer Texterkennung: füllt Seite 1 und lässt sich als Text übernehmen',
      async () => {
        const pdf = async scan => {
          const d = await PDFDocument.create(),
            [normal, fett] = await Promise.all(
              [StandardFonts.Helvetica, StandardFonts.HelveticaBold].map(f => d.embedFont(f))
            ),
            b = await d.embedPng(new Uint8Array(png));
          for (const n of [1, 2, 3]) {
            const seite = d.addPage([595, 842]),
              t = (text, x, y, size = 11, font = normal) =>
                seite.drawText(text, { x, y, size, font: scan ? normal : font, opacity: scan ? 0 : 1 });
            // Ein Scan ist ein Bild über die ganze Seite
            if (scan) seite.drawImage(b, { x: 0, y: 0, width: 595, height: 842 });
            t('Feuerwehr Musterwil', 60, 800);
            t(`Seite ${n} von 3`, 60, 30);
            if (n === 1) {
              t('Ölsperre Dorfbach', 60, 740, 24, fett);
              t('Sicherheit', 60, 700, 14, fett);
              t(scan ? 'e Schwimmweste tragen' : '• Schwimmweste tragen', 60, 680);
              t(scan ? '« Nie allein' : '• Nie allein', 60, 664);
              t('Lage', 60, 630, 14, fett);
              t(
                'Der Dorfbach fliesst mitten durch das Dorf und unter der Strasse hindurch zum Fluss. Dort ist die Strö-',
                60,
                610
              );
              t('mung stark.', 60, 596);
            }
            if (n === 2) {
              t('Sperre 1: Schulsteg', 60, 740, 14, fett);
              if (!scan) seite.drawImage(b, { x: 60, y: 500, width: 400, height: 200 });
              t('Was:', 60, 470, 11, fett);
              t('Sperre setzen', 60, 454);
              t('Womit:', 60, 430, 11, fett);
              t('• 2 Sperren', 60, 414);
            }
            if (n === 3) {
              t('Kontrolle', 60, 740, 14, fett);
              [
                ['Ort', 'Zeit', 'Wer'],
                ['Schulsteg', '08:00', 'Muster'],
                ['Mühle', '09:00', 'Beispiel']
              ].forEach((z, i) => z.forEach((c, j) => t(c, 60 + j * 150, 710 - i * 18, 11, i ? normal : fett)));
            }
          }
          return Buffer.from(await d.save());
        };
        const teile = () => d.locator('.import-teile b').allTextContents();
        await h.mehr(k, 'b-import');
        for (const scan of [true, false]) {
          await geben('text.pdf', await pdf(scan));
          await d.getByText('Noch das Wichtigste').waitFor();
          gleich.equal(await feld('Titel').inputValue(), 'Ölsperre Dorfbach');
          gleich.equal(await feld('Sicherheit').inputValue(), 'Schwimmweste tragen\nNie allein');
          gleich.equal((await teile()).length, 3);
          await d.getByRole('radio', { name: /Text zum Bearbeiten/ }).check();
          // Auf einem Scan sind die Bilder nur auf der ganzen Seite zu haben
          gleich.equal(await d.getByText('Seite als Bild').count(), scan ? 3 : 0);
          if (scan) await d.getByRole('button', { name: 'Andere Datei' }).click();
        }
        await h.bild(s, 'ke-pdf');
        gleich.deepEqual(await teile(), ['Lage', 'Sperre 1: Schulsteg', 'Kontrolle']);
        await anlegen('EK-03');
        await h.bis(() => Object.keys(lies('EK-03').bilder || {}).length === 1);
        const [lage, sperre, kontrolle] = lies('EK-03').bausteine;
        gleich.match(lage.einleitung, /Dort ist die Strömung stark\.$/);
        gleich.deepEqual(
          sperre.abschnitte.map(x => [x.titel, x.text]),
          [
            ['Was:', 'Sperre setzen'],
            ['Womit:', '2 Sperren']
          ]
        );
        gleich.ok(sperre.karte.eigen);
        gleich.deepEqual(
          [kontrolle.spalten.map(x => x.t), kontrolle.zeilen],
          [
            ['Ort', 'Zeit', 'Wer'],
            [
              ['Schulsteg', '08:00', 'Muster'],
              ['Mühle', '09:00', 'Beispiel']
            ]
          ]
        );
        await k.locator('#b-zurueck').click();
      }
    );
    await schritt('Word-Vorlage: jede Art lässt sich wieder einlesen, Unausgefülltes zählt als fehlend', async () => {
      const r = s.frames().find(x => x.url().includes('/einsatzkonzept/'));
      await r.evaluate(() => {
        const alt = URL.createObjectURL;
        URL.createObjectURL = b => ((window.geladen = b), alt.call(URL, b));
        HTMLAnchorElement.prototype.click = () => {};
      });
      await h.mehr(k, 'b-import');
      const fehlt = {};
      for (const art of ['oel', 'hw', 'ntp', 'leer']) {
        await d.locator('select').selectOption(art);
        await d.getByRole('button', { name: 'Word-Vorlage herunterladen' }).click();
        const b = Buffer.from(await r.evaluate(async () => [...new Uint8Array(await window.geladen.arrayBuffer())]));
        gleich.ok(unzipSync(b)['[Content_Types].xml']);
        await geben(art + '.docx', b);
        await d.getByText('Aus dem Dokument:').waitFor();
        gleich.equal(await d.locator('.import-hinweise').count(), 0, art);
        fehlt[art] = await d.locator('.import-stand.fehlt').count();
        await d.getByRole('button', { name: 'Andere Datei' }).click();
      }
      gleich.deepEqual(fehlt, { oel: 0, hw: 3, ntp: 3, leer: 4 });
    });
    gleich.deepEqual(
      a.fehler.filter(x => !/alte Word-Format|lässt sich nicht lesen|InvalidPDF/i.test(x)),
      []
    );
  } catch (e) {
    await h.bild(s, 'fehler-ke');
    console.log(a.fehler.slice(0, 8));
    throw e;
  } finally {
    await a.app.close();
  }
};
