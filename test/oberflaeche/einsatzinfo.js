'use strict';
// Einsatzinformation erfassen: Sperrung zeichnen, Ort und Einsatzpläne vorgeschlagen, Kalender, Mail, veröffentlichen
const gleich = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  { PDFDocument } = require('pdf-lib'),
  h = require('./start');
module.exports = async schritt => {
  const o = h.ordner('ei'),
    ei = path.join(o, 'Arbeitsordner', 'einsatzinfo'),
    ziel = path.join(o, 'Veröffentlicht', 'Einsatzinformationen'),
    infos = () =>
      fs
        .readdirSync(ei)
        .filter(n => n.endsWith('.json')) // ohne die Zwischendatei beim Speichern
        .map(n => JSON.parse(fs.readFileSync(path.join(ei, n), 'utf8'))),
    a = await h.start({ ordner: [o] }),
    { app, s, ei: w } = a;
  const klick = async (x, y) => {
      const b = await w.locator('#ebene').boundingBox();
      await s.mouse.click(b.x + b.width * x, b.y + b.height * y);
    },
    // Ortszeit wie in den Eingabefeldern
    zeit = tage => {
      const d = new Date(Date.now() + tage * 864e5);
      return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    };
  try {
    await h.einrichten(a);
    const nr = await h.neuerPlan(a, 'Schulhaus Muster');
    await h.gespeichert(a.t);
    await schritt('Sperrung zeichnen: Ort, Titel und betroffener Einsatzplan kommen von selbst', async () => {
      await s.getByRole('button', { name: 'Startseite' }).click();
      await s.getByRole('button', { name: 'Neue Einsatzinformation' }).click();
      await w.locator('#suche').fill('Schulstrasse 13');
      await w.locator('#treffer button').first().click();
      await klick(0.45, 0.5);
      await klick(0.55, 0.5);
      await s.keyboard.press('Enter');
      await h.bis(() => fs.existsSync(ei) && infos()[0]?.ort);
      gleich.equal(await w.locator('#f-ort').inputValue(), 'Schulstrasse 6 bis 12, 8953 Dietikon');
      gleich.equal(await w.locator('#f-titel').inputValue(), 'Schulstrasse gesperrt');
      await w.getByText('1 Einsatzplan betroffen').waitFor();
      await w.locator('#betroffen').getByText('Schulhaus Muster').waitFor();
      await w.getByRole('button', { name: 'Zufahrt', exact: true }).click();
      await klick(0.62, 0.3);
      await klick(0.57, 0.48);
      await s.keyboard.press('Enter');
      await h.kopfEnde(w);
    });
    await schritt('temporäre Einbahn: Richtung auf der Karte, im Text und beim Umkehren', async () => {
      const letzte = () => infos()[0].formen.at(-1);
      // Neben einer Sperrung bleibt es bei «Gesperrt»
      await w.getByRole('button', { name: 'Einbahn', exact: true }).click();
      await klick(0.3, 0.6);
      await klick(0.42, 0.6);
      await s.keyboard.press('Enter');
      await h.bis(() => letzte()?.typ === 'einbahn');
      gleich.equal(infos()[0].durchfahrt, 'zu');
      gleich.equal(await w.locator('#signale button').count(), 10);
      const vorher = letzte().g;
      await h.bild(s, 'ei-einbahn');
      await w.getByRole('button', { name: 'Richtung umkehren' }).click();
      await h.bis(() => letzte().g[0][0] === vorher.at(-1)[0]);
      gleich.deepEqual(letzte().g, vorher.toReversed());
      const r = s.frames().find(f => f.url().includes('/einsatzinfo/'));
      // Allein eingezeichnet wird aus der Durchfahrt von selbst «Einbahn»
      const t = await r.evaluate(() => {
        const alt = structuredClone(d);
        d.formen = d.formen.filter(f => f.typ === 'einbahn');
        eingabe.durchfahrt();
        const x = [d.durchfahrt, d.titel, nurText(d), legende(d)];
        d = alt;
        eingabe();
        return x;
      });
      gleich.equal(t[0], 'einbahn');
      gleich.equal(t[1], 'Schulstrasse nur in eine Richtung befahrbar');
      gleich.match(t[2], /In Pfeilrichtung offen, Gegenrichtung gesperrt/);
      gleich.deepEqual(t[3], [['#00803a', 'Nur in Pfeilrichtung befahrbar']]);
      await w.getByRole('button', { name: 'Löschen', exact: true }).click();
      await h.bis(() => letzte().typ === 'zufahrt');
    });
    await schritt('ohne Zeitraum geht nichts hinaus, ein Ende vor dem Anfang fällt auf', async () => {
      await w.getByRole('button', { name: 'Veröffentlichen' }).click();
      await h.meldung(w, 'Bitte den Zeitraum eintragen.');
      await w.getByLabel('Von').fill(zeit(-1));
      await w.getByLabel('Bis').fill(zeit(-2));
      await w.getByText('Das Ende liegt vor dem Anfang.').first().waitFor();
      await w.getByLabel('Bis').fill(zeit(2));
      await w.getByLabel('Zufahrt und Hinweise').fill('über Bachweg');
      await w.getByLabel('Grund', { exact: true }).fill('Belagsarbeiten');
      await w.getByLabel('Auskunft').fill('M. Muster, 044 000 11 22');
      await h.gespeichert(w);
      await h.bis(() => infos()[0].grund === 'Belagsarbeiten' && infos()[0].auskunft);
      const d = infos()[0];
      gleich.match(d.nr, /^EI-\d{4}-001$/);
      gleich.deepEqual(
        d.plaene.map(p => p.nr),
        [nr]
      );
      gleich.deepEqual(
        d.formen.map(f => f.typ),
        ['strecke', 'zufahrt']
      );
      await h.bild(s, 'ei-editor');
    });
    await schritt('Rückgängig nimmt eine Form zurück und bringt sie wieder', async () => {
      await w.locator('#ebene').focus();
      await w.getByRole('button', { name: 'Signal', exact: true }).click();
      await w.locator('#signale button').first().click();
      await klick(0.4, 0.4);
      await h.bis(() => infos()[0].formen.length === 3);
      await w.locator('#ebene').focus();
      await s.keyboard.press('Control+z');
      await h.bis(() => infos()[0].formen.length === 2);
    });
    await schritt('«AV farbig» deckt die ganze Karte, der Ausschnitt zeigt genug Umgebung', async () => {
      const ecke = () =>
        w.locator('#ebene').evaluate(c => c.getContext('2d').getImageData(c.width - 5, c.height - 5, 1, 1).data[3]);
      await w.locator('#basis').selectOption('avf');
      await h.bis(async () => (await ecke()) === 255);
      await h.bis(() => infos()[0].basis === 'avf');
      gleich.ok((await a.eiRahmen().evaluate(d => feldVon(d).mpp * feldVon(d).w, infos()[0])) >= 400);
      // Mail und PDF im nächsten Schritt entstehen mit dieser Karte
    });
    await schritt('ein Strassenname unter einer Sperrung rückt der Strasse entlang, sonst daneben', async () => {
      const orte = await a.eiRahmen().evaluate(() => {
        const male = (achse, hindernisse) => {
          const c = Object.assign(document.createElement('canvas'), { width: 600, height: 300 }),
            x = c.getContext('2d'),
            namen = [{ text: 'Schulstrasse', p: [300, 150], dreh: 0 }],
            r = [];
          x.fillText = () => r.push([x.getTransform().e, x.getTransform().f].map(Math.round));
          namenMalen(x, { namen, achsen: new Map([['Schulstrasse', [achse]]]) }, p => p, 13, 1, 1, hindernisse);
          return r;
        };
        const sperre = h => [{ p: h, halb: 6 }],
          lang = [[20, 150], [580, 150]], // prettier-ignore
          mitte = sperre([[240, 150], [360, 150]]); // prettier-ignore
        return [male(lang), male(lang, mitte), male(lang, sperre(lang)), male([[250, 150], [350, 150]], mitte)]; // prettier-ignore
      });
      gleich.deepEqual(orte[0], [[300, 150]]);
      gleich.equal(orte[1].length, 1);
      gleich.equal(orte[1][0][1], 150);
      gleich.ok(Math.abs(orte[1][0][0] - 300) > 90, orte[1]);
      for (const [o] of orte.slice(2)) {
        gleich.equal(o[0], 300);
        gleich.ok(Math.abs(o[1] - 150) >= 13 && Math.abs(o[1] - 150) < 30, o);
      }
    });
    await schritt(
      'Mail: gestalteter Text mit Karte in der Zwischenablage, PDF und Kalenderdatei als Anhang',
      async () => {
        await w.getByRole('button', { name: 'Versenden' }).click();
        await w.locator('#s-ziehen[draggable=true]').waitFor();
        gleich.match(await w.locator('#s-betreff').inputValue(), /^Einsatzinformation: Schulstrasse gesperrt, /);
        await h.bild(s, 'ei-mail');
        await w.getByRole('button', { name: 'Fürs Mail kopieren' }).click();
        await w.getByText('Kopiert.').waitFor();
        const [html, text] = await app.evaluate(async ({ clipboard }) => {
          const [c] = await clipboard.read();
          return Promise.all(['text/html', 'text/plain'].map(async t => (await c.getType(t)).text()));
        });
        for (const x of ['Schulstrasse gesperrt', 'Zufahrt: über Bachweg', 'Belagsarbeiten', 'data:image/jpeg;base64,'])
          gleich.ok(html.includes(x), x);
        gleich.match(text, /Bis: /);
        // Was beim Ziehen im anderen Programm ankommt
        const dateien = await app.evaluate(({ BrowserWindow }) => {
          const c = BrowserWindow.getAllWindows()[0].webContents;
          c.startDrag = x => (globalThis.gezogen = x);
        });
        gleich.equal(dateien, undefined);
        await w.locator('#s-ziehen').dispatchEvent('dragstart');
        let g;
        for (let i = 0; i < 50 && !g; i++) {
          g = await app.evaluate(() => globalThis.gezogen);
          await new Promise(r => setTimeout(r, 50));
        }
        gleich.deepEqual(
          g.files.map(f => path.extname(f)),
          ['.pdf', '.ics']
        );
        gleich.equal((await PDFDocument.load(fs.readFileSync(g.files[0]))).getPageCount(), 1);
        const ics = fs.readFileSync(g.files[1], 'utf8').replace(/\r\n /g, '');
        gleich.match(ics, /SUMMARY:Schulstrasse gesperrt/);
        gleich.ok(ics.includes(fs.readFileSync(g.files[0]).toString('base64')), 'PDF im Termin');
        if (process.env.PLAN118_BILDER) fs.copyFileSync(g.files[0], path.join(process.env.PLAN118_BILDER, 'ei.pdf'));
        await w.locator('#s-zu').click();
      }
    );
    await schritt('veröffentlichen, Liste nach Zeitraum, im Kalender ein Balken', async () => {
      await w.getByRole('button', { name: 'Veröffentlichen' }).click();
      await h.meldung(w, /^Veröffentlicht in Einsatzinformationen/);
      gleich.deepEqual(fs.readdirSync(ziel), [`${infos()[0].nr} Schulstrasse gesperrt.pdf`]);
      await h.bis(() => w.locator('#b-pub').isDisabled());
      await w.getByRole('button', { name: 'Liste' }).click();
      await w.locator('#tab .gruppe').getByText('Aktuell').waitFor();
      await w.locator('#tab').getByText('Veröffentlicht').waitFor();
      await h.bild(s, 'ei-liste');
      await s.locator('#nav').getByRole('button', { name: 'Kalender' }).click();
      // Ein Balken über alle Tage, am Wochenende geht er in der nächsten Zeile weiter
      const balken = s.locator('.tag .spanne.sperrung'),
        n = await balken.count();
      gleich.ok(n === 1 || n === 2, 'Balken: ' + n);
      const tage = await balken.evaluateAll(l => l.map(b => +b.style.getPropertyValue('--tage'))),
        { ab, bis } = infos()[0],
        im = await s
          .locator('.tag')
          .evaluateAll(l => l.map(x => x.getAttribute('aria-label')).filter(x => /1 Termin$/.test(x)));
      gleich.equal(
        tage.reduce((x, y) => x + y),
        im.length
      );
      gleich.ok(im.length <= Math.round((new Date(bis.slice(0, 10)) - new Date(ab.slice(0, 10))) / 864e5) + 1);
      const [b0, t0] = [await balken.first().boundingBox(), await s.locator('.tag').first().boundingBox()];
      gleich.ok(Math.abs(b0.width - (tage[0] * t0.width - 14)) < 16, `${b0.width} statt ${tage[0]} × ${t0.width}`);
      gleich.equal(await s.getByRole('heading', { name: /^Überfällig/ }).count(), 0);
      await h.bild(s, 'ei-kalender');
      await s.locator('#nav').getByRole('button', { name: 'Startseite' }).click();
      await h.bild(s, 'ei-start');
    });
    await schritt('Dokumente: ablegen, ansehen, mitsenden, das Veröffentlichte bleibt aktuell', async () => {
      const dok = path.join(ei, 'dokumente'),
        ablegen = async (...dateien) => {
          const [wahl] = await Promise.all([
            s.waitForEvent('filechooser'),
            w.getByRole('button', { name: '+ Dokument ablegen' }).click()
          ]);
          await wahl.setFiles(dateien);
        },
        pdf = Buffer.from(await PDFDocument.create().then(p => (p.addPage(), p.save())));
      await s.getByRole('button', { name: 'Einsatzinformationen', exact: true }).first().click();
      await w.locator('#tab').getByText('Schulstrasse gesperrt').click();
      await ablegen(
        { name: 'Bewilligung.pdf', mimeType: 'application/pdf', buffer: pdf },
        { name: 'Seite.html', mimeType: 'text/html', buffer: Buffer.from('<script>1</script>') }
      );
      await h.bis(() => infos()[0].dokumente?.length === 2);
      gleich.equal(fs.readdirSync(dok).filter(n => /_(Bewilligung\.pdf|Seite\.html)$/.test(n)).length, 2);
      await w.getByText(/Veröffentlicht am/).waitFor();
      await w.getByRole('button', { name: 'Bewilligung.pdf', exact: true }).click();
      await w.locator('#vor-titel').getByText('Bewilligung.pdf').waitFor();
      await h.bild(s, 'ei-dokument');
      await w.locator('#b-vzu').click();
      await w.getByLabel('«Seite.html» entfernen').click();
      await w.getByLabel('Beim Versenden anhängen').check();
      await h.bis(() => infos()[0].dokumente.length === 1 && infos()[0].dokumente[0].mit);
      await w.getByRole('button', { name: 'Versenden' }).click();
      await w.locator('#s-ziehen[draggable=true]').waitFor();
      gleich.equal(await w.locator('#s-dateien li').count(), 3);
      await w.locator('#s-dateien').getByText('Bewilligung.pdf').waitFor();
      await w.locator('#s-zu').click();
      await w.getByRole('button', { name: 'Liste' }).click();
      await w.locator('#tab').getByText('1 Dokument').waitFor();
      await w.locator('#tab').getByText('Veröffentlicht').waitFor();
      gleich.deepEqual(
        fs.readdirSync(dok).map(n => n.split('_').pop()),
        ['Bewilligung.pdf']
      );
      await s.locator('#nav').getByRole('button', { name: 'Startseite' }).click();
    });
    await schritt('eine verworfene neue Information hinterlässt nichts', async () => {
      await s.getByRole('button', { name: 'Neue Einsatzinformation' }).click();
      await w.getByLabel('Titel').fill('Irrtum');
      await h.bis(() => infos().length === 2);
      await h.gespeichert(w);
      await w.getByRole('button', { name: 'Verwerfen' }).click();
      await w.locator('#f-ja').click();
      await w.locator('#tab').getByText('Schulstrasse gesperrt').waitFor();
      gleich.equal(infos().length, 1);
      gleich.ok(!fs.readdirSync(path.join(o, 'Arbeitsordner', 'nummern')).some(n => /^EI.*2\.json$/.test(n)));
    });
    gleich.deepEqual(
      a.fehler.filter(f => !f.includes('Bitte den Zeitraum eintragen')),
      []
    );
  } catch (e) {
    await h.bild(s, 'fehler-ei');
    console.log(a.fehler.slice(0, 5));
    throw e;
  } finally {
    await app.close();
  }
};
