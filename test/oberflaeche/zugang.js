'use strict';
// Zwei Computer im gleichen Arbeitsordner: Kennwort, Zugang zum Webserver und LAGORIS gelten für beide
const gleich = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  h = require('./start'),
  nachbau = require('../sftp-nachbau');
module.exports = async schritt => {
  const o = h.ordner('zugang'),
    datei = path.join(o, 'Arbeitsordner', 'einstellungen.json'),
    lies = () => JSON.parse(fs.readFileSync(datei, 'utf8')).online || {},
    setze = f => {
      const e = JSON.parse(fs.readFileSync(datei, 'utf8'));
      f((e.online ??= {}));
      fs.writeFileSync(datei, JSON.stringify(e));
    },
    kw = 'Tanne-Brücke-Igel-Segel-Mond-42',
    kw2 = 'Lerche-Brunnen-Kessel-Ofen-73',
    sftp = await nachbau(),
    paket = () => JSON.parse(String(sftp.dateien.get('plaene-seite/paket.json'))),
    zahl = () => sftp.geschrieben.filter(n => n.endsWith('paket.json')).length,
    a = await h.start({ ordner: [o] });
  const org1 = 'Gondel-Hafer-Zelt-Marder-Quelle-31',
    org2 = 'Ulme-Pinsel-Hecht-Kamin-Rakete-58',
    datenC = h.ordner('zugang-c');
  let b, c;
  const online = async ({ s }) => {
      await s.locator('#nav').getByRole('button', { name: 'Startseite' }).click();
      await h.einstellung(s, 'Online');
    },
    feld = ({ s }) => s.getByLabel('Kennwort für die Online-Pläne'),
    hoch = ({ s }) => s.getByRole('button', { name: 'Jetzt hochladen' }),
    ergebnis = ({ s }, t) => s.locator('#einstellungen').getByText(t).waitFor({ timeout: 60000 }),
    lagoris = ({ s }) => s.getByText('LAGORIS ist eingerichtet').waitFor();
  let pw;
  try {
    await schritt('bei der ersten Einrichtung wird ein Kennwort festgelegt', async () => {
      await h.einrichten(a, { schutz: true });
      gleich.ok(JSON.parse(fs.readFileSync(datei, 'utf8')).schutz.probe);
      // Die nächsten Schritte beginnen wie eine Feuerwehr von früher ohne Kennwort
      const e = JSON.parse(fs.readFileSync(datei, 'utf8'));
      delete e.schutz;
      fs.writeFileSync(datei, JSON.stringify(e));
    });
    await schritt('was von früher nur hier liegt, geht mit einem Klick an alle', async () => {
      await h.neuerPlan(a, 'Schulhaus Muster');
      await a.t.locator('#b-speichern').click();
      await h.meldung(a.t, /Veröffentlicht in/);
      // So lag es bis 1.1: nur auf dem Computer
      await a.s.evaluate(
        async ([port, name, kennwort, kw]) => {
          const ruf = async (...x) => {
              const r = await plan118.auftrag(...x);
              if (r.fehler) throw new Error(r.fehler.text);
              return r.wert;
            },
            z = {
              art: 'sftp',
              host: '127.0.0.1',
              port,
              name,
              kennwort,
              ordner: 'plaene-seite',
              seite: 'https://127.0.0.1:1/plaene'
            },
            { abdruck } = await ruf('serverSetzen', z);
          await ruf('serverSetzen', { ...z, abdruck });
          await ruf('geheimSetzen', 'online', { kennwort: kw });
        },
        [sftp.port, sftp.name, sftp.kennwort, kw]
      );
      await online(a);
      gleich.equal(await feld(a).inputValue(), kw);
      gleich.ok(!lies().kennwort && !lies().server);
      await h.bild(a.s, 'zugang-uebernehmen');
      await a.s.getByRole('button', { name: 'Für alle übernehmen' }).click();
      await a.s.locator('#meldung').getByText('gelten jetzt für alle').waitFor();
      gleich.equal(lies().kennwort, kw);
      gleich.equal(lies().server.kennwort, sftp.kennwort);
      gleich.equal((await a.s.evaluate(() => plan118.auftrag('geheimLesen', 'online'))).wert, null);
      gleich.ok(await a.s.getByRole('button', { name: 'Für alle übernehmen' }).isHidden());
      await hoch(a).click();
      await ergebnis(a, 'Die Online-Seite ist aktualisiert.');
      await h.bis(() => lies().hochgeladen);
      await a.s.getByRole('button', { name: 'LAGORIS einrichten' }).click();
      await a.s.getByRole('button', { name: 'Passwort erstellen', exact: true }).click();
      pw = await a.s.getByLabel('Passwort für LAGORIS').inputValue();
      gleich.equal(lies().lagorisPasswort, pw);
      await a.s.getByRole('button', { name: 'Ist eingetragen' }).click();
      await h.bis(() => zahl() === 2, 60000);
      await hoch(a).waitFor({ timeout: 60000 });
      for (const [n, x] of sftp.dateien)
        for (const g of [kw, sftp.kennwort, pw]) gleich.ok(!x?.includes(g), `${n} enthält ${g}`);
    });
    await schritt('ein zweiter Computer kennt alles und lädt mit demselben Kennwort hoch', async () => {
      b = await h.start({ ordner: [o] });
      await h.mitmachen(b, 'Beat');
      await online(b);
      gleich.equal(await feld(b).inputValue(), kw);
      await b.s.getByText('Verbunden mit 127.0.0.1 als web').waitFor();
      await lagoris(b);
      await h.bild(b.s, 'zugang-zweiter');
      const { kennung } = paket();
      await hoch(b).click();
      await ergebnis(b, /Online ist schon alles aktuell|Die Online-Seite ist aktualisiert/);
      gleich.equal(paket().kennung, kennung);
    });
    await schritt('ein neues Kennwort vom zweiten gilt auch am ersten, auch fürs automatische Hochladen', async () => {
      // Die Seite am ersten Computer ist noch offen und zeigt das alte
      const alt = paket().kennung;
      await feld(b).fill(kw2);
      await hoch(b).click();
      await h.bis(() => paket().kennung !== alt && lies().kennwort === kw2, 60000);
      await hoch(b).waitFor({ timeout: 60000 });
      const { kennung } = paket();
      gleich.equal(await feld(a).inputValue(), kw);
      await hoch(a).click();
      await ergebnis(a, /Online ist schon alles aktuell|Die Online-Seite ist aktualisiert/);
      await hoch(a).waitFor({ timeout: 60000 });
      gleich.equal(paket().kennung, kennung);
      gleich.equal(lies().kennwort, kw2);
      await online(a);
      gleich.equal(await feld(a).inputValue(), kw2);
      // LAGORIS behält sein Passwort
      await lagoris(a);
      gleich.equal(lies().lagorisPasswort, pw);
      await a.s.getByLabel('Nach dem Veröffentlichen automatisch').check();
      await h.bis(() => a.s.evaluate(() => plan118.auftrag('serverStand').then(x => x.wert.auto)));
      const n = zahl();
      await a.s.locator('#nav').getByRole('button', { name: 'Einsatzpläne' }).click();
      await a.t.locator('[name=sofort]').fill('Heizung ausschalten');
      await a.t.locator('#b-speichern').click();
      await h.meldung(a.t, /Veröffentlicht in/);
      await h.bis(() => zahl() === n + 1, 60000);
      gleich.equal(paket().kennung, kennung);
    });
    await schritt('automatisch hochladen gilt für alle, auch wenn ein anderer Computer dazwischenkommt', async () => {
      gleich.equal(lies().auto, true);
      // Am zweiten Computer hat niemand etwas eingeschaltet
      await h.neuerPlan(b, 'Turnhalle Muster');
      let n = zahl();
      await b.t.locator('#b-speichern').click();
      await h.meldung(b.t, /Veröffentlicht in/);
      await h.bis(() => zahl() === n + 1, 60000);
      await b.s
        .locator('#n-online')
        .getByText(/^Online: aktuell/)
        .waitFor({ timeout: 60000 });
      // Während er hochlädt, ändert sich paket.json auf dem Webserver
      n = zahl();
      await b.app.evaluate(({ ipcMain }) => {
        const m = ipcMain._invokeHandlers,
          echt = m.get('auftrag');
        m.set('auftrag', async (...x) => {
          if (x[1] === 'hochladenFertig') {
            m.set('auftrag', echt);
            await new Promise(r => (globalThis.weiter = r));
          }
          return echt(...x);
        });
      });
      await b.t.locator('[name=sofort]').fill('Gas abstellen');
      await b.t.locator('#b-speichern').click();
      await h.meldung(b.t, /Veröffentlicht in/);
      await h.bis(() => b.app.evaluate(() => !!globalThis.weiter), 60000);
      sftp.dateien.set('plaene-seite/paket.json', Buffer.from(JSON.stringify({ ...paket(), inhalt: 'anders' })));
      await b.app.evaluate(() => globalThis.weiter());
      await h.bis(() => zahl() === n + 1 && paket().inhalt !== 'anders', 60000);
      await b.s
        .locator('#n-online')
        .getByText(/^Online: aktuell/)
        .waitFor({ timeout: 60000 });
      // Ausschalten gilt auch für alle
      await online(b);
      const schalter = x => x.s.getByLabel('Nach dem Veröffentlichen automatisch');
      await schalter(b).uncheck();
      await h.bis(() => lies().auto === false);
      await online(a);
      gleich.equal(await schalter(a).isChecked(), false);
    });
    await schritt(
      'Kennwort der Organisation: Zugangsdaten verschlüsselt, der dritte Computer wird danach gefragt',
      async () => {
        const text = () => fs.readFileSync(datei, 'utf8'),
          geheimes = [kw2, sftp.kennwort, org1, org2, pw],
          { kennung } = paket();
        await a.s.locator('#nav').getByRole('button', { name: 'Startseite' }).click();
        await h.einstellung(a.s, 'Kennwort der Organisation');
        const neu = a.s.locator('#e-inhalt').getByRole('textbox');
        gleich.match(await neu.inputValue(), /^(\p{L}+-){6}\d\d$/u);
        await h.bild(a.s, 'zugang-setzen');
        await neu.fill(kw2);
        await a.s.getByRole('button', { name: 'Kennwort setzen' }).click();
        await a.s.locator('#meldung').getByText('Das ist das Kennwort der Online-Seite').waitFor();
        gleich.ok(text().includes(kw2) && !JSON.parse(text()).schutz);
        await neu.fill(org1);
        await a.s.getByRole('button', { name: 'Kennwort setzen' }).click();
        await a.s.getByRole('button', { name: 'Kennwort ändern' }).waitFor();
        for (const g of geheimes) gleich.ok(!text().includes(g), g);
        // Am gleichen Computer geht alles weiter
        await online(a);
        gleich.equal(await feld(a).inputValue(), kw2);
        // Einrichten an einem weiteren Computer: erst mit dem Kennwort geht es weiter
        c = await h.start({ ordner: [o], daten: datenC, schluesselbund: true });
        await c.s.getByRole('button', { name: 'Nein, meine Feuerwehr' }).click();
        await c.s.getByRole('button', { name: 'Ordner Netzlaufwerk' }).click();
        await c.s.getByRole('button', { name: 'Ordner wählen' }).click();
        await c.s.getByRole('button', { name: 'Weiter' }).click();
        const frage = c.s.getByLabel('Kennwort der Organisation');
        await frage.fill('falsch');
        await c.s.getByRole('button', { name: 'Weiter' }).click();
        await c.s.getByText('Das Kennwort stimmt nicht.').waitFor();
        await h.bild(c.s, 'zugang-einrichten');
        await frage.fill(org1);
        await c.s.getByRole('button', { name: 'Weiter' }).click();
        await c.s.getByLabel('Dein Name').fill('Carla');
        await c.s.getByRole('button', { name: 'Plan118 öffnen' }).click();
        await c.s.getByRole('heading', { name: 'Zuletzt bearbeitet' }).waitFor();
        await online(c);
        gleich.equal(await feld(c).inputValue(), kw2);
        await lagoris(c);
        await hoch(c).click();
        await ergebnis(c, /Online ist schon alles aktuell|Die Online-Seite ist aktualisiert/);
        gleich.equal(paket().kennung, kennung);
        for (const g of geheimes) gleich.ok(!text().includes(g), g);
        await hoch(c).waitFor({ timeout: 60000 });
        await c.app.close();
        // Derselbe Computer fragt beim nächsten Start nicht mehr
        c = await h.start({ daten: datenC, schluesselbund: true });
        await c.s.getByRole('heading', { name: 'Zuletzt bearbeitet' }).waitFor();
        await c.app.close();
      }
    );
    await schritt(
      'ein neues Kennwort der Organisation fragt die anderen, zurücksetzen verliert keine Pläne',
      async () => {
        await a.s.locator('#nav').getByRole('button', { name: 'Startseite' }).click();
        await h.einstellung(a.s, 'Kennwort der Organisation');
        await a.s
          .locator('#e-inhalt')
          .getByLabel(/^Neues Kennwort/)
          .fill(org2);
        // Ohne das bisherige geht es nicht, auch nicht an einem Computer, der es kennt
        const unveraendert = fs.readFileSync(datei, 'utf8'),
          aendern = a.s.getByRole('button', { name: 'Kennwort ändern' }),
          bisher = a.s.getByLabel('Bisheriges Kennwort');
        await aendern.click();
        await a.s.locator('#meldung').getByText('Bitte zuerst das bisherige Kennwort').waitFor();
        await bisher.fill('falsch');
        await aendern.click();
        await a.s.locator('#meldung').getByText('Das bisherige Kennwort stimmt nicht.').waitFor();
        gleich.equal(fs.readFileSync(datei, 'utf8'), unveraendert);
        await h.bild(a.s, 'zugang-aendern');
        await bisher.fill(org1);
        await aendern.click();
        await a.s.locator('#meldung').getByText('Das Kennwort der Organisation ist geändert.').waitFor();
        const vorher = fs.readFileSync(datei, 'utf8');
        gleich.notEqual(vorher, unveraendert);
        c = await h.start({ daten: datenC, schluesselbund: true });
        const d = c.s.locator('dialog');
        await d.getByLabel('Kennwort der Organisation').waitFor();
        gleich.ok(await c.s.locator('#programm').isHidden());
        await h.bild(c.s, 'zugang-start');
        // Vergessen: erst mit dem Namen der Organisation
        await d.getByText('Kennwort vergessen?').click();
        await h.bild(c.s, 'zugang-vergessen');
        await d.getByRole('button', { name: 'Für alle zurücksetzen' }).click();
        await c.s.locator('#meldung').getByText('Bitte zuerst den Namen').waitFor();
        gleich.equal(fs.readFileSync(datei, 'utf8'), vorher);
        await d.getByLabel('Zur Bestätigung').fill('Feuerwehr Musterwil');
        await d.getByRole('button', { name: 'Für alle zurücksetzen' }).click();
        await c.s.getByRole('heading', { name: 'Zuletzt bearbeitet' }).waitFor();
        const danach = JSON.parse(fs.readFileSync(datei, 'utf8'));
        gleich.notEqual(danach.schutz.salz, JSON.parse(vorher).schutz.salz);
        gleich.ok(!lies().geheim && lies().salz);
        gleich.deepEqual({ ...danach, schutz: 0, online: 0 }, { ...JSON.parse(vorher), schutz: 0, online: 0 });
        c.fehler.splice(0, Infinity, ...c.fehler.filter(x => !/Bitte zuerst den Namen/.test(x))); // gewollt
        gleich.deepEqual(c.fehler, []);
        await c.app.close();
        // Zurück zum Stand vorher, dann gibt der zweite Computer das neue Kennwort ein, entfernt es, und alles steht wieder lesbar da
        fs.writeFileSync(datei, vorher);
        await b.s.locator('#nav').getByRole('button', { name: 'Startseite' }).click();
        await b.s.locator('#nav').getByRole('button', { name: 'Einstellungen' }).click();
        await b.s.locator('#e-inhalt').getByRole('button', { name: 'Online', exact: true }).click();
        await b.s.locator('dialog').getByLabel('Kennwort der Organisation').fill(org2);
        await b.s.locator('dialog').getByRole('button', { name: 'Weiter' }).click();
        await b.s.getByText('Verbunden mit 127.0.0.1 als web').waitFor();
        gleich.equal(await feld(b).inputValue(), kw2);
        await h.einstellung(b.s, 'Kennwort der Organisation');
        await b.s.getByLabel('Bisheriges Kennwort').fill(org2);
        await b.s.getByRole('button', { name: 'Kennwort entfernen' }).click();
        await b.s.locator('dialog').getByRole('button', { name: 'Entfernen' }).click();
        await h.bis(
          () => lies().kennwort === kw2 && lies().lagorisPasswort === pw && lies().server.kennwort === sftp.kennwort
        );
        a.fehler.splice(
          0,
          Infinity,
          ...a.fehler.filter(x => !/Das ist das Kennwort der Online-Seite|bisherige Kennwort/.test(x))
        ); // gewollt
      }
    );
    await schritt('ist das Kennwort nicht bekannt, ersetzt es niemand aus Versehen', async () => {
      const { kennung } = paket();
      setze(x => delete x.kennwort);
      await online(b);
      gleich.equal(await feld(b).inputValue(), '');
      await hoch(b).click();
      await b.s.locator('#meldung').getByText('Bitte das Kennwort der Online-Seite eintragen.').waitFor();
      await feld(b).fill(kw);
      await hoch(b).click();
      await b.s.getByText('Kennwort der Online-Seite ersetzen?').waitFor({ timeout: 60000 });
      await h.bild(b.s, 'zugang-ersetzen');
      await b.s.locator('dialog').getByRole('button', { name: 'Abbrechen' }).click();
      await ergebnis(b, 'Abgebrochen. Online gilt weiter der bisherige Stand.');
      gleich.equal(paket().kennung, kennung);
      gleich.ok(!lies().kennwort);
      await feld(b).fill(kw2);
      await hoch(b).click();
      await h.bis(() => lies().kennwort === kw2, 60000);
      gleich.equal(paket().kennung, kennung);
      await hoch(b).waitFor({ timeout: 60000 });
      b.fehler.splice(0, Infinity, ...b.fehler.filter(x => !/Bitte das Kennwort/.test(x))); // gewollt
    });
    await schritt('getrennt wird für alle', async () => {
      await b.s.getByRole('button', { name: 'Trennen', exact: true }).click();
      await b.s.locator('dialog').getByRole('button', { name: 'Trennen', exact: true }).click();
      await b.s.getByRole('button', { name: 'Webserver verbinden' }).waitFor();
      gleich.ok(!lies().server && lies().kennwort === kw2);
      await online(a);
      await a.s.getByRole('button', { name: 'Webserver verbinden' }).waitFor();
      gleich.equal((await a.s.evaluate(() => plan118.auftrag('serverStand'))).wert, null);
    });
    gleich.deepEqual([...a.fehler, ...b.fehler], []);
  } catch (e) {
    await h.bild(a.s, 'zugang-fehler-a');
    if (b) await h.bild(b.s, 'zugang-fehler-b');
    if (c) await h.bild(c.s, 'zugang-fehler-c');
    throw e;
  } finally {
    await a.app.close();
    await b?.app.close();
    await c?.app.close().catch(() => {});
    await sftp.ende();
  }
};
