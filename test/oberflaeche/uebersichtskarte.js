'use strict';
// Übersichtskarte der Einsatzinformationen: Zeitraum und Themen wählen, verschieben, Massstab, PDF mit und ohne zweite Seite
const gleich = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  { PDFDocument } = require('pdf-lib'),
  h = require('./start');
const tag = n => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
module.exports = async schritt => {
  const o = h.ordner('uk'),
    ordner = path.join(o, 'Arbeitsordner', 'einsatzinfo'),
    a = await h.start({ ordner: [o], echt: !!process.env.PLAN118_ECHT }),
    { app, s, ei: w } = a,
    ablegen = (i, mehr) => {
      const x = 2672000 + (i % 7) * 130 - 300,
        y = 1251000 + Math.floor(i / 7) * 170 - 250,
        d = {
          id: 'k' + i,
          nr: `EI-2027-${String(i + 1).padStart(3, '0')}`,
          art: 'sperrung',
          titel: `Musterstrasse ${i + 1} gesperrt`,
          ort: `Musterstrasse ${i + 1}, 8953 Dietikon`,
          ab: tag(1) + 'T07:00',
          bis: tag(3) + 'T17:00',
          durchfahrt: 'zu',
          formen: [{ id: 'f', typ: 'strecke', g: [[x, y], [x + 90, y + 30]] }], // prettier-ignore
          basis: 'av',
          revision: 2,
          veroeffentlicht: { revision: 2, datum: tag(0) },
          ...mehr
        };
      fs.writeFileSync(path.join(ordner, `EI_${d.id}.json`), JSON.stringify(d));
    },
    pdf = async name => {
      const r = await a.eiRahmen().evaluate(async () => {
        const b = new Uint8Array(await (await uebersichtskartePdf()).arrayBuffer());
        return btoa(Array.from(b, z => String.fromCharCode(z)).join(''));
      });
      if (process.env.PLAN118_BILDER)
        fs.writeFileSync(path.join(process.env.PLAN118_BILDER, name + '.pdf'), Buffer.from(r, 'base64'));
      return PDFDocument.load(r);
    },
    mm = p => [p.getWidth(), p.getHeight()].map(n => Math.round((n / 72) * 25.4)),
    sichtbar = async n => w.locator('#uk-liste > b').getByText(`${n} auf der Karte`, { exact: true }).waitFor(),
    nummern = () => w.locator('#uk-schirm .zeiger text').allTextContents();
  try {
    await h.einrichten(a);
    fs.mkdirSync(ordner, { recursive: true });
    ablegen(0);
    ablegen(3, {
      art: 'baustelle',
      durchfahrt: 'eng',
      titel: 'Bachweg nur eingeschränkt befahrbar, lange Umfahrung nötig',
      ab: tag(0) + 'T07:00'
    });
    ablegen(9, { durchfahrt: 'einbahn', formen: [{ id: 'f', typ: 'einbahn', g: [[2672200, 1251300], [2672400, 1251380]] }, { id: 'g', typ: 'zufahrt', g: [[2671800, 1251300], [2672000, 1251380]] }] }); // prettier-ignore
    ablegen(5, { ab: tag(-20) + 'T07:00', bis: tag(-10) + 'T17:00', titel: 'Alte <b>Sperrung</b>' });
    ablegen(6, { veroeffentlicht: undefined, titel: 'Noch ein Entwurf' });
    await s.locator('#nav').getByRole('button', { name: 'Einsatzinformationen' }).click();
    await w.locator('#v-liste').waitFor();
    await a.eiRahmen().evaluate(() => listeLaden());
    await schritt('öffnen: nur Veröffentlichtes der nächsten 30 Tage, älteste zuerst', async () => {
      await h.mehr(w, 'b-ukarte');
      await sichtbar(3);
      gleich.deepEqual(await nummern(), ['1', '2', '3']);
      gleich.match(await w.locator('#uk-schirm .ei').first().textContent(), /^1Bachweg nur/);
      await w.locator('#uk-schirm .gross').getByText('informationen').waitFor();
      gleich.match(await w.locator('#uk-schirm .art').textContent(), /^\d\d\.\d\d\.\d{4} bis /);
      await new Promise(r => setTimeout(r, process.env.PLAN118_ECHT ? 8000 : 300));
      await h.bild(s, 'uk-schirm');
      // Der Plankopf liegt neben dem Gezeichneten, nicht darüber
      const kopf = await w.locator('#uk-schirm .spalte').boundingBox();
      for (const z of await w.locator('#uk-schirm .zeiger').all())
        gleich.ok((await z.boundingBox()).x > kopf.x + kopf.width);
    });
    await schritt('Themen, Entwürfe und einzelne abwählen', async () => {
      await w.getByLabel('Baustelle (1)').uncheck();
      await sichtbar(2);
      await w.getByLabel(/^Gesperrt/).uncheck();
      await sichtbar(1);
      gleich.equal(await w.locator('#uk-schirm .legende').getByText('Zufahrt Feuerwehr').count(), 1);
      await w.getByLabel('Zufahrten').uncheck();
      gleich.equal(await w.locator('#uk-schirm .legende').getByText('Zufahrt Feuerwehr').count(), 0);
      await w.getByLabel('Zufahrten').check();
      await w.getByLabel('Baustelle (1)').check();
      await w.getByLabel(/^Gesperrt/).check();
      await w.getByLabel(/^Entwürfe/).check();
      await sichtbar(4);
      await w.locator('#uk-schirm .ei').getByText('· Entwurf').waitFor();
      await w.getByLabel(/Noch ein Entwurf/).uncheck();
      await sichtbar(3);
    });
    await schritt('Zeitraum: «Alle» zeigt auch Vergangenes, ein leerer sagt es', async () => {
      await w.getByRole('button', { name: 'Alle', exact: true }).click();
      await sichtbar(4);
      await w.locator('#uk-schirm .ei').getByText('Alte <b>Sperrung</b>').waitFor();
      await w.getByLabel('Von').fill(tag(100));
      await w.getByLabel('Bis').fill(tag(110));
      await sichtbar(0);
      await w.getByText('Im gewählten Zeitraum gilt keine Einsatzinformation. 5 liegen ausserhalb.').waitFor();
      await w.locator('#uk-pdf').click();
      await h.meldung(w, 'Auf der Karte ist noch nichts');
      await w.getByRole('button', { name: '30 Tage' }).click();
      await sichtbar(3);
    });
    await schritt('verschieben und Massstab, «Automatisch» holt alles zurück', async () => {
      const auto = await a.eiRahmen().evaluate(() => document.querySelector('#uk-mst').options[0].textContent),
        b = await w.locator('#uk-blatt').boundingBox(),
        vorher = await w.locator('#uk-schirm .zeiger').first().boundingBox();
      await s.mouse.move(b.x + b.width * 0.7, b.y + b.height * 0.5);
      await s.mouse.down();
      await s.mouse.move(b.x + b.width * 0.7 + 60, b.y + b.height * 0.5 + 30, { steps: 3 });
      await s.mouse.up();
      await h.bis(async () => {
        const n = await w.locator('#uk-schirm .zeiger').first().boundingBox();
        return Math.abs(n.x - vorher.x - 60) < 2 && Math.abs(n.y - vorher.y - 30) < 2;
      });
      const mst = +(await w.locator('#uk-mst').inputValue());
      gleich.ok(mst > 0);
      await s.mouse.wheel(0, 120);
      await h.bis(async () => +(await w.locator('#uk-mst').inputValue()) > mst);
      await w.locator('#uk-mst').selectOption('');
      gleich.equal(await a.eiRahmen().evaluate(() => document.querySelector('#uk-mst').options[0].textContent), auto);
    });
    await schritt('PDF: ein Blatt A3, auf A4 ebenso', async () => {
      const p = await pdf('uk-a3');
      gleich.deepEqual(p.getPages().map(mm), [[420, 297]]);
      await w.locator('#uk-format').selectOption('A4');
      gleich.deepEqual((await pdf('uk-a4')).getPages().map(mm), [[297, 210]]);
      await w.locator('#uk-pdf').click();
      await w
        .locator('#vor-titel')
        .getByText(/^Übersichtskarte, /)
        .waitFor();
      await w.locator('#b-vzu').click();
    });
    await schritt('viele Einträge: Die Liste steht auf eigenen Seiten', async () => {
      for (let i = 10; i < 40; i++) ablegen(i, i % 4 ? {} : { art: 'anlass', durchfahrt: 'frei' });
      await w.locator('#uk-zurueck').click();
      await a.eiRahmen().evaluate(() => listeLaden());
      await h.mehr(w, 'b-ukarte');
      await sichtbar(33);
      await w.locator('#uk-schirm').getByText('33 Einsatzinformationen, Liste auf der nächsten Seite').waitFor();
      await new Promise(r => setTimeout(r, process.env.PLAN118_ECHT ? 8000 : 0));
      await h.bild(s, 'uk-viele');
      gleich.equal((await pdf('uk-viele-a4')).getPageCount(), 3);
      await w.locator('#uk-format').selectOption('A3');
      gleich.equal((await pdf('uk-viele-a3')).getPageCount(), 3);
    });
    await schritt('aus dem Menü geht es zurück zur Liste', async () => {
      await s.locator('#nav').getByRole('button', { name: 'Startseite' }).click();
      await s.getByRole('button', { name: 'Neue Einsatzinformation' }).click();
      await w.locator('#v-edit').waitFor();
      gleich.equal(await w.locator('#v-karte').isVisible(), false);
    });
    gleich.deepEqual(
      a.fehler.filter(f => !f.includes('Auf der Karte ist noch nichts')),
      []
    );
  } catch (e) {
    await h.bild(s, 'fehler-uk');
    console.log(a.fehler.slice(0, 5));
    throw e;
  } finally {
    await app.close();
  }
};
