'use strict';
// Ohne Lizenz steht auf jeder Seite ein Hinweis, mit Lizenz nirgends. Eingetragen wird der Schlüssel einmal für alle.
const gleich = require('node:assert/strict'),
  crypto = require('node:crypto'),
  fs = require('node:fs'),
  path = require('node:path'),
  h = require('./start');
const { privateKey, publicKey } = crypto.generateKeyPairSync('ed25519'),
  OEFFENTLICH = publicKey.export({ type: 'spki', format: 'der' }).toString('base64'),
  HINWEIS = 'Erstellt mit Plan118 · plan118.ch',
  inTagen = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10),
  schluessel = (tage, name = 'Feuerwehr Musterwil', nr = '2027-001') => {
    const d = Buffer.from(JSON.stringify({ nr, name, bis: inTagen(tage) }));
    return `P118-${d.toString('base64url')}.${crypto.sign(null, d, privateKey).toString('base64url')}`;
  };
module.exports = async schritt => {
  const o = h.ordner('liz'),
    daten = h.ordner('liz-daten'),
    arbeit = path.join(o, 'Arbeitsordner'),
    datei = path.join(arbeit, 'einstellungen.json'),
    einst = () => JSON.parse(fs.readFileSync(datei, 'utf8')),
    lege = (ordner, name, d) => {
      fs.mkdirSync(path.join(arbeit, ordner), { recursive: true });
      fs.writeFileSync(path.join(arbeit, ordner, name + '.json'), JSON.stringify(d));
    },
    neuStarten = () => h.start({ ordner: [o], daten, lizenz: OEFFENTLICH }),
    bereit = s => s.getByRole('heading', { name: 'Zuletzt bearbeitet' }).waitFor();
  // Was absichtlich falsch eingetragen wurde, meldet Plan118 auch in der Konsole
  const ohneFehler = () =>
    gleich.deepEqual(
      a.fehler.filter(f => !/Lizenzschlüssel|Dieser Schlüssel (ist am|gilt nur)|bisherige Schlüssel gilt/.test(f)),
      []
    );
  let a = await neuStarten();
  try {
    await h.einrichten(a);
    await h.neuerPlan(a, 'Schulhaus');
    await h.gespeichert(a.t);
    await a.app.close();
    lege('feuerwehrplaene', 'FP_8953-01', {
      nr: '8953-01',
      name: 'Werkhof',
      strasse: 'Schulstrasse 1',
      ort: '8953 Dietikon',
      datum: '2026-10-05',
      revision: 1,
      blaetter: [{ id: 'b', titel: 'Übersicht', karte: { lon: 8.4, lat: 47.4, zoom: 17, basis: 'av' } }],
      karte: { lon: 8.4, lat: 47.4, zoom: 17, basis: 'av' },
      elemente: [],
      funk: [],
      abschnitte: [],
      freigabe: null
    });
    a = await neuStarten();
    await bereit(a.s);

    // Alle PDF, die ein Werkzeug zeichnet, als Text pro Seite
    const ausgaben = async fall => {
      const { s } = a,
        [ep] = fs.readdirSync(path.join(arbeit, 'daten')).filter(n => /^EP_.*json$/.test(n)),
        holen = (r, f, x) =>
          r.evaluate(
            async ([f, x]) => {
              const b = await new Function('x', `return (async () => ${f})()`)(x),
                u = new Uint8Array(await b.arrayBuffer());
              let t = '';
              for (const c of u) t += String.fromCharCode(c);
              return btoa(t);
            },
            [f, x]
          ),
        lies = n => JSON.parse(fs.readFileSync(path.join(arbeit, n), 'utf8')),
        [ei, wk] = [a.eiRahmen, a.wkRahmen],
        l = {};
      for (const [name, werkzeug, r, f, x] of [
        ['ep', 'Einsatzpläne', a.rahmen, 'pdfErstellen(x).then(r => r.blob)', lies('daten/' + ep)],
        ['fp', 'Feuerwehrpläne', a.fpRahmen, 'pdfErstellen().then(r => r.blob)'],
        ...['A3', 'A4', 'A2'].map(format => [
          'wk-' + format,
          'Waldbrandkarten',
          wk,
          'pdfErstellen(x, 1)',
          {
            id: 'k',
            name: 'Musterwald',
            titel: 'Waldbrandkarte',
            massstab: 5000,
            format,
            mitte: [2672000, 1251000],
            basis: 'hell',
            raster: 100
          }
        ]),
        [
          'ei',
          'Einsatzinformationen',
          ei,
          'pdfErstellen(x)',
          {
            id: 'e',
            nr: 'EI-2026-001',
            art: 'sperrung',
            titel: 'Bachweg gesperrt',
            ab: '2026-01-05T07:00',
            bis: '2099-12-18T17:00',
            ort: 'Dietikon',
            durchfahrt: 'zu',
            zufahrt: 'Über Schulstrasse',
            formen: [
              {
                id: 'f',
                typ: 'strecke',
                g: [
                  [2672000, 1251000],
                  [2672070, 1251000]
                ]
              }
            ],
            basis: 'av',
            revision: 1
          }
        ]
      ]) {
        await s.locator('#nav').getByRole('button', { name: werkzeug }).click();
        await h.bis(() => r());
        if (name === 'fp') await s.evaluate(() => Huelle.imWerkzeug('feuerwehrplan', w => w.oeffneNr('8953-01')));
        const pdf = Buffer.from(await holen(r(), f, x), 'base64');
        if (process.env.PLAN118_BILDER)
          fs.writeFileSync(path.join(process.env.PLAN118_BILDER, `liz-${name}-${fall}.pdf`), pdf);
        l[name] = await seiten(pdf);
      }
      return l;
    };
    const seiten = async pdf => {
      const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs'),
        laedt = getDocument({ data: new Uint8Array(pdf), verbosity: 0 }),
        d = await laedt.promise,
        l = [];
      for (let i = 1; i <= d.numPages; i++)
        l.push((await (await d.getPage(i)).getTextContent()).items.map(x => x.str).join(' '));
      await laedt.destroy();
      return l;
    };
    const eintragen = async (s, t) => {
      await s.getByLabel('Lizenzschlüssel').fill(t);
      await s.getByRole('button', { name: 'Eintragen' }).click();
    };

    await schritt('ohne Lizenz: der Hinweis steht genau einmal auf jeder Seite', async () => {
      for (const [name, l] of Object.entries(await ausgaben('ohne')))
        for (const t of l) gleich.equal(t.split(HINWEIS).length, 2, name + ': ' + t);
    });
    await schritt(
      'Schlüssel eintragen: Unsinn und Abgelaufenes werden abgelehnt, ein gültiger gilt sofort',
      async () => {
        const { s } = a;
        await s.locator('#nav').getByRole('button', { name: 'Startseite' }).click();
        await s.getByText('Freie Version von Plan118.').waitFor();
        await h.bild(s, 'liz-start-frei');
        await s.locator('.lizenzzeile').getByRole('button', { name: 'Lizenz' }).click();
        await s.getByText('Alle Funktionen sind frei.').waitFor();
        await h.bild(s, 'liz-einstellung-frei');
        await eintragen(s, 'P118-abc');
        await h.meldung(s, /kein vollständiger Lizenzschlüssel/);
        await eintragen(s, schluessel(-100));
        await h.meldung(s, /abgelaufen/);
        await eintragen(s, schluessel(365, 'Feuerwehr Beispiel'));
        await h.meldung(s, /gilt nur für «Feuerwehr Beispiel»/);
        gleich.equal(einst().lizenz, undefined);
        await eintragen(s, schluessel(365).replace(/(.{60})/g, '$1\n'));
        await s.getByText('Lizenziert für Feuerwehr Musterwil', { exact: true }).waitFor();
        gleich.equal(einst().lizenz, schluessel(365));
        await h.bild(s, 'liz-einstellung-mit');
        await eintragen(s, schluessel(200));
        await h.meldung(s, /Der bisherige Schlüssel gilt länger/);
        gleich.equal(einst().lizenz, schluessel(365));
      }
    );
    await schritt('mit Lizenz: kein Hinweis mehr', async () => {
      for (const [name, l] of Object.entries(await ausgaben('mit')))
        for (const t of l) gleich.ok(!t.includes('Erstellt mit'), name + ': ' + t);
    });
    await schritt('anderer Name der Organisation: der Hinweis kommt zurück, gesperrt ist nichts', async () => {
      const { s } = a,
        umbenennen = async n => {
          await h.einstellung(s, 'Organisation');
          await s.locator('#e-inhalt').getByLabel('Name').first().fill(n);
          await s.locator('#e-inhalt').getByRole('button', { name: 'Speichern' }).first().click();
          await h.bis(() => einst().org.name === n);
        };
      await umbenennen('Feuerwehr Beispiel');
      await h.bis(() => s.evaluate(() => Huelle.lizenz.fremd));
      await s.locator('#nav').getByRole('button', { name: 'Startseite' }).click();
      await s.getByText('Die Lizenz gilt für eine andere Organisation.').waitFor();
      await h.einstellung(s, 'Lizenz');
      await s.getByText('Dieser Schlüssel gilt nur für «Feuerwehr Musterwil»').waitFor();
      await h.bild(s, 'liz-einstellung-fremd');
      for (const t of (await ausgaben('fremd')).ep) gleich.ok(t.includes(HINWEIS));
      await umbenennen('feuerwehr  musterwil');
      await h.bis(() => s.evaluate(() => !Huelle.lizenz.fremd));
      await umbenennen('Feuerwehr Musterwil');
    });
    await schritt('Ablauf: Erinnerung, Nachfrist, danach nur wieder der Hinweis', async () => {
      const mit = async t => {
        ohneFehler();
        await a.app.close();
        fs.writeFileSync(datei, JSON.stringify({ ...einst(), lizenz: t }));
        a = await neuStarten();
        await bereit(a.s);
        return a.s;
      };
      let s = await mit(schluessel(20));
      await s.getByText('Die Lizenz läuft bald ab.').waitFor();
      await s.locator('#laden').waitFor({ state: 'detached' });
      await s.locator('#start .laedt').first().waitFor({ state: 'detached' });
      await h.bild(s, 'liz-start-bald');
      s = await mit(schluessel(-30));
      await s.getByText('Die Lizenz ist abgelaufen.').waitFor();
      await s.getByText('Lizenziert für Feuerwehr Musterwil.').waitFor();
      gleich.equal(await a.s.evaluate(() => Huelle.lizenz.nr), '2027-001');
      s = await mit(schluessel(-61));
      await s.getByText('Freie Version von Plan118.').waitFor();
      gleich.equal(await s.locator('#start .warnung').count(), 0);
      for (const t of (await ausgaben('abgelaufen')).ep) gleich.ok(t.includes(HINWEIS));
      // Ein verfälschter Schlüssel hält nichts auf
      s = await mit('P118-abc.def');
      await s.getByText('Freie Version von Plan118.').waitFor();
      await h.einstellung(s, 'Lizenz');
      await s.getByText('Der eingetragene Schlüssel ist nicht gültig.').waitFor();
      await s.getByRole('button', { name: 'Schlüssel entfernen' }).click();
      await s.getByRole('button', { name: 'Entfernen', exact: true }).click();
      await h.bis(() => !einst().lizenz);
    });
    ohneFehler();
  } finally {
    await a.app.close().catch(() => {});
  }
};
