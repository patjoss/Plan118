'use strict';
// Die gemeinsame Kontaktliste: direkt in den Einstellungen, mit Ortschaft und Bemerkung nur für den internen Gebrauch
const gleich = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  h = require('./start');
module.exports = async schritt => {
  const o = h.ordner('kontakte'),
    datei = path.join(o, 'Arbeitsordner', 'kontakte.json'),
    lies = () => JSON.parse(fs.readFileSync(datei, 'utf8')).kontakte,
    a = await h.start({ ordner: [o] }),
    { s, t } = a,
    zeile = name => t.locator('#k-tab .k-zeile').filter({ has: t.locator(`.k-funktion input[title="${name}"]`) }),
    namen = () => t.locator('#k-tab .k-funktion input').evaluateAll(l => l.map(e => e.value)),
    gruppen = () => t.locator('#k-tab .k-gruppe').allTextContents(),
    dazu = async (funktion, name, telefon, ort = '', bemerkung = '') => {
      await t.locator('#k-neu').click();
      const f = t.locator('#k-tab .k-zeile').first().locator('input');
      for (const [i, w] of [funktion, name, telefon, ort, bemerkung].entries()) await f.nth(i).fill(w);
    };
  let nr;
  try {
    await h.einrichten(a);
    await schritt('ein Kontakt aus einem Plan kommt in die Liste und zeigt dort dessen Ortschaft', async () => {
      nr = await h.neuerPlan(a, 'Schulhaus');
      await t.locator('#b-kontakt').click();
      const f = t.locator('#kontakte input');
      await f.nth(0).fill('Hauswart');
      await f.nth(1).fill('M. Muster');
      await f.nth(2).fill('044 000 11 22');
      await f.nth(2).blur();
      await t.getByRole('button', { name: 'In die Kontaktliste aufnehmen' }).click();
      await h.meldung(t, /steht jetzt in der Kontaktliste/);
      await t.locator('#b-speichern').click();
      await h.meldung(t, /Veröffentlicht in Dietikon/);
      await t.locator('#b-zurueck').click();
      await h.einstellung(s, 'Kontaktliste');
      await zeile('Hauswart').waitFor();
      gleich.equal(await t.locator('#d-kontakte').evaluate(d => d.open), false);
      // Die Ortschaft kommt aus dem Plan, sobald die Pläne geladen sind
      await t.locator('#k-tab .k-gruppe').getByText('8953 Dietikon (1)').waitFor();
      gleich.equal(await zeile('Hauswart').locator('.k-weg button').isDisabled(), true);
      gleich.equal(await t.locator('#k-nein').isVisible(), false);
    });
    await schritt('Ortschaft und Bemerkung werden gespeichert, der Plan bleibt aktuell', async () => {
      const f = zeile('Hauswart').locator('input');
      await f.nth(3).fill('8000 Musterdorf');
      await f.nth(4).fill('nur werktag');
      // Sind die Pläne erst jetzt fertig geladen, geht beim Tippen nichts verloren
      await a.rahmen().evaluate(() => listeLaden());
      await t.locator('body').press('s');
      await dazu('Elektriker', 'B. Beispiel', '044 000 11 33', '8953 Dietikon', 'Pikett');
      await dazu('Aufzug', 'Liftfirma', '044 000 11 44');
      gleich.match(await t.locator('#k-stand').textContent(), /^3 Änderungen noch nicht gespeichert\.$/);
      await t.locator('#k-ja').click();
      await h.meldung(t, /^Kontaktliste gespeichert/);
      gleich.deepEqual(
        lies().map(k => [k.funktion, k.ort, k.bemerkung]),
        [
          ['Aufzug', '', ''],
          ['Elektriker', '8953 Dietikon', 'Pikett'],
          ['Hauswart', '8000 Musterdorf', 'nur werktags']
        ]
      );
      gleich.deepEqual(await gruppen(), ['▾ 8000 Musterdorf (1)', '▾ 8953 Dietikon (1)', '▾ Ohne Ortschaft (1)']);
      await h.bild(s, 'kontakte');
    });
    await schritt('suchen, gruppieren und sortieren', async () => {
      await t.locator('#k-suche').fill('werktags');
      gleich.deepEqual(await namen(), ['Hauswart']);
      await t.locator('#k-suche').fill('0440001133');
      gleich.deepEqual(await namen(), ['Elektriker']);
      await t.locator('#k-suche').fill('schulhaus musterdorf');
      gleich.deepEqual(await namen(), ['Hauswart']);
      await t.locator('#k-suche').fill('');
      await t.locator('#k-tab .k-gruppe button').first().click();
      gleich.deepEqual(await namen(), ['Elektriker', 'Aufzug']);
      await t.locator('#k-tab .k-gruppe button').first().click();
      await t.locator('#k-gruppe').selectOption({ label: 'keine Gruppen' });
      gleich.deepEqual(await namen(), ['Aufzug', 'Elektriker', 'Hauswart']);
      await t.locator('#k-sort').selectOption({ label: 'Ortschaft' });
      gleich.deepEqual(await namen(), ['Hauswart', 'Elektriker', 'Aufzug']);
      await t.locator('#k-kopf').getByRole('button', { name: 'Funktion' }).click();
      await t.locator('#k-kopf').getByRole('button', { name: 'Funktion' }).click();
      gleich.deepEqual(await namen(), ['Hauswart', 'Elektriker', 'Aufzug']);
    });
    await schritt(
      'nicht Gespeichertes bleibt beim Wechsel stehen, auch wenn jemand anderes die Liste ändert',
      async () => {
        await zeile('Hauswart').locator('input').nth(2).fill('044 000 11 55');
        gleich.match(
          await t.locator('#k-stand').textContent(),
          /1 Änderung noch nicht gespeichert\. Betrifft 1 Plan\./
        );
        await s.locator('#nav').getByRole('button', { name: 'Startseite' }).click();
        const l = lies();
        l.find(k => k.funktion === 'Elektriker').bemerkung = 'neu von Beat';
        fs.writeFileSync(datei, JSON.stringify({ kontakte: l }));
        await h.einstellung(s, 'Kontaktliste');
        await h.bis(async () => (await zeile('Elektriker').locator('input').nth(4).inputValue()) === 'neu von Beat');
        gleich.equal(await zeile('Hauswart').locator('input').nth(2).inputValue(), '+41 44 000 11 55');
        await t.locator('#k-ja').click();
        await t.locator('#f-ja').click();
        await h.meldung(t, /^Ausgewählt/);
        gleich.equal(await t.locator('#v-liste').isVisible(), true);
        gleich.equal(lies().find(k => k.funktion === 'Elektriker').bemerkung, 'neu von Beat');
        gleich.equal(lies().find(k => k.funktion === 'Hauswart').telefon, '+41 44 000 11 55');
      }
    );
    await schritt('im Fenster über der Liste: Verwerfen fragt nach', async () => {
      await h.mehr(t, 'b-kliste');
      await zeile('Aufzug').locator('.k-weg button').click();
      await t.locator('#k-nein').click();
      await t.locator('#f-ja').click();
      await t.locator('#d-kontakte').waitFor({ state: 'hidden' });
      gleich.equal(lies().length, 3);
    });
    await schritt('Ortschaft und Bemerkung gelangen in keinen Plan', async () => {
      await h.neuerPlan(a, 'Werkhof');
      const id = lies().find(k => k.funktion === 'Hauswart').id;
      await t.locator('#k-wahl').selectOption(id);
      await h.gespeichert(t);
      const alle = [];
      const suche = d => {
        for (const e of fs.readdirSync(d, { withFileTypes: true })) {
          const p = path.join(d, e.name);
          if (e.isDirectory()) suche(p);
          else if (p !== datei && /nur werktags/.test(fs.readFileSync(p, 'latin1'))) alle.push(p);
        }
      };
      suche(o);
      gleich.deepEqual(alle, []);
      const p = fs
        .readdirSync(path.join(o, 'Arbeitsordner', 'daten'))
        .map(n => JSON.parse(fs.readFileSync(path.join(o, 'Arbeitsordner', 'daten', n), 'utf8')))
        .find(p => p.nr !== nr);
      gleich.deepEqual(Object.keys(p.kontakte[0]).sort(), ['funktion', 'id', 'name', 'telefon']);
    });
    await schritt('auch in einem schmalen Fenster ist alles sichtbar', async () => {
      await h.einstellung(s, 'Kontaktliste');
      await zeile('Hauswart').waitFor();
      await s.setViewportSize({ width: 1000, height: 800 });
      await h.bis(() =>
        t.locator('#k-rahmen').evaluate(e => e.scrollWidth <= e.clientWidth && !e.querySelector('thead').offsetHeight)
      );
      await h.bild(s, 'kontakte-schmal');
    });
  } finally {
    await a.app.close();
  }
};
