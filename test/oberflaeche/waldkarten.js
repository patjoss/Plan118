'use strict';
// Waldbrandkarte anlegen, Wege einteilen, teilen, Zeichen setzen, zwei Personen, veröffentlichen, verwerfen
const gleich = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  { PDFDocument } = require('pdf-lib'),
  h = require('./start');
module.exports = async schritt => {
  const o = h.ordner('wk'),
    wk = path.join(o, 'Arbeitsordner', 'waldkarten'),
    lies = n => JSON.parse(fs.readFileSync(path.join(wk, n), 'utf8')),
    karte = () => lies(fs.readdirSync(wk).find(n => /^WK_/.test(n))),
    a = await h.start({ ordner: [o] }),
    { app, s, w } = a;
  const gespeichert = () =>
      w
        .locator('#sicher')
        .getByText(/^Gespeichert um/)
        .waitFor(),
    ziel = path.join(o, 'Veröffentlicht', 'Waldbrandkarten'),
    da = l => l.filter(x => !x.weg);
  const punkt = async (x, y) => {
      const b = await w.locator('#ebene').boundingBox();
      return [b.x + b.width * x, b.y + b.height * y];
    },
    klick = async (x, y) => s.mouse.click(...(await punkt(x, y)));
  try {
    await h.einrichten(a);
    await schritt('neue Karte beginnt bei den eigenen Ortschaften und speichert sich', async () => {
      await s.getByRole('button', { name: 'Neue Waldbrandkarte' }).click();
      await w.locator('#eigen').getByLabel('Name', { exact: true }).fill('Musterwald');
      await gespeichert();
      const k = karte();
      gleich.equal(k.name, 'Musterwald');
      gleich.equal(k.von, 'Anna');
      gleich.ok(Math.abs(k.mitte[0] - 2672431) < 2, 'Mitte ' + k.mitte);
    });
    await schritt('Weg zeichnen, einteilen und an einer Stelle teilen', async () => {
      await w.locator('#ebene').focus();
      await w.getByRole('button', { name: 'Fehlenden Weg zeichnen' }).click();
      await klick(0.3, 0.5);
      await klick(0.7, 0.5);
      await s.keyboard.press('Enter');
      await s.keyboard.press('1');
      await gespeichert();
      let g = lies('gelaende.json');
      gleich.deepEqual(
        da(g.abschnitte).map(x => x.k),
        ['tlf']
      );
      await s.keyboard.press('Escape');
      await s.keyboard.press('t');
      await klick(0.5, 0.5);
      await s.keyboard.press('Escape');
      await s.keyboard.press('3');
      await klick(0.6, 0.5);
      await h.bis(
        () =>
          da(lies('gelaende.json').abschnitte).length === 2 &&
          da(lies('gelaende.json').abschnitte).some(x => x.k === 'gel')
      );
      g = lies('gelaende.json');
      gleich.deepEqual(
        da(g.abschnitte)
          .map(x => x.k)
          .sort(),
        ['gel', 'tlf']
      );
    });
    await schritt('Zufahrt bekommt die nächste Nummer', async () => {
      await s.keyboard.press('Escape');
      await w.getByRole('button', { name: 'Zufahrt', exact: false }).first().click();
      await klick(0.32, 0.45);
      await h.bis(() => da(lies('gelaende.json').zeichen).some(z => z.typ === 'zufahrt' && z.nr === '1'));
    });
    await schritt('was jemand anderes einträgt, bleibt beim Speichern und beim Rückgängigmachen', async () => {
      const g = lies('gelaende.json');
      g.zeichen.push({
        id: 'vonbeat',
        typ: 'wende',
        p: [2672431, 1250499],
        nr: '',
        t: new Date().toISOString(),
        von: 'Beat'
      });
      fs.writeFileSync(path.join(wk, 'gelaende.json'), JSON.stringify(g));
      await s.keyboard.press('Escape');
      await w.locator('#ebene').focus();
      await s.keyboard.press('z');
      await klick(0.68, 0.45);
      await h.bis(() => da(lies('gelaende.json').zeichen).length === 3);
      await w.locator('#b-undo').click();
      await h.bis(() => da(lies('gelaende.json').zeichen).length === 2);
      gleich.ok(da(lies('gelaende.json').zeichen).some(z => z.id === 'vonbeat'));
    });
    await schritt('Suche nach einem Rasterfeld', async () => {
      await w.locator('#suche').fill('H2 S2 A0');
      await w.locator('#treffer button').getByText('Rasterfeld H2 S2 A0').waitFor();
      await w.locator('#suche').fill('');
      await w.locator('#b-ganz').click();
    });
    await schritt('Vorschau zeigt das ganze Blatt', async () => {
      await h.kopfEnde(w);
      await w.locator('#b-vorschau').click();
      await w.locator('#hinweis').getByText('So wird die Karte gedruckt').waitFor();
      await h.bild(s, 'wk-vorschau');
      const blatt = f =>
        w.locator('body').evaluate((_, f) => {
          const { html, h, passt } = spalteHtml({ ...k, format: f[0], falten: f[1] });
          return [/class="falt/.test(html), passt, Math.round(h)];
        }, f);
      gleich.deepEqual(await blatt(['A1', true]), [true, true, 2970]);
      gleich.deepEqual(await blatt(['A3', true]), [true, true, 1485]);
      gleich.deepEqual(await blatt(['A3', false]), [false, true, 1485]);
      gleich.deepEqual(await blatt(['A4', undefined]), [false, true, 1470]);
      await w.locator('#b-vorschau').click();
    });
    await schritt('Nummern von Zufahrten, die aufeinander lägen, weichen sich aus', async () => {
      const weit = await w.locator('body').evaluate(() => {
        const V = blattSicht(k),
          alt = gel,
          z = [90, 110].map((rot, i) => ({ id: 'z' + i, typ: 'zufahrt', nr: String(i + 1), rot, p: k.mitte }));
        gel = { abschnitte: [], zeichen: z };
        zeichneInhalt(canvasStift(document.createElement('canvas').getContext('2d')), V, k, 1);
        const [a, b] = z.map(z => schriftPunkt(z, V, 1));
        gel = alt;
        return Math.hypot(a[0] - b[0], a[1] - b[1]);
      });
      gleich.ok(weit > 27, 'Abstand ' + weit);
    });
    await schritt('veröffentlichen legt das PDF mit Lageangabe ab', async () => {
      await w.locator('#b-pub').click();
      await h.meldung(w, /Veröffentlicht in Waldbrandkarten/);
      const roh = fs.readFileSync(path.join(ziel, 'Waldbrandkarte_Musterwald.pdf')),
        p = await PDFDocument.load(roh);
      gleich.equal(p.getAuthor(), 'Feuerwehr Musterwil');
      gleich.equal(p.getPageCount(), 1);
      gleich.ok(roh.includes('/Subtype /GEO'));
      await w.locator('#stand').getByText('Veröffentlicht am').waitFor();
      gleich.equal(await w.locator('#b-pub').isDisabled(), true);
      if (process.env.PLAN118_BILDER) fs.writeFileSync(path.join(process.env.PLAN118_BILDER, 'wk.pdf'), roh);
      await h.bild(s, 'wk-edit');
    });
    await schritt('verwerfen bringt den veröffentlichten Stand zurück', async () => {
      await w.locator('#ebene').focus();
      await s.keyboard.press('Escape');
      await s.keyboard.press('z');
      await klick(0.5, 0.3);
      await h.bis(() => da(lies('gelaende.json').zeichen).length === 3);
      await w.locator('#stand').getByText('Seit dem').waitFor();
      gleich.equal(await w.locator('#b-pub').isDisabled(), false);
      await w.locator('#b-verwerfen').click();
      await w.locator('#f-ja').click();
      await h.meldung(w, 'verworfen');
      gleich.equal(da(lies('gelaende.json').zeichen).length, 2);
      await w.locator('#stand').getByText('Veröffentlicht am').waitFor();
    });
    await schritt('neuer Name ersetzt das PDF', async () => {
      await s.keyboard.press('Escape');
      await w.locator('#eigen').getByLabel('Name', { exact: true }).fill('Dorfwald');
      await w.locator('#b-pub').click();
      await h.meldung(w, /Waldbrandkarte_Dorfwald/);
      gleich.deepEqual(fs.readdirSync(ziel), ['Waldbrandkarte_Dorfwald.pdf']);
    });
    await schritt('eine Karte lässt sich online weglassen und bleibt veröffentlicht', async () => {
      const paket = () =>
          w.locator('body').evaluate(async () => {
            const { l, weg } = await window.Werkzeug.paket();
            return [l.map(x => x.name), weg.length];
          }),
        feld = w.locator('#eigen').getByLabel('Auf der Online-Seite zeigen');
      gleich.deepEqual(await paket(), [['Dorfwald'], 0]);
      await feld.click();
      await h.bis(() => karte().online === false);
      await w.locator('#eigen').getByLabel('Auf der Online-Karte').waitFor({ state: 'detached' });
      await w.locator('#stand').getByText('Veröffentlicht am').waitFor();
      gleich.deepEqual(await paket(), [[], 0]);
      // Rückgängig nimmt nur die Zeichnung zurück
      await w.locator('#eigen').getByLabel('Notiz auf der Karte').fill('Probe');
      await w.locator('#b-undo').click();
      gleich.equal(await feld.isChecked(), false);
      await w.locator('#b-verwerfen').click();
      await w.locator('#f-ja').click();
      await h.meldung(w, 'verworfen');
      await w.locator('#stand').getByText('Veröffentlicht am').waitFor();
      await w.locator('#eigen h3', { hasText: 'Online-Seite' }).scrollIntoViewIfNeeded();
      await h.bild(s, 'wk-online');
      // In der Liste geht es ohne Öffnen
      await w.locator('#b-zurueck').click();
      const inListe = w.getByLabel('Dorfwald auf der Online-Seite zeigen');
      gleich.equal(await inListe.isChecked(), false);
      await h.bild(s, 'wk-liste');
      await inListe.click();
      await h.bis(() => !('online' in karte()));
      await w.locator('#tab .marke.gruen').waitFor();
      gleich.deepEqual(await paket(), [['Dorfwald'], 0]);
    });
    await schritt('Startseite, Suche und Einstellungen kennen die Karte', async () => {
      await s.getByRole('button', { name: 'Startseite' }).click();
      await s
        .locator('.werkzeugzeile', { hasText: 'Waldbrandkarten' })
        .locator('.gruen')
        .getByText('1', { exact: true })
        .waitFor();
      await h.bild(s, 'wk-start');
      await s.locator('#s-suche').fill('dorfwald');
      await s.locator('.liste button', { hasText: 'Dorfwald' }).last().click();
      await w.locator('#titel').getByText('Dorfwald').waitFor();
      await h.einstellung(s, 'Waldbrandkarten');
      await w.locator('#b-bild').waitFor();
      const [wahl] = await Promise.all([s.waitForEvent('filechooser'), w.locator('#b-bild').click()]);
      await wahl.setFiles(path.join(__dirname, '..', '..', 'bau', 'icon.png'));
      await h.meldung(w, 'Gespeichert');
      gleich.ok(fs.existsSync(path.join(wk, 'bild.jpg')));
      await h.bild(s, 'wk-einst');
    });
    await schritt('eigene Kategorien der Befahrbarkeit gelten für Leiste und Wege', async () => {
      const zeile = w.locator('.kat').first();
      await zeile.getByLabel('Name', { exact: true }).fill('TLF und ADL');
      await w.locator('#b-kat').click();
      await w.locator('.kat').last().getByLabel('Name', { exact: true }).fill('Quad');
      await w.locator('.kat').last().getByLabel('Linienart').selectOption('punkt');
      await h.bild(s, 'wk-kat');
      await w.locator('#b-katok').click();
      await h.meldung(w, 'Gespeichert');
      const einst = () => {
        try {
          return JSON.parse(fs.readFileSync(path.join(o, 'Arbeitsordner', 'einstellungen.json'), 'utf8'));
        } catch {
          return {};
        }
      };
      await h.bis(() => einst().befahrbarkeit);
      const e = einst();
      gleich.deepEqual(
        e.befahrbarkeit.liste.map(q => q.name),
        ['TLF und ADL', 'Kleinlöschfahrzeug', 'Geländewagen', 'nicht befahrbar', 'alle', 'Quad']
      );
      gleich.equal(e.befahrbarkeit.liste[0].id, 'tlf');
      gleich.equal(e.org.name, 'Feuerwehr Musterwil');
      await s.locator('#nav').getByRole('button', { name: 'Waldbrandkarten' }).click();
      await w.locator('#werkzeug').getByRole('button', { name: 'Quad' }).waitFor();
      await w.locator('#ebene').focus();
      await s.keyboard.press('Escape');
      await s.keyboard.press('6');
      await klick(0.6, 0.5);
      await h.bis(() => da(lies('gelaende.json').abschnitte).some(x => x.k === e.befahrbarkeit.liste[5].id));
      await gespeichert();
    });
    await schritt('eine neue Karte lässt sich wieder verwerfen', async () => {
      await s.locator('#nav').getByRole('button', { name: 'Waldbrandkarten' }).click();
      await w.locator('#b-zurueck').click();
      await w.locator('#b-neu').click();
      await gespeichert();
      gleich.equal(fs.readdirSync(wk).filter(n => /^WK_/.test(n)).length, 2);
      await w.locator('#b-verwerfen').click();
      await w.locator('#f-ja').click();
      await h.meldung(w, 'gelöscht');
      gleich.equal(fs.readdirSync(wk).filter(n => /^WK_/.test(n)).length, 1);
    });
    await schritt('Karte ins Einsatzkonzept einfügen, geänderte Karte mit einem Klick übernehmen', async () => {
      const { k } = a,
        konzept = () =>
          JSON.parse(fs.readFileSync(path.join(o, 'Arbeitsordner', 'einsatzkonzepte', 'EK-01.json'), 'utf8')),
        karteFeld = async () => {
          const zu = k.locator('#f-form .fk.zu[data-feld=karte] > header');
          if (await zu.count()) await zu.click();
        };
      await s.getByRole('button', { name: 'Startseite' }).click();
      await s.getByRole('button', { name: 'Neues Einsatzkonzept' }).click();
      await k.locator('#n-titel').fill('Zufahrten');
      await k.getByRole('button', { name: 'Erstellen' }).click();
      await k.locator('#titel').getByText('Zufahrten').waitFor();
      await karteFeld();
      await k.getByRole('button', { name: 'Waldbrandkarte', exact: true }).click();
      const d = k.locator('#d-wald'),
        bild = () => d.locator('#wk-bild').evaluate(c => c.toDataURL().length),
        fertig = () => d.getByText('Ziehen verschiebt').waitFor();
      await fertig();
      const mit = await bild();
      await h.bild(s, 'wk-konzept');
      await d.getByLabel('Plankopf').uncheck();
      await d.getByLabel('Legende').uncheck();
      await h.bis(async () => (await bild()) !== mit);
      await fertig();
      await d.getByRole('button', { name: 'Grösser' }).click();
      await d.getByLabel('Legende').check();
      await fertig();
      await d.getByRole('button', { name: 'Einfügen' }).click();
      await d.waitFor({ state: 'detached' });
      await h.bis(() => konzept().seite1.karte?.wald);
      const erst = konzept().seite1.karte;
      gleich.equal(erst.eigen, true);
      gleich.deepEqual([erst.wald.o.kopf, erst.wald.o.legende, erst.wald.o.raster], [false, true, 0]);
      gleich.ok(erst.wald.o.mpp > 0);
      await h.bild(s, 'wk-im-konzept');
      // Auf der Karte ändert sich etwas
      await s.getByRole('button', { name: 'Startseite' }).click();
      await s.locator('.liste button', { hasText: 'Dorfwald' }).last().click();
      await w.locator('#titel').getByText('Dorfwald').waitFor();
      await w.locator('#eigen').getByLabel('Titel', { exact: true }).fill('Befahrbarkeitskarte');
      await gespeichert();
      await s.locator('#nav').getByRole('button', { name: 'Einsatzkonzepte' }).click();
      await k.locator('#f-form .fk[data-feld=karte] > header').click();
      await karteFeld();
      await k.getByRole('button', { name: 'Übernehmen', exact: true }).click();
      await h.bis(() => konzept().seite1.karte.wald.stand !== erst.wald.stand);
      gleich.deepEqual(konzept().seite1.karte.wald.o, erst.wald.o);
    });
    await schritt('Stelle und Piktogramm auf der Online-Karte', async () => {
      await s.locator('#nav').getByRole('button', { name: 'Waldbrandkarten' }).click();
      const e = w.locator('#eigen');
      gleich.doesNotMatch(await e.innerText(), /null|undefined/);
      await e.getByLabel('Auf der Online-Karte').selectOption('eigen');
      const d = w.locator('.marke-fenster');
      await d.locator('canvas').click();
      await d.getByRole('button', { name: 'Übernehmen' }).click();
      await d.waitFor({ state: 'detached' });
      await h.piktogramm(e, 'Wald');
      await e.getByLabel('Auf der Online-Karte').scrollIntoViewIfNeeded();
      await h.bild(s, 'wk-marke');
      const da = () =>
        fs
          .readdirSync(wk)
          .filter(n => /^WK_/.test(n))
          .map(n => lies(n).marke)
          .find(Boolean);
      await h.bis(() => da()?.z === 'wald');
      gleich.equal(da().art, 'eigen');
    });
    gleich.deepEqual(a.fehler, []);
  } catch (e) {
    await h.bild(s, 'fehler-wk');
    console.log(a.fehler.slice(0, 5));
    throw e;
  } finally {
    await app.close();
  }
};
