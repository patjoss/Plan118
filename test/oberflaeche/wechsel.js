'use strict';
// Erster Start legt «Plan118» an. Danach beide Ordner wechseln: Inhalt mitnehmen, neu beginnen oder später holen.
const gleich = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  h = require('./start');
module.exports = async schritt => {
  const oben = path.dirname(h.ordner('wechsel')),
    neu = n => {
      const o = path.join(oben, n);
      fs.mkdirSync(o, { recursive: true });
      return o;
    },
    [gewaehlt, pdf2, pdf3, umzug, leer] = ['Feuerwehr', 'Fertige PDF', 'Veröffentlicht', 'Umzug', 'Leer'].map(neu),
    basis = path.join(gewaehlt, 'Plan118'),
    einst = (o = basis) => JSON.parse(fs.readFileSync(path.join(o, 'Arbeitsordner', 'einstellungen.json'), 'utf8')),
    pdfs = o =>
      fs
        .readdirSync(o, { recursive: true })
        .filter(n => n.endsWith('.pdf'))
        .sort(),
    a = await h.start({ ordner: [gewaehlt, pdf2, pdf3, pdf2, umzug, leer] }),
    { s, t } = a,
    // Was die Liste der Einsatzpläne zeigt: gilt jeder Plan als veröffentlicht?
    gelten = async soll => {
      await s.locator('#nav').getByRole('button', { name: 'Einsatzpläne', exact: true }).click();
      await h.bis(async () => {
        const l = await a
          .rahmen()
          ?.evaluate(() => wurzel && plaene.map(p => hier(p)))
          .catch(() => null);
        return JSON.stringify(l) === JSON.stringify(soll);
      });
      await h.einstellung(s, 'Speicherort');
    },
    wechseln = async (nr, wahl) => {
      await s.locator('.ort').nth(nr).getByRole('button', { name: 'Wechseln' }).click();
      await s.locator('dialog').getByRole('button', { name: wahl }).waitFor();
      await h.bild(s, 'wechsel-frage-' + nr);
      await s.locator('dialog').getByRole('button', { name: wahl }).click();
    };
  try {
    fs.writeFileSync(path.join(gewaehlt, 'Notiz.txt'), 'bleibt');
    let alle;
    await schritt('im gewählten Ordner entsteht «Plan118» mit beiden Ordnern', async () => {
      await h.einrichten(a);
      gleich.deepEqual(fs.readdirSync(gewaehlt).sort(), ['Notiz.txt', 'Plan118']);
      gleich.deepEqual(fs.readdirSync(basis).sort(), ['Arbeitsordner', 'Veröffentlicht']);
      await h.neuerPlan(a, 'Werkhof');
      await t.locator('#b-speichern').click();
      await h.meldung(t, /Veröffentlicht in Dietikon/);
      alle = pdfs(path.join(basis, 'Veröffentlicht'));
      gleich.equal(alle.length, 2);
      await t.locator('#b-zurueck').click();
      await h.einstellung(s, 'Speicherort');
    });
    await schritt('Veröffentlichungsordner wechseln und Inhalt kopieren: Pläne bleiben veröffentlicht', async () => {
      await wechseln(1, /^Bisherigen Inhalt kopieren/);
      await h.bis(() => einst().ziel === 'Fertige PDF');
      await s.getByText(pdf2).waitFor();
      gleich.deepEqual(pdfs(pdf2), alle);
      gleich.deepEqual(pdfs(path.join(basis, 'Veröffentlicht')), alle);
      await gelten([true]);
    });
    await schritt('neu beginnen, auch in einem Ordner mit früherem Namen: nichts gilt als veröffentlicht', async () => {
      await wechseln(1, /^Neu beginnen/);
      await h.bis(() => einst().ziel === 'Veröffentlicht' && einst().zielMarke);
      await gelten([false]);
      gleich.deepEqual(pdfs(pdf3), []);
      await h.bild(s, 'wechsel');
    });
    await schritt('den Inhalt aus dem früheren Ordner nachträglich holen', async () => {
      await s.getByRole('button', { name: 'Inhalt aus früherem Ordner holen' }).click();
      await s
        .locator('dialog')
        .getByRole('button', { name: /^Aus dem letzten Ordner/ })
        .click();
      await gelten([true]);
      gleich.deepEqual(pdfs(pdf3), alle);
    });
    await schritt('zurück, der Inhalt ist schon dort', async () => {
      await s.locator('.ort').nth(1).getByText(pdf3).waitFor();
      await wechseln(1, /^Der Inhalt ist schon dort/);
      await h.bis(() => einst().ziel === 'Fertige PDF');
      await gelten([true]);
    });
    const arbeit = async wahl => {
      await s.locator('.ort').first().getByRole('button', { name: 'Wechseln' }).click();
      await s.locator('dialog').getByRole('button', { name: 'Ordner', exact: true }).click();
      await s.locator('dialog').getByRole('button', { name: wahl }).click();
      await s.getByText('Der Speicherort ist gewechselt').waitFor();
      await s.getByRole('button', { name: 'Verstanden' }).click();
    };
    await schritt('Arbeitsordner wechseln und alles kopieren, auch die fertigen PDF', async () => {
      await arbeit(/^Bisherigen Inhalt kopieren/);
      const dort = path.join(umzug, 'Plan118');
      gleich.deepEqual(pdfs(path.join(dort, 'Veröffentlicht')), alle);
      gleich.equal(fs.readdirSync(path.join(dort, 'Arbeitsordner', 'daten')).length, 1);
      gleich.equal(einst(dort).ziel, 'Veröffentlicht');
      await gelten([true]);
    });
    await schritt('Arbeitsordner wechseln und neu beginnen: Einstellungen kommen mit, Pläne nicht', async () => {
      await arbeit(/^Neu beginnen/);
      const dort = path.join(leer, 'Plan118');
      gleich.equal(einst(dort).org.name, 'Feuerwehr Musterwil');
      gleich.deepEqual(pdfs(path.join(dort, 'Veröffentlicht')), []);
      await gelten([]);
      gleich.equal(fs.readdirSync(path.join(umzug, 'Plan118', 'Arbeitsordner', 'daten')).length, 1);
    });
    gleich.equal(fs.readFileSync(path.join(gewaehlt, 'Notiz.txt'), 'utf8'), 'bleibt');
    gleich.deepEqual(a.fehler, []);
  } catch (e) {
    await h.bild(s, 'fehler-w');
    console.log(a.fehler.slice(0, 5));
    throw e;
  } finally {
    await a.app.close();
  }
};
