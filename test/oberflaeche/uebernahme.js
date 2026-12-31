'use strict';
// Ein Arbeitsordner der früheren Einzelwerkzeuge: ohne Organisation, Gebiet und Nummernform, Abschnitte stecken in den Funkkanälen
const gleich = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  { PDFDocument } = require('pdf-lib'),
  h = require('./start');
const karte = { lon: 8.4022, lat: 47.4055, zoom: 17, basis: 'av' },
  objekt = { schema: 1, nr: '8953-048', name: 'Schulhaus', strasse: 'Schulstrasse 13', ort: '8953 Dietikon' };
module.exports = async schritt => {
  const o = h.ordner('frueher'),
    arbeit = path.join(o, 'Arbeitsordner'),
    lege = (n, d) => {
      fs.mkdirSync(path.dirname(path.join(arbeit, n)), { recursive: true });
      fs.writeFileSync(path.join(arbeit, n), JSON.stringify(d));
    },
    lies = n => JSON.parse(fs.readFileSync(path.join(arbeit, n), 'utf8'));
  fs.mkdirSync(path.join(o, 'Veröffentlicht'), { recursive: true });
  lege('einstellungen.json', {
    dienste: [],
    orte: ['8953 Dietikon'],
    pruefjahre: 2,
    basis: 'av',
    ziel: 'Veröffentlicht'
  });
  lege('daten/EP_8953-048.json', {
    ...objekt,
    bma: 'keine',
    spa: 'keine',
    alarmnet: '-',
    sofort: 'Tore schliessen',
    anhaenge: [],
    kontakte: [],
    karte: { ...karte, hydranten: true, symbole: [] },
    fotos: [null, null],
    datum: '2026-12-01',
    revision: 3
  });
  lege('feuerwehrplaene/FP_8953-048.json', {
    ...objekt,
    funk: [
      { id: 'f1', name: 'Einsatzleitung', kanal: '6' },
      { id: 'f2', name: 'FW Musterwil', kanal: '4' }
    ],
    elemente: [{ id: 's1', abschnitt: 'f2', art: 'sym', typ: 'tlf', lon: karte.lon, lat: karte.lat, rot: 0 }],
    blaetter: [
      { id: 'b1', titel: 'Abschnitt', karte, abschnitte: ['f2'], blass: false, hydranten: true, gr: 1, aus: [] }
    ],
    freigabe: null,
    datum: '2026-12-01',
    revision: 1
  });
  const a = await h.start({ ordner: [o] }),
    fpRahmen = () => a.s.frames().find(f => f.url().includes('/feuerwehrplan/'));
  try {
    await schritt(
      'Gebiet und Nummernform ergeben sich aus dem Bestand, die übrigen Einstellungen bleiben',
      async () => {
        await h.mitmachen(a, 'Anna');
        const e = lies('einstellungen.json');
        gleich.deepEqual(e.gebiet, [2668737, 1246547, 2676125, 1254450]);
        gleich.equal(e.ziel, 'Veröffentlicht');
        gleich.equal(e.nummernform, '{PLZ}-{NR:3}');
      }
    );
    await schritt('Einsatzplan mit bisheriger Nummer öffnen und veröffentlichen', async () => {
      await a.s.getByRole('button', { name: 'Einsatzpläne', exact: true }).click();
      await a.rahmen().evaluate(() => Werkzeug.oeffneNr('8953-048'));
      gleich.equal(await a.t.locator('[name=nr]').inputValue(), '8953-048');
      gleich.equal(await a.t.locator('[name=sofort]').inputValue(), 'Tore schliessen');
      await a.t.locator('#b-speichern').click();
      await h.meldung(a.t, /Veröffentlicht in Dietikon/);
    });
    await schritt('Karte bei allen gewählten Plänen umstellen, Ausschnitt und Zeichen bleiben', async () => {
      const vorher = lies('daten/EP_8953-048.json');
      lege('daten/EP_8953-049.json', {
        ...vorher,
        nr: '8953-049',
        uid: 'zweiter',
        uebernahme: true,
        veroeffentlicht: undefined
      });
      await a.t.locator('#b-zurueck').click();
      await a.rahmen().evaluate(() => listeLaden());
      await a.t.locator('#alle').check();
      await a.t.locator('#b-m-karte').click();
      await a.t.locator('#b-kartenserie').click();
      await a.t.getByRole('button', { name: 'Umstellen', exact: true }).click();
      await h.meldung(a.t, /2 von 2 Einsatzplänen haben jetzt die Karte «AV farbig»/);
      for (const nr of ['8953-048', '8953-049']) {
        const p = lies(`daten/EP_${nr}.json`);
        gleich.deepEqual(p.karte, { ...vorher.karte, basis: 'avf', gewaehlt: true });
        gleich.equal(p.pdfOffen, true);
        gleich.equal(p.sofort, 'Tore schliessen');
      }
      // Auch ein übernommener, noch nicht geprüfter Plan behält die gewählte Karte
      gleich.deepEqual(await a.rahmen().evaluate(() => auswahl().map(p => p.karte.basis)), ['avf', 'avf']);
      await a.t.locator('#b-m-karte').click();
      await a.t.locator('#b-kartenserie').click();
      await h.meldung(a.t, /haben schon die Karte/);
      await h.bild(a.s, 'serie-karte');
      // Mehrere gleichzeitig: jeder genau einmal, ein Fehler hält die übrigen nicht auf
      const l = await a.rahmen().evaluate(async () => {
        const da = [];
        let jetzt = 0,
          meist = 0;
        const fehler = reihe(
          'Probe',
          [1, 2, 3, 4, 5, 6, 7].map(i => ({ nr: '8953-00' + i, name: 'Plan ' + i })),
          async p => {
            meist = Math.max(meist, ++jetzt);
            await new Promise(r => setTimeout(r, 400));
            jetzt--;
            if (p.nr.endsWith('3')) throw new Error('kaputt');
            da.push(p.nr);
          },
          3
        );
        await new Promise(r => setTimeout(r, 200));
        const logo = document.querySelector('#d-lauf .lader');
        return {
          logo: logo.complete && logo.naturalWidth > 0,
          fehler: (await fehler).length,
          n: new Set(da).size,
          meist
        };
      });
      gleich.deepEqual(l, { logo: true, fehler: 1, n: 6, meist: 3 });
    });
    await schritt('Veröffentlichen läuft im Hintergrund, die Bedienung bleibt frei', async () => {
      const r = a.rahmen(),
        kasten = a.t.locator('#hintergrund');
      lege('daten/EP_8953-050.json', {
        ...lies('daten/EP_8953-049.json'),
        nr: '8953-050',
        uid: 'dritter',
        uebernahme: undefined,
        dokumente: 'BMA_8953-050_BMA-Orientierungsplan_Register\nSchlüsselliste beim Hauswart',
        anhaenge: [
          { typ: 'FP', datei: 'FP_8953-050_Feuerwehrplan.pdf', zusatz: '' },
          { typ: 'BMA', datei: 'BMA_8953-050_BMA-Orientierungsplan_EXTERN-Blatt 1-6.pdf', zusatz: 'EXTERN-Blatt 1-6' },
          { typ: 'BMA', datei: 'BMA_8953-050_BMA-Orientierungsplan_Register.pdf' },
          { typ: 'GR', datei: 'GR_8953-050_Grundriss_Gebaeudedetailplaene.pdf', zusatz: 'Gebaeudedetailplaene' },
          { typ: 'ZS', datei: 'ZS_8953-050_Zufahrt und Stellflächen_Anfahrtsplan.pdf', zusatz: 'Anfahrtsplan' },
          {
            typ: 'WL',
            datei: 'WL_8953-050_Werkleitungsplan_Entwaesserungs und Oekologieplan.pdf',
            zusatz: 'Entwaesserungs und Oekologieplan'
          },
          { typ: 'DOK', datei: 'DOK_8953-050_Vorgehen bei Auslösung.docx', zusatz: 'Vorgehen bei Auslösung' }
        ]
      });
      const blatt = await PDFDocument.create();
      blatt.addPage([595, 842]);
      const pdf = await blatt.save();
      for (const x of lies('daten/EP_8953-050.json').anhaenge) {
        fs.mkdirSync(path.join(o, 'Arbeitsordner/anhaenge/8953-050'), { recursive: true });
        fs.writeFileSync(path.join(o, 'Arbeitsordner/anhaenge/8953-050', x.datei), pdf);
      }
      await r.evaluate(() => listeLaden());
      // Lesbare Titel statt Dateinamen
      gleich.deepEqual(await r.evaluate(() => dokListe(plaene.find(p => p.nr === '8953-050')).split('\n')), [
        'Feuerwehrplan',
        'BMA-Orientierungsplan: EXTERN-Blatt 1-6',
        'BMA-Orientierungsplan: Register',
        'Grundriss: Gebäudedetailpläne',
        'Zufahrt und Stellflächen: Anfahrtsplan',
        'Werkleitungsplan: Entwässerungs und Ökologieplan',
        'Vorgehen bei Auslösung',
        'Schlüsselliste beim Hauswart'
      ]);
      await a.t.locator('#alle').check();
      await a.t.locator('#b-aktual').click();
      await a.t.getByRole('button', { name: 'Veröffentlichen', exact: true }).click();
      await kasten.getByText('Du kannst weiterarbeiten').waitFor();
      // Ein Plan in Arbeit lässt sich nicht öffnen, und schliessen geht nicht ohne Rückfrage
      gleich.equal(
        await r.evaluate(async () => {
          let p;
          while (!(p = plaene.find(p => inArbeit.has(p.nr)))) await new Promise(r => setTimeout(r, 5));
          oeffne(p, false);
          return doc;
        }),
        null
      );
      gleich.match(await a.s.evaluate(() => Huelle.gesichert().catch(e => e.message)), /läuft noch/);
      await a.s.getByRole('button', { name: 'Startseite' }).click();
      await a.s
        .locator('#n-hintergrund')
        .getByText(/Veröffentlichen: \d von 3/)
        .waitFor();
      await h.bild(a.s, 'hintergrund-start');
      // Die Zeile auf der Übersicht führt in die Liste
      await a.s.locator('.werkzeugzeile h2').first().click();
      await kasten.getByText('3 von 3 Einsatzplänen veröffentlicht.').waitFor({ timeout: 90000 }); // langsam unter Windows
      await h.bild(a.s, 'hintergrund-fertig');
      gleich.equal(await a.s.locator('#n-hintergrund').isVisible(), false);
      for (const nr of ['8953-048', '8953-049', '8953-050']) {
        const p = lies(`daten/EP_${nr}.json`);
        gleich.equal(p.pdfOffen, false);
        gleich.ok(
          fs.existsSync(path.join(o, 'Veröffentlicht', ...p.veroeffentlicht.ordner, `EP_${nr}_Einsatzplan.pdf`))
        );
        gleich.equal(await r.evaluate(nr => plaene.find(p => p.nr === nr).revision, nr), p.revision);
      }
      await kasten.getByRole('button', { name: 'Schliessen' }).click();
      // Das veröffentlichte PDF direkt aus der Liste
      await a.t.getByRole('button', { name: 'PDF öffnen: EP-8953-048' }).click();
      await a.t.locator('#d-vor[open]').waitFor();
      gleich.match(
        await a.t.locator('#vor-titel').textContent(),
        /^EP-8953-048 .*, veröffentlicht am \d\d\.\d\d\.\d{4}$/
      );
      gleich.equal(await r.evaluate(async () => (await (await fetch($('vor').src)).text()).slice(0, 4)), '%PDF');
      gleich.equal(await r.evaluate(() => doc), null);
      if (process.env.PLAN118_BILDER) await a.s.waitForTimeout(4000);
      await h.bild(a.s, 'pdf-offen');
      await a.t.getByRole('button', { name: 'Nur Einsatzplan' }).click();
      await a.t.locator('#vor-ep[aria-pressed=true]').waitFor();
      await a.t.locator('#b-vzu').click();
      await h.bild(a.s, 'pdf-liste');
      if (process.env.PLAN118_BILDER)
        fs.cpSync(
          path.join(o, 'Veröffentlicht', ...lies('daten/EP_8953-050.json').veroeffentlicht.ordner),
          path.join(process.env.PLAN118_BILDER, 'pdf-050'),
          { recursive: true }
        );
    });
    await schritt('Schlüsselquittung: ablegen, erstellen, ändern, verwerfen, alles nur intern', async () => {
      const dok = path.join(arbeit, 'quittungen'),
        plan = () => lies('daten/EP_8953-048.json'),
        liste = a.t.locator('#q-liste li'),
        feld = (n, i = 0) => a.t.locator(`#q-schluessel [data-k=${n}]`).nth(i),
        zu = async () => {
          await a.t.locator('#d-vor[open]').waitFor();
          await a.t.locator('#b-vzu').click();
        },
        ablegen = async name => {
          const [wahl] = await Promise.all([a.s.waitForEvent('filechooser'), a.t.locator('#b-q-ablegen').click()]);
          const pdf = Buffer.from(await PDFDocument.create().then(p => (p.addPage(), p.save())));
          await wahl.setFiles([{ name, mimeType: 'application/pdf', buffer: pdf }]);
          await liste.getByText(name).waitFor();
        };
      if (await a.t.locator('#b-zurueck').isVisible()) await a.t.locator('#b-zurueck').click();
      await a.rahmen().evaluate(() => Werkzeug.oeffneNr('8953-048'));
      gleich.equal(await a.t.locator('#b-speichern').isDisabled(), true);
      await ablegen('Quittung Verwaltung.pdf');
      await liste.getByRole('button', { name: 'Quittung Verwaltung.pdf', exact: true }).click();
      await a.t.locator('#vor-titel').getByText('Quittung Verwaltung.pdf').waitFor();
      await zu();
      await a.t.locator('#b-q-neu').click();
      await a.t.locator('#q-ja').click();
      await h.meldung(a.t, /mindestens einen Schlüssel/);
      await feld('nr').fill('4');
      await feld('anlage').fill('Musterschliess <1234>');
      await feld('funktion').fill('Hauptschlüssel');
      await a.t.locator('#q-dazu').click();
      await feld('nr', 1).fill('5');
      await a.t.locator('#q-datum').fill('2026-12-30');
      await a.t.locator('#q-von').fill('Peter Muster, Muster Immobilien AG');
      await h.bild(a.s, 'quittung-fenster');
      await a.t.locator('#q-ja').click();
      await a.t.locator('#d-vor[open]').waitFor();
      await h.bild(a.s, 'quittung-pdf');
      const blatt = await a.rahmen().evaluate(async () => {
        const b = new Uint8Array(await (await fetch(document.getElementById('vor').src)).arrayBuffer());
        return btoa(b.reduce((t, x) => t + String.fromCharCode(x), ''));
      });
      gleich.equal((await PDFDocument.load(Buffer.from(blatt, 'base64'))).getPageCount(), 1);
      if (process.env.PLAN118_BILDER)
        fs.writeFileSync(path.join(process.env.PLAN118_BILDER, 'quittung.pdf'), Buffer.from(blatt, 'base64'));
      await zu();
      await liste.getByRole('button', { name: 'Ändern' }).click();
      gleich.equal(await feld('nr', 1).inputValue(), '5');
      await feld('nr', 1).fill('6');
      await a.t.locator('#q-ja').click();
      await zu();
      await h.bis(() => plan().quittungen?.[1]?.angaben.schluessel[1].nr === '6');
      gleich.equal(plan().quittungen.length, 2);
      gleich.equal(plan().quittungen[1].angaben.schluessel[0].anlage, 'Musterschliess <1234>');
      await a.t.locator('#quittungen').scrollIntoViewIfNeeded();
      await h.bild(a.s, 'quittung-liste');
      // Der Einsatzplan selbst ist unverändert, darum muss man ihn nicht neu veröffentlichen
      gleich.equal(await a.t.locator('#b-speichern').isDisabled(), true);
      // Verwerfen nimmt nur weg, was seit dem Öffnen dazukam, samt Datei
      await a.t.locator('#b-zurueck').click();
      await a.rahmen().evaluate(() => Werkzeug.oeffneNr('8953-048'));
      await ablegen('Irrtum.pdf');
      await h.bis(() => plan().quittungen.length === 3);
      await a.t.locator('#b-verwerfen').click();
      await a.t.locator('#f-ja').click();
      await h.bis(() => plan().quittungen.length === 2);
      await h.bis(() => fs.readdirSync(dok).length === 1);
      await a.t.getByLabel('«Quittung Verwaltung.pdf» löschen').click();
      await a.t.locator('#f-ja').click();
      await h.bis(() => plan().quittungen.length === 1 && !fs.readdirSync(dok).length);
      const alles = fs.readdirSync(path.join(o, 'Veröffentlicht'), { recursive: true });
      gleich.ok(!alles.some(n => /quittung/i.test(n)));
      await a.t.locator('#b-zurueck').click();
      await a.t.locator('#suche').fill('musterschliess');
      await a.t.getByText('Schulhaus').first().waitFor();
      await a.t.locator('#suche').fill('');
    });
    await schritt('Geöffneter Plan und fremde Änderung: nichts wird überschrieben', async () => {
      const r = a.rahmen(),
        vorher = lies('daten/EP_8953-048.json');
      // Das Veröffentlichen liest den Plan nochmals, bevor es etwas ablegt. Dort wartet es, bis Bertas Änderung da ist.
      await r.evaluate(() => {
        const text = File.prototype.text,
          gelegt = new Promise(f => (window.gelegt = f));
        let n = 0;
        File.prototype.text = async function () {
          if (this.name === 'EP_8953-048.json' && ++n > 1) await gelegt;
          return text.call(this);
        };
        window.textZurueck = () => (File.prototype.text = text);
      });
      await a.t.locator('#b-aktual').click();
      await a.t.getByRole('button', { name: 'Veröffentlichen', exact: true }).click();
      await r.evaluate(() => {
        inArbeit.clear();
        oeffne(structuredClone(plaene.find(p => p.nr === '8953-050')), false);
      });
      // Jemand anderes speichert, während das PDF entsteht
      lege('daten/EP_8953-048.json', { ...vorher, sofort: 'Von Berta', revision: vorher.revision + 5 });
      await r.evaluate(() => window.gelegt());
      await a.t.locator('#hg-knopf').getByText('Schliessen').waitFor({ timeout: 90000 });
      const p = lies('daten/EP_8953-048.json');
      gleich.equal(p.sofort, 'Von Berta');
      gleich.ok(p.revision > vorher.revision + 5);
      await r.evaluate(() => window.textZurueck());
      await a.t.locator('#hg-knopf').click();
      await a.t.locator('#b-zurueck').click();
    });
    await schritt('Feuerwehrplan: benutzte Funkkanäle werden zu Abschnitten', async () => {
      await a.s.getByRole('button', { name: 'Feuerwehrpläne', exact: true }).click();
      const f = a.s.frameLocator('#w-feuerwehrplan');
      await f.getByText('Schulhaus').first().waitFor();
      await fpRahmen().evaluate(() => Werkzeug.oeffneNr('8953-048'));
      await f.locator('#b-zurueck').waitFor();
      gleich.deepEqual(await fpRahmen().evaluate(() => doc.abschnitte), [
        { id: 'f2', name: 'FW Musterwil', funk: 'f2' }
      ]);
    });
    // Der Nachbau der Vermessung ist beim ersten Mal absichtlich überlastet
    gleich.deepEqual(
      a.fehler.filter(f => !/502 \(Bad Gateway\)/.test(f)),
      []
    );
  } catch (e) {
    await h.bild(a.s, 'fehler-uebernahme');
    console.log(a.fehler.slice(0, 6));
    throw e;
  } finally {
    await a.app.close();
  }
};
