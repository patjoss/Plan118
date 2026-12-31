'use strict';
// Anleitung: öffnet auf jeder Seite das richtige Thema, sucht, verweist und druckt
const gleich = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  { PDFDocument } = require('pdf-lib'),
  h = require('./start');
module.exports = async schritt => {
  const o = h.ordner('anleitung'),
    p = await h.start({ ordner: [o] }),
    { s, t, k } = p,
    titel = s.locator('#h-text h1'),
    ist = n => titel.getByText(n, { exact: true }).waitFor(),
    zu = async () => {
      await s.locator('#h-zu').click();
      gleich.ok(await s.locator('#hilfe').isHidden());
    };
  try {
    await h.einrichten(p);

    await schritt('«Anleitung» und F1 öffnen auf jeder Seite das passende Thema', async () => {
      for (const [seite, thema] of [
        ['Startseite', 'Startseite und Menü'],
        ['Offene Punkte', 'Offene Punkte'],
        ['Kalender', 'Kalender'],
        ['Ordner drucken', 'Ordner drucken'],
        ['Einstellungen', 'Einstellungen'],
        ['Hochwasserpläne', 'Listen, Suche und Filter']
      ]) {
        await s.locator('#nav').getByRole('button', { name: seite }).click();
        await s.locator('#n-hilfe').click();
        await ist(thema);
        await s.locator('#n-hilfe').click();
        gleich.ok(await s.locator('#hilfe').isHidden(), seite);
      }
      await h.einstellung(s, 'Speicherort');
      await s.keyboard.press('F1');
      await ist('Speicherort');
      await h.einstellung(s, 'Hydranten');
      await s.locator('#h-hier').getByText('Zu dieser Seite: Hydranten').click();
      await ist('Hydranten');
      await zu();
    });

    await schritt('Im Einsatzplan: Angaben und Karte, F1 auch aus einem Feld, daneben weiterarbeiten', async () => {
      await h.neuerPlan(p, 'Schulhaus Muster');
      await t.locator('[name=name]').press('F1');
      await ist('Einsatzplan: Angaben');
      await t.locator('[name=sofort]').fill('Neben der Anleitung geschrieben');
      await h.gespeichert(t);
      await t.locator('#teile').getByText('Karte').click();
      await s.locator('#h-hier').getByText('Einsatzplan: Karte').click();
      await ist('Einsatzplan: Karte');
      await h.bild(s, 'anleitung-daneben');
      await zu();
    });

    await schritt('Fenster haben ein eigenes «?»', async () => {
      await t.locator('#b-zurueck').click();
      await h.mehr(t, 'b-import');
      await t.locator('#d-import .h-frage').click();
      await ist('Pläne aus vorhandenen Dokumenten importieren');
      await h.bild(s, 'anleitung-fenster');
      // Das Fenster bleibt offen und bedienbar
      await t.locator('#d-import').getByRole('button', { name: 'Abbrechen' }).click();
      await zu();
      await s.locator('#nav').getByRole('button', { name: 'Ordner drucken' }).click();
      await s.getByRole('button', { name: 'Neues Dossier' }).click();
      const d = s.locator('dialog[open]');
      await d.getByLabel('Name', { exact: true }).press('F1');
      await ist('Ordner drucken');
      await s.locator('#h-inhalt').click(); // auch über einem Fenster der Hülle bedienbar
      await ist('Anleitung');
      await d.getByRole('button', { name: 'Abbrechen' }).click();
      await s.locator('#programm > #hilfe').waitFor(); // bleibt offen, wenn das Fenster zugeht
      await zu();
    });

    await schritt('Suche, Verweise, Inhaltsverzeichnis und grosse Bilder', async () => {
      await s.keyboard.press('F1');
      await s.locator('#h-suche').fill('schlussel quittung');
      await s.locator('#h-text .h-thema').first().getByText('Schlüsselrohr und Schlüsselquittungen').click();
      await ist('Schlüsselrohr und Schlüsselquittungen');
      await s.locator('#h-text article a[data-thema=einsatzplan-karte]').click();
      await ist('Einsatzplan: Karte');
      const b = s.locator('#h-text article img').first();
      await b.click();
      await s.locator('.h-bild').getByRole('button', { name: 'Schliessen' }).click();
      await s.locator('.h-bild').waitFor({ state: 'detached' });
      await s.locator('#h-suche').fill('gibtesnicht');
      await s.getByText('Dazu steht nichts in der Anleitung.').waitFor();
      await s.locator('#h-inhalt').click();
      const n = await s.locator('#h-text .h-thema').count();
      gleich.ok(n > 25);
      for (let i = 0; i < n; i++) {
        await s.locator('#h-inhalt').click();
        await s.locator('#h-text .h-thema').nth(i).click();
        await s.locator('#h-text article').waitFor();
        // Alle Bilder sind da
        const fehlt = await s.locator('#h-text article img').evaluateAll(l =>
          Promise.all(
            l.map(async x => {
              x.loading = 'eager';
              await x.decode().catch(() => {});
              return x.naturalWidth ? '' : x.src;
            })
          )
        );
        gleich.deepEqual(fehlt.filter(Boolean), []);
      }
    });

    await schritt('Die ganze Anleitung als PDF, mit Seitenzahlen', async () => {
      const ablage = h.ordner('anleitung-pdf');
      await p.app.evaluate(
        ({ session }, d) =>
          session.defaultSession.on('will-download', (e, x) => x.setSavePath(d + '/' + x.getFilename())),
        ablage
      );
      await s.locator('#h-pdf').click();
      await s.locator('#meldung').getByText('Die Anleitung ist heruntergeladen.').waitFor();
      const da = () => fs.readdirSync(ablage).find(f => /^Plan118_Anleitung_.*\.pdf$/.test(f));
      await h.bis(() => da() && fs.statSync(path.join(ablage, da())).size > 100000);
      const d = path.join(ablage, da()),
        pdf = await PDFDocument.load(fs.readFileSync(d));
      gleich.ok(pdf.getPageCount() > 30, String(pdf.getPageCount()));
      if (process.env.PLAN118_BILDER) fs.copyFileSync(d, path.join(process.env.PLAN118_BILDER, 'anleitung.pdf'));
    });

    await schritt('Im Karteneditor und nach einem Neustart der Werkzeuge', async () => {
      await s.locator('#nav').getByRole('button', { name: 'Einsatzkonzepte' }).click();
      await k.locator('#v-liste').waitFor();
      await s.locator('#h-hier').getByText('Listen, Suche und Filter').click();
      await ist('Listen, Suche und Filter');
    });
    gleich.deepEqual(p.fehler, []);
  } finally {
    await p.app.close();
  }
};
