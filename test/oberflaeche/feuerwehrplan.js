'use strict';
// Feuerwehrplan aus einem Einsatzplan und aus einer Adresse, zeichnen, freigeben, veröffentlichen
const gleich = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  { PDFDocument } = require('pdf-lib'),
  h = require('./start');
module.exports = async schritt => {
  const o = h.ordner('fp'),
    arbeit = path.join(o, 'Arbeitsordner'),
    lies = n => JSON.parse(fs.readFileSync(path.join(arbeit, n), 'utf8')),
    a = await h.start({ ordner: [o] }),
    { s, t, f } = a;
  const fpOffen = async () => {
    await f.locator('#v-edit').waitFor();
    await h.gespeichert(f);
  };
  try {
    await h.einrichten(a);
    await h.neuerPlan(a, 'Schulhaus');
    await h.gespeichert(t);
    await schritt('Einstellungen: Schlauchlänge und Funk gelten für alle', async () => {
      await h.einstellung(s, 'Feuerwehrpläne');
      await f.locator('#e-schlauch').fill('40');
      await f.locator('#e-funk input').nth(1).fill('6');
      await f.locator('#b-esichern').click();
      await h.meldung(f, 'Gespeichert');
      const e = lies('einstellungen.json');
      gleich.equal(e.schlauch, 40);
      gleich.deepEqual(e.funkvorlage[0], ['Einsatzleitung', '6']);
      gleich.equal(e.org.name, 'Feuerwehr Musterwil');
    });
    await schritt('neuer Plan aus dem Einsatzplan übernimmt Nummer, Adresse und Funk', async () => {
      await s.getByRole('button', { name: 'Startseite' }).click();
      await s.getByRole('button', { name: 'Neuer Feuerwehrplan' }).click();
      await f.locator('#neu-ep').waitFor();
      gleich.equal(await f.locator('#n-ok').isDisabled(), true);
      await f.locator('#n-ep').fill('schulhaus');
      await f.locator('#ep-liste button').click();
      await f.locator('#n-ok').click();
      await fpOffen();
      const p = lies('feuerwehrplaene/FP_8953-0001.json');
      gleich.equal(p.name, 'Schulhaus');
      gleich.equal(p.funk[0].kanal, '6');
      await h.bis(() => !fs.readdirSync(path.join(arbeit, 'nummern')).length);
      gleich.match(await f.locator('#titel').textContent(), /^FP-8953-0001 Schulhaus/);
    });
    await schritt('eingezeichnete Leitung wird gespeichert, Schläuche mit 40 m', async () => {
      const r = await f.locator('#ebene').boundingBox(),
        P = (x, y) => [r.x + r.width * x, r.y + r.height * y];
      await f.locator('#ebene').click({ position: { x: 20, y: 20 } });
      await s.keyboard.press('l');
      await s.mouse.click(...P(0.3, 0.3));
      await s.mouse.click(...P(0.6, 0.5));
      await s.keyboard.press('Enter');
      await h.gespeichert(f);
      const e = lies('feuerwehrplaene/FP_8953-0001.json').elemente.at(-1);
      gleich.equal(e.art, 'linie');
      gleich.equal(e.pts.length, 2);
      await f.getByText(/zu 40 m, mit 10 % Reserve/).waitFor();
    });
    await schritt('Signale, Umleitung und Sperrung für einen Anlass', async () => {
      await s.keyboard.press('Escape');
      const r = await f.locator('#ebene').boundingBox(),
        P = (x, y) => [r.x + r.width * x, r.y + r.height * y],
        typen = () => lies('feuerwehrplaene/FP_8953-0001.json').elemente.map(e => e.typ),
        vorher = typen().length;
      await f.locator('#suche-zeichen, [placeholder="Zeichen suchen"]').first().fill('umleitung');
      await f.getByRole('button', { name: 'Wegweiser Umleitung', exact: true }).last().click();
      await s.mouse.click(...P(0.7, 0.3));
      await f.getByLabel('Beschriftung').fill('Umleitung Bus');
      await s.keyboard.press('Escape');
      await f.getByRole('button', { name: 'Umleitung', exact: true }).last().click();
      await s.mouse.click(...P(0.65, 0.7));
      await s.mouse.click(...P(0.85, 0.6));
      await s.keyboard.press('Enter');
      await f.locator('[placeholder="Zeichen suchen"]').fill('');
      await h.gespeichert(f);
      gleich.deepEqual(typen().slice(vorher), ['vumleitung', 'umleitung']);
      gleich.equal(lies('feuerwehrplaene/FP_8953-0001.json').elemente[vorher].text, 'Umleitung Bus');
      gleich.ok(await f.locator('body').evaluate(() => legende(blatt).some(q => q.name === 'Umleitung')));
      await f.locator('body').evaluate(() => {
        const alt = doc.elemente;
        const n = Object.entries(SYM).filter(([, d]) => ['Signale und Umleitung', 'Anlass'].includes(d.g)),
          k = blatt.karte;
        doc.elemente = [
          ...n.map(([typ], i) => {
            const [lon, lat] = auf([100 + (i % 8) * 140, 130 + Math.floor(i / 8) * 110], k);
            return { id: 'x' + i, art: 'sym', typ, lon, lat, gr: 2, rot: 0 };
          }),
          { id: 'l1', art: 'linie', typ: 'sperrung', pts: [auf([120, 480], k), auf([500, 480], k)] },
          {
            id: 'l2',
            art: 'linie',
            typ: 'umleitung',
            kurve: true,
            pts: [auf([560, 500], k), auf([760, 440], k), auf([980, 500], k)]
          }
        ];
        male();
        window.zurueckTest = alt;
      });
      await h.bild(s, 'verkehr');
      await f.locator('body').evaluate(() => {
        doc.elemente = window.zurueckTest;
        male();
      });
    });
    await schritt('freigeben und veröffentlichen, der Plan hängt danach am Einsatzplan', async () => {
      await s.keyboard.press('Escape');
      await f.locator('#ebene').click({ position: { x: 20, y: 20 } });
      await f.getByRole('button', { name: 'Plan freigeben' }).click();
      await f.locator('#f-ja').click();
      await h.meldung(f, 'Freigegeben');
      await h.kopfEnde(f);
      await f.locator('#b-pub').click();
      await h.meldung(f, /Veröffentlicht in Dietikon \/ Schulstrasse \/ 13/);
      await f.locator('.epwartet').getByText('EP-8953-0001').waitFor();
      await f.getByRole('button', { name: 'Später' }).click();
      const d = path.join(o, 'Veröffentlicht', 'Dietikon', 'Schulstrasse', '13', 'FP_8953-0001_Detailplaene.pdf'),
        pdf = await PDFDocument.load(fs.readFileSync(d));
      gleich.equal(pdf.getPageCount(), 1);
      gleich.equal(pdf.getAuthor(), 'Feuerwehr Musterwil');
      gleich.deepEqual(lies('daten/EP_8953-0001.json').anhaenge, [
        { typ: 'FP', datei: 'FP_8953-0001_Detailplaene.pdf' }
      ]);
      const p = lies('feuerwehrplaene/FP_8953-0001.json');
      gleich.equal(p.freigabe.von, 'Anna');
      gleich.equal(p.veroeffentlicht.revision, p.revision);
      gleich.equal(await f.locator('#b-pub').isDisabled(), true);
      await h.bild(s, 'fp-edit');
    });
    await schritt('der offene Einsatzplan kennt den neuen Anhang ohne Konflikt', async () => {
      await s.getByRole('button', { name: 'Einsatzpläne', exact: true }).click();
      await t.locator('#anhaenge').getByText('FP_8953-0001').first().waitFor();
      await t.locator('[name=nutzung]').fill('Schule');
      await h.gespeichert(t);
      const p = lies('daten/EP_8953-0001.json');
      gleich.equal(p.nutzung, 'Schule');
      gleich.equal(p.anhaenge.length, 1);
    });
    await schritt('Änderung hebt die Freigabe auf, verwerfen bringt sie zurück', async () => {
      await s.getByRole('button', { name: 'Feuerwehrpläne', exact: true }).click();
      await f.getByLabel('Titel').fill('Übersicht');
      gleich.equal(await f.locator('#b-pub').isDisabled(), false);
      await h.gespeichert(f);
      gleich.equal(lies('feuerwehrplaene/FP_8953-0001.json').freigabe, null);
      await f.getByRole('button', { name: 'Änderungen verwerfen' }).click();
      await f.locator('#f-ja').click();
      await h.meldung(f, 'verworfen');
      const p = lies('feuerwehrplaene/FP_8953-0001.json');
      gleich.equal(p.freigabe.von, 'Anna');
      gleich.equal(p.veroeffentlicht.revision, p.revision);
      gleich.equal(p.blaetter[0].titel, 'Schadenplatzorganisation');
    });
    await schritt('Funkkanal und Abschnitt sind getrennt, ein Abschnitt kann einen Kanal benutzen', async () => {
      await f.getByRole('button', { name: 'Funk und Abschnitte' }).click();
      await f.locator('#d-neu').waitFor();
      gleich.equal(await f.locator('#abschnitte .funkz').count(), 0);
      await f.locator('#funk input').nth(3).fill('Pol 1');
      await f.locator('#b-abschnitt').click();
      await f.locator('#abschnitte input').fill('Abschnitt Nord');
      await f.locator('#abschnitte select').selectOption({ label: 'Kanal 6, Einsatzleitung' });
      await f.locator('#n-ok').click();
      await h.gespeichert(f);
      const p = lies('feuerwehrplaene/FP_8953-0001.json');
      gleich.equal(p.funk[1].kanal, 'Pol 1');
      gleich.deepEqual(
        p.abschnitte.map(x => [x.name, x.funk]),
        [['Abschnitt Nord', p.funk[0].id]]
      );
    });
    await schritt('zu sehen auf: alle Blätter, nur dieses oder einzeln gewählt', async () => {
      const plan = () => lies('feuerwehrplaene/FP_8953-0001.json'),
        sicht = f.locator('#eigenschaften .sicht, .sicht').first();
      await f.locator('#blaetter select, #blaetter button').last().waitFor();
      const wahl = f.locator('#blaetter select');
      if (await wahl.count()) await wahl.selectOption({ index: 1 });
      else await f.locator('#blaetter button').last().click();
      await h.bis(() => plan().blaetter.length === 2);
      const [b1, b2] = plan().blaetter,
        id = plan().elemente.find(e => e.art === 'linie').id;
      await f.locator('#blaetter').getByText(b1.titel).first().click();
      const r = await f.locator('#ebene').boundingBox();
      await s.mouse.click(r.x + r.width * 0.45, r.y + r.height * 0.4);
      await sicht.getByText('Zu sehen auf').waitFor();
      await h.bild(s, 'fp-sicht');
      await sicht.getByRole('button', { name: 'Nur auf diesem' }).click();
      await h.bis(() => plan().elemente.find(e => e.id === id).nurBlatt === b1.id);
      gleich.equal(await sicht.getByRole('checkbox', { name: b2.titel }).isChecked(), false);
      await sicht.getByRole('checkbox', { name: b2.titel }).check();
      await h.bis(() => !plan().elemente.find(e => e.id === id).nurBlatt);
      gleich.equal(await sicht.getByRole('checkbox', { name: b2.titel }).isChecked(), true);
      await sicht.getByRole('checkbox', { name: b2.titel }).uncheck();
      await h.bis(() => plan().blaetter[1].aus.includes(id));
      await f.locator('#blaetter').getByText(b2.titel).last().click();
      await f.locator('.sicht summary').click();
      await h.bild(s, 'fp-blatt');
      await f.locator('.fehlt').getByRole('button', { name: 'Zeigen' }).first().click();
      await h.bis(() => !plan().blaetter[1].aus.includes(id));
    });
    await schritt('ein neuer Name im Einsatzplan wird zum Übernehmen angeboten', async () => {
      await s.getByRole('button', { name: 'Einsatzpläne', exact: true }).click();
      await t.locator('[name=name]').fill('Schulhaus Dorf');
      await h.gespeichert(t);
      await t.locator('#b-fp').getByText('Öffnen').waitFor();
      await t.locator('#b-fp').click();
      await f.locator('#verbindung').getByText('Schulhaus Dorf').waitFor();
      await f.locator('#verbindung button').click();
      await h.bis(() => lies('feuerwehrplaene/FP_8953-0001.json').name === 'Schulhaus Dorf');
    });
    await schritt('Knopf im Einsatzplan legt den Feuerwehrplan mit derselben Nummer an', async () => {
      gleich.equal(await h.neuerPlan(a, 'Werkhof'), '8953-0002');
      await h.gespeichert(t);
      await t.locator('#fp-stand').getByText('Noch keiner').waitFor();
      await t.locator('#b-fp').click();
      await f.locator('#titel').getByText('FP-8953-0002 Werkhof').waitFor();
      await fpOffen();
      gleich.equal(lies('feuerwehrplaene/FP_8953-0002.json').strasse, 'Schulstrasse 13');
      await h.bis(() => !fs.readdirSync(path.join(arbeit, 'nummern')).length);
      await s.getByRole('button', { name: 'Startseite' }).click();
      await s.getByRole('button', { name: 'Neuer Feuerwehrplan' }).click();
      await f.locator('#ep-liste button').getByText('Öffnen').first().waitFor();
      gleich.equal(await f.locator('#ep-liste em').count(), 2);
      await h.bild(s, 'fp-neu');
      await f.locator('#n-ab').click();
    });
    await schritt('Startseite zeigt beide Planarten und sucht in beiden', async () => {
      await s.getByRole('button', { name: 'Startseite' }).click();
      await s.locator('.liste').getByText('FP-8953-0002').waitFor();
      await h.bild(s, 'fp-start');
      await s.locator('#s-suche').fill('schulhaus');
      await s.getByRole('heading', { name: 'Feuerwehrpläne (1)' }).waitFor();
      await s.getByRole('heading', { name: 'Einsatzpläne (1)' }).waitFor();
      await s.getByRole('button', { name: 'FP-8953-0001 Schulhaus' }).click();
      await f.locator('#titel').getByText('FP-8953-0001').waitFor();
      await f.locator('#b-zurueck').click();
      await f.locator('#v-liste').waitFor();
      await s.waitForTimeout(500);
      await h.bild(s, 'fp-liste');
    });
    await schritt('Pläne mit Einsatzplan bleiben in der Liste', async () => {
      await f.locator('#suche').fill('');
      await h.bis(async () => (await f.locator('#tab tr.plan').count()) === 2);
    });
    await schritt('ist der Einsatzplan aktuell, erneuert der Feuerwehrplan das Dossier von selbst', async () => {
      const ep = () => lies('daten/EP_8953-0002.json'),
        seiten = async () =>
          (
            await PDFDocument.load(
              fs.readFileSync(path.join(o, 'Veröffentlicht', 'Dietikon', 'Schulstrasse', '13', '8953-0002_Dossier.pdf'))
            )
          ).getPageCount();
      await s.getByRole('button', { name: 'Einsatzpläne', exact: true }).click();
      if (await t.locator('#v-liste').isVisible()) await t.getByRole('button', { name: 'Werkhof' }).first().click();
      await t.locator('#b-speichern').click();
      await h.meldung(t, /Veröffentlicht in/);
      const vorher = await seiten();
      await s.getByRole('button', { name: 'Feuerwehrpläne', exact: true }).click();
      await f.locator('#tab').getByRole('button', { name: 'Werkhof' }).click();
      await f.locator('#b-pub').click();
      await f.locator('#f-ja').click();
      await h.meldung(f, /Das Dossier des Einsatzplans ist erneuert/);
      gleich.equal(await f.locator('.epwartet').count(), 0);
      gleich.equal(ep().pdfOffen, false);
      gleich.equal(await seiten(), vorher + 1);
      // Daran erkennt «Ordner drucken», dass er nicht nochmals separat braucht
      const [fp, plan] = await Promise.all(
        [a.fpRahmen(), a.rahmen()].map(r =>
          r.evaluate(async () => {
            const { datei, enthaelt } = (await Werkzeug.paket({})).l.find(x => x.schluessel === '8953-2');
            return { datei, enthaelt };
          })
        )
      );
      gleich.deepEqual(plan.enthaelt, [fp.datei]);
    });
    gleich.deepEqual(
      a.fehler.filter(x => !/bitte|Gebäuderegister|Höhenprofil/i.test(x)),
      []
    );
  } catch (e) {
    await h.bild(s, 'fehler-fp');
    console.log(a.fehler.slice(0, 8));
    throw e;
  } finally {
    await a.app.close();
  }
};
