'use strict';
// Macht die Bilder für README und Anleitung mit der erfundenen Feuerwehr Musterwil. Braucht Internet für die Karten.
//   node bauen.js --test && node docs/bilder.js <Zielordner> [Teile]
// Die Bilder der Anleitung liegen danach in <Zielordner>/anleitung und gehören nach docs/anleitung/bilder.
const fs = require('node:fs'),
  path = require('node:path'),
  http = require('node:http'),
  fflate = require('fflate'),
  { chromium } = require('playwright-core'),
  h = require('../test/oberflaeche/start');
const ziel = path.resolve(process.argv[2] || 'bilder');
const alle = d =>
  fs
    .readdirSync(d, { withFileTypes: true })
    .flatMap(e => (e.isDirectory() ? alle(path.join(d, e.name)) : [path.join(d, e.name)]));
(async () => {
  fs.mkdirSync(ziel, { recursive: true });
  const o = h.ordner('bilder'),
    p = await h.start({ ordner: [o], echt: true }),
    { s, t, f, k, w, ei, hw } = p;
  const c = await s.context().newCDPSession(s);
  await c.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false });
  const meldungenWeg = async () => {
    if (await s.locator('#programm').isHidden()) return; // noch beim Einrichten
    for (const r of [t, f, k, w, ei, hw])
      await r
        .locator('#meldung')
        .evaluate(e => {
          try {
            e.hidePopover();
          } catch {
            /* war nicht offen */
          }
        })
        .catch(() => {});
  };
  // Auf den Bildern soll ein gewöhnlicher Ordner stehen, nicht der vorläufige dieser Bilder
  const ordnerSchoen = () =>
    s.evaluate(() => {
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (w.nextNode())
        w.currentNode.data = w.currentNode.data.replace(/\/\S*plan118-bilder-[^/]+/g, '/home/anna/Dokumente');
    });
  const bild = async name => {
    await s.mouse.move(2, 890);
    await s.waitForTimeout(500);
    await meldungenWeg();
    await ordnerSchoen();
    fs.writeFileSync(
      path.join(ziel, name + '.png'),
      Buffer.from((await c.send('Page.captureScreenshot', { format: 'png' })).data, 'base64')
    );
  };
  /* Bild für die Anleitung. marken: { 1: Stelle, 2: … } bekommen dort eine rote Nummer wie im Text.
     um: nur dieser Teil des Fensters, eine Stelle oder { x, y, width, height } */
  const seitenbild = async (name, marken = {}, um = null) => {
    await ordnerSchoen();
    await s.mouse.move(2, 890);
    await meldungenWeg();
    await s.waitForTimeout(400);
    const orte = [];
    for (const [nr, stelle] of Object.entries(marken)) {
      const b = await stelle.first().boundingBox({ timeout: 5000 });
      if (!b) throw new Error(`${name}: Stelle ${nr} ist nicht zu sehen`);
      orte.push({ nr, x: Math.min(1424, b.x + b.width), y: Math.max(16, b.y) });
    }
    await s.evaluate(l => {
      const d = document.createElement('div');
      d.id = 'marken';
      d.popover = 'manual';
      d.style.cssText = 'inset:0;width:100%;height:100%;border:0;background:none;padding:0;overflow:visible';
      for (const { nr, x, y } of l) {
        const k = d.appendChild(document.createElement('b'));
        k.textContent = nr;
        k.style.cssText = `position:absolute;left:${x - 14}px;top:${y - 14}px;width:30px;height:30px;border-radius:50%;background:#c8102e;color:#fff;border:2px solid #fff;box-shadow:0 2px 6px #0007;font:700 17px/30px Barlow;text-align:center`;
      }
      document.body.append(d);
      d.showPopover();
    }, orte);
    const b = um?.first ? await um.first().boundingBox() : um,
      rand = um?.first ? 18 : 0,
      x = b ? Math.max(0, b.x - rand) : 0,
      y = b ? Math.max(0, b.y - rand) : 0,
      clip = {
        x,
        y,
        width: b ? Math.min(1440 - x, b.width + 2 * rand) : 1440,
        height: b ? Math.min(900 - y, b.height + 2 * rand) : 900
      };
    // Rund 1400 Pixel breit, kleine Ausschnitte in doppelter Auflösung
    clip.scale = Math.min(1, 700 / clip.width);
    const { data } = await c.send('Page.captureScreenshot', { format: 'webp', quality: 80, clip });
    fs.mkdirSync(path.join(ziel, 'anleitung'), { recursive: true });
    fs.writeFileSync(path.join(ziel, 'anleitung', name + '.webp'), Buffer.from(data, 'base64'));
    await s.evaluate(() => document.getElementById('marken').remove());
  };
  const nur = process.argv.slice(3); // einzelne Teile, zum Ausprobieren
  const teil = async (name, tun) => {
    if (nur.length && !nur.includes(name)) return;
    try {
      await tun();
      console.log('✓', name);
    } catch (e) {
      console.log('✗', name, e.message.slice(0, 700));
      await bild('fehler-' + name);
      process.exitCode = 1;
    }
  };
  const punkt = async (r, karte, x, y) => {
    const b = karte === '#ke-c' ? await h.blatt(r) : await r.locator(karte).boundingBox();
    return [b.x + b.width * x, b.y + b.height * y];
  };
  const setze = async (r, karte, name, x, y) => {
    await r.getByRole('button', { name, exact: true }).last().click();
    await s.mouse.click(...(await punkt(r, karte, x, y)));
    await s.waitForTimeout(150);
  };
  const start = async knopf => {
    await s.getByRole('button', { name: 'Startseite' }).click();
    if (knopf) await s.getByRole('button', { name: knopf }).click();
  };
  const modus = async name => {
    await s.getByRole('button', { name: 'Einstellungen' }).click();
    await s.locator('#e-inhalt').getByRole('button', { name: 'Name und Darstellung' }).click();
    await s.getByRole('group', { name: 'Darstellung' }).getByRole('button', { name, exact: true }).click();
  };
  const bestaetigen = async r => {
    await r
      .locator('#f-ja')
      .click({ timeout: 4000 })
      .catch(() => {});
  };

  await s.locator('#er-inhalt button').first().waitFor();
  await seitenbild('einrichten');
  await h.einrichten(p);
  await teil('einsatzplan', async () => {
    await h.neuerPlan(p, 'Schulhaus Muster');
    await t
      .locator('[name=sofort]')
      .fill('BMZ beim Haupteingang bedienen\nSchlüsselrohr links vom Eingang\nSammelplatz auf dem Pausenplatz');
    await s.waitForTimeout(3000);
    for (const [n, w] of [
      ['nutzung', 'Schulhaus'],
      ['wohnungen', '']
    ])
      await t.locator(`[name=${n}]`).fill(w);
    for (const n of ['bma', 'pv', 'erdgas']) await t.locator(`[name=${n}]`).selectOption('Ja');
    await t.locator('body').evaluate(() => scrollTo(0, 0));
    await t.locator('#adresse').evaluate(e => (e.value = 'Schulstrasse 4, 8953 Dietikon'));
    await s.waitForTimeout(3000);
    await seitenbild('erster-angaben', {
      2: t.locator('#adresse'),
      3: t.locator('[name=name]'),
      4: t.locator('[name=bma]'),
      5: t.locator('[name=sofort]'),
      6: t.locator('#teile')
    });
    await t.locator('#teile').getByText('Karte').click();
    await s.waitForTimeout(3000);
    for (const z of [
      ['Anfahrt Feuerwehr', 0.405, 0.665],
      ['Schlüsselrohr', 0.447, 0.57],
      ['Brandmeldezentrale', 0.482, 0.545],
      ['Fluchtsammelplatz', 0.33, 0.8],
      ['Gasschieber', 0.53, 0.57],
      ['Hydrant', 0.6, 0.66],
      ['Photovoltaik', 0.478, 0.435]
    ])
      await setze(t, '#karte', ...z);
    await s.keyboard.press('Escape');
    await t.getByRole('button', { name: 'Markieren', exact: true }).click();
    await s.mouse.click(...(await punkt(t, '#karte', 0.487, 0.53)));
    await s.waitForTimeout(3000);
    await s.keyboard.press('Escape');
    await h.gespeichert(t);
    await t.locator('body').evaluate(() => scrollTo(0, 0));
    await bild('einsatzplan');
    await seitenbild('erster-karte', {
      6: t.locator('#palette'),
      7: t.locator('#b-vorschau'),
      8: t.locator('#b-speichern')
    });
    await seitenbild('karte', {
      1: t.locator('#basis'),
      2: t.locator('#palette'),
      3: t.locator('#b-gebaeude'),
      4: t.locator('#eb-titel')
    });
    await s.mouse.click(...(await punkt(t, '#karte', 0.482, 0.545)));
    await seitenbild('karte-zeichen', {}, t.locator('#kartenteil'));
    await s.keyboard.press('Escape');
    await t.locator('#eb-titel').click();
    await s.waitForTimeout(800);
    await seitenbild('kartenebenen', {}, t.locator('#ebenenfeld > div'));
    await t.locator('#eb-titel').click();
    await t.locator('#teile').getByText('Angaben').click();
    await s.waitForTimeout(500);
    await bild('angaben');
    await seitenbild('angaben', {
      1: t.locator('#teile'),
      2: t.locator('#adresse'),
      3: t.locator('#b-gwr'),
      4: t.locator('[name=bma]')
    });
    await t.locator('#bau-dazu').scrollIntoViewIfNeeded();
    await seitenbild('bausteine', {}, t.locator('#bau-dazu'));
    await t.locator('[name=schluesselrohr]').selectOption('Ja');
    await t.locator('[data-karte=rohr]').evaluate(e => e.scrollIntoView({ block: 'center' }));
    await seitenbild('schluesselrohr', {}, t.locator('[data-karte=rohr]'));
    await t.locator('#b-q-neu').click();
    await t.locator('#d-quittung').waitFor();
    await seitenbild('quittung', {}, t.locator('#d-quittung'));
    await s.keyboard.press('Escape');
    await t.locator('body').evaluate(() => scrollTo(0, 0));
    await t.locator('#b-vorschau').click();
    await s.waitForTimeout(9000);
    await seitenbild('vorschau', {}, t.locator('#d-vor'));
    await t.locator('#b-vzu').click();
    await t.locator('#b-speichern').click();
    await bestaetigen(t);
    await h.meldung(t, /Veröffentlicht in/);
  });
  await teil('gwr', async () => {
    await s.locator('#nav').getByRole('button', { name: 'Einsatzpläne' }).click();
    if (await t.locator('#b-zurueck').isVisible()) await t.locator('#b-zurueck').click();
    await t.locator('#tab tr.plan').first().waitFor();
    // Der Plan trägt ältere Werte, damit es etwas zu entscheiden gibt. Nach dem Bild gilt wieder der echte.
    const d = path.join(o, 'Arbeitsordner', 'daten'),
      datei = path.join(d, fs.readdirSync(d)[0]),
      echt = fs.readFileSync(datei, 'utf8'),
      q = JSON.parse(echt);
    Object.assign(q, { geschosse: '1', baujahr: '', wohnungen: '' });
    q.gwr = { ...q.gwr, werte: { ...q.gwr?.werte, geschosse: '1', baujahr: '' } };
    fs.writeFileSync(datei, JSON.stringify(q));
    const neu = () => t.locator('body').evaluate(() => listeLaden());
    await neu();
    await h.mehr(t, 'b-gwralle');
    await t.locator('#d-themen').waitFor();
    await seitenbild(
      'gwr-themen',
      { 1: t.locator('#t-themen legend').first(), 2: t.locator('#t-ja') },
      t.locator('#d-themen')
    );
    // Die Hydranten und Leitungen der Musterfeuerwehr haben keinen echten Dienst dahinter
    await t.getByLabel('Hydranten und Leitungen: alle').uncheck();
    await t.locator('#t-ja').click();
    await t.locator('#d-gwr').waitFor();
    await seitenbild(
      'gwr-abgleich',
      { 1: t.locator('#g-arten'), 2: t.locator('.g-wahl').first(), 3: t.locator('#g-ja') },
      t.locator('#d-gwr')
    );
    await s.keyboard.press('Escape');
    fs.writeFileSync(datei, echt);
    await neu();
  });
  await teil('feuerwehrplan', async () => {
    await start('Neuer Feuerwehrplan');
    await f.locator('#ep-liste button').first().click();
    await seitenbild('feuerwehrplan-neu', {}, f.locator('#d-neu'));
    await f.locator('#n-ok').click();
    await h.gespeichert(f);
    await f
      .getByLabel('Massstab auf A3')
      .selectOption({ label: '1:1000' })
      .catch(() => {});
    await s.waitForTimeout(4000);
    for (const z of [
      ['Einsatzleitung', 0.421, 0.647],
      ['Tanklöschfahrzeug', 0.451, 0.573],
      ['Autodrehleiter', 0.516, 0.573],
      ['Motorspritze', 0.414, 0.253],
      ['Absperrung', 0.291, 0.612],
      ['Absperrung', 0.656, 0.642],
      ['Warteraum', 0.767, 0.563]
    ])
      await setze(f, '#ebene', ...z);
    // Die Leitung von Norden her, die Anfahrt über die Hauptstrasse, beide der Strasse entlang
    const linie = async (name, punkte) => {
      await f.getByRole('button', { name, exact: true }).last().click();
      for (const q of punkte) {
        await s.mouse.click(...(await punkt(f, '#ebene', ...q)));
        await s.waitForTimeout(120);
      }
      await s.keyboard.press('Enter');
      await s.waitForTimeout(300);
    };
    await linie('Transportleitung', [
      [0.408, 0.27],
      [0.383, 0.34],
      [0.334, 0.493],
      [0.322, 0.543],
      [0.353, 0.563],
      [0.43, 0.573]
    ]);
    await linie('Anfahrt', [
      [0.526, 0.178],
      [0.583, 0.26],
      [0.64, 0.367],
      [0.699, 0.467],
      [0.714, 0.515],
      [0.686, 0.543],
      [0.6, 0.57]
    ]);
    await s.waitForTimeout(3000);
    await h.gespeichert(f);
    await s.keyboard.press('Escape');
    await bild('feuerwehrplan');
    await seitenbild('feuerwehrplan', {
      1: f.locator('#palette'),
      2: f.getByRole('button', { name: 'Transportleitung', exact: true }),
      3: f.locator('#eigen'),
      4: f.locator('#blaetter')
    });
    await f.getByRole('button', { name: 'Plan freigeben' }).click();
    await bestaetigen(f);
    await h.gespeichert(f);
    await f.locator('#b-pub').click();
    await bestaetigen(f);
    await h.meldung(f, /Veröffentlicht in/);
  });
  await teil('einsatzkonzept', async () => {
    await s.getByRole('button', { name: 'Einstellungen' }).click();
    await s.locator('#e-inhalt').getByRole('button', { name: 'Einsatzkonzepte' }).click();
    const felder = k.locator('#v-einst').getByLabel('Kanal');
    for (let i = 0; i < (await felder.count()); i++) await felder.nth(i).fill('Kanal ' + 'ABCDEFGH'[i]);
    await k.locator('#st-ok').click();
    await h.meldung(k, 'Gespeichert');
    await start('Neues Einsatzkonzept');
    await k.locator('#n-titel').fill('Ölsperre Dorfbach');
    await k.locator('#n-vorlage').selectOption({ label: 'Vorlage Ölsperre' });
    await k.getByRole('button', { name: 'Erstellen' }).click();
    await k.locator('#f-form').getByLabel('Untertitel').fill('Musterwil');
    await k.locator('#f-form .fk > header').filter({ hasText: 'Karte' }).first().click();
    await k.getByRole('button', { name: 'Karte einfügen' }).click();
    await s.waitForTimeout(6000);
    await k.locator('#ke-basis').getByRole('button', { name: 'Sperre' }).click();
    await s.mouse.move(...(await punkt(k, '#ke-c', 0.3, 0.52)));
    await s.mouse.down();
    await s.mouse.move(...(await punkt(k, '#ke-c', 0.37, 0.55)), { steps: 4 });
    await s.mouse.up();
    await k.locator('#ke-eigen').getByLabel('Farbe').selectOption({ label: 'Rot' });
    await k.locator('#ke-basis').getByRole('button', { name: 'Bach oder Fluss' }).click();
    await s.mouse.click(...(await punkt(k, '#ke-c', 0.335, 0.535)));
    await s.waitForTimeout(4000);
    await k.locator('#ke-eigen').getByLabel('Bezeichnung in der Legende').fill('Dorfbach');
    // Ein paar Zeichen setzen und mit einem Rahmen wählen
    for (const [name, x, y] of [
      ['Einsatzleitung', 0.62, 0.28],
      ['Materialdepot', 0.74, 0.28],
      ['Sammelplatz', 0.68, 0.46]
    ]) {
      await k.locator('#ke-psuche').fill(name);
      await s.mouse.move(...(await punkt(k, '#ke-links .werk button:visible >> nth=0', 0.5, 0.5)));
      await s.mouse.down();
      await s.mouse.move(...(await punkt(k, '#ke-c', x, y)), { steps: 5 });
      await s.mouse.up();
    }
    await k.locator('#ke-psuche').fill('');
    await s.mouse.move(...(await punkt(k, '#ke-c', 0.56, 0.12)));
    await s.mouse.down();
    await s.mouse.move(...(await punkt(k, '#ke-c', 0.86, 0.64)), { steps: 5 });
    await s.mouse.up();
    await bild('karteneditor');
    await seitenbild('karteneditor', {
      1: k.locator('#ke-basis'),
      2: k.locator('#ke-psuche'),
      3: k.locator('#ke-eigen'),
      4: k.locator('#ke-ok')
    });
    await k.locator('#ke-ok').click();
    await k.locator('#d-karte').waitFor({ state: 'hidden' });
    await k
      .locator('#gespeichert')
      .getByText(/^Gespeichert um/)
      .waitFor();
    await s.waitForTimeout(1500);
    await k.locator('#b-frei').click();
    await k.locator('#fr-ok').click();
    await h.meldung(k, /Veröffentlicht in/);
    await k.locator('#f-form .fk > header').filter({ hasText: 'Sofortmassnahmen' }).first().click();
    await s.waitForTimeout(4500);
    await bild('einsatzkonzept');
    await seitenbild('einsatzkonzept', {
      1: k.getByText('Sperren im Überblick'),
      2: k.getByRole('button', { name: '+ Baustein' }),
      3: k.locator('#vorschau')
    });
  });
  await teil('waldbrandkarte', async () => {
    await start('Neue Waldbrandkarte');
    await w.locator('#eigen').getByLabel('Name', { exact: true }).fill('Musterwald');
    await w.locator('#eigen').getByLabel('Hintergrund').selectOption('landes');
    // Ein paar Wege im Ausschnitt einteilen und Zeichen setzen. Die Angaben sind erfunden.
    await p.wkRahmen().evaluate(async () => {
      k.mitte = [2672930, 1248700];
      const b = ausschnitt(blattSicht(k));
      await wegeLaden(b, null);
      merke();
      // Lange Waldstrassen für das Tanklöschfahrzeug, kürzere und schmale für kleinere. Kurze Stücke bleiben offen.
      const fuer = s =>
          s.art === 16 ? 'gel' : s.art === 15 ? (laenge(s.g) > 260 ? 'tlf' : laenge(s.g) > 110 ? 'klf' : 'gel') : 'tlf',
        l = offene(b).filter(s => laenge(s.g) > 40 && [10, 11, 15, 16].includes(s.art)),
        strassen = l.filter(s => s.art !== 16).map(s => s.g),
        strasse = p => strassen.find(g => g.includes(p));
      l.forEach((s, i) => einteilen(s, s.art === 16 && i % 3 === 0 ? 'nicht' : fuer(s)));
      const amWeg = q => strassen.flat().reduce((a, c) => (dist(c, q) < dist(a, q) ? c : a)),
        setze = (typ, p, mehr = {}) => gel.zeichen.push(stempel({ id: neueId(), typ, p: rund(p), nr: '', ...mehr }));
      // Zufahrten dort, wo eine Strasse in den Wald führt. Der Pfeil zeigt waldeinwärts.
      [
        [2672516, 1249343],
        [2673323, 1249384],
        [2673621, 1249209],
        [2673735, 1248209],
        [2672340, 1248603]
      ]
        .map(amWeg)
        .forEach((p, i) => {
          const rein = (Math.atan2(k.mitte[0] - p[0], k.mitte[1] - p[1]) * 180) / Math.PI,
            g = strasse(p),
            n = Math.max(1, g.indexOf(p)),
            weg = (Math.atan2(g[n][0] - g[n - 1][0], g[n][1] - g[n - 1][1]) * 180) / Math.PI,
            gegen = Math.cos(((weg - rein) * Math.PI) / 180) < 0;
          setze('zufahrt', p, { nr: String(i + 1), rot: (weg + (gegen ? 180 : 0) + 360) % 360 });
        });
      setze('treff', amWeg([2672630, 1248718]));
      setze('wende', amWeg([2673297, 1248884]));
      setze('becken', amWeg([2672858, 1248393]));
      setze('heli', [2673604, 1249025]);
      eigenschaften();
      ganz();
    });
    await s.waitForTimeout(3000);
    await bild('waldbrandkarte');
    await seitenbild('waldbrandkarte', {
      1: w.locator('#eigen'),
      2: w.locator('#eigen').getByRole('button', { name: 'Ausschnitt verschieben' }),
      3: w.locator('#werkzeug'),
      5: w.locator('#b-pruef')
    });
    await w.locator('#b-pub').click();
    await h.meldung(w, /Veröffentlicht in/);
  });
  await teil('einsatzinfo', async () => {
    await start('Neue Einsatzinformation');
    await ei.locator('#suche').fill('Schulstrasse 4 8953 Dietikon');
    await ei.locator('#treffer button').first().click();
    await s.waitForTimeout(4000);
    const linie = async punkte => {
      for (const q of punkte) {
        await s.mouse.click(...(await punkt(ei, '#ebene', ...q)));
        await s.waitForTimeout(120);
      }
      await s.keyboard.press('Enter');
    };
    // Der Schulstrasse entlang, Zufahrt über die Hauptstrasse
    await linie([
      [0.186, 0.556],
      [0.327, 0.575],
      [0.467, 0.581],
      [0.545, 0.569]
    ]);
    await ei.getByRole('button', { name: 'Zufahrt', exact: true }).click();
    await linie([
      [0.944, 0.737],
      [0.834, 0.65],
      [0.75, 0.565],
      [0.69, 0.49]
    ]);
    const zeit = (tage, uhr) => {
      const d = new Date();
      d.setDate(d.getDate() + tage);
      return `${d.toLocaleDateString('sv-SE')}T${uhr}`;
    };
    await ei.getByLabel('Von').fill(zeit(2, '07:00'));
    await ei.getByLabel('Bis').fill(zeit(5, '17:00'));
    await ei.getByLabel('Zufahrt und Hinweise').fill('über Zürcherstrasse');
    await ei.getByLabel('Grund', { exact: true }).fill('Belagsarbeiten');
    await ei.getByLabel('Auskunft').fill('M. Muster, 044 000 11 22');
    await ei.locator('#basis').selectOption('avf');
    await s.waitForTimeout(8000);
    await h.gespeichert(ei);
    await bild('einsatzinfo');
    await seitenbild('einsatzinformation', {
      1: ei.locator('#suche'),
      2: ei.locator('#leiste'),
      3: ei.locator('#angaben'),
      4: ei.locator('#b-pub')
    });
    await ei.getByRole('button', { name: 'Versenden' }).click();
    await ei.locator('#s-ziehen[draggable=true]').waitFor();
    await bild('einsatzinfo-mail');
    await seitenbild('versenden', {}, ei.locator('#d-senden'));
    await s.keyboard.press('Escape');
    await ei.locator('#b-pub').click();
    await h.meldung(ei, /eröffentlicht/);
  });
  await teil('hochwasser', async () => {
    await start('Neuer Hochwasserplan');
    await hw.getByLabel('Gemeinde').fill('Dietikon');
    await hw.getByRole('button', { name: 'Laden', exact: true }).click();
    await hw.getByText('Wo sind Probleme zu erwarten?').waitFor({ timeout: 400000 });
    const zeilen = hw.locator('.zeilenknopf');
    for (const n of [0, 1, 3, 41, 60, 75, 90, 100]) {
      await zeilen.nth(n).click();
      await hw.locator('.antwort.ja').click();
    }
    await zeilen.nth(2).click();
    await s.waitForTimeout(800);
    await bild('hochwasser');
    await seitenbild('hochwasser', {
      1: hw.locator('#teile'),
      2: hw.locator('.zeilenknopf').nth(2),
      3: hw.locator('.antwort.ja'),
      4: hw.locator('#tiefe')
    });
    await hw.locator('#teile').getByRole('button', { name: 'Aufträge' }).click();
    await zeilen.nth(1).click();
    await h.gespeichert(hw);
    await seitenbild('hochwasser-auftraege');
    await hw.locator('#b-pub').click();
    await hw.locator('#d-frage').getByRole('button', { name: 'Veröffentlichen' }).click();
    await hw
      .locator('#meldung')
      .getByText(/PDF veröffentlicht in/)
      .waitFor({ timeout: 200000 });
  });
  await teil('online', async () => {
    // Das Paket wie auf einem Webserver: am Handy, am Computer und dunkel
    const zip = path.join(ziel, 'paket.zip');
    await h.einstellung(s, 'Online');
    await h.speicherort(p.app, zip);
    const kennwort = await s.getByLabel('Kennwort für die Online-Pläne').inputValue();
    await s.getByLabel('Einsatzkonzepte und Waldbrandkarten ebenfalls in die Übersicht aufnehmen').check();
    await s.getByRole('button', { name: 'Paket erstellen' }).click();
    await s.getByText('ist erstellt').waitFor({ timeout: 90000 });
    const dateien = fflate.unzipSync(new Uint8Array(fs.readFileSync(zip)));
    fs.rmSync(zip);
    const ARTEN = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png' },
      server = http
        .createServer((q, a) => {
          const n = decodeURIComponent(q.url.split('?')[0]).slice(1) || 'index.html',
            d = Object.entries(dateien).find(([k]) => k === n || k.endsWith('/' + n));
          a.writeHead(d ? 200 : 404, { 'content-type': ARTEN[n.split('.').pop()] || 'application/octet-stream' });
          a.end(d && Buffer.from(d[1]));
        })
        .listen(0, '127.0.0.1');
    await new Promise(r => server.once('listening', r));
    const browser = await chromium.launch({
      executablePath: process.env.CHROMIUM,
      proxy: process.env.HTTPS_PROXY && { server: process.env.HTTPS_PROXY, bypass: '127.0.0.1' }
    });
    const auf = async (name, width, height, colorScheme) => {
      const w = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 2, colorScheme });
      // Der Standort in der Waldbrandkarte ist erfunden
      await w.context().grantPermissions(['geolocation']);
      await w.context().setGeolocation({ longitude: 8.40335, latitude: 47.38375, accuracy: 7 });
      await w.goto(`http://127.0.0.1:${server.address().port}/`);
      const foto = n => w.screenshot({ path: path.join(ziel, `online-${name}-${n}.png`) });
      await w.locator('#kw').fill(kennwort);
      await foto('tor');
      await w.locator('#tor button').click();
      await w.locator('#liste button').first().waitFor();
      await w.waitForTimeout(3000);
      await foto('liste');
      if (width < 1000) {
        await w.locator('[data-a=karte]').click();
        await w.waitForTimeout(4000);
        await foto('karte');
        await w.locator('[data-a=liste]').click();
      }
      await w.locator('.eintrag', { hasText: 'Schulhaus' }).click();
      await w.waitForTimeout(800);
      await foto('plan');
      if (width > 1000) {
        await w.locator('.dokumente a').first().click();
        await w.locator('.seite img').nth(1).waitFor();
        await foto('dossier');
        await w.locator('#heim').click();
        await w.locator('.eintrag', { hasText: 'Ölsperre' }).click();
        await w.waitForTimeout(800);
        await foto('konzept');
      }
      await w.locator('#heim').click();
      await w.locator('.eintrag', { hasText: 'Musterwald' }).click();
      await w.locator('.seite img').waitFor();
      await w.getByRole('button', { name: 'Mein Standort und Planquadrat' }).click();
      await w.locator('.ortkarte canvas').waitFor();
      await w.waitForTimeout(800);
      await foto('standort');
      await w.close();
    };
    await auf('handy', 412, 860, 'light');
    await auf('dunkel', 412, 860, 'dark');
    await auf('computer', 1440, 900, 'light');
    await browser.close();
    server.close();
  });
  await teil('startseite', async () => {
    await s.locator('#nav').getByRole('button', { name: 'Einsatzpläne' }).click();
    await t
      .locator('#b-zurueck')
      .click()
      .catch(() => {});
    await t.getByText('Schulhaus Muster').first().click();
    for (const n of ['Turnhalle Muster', 'Werkhof Muster']) {
      await h.neuerPlan(p, n);
      await h.gespeichert(t);
    }
    await start();
    await s.waitForTimeout(800);
    await bild('startseite');
    await seitenbild('startseite', {
      1: s.locator('#n-offen'),
      2: s.locator('#s-suche'),
      3: s.locator('.werkzeugzeile'),
      4: s.locator('#n-hilfe')
    });
    await s.getByRole('button', { name: 'Einstellungen' }).click();
    await bild('einstellungen');
    await seitenbild('einstellungen', { 1: s.locator('#e-suche'), 2: s.locator('.einstwahl button') });
    await s.locator('#e-inhalt').getByRole('button', { name: 'Lizenz', exact: true }).click();
    await seitenbild('lizenz', { 1: s.locator('#e-schluessel'), 2: s.getByRole('button', { name: 'Eintragen' }) });
    // Kalender mit erfundenen Terminen rund um heute, danach die Karte im dunklen Modus
    const tag = n => {
      const d = new Date();
      d.setDate(d.getDate() + n);
      return d.toLocaleDateString('sv-SE');
    };
    await s.locator('#nav').getByRole('button', { name: 'Einsatzpläne' }).click();
    for (const [name, offen, bis, hinweis, ende] of [
      ['Turnhalle Muster', 'Neuen Schlüssel ins Rohr legen', -4, 'Halle als Notunterkunft belegt', 9],
      ['Werkhof Muster', 'Standort Gasflaschen einzeichnen', 2, 'Tor 2 wegen Umbau gesperrt', 1]
    ]) {
      await t
        .locator('#b-zurueck')
        .click()
        .catch(() => {});
      await t.getByText(name).first().click();
      await t.locator('#teile').getByText('Angaben').click();
      if (!(await t.locator('[name=offen]').isVisible())) await t.locator('[data-karte=auftrag] .bau-auf').click();
      await t.locator('[name=erledigenBis]').fill(tag(bis));
      await t.locator('[name=offen]').fill(offen);
      await t.locator('#b-frist').click();
      await t.locator('.frist input').first().fill(hinweis);
      await t.locator('.frist input[type=date]').fill(tag(ende));
      await h.gespeichert(t);
    }
    await s.locator('#nav').getByRole('button', { name: 'Kalender' }).click();
    await s.waitForTimeout(500);
    await bild('kalender');
    await seitenbild('kalender', {
      1: s.locator('#kalender .filterzeile > :last-child'),
      2: s.locator('#kalender .monat'),
      3: s.locator('#kalender .kalenderteile > .stapel')
    });
    await s.locator('#nav').getByRole('button', { name: 'Offene Punkte' }).click();
    await s.waitForTimeout(500);
    await bild('offen');
    await seitenbild('offene-punkte', {
      1: s.locator('#offen').getByText('Veröffentlichen und prüfen').last(),
      2: s.locator('#o-suche'),
      3: s.locator('#offen').getByText('Schulhaus Muster')
    });
    await modus('Dunkel');
    await s.locator('#nav').getByRole('button', { name: 'Einsatzpläne' }).click();
    await t
      .locator('#b-zurueck')
      .click()
      .catch(() => {});
    await t.getByText('Schulhaus Muster').first().click();
    await t.locator('#teile').getByText('Beides').click();
    await s.waitForTimeout(4000);
    await bild('dunkel');
    await modus('Hell');
  });
  await teil('listen', async () => {
    const zur = async n => {
      await s.locator('#nav').getByRole('button', { name: n }).click();
      await s.waitForTimeout(2500);
    };
    await zur('Einsatzkonzepte');
    await k.locator('#b-zurueck').click();
    await k.locator('#v-liste').waitFor();
    await bild('liste-konzepte');
    await zur('Feuerwehrpläne');
    const zurueck = f.locator('#b-zurueck');
    if (await zurueck.isVisible()) await zurueck.click();
    await bild('liste-feuerwehrplan');
    await zur('Einsatzpläne');
    if (await t.locator('#b-zurueck').isVisible()) await t.locator('#b-zurueck').click();
    await t.locator('#alle').check();
    await t.locator('#b-m-druck').click();
    await bild('liste-einsatzplan');
    await s.keyboard.press('Escape');
    await t.locator('#b-export').click();
    await bild('liste-export');
    await s.keyboard.press('Escape');
    await modus('Dunkel');
    await zur('Einsatzpläne');
    await bild('liste-dunkel');
    await modus('Hell');
  });
  // Was es nur für die Anleitung braucht
  await teil('anleitung', async () => {
    await s.locator('#nav').getByRole('button', { name: 'Einsatzpläne' }).click();
    if (await t.locator('#b-zurueck').isHidden()) await t.getByText('Schulhaus Muster').first().click();
    await t.locator('#teile').getByText('Karte').click();
    await s.keyboard.press('F1');
    await s.waitForTimeout(3000);
    await bild('anleitung');
    await s.locator('#h-zu').click();
    const einst = async n => {
      await h.einstellung(s, n);
      await s.waitForTimeout(1500);
    };
    await s.locator('#nav').getByRole('button', { name: 'Einsatzpläne' }).click();
    if (await t.locator('#b-zurueck').isVisible()) await t.locator('#b-zurueck').click();
    await s.waitForTimeout(3000);
    await seitenbild('liste', {
      1: t.locator('#uk-filter'),
      2: t.locator('#suche'),
      3: t.getByRole('button', { name: /^Filter/ }),
      4: t.locator('#b-export')
    });
    await t.getByRole('button', { name: /^Filter/ }).click();
    await s.waitForTimeout(500);
    await seitenbild('filter', {}, { x: 232, y: 0, width: 1208, height: 620 });
    await s.keyboard.press('Escape');
    await t.locator('#alle').check();
    await seitenbild('auswahl', {}, { x: 232, y: 0, width: 1208, height: 900 });
    await t.locator('#alle').uncheck();
    await h.mehr(t, 'b-import');
    await seitenbild('importieren', {}, t.locator('#d-import'));
    await s.keyboard.press('Escape');
    await h.mehr(t, 'b-mappe');
    await seitenbild('einsatzmappe', {}, t.locator('#d-mappe'));
    await s.keyboard.press('Escape');
    await h.mehr(t, 'b-kliste');
    for (const [f, n, tel] of [
      ['Hauswart', 'Anna Beispiel', '044 000 11 22'],
      ['Elektrizitätswerk', 'Pikett', '044 000 22 33'],
      ['Schulleitung', 'Peter Muster', '044 000 33 44']
    ]) {
      await t.locator('#k-neu').click();
      const nr = await t.locator('#k-tab :focus').evaluate(e => e.closest('[data-id]').dataset.id),
        z = t.locator(`#k-tab [data-id="${nr}"] input`);
      for (const [i, w] of [f, n, tel].entries()) await z.nth(i).fill(w);
    }
    await seitenbild('kontaktliste', { 2: t.locator('#k-neu'), 4: t.locator('#k-ja') }, t.locator('#d-kontakte'));
    await t.locator('#k-ja').click();
    await s.locator('#nav').getByRole('button', { name: 'Ordner drucken' }).click();
    await s.getByRole('button', { name: 'Neues Dossier' }).click();
    await s.waitForTimeout(1500);
    await s.locator('dialog[open]').getByLabel('Name', { exact: true }).fill('Musterwil');
    await seitenbild('dossier', {}, s.locator('dialog[open]'));
    await s.locator('dialog[open]').getByRole('button', { name: 'Speichern' }).click();
    await s.waitForTimeout(1500);
    await seitenbild('ordner', {
      1: s.getByRole('button', { name: 'Neues Dossier' }),
      3: s.getByRole('button', { name: 'Alles drucken' })
    });
    await einst('Online');
    await seitenbild('online-einrichten');
    await einst('Kennwort der Organisation');
    await s
      .locator('#e-inhalt')
      .getByLabel(/^Neues Kennwort/)
      .fill('Gondel-Hafer-Zelt-Marder-Quelle-31');
    await s.getByRole('button', { name: 'Kennwort setzen' }).click();
    await s.waitForTimeout(9000); // die Kurzmeldung verschwindet von selbst
    await s.getByLabel('Bisheriges Kennwort').fill('Gondel-Hafer-Zelt-Marder-Quelle-31');
    await seitenbild('kennwort', { 2: s.getByLabel('Bisheriges Kennwort'), 3: s.getByLabel(/^Neues Kennwort/) });
    await einst('Speicherort');
    await seitenbild('speicherort');
    await einst('Hydranten');
    await t.locator('#b-dienst').click();
    await seitenbild('hydranten');
    await einst('Version und Update');
    await seitenbild('updates');
  });
  for (const n of alle(path.join(o, 'Veröffentlicht')).filter(n => /pdf$/.test(n))) {
    console.log(path.basename(n));
    fs.copyFileSync(n, path.join(ziel, path.basename(n)));
  }
  await p.app.close();
})();
