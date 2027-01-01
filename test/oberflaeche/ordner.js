'use strict';
// Zwei Personen arbeiten im selben Ordner
const gleich = require('node:assert/strict'),
  fs = require('node:fs'),
  http = require('node:http'),
  path = require('node:path'),
  { PDFDocument } = require('pdf-lib'),
  h = require('./start');
module.exports = async schritt => {
  const o = h.ordner('gemeinsam'),
    daten = path.join(o, 'Arbeitsordner', 'daten'),
    lies = n => JSON.parse(fs.readFileSync(path.join(o, 'Arbeitsordner', n), 'utf8')),
    nummern = () => fs.readdirSync(path.join(o, 'Arbeitsordner', 'nummern'));
  const a = await h.start({ ordner: [o] }),
    b = await h.start({ ordner: [o] });
  try {
    await schritt('Einrichtung legt beide Ordner und die Einstellungen an', async () => {
      await h.einrichten(a);
      gleich.deepEqual(fs.readdirSync(o).sort(), ['Arbeitsordner', 'Veröffentlicht']);
      const e = lies('einstellungen.json');
      gleich.equal(e.org.name, 'Feuerwehr Musterwil');
      gleich.deepEqual(e.gebiet, [2668737, 1246547, 2676125, 1254450]);
      gleich.equal(e.nummernform, '{PLZ}-{NR:4}');
    });
    await schritt('zweite Person übernimmt alles', async () => {
      await h.mitmachen(b, 'Beat');
      gleich.match(await b.s.locator('nav .org').textContent(), /Musterwil/);
    });
    await schritt('gleichzeitig begonnene Pläne bekommen verschiedene Nummern', async () => {
      const n = await Promise.all([h.neuerPlan(a, 'Schulhaus'), h.neuerPlan(b, 'Werkhof')]);
      gleich.deepEqual([...n].sort(), ['8953-0001', '8953-0002']);
    });
    await schritt('eine Nummer, die jemand anderes gerade braucht, wird abgelehnt', async () => {
      const n = await a.t.locator('[name=nr]').inputValue();
      await b.t.locator('[name=nr]').fill(n.replace('000', '00'));
      await b.t.locator('[name=nr]').blur();
      await b.t
        .locator('#nr-stand')
        .getByText(/ist gerade bei Anna in Arbeit|gibt es schon \(Schulhaus\)/)
        .waitFor();
    });
    await schritt('speichert von selbst, veröffentlichen auf Knopfdruck', async () => {
      await b.t.locator('[name=nr]').fill('8953-20');
      await b.t.locator('[name=nr]').blur();
      await h.gespeichert(b.t);
      gleich.equal(await b.t.locator('[name=nr]').inputValue(), '8953-0020');
      await a.t.locator('#b-speichern').click();
      await h.meldung(a.t, /Veröffentlicht in Dietikon/);
      gleich.deepEqual(
        fs.readdirSync(daten).sort(),
        ['EP_8953-0020.json', `EP_${await a.t.locator('[name=nr]').inputValue()}.json`].sort()
      );
      await h.bis(() => !nummern().length);
      const nr = await a.t.locator('[name=nr]').inputValue(),
        pdf = await PDFDocument.load(
          fs.readFileSync(path.join(o, 'Veröffentlicht', 'Dietikon', 'Schulstrasse', '13', `EP_${nr}_Einsatzplan.pdf`))
        );
      gleich.equal(pdf.getAuthor(), 'Feuerwehr Musterwil');
      gleich.equal(pdf.getTitle(), `EP-${nr} Schulhaus`);
    });
    await schritt('«Veröffentlichen» ist grau, bis wieder etwas geändert ist', async () => {
      const k = a.t.locator('#b-speichern'),
        nutzung = a.t.locator('[name=nutzung]');
      await a.t.locator('#stand').getByText('Seither keine Änderungen.').waitFor();
      gleich.equal(await k.isDisabled(), true);
      gleich.match(await k.getAttribute('title'), /nichts geändert/);
      await nutzung.pressSequentially('S');
      gleich.equal(await k.isDisabled(), false);
      gleich.equal(await k.getAttribute('title'), '');
      await h.gespeichert(a.t);
      gleich.equal(await k.isDisabled(), false);
      await k.click();
      await h.meldung(a.t, /Veröffentlicht in Dietikon/);
      await h.bis(() => k.isDisabled());
    });
    await schritt('ein gespeicherter neuer Plan kann noch eine andere Nummer bekommen', async () => {
      const f = b.t.locator('[name=nr]');
      await f.fill('8953-0044');
      await f.blur();
      await b.t.locator('#titel').getByText('EP-8953-0044').waitFor();
      gleich.ok(
        fs.readdirSync(daten).includes('EP_8953-0044.json') && !fs.readdirSync(daten).includes('EP_8953-0020.json')
      );
      await f.fill('8953-20');
      await f.blur();
      await b.t.locator('#titel').getByText('EP-8953-0020').waitFor();
      gleich.equal(fs.readdirSync(daten).length, 2);
      await h.bis(() => !nummern().length);
    });
    await schritt('Änderungen verwerfen bringt den Stand beim Öffnen zurück', async () => {
      await b.t.locator('#b-zurueck').click();
      await b.t.locator('#v-liste').waitFor();
      await b.rahmen().evaluate(() => Werkzeug.oeffneNr('8953-0020'));
      await b.t.locator('[name=nutzung]').fill('Irrtum');
      await h.gespeichert(b.t);
      gleich.equal(lies('daten/EP_8953-0020.json').nutzung, 'Irrtum');
      await b.t.getByRole('button', { name: 'Änderungen verwerfen' }).click();
      await b.t.locator('#f-ja').click();
      await h.meldung(b.t, 'verworfen');
      gleich.equal(lies('daten/EP_8953-0020.json').nutzung, '');
      gleich.equal(await b.t.locator('[name=nutzung]').inputValue(), '');
    });
    await schritt('ein langsam gezogenes Zeichen wird am richtigen Ort gespeichert', async () => {
      await b.t.locator('#teile').getByText('Karte').click();
      const m = b.s.mouse,
        k = await b.t.locator('#ebene').boundingBox(),
        x = k.x + k.width / 2,
        y = k.y + k.height / 2,
        ort = () => lies('daten/EP_8953-0020.json').karte.symbole[0].lon,
        vorher = ort();
      await m.move(x, y);
      await m.down();
      await m.move(x + 40, y, { steps: 4 });
      await b.s.waitForTimeout(3200);
      gleich.equal(ort(), vorher);
      await m.move(x + 120, y, { steps: 4 });
      await m.up();
      await h.gespeichert(b.t);
      gleich.equal(ort(), await b.rahmen().evaluate(() => doc.karte.symbole[0].lon));
      gleich.ok(ort() > vorher);
      await b.t.locator('#teile').getByText('Angaben').click();
    });
    await schritt('arbeiten zwei am selben Plan, wird nichts still überschrieben', async () => {
      const f = path.join(daten, 'EP_8953-0020.json'),
        p = lies('daten/EP_8953-0020.json');
      fs.writeFileSync(
        f,
        JSON.stringify({ ...p, revision: p.revision + 1, bearbeitetVon: 'Anna', hinweise: 'Von Anna' })
      );
      await b.t.locator('[name=nutzung]').fill('Von Beat');
      await b.t.locator('#f-text').getByText('Anna hat diesen Plan inzwischen geändert').waitFor();
      await b.t.locator('#f-nein').click();
      await b.t.locator('#sicher').getByText('Nicht gespeichert, weil jemand anderes').waitFor();
      gleich.equal(lies('daten/EP_8953-0020.json').hinweise, 'Von Anna');
      await b.t.locator('#b-zurueck').click();
      await b.t.locator('#f-nein').click();
      await b.t.locator('#f-text').getByText('verwerfen?').waitFor();
      await b.t.locator('#f-ja').click();
      await b.t.locator('#v-liste').waitFor();
      gleich.equal(lies('daten/EP_8953-0020.json').hinweise, 'Von Anna');
    });
    await schritt('eine vergebene Nummer wird auch dreistellig erkannt', async () => {
      await b.s.getByRole('button', { name: 'Startseite' }).click();
      await b.s.locator('.liste .nr').getByText('EP-8953-0020').waitFor();
      await h.neuerPlan(b, 'Doppelt');
      await b.t.locator('[name=nr]').fill('8953-020');
      await b.t.locator('[name=nr]').blur();
      await b.t.locator('#nr-stand').getByText('EP-8953-0020 gibt es schon (Werkhof)').waitFor();
      await h.bis(() => !nummern().length);
    });
    await schritt('wer einen neuen Plan verlässt, gibt die Nummer frei', async () => {
      await b.t.locator('[name=name]').fill('');
      await b.t.locator('[name=nr]').fill('8953-0030');
      await b.t.locator('[name=nr]').blur();
      await b.t.locator('#nr-stand').getByText('Reserviert').waitFor();
      gleich.equal(nummern().length, 1);
      await b.t.locator('#b-zurueck').click();
      await b.t.locator('#f-ja').click();
      await b.t.locator('#v-liste').waitFor();
      await h.bis(() => !nummern().length);
    });
    await schritt(
      'zwei Pläne mit derselben Nummer: beide bleiben, veröffentlichen ist gesperrt, einer bekommt eine neue',
      async () => {
        const p = JSON.parse(fs.readFileSync(path.join(daten, 'EP_8953-0020.json')));
        fs.writeFileSync(
          path.join(daten, 'EP_8953-0020 (1).json'),
          JSON.stringify({
            ...p,
            uid: 'fremd',
            name: 'Turnhalle',
            anhaenge: [{ typ: 'DOK', datei: 'DOK_8953-0020_Diverses.txt' }]
          })
        );
        fs.mkdirSync(path.join(o, 'Arbeitsordner', 'anhaenge', '8953-0020'), { recursive: true });
        fs.writeFileSync(
          path.join(o, 'Arbeitsordner', 'anhaenge', '8953-0020', 'DOK_8953-0020_Diverses.txt'),
          'Anhang'
        );
        await b.rahmen().evaluate(() => listeLaden());
        await b.t.locator('#doppelbalken').waitFor();
        gleich.match(await b.t.locator('#doppel-liste').textContent(), /EP-8953-0020.*Werkhof.*Turnhalle/);
        await b.rahmen().evaluate(() => Werkzeug.oeffneNr('8953-0020'));
        await b.t.locator('#b-speichern').click();
        await h.meldung(b.t, /gibt es doppelt, auch für «Turnhalle»/);
        await b.t.locator('#b-zurueck').click();
        if (await b.t.locator('#f-ja').isVisible()) await b.t.locator('#f-ja').click();
        // Dem Plan mit dem richtigen Dateinamen eine neue Nummer geben: Der andere muss danach dessen Dateinamen tragen
        await b.t.getByRole('button', { name: /^Werkhof.*neue Nummer/ }).click();
        await b.t.locator('#f-ja').click();
        await h.meldung(b.t, /heisst jetzt EP-8953-0021/);
        gleich.ok(fs.readdirSync(daten).includes('EP_8953-0021.json'));
        gleich.equal(lies('daten/EP_8953-0020.json').name, 'Turnhalle');
        gleich.ok(!fs.readdirSync(daten).some(n => n.includes('(')));
        gleich.equal(await b.t.locator('#doppelbalken').isVisible(), false);
      }
    );
    await schritt('eine Kopie desselben Plans gilt nicht als doppelte Nummer', async () => {
      const f = path.join(daten, 'EP_8953-0021 (1).json');
      fs.copyFileSync(path.join(daten, 'EP_8953-0021.json'), f);
      await b.rahmen().evaluate(() => listeLaden());
      await h.meldung(b.t, /bitte prüfen/);
      gleich.equal(await b.t.locator('#doppelbalken').isVisible(), false);
      fs.rmSync(f);
    });
    await schritt(
      'Einstellungen: Organisation und Nummernform gelten für alle, nichts anderes geht verloren',
      async () => {
        await h.einstellung(a.s, 'Organisation');
        await a.s.locator('#e-inhalt').getByLabel('Name').fill('Feuerwehr Beispiel');
        await a.s.getByRole('button', { name: 'Blau' }).click();
        await a.s.getByRole('button', { name: 'Speichern' }).click();
        await a.s.getByText('Gespeichert.').waitFor();
        await h.einstellung(b.s, 'Ortschaften und Nummern');
        await b.s.getByLabel(/Form der Plannummer/).fill('{PLZ}{NR}');
        await b.s.getByText('braucht es ein Trennzeichen').waitFor();
        await b.s.getByLabel(/Form der Plannummer/).fill('{ART}-{PLZ}-{NR:3}');
        await b.s.getByRole('button', { name: 'Speichern' }).click();
        await b.s.getByText('Gespeichert.').waitFor();
        const e = lies('einstellungen.json');
        gleich.equal(e.org.name, 'Feuerwehr Beispiel');
        gleich.equal(e.org.farbe, '#0b5cab');
        gleich.equal(e.nummernform, '{ART}-{PLZ}-{NR:3}');
        // Zweite Ortschaft über den Vorschlag, danach wieder entfernen
        await b.s.getByRole('button', { name: 'Ortschaft hinzufügen' }).click();
        await b.s.getByLabel('Ortschaft 2', { exact: true }).pressSequentially('dieti');
        await b.s.getByRole('option').first().waitFor();
        gleich.deepEqual(await b.s.getByRole('option').allTextContents(), ['8953 Dietikon', '8962 Bergdietikon']);
        await h.bild(b.s, 'orte');
        await b.s.getByLabel('Ortschaft 2', { exact: true }).press('ArrowDown');
        await b.s.getByLabel('Ortschaft 2', { exact: true }).press('ArrowDown');
        await b.s.getByLabel('Ortschaft 2', { exact: true }).press('Enter');
        gleich.equal(await b.s.getByLabel('Ortschaft 2', { exact: true }).inputValue(), '8962 Bergdietikon');
        await b.s.getByLabel('Ortschaft 2 entfernen').click();
        gleich.equal(await b.s.getByRole('combobox').count(), 1);
        gleich.equal(await h.neuerPlan(b, 'Neue Form'), 'EP-8953-001');
        gleich.match(await b.t.locator('#titel').textContent(), /^EP-8953-001 /);
      }
    );
    await schritt('Einstellungen von zwei Computern überschreiben sich nicht', async () => {
      for (const x of [a, b]) {
        await h.einstellung(x.s, 'Einsatzpläne');
        await x.s.getByLabel('Fotos vom Schlüsselrohr').waitFor();
      }
      // Beide Seiten sind offen. Anna ändert die Fotos, danach Beat nur die Karte.
      const speichern = async x => {
        await x.s.locator('#e-inhalt').getByRole('button', { name: 'Speichern' }).click();
      };
      await a.s.getByLabel('Fotos vom Schlüsselrohr').selectOption('1');
      await speichern(a);
      await h.bis(() => lies('einstellungen.json').fotosVorne === true);
      await b.s.getByLabel('Karte für neue Pläne').selectOption('avf');
      await speichern(b);
      await h.bis(() => lies('einstellungen.json').basis === 'avf');
      const e = lies('einstellungen.json');
      gleich.deepEqual([e.fotosVorne, e.basis], [true, 'avf']);
      // Zurück auf den Wert beim Öffnen der Seite gilt nach dem Speichern wieder als Änderung
      await b.s.getByLabel('Karte für neue Pläne').selectOption('av');
      await speichern(b);
      await h.bis(() => lies('einstellungen.json').basis === 'av');
      await b.s.locator('#e-nav').getByRole('button', { name: 'Einsatzpläne', exact: true }).click();
      await b.s.getByLabel('Fotos vom Schlüsselrohr').selectOption('');
      await b.s.locator('#e-inhalt').getByRole('button', { name: 'Speichern' }).click();
      await h.bis(() => lies('einstellungen.json').fotosVorne === false);
    });
    await schritt('Passwort nur auf diesem Computer steht nicht im Arbeitsordner', async () => {
      await a.s.getByRole('button', { name: 'Hydranten', exact: true }).click();
      await a.t.locator('#b-dienst').click();
      await a.t.getByLabel('Ortschaft oder Name').fill('Dietikon');
      await a.t.getByLabel('WFS-Adresse').fill('https://wfs.example/');
      await a.t.getByLabel('Benutzer', { exact: true }).fill('leser');
      await a.t.getByLabel('Passwort', { exact: true }).fill('geheim123');
      await a.t.getByLabel(/nur auf diesem Computer/).check();
      await a.t.locator('#b-dspeichern').click();
      await h.meldung(a.t, 'Gespeichert');
      const e = fs.readFileSync(path.join(o, 'Arbeitsordner', 'einstellungen.json'), 'utf8');
      gleich.ok(!e.includes('geheim123') && !e.includes('leser'));
      gleich.equal(JSON.parse(e).org.name, 'Feuerwehr Beispiel');
      gleich.ok(!fs.readFileSync(path.join(a.daten, 'konfig.json'), 'utf8').includes('geheim123'));
      await a.s.getByRole('button', { name: 'Organisation', exact: true }).click();
      await a.s.getByRole('button', { name: 'Hydranten', exact: true }).click();
      gleich.equal(await a.t.getByLabel('Passwort', { exact: true }).inputValue(), 'geheim123');
      await a.t.getByLabel(/nur auf diesem Computer/).uncheck();
      await a.t.locator('#b-dspeichern').click();
      await h.bis(() =>
        fs.readFileSync(path.join(o, 'Arbeitsordner', 'einstellungen.json'), 'utf8').includes('geheim123')
      );
    });
    await schritt('PDF-Vorschau, Übersicht und Startseite', async () => {
      await a.rahmen().evaluate(async () => {
        planVerlassen();
      });
      await a.s.getByRole('button', { name: 'Startseite' }).click();
      await a.s.getByText('Zuletzt bearbeitet').waitFor();
      await a.s.locator('.liste .nr').first().click();
      await h.kopfEnde(a.t);
      await a.t.locator('#b-vorschau').click();
      await a.t.locator('#d-vor[open]').waitFor({ timeout: 60000 });
      await a.t.locator('#b-vzu').click();
    });
    await schritt('Angaben, Karte oder beides: mehr Platz am Bildschirm, Fotos im PDF auf Seite 2', async () => {
      const t = a.t,
        breite = () => t.locator('#rahmen').evaluate(e => e.clientWidth),
        teil = n => t.locator('#teile').getByText(n).click();
      gleich.equal(await t.locator('#rahmen').isVisible(), false);
      await teil('Beides');
      gleich.ok(await t.locator('#form').isVisible());
      const klein = await breite();
      await teil('Karte');
      gleich.ok((await breite()) > klein * 1.4, 'Karte ist nicht grösser');
      gleich.equal(await t.locator('#form').isVisible(), false);
      await a.s.getByRole('button', { name: 'Startseite' }).click();
      gleich.ok(await a.s.getByText(`Plan118 ${require('../../package.json').version}`).isVisible());
      await a.s.getByRole('button', { name: 'Einsatzpläne', exact: true }).click();
      await teil('Beides');
      gleich.equal(await breite(), klein);
      await teil('Angaben');
      gleich.equal(await t.locator('#rahmen').isVisible(), false);
      gleich.ok(await t.locator('#form').isVisible());
      const [gross, vorne] = await a.rahmen().evaluate(() => {
        einst.fotosVorne = false;
        const p = { ...structuredClone(doc), schluesselrohr: 'Ja', rohre: [], fotos: [{}, null] },
          x = layout(p);
        einst.fotosVorne = true;
        const y = layout(p);
        einst.fotosVorne = false;
        return [x, y];
      });
      gleich.deepEqual([gross.fotoSeite, vorne.fotoSeite], [2, 1]);
      gleich.ok(gross.karteH - vorne.karteH > 180);
    });
    await schritt('Bausteine hinzufügen und entfernen, die Karte wird grösser, alte Pläne bleiben gleich', async () => {
      const t = a.t,
        nr = await h.neuerPlan(a, 'Bausteine'),
        da = () => t.locator('#bausteine .bau:visible h2').allTextContents(),
        hoehe = () => a.rahmen().evaluate(() => layout(doc).karteH);
      gleich.deepEqual(await da(), ['Sofortmassnahmen', 'Hinweise', 'Wichtige Kontakte']);
      const vorher = await hoehe();
      await t.getByRole('button', { name: 'Hinweise entfernen' }).click();
      gleich.deepEqual(await da(), ['Sofortmassnahmen', 'Wichtige Kontakte']);
      gleich.ok((await hoehe()) > vorher);
      await t
        .locator('#bau-wahl')
        .getByRole('button', { name: /^Zufahrt/ })
        .click();
      await t.locator('[name=zufahrt]').fill('Tor Süd');
      await t
        .locator('#bau-wahl')
        .getByRole('button', { name: /^Kommunikation/ })
        .click();
      gleich.deepEqual(await da(), [
        'Sofortmassnahmen',
        'Wichtige Kontakte',
        'Kommunikation',
        'Zufahrt und Aufstellung'
      ]);
      await t.getByRole('button', { name: 'Zufahrt und Aufstellung entfernen' }).click();
      await t.locator('#f-nein').click();
      gleich.equal(await t.locator('[name=zufahrt]').inputValue(), 'Tor Süd');
      await t.getByRole('button', { name: 'Zufahrt und Aufstellung entfernen' }).click();
      await t.locator('#f-ja').click();
      await t.locator('[name=zufahrt]').waitFor({ state: 'hidden' });
      await h.gespeichert(t);
      await h.bis(() => lies(`daten/EP_${nr}.json`).zufahrt === '');
      gleich.deepEqual(lies(`daten/EP_${nr}.json`).bausteine, ['sofort', 'kontakte', 'funk']);
      gleich.deepEqual(
        await a.rahmen().evaluate(() => {
          const p = { ...leererPlan(), abgas: 'UG' };
          return [bausteineVon(p), layout(p).y3];
        }),
        [['sofort', 'hinweise', 'kontakte', 'abschaltungen', 'dokumente', 'infos'], 264]
      );
      const seiten = () =>
        a.rahmen().evaluate(async () => {
          const p = structuredClone(doc);
          const n = async (b, kontakte = []) => {
            p.bausteine = b;
            p.kontakte = kontakte;
            return (await PDFDocument.load(await (await pdfErstellen(p)).blob.arrayBuffer())).getPageCount();
          };
          const wart = { funktion: 'Hauswart', name: 'M. Muster', telefon: '+41 44 000 11 22' };
          return [await n(['sofort']), await n(['sofort', 'kontakte']), await n(['sofort', 'kontakte'], [wart])];
        });
      gleich.deepEqual(await seiten(), [1, 1, 2]);
    });
    await schritt('weitere Adressen suchen, eintragen und darüber gefunden werden', async () => {
      const { s, t } = a,
        F = t.locator('[name=weitereAdressen]');
      await t.locator('#teile').getByText('Angaben').click();
      const haupt = await t.locator('[name=strasse]').inputValue();
      await t.locator('[name=strasse]').fill('Hauptweg 1');
      await t.locator('#mehr-adressen summary').click();
      await F.fill('');
      await t.locator('#adresse2').fill('Schulstrasse 13');
      await t.locator('#treffer2 button').first().click();
      gleich.equal(await F.inputValue(), 'Schulstrasse 13');
      gleich.equal(await t.locator('[name=strasse]').inputValue(), 'Hauptweg 1');
      await t.locator('#adresse2').fill('Schulstrasse 13');
      await t.locator('#treffer2 button').first().click();
      await h.meldung(t, 'schon eingetragen');
      gleich.equal(await F.inputValue(), 'Schulstrasse 13');
      await F.fill('Lindenhof 7');
      await h.gespeichert(t);
      await t
        .locator('#sicher')
        .getByText(/^Gespeichert um/)
        .waitFor();
      const nr = await t.locator('[name=nr]').inputValue();
      await s.getByRole('button', { name: 'Startseite' }).click();
      await s.waitForTimeout(3500);
      await s.locator('#nav').getByRole('button', { name: 'Einsatzpläne' }).click();
      await t.locator('#b-zurueck').click();
      await s.getByRole('button', { name: 'Startseite' }).click();
      await s.locator('#s-suche').fill('lindenhof');
      await s.locator('.liste button', { hasText: 'Lindenhof 7' }).last().click();
      gleich.equal(await t.locator('[name=nr]').inputValue(), nr);
      // Zurück auf der Startseite ist die Suche leer und die Übersicht wieder da
      await s.getByRole('button', { name: 'Startseite' }).click();
      gleich.equal(await s.locator('#s-suche').inputValue(), '');
      await s.locator('.werkzeugzeile').first().waitFor();
      await s.locator('#s-suche').fill('gibt es nicht');
      await s.locator('#start .feld:visible', { hasText: 'Nichts gefunden.' }).waitFor();
      await s.locator('#nav').getByRole('button', { name: 'Einsatzpläne' }).click();
      await F.fill('');
      await t.locator('[name=strasse]').fill(haupt);
      await t.locator('#teile').getByText('Angaben').click();
      await h.gespeichert(t);
    });
    await schritt('Alarmnet nur bei BMA oder SPA, leerer Name kommt aus der Nutzung', async () => {
      const { t } = a,
        F = t.locator('#form'),
        w = n => t.locator('body').evaluate((_, n) => doc[n], n),
        wahl = (n, x) => F.locator(`label:has([name=${n}]) .seg`).getByText(x, { exact: true }).click(),
        alarm = F.locator('[name=alarmnet]');
      await t.locator('#teile').getByText('Angaben').click();
      await wahl('bma', 'Nein');
      await wahl('spa', 'Nein');
      gleich.equal(await alarm.isVisible(), false);
      await wahl('bma', 'Ja, privat');
      gleich.equal(await w('bma'), 'Ja, privat');
      gleich.equal(await alarm.isVisible(), false);
      await wahl('spa', 'Ja');
      await alarm.fill('1234');
      gleich.equal(await w('alarmnet'), '1234');
      await wahl('spa', 'Nein');
      await wahl('bma', 'Ja');
      gleich.equal(await alarm.isVisible(), true);
      await alarm.fill('');
      await wahl('bma', 'Nein');
      const namen = await t.locator('body').evaluate(() => {
        const haus = { haeuser: [{ egid: 1, nrn: ['1'], klasse: Object.keys(GWR_KLASSE)[0], energie: [] }], fehlt: [] };
        return ['', 'Schulhaus'].map(name => {
          const p = { ...leererPlan(), name };
          gwrEintragen(p, haus);
          return [p.name, p.nutzung];
        });
      });
      gleich.equal(namen[0][0], namen[0][1].split(',')[0]);
      gleich.ok(namen[0][0]);
      gleich.equal(namen[1][0], 'Schulhaus');
      // Freier Text aus älteren Plänen bleibt stehen
      gleich.deepEqual(
        await t.locator('body').evaluate(() => {
          const s = $('form').elements.bma,
            aus = ['keine', 'Ja, Zone 3', doc.bma].map(v => {
              anlageSetzen(s, v);
              return s.value;
            });
          return aus.slice(0, 2);
        }),
        ['Nein', 'Ja, Zone 3']
      );
    });
    await schritt('Leitungskataster als eigene Seiten im Dossier', async () => {
      const t = a.t,
        f = path.join(o, 'Arbeitsordner', 'einstellungen.json'),
        e = JSON.parse(fs.readFileSync(f, 'utf8')),
        linie = (art, d) => ({
          type: 'Feature',
          properties: { art },
          geometry: {
            type: 'LineString',
            coordinates: [
              [8.4012, 47.4055 + d],
              [8.4032, 47.4055 + d]
            ]
          }
        });
      e.ebenen = [
        {
          id: 'w1',
          name: 'Wasserleitungen',
          art: 'geojson',
          datei: 'w.geojson',
          farbe: '#1565c0',
          quelle: 'Werke Musterwil',
          stand: '2026-12-01'
        },
        {
          id: 'a1',
          name: 'Kanalisation',
          art: 'geojson',
          datei: 'a.geojson',
          farbfeld: 'art',
          farben: { Schmutzwasser: '#c8102e', Regenwasser: '#1565c0', Drainage: '#00803a' },
          quelle: 'Gemeinde Musterwil'
        },
        { id: 'h1', name: 'Gefahrenkarte Hochwasser', art: 'geojson', datei: 'h.geojson' }
      ];
      fs.writeFileSync(f, JSON.stringify(e));
      fs.writeFileSync(
        path.join(o, 'Arbeitsordner', 'kartenebene_w1.json'),
        JSON.stringify({ type: 'FeatureCollection', features: [linie('', 0)] })
      );
      fs.writeFileSync(
        path.join(o, 'Arbeitsordner', 'kartenebene_a1.json'),
        JSON.stringify({
          type: 'FeatureCollection',
          features: [linie('Schmutzwasser', 0.0002), linie('Regenwasser', -0.0002)]
        })
      );
      await a.rahmen().evaluate(() => ebenenLaden());
      for (const n of ['Wasser', 'Abwasser'])
        await t
          .locator('#bau-wahl')
          .getByRole('button', { name: `Leitungskataster ${n} ` })
          .click();
      gleich.deepEqual(await a.rahmen().evaluate(() => doc.leitungen), {
        wasser: { ebenen: ['w1'], massstab: 500 },
        abwasser: { ebenen: ['a1'], massstab: 500 }
      });
      await t.locator('[data-bau=leitabwasser]').getByLabel('Massstab').selectOption('250');
      await t.locator('[data-bau=leitabwasser]').getByLabel('Grundkarte').selectOption({ label: 'AV farbig' });
      gleich.deepEqual(await a.rahmen().evaluate(() => ['wasser', 'abwasser'].map(x => leitungKarte(doc, x).basis)), [
        'av',
        'avf'
      ]);
      // Nur diese Seite öffnen, ohne das ganze Dossier
      await t.locator('[data-bau=leitabwasser]').getByRole('button', { name: 'PDF öffnen' }).click();
      await t
        .locator('#d-vor')
        .getByRole('heading', { name: /^Leitungskataster Abwasser: / })
        .waitFor();
      gleich.ok(await t.locator('#vor-art').isHidden());
      const seite = await a
        .rahmen()
        .evaluate(async () => [
          ...new Uint8Array(await (await fetch(document.querySelector('#vor').src)).arrayBuffer())
        ]);
      gleich.equal((await PDFDocument.load(new Uint8Array(seite))).getPageCount(), 1);
      await t.locator('#b-vzu').click();
      await h.bild(a.s, 'bausteine');
      await t.locator('#b-speichern').click();
      await h.meldung(t, /Veröffentlicht in/);
      const nr = await t.locator('[name=nr]').inputValue(),
        dir = path.join(o, 'Veröffentlicht', 'Dietikon', 'Schulstrasse', '13');
      const zahl = async n => (await PDFDocument.load(fs.readFileSync(path.join(dir, n)))).getPageCount();
      gleich.equal(await zahl(`${nr}_Dossier.pdf`), (await zahl(`EP_${nr}_Einsatzplan.pdf`)) + 3);
      gleich.deepEqual(
        await a
          .rahmen()
          .evaluate(async () => (await leitungLegende(['a1'], ebBlatt(doc.karte, BH))).map(x => [x.text, x.farbe])),
        // Die selbst gewählte Farbe bleibt, der frühere Vorschlag wird zur Farbe nach Norm
        [
          ['Schmutzwasser', '#c8102e'],
          ['Regenwasser', '#0000ff']
        ]
      );
      const massstab = await a
        .rahmen()
        .evaluate(() => ((KARTE_PT / 72) * 0.0254 * 250 * meterPx(leitungKarte(doc, 'abwasser'))) / KARTE_PX);
      gleich.ok(Math.abs(massstab - 1) < 1e-9);
      await t.locator('[data-bau=leitabwasser]').getByLabel('Kanalisation').uncheck();
      await t.locator('[data-bau=leitabwasser] .bau-fehlt').waitFor();
      gleich.ok(await t.locator('[data-bau=leitabwasser] .bau-pdf').isDisabled());
      await t.locator('#b-speichern').click();
      await h.meldung(t, /Leitungskataster Abwasser: Bitte im Baustein/);
      await t.getByRole('button', { name: 'Leitungskataster Abwasser entfernen' }).click();
      await h.gespeichert(t);
    });
    await schritt('zwei Quellen unter einem Schalter, jede nur für ihre Gemeinde', async () => {
      const t = a.t,
        r = a.rahmen(),
        eb = () => lies('einstellungen.json').ebenen;
      await r.evaluate(() => ebenenDialog());
      const d = t.locator('#d-ebenen');
      await d.locator('li', { hasText: 'Weitere Quelle' }).nth(1).getByRole('button').click();
      await d.getByText('Weitere Quelle für «Kanalisation»').waitFor();
      const [wahl] = await Promise.all([
        a.s.waitForEvent('filechooser'),
        d.getByRole('button', { name: 'Datei wählen' }).click()
      ]);
      await wahl.setFiles(path.join(o, 'Arbeitsordner', 'kartenebene_a1.json'));
      await d.getByText('2 Objekte gelesen').waitFor();
      const gilt = d.getByRole('group', { name: 'Gilt für' });
      await gilt.getByLabel('8953 Dietikon').check();
      await d.getByText('Zeigt nur, was hier liegt: Dietikon.').waitFor();
      await d.getByText('Darstellung').click();
      await d.getByRole('button', { name: 'Farben nach Norm' }).click();
      gleich.equal(
        await d.locator('.eb-farbe').filter({ hasText: 'Schmutzwasser' }).locator('input').inputValue(),
        '#ff0000'
      );
      await h.bild(a.s, 'gilt-fuer');
      await d.getByRole('button', { name: 'Speichern' }).click();
      await d.getByText('2 Quellen, ein Schalter').waitFor();
      await h.bild(a.s, 'quellen');
      const neu = eb().find(e => e.zu === 'a1');
      gleich.equal(neu.gilt, 'Dietikon');
      gleich.deepEqual(neu.giltOrte, ['8953 Dietikon']);
      // Mehrere Ortschaften: gleiche Gemeinde zählt einmal, ältere Quellen behalten ihre Gemeinde
      const viele = await r.evaluate(async () => {
        const alt = { gilt: 'Altdorf', grenze: [[[[0, 0]]]] },
          wahl = ebGiltWahl(alt, ['8953 Dietikon', '8953 Fahrweid']),
          g = await ebGemeinden(['8953 Dietikon', '8953 Fahrweid', 'Gemeinde Altdorf']);
        return [wahl, g.gilt, g.grenze.length, ebGiltWahl({ gilt: 'Dietikon' }, ['8953 Dietikon'])];
      });
      gleich.deepEqual(viele, [
        [
          ['8953 Dietikon', false],
          ['8953 Fahrweid', false],
          ['Gemeinde Altdorf', true]
        ],
        'Dietikon, Altdorf',
        2,
        [['8953 Dietikon', true]]
      ]);
      gleich.deepEqual(await r.evaluate(() => [ebEigene().length, ebAktiv(['a1']).length]), [3, 2]);
      // Rechts der Grenze (E 2672730) bleibt von der neuen Quelle nur der schmale Rand
      const teile = await r.evaluate(async id => {
        const g = [2672650, 1250900, 2672810, 1251030],
          zahl = async () => {
            ebLager.clear();
            const b = await ebenenBild(['a1'], g, 640),
              x = b.c.getContext('2d'),
              n = (x0, w) => x.getImageData(x0, 0, w, 520).data.filter((v, i) => i % 4 === 3 && v).length;
            return [n(0, 300), n(425, 215)];
          },
          alle = [...ebenen];
        try {
          ebenen.splice(
            0,
            Infinity,
            ...alle.filter(e => e.id === id).map(({ zu, ...e }) => ({ ...e, id: 'a1', dateiId: id }))
          );
          ebGeo.clear();
          const mit = await zahl();
          for (const e of ebenen) delete e.grenze;
          ebGeo.clear();
          return [mit, await zahl()];
        } finally {
          ebenen.splice(0, Infinity, ...alle);
          ebGeo.clear();
          ebLager.clear();
        }
      }, neu.id);
      gleich.ok(teile[0][0] > 0, 'in der Gemeinde sichtbar');
      gleich.equal(teile[0][1], 0);
      gleich.ok(teile[1][1] > 0, 'ohne Grenze sichtbar');
      gleich.deepEqual(
        await r.evaluate(() =>
          ebOhne(ebenen, 'a1')
            .filter(e => e.id === 'a1')
            .map(e => [e.name, !!e.dateiId, e.zu])
        ),
        [['Kanalisation', true, null]].map(x => [x[0], x[1], undefined])
      );
      await d.getByRole('button', { name: 'Schliessen' }).click();
    });
    await schritt('neue Ebene: Adresse einfügen, Art und Anmeldung erkennt das Programm', async () => {
      let warten = null,
        weiter;
      const t = a.t,
        d = t.locator('#d-ebenen'),
        anfragen = [],
        server = http.createServer(async (q, r) => {
          const u = new URL(q.url, 'http://x'),
            p = Object.fromEntries([...u.searchParams].map(([k, v]) => [k.toLowerCase(), v]));
          r.setHeader('Access-Control-Allow-Origin', '*');
          r.setHeader('Access-Control-Allow-Headers', 'authorization');
          if (q.method === 'OPTIONS') return r.end();
          anfragen.push([p.service, p.request, p.typenames]);
          if (p.request === 'GetFeature') await warten;
          if (q.headers.authorization !== 'Basic ' + Buffer.from('werk:geheim').toString('base64')) {
            r.statusCode = 401;
            return r.end();
          }
          if (p.service !== 'WFS') return r.end('<html/>');
          if (p.request === 'GetCapabilities')
            return r.end(
              '<WFS_Capabilities><ServiceIdentification><Title>Abwasser Musterwil</Title></ServiceIdentification><FeatureTypeList>' +
                ['Haltung', 'Normschacht'].map(n => `<FeatureType><Name>sew:${n}</Name></FeatureType>`).join('') +
                '</FeatureTypeList></WFS_Capabilities>'
            );
          if (p.resulttype === 'hits') return r.end('<x numberMatched="2"/>');
          const f = (art, i) => ({
            type: 'Feature',
            properties: { NUTZUNGSART: art },
            geometry: {
              type: 'LineString',
              coordinates: [
                [2672600, 1250900 + i],
                [2672800, 1250950 + i]
              ]
            }
          });
          r.end(
            JSON.stringify({
              type: 'FeatureCollection',
              features: [f('Mischabwasser', 0), f('Entlastetes Mischabwasser', 20)]
            })
          );
        });
      await new Promise(f => server.listen(0, '127.0.0.1', f));
      try {
        await a.rahmen().evaluate(() => ebenenDialog());
        await d.getByRole('button', { name: '+ Eigene Ebene' }).click();
        await h.bild(a.s, 'ebene-neu');
        await d
          .getByLabel('Adresse des Dienstes')
          .fill(`http://127.0.0.1:${server.address().port}/karten_wms/abwasser/WFSServer`);
        await d.getByRole('button', { name: 'Verbinden' }).click();
        await d.getByText('Dieser Dienst verlangt eine Anmeldung.').waitFor();
        gleich.equal(anfragen.length, 1, 'nach der ersten Ablehnung nicht weiter probieren');
        await d.getByLabel('Benutzer').fill('werk');
        await d.getByLabel('Passwort').fill('geheim');
        await d.getByLabel('Passwort').press('Enter');
        await d.getByRole('checkbox', { name: 'Haltung' }).check();
        gleich.equal(await d.getByLabel('Name').inputValue(), 'Haltung');
        await d.getByRole('checkbox', { name: 'Normschacht' }).check();
        gleich.equal(await d.getByLabel('Name').inputValue(), 'Abwasser Musterwil');
        await d.getByText('4 Objekte gelesen').waitFor();
        await d.locator('.eb-probe').waitFor();
        await h.bild(a.s, 'ebene-gewaehlt');
        await d.getByRole('button', { name: 'Speichern' }).click();
        await d.locator('li', { hasText: 'Abwasser Musterwil' }).first().waitFor();
        const e = lies('einstellungen.json').ebenen.find(e => e.name === 'Abwasser Musterwil');
        gleich.deepEqual(
          [e.art, e.layer, e.farbfeld, e.farben, e.datei],
          [
            'wfs',
            ['sew:Haltung', 'sew:Normschacht'],
            'NUTZUNGSART',
            { Mischabwasser: '#660066', 'Entlastetes Mischabwasser': '#00ff00' },
            'WFS'
          ]
        );
        await d
          .locator('li', { hasText: 'Abwasser Musterwil' })
          .first()
          .getByRole('button', { name: 'Ändern' })
          .click();
        await d.getByRole('button', { name: 'Auswahl ändern' }).click();
        await d.getByRole('checkbox', { name: 'Normschacht' }).uncheck();
        await d.getByText('2 Objekte gelesen').waitFor();
        await d.getByText('Darstellung').click();
        await h.bild(a.s, 'ebene-aendern');
        await d.getByRole('button', { name: 'Speichern' }).click();
        await d.getByRole('button', { name: 'Schliessen' }).click();
        gleich.deepEqual(lies('einstellungen.json').ebenen.find(x => x.id === e.id).layer, ['sew:Haltung']);
        gleich.equal(lies(`kartenebene_${e.id}.json`).features.length, 2);
        // Gleiche Auswahl: nichts neu holen. Andere Auswahl bei einem langsamen Dienst: Das Fenster geht trotzdem gleich zu.
        const holte = () => anfragen.filter(q => q[1] === 'GetFeature').length,
          vorher = holte(),
          zeile = d.locator('li', { hasText: 'Abwasser Musterwil' }).first();
        await a.rahmen().evaluate(() => ebenenDialog());
        await zeile.getByRole('button', { name: 'Ändern' }).click();
        await d.getByRole('button', { name: 'Auswahl ändern' }).click();
        await d.getByRole('checkbox', { name: 'Haltung' }).waitFor();
        await d.getByRole('button', { name: 'Speichern' }).click();
        await zeile.getByRole('button', { name: 'Ändern' }).click();
        gleich.equal(holte(), vorher);
        await d.getByRole('button', { name: 'Auswahl ändern' }).click();
        await d.getByRole('checkbox', { name: 'Normschacht' }).check();
        warten = new Promise(f => (weiter = f));
        await d.getByRole('button', { name: 'Speichern' }).click();
        await d.getByText('Du kannst dieses Fenster schliessen.').waitFor();
        gleich.equal(await zeile.getByRole('button', { name: 'Ändern' }).count(), 0);
        await d.getByRole('button', { name: 'Schliessen' }).click();
        await a.s.locator('#n-hintergrund', { hasText: 'Abwasser Musterwil' }).waitFor();
        gleich.equal(lies('einstellungen.json').ebenen.find(x => x.id === e.id).layer.length, 1);
        weiter();
        await h.bis(() => lies('einstellungen.json').ebenen.find(x => x.id === e.id).layer.length === 2);
        gleich.equal(lies(`kartenebene_${e.id}.json`).features.length, 4);
        await a.s.locator('#n-hintergrund').waitFor({ state: 'hidden' });
      } finally {
        server.close();
      }
    });
    await schritt('Karten des Bundes in den Einstellungen einzeln ein- und ausschalten', async () => {
      const t = a.t,
        eb = () => lies('einstellungen.json').ebenen,
        wahl = () =>
          a.rahmen().evaluate(() => {
            const d = document.createElement('div');
            d.append(...ebenenFelder(['strom36'], () => {}));
            return [d.textContent.includes('Stromleitungen'), ebAktiv(['strom36']).length];
          });
      await h.einstellung(a.s, 'Kartenebenen');
      const s = t.getByRole('switch', { name: /^Stromleitungen/ });
      gleich.equal(await s.isChecked(), false);
      gleich.deepEqual(await wahl(), [false, 0]);
      await s.check();
      await h.bis(() => eb().some(e => e.id === 'strom36'));
      // Die Anzeige folgt gleich nach der Datei
      await h.bis(async () => (await wahl()).join() === 'true,1');
      await h.bild(a.s, 'bundeskarten');
      await s.uncheck();
      await h.bis(() => eb().find(e => e.id === 'strom36').aus);
      await h.bis(async () => (await wahl()).join() === 'false,0');
      await s.check();
      await h.bis(() => !eb().find(e => e.id === 'strom36').aus);
      await t.locator('#b-ebenen').click();
      await h.bild(a.s, 'ebenen-dialog');
      await t.locator('#d-ebenen').getByRole('button', { name: 'Schliessen' }).click();
      await a.s.locator('#nav').getByRole('button', { name: 'Einsatzpläne' }).click();
    });
    await schritt('Haus, Tiefgarage und Bach anklicken, Unterirdisches einblenden, rückgängig machen', async () => {
      await a.s.getByRole('button', { name: 'Einsatzpläne', exact: true }).click();
      await a.rahmen().evaluate(() => Werkzeug.oeffneNr('8953-0020'));
      await a.t.locator('#teile [data-teil=karte]').click();
      await a.rahmen().evaluate(() => {
        const [lon, lat] = proj4('EPSG:2056', 'EPSG:4326', [2672000, 1251000]);
        kartePosition({ lon, lat, zoom: 18 });
      });
      const klick = async (e, n) => {
          const [x, y] = await a.rahmen().evaluate(p => aufSchirm(ebAuf(doc.karte)(p)), [2672000 + e, 1251000 + n]);
          await a.t.locator('#ebene').click({ position: { x, y } });
        },
        ids = () => a.rahmen().evaluate(() => (doc.karte.gebaeude || []).map(g => g.id));
      await a.t.getByRole('button', { name: 'Markieren', exact: true }).click();
      await klick(0, 0);
      const d = a.t.getByRole('dialog', { name: 'Gebäude auswählen' });
      await d.getByLabel('Gebäude Wohnen').check();
      await d.getByLabel('Unterirdisches Gebäude').check();
      await d.getByRole('button', { name: 'Übernehmen' }).click();
      await h.bis(() => lies('daten/EP_8953-0020.json').karte.gebaeude?.length === 2);
      // Neben dem Haus liegt nur die Garage: Ein Klick entfernt sie
      await klick(25, 0);
      await h.bis(async () => (await ids()).join() === 'o1');
      await a.t.locator('#b-undo').click();
      gleich.deepEqual(await ids(), ['o1', 'u1']);
      await klick(60, 0);
      await a.t.locator('#meldung').getByText('kein Gebäude und kein Gewässer').waitFor();
      // Der Bach liegt 500 m weiter südlich
      const bach = () => a.rahmen().evaluate(() => (doc.karte.gewaesser || []).map(g => g.name).join());
      await a.rahmen().evaluate(() => {
        const [lon, lat] = proj4('EPSG:2056', 'EPSG:4326', [2672000, 1250500]);
        kartePosition({ lon, lat, zoom: 18 });
      });
      await klick(60, -500);
      await h.bis(async () => (await bach()) === 'Dorfbach');
      await klick(60, -500);
      await h.bis(async () => (await bach()) === '');
      await a.t.locator('#ebene').press('Escape');
      gleich.equal(await a.t.locator('#b-gebaeude').getAttribute('aria-pressed'), 'false');
      const bild = await a.rahmen().evaluate(async () => {
        const g = [2671950, 1250950, 2672050, 1251050],
          b = await ebenenDruck(['unterirdisch'], g, 400, 1);
        return [...b.c.getContext('2d').getImageData(0, 0, 400, 400).data].filter((v, i) => i % 4 === 3 && v).length;
      });
      gleich.ok(bild > 5000, 'Schraffur fehlt');
      // Farbige Vermessung: das Haus rosa, daneben hell. Der Schalter stellt dieselbe Ebene ein.
      const stelle = (id, e, n) =>
        a.rahmen().evaluate(
          async ([id, e, n]) => {
            const g = [2671950, 1250950, 2672050, 1251050],
              b = await ebenenDruck([id], g, 400, 1),
              p = b.c.getContext('2d').getImageData((e + 50) * 4, (50 - n) * 4, 1, 1).data;
            return [...p];
          },
          [id, e, n]
        );
      gleich.deepEqual(await stelle('fest:avfarbig', 0, 0), [252, 213, 206, 255]);
      // Wo der Kanton Zürich nichts liefert, steht die Karte des Bundes in unseren Farben
      gleich.deepEqual(await stelle('fest:avfarbig', 45, -45), [216, 234, 184, 255]);
      // Mauer, Name auf der Strassenachse und im Haus der Name des Gebäudes, aber nicht die Versicherungsnummer
      gleich.ok((await stelle('fest:avfarbig', -45, 0))[0] < 200, 'Mauer fehlt');
      gleich.deepEqual(
        await a.rahmen().evaluate(async () => {
          const alt = CanvasRenderingContext2D.prototype.fillText,
            texte = [];
          CanvasRenderingContext2D.prototype.fillText = function (t, ...r) {
            texte.push(t);
            return alt.call(this, t, ...r);
          };
          try {
            await ebenenDruck(['fest:avfarbig'], [2671950, 1250950, 2672050, 1251050], 404, 1);
          } finally {
            CanvasRenderingContext2D.prototype.fillText = alt;
          }
          return texte;
        }),
        ['Schulstrasse', 'Bachweg', 'Turnhalle']
      );
      // Hausnummern stehen auf der farbigen Karte dort, wo die Vermessung sie setzt
      gleich.deepEqual(
        await a.rahmen().evaluate(async () => {
          const [w, o] = [
              [2671950, 1250950],
              [2672050, 1251050]
            ].map(p => proj4('EPSG:2056', 'EPSG:4326', p)),
            l = await hausnrHolen(new maplibregl.LngLatBounds(w, o), 'avf');
          return l.map(h => [h.nr, ...proj4('EPSG:4326', 'EPSG:2056', h.ll).map(Math.round)]);
        }),
        [['13', 2672005, 1251005]]
      );
      // Umrandet ist nur, was im Plan markiert ist: das Haus dunkelrot, die Tiefgarage grau
      gleich.deepEqual(await stelle('mitplan', 10, 0), [168, 0, 0, 255]);
      gleich.deepEqual(await stelle('mitplan', 40, 0), [110, 110, 110, 255]);
      gleich.equal((await stelle('mitplan', 0, 0))[3], 0);
      await a.t.getByRole('button', { name: 'AV farbig' }).click();
      await h.bis(() => lies('daten/EP_8953-0020.json').karte.basis === 'avf');
      gleich.equal(await a.t.getByLabel('Parzellennummern').isVisible(), false);
      await a.t.getByRole('button', { name: 'AV hell' }).click();
      await h.bis(() => lies('daten/EP_8953-0020.json').karte.basis === 'av');
      gleich.equal(await a.t.getByLabel('Parzellennummern').isChecked(), false);
      await a.t.getByLabel('Parzellennummern').check();
      await h.bis(() => lies('daten/EP_8953-0020.json').karte.parzellen === true);
      gleich.deepEqual(
        await a
          .rahmen()
          .evaluate(() =>
            [{ basis: 'av' }, { basis: 'av', parzellen: false }, { basis: 'avf' }, { basis: 'luft' }].map(k =>
              mitBasis(k, ['unterirdisch', 'mitplan']).join()
            )
          ),
        [
          'fest:unterirdisch,mitplan',
          'fest:ohneparzellen,fest:unterirdisch,mitplan',
          'fest:avfarbig,mitplan',
          'unterirdisch,mitplan'
        ]
      );
      await a.t.locator('#teile [data-teil=beides]').click();
    });
    await schritt('Photovoltaik aus dem Verzeichnis des Bundes wird vorgeschlagen', async () => {
      const t = a.t,
        r = a.rahmen();
      gleich.equal(await r.evaluate(() => pvHolen([78])), null);
      await r.evaluate(async () => {
        doc.pvBund = await pvHolen([77]);
        pvZeigen();
      });
      await t.locator('#pv-bund').getByText('Photovoltaik-Anlage mit 12.8 kW, seit 2013').waitFor();
      await t.locator('#pv-bund button').click();
      await h.gespeichert(t);
      gleich.deepEqual(await r.evaluate(() => [doc.pv, pvBlatt(doc), document.querySelector('#pv-bund button')]), [
        'Ja',
        'Ja, 13 kW',
        null
      ]);
      await h.bild(a.s, 'pv');
    });
    await schritt('Kalender zeigt Aufträge und befristete Hinweise aus den Plänen', async () => {
      const s = a.s,
        t = a.t,
        tag = n => {
          const d = new Date();
          d.setDate(d.getDate() + n);
          return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        };
      const auftrag = t.locator('[data-karte=auftrag] .bau-auf');
      if (
        (await auftrag.getAttribute('aria-expanded')) !== 'true' &&
        !(await t.locator('[name=erledigenBis]').isVisible())
      )
        await auftrag.click();
      await t.locator('[name=offen]').fill('Gashahn suchen');
      await t.locator('[name=erledigenBis]').fill(tag(-3));
      await a.rahmen().evaluate(bis => {
        doc.befristet = [{ text: 'Lift ausser Betrieb', bis }];
        befristetZeigen();
      }, tag(5));
      await t.locator('[name=offen]').press('End');
      // Speichert es von selbst, bleibt «Veröffentlichen» offen: Sonst ginge ein Klick in diesem Augenblick verloren
      await a.rahmen().evaluate(() => {
        window.gesperrt = 0;
        new MutationObserver(l => (gesperrt += l.filter(m => m.target.disabled).length)).observe(
          document.getElementById('b-speichern'),
          {
            attributeFilter: ['disabled']
          }
        );
      });
      await t.locator('[name=offen]').pressSequentially('!');
      await h.gespeichert(t);
      gleich.equal(await a.rahmen().evaluate(() => gesperrt), 0);
      await s.locator('#nav').getByRole('button', { name: 'Kalender' }).click();
      const k = s.locator('#kalender');
      await k.getByRole('heading', { name: 'Kalender' }).waitFor();
      gleich.equal(await k.locator('.tag.heute').count(), 1);
      const vor = await k.locator('.monat h2').textContent();
      await k.getByRole('button', { name: 'Nächster Monat' }).click();
      gleich.notEqual(await k.locator('.monat h2').textContent(), vor);
      await k.getByRole('button', { name: 'Heute', exact: true }).click();
      gleich.equal(await k.locator('.monat h2').textContent(), vor);
      const spaet = k.locator('section', { hasText: 'Überfällig' }),
        bald = k.locator('section', { hasText: 'Nächste 30 Tage' });
      await spaet.getByText('Gashahn suchen!').waitFor();
      await bald.getByText('Lift ausser Betrieb').waitFor();
      await h.bild(s, 'kalender');
      await k.getByRole('button', { name: 'Befristete Hinweise' }).click();
      gleich.equal(await k.getByText('Lift ausser Betrieb').count(), 0);
      await k.getByRole('button', { name: 'Befristete Hinweise' }).click();
      // Der Plan ist noch offen und wird neu geladen: warten, bis wirklich der neue da ist
      await a.rahmen().evaluate(() => (window.vorher = doc));
      await spaet.getByRole('button', { name: /Gashahn suchen/ }).click();
      await a.rahmen().waitForFunction(() => doc && doc !== window.vorher);
      await t.locator('#v-edit:not([inert])').waitFor();
      gleich.equal(await t.locator('[name=offen]').inputValue(), 'Gashahn suchen!');
    });
    await schritt('Offene Punkte zeigt alle Pläne, bei denen etwas fehlt, und lässt sich eingrenzen', async () => {
      const s = a.s,
        r = a.rahmen(),
        o = s.locator('#offen'),
        zahl = () => o.locator('.o-plaene > .liste > li').count();
      const nr = await r.evaluate(() => doc.nr);
      await a.t.locator('#b-zurueck').click();
      await a.t.locator('#v-liste').waitFor();
      await s.locator('#nav').getByRole('button', { name: 'Offene Punkte' }).click();
      await o.getByRole('heading', { name: 'Offene Punkte' }).waitFor();
      const vorher = await zahl();
      gleich.ok(vorher > 1);
      await h.bild(s, 'offen');
      // Nach Ortschaft und Lage: Nachbarn folgen sich, ohne Lage am Schluss, und die Reihenfolge bleibt
      const reihe = async weg => {
        await s.evaluate(async weg => {
          const w = await Huelle.werkzeug('einsatzplan'),
            p = (nr, ort, lon, lat) => ({
              nr,
              titel: nr,
              name: nr,
              adresse: '',
              ort,
              lage: lon ? [lon, lat] : null,
              punkte: [{ art: 'angabe', kurz: 'Zugang fehlt' }]
            });
          window.echteOffene ??= w.offenePunkte;
          w.offenePunkte = () =>
            [
              p('Z', '9000 Hinterdorf', 9.3, 47.4),
              p('?', '', 0, 0),
              p('D', '8953 Dietikon', 8.42, 47.4),
              p('A', '8953 Dietikon', 8.39, 47.4),
              p('C', '8953 Dietikon', 8.4192, 47.4),
              p('B', '8953 Dietikon', 8.3908, 47.4)
            ].filter(x => x.nr !== weg);
        }, weg);
        await s.locator('#nav').getByRole('button', { name: 'Kalender' }).click();
        await s.locator('#nav').getByRole('button', { name: 'Offene Punkte' }).click();
        const l = (await o.locator('.o-plaene .nr').allTextContents()).filter(t => t.length === 1).join('');
        return l;
      };
      gleich.equal(await reihe(), 'ABCDZ?');
      gleich.deepEqual((await o.locator('.o-plaene h3').allTextContents()).slice(0, 2), [
        '8953 Dietikon',
        '9000 Hinterdorf'
      ]);
      await h.bild(s, 'offen-lage');
      gleich.equal(await reihe('A'), 'BCDZ?');
      await s.evaluate(async () => {
        (await Huelle.werkzeug('einsatzplan')).offenePunkte = window.echteOffene;
      });
      await s.locator('#nav').getByRole('button', { name: 'Kalender' }).click();
      await s.locator('#nav').getByRole('button', { name: 'Offene Punkte' }).click();
      gleich.equal(await zahl(), vorher);
      const einer = o.locator('.o-plaene li', { hasText: nr });
      await einer.getByText('Auftrag überfällig').waitFor();
      await einer.getByText('Zugang fehlt').waitFor();
      await o.getByRole('button', { name: /^Auftrag überfällig/ }).click();
      gleich.equal(await zahl(), 1);
      await o.getByRole('button', { name: 'Alle Punkte zeigen' }).click();
      gleich.equal(await zahl(), vorher);
      await o.locator('#o-suche').pressSequentially(nr);
      gleich.equal(await zahl(), 1);
      await o.locator('#o-suche').fill('');
      await o.locator('#o-bereich').selectOption('waldkarten');
      gleich.equal(await zahl(), 0);
      await o.locator('#o-bereich').selectOption('');
      // «Passt so» im Plan nimmt den Punkt auch hier weg
      await einer.getByRole('button').click();
      await a.t.locator('#v-edit').waitFor();
      gleich.equal(await r.evaluate(() => doc.nr), nr);
      await r.evaluate(() => {
        doc.passtSo = [...(doc.passtSo || []), 'zugang'];
        internGeaendert();
      });
      await h.gespeichert(a.t);
      await a.t.locator('#b-zurueck').click();
      await a.t.locator('#v-liste').waitFor();
      await s.locator('#nav').getByRole('button', { name: 'Offene Punkte' }).click();
      await einer.getByText('Auftrag überfällig').waitFor();
      await einer.getByText('Zugang fehlt').waitFor({ state: 'hidden' });
      await s.locator('#nav').getByRole('button', { name: 'Einsatzpläne' }).click();
      await r.evaluate(n => Werkzeug.oeffneNr(n), nr);
      await a.t.locator('#v-edit').waitFor();
    });
    await schritt('heller und dunkler Modus, die Karte bleibt hell', async () => {
      const s = a.s,
        r = a.rahmen(),
        grund = f =>
          f.evaluate(() => {
            const c = document.createElement('canvas').getContext('2d');
            c.fillStyle = getComputedStyle(document.body).backgroundColor;
            c.fillRect(0, 0, 1, 1);
            return c.getImageData(0, 0, 1, 1).data[0];
          });
      await h.einstellung(s, 'Name und Darstellung');
      await s.getByRole('button', { name: 'Dunkel', exact: true }).click();
      await h.bild(s, 'darstellung');
      await r.waitForFunction(() => document.documentElement.style.colorScheme === 'dark');
      gleich.ok((await grund(s)) < 60);
      gleich.ok((await grund(r)) < 60);
      await s.getByRole('button', { name: 'Hell', exact: true }).click();
      await r.waitForFunction(() => document.documentElement.style.colorScheme === 'light');
      gleich.ok((await grund(s)) > 200);
      gleich.ok((await grund(r)) > 200);
      await s.locator('#nav').getByRole('button', { name: 'Einsatzpläne' }).click();
    });
    await schritt('Einstellungen: Übersicht nach Gruppen und Suche', async () => {
      const s = a.s;
      await s.locator('#nav').getByRole('button', { name: 'Einstellungen' }).click();
      await s.locator('#e-inhalt .einstwahl button').first().waitFor();
      gleich.equal(await s.locator('#e-inhalt .einstwahl button').count(), 17);
      await s.locator('#e-suche').fill('nextcloud');
      gleich.equal(await s.locator('#e-inhalt .einstwahl button').count(), 1);
      await s.locator('#e-suche').press('Enter');
      await s.locator('#e-titel').getByRole('heading', { name: 'Speicherort' }).waitFor();
      await s.getByRole('button', { name: 'Alle Einstellungen' }).click();
      await s.locator('#e-suche').waitFor();
    });
    await schritt('Telefonnummern stehen einheitlich und lassen sich in jeder Schreibweise finden', async () => {
      const r = a.rahmen();
      await h.neuerPlan(a, 'Telefonhaus');
      await a.t.locator('#b-kontakt').click();
      const feld = a.t.locator('#kontakte input').nth(2);
      await feld.fill('0440001122');
      await feld.blur();
      gleich.equal(await feld.inputValue(), '+41 44 000 11 22');
      await h.gespeichert(a.t);
      gleich.ok(
        await r.evaluate(() => {
          // Ein früher veröffentlichter Plan mit anderer Schreibweise bleibt aktuell
          const p = { kontakte: [{ telefon: '044 000 11 22' }], veroeffentlicht: { kontakte: '\t\t044 000 11 22' } };
          kontakteAufloesen(p);
          return p.kontakte[0].telefon === '+41 44 000 11 22' && !kontakteNeu(p);
        })
      );
      await a.t.locator('#b-zurueck').click();
      for (const w of ['044 000 11 22', '0440001122', '+41 44 000']) {
        await a.t.locator('#suche').fill(w);
        await a.t.getByText('Telefonhaus').first().waitFor();
      }
      await a.t.locator('#suche').fill('');
    });
    await schritt('Anhänge: PDF öffnet sich im Fenster, Word wird heruntergeladen', async () => {
      await h.neuerPlan(a, 'Anhanghaus');
      const d = await PDFDocument.create();
      d.addPage([595, 842]).drawText('Grundriss');
      const wahl = a.s.waitForEvent('filechooser');
      await a.t.locator('#b-anhang').click();
      await (
        await wahl
      ).setFiles([
        { name: 'Grundriss EG.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await d.save()) },
        { name: 'Notiz.docx', mimeType: 'application/msword', buffer: Buffer.from('x') }
      ]);
      await h.gespeichert(a.t);
      await a.app.evaluate(({ session }) =>
        session.defaultSession.once('will-download', (e, x) => {
          e.preventDefault();
          globalThis.geladen = x.getFilename();
        })
      );
      const knoepfe = a.t.locator('#anhaenge button');
      await knoepfe.filter({ hasText: '.pdf' }).click();
      // Das Fenster war einmal da, blieb aber weiss: erst der PDF-Betrachter darin zeigt, dass der Anhang geladen ist
      // (Die Vorschau im Hauptfenster braucht denselben Betrachter, darum nur die Fenster der Anhänge)
      const offen = () =>
        a.app.evaluate(({ BrowserWindow }) =>
          BrowserWindow.getAllWindows()
            .map(w => w.webContents)
            .filter(c => /^(blob:|$)/.test(c.getURL()))
            .map(c => c.mainFrame.framesInSubtree.some(f => f.url.startsWith('chrome-extension://')))
        );
      const bis = Date.now() + 20000;
      while (!(await offen()).includes(true)) {
        gleich.ok(Date.now() < bis, 'Der Anhang wird nicht angezeigt');
        await new Promise(r => setTimeout(r, 200));
      }
      await a.app.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows()
          .filter(w => w.webContents.getURL().startsWith('blob:'))
          .forEach(w => w.destroy())
      );
      await knoepfe.filter({ hasText: '.docx' }).click();
      while (!(await a.app.evaluate(() => globalThis.geladen))) {
        gleich.ok(Date.now() < bis + 20000, 'Word wird nicht heruntergeladen');
        await new Promise(r => setTimeout(r, 200));
      }
      // Kein leeres Fenster bleibt zurück
      gleich.deepEqual(await offen(), []);
    });
    await schritt('Plan geht zu, während die Einstellungen offen sind: danach erscheint die Liste', async () => {
      await h.neuerPlan(a, 'Schnellhaus');
      await h.gespeichert(a.t);
      await h.einstellung(a.s, 'Kartenebenen');
      await a.rahmen().evaluate(() => planZu());
      await a.s.locator('#nav').getByRole('button', { name: 'Einsatzpläne' }).click();
      await a.t.locator('#v-liste').waitFor();
    });
    await schritt('beim Schliessen wird zuerst gespeichert', async () => {
      const c = await h.start({ ordner: [o], schliessen: true });
      await h.mitmachen(c, 'Cora');
      await c.s.getByRole('button', { name: 'Einsatzpläne', exact: true }).click();
      await c.rahmen().evaluate(() => Werkzeug.oeffneNr('8953-0020'));
      await c.t.locator('[name=nutzung]').fill('Kurz vor Schluss');
      await h.bild(c.s, 'leiste');
      const zu = c.app.waitForEvent('close');
      await c.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close());
      await zu;
      gleich.equal(lies('daten/EP_8953-0020.json').nutzung, 'Kurz vor Schluss');
    });
    gleich.deepEqual(
      [...a.fehler, ...b.fehler].filter(
        f =>
          !/bitte|gibt es doppelt|gibt es schon|in Arbeit|Gebäuderegister|401 \(Unauthorized\)|502 \(Bad Gateway\)/i.test(
            f
          )
      ),
      []
    );
  } catch (e) {
    await h.bild(a.s, 'fehler-a');
    await h.bild(b.s, 'fehler-b');
    console.log([...a.fehler, ...b.fehler].slice(0, 6));
    throw e;
  } finally {
    await a.app.close();
    await b.app.close();
  }
};
