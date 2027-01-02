'use strict';
// Online-Seite direkt auf den Webserver, gegen einen kleinen SFTP-Server: verbinden, hochladen, von selbst aktualisieren
const gleich = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  http = require('node:http'),
  crypto = require('node:crypto'),
  h = require('./start'),
  nachbau = require('../sftp-nachbau');
const TYP = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json' };
module.exports = async schritt => {
  const o = h.ordner('server'),
    web = h.ordner('server-web'),
    kw = 'Tanne-Brücke-Igel-Segel-Mond-42',
    gemeinsam = () => JSON.parse(fs.readFileSync(path.join(o, 'Arbeitsordner', 'einstellungen.json'), 'utf8')).online,
    setze = f => {
      const d = path.join(o, 'Arbeitsordner', 'einstellungen.json'),
        e = JSON.parse(fs.readFileSync(d, 'utf8'));
      f(e.online);
      fs.writeFileSync(d, JSON.stringify(e));
    },
    sftp = await nachbau(),
    a = await h.start({ ordner: [o] }),
    { app, s, t } = a,
    server = http.createServer((q, r) => {
      const f = path.join(web, q.url.split('?')[0].replace(/\/$/, '/index.html'));
      if (!fs.existsSync(f)) return r.writeHead(404).end();
      r.writeHead(200, { 'content-type': TYP[f.split('.').pop()] || 'application/octet-stream' });
      r.end(fs.readFileSync(f));
    });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  let nr, basis;
  try {
    await h.einrichten(a);
    const zahl = () => sftp.geschrieben.filter(n => n.endsWith('paket.json')).length,
      kopieren = () => {
        fs.rmSync(web, { recursive: true, force: true });
        for (const [n, b] of sftp.dateien) {
          const d = path.join(web, path.relative('plaene-seite', n));
          if (b) fs.writeFileSync(d, b);
          else fs.mkdirSync(d, { recursive: true });
        }
      };
    await schritt('Webserver verbinden: Schlüssel bestätigen, falsches Passwort, dann hochladen', async () => {
      nr = await h.neuerPlan(a, 'Schulhaus Muster');
      await t.locator('#b-speichern').click();
      await h.meldung(t, /Veröffentlicht in/);
      await h.einstellung(s, 'Online');
      await s.getByLabel('Kennwort für die Online-Pläne').fill(kw);
      await s.getByRole('radio', { name: /^Alles/ }).check();
      await s.getByRole('button', { name: 'Webserver verbinden' }).click();
      const d = s.locator('dialog').first();
      await d.getByRole('textbox', { name: /^Server/ }).fill('127.0.0.1');
      await d.getByLabel('Port').fill(String(sftp.port));
      await d.getByLabel('Benutzername').fill(sftp.name);
      await d.getByLabel('Passwort').fill('falsch');
      await d.getByLabel('Verzeichnis').fill('plaene-seite');
      await h.bild(s, 'on-server-dialog');
      await d.getByRole('button', { name: 'Verbindung prüfen' }).click();
      await s.getByText('Ist das der richtige Server?').waitFor();
      gleich.deepEqual(sftp.versuche, []);
      await h.bild(s, 'on-server-schluessel');
      await s.getByRole('button', { name: 'Stimmt, verbinden' }).click();
      await d.getByText('nimmt Benutzername oder Passwort nicht an').waitFor();
      await d.getByLabel('Passwort').fill(sftp.kennwort);
      await d.getByRole('button', { name: 'Verbindung prüfen' }).click();
      await s.getByRole('button', { name: 'Stimmt, verbinden' }).click();
      await s.getByText('Verbunden mit 127.0.0.1 als web').waitFor();
      // Die Oberfläche bekommt das Passwort nie
      gleich.ok(!(await s.evaluate(() => plan118.auftrag('serverStand').then(JSON.stringify))).includes(sftp.kennwort));
      await s.getByRole('button', { name: 'Jetzt hochladen' }).click();
      // Das Ergebnis steht beim Webserver, nicht beim ZIP
      await s
        .locator('.einstkarte', { has: s.locator('.online-stand') })
        .getByText('Die Online-Seite ist aktualisiert.')
        .waitFor({ timeout: 60000 });
      await h.bild(s, 'on-server');
      gleich.equal(zahl(), 1);
      for (const [n, b] of sftp.dateien)
        for (const g of ['Schulhaus', 'M. Muster', kw, nr]) gleich.ok(!b?.includes(g), `${n} enthält ${g}`);
      const vorher = sftp.geschrieben.length;
      // Ein Ordner von einem früheren ZIP liegt noch dort
      sftp.dateien.set('plaene-seite/plaene-2026-01-01-aaaa', null);
      sftp.dateien.set(`plaene-seite/plaene-2026-01-01-aaaa/${'0'.repeat(32)}.bin`, Buffer.from('alt'));
      await s.getByRole('button', { name: 'Jetzt hochladen' }).click();
      await s.locator('#einstellungen').getByText('Online ist schon alles aktuell.').waitFor({ timeout: 60000 });
      gleich.equal(sftp.geschrieben.length, vorher);
      await s.getByRole('button', { name: 'Alten Ordner löschen' }).scrollIntoViewIfNeeded();
      await h.bild(s, 'server-aufraeumen');
      await s.getByRole('button', { name: 'Alten Ordner löschen' }).click();
      await s.locator('dialog').getByRole('button', { name: 'Löschen', exact: true }).click();
      await s.locator('#meldung').getByText('Der Webserver ist aufgeräumt.').waitFor();
      gleich.ok(![...sftp.dateien.keys()].some(n => n.includes('plaene-2026')));
    });
    await schritt('ein schwaches Kennwort von früher gilt weiter, ein neues schwaches nicht', async () => {
      // Ist der Webserver verbunden, steht der Knopf zuoberst
      gleich.equal(
        await s.locator('#e-inhalt > section').first().getByRole('button', { name: 'Jetzt hochladen' }).count(),
        1
      );
      const nochNicht = s.getByText('Die Änderung gilt erst, wenn die Seite hochgeladen ist.');
      gleich.ok(await nochNicht.isHidden());
      await s.getByLabel('Ohne Dossiers').check();
      await nochNicht.waitFor();
      await h.bild(s, 'on-noch-nicht');
      await s.getByLabel('Alles', { exact: false }).first().check();
      await nochNicht.waitFor({ state: 'hidden' });
      const feld = s.getByLabel('Kennwort für die Online-Pläne'),
        hoch = s.getByRole('button', { name: 'Jetzt hochladen' }),
        n = zahl(),
        frisch = async () => {
          await s.locator('#nav').getByRole('button', { name: 'Einsatzpläne' }).click();
          await h.einstellung(s, 'Online');
        };
      await feld.fill('musterwil118');
      await hoch.click();
      await s.locator('#einstellungen').getByText('mindestens 16 Zeichen').waitFor({ timeout: 60000 });
      gleich.equal(zahl(), n);
      gleich.equal(gemeinsam().kennwort, kw);
      // Von früher gemerkt
      setze(x => (x.kennwort = 'musterwil118'));
      await frisch();
      await s.getByText('Dieses Kennwort ist leicht zu erraten').waitFor();
      await h.bild(s, 'on-schwach');
      await hoch.click();
      // Auf dem Webserver gilt ein anderes, darum die Frage
      await s.locator('dialog').getByRole('button', { name: 'Ersetzen' }).click();
      await h.bis(() => zahl() === n + 1, 60000);
      await s.locator('#einstellungen').getByText('Die Online-Seite ist aktualisiert.').waitFor({ timeout: 60000 });
      // Nicht gemerkt, gilt aber auf dem Webserver
      setze(x => delete x.kennwort);
      await frisch();
      await feld.fill('musterwil118');
      await hoch.click();
      await s.locator('#einstellungen').getByText('Online ist schon alles aktuell.').waitFor({ timeout: 60000 });
      await feld.fill(kw);
      gleich.ok(await s.getByText('Dieses Kennwort ist leicht zu erraten').isHidden());
      await hoch.click();
      await h.bis(() => zahl() === n + 2, 60000);
      await s.locator('#einstellungen').getByText('Die Online-Seite ist aktualisiert.').waitFor({ timeout: 60000 });
      basis = zahl();
      a.fehler.splice(0, Infinity, ...a.fehler.filter(x => !/mindestens 16 Zeichen/.test(x))); // gewollt
    });
    await schritt(
      'LAGORIS bekommt ein eigenes Passwort, das nur einmal dasteht, und liest damit die Liste und das Dossier',
      async () => {
        const einrichten = s.getByRole('button', { name: 'LAGORIS einrichten' }),
          fertig = () => s.getByRole('button', { name: 'Jetzt hochladen' }).waitFor({ timeout: 60000 }),
          datei = n => sftp.dateien.get('plaene-seite/' + n),
          paket = () => JSON.parse(String(datei('paket.json'))),
          auf = (b, k) => {
            const c = crypto.createDecipheriv('aes-256-gcm', k, b.subarray(0, 12));
            c.setAuthTag(b.subarray(-16));
            return Buffer.concat([c.update(b.subarray(12, -16)), c.final()]);
          },
          n = zahl();
        gleich.ok(await einrichten.isDisabled());
        await s.getByText('Zuerst unter «Verbindung ändern» die Adresse der Seite eintragen.').waitFor();
        await s.getByRole('button', { name: 'Verbindung ändern' }).click();
        const d = s.locator('dialog').first();
        await d.getByLabel('Adresse der Seite').fill('https://127.0.0.1:1/plaene');
        await d.getByRole('button', { name: 'Verbindung prüfen' }).click();
        await d.waitFor({ state: 'detached' });
        const fenster = async () => {
          await s.getByRole('button', { name: 'Passwort erstellen', exact: true }).click();
          const wert = await s.getByLabel('Passwort für LAGORIS').inputValue();
          gleich.equal(await s.getByLabel('Adresse für LAGORIS').inputValue(), 'https://127.0.0.1:1/plaene/');
          await s.keyboard.press('Escape');
          await s.getByText('Das Passwort steht nur jetzt da.').waitFor();
          await h.bild(s, 'on-lagoris-passwort');
          await s.getByRole('button', { name: 'Ist eingetragen' }).click();
          await s.getByLabel('Passwort für LAGORIS').waitFor({ state: 'detached' });
          gleich.ok(!(await s.locator('body').innerHTML()).includes(wert));
          return wert;
        };
        await einrichten.click();
        await h.bild(s, 'on-lagoris-fenster');
        const pw = await fenster();
        await h.bis(() => zahl() === n + 1, 60000);
        gleich.match(pw, /^([A-Z2-9]{5}-){5}[A-Z2-9]{5}$/);
        gleich.ok(!JSON.stringify(paket()).includes(pw));
        gleich.equal(gemeinsam().lagorisPasswort, pw);
        const liste = kennwort => {
            const z = paket().lagoris;
            return JSON.parse(
              String(
                auf(datei(z.datei), crypto.pbkdf2Sync(kennwort, Buffer.from(z.salz, 'base64'), z.runden, 32, 'sha256'))
              )
            );
          },
          l = liste(pw);
        gleich.equal(l.lagoris, 1);
        gleich.equal(l.plaene.length, 1);
        gleich.ok(l.plaene[0].nr.endsWith(nr));
        gleich.ok(l.plaene[0].adressen.length && l.plaene[0].ort && l.plaene[0].fassung);
        const dossier = l.plaene[0].dateien[0],
          pdf = auf(datei(dossier.datei), Buffer.from(l.schluessel, 'base64'));
        gleich.equal(dossier.art, 'dossier');
        gleich.equal(pdf.length, dossier.gross);
        gleich.equal(String(pdf.subarray(0, 5)), '%PDF-');
        await h.bis(() => s.evaluate(() => plan118.auftrag('serverStand').then(x => !x.wert.offen)));
        await s.getByRole('button', { name: 'Jetzt hochladen' }).waitFor({ timeout: 60000 });
        // Nach dem Hochladen zeichnet sich der Teil nochmals
        const da = s.getByText('LAGORIS ist eingerichtet');
        await h.bis(() => da.evaluate(e => (e.scrollIntoView({ block: 'center' }), true)).catch(() => false));
        await h.bild(s, 'on-lagoris');
        // Ein neues Kennwort der Seite lässt LAGORIS in Ruhe, auch mit dem Passwort von früher, das aus dem Kennwort entstand
        const feld = s.getByLabel('Kennwort für die Online-Pläne');
        await feld.fill('Lerche-Brunnen-Kessel-73');
        await s.getByRole('button', { name: 'Jetzt hochladen' }).click();
        await h.bis(() => zahl() === n + 2, 60000);
        await fertig();
        gleich.equal(liste(pw).plaene.length, 1);
        await h.bis(() => gemeinsam().kennwort !== kw);
        setze(x => {
          delete x.lagorisPasswort;
          delete x.lagorisSeit;
        });
        await s.getByRole('button', { name: 'Jetzt hochladen' }).click();
        await h.bis(() => zahl() === n + 3, 60000);
        await fertig();
        const { lagorisPasswort } = await import('../../src/huelle/lagoris.js'),
          frueher = await lagorisPasswort('Lerche-Brunnen-Kessel-73', gemeinsam().salz, 600000);
        gleich.equal(liste(frueher).plaene.length, 1);
        await feld.fill(kw);
        await s.getByRole('button', { name: 'Jetzt hochladen' }).click();
        await h.bis(() => zahl() === n + 4, 60000);
        await fertig();
        gleich.equal(liste(frueher).plaene.length, 1);
        // Ein neues Passwort sperrt das bisherige aus
        await s.getByRole('button', { name: 'Neues Passwort erstellen' }).click();
        const neu = await fenster();
        await h.bis(() => zahl() === n + 5, 60000);
        await fertig();
        gleich.equal(liste(neu).plaene.length, 1);
        gleich.throws(() => liste(frueher));
        // Ausschalten nimmt die Liste vom Webserver
        await s.getByRole('button', { name: 'Ausschalten' }).click();
        await s.locator('dialog').getByRole('button', { name: 'Ausschalten' }).click();
        await h.bis(() => zahl() === n + 6, 60000);
        gleich.ok(!Object.keys(gemeinsam()).some(k => k.startsWith('lagoris')));
        gleich.equal(paket().lagoris, undefined);
        await s.getByRole('button', { name: 'Jetzt hochladen' }).waitFor({ timeout: 60000 });
        basis = zahl();
      }
    );
    await schritt('nach dem Veröffentlichen geht nur Geändertes von selbst hoch, auch nach einem Ausfall', async () => {
      await s.getByLabel('Nach dem Veröffentlichen automatisch').check();
      await h.bis(() => s.evaluate(() => plan118.auftrag('serverStand').then(x => x.wert.auto)));
      const vorher = sftp.geschrieben.length,
        aendern = async t2 => {
          await s.locator('#nav').getByRole('button', { name: 'Einsatzpläne' }).click();
          await t.locator('[name=sofort]').fill(t2);
          await t.locator('#b-speichern').click();
          await h.meldung(t, /Veröffentlicht in/);
        };
      const lage = s.locator('#n-online');
      await aendern('Heizung ausschalten');
      await lage.getByText('Online: folgt in Kürze').waitFor();
      await h.bis(() => zahl() === basis + 1, 60000);
      await lage.getByText(/^Online: aktuell, \d\d:\d\d$/).waitFor({ timeout: 60000 });
      await h.bild(s, 'server-lage');
      const neu = sftp.geschrieben.slice(vorher);
      gleich.ok(neu.length <= 5 && neu.every(n => /plaene\/[0-9a-f]{32}\.bin$|paket\.json$/.test(n)), neu.join('\n'));
      // Ausfall: Der Stand bleibt als offen gemerkt
      await h.bis(() =>
        s.evaluate(() => plan118.auftrag('serverStand').then(x => x.wert.offen === false && !Huelle.nebenbei.size))
      );
      const fehler = a.fehler.length;
      sftp.sperren = true;
      await aendern('Heizung und Lüftung ausschalten');
      await s.locator('#meldung').getByText('erlaubt das in diesem Verzeichnis nicht').waitFor({ timeout: 60000 });
      await h.bis(() => s.evaluate(() => plan118.auftrag('serverStand').then(x => x.wert.offen)));
      a.fehler.length = fehler; // gewollt
      await lage.getByText('Online: nicht aktualisiert').waitFor();
      await h.bild(s, 'server-lage-fehlt');
      await lage.click();
      await s.locator('#einstellungen').getByText('erlaubt das in diesem Verzeichnis nicht').waitFor();
      gleich.equal(zahl(), basis + 1);
      sftp.sperren = false;
      await aendern('Heizung, Lüftung und Lift ausschalten');
      await h.bis(() => zahl() === basis + 2, 60000);
      kopieren();
      const [w] = await Promise.all([
        app.waitForEvent('window'),
        app.evaluate(({ BrowserWindow }, u) => {
          const w = new BrowserWindow({
            width: 412,
            height: 900,
            show: false,
            webPreferences: { partition: 'handy', backgroundThrottling: false }
          });
          w.showInactive();
          w.loadURL(u);
        }, `http://127.0.0.1:${server.address().port}/`)
      ]);
      w.setDefaultTimeout(60000);
      await w.getByLabel('Kennwort').fill(kw);
      await w.getByRole('button', { name: 'Öffnen' }).click();
      await w.locator('#liste button').first().click();
      await w.getByText('Heizung, Lüftung und Lift ausschalten').waitFor();
      await w.close();
    });
    await schritt('eine Einsatzinformation geht von selbst hoch und nach dem Löschen wieder weg', async () => {
      const { ei: w } = a,
        ruhig = () =>
          h.bis(() =>
            s.evaluate(() => plan118.auftrag('serverStand').then(x => x.wert.offen === false && !Huelle.nebenbei.size))
          );
      await ruhig();
      const vorher = zahl();
      await s.locator('#nav').getByRole('button', { name: 'Einsatzinformationen' }).click();
      await w.locator('#b-neu').click();
      await w.locator('#suche').fill('Schulstrasse 13');
      await w.locator('#treffer button').first().click();
      const b = await w.locator('#ebene').boundingBox();
      for (const x of [0.45, 0.55]) await s.mouse.click(b.x + b.width * x, b.y + b.height / 2);
      await s.keyboard.press('Enter');
      await h.bis(async () => await w.locator('#f-titel').inputValue());
      await a.eiRahmen().evaluate(() => {
        const tag = n => new Date(Date.now() + n * 864e5).toLocaleDateString('sv');
        Object.assign(d, { ab: tag(0) + 'T07:00', bis: tag(2) + 'T17:00' });
        angefasst();
      });
      await w.locator('#b-pub').click();
      await h.meldung(w, /^Veröffentlicht in Einsatzinformationen/);
      await h.bis(() => zahl() === vorher + 1, 30000);
      await ruhig();
      await w.locator('#b-zurueck').click();
      await w.locator('#tab').getByRole('button', { name: 'Löschen' }).click();
      await w.locator('#f-ja').click();
      await h.bis(() => zahl() === vorher + 2, 30000);
    });
    gleich.deepEqual(
      a.fehler.filter(x => !/Benutzername oder Passwort|anderer Wert/.test(x)),
      []
    );
  } catch (e) {
    await h.bild(s, 'server-fehler');
    throw e;
  } finally {
    server.close();
    await app.close();
    await sftp.ende();
  }
};
