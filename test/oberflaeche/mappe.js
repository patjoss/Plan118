'use strict';
// «Ordner drucken»: alles mit Register und Verweisen, danach nur die Änderungen
const gleich = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  { PDFDocument, PDFName } = require('pdf-lib'),
  h = require('./start');
module.exports = async schritt => {
  const o = h.ordner('mappe'),
    laden = path.dirname(o),
    a = await h.start({ ordner: [o] }),
    { s, t } = a,
    drucken = async (name, datei, danach = 'Gedruckt und eingelegt', wo = s.locator('#mappe'), n = 0) => {
      const pfad = path.join(laden, datei);
      await h.speicherort(a.app, pfad);
      await wo.getByRole('button', { name, exact: true }).click();
      await s.getByText('Das PDF ist bereit').waitFor();
      // Leere Hinweise dürfen keine «0» hinterlassen
      gleich.doesNotMatch(await s.locator('dialog').innerText(), /^\s*0\s*$/m);
      await s.locator('dialog').getByRole('button', { name: danach }).click();
      await s.locator('dialog').waitFor({ state: 'detached' });
      await h.bis(() => !!stand(n).offen === (danach === 'Später'));
      return PDFDocument.load(fs.readFileSync(pfad));
    },
    // Je Seite die Nummern der Seiten, auf die sie verweist
    spruenge = d => {
      const nr = new Map(d.getPages().map((x, i) => [x.ref.toString(), i + 1]));
      return d.getPages().map(x => {
        const an = x.node.Annots(),
          l = [];
        for (let i = 0; i < (an?.size() || 0); i++) {
          const z = an.lookup(i).lookup(PDFName.of('Dest'));
          if (z) l.push(nr.get(z.get(0).toString()) ?? 0);
        }
        return l;
      });
    },
    zeilen = async (datei, seite) => {
      const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs'),
        laedt = getDocument({ data: new Uint8Array(fs.readFileSync(path.join(laden, datei))), verbosity: 0 }),
        inhalt = await (await (await laedt.promise).getPage(seite)).getTextContent();
      await laedt.destroy();
      return inhalt.items.map(x => x.str.trim());
    },
    ordnerDatei = path.join(o, 'Arbeitsordner', 'mappen.json'),
    stand = (n = 0) => JSON.parse(fs.readFileSync(ordnerDatei, 'utf8'))[0].ordner[n],
    veroeffentlichen = async (wo = 'Dietikon') => {
      await t.locator('#b-speichern').click();
      await h.meldung(t, new RegExp('Veröffentlicht in ' + wo));
    };
  try {
    await h.einrichten(a);
    // Zwei Pläne am gleichen Ort verweisen aufeinander
    for (const n of ['Schulhaus', 'Turnhalle']) {
      await h.neuerPlan(a, n);
      await veroeffentlichen();
    }
    await schritt('Ordner anlegen und alles drucken: Deckblatt, Verzeichnis, Register, Verweise', async () => {
      await s.locator('#nav').getByRole('button', { name: 'Ordner drucken' }).click();
      await s.getByRole('button', { name: 'Neues Dossier' }).click();
      await s.getByLabel('Name', { exact: true }).fill('Tanklöschfahrzeug');
      await h.bild(s, 'mappe-neu');
      await s.locator('dialog').getByRole('button', { name: 'Speichern' }).click();
      await s.locator('dialog').waitFor({ state: 'detached' });
      await s.getByText('2 Einsatzpläne').waitFor();
      const d = await drucken('Alles drucken', 'alles.pdf'),
        z = spruenge(d);
      // 1 Deckblatt, 3 Verzeichnis, 5 Register, 7 Vorblatt: Alles beginnt vorn
      gleich.equal(z[2].length, 2);
      gleich.equal(z[2][0], 7);
      gleich.equal(z[2][1] % 2, 1);
      gleich.deepEqual(z[4], [3]);
      gleich.deepEqual(z[6], [z[2][1], 3]);
      gleich.ok(z.flat().every(Boolean), 'Ein Verweis zeigt ins Leere');
      gleich.equal(Object.keys(stand().stand.l).length, 2);
      await s.getByText('Der Ordner ist aktuell.').waitFor();
      await h.bild(s, 'mappe');
    });
    await schritt('Nur Änderungen: neuer Plan ganz, vom bestehenden nur das Vorblatt', async () => {
      await h.neuerPlan(a, 'Werkhof');
      await veroeffentlichen();
      await s.locator('#nav').getByRole('button', { name: 'Ordner drucken' }).click();
      await s.getByText('Seither 3 Änderungen: 1 neu, 2 nur das Vorblatt.').waitFor();
      const d = await drucken('Nur Änderungen', 'neu.pdf', 'Später'),
        z = spruenge(d);
      gleich.equal(z[0].length, 0); // Blatt mit den Änderungen
      gleich.equal(z[2].length, 3); // Verzeichnis: alle drei liegen bei, zwei nur als Vorblatt
      // Noch nicht bestätigt: Der alte Stand gilt weiter
      gleich.equal(Object.keys(stand().stand.l).length, 2);
      await s.getByText('Seither 3 Änderungen').waitFor();
      await s.getByText('Liegen die Blätter im Ordner?').waitFor();
      await h.bild(s, 'mappe-offen');
      await s.locator('#mappe').getByRole('button', { name: 'Gedruckt und eingelegt' }).click();
      await s.getByText('Der Ordner ist aktuell.').waitFor();
      gleich.equal(Object.keys(stand().stand.l).length, 3);
      gleich.equal(stand().offen, undefined);
    });
    await schritt('ein früherer Stand lässt sich wählen: Seine Änderungen stehen wieder an', async () => {
      await s.getByRole('button', { name: 'Stand ändern' }).click();
      await s.locator('.staende button').nth(1).waitFor();
      await h.bild(s, 'mappe-stand');
      await s.locator('.staende button').nth(1).click();
      await s.getByText('Seither 3 Änderungen: 1 neu, 2 nur das Vorblatt.').waitFor();
      gleich.equal(Object.keys(stand().stand.l).length, 2);
    });
    await schritt('Datum von Hand: seither Veröffentlichtes kommt ganz', async () => {
      const setzen = async tag => {
        await s.getByRole('button', { name: 'Stand ändern' }).click();
        await s.getByLabel('Anderes Datum').fill(tag);
        await s.getByRole('button', { name: 'Datum übernehmen' }).click();
      };
      await setzen('2024-03-01');
      await s.getByText('Im Ordner liegt der Stand vom 1. März 2024.').waitFor();
      await s.getByText('Seither 3 Änderungen: 3 neu oder zu ersetzen.').waitFor();
      gleich.deepEqual(stand().stand, { ab: '2024-03-01', doppel: true, reg: [], l: {} });
      const d = await drucken('Nur Änderungen', 'ab-datum.pdf');
      if (process.env.PLAN118_BILDER)
        fs.copyFileSync(path.join(laden, 'ab-datum.pdf'), path.join(process.env.PLAN118_BILDER, 'ab-datum.pdf'));
      gleich.equal(spruenge(d)[2].length, 3);
      await s.getByText('Der Ordner ist aktuell.').waitFor();
      gleich.equal(Object.keys(stand().stand.l).length, 3);
      const verlauf = JSON.parse(
        fs.readFileSync(path.join(o, 'Arbeitsordner', 'mappen', stand().id + '.json'), 'utf8')
      );
      gleich.equal(verlauf.length, 3);
    });
    await schritt('vom geänderten Einsatzkonzept kommen nur die Blätter mit einer Änderung', async () => {
      const { k } = a,
        r = s.frames().find(f => f.url().includes('/einsatzkonzept/')),
        freigeben = async () => {
          await k.locator('#b-frei').click();
          await k.locator('#fr-ok').click();
          await h.meldung(k, /Veröffentlicht in Einsatzkonzepte/);
          await s.locator('#nav').getByRole('button', { name: 'Ordner drucken' }).click();
          await s.getByText('1 Einsatzkonzepte').waitFor();
        };
      await h.einstellung(s, 'Einsatzkonzepte');
      const felder = k.locator('#v-einst').getByLabel('Kanal');
      await felder.nth(0).fill('Kanal A');
      await felder.nth(1).fill('Kanal B');
      await k.locator('#st-ok').click();
      await h.meldung(k, 'Gespeichert');
      await s.getByRole('button', { name: 'Startseite' }).click();
      await s.getByRole('button', { name: 'Neues Einsatzkonzept' }).click();
      await k.locator('#n-titel').fill('Ölsperre');
      await k.locator('#n-vorlage').selectOption({ label: 'Vorlage Ölsperre' });
      await k.getByRole('button', { name: 'Erstellen' }).click();
      await k.locator('#titel').getByText('Ölsperre').waitFor();
      // Zwei Seiten mehr, damit in der Mitte ein ganzes Blatt gleich bleibt
      await r.evaluate(() => {
        merke();
        const b = doc.bausteine.at(-1);
        for (const id of ['x1', 'x2']) doc.bausteine.push({ ...klon(b), id });
        formular();
      });
      await freigeben();
      const alles = await drucken('Alles drucken', 'mit-konzept.pdf'),
        seiten = stand().stand.l['einsatzkonzept:EK-01'].s.length;
      gleich.equal(seiten, 6);
      gleich.ok(alles.getPageCount() > seiten);
      await s.locator('#nav').getByRole('button', { name: 'Einsatzkonzepte' }).click();
      await r.evaluate(() => {
        merke();
        doc.ablage = 'Fahrzeug 2';
        doc.schluss.versionen.at(-1).t = 'Ablage ergänzt';
        formular();
      });
      await h.bis(() =>
        fs.readFileSync(path.join(o, 'Arbeitsordner', 'einsatzkonzepte', 'EK-01.json'), 'utf8').includes('Fahrzeug 2')
      );
      const vorher = stand().stand.l['einsatzkonzept:EK-01'].s;
      await freigeben();
      await s.getByText('Seither 1 Änderung: 1 zu ersetzen.').waitFor();
      const d = await drucken('Nur Änderungen', 'blaetter.pdf'),
        neu = stand().stand.l['einsatzkonzept:EK-01'].s,
        blatt = l => Array.from({ length: Math.ceil(l.length / 2) }, (_, i) => l.slice(2 * i, 2 * i + 2).join()),
        anders = blatt(neu).filter((x, i) => x !== blatt(vorher)[i]).length;
      // Seite 1 trägt die Version, die letzte Seite die Ablage. Dazwischen bleibt alles im Ordner.
      gleich.equal(neu.length, vorher.length);
      gleich.deepEqual([anders, blatt(neu).length], [2, 3]);
      gleich.equal(neu.filter((x, i) => x !== vorher[i]).length, 2);
      // Änderungsblatt, Verzeichnis, dann die Blätter
      gleich.equal(d.getPageCount(), 8);
      if (process.env.PLAN118_BILDER)
        fs.copyFileSync(path.join(laden, 'blaetter.pdf'), path.join(process.env.PLAN118_BILDER, 'blaetter.pdf'));
      if (process.env.PLAN118_BILDER)
        fs.copyFileSync(path.join(laden, 'mit-konzept.pdf'), path.join(process.env.PLAN118_BILDER, 'mit-konzept.pdf'));
    });
    await schritt(
      'zwei Ordner im Dossier: jeder hat seinen eigenen Stand, das Verzeichnis trennt die Ortschaften',
      async () => {
        await h.neuerPlan(a, 'Magazin');
        await t.locator('[name=ort]').fill('8000 Musterdorf');
        await veroeffentlichen('Musterdorf');
        // So sah die Datei bis 0.23 aus: Der Stand gehörte zum Ordner selbst
        const [m] = JSON.parse(fs.readFileSync(ordnerDatei, 'utf8')),
          [{ id, stand: alt }] = m.ordner;
        delete m.ordner;
        fs.writeFileSync(ordnerDatei, JSON.stringify([{ ...m, id, stand: alt }]));
        await s.locator('#nav').getByRole('button', { name: 'Ordner drucken' }).click();
        await s.getByRole('button', { name: 'Anpassen' }).click();
        await s.getByLabel('Ordner 1', { exact: true }).fill('TLF');
        await s.getByRole('button', { name: '+ Ordner' }).click();
        await s.getByLabel('Ordner 2', { exact: true }).fill('tlf');
        await s.locator('dialog').getByRole('button', { name: 'Speichern' }).click();
        await s.getByText('Bitte jedem Ordner einen eigenen Namen geben.').waitFor();
        await s.getByLabel('Ordner 2', { exact: true }).fill('KLF');
        await h.bild(s, 'mappe-ordner-anpassen');
        await s.locator('dialog').getByRole('button', { name: 'Speichern' }).click();
        await s.locator('dialog').waitFor({ state: 'detached' });
        const zeile = n => s.locator('.papierordner').filter({ has: s.getByRole('heading', { name: n, exact: true }) });
        await zeile('KLF').getByText('Noch nie gedruckt.').waitFor();
        await zeile('TLF').getByText('Seither 1 Änderung: 1 neu.').waitFor();
        gleich.deepEqual(stand(0).stand, alt);
        const d = await drucken('Alles drucken', 'klf.pdf', 'Gedruckt und eingelegt', zeile('KLF'), 1);
        gleich.equal(spruenge(d)[2].length, 5);
        // Je Ortschaft einmal die Strasse als Zwischentitel, nicht vor jedem Plan
        gleich.equal((await zeilen('klf.pdf', 3)).filter(x => x === 'Schulstrasse').length, 2);
        await zeile('KLF').getByText('Der Ordner ist aktuell.').waitFor();
        await zeile('TLF').getByText('Seither 1 Änderung: 1 neu.').waitFor();
        gleich.deepEqual(stand(0).stand, alt);
        await h.bild(s, 'mappe-ordner');
        if (process.env.PLAN118_BILDER)
          fs.copyFileSync(path.join(laden, 'klf.pdf'), path.join(process.env.PLAN118_BILDER, 'klf.pdf'));
        // Einen Ordner entfernen lässt den anderen stehen
        await s.getByRole('button', { name: 'Anpassen' }).click();
        await s.getByRole('button', { name: 'Ordner 1 entfernen' }).click();
        await s.locator('dialog').getByRole('button', { name: 'Speichern' }).click();
        await s.locator('dialog').getByRole('button', { name: 'Entfernen', exact: true }).click();
        await zeile('TLF').waitFor({ state: 'detached' });
        gleich.equal(stand().name, 'KLF');
        gleich.equal(Object.keys(stand().stand.l).length, 5);
        await h.bis(() => fs.readdirSync(path.join(o, 'Arbeitsordner', 'mappen')).length === 1);
      }
    );
    const d = s.locator('dialog').first(),
      w = s.locator('dialog.planwahl'),
      speichern = async () => {
        // Das Fenster schliesst, bevor die Datei geschrieben ist
        const stand = () => fs.statSync(ordnerDatei, { throwIfNoEntry: false })?.mtimeMs,
          vorher = stand();
        await d.getByRole('button', { name: 'Speichern' }).click();
        await d.waitFor({ state: 'detached' });
        await h.bis(() => stand() !== vorher);
        await s.locator('#mappe:not([inert])').waitFor();
      },
      anpassen = () => s.getByRole('button', { name: 'Anpassen' }).click(),
      waehlen = () => d.getByRole('button', { name: 'Pläne wählen …' }).click(),
      uebernehmen = async () => {
        await w.getByRole('button', { name: 'Übernehmen' }).click();
        await w.waitFor({ state: 'detached' });
      };
    await schritt('Ortschaft gilt für alle Register, Unklares fällt auf, einzeln abwählbar', async () => {
      await s.locator('#nav').getByRole('button', { name: 'Ordner drucken' }).click();
      await anpassen();
      await d.getByLabel('8000 Musterdorf').check();
      await d.getByText('Einsatzpläne: 1 von 4').waitFor();
      await d.getByText('Einsatzkonzepte: 1 von 1, 1 ohne Ortschaft').waitFor();
      await h.bild(s, 'mappe-wahl');
      await speichern();
      await s.getByText('Ohne Ortschaft und darum vorerst dabei: EK-01.').waitFor();
      await s.getByText('Seither 3 Änderungen: 3 herauszunehmen.').waitFor();
      // Abwählen
      await anpassen();
      await waehlen();
      await w.getByLabel(/EK-01/).uncheck();
      await uebernehmen();
      await d.getByText('Einsatzkonzepte: 0 von 1').waitFor();
      await speichern();
      await s.getByText('Seither 4 Änderungen: 4 herauszunehmen.').waitFor();
      gleich.equal(await s.getByText('Ohne Ortschaft und darum').count(), 0);
      gleich.deepEqual(JSON.parse(fs.readFileSync(ordnerDatei, 'utf8'))[0].wahl, { 'einsatzkonzept:EK-01': false });
    });
    await schritt('was im Dossier eines Einsatzplans steckt, kommt nicht nochmals separat', async () => {
      const ids = () => Object.keys(stand().stand.l).filter(x => x.startsWith('einsatzkonzept'));
      // Der offene Plan ist «Magazin». Mit dem Verknüpfen erneuert sich sein Dossier.
      await s.locator('#nav').getByRole('button', { name: 'Einsatzpläne' }).click();
      await t.locator('#ek-wahl').selectOption({ label: 'EK-01 Ölsperre' });
      await h.meldung(t, 'EK-01 ist verknüpft');
      await s.locator('#nav').getByRole('button', { name: 'Ordner drucken' }).click();
      await anpassen();
      await waehlen();
      await w.getByText('Schon dabei mit EP-8953-0004').waitFor();
      await uebernehmen();
      // Ohne Anhänge oder ohne den Plan braucht es das Konzept wieder separat
      await d.getByLabel('Einsatzpläne mit allen Anhängen').uncheck();
      await waehlen();
      await w.getByLabel(/EK-01/).check();
      await uebernehmen();
      await d.getByText('Einsatzkonzepte: 1 von 1').waitFor();
      await speichern();
      await drucken('Alles drucken', 'separat.pdf');
      gleich.deepEqual(ids(), ['einsatzkonzept:EK-01']);
      await anpassen();
      await d.getByLabel('Einsatzpläne mit allen Anhängen').check();
      await d.getByText('Einsatzkonzepte: 0 von 1').waitFor();
      await waehlen();
      const plan = w.getByLabel(/Magazin/),
        konzept = w.getByLabel(/EK-01/);
      await plan.uncheck();
      gleich.equal(await konzept.isChecked(), true);
      await plan.check();
      gleich.equal(await konzept.isChecked(), false);
      await uebernehmen();
      await speichern();
      await s.getByText('Seither 2 Änderungen: 1 zu ersetzen, 1 herauszunehmen.').waitFor();
      const p = await drucken('Alles drucken', 'dabei.pdf');
      gleich.deepEqual(ids(), []);
      gleich.ok(p.getPageCount() > 6, 'Das Konzept fehlt im Dossier des Einsatzplans');
    });
    const dossiers = () => JSON.parse(fs.readFileSync(ordnerDatei, 'utf8'));
    await schritt('nur ausgewählte Pläne: Fenster mit Suche und Filter', async () => {
      await s.getByRole('button', { name: 'Neues Dossier' }).click();
      await d.getByLabel('Name', { exact: true }).fill('Schulen');
      await d.getByLabel('Nur ausgewählte Pläne').check();
      gleich.equal(await d.getByLabel('8000 Musterdorf').isVisible(), false);
      await d.getByRole('button', { name: 'Speichern' }).click();
      await s.getByText('Bitte mindestens einen Plan wählen.').waitFor();
      await waehlen();
      await w.getByText('0 von 5 gewählt').waitFor();
      const sichtbar = () => w.locator('.planliste input:visible').count();
      await w.getByLabel('Pläne suchen').fill('schul 0001');
      gleich.equal(await sichtbar(), 1);
      await w.getByRole('button', { name: 'Alle angezeigten wählen' }).click();
      await w.getByText('1 von 5 gewählt').waitFor();
      await w.getByLabel('Pläne suchen').fill('');
      await w.getByLabel('Ortschaft').selectOption('8000 Musterdorf');
      gleich.equal(await sichtbar(), 2); // Magazin und das Konzept, das damit verknüpft ist
      await w.getByLabel('Register').selectOption('einsatzkonzept');
      gleich.equal(await sichtbar(), 1);
      await w.getByLabel(/EK-01/).check();
      await w.getByLabel('Ortschaft').selectOption('');
      await w.getByLabel('Register').selectOption('');
      await h.bild(s, 'mappe-planwahl');
      await w.getByLabel('Anzeigen').selectOption('an');
      gleich.equal(await sichtbar(), 2);
      await w.getByLabel('Pläne suchen').fill('gibt es nicht');
      await w.getByText('Kein Plan passt zu Suche und Filter.').waitFor();
      await uebernehmen();
      await d.getByText('Einsatzpläne: 1 von 4').waitFor();
      await h.bild(s, 'mappe-nur');
      await speichern();
      gleich.deepEqual(dossiers()[1].wahl, { 'einsatzplan:8953-1': true, 'einsatzkonzept:EK-01': true });
      await s.getByText('Ausgewählte Pläne: 1 Einsatzpläne, 1 Einsatzkonzepte').waitFor();
      // Drucken schreibt den Stand in den ersten Ordner dieses Dossiers
      const pfad = path.join(laden, 'auswahl.pdf');
      await h.speicherort(a.app, pfad);
      await s
        .locator('#mappe .einstkarte')
        .filter({ hasText: 'Schulen' })
        .getByRole('button', { name: 'Alles drucken' })
        .click();
      await s.getByText('Das PDF ist bereit').waitFor();
      await d.getByRole('button', { name: 'Gedruckt und eingelegt' }).click();
      await h.bis(() => !!dossiers()[1].ordner[0].stand);
      gleich.deepEqual(Object.keys(dossiers()[1].ordner[0].stand.l), ['einsatzplan:8953-1', 'einsatzkonzept:EK-01']);
      gleich.ok((await zeilen('auswahl.pdf', 1)).includes('Dietikon'));
    });
    await schritt(
      'in der Liste markierte Einsatzpläne werden ein Dossier, Unveröffentlichtes ist genannt',
      async () => {
        await h.neuerPlan(a, 'Entwurf');
        await t.locator('#b-zurueck').click();
        for (const n of ['0002', '0005']) await t.getByLabel(new RegExp(n + '.*auswählen')).check();
        await h.bild(s, 'mappe-markiert');
        await t.getByRole('button', { name: 'Dossier erstellen' }).click();
        await d.getByLabel('Name', { exact: true }).fill('Markierte');
        gleich.equal(await d.getByLabel('Nur ausgewählte Pläne').isChecked(), true);
        await d.getByText('Einsatzpläne: 1 von 4').waitFor();
        await d.getByText('Gewählt, aber noch nicht veröffentlicht: 8953-0005.').waitFor();
        await speichern();
        const [, , m] = dossiers();
        gleich.deepEqual([m.arten, m.nurWahl], [['einsatzplan'], true]);
        gleich.deepEqual(m.wahl, { 'einsatzplan:8953-2': true, 'einsatzplan:8953-5': true });
        await s.getByText('Gewählt, aber noch nicht veröffentlicht: 8953-0005.').waitFor();
      }
    );
    await schritt('ein Klick zählt, auch wenn die Startseite währenddessen neu zeichnet', async () => {
      await s.getByRole('button', { name: 'Startseite' }).click();
      const knopf = s.getByRole('button', { name: 'Neuer Einsatzplan' });
      await knopf.hover();
      await s.mouse.down();
      await s.evaluate(() => Huelle.standNeu());
      await s.mouse.up();
      await t.locator('#adresse').waitFor();
      gleich.equal(await s.evaluate(() => Huelle.standWartet), false);
    });
    gleich.deepEqual(a.fehler, []);
  } catch (e) {
    await h.bild(s, 'fehler-m');
    console.log(a.fehler.slice(0, 5));
    throw e;
  } finally {
    await a.app.close();
  }
};
