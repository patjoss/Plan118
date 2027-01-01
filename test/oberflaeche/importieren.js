'use strict';
// Vorlage herunterladen, ausfüllen wie eine KI, importieren: für alle vier Planarten
const gleich = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  h = require('./start');
const BILD =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==';
module.exports = async schritt => {
  const o = h.ordner('im'),
    arbeit = path.join(o, 'Arbeitsordner'),
    lies = n => JSON.parse(fs.readFileSync(path.join(arbeit, n), 'utf8')),
    a = await h.start({ ordner: [o] }),
    { s, t, f, k, ei: w } = a;
  const auf = async (name, r) => {
      await s.locator('#nav').getByRole('button', { name, exact: true }).click();
      await h.mehr(r, 'b-import');
      // Beim Einsatzkonzept kommt zuerst das Fenster für Word und PDF
      if (r === k) await k.getByRole('button', { name: 'Mit KI oder aus Sicherung' }).click();
      await r.locator('.importfenster[open]').waitFor();
    },
    // Die Vorlage so, wie sie im Download liegt
    holen = async (r, pfad) => {
      const rahmen = s.frames().find(x => x.url().includes(`/${pfad}/`));
      await rahmen.evaluate(() => {
        window.urAlt ??= URL.createObjectURL;
        URL.createObjectURL = b => ((window.geladen = b), window.urAlt.call(URL, b));
        HTMLAnchorElement.prototype.click = () => {};
      });
      await r.locator('.importfenster[open]').getByRole('button', { name: 'Vorlage herunterladen' }).click();
      return JSON.parse(await rahmen.evaluate(() => window.geladen.text()));
    },
    geben = async (r, inhalt) => {
      const [wahl] = await Promise.all([
        s.waitForEvent('filechooser'),
        r.locator('.importfenster[open]').getByRole('button', { name: 'Ausgefüllte Vorlage wählen' }).click()
      ]);
      await wahl.setFiles({
        name: 'fertig.json',
        mimeType: 'application/json',
        buffer: Buffer.from(typeof inhalt === 'string' ? inhalt : JSON.stringify(inhalt))
      });
    },
    anlegen = r => r.locator('.importfenster[open]').getByRole('button', { name: 'Als Entwurf anlegen' }).click();
  try {
    await h.einrichten(a);
    let ek;
    await schritt('Einsatzkonzept: Vorlage nennt Kürzel, aber keine Telefonnummern', async () => {
      await auf('Einsatzkonzepte', k);
      await h.bild(s, 'im-fenster');
      ek = await holen(k, 'einsatzkonzept');
      gleich.equal(ek.plan118, 'einsatzkonzept');
      gleich.equal(ek.auswahl.kontakte.REGA, 'Rega');
      gleich.doesNotMatch(JSON.stringify(ek), /1414/);
      gleich.ok(ek.anleitung.length > 8);
    });
    await schritt('Einsatzkonzept: falsche Dateien ändern nichts', async () => {
      await geben(k, 'kein JSON');
      await h.meldung(k, /lässt sich nicht lesen/);
      await geben(k, { ...ek, plan118: 'einsatzplan' });
      await h.meldung(k, /Vorlage für «Einsatzplan»/);
      gleich.deepEqual(fs.existsSync(path.join(arbeit, 'einsatzkonzepte', 'EK-01.json')), false);
    });
    await schritt(
      'Einsatzkonzept: alle Bausteine, Karte und Bild kommen an, Falsches steht als Hinweis da',
      async () => {
        const plan = structuredClone(ek.plan);
        Object.assign(plan, { titel: 'Pumpwerk <b>Dorfbach</b>', untertitel: 'Musterdorf', freigabe: { name: 'X' } });
        Object.assign(plan.seite1, {
          kennzahlen: [{ titel: 'Pumpen', wert: 2 }],
          kontakt: '{REGA}',
          funk: ['F-ELZ', 'KANAL9'],
          karte: { mitte: [2672000, 1251000], breite: 600, zeichen: [{ typ: 'eingang', ort: [2672010, 1251010] }] }
        });
        plan.seite1.abschnitte[0].text = ['Strom ausschalten', 'Über {F-ELZ} melden', '{GIBTSNICHT}'];
        plan.bausteine = ek.beispiele.map(b => structuredClone(b));
        plan.bausteine.find(b => b.baustein === 'Bilder').bilder = [
          { bild: BILD, text: 'Schieber' },
          { bild: 'https://example.org/a.jpg', text: 'Fremd' }
        ];
        await geben(k, { ...ek, plan });
        const d = k.locator('.importfenster[open]');
        await d.getByText('Pumpwerk <b>Dorfbach</b>').waitFor();
        // Dieselbe Antwort als Text eingefügt, mit Sätzen darum herum
        await d.getByRole('button', { name: 'Andere Datei' }).click();
        await a.app.evaluate(
          ({ clipboard }, t) => clipboard.writeText(t),
          'Hier ist die Vorlage {fertig}:\n\n```json\n' +
            JSON.stringify({ ...ek, plan }, null, 2) +
            '\n```\n\nEs fehlt: Gas.'
        );
        await d.getByText('mit Ctrl+V einfügen').waitFor();
        await s.keyboard.press('Control+v');
        await d.getByText('Pumpwerk <b>Dorfbach</b>').waitFor();
        for (const x of [/«freigabe» gibt es nicht/, /Kürzel «KANAL9»/, /Kürzel \{GIBTSNICHT\}/, /ein Bild fehlt/])
          await d.getByText(x).waitFor();
        gleich.equal(await d.locator('.import-hinweise li').count(), 4);
        await h.bild(s, 'im-hinweise');
        gleich.equal(fs.existsSync(path.join(arbeit, 'einsatzkonzepte', 'EK-01.json')), false);
        await anlegen(k);
        await h.meldung(k, /EK-01 ist als Entwurf angelegt/);
        await h.bis(() => Object.keys(lies('einsatzkonzepte/EK-01.json').bilder || {}).length === 4);
        const e = lies('einsatzkonzepte/EK-01.json');
        gleich.deepEqual(
          e.bausteine.map(b => b.typ),
          ['blatt', 'blatt', 'tabelle', 'bilder', 'karte']
        );
        gleich.equal(e.freigabe, null);
        gleich.deepEqual(e.seite1.funk, ['F-ELZ']);
        gleich.equal(e.seite1.kontakt, 'REGA');
        gleich.deepEqual(e.seite1.kennzahlen, [{ t: 'Pumpen', w: '2' }]);
        gleich.equal(e.seite1.karte.el[0].typ, 'eingang');
        gleich.equal(e.bausteine[2].spalten[2].box, true);
        gleich.equal(e.bausteine[3].bilder.length, 1);
        gleich.ok(!('roh' in e.bausteine[3]));
        await h.bild(s, 'im-konzept');
        await k.locator('#b-pdf').click();
        await k.locator('#d-vor[open] #vor[src^="blob:"]').waitFor();
        await k.locator('#b-vzu').click();
      }
    );
    await schritt('Einsatzkonzept: eine Sicherung geht durch dasselbe Fenster und überschreibt nichts', async () => {
      const e = lies('einsatzkonzepte/EK-01.json');
      await k.locator('#b-zurueck').click();
      await h.mehr(k, 'b-import');
      await k.getByRole('button', { name: 'Mit KI oder aus Sicherung' }).click();
      await geben(k, e);
      await h.meldung(k, /EK-01 ist schon vorhanden/);
      await geben(k, { ...e, nr: 'EK-07' });
      await k
        .locator('#titel')
        .getByText(/^EK-07/)
        .waitFor();
      await k.locator('#b-zurueck').click();
    });
    await schritt('Einsatzplan: Angaben, Adresse und Nummer, Unbekanntes wird nie zu «Nein»', async () => {
      await auf('Einsatzpläne', t);
      const v = await holen(t, 'einsatzplan');
      Object.assign(v.plan, {
        name: 'Schulhaus',
        strasse: 'Schulstrasse 13',
        ort: '8953 Dietikon',
        bma: 'Ja',
        alarmnet: '1234',
        sofort: ['BMZ bedienen', 'Lift ausschalten'],
        abstrom: ['Hauptschalter im UG', 'PV beim Wechselrichter'],
        kontakte: [{ funktion: 'Hauswart', name: 'M. Muster', telefon: '0440001122' }],
        zeichen: [
          { typ: 'schluessel', ort: [2672010, 1251020] },
          { typ: 'strom', ort: [8.4, 47.4] }
        ]
      });
      await geben(t, v);
      const d = t.locator('.importfenster[open]');
      await d.getByText('Erdgas im Gebäude: steht nicht im Dokument, eingesetzt ist «unbekannt»').waitFor();
      await d.getByText(/keine Lage in LV95/).waitFor();
      await anlegen(t);
      await t.locator('#nr-stand').getByText('Reserviert').waitFor();
      await h.gespeichert(t);
      const datei = () => lies('daten/EP_8953-0001.json');
      await h.bis(
        () => fs.existsSync(path.join(arbeit, 'daten', 'EP_8953-0001.json')) && datei().karte?.symbole.length === 2
      );
      const p = datei();
      gleich.equal(p.name, 'Schulhaus');
      gleich.equal(p.sofort, 'BMZ bedienen\nLift ausschalten');
      gleich.equal(p.erdgas, 'unbekannt');
      gleich.equal(p.schluesselrohr, 'Nein');
      gleich.match(p.offen, /bitte klären: .*Erdgas.*Schlüsselrohr/);
      gleich.equal(await t.locator('[name=abstrom]').inputValue(), 'Hauptschalter im UG\nPV beim Wechselrichter');
      gleich.equal(p.kontakte[0].telefon, '+41 44 000 11 22');
      gleich.ok(p.bausteine.includes('abschaltungen'));
      gleich.deepEqual(p.karte.symbole.map(x => x.typ).sort(), ['objekt', 'schluessel']);
      gleich.equal(p.veroeffentlicht, undefined);
      await h.bild(s, 'im-einsatzplan');
    });
    await schritt('Feuerwehrplan: der genannte Einsatzplan ist schon gewählt, Gezeichnetes kommt mit', async () => {
      await auf('Feuerwehrpläne', f);
      const v = await holen(f, 'feuerwehrplan'),
        // Die Beispiele neben das Schulhaus rücken, sonst liegen sie nicht auf dem Blatt
        hin = x =>
          Array.isArray(x) && typeof x[0] === 'number'
            ? [x[0] + 670, x[1] - 60]
            : x && typeof x === 'object'
              ? Array.isArray(x)
                ? x.map(hin)
                : Object.fromEntries(Object.entries(x).map(([k, w]) => [k, hin(w)]))
              : x,
        { zeichen, linien, flaechen, texte } = hin(v.beispiele);
      Object.assign(v.plan, {
        einsatzplan: 'EP-8953-0001',
        funk: [{ name: 'Feuerwehr', kanal: '6' }],
        abschnitte: [
          { name: 'Abschnitt Nord', funk: 'Feuerwehr' },
          { name: 'Abschnitt Süd', funk: 'Fremd' }
        ],
        blaetter: [{ titel: 'Übersicht' }, { titel: 'Nord', abschnitte: ['Abschnitt Nord'] }],
        zeichen,
        linien,
        flaechen,
        texte
      });
      await geben(f, v);
      await f
        .locator('.importfenster[open]')
        .getByText(/«Fremd» ist nicht aufgeführt/)
        .waitFor();
      await anlegen(f);
      await f.locator('#ep-liste button[aria-pressed=true]').waitFor();
      await f.locator('#n-sym').uncheck();
      await f.locator('#n-ok').click();
      await h.gespeichert(f);
      const p = lies('feuerwehrplaene/FP_8953-0001.json'),
        nord = p.abschnitte.find(x => x.name === 'Abschnitt Nord');
      gleich.deepEqual(
        p.elemente.map(e => e.art),
        ['sym', 'linie', 'flaeche', 'text']
      );
      gleich.equal(p.elemente[0].abschnitt, nord.id);
      gleich.equal(nord.funk, p.funk[0].id);
      gleich.deepEqual(
        p.blaetter.map(b => [b.titel, b.abschnitte]),
        [
          ['Übersicht', null],
          ['Nord', [nord.id]]
        ]
      );
      await h.bild(s, 'im-feuerwehrplan');
    });
    await schritt('Einsatzinformation: Zeitraum, Durchfahrt und Formen', async () => {
      await auf('Einsatzinformationen', w);
      const v = await holen(w, 'einsatzinfo');
      Object.assign(v.plan, {
        titel: 'Schulstrasse gesperrt',
        ab: '2027-01-11T07:00',
        bis: '2027-01-12',
        durchfahrt: 'eng',
        ort: 'Schulstrasse, 8953 Dietikon',
        formen: v.beispiele.formen,
        zeichen: v.beispiele.zeichen
      });
      await geben(w, v);
      await w
        .locator('.importfenster[open]')
        .getByText(/kein Zeitpunkt/)
        .waitFor();
      await anlegen(w);
      await h.gespeichert(w);
      const n = fs.readdirSync(path.join(arbeit, 'einsatzinfo')).find(x => /^EI_/.test(x)),
        e = lies('einsatzinfo/' + n);
      gleich.equal(e.titel, 'Schulstrasse gesperrt');
      gleich.equal(e.durchfahrt, 'eng');
      gleich.equal(e.ab, '2027-01-11T07:00');
      gleich.equal(e.bis, '');
      gleich.deepEqual(
        e.formen.map(x => x.typ),
        ['strecke', 'zeichen']
      );
      await h.bild(s, 'im-einsatzinfo');
    });
    gleich.deepEqual(
      a.fehler.filter(x => !/lässt sich nicht lesen|Vorlage für|schon vorhanden|Gebäuderegister/i.test(x)),
      []
    );
  } catch (e) {
    await h.bild(s, 'fehler-im');
    console.log(a.fehler.slice(0, 8));
    throw e;
  } finally {
    await a.app.close();
  }
};
