'use strict';
// Google Drive direkt, gegen einen Nachbau: Anmeldung, Einrichtung, Speichern, Neustart, Wechsel vom Ordner
const gleich = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  h = require('./start'),
  nachbau = require('../drive-nachbau'),
  { istZu } = require('../../desktop/tresor');
module.exports = async schritt => {
  const g = await nachbau(),
    oben = g.anlegen('Feuerwehr'),
    zugang = path.join(h.ordner('zugang'), 'client.json');
  fs.writeFileSync(zugang, '{"installed":{"client_id":"c","client_secret":"s"}}');
  const pfade = () => {
      const l = [],
        geh = (id, v) => {
          for (const f of g.dateien.values())
            if (!f.trashed && f.parents.includes(id)) {
              l.push(v + f.name);
              geh(f.id, v + f.name + '/');
            }
        };
      geh(oben, '');
      return l.sort();
    },
    inhalt = n => JSON.parse([...g.dateien.values()].find(f => f.name === n && !f.trashed).inhalt);
  const waehlen = async s => {
    await s.getByRole('button', { name: 'Ordner wählen' }).click();
    await s.locator('dialog').getByRole('button', { name: 'Meine Ablage' }).click();
    await s.locator('dialog').getByRole('button', { name: 'Feuerwehr' }).click();
    await s.getByRole('button', { name: 'Diesen Ordner nehmen' }).click();
  };
  const daten = h.ordner('drive-daten');
  let a;
  try {
    await schritt('Anmeldung und Einrichtung', async () => {
      a = await h.start({
        daten,
        fein: true,
        google: g.adressen,
        eingebaut: zugang,
        schliessen: true,
        schluesselbund: true
      });
      const s = a.s;
      await s.getByRole('button', { name: 'Ja, neu einrichten' }).click();
      await s.getByLabel('Name').first().fill('Feuerwehr Musterwil');
      await s.getByRole('button', { name: 'Weiter' }).click();
      await s.getByRole('button', { name: 'Google Drive direkt' }).click();
      await s.getByText('Plan118 erhält Zugriff auf dein Google Drive und deine E-Mail-Adresse.').waitFor();
      await s.getByRole('button', { name: 'Datenschutz' }).waitFor();
      await h.bild(s, 'google-anmelden');
      await s.getByRole('button', { name: 'Mit Google anmelden' }).click();
      await s.getByText('Angemeldet als test@').waitFor();
      await waehlen(s);
      await s.getByText('Darin entsteht der Ordner «Plan118»').waitFor();
      await s.getByRole('button', { name: 'Weiter' }).click();
      await s.getByLabel('Ortschaft 1', { exact: true }).fill('8953 Dietikon');
      await s.getByRole('button', { name: 'Fertigstellen' }).click();
      await s.getByRole('button', { name: 'Plan118 öffnen' }).click();
      await s.getByText('Zuletzt bearbeitet').waitFor();
      gleich.deepEqual(
        pfade().filter(p => !/\/(feuerwehrplaene|einsatzkonzepte|waldkarten|einsatzinfo|hochwasser)$/.test(p)),
        [
          'Plan118',
          'Plan118/Arbeitsordner',
          'Plan118/Arbeitsordner/daten',
          'Plan118/Arbeitsordner/einstellungen.json',
          'Plan118/Veröffentlicht'
        ]
      );
    });
    await schritt('Plan veröffentlichen, zweimal speichern ergibt keine Kopie', async () => {
      await h.neuerPlan(a, 'Schulhaus');
      await a.t.locator('#b-speichern').click();
      await h.meldung(a.t, /Veröffentlicht in/);
      await a.t.locator('[name=nutzung]').fill('Schule');
      await h.gespeichert(a.t);
      await h.bis(() => inhalt('EP_8953-0001.json').nutzung === 'Schule'); // geht im Hintergrund hoch
      await a.s.locator('#n-nachlauf').getByText('Alles hochgeladen').waitFor();
      gleich.deepEqual(
        pfade().filter(p => /json|pdf/.test(p)),
        [
          'Plan118/Arbeitsordner/daten/EP_8953-0001.json',
          'Plan118/Arbeitsordner/einstellungen.json',
          'Plan118/Veröffentlicht/Dietikon/Schulstrasse/13/8953-0001_Dossier.pdf',
          'Plan118/Veröffentlicht/Dietikon/Schulstrasse/13/EP_8953-0001_Einsatzplan.pdf'
        ]
      );
    });
    await schritt('Veröffentlichen wartet nicht auf das Hochladen', async () => {
      const pdf = () => [...g.dateien.values()].find(f => f.name === 'EP_8953-0001_Einsatzplan.pdf').inhalt,
        vorher = pdf(),
        knopf = a.t.locator('#b-speichern');
      await a.t.locator('[name=nutzung]').fill('Bibliothek');
      await h.gespeichert(a.t);
      g.stoeren((q, u) => u.pathname.startsWith('/upload/') && { status: 503 });
      await knopf.click();
      await h.bis(() => knopf.isDisabled());
      await a.t
        .getByText('Aktuell veröffentlicht')
        .or(a.t.getByText(/Seither keine Änderungen/))
        .first()
        .waitFor();
      gleich.equal(pdf(), vorher);
      await a.s
        .locator('#n-nachlauf')
        .getByText(/Wird hochgeladen|Noch nicht hochgeladen/)
        .waitFor();
      await h.bild(a.s, 'veroeffentlicht-hintergrund');
      g.stoeren(null);
      await h.bis(() => pdf() !== vorher, 60000);
      await a.s.locator('#n-nachlauf').getByText('Alles hochgeladen').waitFor({ timeout: 60000 });
      await a.t.locator('[name=nutzung]').fill('Schule');
      await h.gespeichert(a.t);
      await h.bis(() => inhalt('EP_8953-0001.json').nutzung === 'Schule', 60000);
    });
    await schritt('ohne Verbindung geht nichts verloren', async () => {
      const api = g.token;
      g.stoeren(() => ({ status: 503 }));
      await a.t.locator('[name=nutzung]').fill('Kindergarten');
      g.token = api;
      const lage = a.s.locator('#n-nachlauf');
      await lage.getByText('Noch nicht hochgeladen').waitFor({ timeout: 60000 });
      await h.gespeichert(a.t); // auf diesem Computer
      gleich.equal(inhalt('EP_8953-0001.json').nutzung, 'Schule');
      await h.bild(a.s, 'nachlauf-fehlt');
      await lage.click();
      await a.s.getByText('Eine Änderung ist erst auf diesem Computer.').waitFor();
      await h.bild(a.s, 'nachlauf-dialog');
      await a.s.locator('dialog').getByRole('button', { name: 'Schliessen' }).click();
      g.stoeren(null);
      await h.bis(() => inhalt('EP_8953-0001.json').nutzung === 'Kindergarten', 60000);
      await lage.getByText('Alles hochgeladen').waitFor();
    });
    await schritt('hat jemand anderes den Plan geändert, fragt Plan118 und überschreibt nichts', async () => {
      const f = [...g.dateien.values()].find(f => f.name === 'EP_8953-0001.json');
      g.stoeren(() => ({ status: 503 }));
      await a.t.locator('[name=nutzung]').fill('Hort');
      await a.s.locator('#n-nachlauf').getByText('Noch nicht hochgeladen').waitFor({ timeout: 60000 });
      const fremd = { ...JSON.parse(f.inhalt), nutzung: 'Turnhalle', bearbeitetVon: 'Anna Muster' };
      fremd.revision++; // gleich hoch wie die eigene, noch nicht hochgeladene
      Object.assign(f, { inhalt: Buffer.from(JSON.stringify(fremd)), modifiedTime: new Date().toISOString() });
      g.stoeren(null);
      await a.t.getByText('Anna Muster hat diesen Plan inzwischen geändert').waitFor({ timeout: 60000 });
      await h.bild(a.s, 'nachlauf-konflikt');
      gleich.equal(inhalt('EP_8953-0001.json').nutzung, 'Turnhalle');
      await a.t.getByRole('button', { name: 'Überschreiben' }).click();
      await h.bis(() => inhalt('EP_8953-0001.json').nutzung === 'Hort', 60000);
      await a.s.locator('#n-nachlauf').getByText('Alles hochgeladen').waitFor();
    });
    await schritt(
      'beim Schliessen ohne Verbindung fragt Plan118, der nächste Start holt das Hochladen nach',
      async () => {
        g.stoeren(() => ({ status: 503 }));
        await a.t.locator('[name=nutzung]').fill('Werkstatt');
        await h.gespeichert(a.t);
        const zu = a.app.waitForEvent('close');
        await a.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close());
        await a.s.getByText('Änderungen werden noch hochgeladen').waitFor();
        await h.bild(a.s, 'nachlauf-schliessen');
        await a.s.getByText('Trotzdem schliessen?').waitFor({ timeout: 60000 });
        await h.bild(a.s, 'nachlauf-schliessen2');
        await a.s.getByRole('button', { name: 'Schliessen', exact: true }).click();
        await zu;
        a = null;
        gleich.equal(inhalt('EP_8953-0001.json').nutzung, 'Hort');
        // Alles, was aus Google Drive auf diesem Computer liegt, ist verschlüsselt
        for (const o of ['zwischenspeicher', 'ausstehend']) {
          const l = fs.readdirSync(path.join(daten, o));
          gleich.ok(l.length, o);
          for (const n of l) gleich.ok(istZu(fs.readFileSync(path.join(daten, o, n))), `${o}/${n}`);
        }
        g.stoeren(null);
        a = await h.start({ daten, fein: true, google: g.adressen, eingebaut: zugang, schluesselbund: true });
        // Dank Schlüsselbund ist man noch angemeldet, und was wartet, geht von selbst hoch
        await a.s.getByText('Zuletzt bearbeitet').waitFor();
        await h.bis(() => inhalt('EP_8953-0001.json').nutzung === 'Werkstatt', 60000);
        await a.app.close();
        a = null;
      }
    );
    await schritt('Wechsel vom Ordner zu Google Drive kopiert alles', async () => {
      const o = h.ordner('alt'),
        neu = g.anlegen('Neu', oben);
      a = await h.start({ fein: true, ordner: [o], google: g.adressen, zugang });
      await h.einrichten(a);
      await h.neuerPlan(a, 'Werkhof');
      await h.gespeichert(a.t);
      const s = a.s;
      await h.einstellung(s, 'Speicherort');
      await s.locator('details.dienst summary', { hasText: 'Google Drive' }).click();
      await s.getByRole('button', { name: 'Eigenen Google-Zugang verwenden' }).click();
      await s.getByRole('button', { name: 'Mit Google anmelden' }).click();
      await s.getByText('Angemeldet als').waitFor();
      await s.getByRole('button', { name: 'In Google Drive speichern' }).click();
      for (const n of ['Meine Ablage', 'Feuerwehr', 'Neu'])
        await s.locator('dialog').getByRole('button', { name: n, exact: true }).click();
      await s.getByRole('button', { name: 'Diesen Ordner nehmen' }).click();
      await s.getByRole('button', { name: /^Bisherigen Inhalt kopieren/ }).click();
      await s.getByText('Der Speicherort ist gewechselt').waitFor();
      await s.getByRole('button', { name: 'Verstanden' }).click();
      gleich.ok(pfade().includes('Neu/Plan118/Arbeitsordner/daten/EP_8953-0001.json'));
      gleich.ok(fs.existsSync(path.join(o, 'Arbeitsordner/daten/EP_8953-0001.json')));
      await s.getByRole('button', { name: 'Startseite' }).click();
      await s.getByText('Werkhof').waitFor();
      gleich.ok(neu);
    });
    gleich.deepEqual(
      a.fehler.filter(f => !/503|Gebäuderegister/.test(f)),
      []
    );
  } catch (e) {
    if (a) await h.bild(a.s, 'fehler-d');
    console.log(a?.fehler.slice(0, 6));
    throw e;
  } finally {
    await a?.app.close();
    await g.zu();
  }
};
