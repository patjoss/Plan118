'use strict';
// Einsatzkonzept aus der Vorlage, Stammdaten, Karte, veröffentlichen, neue Version, verwerfen
const gleich = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  { PDFDocument } = require('pdf-lib'),
  h = require('./start');
module.exports = async schritt => {
  const o = h.ordner('ek'),
    arbeit = path.join(o, 'Arbeitsordner'),
    ek = path.join(arbeit, 'einsatzkonzepte'),
    lies = n => JSON.parse(fs.readFileSync(path.join(ek, n), 'utf8')),
    a = await h.start({ ordner: [o] }),
    { s, k } = a;
  const gespeichert = () =>
      k
        .locator('#gespeichert')
        .getByText(/^Gespeichert um/)
        .waitFor(),
    pdf = path.join(o, 'Veröffentlicht', 'Einsatzkonzepte', 'EK-01_Oelsperre_Dorfbach.pdf');
  const karte = n =>
      k.locator('#f-form .fk > header').filter({ has: k.getByRole('heading', { name: n, exact: true }) }),
    wort = 'EK-01.json';
  try {
    await h.einrichten(a);
    await schritt('neues Konzept aus der Vorlage bekommt die erste Nummer', async () => {
      await s.getByRole('button', { name: 'Neues Einsatzkonzept' }).click();
      gleich.equal(await k.locator('#n-nr').inputValue(), 'EK-01');
      await k.locator('#n-titel').fill('Ölsperre Dorfbach');
      await k.locator('#n-vorlage').selectOption({ label: 'Vorlage Ölsperre' });
      await k.getByRole('button', { name: 'Erstellen' }).click();
      await k.locator('#titel').getByText('EK-01 Ölsperre Dorfbach').waitFor();
      const d = lies('EK-01.json');
      gleich.equal(d.gezeichnet, 'Anna');
      gleich.equal(d.art, 'Ölsperre');
    });
    await schritt('Änderungen speichern sich von selbst', async () => {
      await k.locator('#f-form').getByLabel('Untertitel').fill('Musterwil');
      await gespeichert();
      gleich.equal(lies('EK-01.json').untertitel, 'Musterwil');
    });
    await schritt('PDF ansehen zeigt das Konzept im Programm', async () => {
      await h.kopfEnde(k);
      await k.locator('#b-pdf').click();
      await k.locator('#d-vor[open] #vor[src^="blob:"]').waitFor();
      await k.locator('#b-vzu').click();
    });
    await schritt('Funkkanäle fehlen noch, darum lässt sich nichts veröffentlichen', async () => {
      await k.locator('#b-frei').click();
      await k.locator('#fr-liste').getByText('«F-ELZ» ist noch nicht ausgefüllt').waitFor();
      gleich.equal(await k.locator('#fr-ok').isDisabled(), true);
      await k.locator('#fr-weg').click();
    });
    await schritt('Stammdaten in den Einstellungen ausfüllen', async () => {
      await h.einstellung(s, 'Einsatzkonzepte');
      const felder = k.locator('#v-einst').getByLabel('Kanal');
      await felder.nth(0).fill('Kanal A');
      await felder.nth(1).fill('Kanal B');
      await k.locator('#st-ok').click();
      await h.meldung(k, 'Gespeichert');
      gleich.equal(lies('stammdaten.json').eintraege[0].a, 'Kanal A');
      await h.bild(s, 'ek-stamm');
    });
    await schritt('Karte mit Zeichen einfügen', async () => {
      await s.locator('#nav').getByRole('button', { name: 'Einsatzkonzepte' }).click();
      await karte('Karte').click();
      await k.getByRole('button', { name: 'Karte einfügen' }).click();
      await k.locator('#ke-basis').getByRole('button', { name: 'Sperre' }).click();
      const r = await h.blatt(k);
      await s.mouse.move(r.x + r.width * 0.3, r.y + r.height * 0.3);
      await s.mouse.down();
      await s.mouse.move(r.x + r.width * 0.5, r.y + r.height * 0.6, { steps: 4 });
      await s.mouse.up();
      await k.locator('#ke-ok').click();
      await k.locator('#d-karte').waitFor({ state: 'hidden' });
      await gespeichert();
      const d = lies('EK-01.json');
      gleich.equal(d.seite1.karte.el[0].typ, 'sperre');
      gleich.equal(Object.keys(d.bilder).length, 1);
      gleich.ok(Math.abs(d.seite1.karte.e - 2672431) < 2, 'Karte beginnt nicht bei den eigenen Ortschaften');
    });
    await schritt('Bach anklicken: der ganze Lauf wird markiert und steht in der Legende', async () => {
      const w = s.frames().find(f => f.url().includes('/einsatzkonzept/'));
      await w.evaluate(() => {
        karteBearbeiten({ e: 2672500, n: 1250500, b: 1000, basis: 'landes', el: [] }, 0.6, 'Karte').then(k => {
          window.ergebnis = k;
        });
      });
      const c = k.locator('#ke-c'),
        klick = async dy => {
          const b = await c.boundingBox();
          await k.locator('#ke-basis').getByRole('button', { name: 'Bach oder Fluss' }).click();
          await c.click({ position: { x: b.width / 2, y: b.height / 2 + dy } });
        };
      await klick(100);
      await k.locator('#ke-hinweis').getByText('kein Bach oder Fluss').waitFor();
      await k.locator('#ke-basis').getByRole('button', { name: 'Bach oder Fluss' }).click();
      await klick(3);
      await k.locator('#ke-eigen').getByRole('heading', { name: 'Dorfbach' }).waitFor();
      await klick(3); // nochmals: nur auswählen
      await k.locator('#ke-eigen').getByRole('heading', { name: 'Dorfbach' }).waitFor();
      await k.locator('#ke-ok').click();
      await k.locator('#d-karte').waitFor({ state: 'hidden' });
      const [el, leg] = await w.evaluate(() => [window.ergebnis.el, legende(window.ergebnis).map(l => l.name)]);
      gleich.equal(el.length, 1);
      gleich.equal(el[0].linien.length, 2);
      gleich.deepEqual(leg, ['Dorfbach']);
      // In der Legende ist der Strich blau wie auf der Karte
      const farbe = await w.evaluate(() => [
        ...legendenBild(legende(window.ergebnis)[0].key).getContext('2d').getImageData(76, 42, 1, 1).data
      ]);
      gleich.ok(farbe[2] > 150 && farbe[0] < 30, String(farbe));
    });
    await schritt('Karteneditor: ziehen, vergrössern, drehen, mehrere wählen, Text auf der Karte', async () => {
      const w = s.frames().find(f => f.url().includes('/einsatzkonzept/'));
      await w.evaluate(() => {
        karteBearbeiten({ e: 2672500, n: 1250500, b: 1000, basis: 'landes', el: [] }, 0.6, 'Karte').then(k => {
          window.ergebnis = k;
        });
      });
      const c = k.locator('#ke-c'),
        fl = await c.boundingBox(),
        r = await h.blatt(k),
        ort = (x, y) => [r.x + r.width * x, r.y + r.height * y],
        els = () => w.evaluate(() => JSON.parse(JSON.stringify(KE.k.el))),
        gew = () => w.evaluate(() => KE.gew.length),
        griff = async art => {
          const [x, y] = await w.evaluate(
            a =>
              keGriffe()
                .find(g => g.art === a)
                .p.map(n => n / devicePixelRatio),
            art
          );
          return [fl.x + x, fl.y + y];
        },
        zieh = async (von, bis) => {
          await s.mouse.move(...von);
          await s.mouse.down();
          await s.mouse.move((von[0] + bis[0]) / 2, (von[1] + bis[1]) / 2, { steps: 3 });
          await s.mouse.move(...bis, { steps: 3 });
          await s.mouse.up();
        };
      // Aus der Palette auf die Karte ziehen
      const knopf = async n => {
        await k.locator('#ke-psuche').fill(n);
        const b = await k.locator('#ke-links .werk button:visible').first().boundingBox();
        return [b.x + b.width / 2, b.y + b.height / 2];
      };
      const [typ, name] = await w.evaluate(() => {
        const [t, d] = KARTENSYM.find(([, d]) => d.dreh);
        return [t, d.name];
      });
      await zieh(await knopf(name), ort(0.3, 0.4));
      let l = await els();
      gleich.equal(l.length, 1);
      gleich.equal(l[0].typ, typ);
      gleich.ok(Math.abs(l[0].p[0] - 2672300) < 3, String(l[0].p));
      // An der Ecke vergrössern, am runden Griff drehen
      const g = await griff('gr'),
        [mx, my] = ort(0.3, 0.4);
      await zieh(g, [mx + (g[0] - mx) * 2, my + (g[1] - my) * 2]);
      gleich.equal((await els())[0].gr, 2);
      await zieh(await griff('dreh'), [mx + 120, my]);
      gleich.equal((await els())[0].rot, 90);
      // Kopie herausziehen, sie rastet auf gleicher Höhe ein
      await s.keyboard.down('Control');
      await zieh([mx, my], [mx + r.width * 0.3, my + 3]);
      await s.keyboard.up('Control');
      l = await els();
      gleich.equal(l.length, 2);
      gleich.ok(Math.abs(l[0].p[1] - l[1].p[1]) < 0.01, 'nicht eingerastet');
      // Mehrere mit dem Rahmen wählen und gemeinsam verschieben
      await zieh(ort(0.1, 0.1), ort(0.9, 0.7));
      gleich.equal(await gew(), 2);
      await h.bild(s, 'ek-karteneditor');
      await zieh([mx, my], [mx, my + r.height * 0.2]);
      const m = await els();
      gleich.ok(m.every((e, i) => l[i].p[1] - e.p[1] > 100 && Math.abs(l[i].p[0] - e.p[0]) < 0.01));
      await s.keyboard.press('Control+z');
      gleich.deepEqual(await els(), l);
      await s.keyboard.press('Control+y');
      gleich.deepEqual(await els(), m);
      await s.keyboard.press('Control+d');
      gleich.equal((await els()).length, 4);
      await s.keyboard.press('Delete');
      gleich.equal((await els()).length, 2);
      // Text direkt auf der Karte
      await zieh(await knopf('beschr'), ort(0.5, 0.8));
      await k.locator('#ke-schreiben').fill('Sammelplatz');
      await s.keyboard.press('Control+Enter');
      gleich.equal((await els())[2].text, 'Sammelplatz');
      // Linie mit Knick
      await k.locator('#ke-psuche').fill('');
      await k.locator('#ke-basis').getByRole('button', { name: 'Linie' }).click();
      await zieh(ort(0.1, 0.9), ort(0.3, 0.9));
      await zieh(ort(0.2, 0.9), ort(0.2, 0.8));
      gleich.equal((await els())[3].pts.length, 3);
      await k.locator('#ke-eigen').getByLabel('Farbe').selectOption({ label: 'Rot' });
      gleich.equal((await els())[3].farbe, '#c8101e');
      // Rechte Maustaste: Ansicht schieben oder Menü. Was gedruckt wird, bleibt gleich.
      const stand = () => w.evaluate(() => [KE.k.e, KE.k.n, KE.k.b]),
        vorher = await stand();
      await s.mouse.move(...ort(0.7, 0.2));
      await s.mouse.down({ button: 'right' });
      await s.mouse.move(...ort(0.8, 0.2), { steps: 3 });
      await s.mouse.up({ button: 'right' });
      let neu = await h.blatt(k);
      gleich.ok(Math.abs(neu.x - r.x - r.width * 0.1) < 2, 'Ansicht nicht verschoben');
      await s.mouse.wheel(0, -400);
      neu = await h.blatt(k);
      gleich.ok(neu.width > r.width * 1.3, 'Mausrad vergrössert nicht');
      gleich.deepEqual(await stand(), vorher);
      await k.getByRole('button', { name: 'Ganze Karte zeigen' }).click();
      gleich.deepEqual(await h.blatt(k), r);
      // Nur mit «Ausschnitt ändern» ändert sich, was gedruckt wird
      await k.getByRole('button', { name: 'Ausschnitt ändern' }).click();
      await zieh(ort(0.5, 0.5), ort(0.6, 0.5));
      gleich.ok(Math.abs((await stand())[0] - (vorher[0] - 100)) < 3);
      await s.mouse.wheel(0, 200);
      gleich.ok((await stand())[2] > vorher[2] * 1.1);
      gleich.deepEqual(await h.blatt(k), r);
      await h.bild(s, 'ek-ausschnitt');
      await s.keyboard.press('Escape');
      gleich.ok(await k.locator('#ke-modus').isHidden());
      await k.locator('#ke-zurueck').click();
      await k.locator('#ke-zurueck').click();
      gleich.deepEqual(await stand(), vorher);
      // Doppelklick auf einen Wegweiser: Text direkt im Zeichen
      await zieh(await knopf('wegweiser umleitung'), ort(0.8, 0.75));
      await s.mouse.dblclick(...ort(0.8, 0.75));
      await k.locator('#ke-schreiben').fill('Zentrum');
      await s.keyboard.press('Control+Enter');
      gleich.equal((await els()).at(-1).text, 'Zentrum');
      await s.keyboard.press('Delete');
      gleich.equal((await els()).length, 4);
      await k.locator('#ke-psuche').fill('');
      await s.mouse.click(...ort(0.95, 0.1), { button: 'right' });
      await k.locator('#ke-menu').getByRole('menuitem', { name: 'Alles auswählen' }).click();
      gleich.equal(await gew(), 4);
      await k.locator('#ke-eigen').getByRole('heading', { name: '4 Zeichen gewählt' }).waitFor();
      await k.locator('#ke-ok').click();
      await k.locator('#d-karte').waitFor({ state: 'hidden' });
      gleich.equal(await w.evaluate(() => window.ergebnis.el.length), 4);
    });
    await schritt('Text wird gestaltet gezeigt und wie bisher gespeichert', async () => {
      // Alle Texte der Vorlage kommen unverändert aus dem Feld zurück
      const verloren = await k.locator('body').evaluate(() => {
        const aus = [],
          geh = o => {
            for (const [n, v] of Object.entries(o))
              if (typeof v === 'string' && ['text', 'einleitung'].includes(n)) {
                const e = document.createElement('div'),
                  art = o.art || '';
                rtMalen(e, rtZerlegen(v, art));
                if (rtText(rtLesen(e).zeilen) !== v) aus.push([v, rtText(rtLesen(e).zeilen)]);
              } else if (v && typeof v === 'object') geh(v);
          };
        geh(doc);
        return aus;
      });
      gleich.deepEqual(verloren, []);
      await k.locator('.neu button').first().click();
      const e = k.locator('#f-form .fk:not(.zu) .rt'),
        n = lies(wort).seite1.abschnitte.length;
      await e.pressSequentially('Pumpe holen');
      await s.keyboard.press('Enter');
      await s.keyboard.type('- zwei Schläuche');
      await s.keyboard.press('Shift+Home');
      await k.locator('#tl-rot').click();
      await s.keyboard.press('End');
      await s.keyboard.press('Enter');
      await s.keyboard.type('Ende');
      await gespeichert();
      const a = () => lies(wort).seite1.abschnitte.at(-1);
      await s.waitForTimeout(3000);
      gleich.equal(a().text, 'Pumpe holen\n- !!zwei Schläuche!!\n- Ende');
      await s.keyboard.press('Control+a');
      await k.locator('#tl-fett').click();
      await k.locator('#tl-fett').click();
      await e.evaluate(x => {
        const d = new DataTransfer();
        d.setData('text/plain', '• Eins\n• Zwei');
        x.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true }));
      });
      await k.locator('#tl-stamm').dispatchEvent('mousedown');
      await k.locator('#tl-stamm').selectOption({ index: 1 });
      const text = await k.locator('body').evaluate(() => doc.seite1.abschnitte.at(-1).text);
      gleich.match(text, /^(- )?Eins\nZwei\{F-ELZ\}$/);
      gleich.ok(await e.locator('.kz').isVisible());
      await s.waitForTimeout(3000);
      gleich.equal(lies(wort).seite1.abschnitte.length, n + 1);
    });
    await schritt('Abschnitte und Bausteine mit der Maus sortieren', async () => {
      const titel = () => k.locator('body').evaluate(() => doc.seite1.abschnitte.map(a => a.titel)),
        vor = await titel();
      await k.locator('#f-form .fk:not(.zu) > header').click();
      await k
        .locator('.fk.reihe .griff')
        .last()
        .dragTo(k.locator('.fk.reihe').first(), { targetPosition: { x: 60, y: 4 } });
      gleich.deepEqual(await titel(), [vor.at(-1), ...vor.slice(0, -1)]);
      await k.locator('.fk.reihe').first().hover();
      await k.locator('.fk.reihe .weg').first().click();
      gleich.deepEqual(await titel(), vor.slice(0, -1));
      const bau = () => k.locator('body').evaluate(() => doc.bausteine.map(b => b.id)),
        b = await bau();
      await k
        .locator('#aufbau li')
        .nth(2)
        .dragTo(k.locator('#aufbau li').nth(1), { targetPosition: { x: 80, y: 4 } });
      gleich.deepEqual(await bau(), [b[1], b[0], ...b.slice(2)]);
      await k.getByRole('button', { name: '+ Baustein' }).click();
      await h.bild(s, 'ek-palette');
      await k
        .locator('.wahl button')
        .first()
        .dragTo(k.locator('#aufbau li').nth(1), { targetPosition: { x: 80, y: 4 } });
      gleich.equal((await bau()).length, b.length + 1);
      gleich.deepEqual((await bau()).slice(1), [b[1], b[0], ...b.slice(2)]);
      await h.bild(s, 'ek-baustein');
      await k.getByRole('button', { name: 'Mehr zu diesem Baustein' }).click();
      await k.locator('#blatt-menu').getByText('Löschen').click();
      gleich.equal((await bau()).length, b.length);
      await k.locator('#aufbau li').first().click();
      await k
        .locator('#vorschau canvas')
        .first()
        .click({ position: { x: 100, y: 45 } });
      await k.locator('.fk[data-feld=titel]:not(.zu)').waitFor();
      await h.bild(s, 'ek-formular');
    });
    await schritt('in jedem Baustein lassen sich alle Karten auf- und zuklappen', async () => {
      const zeilen = k.locator('#aufbau li'),
        fehlerVorher = a.fehler.length;
      let geprueft = 0;
      for (let i = 0; i < (await zeilen.count()); i++) {
        await zeilen.nth(i).click();
        const pfeile = k.locator('#f-form .fk .auf');
        for (let j = 0; j < (await pfeile.count()); j++) {
          const p = pfeile.nth(j),
            war = await p.getAttribute('aria-expanded');
          await p.click();
          gleich.notEqual(await p.getAttribute('aria-expanded'), war, `Baustein ${i}, Karte ${j}`);
          if (war === 'true') await p.click();
          gleich.equal(await k.locator('#f-form .fk:not(.kopfkarte, .zu)').count(), 1);
          geprueft++;
        }
        const titel = k.locator('#f-form .kopfkarte');
        if (await titel.count()) {
          gleich.ok(await titel.locator('[data-feld=titel]').isVisible());
          if (await titel.locator('[data-feld=einleitung]').count())
            gleich.ok(await titel.locator('[data-feld=einleitung]').isVisible());
        }
      }
      gleich.ok(geprueft > 10);
      gleich.equal(a.fehler.length, fehlerVorher);
      await zeilen.first().click();
      await k.locator('#f-form .fk[data-feld=titel] .auf').click();
    });
    await schritt('ein Baustein lässt sich online weglassen, im PDF bleibt er', async () => {
      const kapitel = online =>
          a
            .ekRahmen()
            .evaluate(
              async online => (await ekBlatt(doc, { online })).teile.filter(t => t.kapitel).map(t => t.t),
              online
            ),
        vorher = await kapitel(true),
        i = await a.ekRahmen().evaluate(() => doc.bausteine.findIndex(b => b.titel.trim())),
        zeile = k.locator('#aufbau li').nth(i + 1),
        haken = k.getByLabel('Online nicht anzeigen');
      gleich.deepEqual(vorher, await kapitel(false));
      const wahl = await a.ekRahmen().evaluate(() => wahl);
      await zeile.locator('.name').click();
      if (!(await haken.isVisible())) await k.getByRole('button', { name: /^Darstellung/ }).click();
      await haken.check();
      await zeile.getByText('nicht online').waitFor();
      await h.bis(() => lies(wort).bausteine[i].online === false);
      await h.bild(s, 'ek-nicht-online');
      gleich.deepEqual(await kapitel(true), vorher.slice(1));
      gleich.deepEqual(await kapitel(false), vorher);
      await haken.uncheck();
      await h.bis(() => !('online' in lies(wort).bausteine[i]));
      gleich.deepEqual(await kapitel(true), vorher);
      await a.ekRahmen().evaluate(w => waehle(w), wahl);
    });
    await schritt('veröffentlichen legt das PDF ab und die Fassung ins Archiv', async () => {
      await k.locator('#b-frei').click();
      gleich.equal(await k.locator('#fr-name').inputValue(), 'Anna');
      await k.locator('#fr-ok').click();
      await h.meldung(k, /Veröffentlicht in Einsatzkonzepte/);
      const p = await PDFDocument.load(fs.readFileSync(pdf));
      gleich.equal(p.getAuthor(), 'Feuerwehr Musterwil');
      gleich.ok(p.getPageCount() >= 3);
      gleich.deepEqual(fs.readdirSync(path.join(ek, 'archiv')), ['EK-01_Oelsperre_Dorfbach_V1.0.pdf']);
      const d = lies('EK-01.json');
      gleich.equal(d.freigabe.name, 'Anna');
      gleich.equal(d.veroeffentlicht.v, '1.0');
      gleich.deepEqual(
        fs.readdirSync(path.dirname(pdf)).filter(n => n.endsWith('.html')),
        []
      );
      if (process.env.PLAN118_BILDER) fs.copyFileSync(pdf, path.join(process.env.PLAN118_BILDER, 'ek.pdf'));
      await h.bild(s, 'ek-edit');
    });
    await schritt('eine Änderung beginnt Version 1.1, verwerfen bringt die Freigabe zurück', async () => {
      await k.locator('#f-form').getByLabel('Untertitel').fill('Anders');
      await gespeichert();
      gleich.equal(lies('EK-01.json').version, '1.1');
      await k.locator('#b-mehr').click();
      await k.locator('#b-verwerfen').click();
      await k.locator('#f-ja').click();
      await h.meldung(k, 'verworfen');
      const d = lies('EK-01.json');
      gleich.equal(d.version, '1.0');
      gleich.equal(d.untertitel, 'Musterwil');
      gleich.equal(d.freigabe.name, 'Anna');
      gleich.equal(Object.keys(d.bilder).length, 1);
    });
    const seiten = async nr =>
        (
          await PDFDocument.load(
            fs.readFileSync(path.join(o, 'Veröffentlicht', 'Dietikon', 'Schulstrasse', '13', `${nr}_Dossier.pdf`))
          )
        ).getPageCount(),
      ep = nr => JSON.parse(fs.readFileSync(path.join(arbeit, 'daten', `EP_${nr}.json`), 'utf8'));
    let nr, ohne;
    await schritt(
      'Konzept einem Objekt zuteilen und mit dem Einsatzplan verknüpfen: Es steht gleich im Dossier',
      async () => {
        nr = await h.neuerPlan(a, 'Schulhaus');
        await h.gespeichert(a.t);
        await a.t.locator('#b-speichern').click();
        await h.meldung(a.t, /Veröffentlicht in/);
        ohne = await seiten(nr);
        await s.locator('#nav').getByRole('button', { name: 'Einsatzkonzepte' }).click();
        await karte('Gilt für').click();
        await k.getByLabel('Zuteilung').selectOption('strasse');
        await k.getByPlaceholder('Schulstrasse, Musterwil').fill('Schulstr., Dietikon');
        await k.getByText('Passt zur Zuteilung').waitFor();
        await h.bild(s, 'ek-zuteilung');
        await k.getByRole('button', { name: /^Mit EP-.* Schulhaus verknüpfen/ }).click();
        await k.locator('.eps.da').getByText('Schulhaus').waitFor();
        await gespeichert();
        await h.bild(s, 'ek-verknuepft');
        const p = ep(nr);
        gleich.deepEqual(p.konzepte, ['EK-01']);
        gleich.deepEqual(p.anhaenge, [
          { typ: 'EK', datei: 'EK-01_Oelsperre_Dorfbach.pdf', zusatz: 'EK-01', ek: 'EK-01' }
        ]);
        gleich.equal(p.pdfOffen, false);
        gleich.equal(await seiten(nr), ohne + (await PDFDocument.load(fs.readFileSync(pdf))).getPageCount());
        const d = lies(wort);
        gleich.equal(d.version, '1.0');
        gleich.equal(d.freigabe.name, 'Anna');
        gleich.equal(d.zuteilung.text, 'Schulstr., Dietikon');
      }
    );
    await schritt('auf der Online-Karte steht das Konzept an der gewählten Stelle oder gar nicht', async () => {
      const wo = k.getByLabel('Auf der Online-Karte'),
        paket = () => a.ekRahmen().evaluate(async () => (await ekPaket({})).l[0]);
      await wo.selectOption('eigen');
      const d = k.locator('.marke-fenster');
      await d.getByRole('button', { name: 'Abbrechen' }).click();
      await h.bis(async () => (await wo.inputValue()) === '');
      await wo.selectOption('eigen');
      await d.locator('canvas').waitFor();
      gleich.equal(await d.getByRole('button', { name: 'Übernehmen' }).isDisabled(), true);
      const b = await d.locator('.marke-karte').boundingBox();
      await s.mouse.click(b.x + b.width / 3, b.y + b.height / 2);
      await d.locator('.maplibregl-marker').waitFor();
      await h.bild(s, 'ek-marke-fenster');
      await d.getByRole('button', { name: 'Übernehmen' }).click();
      await d.waitFor({ state: 'detached' });
      await h.piktogramm(k, 'Gewässer');
      await h.bis(() => lies(wort).zuteilung.marke?.z === 'wasser');
      await k.getByRole('button', { name: 'Gelb', exact: true }).click();
      await h.bis(() => lies(wort).zuteilung.marke.f === 'gelb');
      // Strasse, Gewässer und Gebäude hervorheben. Der Dorfbach der Testdaten fliesst hier durch.
      await a.ekRahmen().evaluate(() => {
        Object.assign(doc.zuteilung.marke, { e: 2672700, n: 1250500 });
        formular();
      });
      const aendern = k.getByRole('button', { name: 'Stelle oder Markierung ändern' }),
        fertig = d.getByRole('button', { name: 'Übernehmen' });
      const liste = async (...soll) => {
          await h.bis(async () => (await d.locator('.marke-liste li').count()) === soll.length);
          gleich.deepEqual(
            (await d.locator('.marke-liste li').allInnerTexts()).map(t => t.replace(/\s*×$/, '')),
            soll
          );
        },
        klick = async (oben = 0) => {
          const c = await d.locator('.marke-karte').boundingBox();
          await s.mouse.click(c.x + c.width / 2, c.y + c.height / 2 - oben);
        },
        weg = n => d.getByRole('button', { name: n + ' nicht mehr hervorheben' }).click();
      // Mehreres nebeneinander: eine Strasse und zwei Bäche. Ein zweiter Klick nimmt wieder weg.
      await aendern.click();
      await d.locator('canvas').waitFor();
      await d.getByRole('button', { name: 'Strasse', exact: true }).click();
      await liste('Schulstrasse');
      await d.getByRole('button', { name: 'Gewässer', exact: true }).click();
      await klick();
      await liste('Schulstrasse', 'Dorfbach');
      await klick(37);
      await liste('Schulstrasse', 'Dorfbach', 'Mühlebach');
      await h.bild(s, 'ek-marke-mehrere');
      await klick();
      await liste('Schulstrasse', 'Mühlebach');
      await klick();
      await liste('Schulstrasse', 'Mühlebach', 'Dorfbach');
      await weg('Schulstrasse');
      await liste('Mühlebach', 'Dorfbach');
      await fertig.click();
      await d.waitFor({ state: 'detached' });
      await k.getByText('Markiert: Mühlebach, Dorfbach').waitFor();
      await h.bis(() => lies(wort).zuteilung.marke.mehr?.length === 1);
      gleich.equal(lies(wort).zuteilung.marke.x.nr, 'CH2');
      gleich.equal(lies(wort).zuteilung.marke.n, 1250500); // das Zeichen bleibt, wo es war
      const p = await paket();
      gleich.equal(p.farbe, '#ffd21f');
      gleich.deepEqual(
        p.form.map(f => [f.farbe, f.g.type]),
        [
          ['#ffd21f', 'MultiLineString'],
          ['#ffd21f', 'MultiLineString']
        ]
      );
      gleich.ok(p.form[0].g.coordinates[0][0][0] > 5 && p.form[0].g.coordinates[0][0][0] < 11);
      // Ohne Treffer kommt nichts dazu, alles entfernen lässt nur den Punkt stehen
      await aendern.click();
      await liste('Mühlebach', 'Dorfbach');
      await d.getByRole('button', { name: 'Objekt', exact: true }).click();
      await klick();
      await d.getByText('Hier ist kein Gebäude.').waitFor();
      await liste('Mühlebach', 'Dorfbach');
      await weg('Mühlebach');
      await weg('Dorfbach');
      await fertig.click();
      await d.waitFor({ state: 'detached' });
      await h.bis(() => !lies(wort).zuteilung.marke.x && !lies(wort).zuteilung.marke.mehr);
      await h.bild(s, 'ek-marke');
      await k.locator('.eps.da').getByText('Schulhaus').waitFor();
      await h.bis(() => lies(wort).zuteilung.marke?.z === 'wasser');
      const m = lies(wort).zuteilung.marke;
      gleich.equal(m.art, 'eigen');
      gleich.ok(m.e > 2480000 && m.n > 1070000);
      gleich.equal(lies(wort).freigabe.name, 'Anna'); // keine neue Version
      const x = await paket();
      gleich.ok(x.pos[0] > 5 && x.pos[0] < 11 && x.pos[1] > 45 && /^M3 9/.test(x.zeichen));
      await k.getByLabel('Auf der Online-Karte').selectOption('keine');
      await h.bis(() => lies(wort).zuteilung.marke.art === 'keine');
      gleich.equal((await paket()).pos, null);
      await k.getByLabel('Auf der Online-Karte').selectOption('');
      await gespeichert();
    });
    await schritt('neue Fassung veröffentlichen erneuert das Dossier von selbst', async () => {
      await k.locator('#f-form .fk[data-feld=titel] > header').click();
      await k.locator('[data-feld=titel]').getByLabel('Titel', { exact: true }).fill('Ölsperre Bach');
      await k.locator('#aufbau li').last().click();
      if (await k.locator('.fk[data-feld=versionen].zu').count()) await karte('Versionen').click();
      await k.getByLabel('Was wurde geändert?').last().fill('Titel');
      await k.locator('#b-frei').click();
      await k.locator('#fr-ok').click();
      await h.meldung(k, /1 Dossier erneuert/);
      const p = ep(nr);
      gleich.deepEqual(
        p.anhaenge.map(x => x.datei),
        ['EK-01_Oelsperre_Bach.pdf']
      );
      gleich.equal(p.pdfOffen, false);
      gleich.deepEqual(fs.readdirSync(path.join(arbeit, 'anhaenge', nr)), ['EK-01_Oelsperre_Bach.pdf']);
      gleich.deepEqual(
        fs
          .readdirSync(path.join(o, 'Veröffentlicht', 'Dietikon', 'Schulstrasse', '13'))
          .filter(n => n.startsWith('EK')),
        ['EK-01_Oelsperre_Bach.pdf']
      );
    });
    await schritt('im Einsatzplan lösen und wieder verknüpfen, der offene Plan bleibt offen', async () => {
      await s.locator('#nav').getByRole('button', { name: 'Einsatzpläne' }).click();
      await a.t.locator('#ek-liste').getByText('EK-01 Ölsperre Bach').waitFor();
      await a.t.locator('#ek-liste').scrollIntoViewIfNeeded();
      await h.bild(s, 'ep-konzept');
      await a.t
        .locator('#ek-liste')
        .getByRole('button', { name: /nicht mehr verknüpfen/ })
        .click();
      await h.meldung(a.t, 'nicht mehr verknüpft');
      gleich.equal(await seiten(nr), ohne);
      gleich.deepEqual(ep(nr).konzepte, []);
      gleich.deepEqual(fs.readdirSync(path.join(arbeit, 'anhaenge', nr)), []);
      await a.t.locator('[name=hinweise]').fill('Neu');
      await h.gespeichert(a.t);
      await a.t.locator('#ek-wahl').selectOption('EK-01');
      await h.meldung(a.t, 'EK-01 ist verknüpft');
      const p = ep(nr);
      gleich.deepEqual(p.konzepte, ['EK-01']);
      gleich.equal(p.hinweise, 'Neu');
      gleich.equal(p.pdfOffen, true);
      gleich.equal(await seiten(nr), ohne);
      await s.locator('#nav').getByRole('button', { name: 'Einsatzkonzepte' }).click();
    });
    await schritt(
      'Einsatzplan mit offenen Änderungen: Ein Fenster fragt, ob er gleich auch veröffentlicht wird',
      async () => {
        const neueFassung = async titel => {
          await k.locator('#aufbau li').first().click();
          if (await k.locator('.fk[data-feld=titel].zu').count()) await karte('Titel').click();
          await k.locator('[data-feld=titel]').getByLabel('Titel', { exact: true }).fill(titel);
          await k.locator('#aufbau li').last().click();
          if (await k.locator('.fk[data-feld=versionen].zu').count()) await karte('Versionen').click();
          await k.getByLabel('Was wurde geändert?').last().fill('Neu');
          await k.locator('#b-frei').click();
          await k.locator('#fr-ok').click();
          await k.locator('.epwartet').waitFor();
        };
        await neueFassung('Ölsperre Dorfbach');
        gleich.match(await k.locator('.epwartet').innerText(), /Einsatzplan auch aktualisieren[^]*Schulhaus/);
        await h.bild(s, 'ek-auch-einsatzplan');
        await k.getByRole('button', { name: 'Später' }).click();
        await k.locator('.epwartet').waitFor({ state: 'detached' });
        gleich.equal(ep(nr).pdfOffen, true);
        await neueFassung('Ölsperre Bach');
        await k.getByRole('button', { name: 'Gleich veröffentlichen' }).click();
        await h.meldung(k, '1 Einsatzplan veröffentlicht');
        await k.locator('.epwartet').waitFor({ state: 'detached' });
        const p = ep(nr);
        gleich.equal(p.pdfOffen, false);
        gleich.equal(p.hinweise, 'Neu');
        gleich.ok((await seiten(nr)) > ohne);
        // Der Einsatzplan ist noch offen und lässt sich ohne Konflikt weiter bearbeiten
        await s.locator('#nav').getByRole('button', { name: 'Einsatzpläne' }).click();
        await a.t.locator('[name=hinweise]').fill('Noch neuer');
        await h.gespeichert(a.t);
        gleich.equal(ep(nr).hinweise, 'Noch neuer');
        await s.locator('#nav').getByRole('button', { name: 'Einsatzkonzepte' }).click();
      }
    );
    await schritt('verknüpfte Konzepte bleiben in der Liste', async () => {
      await k.locator('#b-zurueck').click();
      await k.locator('#zeilen').getByText('EK-01', { exact: true }).click();
      await k.locator('#v-edit').waitFor();
    });
    await schritt('eine vergebene Nummer geht kein zweites Mal, auch nicht als EK-1', async () => {
      await k.locator('#b-zurueck').click();
      await k.locator('#b-neu').click();
      gleich.equal(await k.locator('#n-nr').inputValue(), 'EK-02');
      await k.locator('#n-nr').fill('EK-1');
      await k.locator('#n-titel').fill('Doppelt');
      await k.getByRole('button', { name: 'Erstellen' }).click();
      await h.meldung(k, 'EK-1 ist schon vergeben');
      await k.locator('#n-weg').click();
    });
    await schritt('ändert jemand anderes das Konzept, wird nichts überschrieben', async () => {
      await k.locator('#zeilen button').first().click();
      await k.locator('#v-edit').waitFor();
      const d = lies('EK-01.json');
      d.revision++;
      d.untertitel = 'Von Beat';
      fs.writeFileSync(path.join(ek, 'EK-01.json'), JSON.stringify(d));
      await k.locator('#f-form').getByLabel('Untertitel').fill('Von Anna');
      await k.locator('#konflikt').waitFor();
      gleich.equal(lies('EK-01.json').untertitel, 'Von Beat');
      await k.locator('#ko-kopie').click();
      await h.meldung(k, 'EK-01-Kopie');
      gleich.equal(lies('EK-01-Kopie.json').untertitel, 'Von Anna');
      gleich.equal(lies('EK-01.json').untertitel, 'Von Beat');
    });
    await schritt('Startseite zählt und findet das Konzept', async () => {
      await s.getByRole('button', { name: 'Startseite' }).click();
      await s.getByRole('heading', { name: 'Einsatzkonzepte', exact: true, level: 2 }).waitFor();
      await h.bild(s, 'ek-start');
      await s.locator('#s-suche').fill('ölsperre');
      await s.getByRole('heading', { name: 'Einsatzkonzepte (2)' }).waitFor();
    });
    await schritt(
      'Merkblatt hat eine einzige Seite, die Schrift passt sich an, die Abschlussseite ist wählbar',
      async () => {
        await s.getByRole('button', { name: 'Startseite' }).click();
        await s.getByRole('button', { name: 'Neues Einsatzkonzept' }).click();
        const nr = await k.locator('#n-nr').inputValue();
        await k.locator('#n-titel').fill('Vorgehen bei Alarm');
        await k.locator('#n-vorlage').selectOption({ label: 'Merkblatt, nur eine Seite' });
        await k.getByRole('button', { name: 'Erstellen' }).click();
        await k.locator('#titel').getByText('Vorgehen bei Alarm').waitFor();
        gleich.equal(lies(nr + '.json').art, 'Merkblatt');
        // Mit n Punkten: Seiten, Schriftgrösse der Punkte und Meldungen vor dem Veröffentlichen
        const mit = n =>
          k.locator('body').evaluate((_, n) => {
            doc.seite1.abschnitte[0].text = Array(n).fill('Tor öffnen').join('\n');
            const l = seitenBauen(doc, abfrage(doc)).seiten;
            return [
              l.length,
              l[0].ops.find(o => o.t === 'Tor öffnen').pt,
              pruefe(doc).filter(p => /Karte|Seiten|Ablage|Sicherheit/.test(p.t)).length
            ];
          }, n);
        gleich.deepEqual(await mit(5), [1, 12, 0]);
        const [seiten, pt, hinweise] = await mit(45);
        gleich.ok(seiten === 1 && pt < 12 && !hinweise, `${seiten} Seiten, ${pt} pt, ${hinweise} Hinweise`);
        const zuLang = await mit(120);
        gleich.ok(zuLang[0] > 1);
        gleich.deepEqual(zuLang.slice(1), [9, 1]);
        await mit(5);
        await k.locator('#aufbau').getByRole('button', { name: 'Abschluss' }).click();
        const seite = k.getByLabel('Abschlussseite im PDF');
        gleich.ok(!(await seite.isChecked()));
        await seite.check();
        await k.locator('#aufbau').getByText('immer am Schluss').waitFor();
        gleich.equal((await mit(5))[0], 2);
        await k.getByLabel('Abschlussseite im PDF').uncheck();
        await k.locator('#aufbau').getByText('ohne eigene Seite').waitFor();
        await h.bild(s, 'ek-merkblatt');
      }
    );
    gleich.deepEqual(
      a.fehler.filter(f => !/vergeben/.test(f)),
      []
    );
  } catch (e) {
    await h.bild(s, 'fehler-ek');
    console.log(a.fehler.slice(0, 5));
    throw e;
  } finally {
    await a.app.close();
  }
};
