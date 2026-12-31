'use strict';
// WebDAV direkt, gegen einen Nachbau: Anmeldung, Einrichtung, Speichern, Neustart mit neuer Anmeldung, Wechsel vom Ordner
const gleich = require('node:assert/strict'),
  h = require('./start'),
  nachbau = require('../webdav-nachbau');
module.exports = async schritt => {
  const g = await nachbau(),
    daten = h.ordner('dav-daten'),
    inhalt = p => JSON.parse(g.dateien.get(p).inhalt),
    pfade = () => [...g.dateien.keys()].filter(p => /\.(json|pdf)$/.test(p)).sort();
  g.dateien.set('Feuerwehr', null);
  const anmelden = async (s, kennwort = g.kennwort) => {
    await s.getByLabel('Adresse').fill(g.adresse);
    await s.getByLabel('Benutzername').fill('anna');
    await s.getByLabel('Kennwort').fill(kennwort);
    await s.getByRole('button', { name: 'Verbinden' }).click();
  };
  let a;
  try {
    await schritt('Anmeldung und Einrichtung', async () => {
      a = await h.start({ daten });
      const s = a.s;
      await s.getByRole('button', { name: 'Ja, neu einrichten' }).click();
      await s.getByLabel('Name').first().fill('Feuerwehr Musterwil');
      await s.getByRole('button', { name: 'Weiter' }).click();
      await s.getByRole('button', { name: 'WebDAV direkt' }).click();
      await anmelden(s, 'falsch');
      await s.locator('#meldung').getByText('nimmt Benutzername oder Kennwort nicht an').waitFor();
      gleich.equal(await s.getByLabel('Adresse').inputValue(), g.adresse); // nichts nochmals eintippen
      await h.bild(s, 'dav-anmelden');
      await anmelden(s);
      await s.getByText('als anna').waitFor();
      await s.getByRole('button', { name: 'Ordner wählen' }).click();
      await s.locator('dialog').getByRole('button', { name: 'Feuerwehr', exact: true }).click();
      await s.locator('dialog').getByText('Keine Unterordner').waitFor();
      await h.bild(s, 'dav-ordner');
      await s.getByRole('button', { name: 'Diesen Ordner nehmen' }).click();
      await s.getByText('Darin entsteht der Ordner «Plan118»').waitFor();
      gleich.deepEqual([...g.dateien.keys()], ['', 'Feuerwehr']); // die Probe hinterlässt nichts
      await s.getByRole('button', { name: 'Weiter' }).click();
      await s.getByLabel('Ortschaft 1', { exact: true }).fill('8953 Dietikon');
      await s.getByRole('button', { name: 'Fertigstellen' }).click();
      await s.getByRole('button', { name: 'Plan118 öffnen' }).click();
      await s.getByText('Zuletzt bearbeitet').waitFor();
    });
    await schritt('Plan speichern und veröffentlichen', async () => {
      await h.neuerPlan(a, 'Schulhaus');
      await a.t.locator('#b-speichern').click();
      await h.meldung(a.t, /Veröffentlicht in/);
      await a.t.locator('[name=nutzung]').fill('Schule');
      await h.gespeichert(a.t);
      await h.bis(() => inhalt('Feuerwehr/Plan118/Arbeitsordner/daten/EP_8953-0001.json').nutzung === 'Schule');
      gleich.deepEqual(pfade(), [
        'Feuerwehr/Plan118/Arbeitsordner/daten/EP_8953-0001.json',
        'Feuerwehr/Plan118/Arbeitsordner/einstellungen.json',
        'Feuerwehr/Plan118/Veröffentlicht/Dietikon/Schulstrasse/13/8953-0001_Dossier.pdf',
        'Feuerwehr/Plan118/Veröffentlicht/Dietikon/Schulstrasse/13/EP_8953-0001_Einsatzplan.pdf'
      ]);
      await a.app.close();
      a = null;
    });
    await schritt('ohne gültige Anmeldung fragt der nächste Start danach, die Pläne sind wieder da', async () => {
      g.kennwort = 'neues-kennwort';
      a = await h.start({ daten });
      await a.s.getByText('Der Speicherort ist nicht erreichbar').waitFor();
      await a.s.getByRole('button', { name: 'Neu anmelden' }).click();
      await anmelden(a.s);
      await a.s.getByText('Zuletzt bearbeitet').waitFor();
      await a.s.getByText('Schulhaus').first().waitFor();
      gleich.ok(![...a.fehler].join().includes('neues-kennwort'));
      await a.app.close();
      a = null;
    });
    await schritt('Wechsel vom Ordner zu WebDAV kopiert alles', async () => {
      g.dateien.set('Neu', null);
      a = await h.start({ ordner: [h.ordner('dav-alt')] });
      await h.einrichten(a);
      await h.neuerPlan(a, 'Werkhof');
      await h.gespeichert(a.t);
      const s = a.s;
      await h.einstellung(s, 'Speicherort');
      await s.locator('details.dienst summary', { hasText: 'WebDAV' }).click();
      await anmelden(s);
      await s.getByText('als anna').waitFor();
      await h.bild(s, 'dav-einst');
      await s.getByRole('button', { name: 'Auf dem WebDAV-Server speichern' }).click();
      await s.locator('dialog').getByRole('button', { name: 'Neu', exact: true }).click();
      await s.getByRole('button', { name: 'Diesen Ordner nehmen' }).click();
      await s.getByRole('button', { name: /^Bisherigen Inhalt kopieren/ }).click();
      await s.getByText('Der Speicherort ist gewechselt').waitFor();
      await s.getByRole('button', { name: 'Verstanden' }).click();
      await s.getByText('Plan118 speichert direkt auf dem WebDAV-Server.').waitFor();
      gleich.equal(inhalt('Neu/Plan118/Arbeitsordner/daten/EP_8953-0001.json').name, 'Werkhof');
    });
  } catch (e) {
    if (a) await h.bild(a.s, 'fehler-dav');
    console.log(a?.fehler.slice(0, 6));
    throw e;
  } finally {
    await a?.app.close();
    g.zu();
  }
};
