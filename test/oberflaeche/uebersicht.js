'use strict';
// Listen filtern, als PDF und als Excel ausgeben: für alle Planarten gleich
const gleich = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  { strFromU8, unzipSync } = require('fflate'),
  h = require('./start');
const zwei = n => String(n).padStart(2, '0');
module.exports = async schritt => {
  const o = h.ordner('ueb'),
    daten = h.ordner('ueb-daten'),
    arbeit = path.join(o, 'Arbeitsordner'),
    lege = (ordner, name, d) => {
      fs.mkdirSync(path.join(arbeit, ordner), { recursive: true });
      fs.writeFileSync(path.join(arbeit, ordner, name + '.json'), JSON.stringify(d));
    };
  let a = await h.start({ ordner: [o], daten });
  try {
    await h.einrichten(a);
    const nr = await h.neuerPlan(a, 'Schulhaus');
    await h.gespeichert(a.t);
    gleich.deepEqual(a.fehler, []);
    await a.app.close();

    const ep = JSON.parse(fs.readFileSync(path.join(arbeit, 'daten', `EP_${nr}.json`), 'utf8')),
      am = '2026-11-20T08:00:00.000Z';
    for (let i = 2; i <= 70; i++) {
      const n = `8953-${String(i).padStart(3, '0')}`;
      lege('daten', 'EP_' + n, {
        ...ep,
        nr: n,
        name: i % 7 ? `Wohnhaus ${i}` : `Alterszentrum & «Muster» mit langem Namen ${i}`,
        strasse: `Bachweg ${i}${i % 5 ? '' : 'a'}`,
        ort: i > 50 ? '8000 Musterdorf' : '8953 Dietikon',
        pv: i % 3 ? 'Nein' : 'Ja',
        schluesselrohr: i % 2 ? 'Ja' : 'Nein',
        uNotiz: i % 9 ? '' : 'Schlüssel beim Hauswart, Rohr wird versetzt'
      });
    }
    for (let i = 1; i <= 8; i++) {
      lege('feuerwehrplaene', `FP_8953-${zwei(i)}`, {
        nr: `8953-${zwei(i)}`,
        name: 'Werkhof ' + i,
        strasse: 'Schulstrasse ' + i,
        ort: '8953 Dietikon',
        datum: '2026-10-05',
        revision: 1,
        blaetter: [{ id: 'b', titel: 'Übersicht', karte: { lon: 8.4, lat: 47.4, zoom: 17 } }],
        karte: { lon: 8.4, lat: 47.4, zoom: 17 },
        elemente: [],
        funk: [],
        abschnitte: [],
        freigabe: i % 2 ? { datum: '2026-10-06', von: 'Anna' } : null
      });
      lege('waldkarten', `WK_k${i}`, {
        id: 'k' + i,
        name: 'Musterwald ' + i,
        titel: 'Waldbrandkarte',
        massstab: 5000,
        format: 'A3',
        mitte: [2672000, 1251000],
        basis: 'hell',
        raster: 100,
        t: am,
        von: 'Anna',
        revision: 1,
        ...(i % 2 && { veroeffentlicht: { revision: 1, zeit: am, datei: 'x.pdf' } })
      });
      lege('einsatzinfo', `EI_e${i}`, {
        id: 'e' + i,
        nr: `EI-2026-${String(i).padStart(3, '0')}`,
        art: i % 2 ? 'sperrung' : 'baustelle',
        titel: 'Bachweg gesperrt ' + i,
        ab: i % 2 ? '2026-01-05T07:00' : '2098-01-05T07:00',
        // Zwei sind vorbei, eine davon ist veröffentlicht
        bis: i === 1 || i === 3 ? '2026-01-06T17:00' : '2099-12-18T17:00',
        ...((i === 1 || i === 5) && { veroeffentlicht: { revision: 1, datum: '2026-01-05', datei: 'x.pdf' } }),
        ort: 'Dietikon',
        durchfahrt: i % 2 ? 'zu' : 'eng',
        zufahrt: 'Über Schulstrasse',
        formen: [],
        basis: 'av',
        t: am,
        revision: 1
      });
    }
    a = await h.start({ ordner: [o], daten });
    const { s, t, k } = a;
    await s.getByRole('heading', { name: 'Zuletzt bearbeitet' }).waitFor();

    const geladen = async (r, id) => {
        // Den Download abfangen, statt ihn auf den Computer zu legen
        await r.evaluate(() => {
          window.urAlt ??= URL.createObjectURL;
          URL.createObjectURL = b => ((window.geladen = b), window.urAlt.call(URL, b));
          HTMLAnchorElement.prototype.click = () => {};
          window.geladen = null;
        });
        await h.mehr(r, id);
        await r.waitForFunction(() => window.geladen, null, { timeout: 60000 });
        return Buffer.from(
          await r.evaluate(async () => {
            const b = new Uint8Array(await window.geladen.arrayBuffer());
            let t = '';
            for (const c of b) t += String.fromCharCode(c);
            return btoa(t);
          }),
          'base64'
        );
      },
      seiten = async pdf => {
        const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs'),
          laedt = getDocument({ data: new Uint8Array(pdf), verbosity: 0 }),
          d = await laedt.promise,
          l = [];
        for (let i = 1; i <= d.numPages; i++)
          l.push((await (await d.getPage(i)).getTextContent()).items.map(x => x.str).join(' '));
        await laedt.destroy();
        return l;
      },
      ablegen = (name, b) =>
        process.env.PLAN118_BILDER && fs.writeFileSync(path.join(process.env.PLAN118_BILDER, name), b);

    for (const [name, pfad, r, titel, zeilen] of [
      ['Einsatzpläne', 'einsatzplan', t, 'Übersicht Einsatzpläne', 70],
      ['Feuerwehrpläne', 'feuerwehrplan', a.f, 'Übersicht Feuerwehrpläne', 8],
      ['Waldbrandkarten', 'waldkarten', a.w, 'Übersicht Waldbrandkarten', 8],
      ['Einsatzinformationen', 'einsatzinfo', a.ei, 'Übersicht Einsatzinformationen', 6]
    ])
      await schritt(`${name}: Übersicht als PDF und Excel`, async () => {
        await s.locator('#nav').getByRole('button', { name }).click();
        await r.locator('#tab tr').nth(3).waitFor();
        await h.bild(s, 'ueb-liste-' + pfad);
        const rahmen = s.frames().find(x => x.url().includes(`/${pfad}/`)),
          pdf = await geladen(rahmen, 'b-updf');
        await r.locator('#d-vor[open]').waitFor();
        ablegen(`ueb-${pfad}.pdf`, pdf);
        const l = await seiten(pdf);
        await r.locator('#b-vzu').click();
        // Kopf und Spaltentitel stehen auf jeder Seite
        for (const [i, x] of l.entries()) {
          gleich.match(x, new RegExp(titel));
          gleich.match(x, /Feuerwehr Musterwil/);
          gleich.match(x.replace(/\s+/g, ' '), new RegExp(`Seite ${i + 1} von ${l.length}`));
        }
        if (zeilen > 60) gleich.ok(l.length > 1);
        const d = unzipSync(await geladen(rahmen, 'b-uxls').then(b => (ablegen(`ueb-${pfad}.xlsx`, b), b))),
          blaetter = Object.keys(d).filter(n => /worksheets\/sheet/.test(n));
        // Pro Blatt drei Zeilen Kopf
        gleich.equal(
          blaetter.reduce((n, b) => n + strFromU8(d[b]).match(/<row /g).length - 3, 0),
          zeilen
        );
        await h.meldung(r, /als Excel heruntergeladen: \d+/);
      });

    await schritt('Einsatzinformationen: Vorbei ausgeblendet, Gruppen, Reihenfolge', async () => {
      await s.locator('#nav').getByRole('button', { name: 'Einsatzinformationen' }).click();
      const knopf = n => a.ei.locator('#uk-filter').getByRole('button', { name: n });
      await knopf('Veröffentlicht (1)').waitFor();
      const kopf = () => a.ei.locator('#tab .gruppe').allTextContents(),
        namen = () => a.ei.locator('#tab tr:not(.gruppe) td:first-child button').allTextContents(),
        gruppieren = a.ei.getByLabel('Gruppieren nach');
      gleich.deepEqual(await kopf(), ['Aktuell1', 'Entwurf5']);
      await h.bild(s, 'ueb-ei-standard');
      await knopf('Vorbei (2)').click();
      gleich.deepEqual(await kopf(), ['Aktuell1', 'Entwurf5', 'Vorbei2']);
      await h.bild(s, 'ueb-vorbei');
      // Ohne Gruppen: die neusten oben, auch über die Stände hinweg
      await gruppieren.selectOption('keine');
      gleich.deepEqual(
        (await namen()).map(n => +n.at(-1)),
        [8, 6, 4, 2, 7, 5, 3, 1]
      );
      gleich.deepEqual(await kopf(), []);
      await gruppieren.selectOption('art');
      gleich.equal((await kopf()).length, 2);
      await gruppieren.selectOption('phase');
      await a.ei.getByRole('button', { name: 'Zurücksetzen' }).click();
      gleich.equal((await namen()).length, 6);
      // Findet die Suche nur Vergangenes, sagt die Liste, wo es ist
      await a.ei.locator('#l-suche').fill('EI-2026-001');
      await a.ei.locator('#leer').getByText('Ein Klick auf «Vorbei» zeigt es').waitFor();
      await knopf('Vorbei (1)').click();
      // Im Editor zählt weiter, ob das Veröffentlichte stimmt
      await a.ei.locator('#tab').getByText('Bachweg gesperrt 1').click();
      await a.ei.locator('#stand').getByText('Veröffentlicht am').waitFor();
      await a.ei.getByRole('button', { name: 'Liste' }).click();
    });
    await schritt('Einsatzkonzepte: leere Liste sagt, was zu tun ist', async () => {
      await s.locator('#nav').getByRole('button', { name: 'Einsatzkonzepte' }).click();
      await h.mehr(k, 'b-updf');
      await h.meldung(k, /Die Liste ist leer/);
    });
    await schritt('Filter: Knopf, aktive Filter, nur Gefiltertes in der Übersicht', async () => {
      await s.locator('#nav').getByRole('button', { name: 'Einsatzpläne' }).click();
      await t.locator('#b-filter').click();
      await t.locator('#m-filter:popover-open').waitFor();
      await h.bild(s, 'ueb-filter');
      await t.locator('#m-filter').getByLabel('PV', { exact: false }).first().selectOption({ index: 1 });
      await s.keyboard.press('Escape');
      await t.locator('#filterzeile .aktiv').waitFor();
      await h.bild(s, 'ueb-aktiv');
      const teil = await t.locator('#tab tr.plan').count();
      gleich.ok(teil > 0 && teil < 70);
      await t.locator('#filterzeile .aktiv').first().click();
      await t.locator('#filterzeile .aktiv').waitFor({ state: 'detached' });
    });
    gleich.deepEqual(a.fehler, []);
  } finally {
    await a.app.close().catch(() => {});
  }
};
