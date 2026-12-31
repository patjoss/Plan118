'use strict';
// Dieselben Prüfungen für alle Speicherorte: Ordner, Google Drive und WebDAV
const test = require('node:test'),
  gleich = require('node:assert/strict'),
  fs = require('node:fs/promises'),
  os = require('node:os'),
  path = require('node:path');
const { OrdnerAblage } = require('../../desktop/ordner'),
  { DriveKonto, DriveAblage, zugangLesen } = require('../../desktop/drive'),
  { DavAblage, DavKonto } = require('../../desktop/webdav'),
  nachbau = require('../drive-nachbau'),
  davNachbau = require('../webdav-nachbau'),
  { Nummern: N } = require('../../src/gemeinsam/nummern.js');
const text = async (a, t) => Buffer.from((await a.lesen(t)).inhalt).toString();
const konto = (g, mehr) =>
  new DriveKonto({
    zugang: { id: 'c', geheimnis: 's' },
    token: { refresh: 'dauer-1', mail: '' },
    adressen: g.adressen,
    ...mehr
  });
// Griff wie in gemeinsam/ablage.js, damit die Reservation mit der echten Ablage geprüft wird
const griff = (a, teile) => ({
  neu: (n, x) => a.neu([...teile, n], Buffer.from(x)),
  removeEntry: n => a.loeschen([...teile, n]),
  getFileHandle: async n => ({
    getFile: async () => {
      const t = await text(a, [...teile, n]);
      return { text: async () => t };
    }
  })
});

const ARTEN = {
  async Ordner(t) {
    const d = await fs.mkdtemp(path.join(os.tmpdir(), 'plan118-'));
    t.after(() => fs.rm(d, { recursive: true }));
    return () => new OrdnerAblage(d);
  },
  async 'Google Drive'(t) {
    const g = await nachbau();
    t.after(() => g.zu());
    return () => new DriveAblage(konto(g), 'root');
  },
  // PLAN118_WEBDAV=http://127.0.0.1:…/ prüft gegen einen richtigen Server (Benutzer anna, Kennwort geheim-äöü)
  async WebDAV(t) {
    const g = process.env.PLAN118_WEBDAV
      ? { adresse: process.env.PLAN118_WEBDAV, name: 'anna', kennwort: 'geheim-äöü', zu() {} }
      : await davNachbau();
    t.after(() => g.zu());
    const zugang = await DavKonto.anmelden(g),
      wurzel = ['Feuerwehr Ü ' + Date.now()],
      lager = await fs.mkdtemp(path.join(os.tmpdir(), 'plan118-'));
    t.after(() => fs.rm(lager, { recursive: true }));
    await new DavAblage(new DavKonto({ zugang }), []).ordner(wurzel);
    let n = 0;
    return () => new DavAblage(new DavKonto({ zugang, lager: path.join(lager, String(++n)) }), wurzel);
  }
};
for (const [art, machen] of Object.entries(ARTEN))
  test(art, async t => {
    const person = await machen(t),
      a = person();
    await t.test('schreiben, lesen, auflisten', async () => {
      await a.ordner(['daten', 'tief']);
      await a.schreiben(['daten', 'a.json'], Buffer.from('eins'));
      await a.schreiben(['daten', 'a.json'], Buffer.from('zwei'));
      await a.schreiben(['daten', 'leer.json'], Buffer.alloc(0));
      gleich.equal(await text(a, ['daten', 'a.json']), 'zwei');
      gleich.equal(await text(a, ['daten', 'leer.json']), '');
      gleich.deepEqual(
        (await a.liste(['daten'])).sort((x, y) => x.name.localeCompare(y.name)),
        [
          { name: 'a.json', art: 'datei' },
          { name: 'leer.json', art: 'datei' },
          { name: 'tief', art: 'ordner' }
        ]
      );
    });
    await t.test('Fehlendes meldet NotFoundError', async () => {
      for (const f of [
        () => a.lesen(['daten', 'x']),
        () => a.liste(['nichts']),
        () => a.schreiben(['nichts', 'x'], Buffer.from('')),
        () => a.loeschen(['x']),
        () => a.art(['x'])
      ])
        await gleich.rejects(f, { name: 'NotFoundError' });
    });
    await t.test('Pfade führen nie aus dem Speicherort hinaus', async () => {
      for (const p of [['..', 'x'], ['a/b'], ['a\\b'], [''], ['.']]) await gleich.rejects(a.lesen(p), /Ungültig/);
      await gleich.rejects(a.loeschen([]), /nie gelöscht/);
    });
    await t.test('volle Ordner bleiben stehen', async () => {
      await gleich.rejects(a.loeschen(['daten']), { name: 'InvalidModificationError' });
      await a.loeschen(['daten', 'tief']);
      await gleich.rejects(a.art(['daten', 'tief']), { name: 'NotFoundError' });
    });
    await t.test('gleichzeitig angelegt gewinnt genau einer', async () => {
      await a.ordner(['nummern']);
      const leute = Array.from({ length: 6 }, person),
        r = await Promise.all(leute.map((p, i) => p.neu(['nummern', 'EP_1.json'], Buffer.from('p' + i))));
      gleich.ok(r.filter(Boolean).length <= 1);
      gleich.equal((await person().liste(['nummern'])).length, r.filter(Boolean).length);
      if (r.includes(true)) gleich.equal(await text(person(), ['nummern', 'EP_1.json']), 'p' + r.indexOf(true));
    });
    await t.test('Reservation: eine Nummer, eine Person', async () => {
      const [x, y] = [person(), person()].map(p => griff(p, ['nummern']));
      gleich.deepEqual(await N.reservieren(x, 'EP', '8953-0007', 'u1', 'Anna'), { gut: true });
      gleich.deepEqual(await N.reservieren(x, 'EP', '8953-0007', 'u1', 'Anna'), { gut: true });
      gleich.deepEqual(await N.reservieren(y, 'EP', '8953-007', 'u2', 'Beat'), { gut: false, von: 'Anna' });
      gleich.deepEqual(await N.reservieren(y, 'FP', '8953-007', 'u2', 'Beat'), { gut: true });
      await N.freigeben(y, 'EP', '8953-007', 'u2');
      gleich.equal((await N.reservieren(y, 'EP', '8953-007', 'u2')).gut, false);
      await N.freigeben(x, 'EP', '8953-0007', 'u1');
      gleich.equal((await N.reservieren(y, 'EP', '8953-007', 'u2')).gut, true);
      await a.schreiben(
        ['nummern', 'EP_8953-9.json'],
        Buffer.from(JSON.stringify({ uid: 'alt', zeit: '2020-01-01T00:00:00Z' }))
      );
      gleich.equal((await N.reservieren(griff(person(), ['nummern']), 'EP', '8953-0009', 'u3')).gut, true);
    });
  });

test('Ordner: keine halben Dateien und keine Hilfsdateien in der Liste', async t => {
  const d = await fs.mkdtemp(path.join(os.tmpdir(), 'plan118-'));
  t.after(() => fs.rm(d, { recursive: true }));
  const a = new OrdnerAblage(d);
  await Promise.all(Array.from({ length: 20 }, (_, i) => a.schreiben(['x.json'], Buffer.from(String(i).repeat(5000)))));
  await fs.writeFile(path.join(d, 'desktop.ini'), '');
  await fs.writeFile(path.join(d, '.DS_Store'), '');
  gleich.deepEqual(await a.liste([]), [{ name: 'x.json', art: 'datei' }]);
  gleich.deepEqual(
    (await fs.readdir(d)).filter(n => n.endsWith('.tmp')),
    []
  );
  gleich.match(await text(a, ['x.json']), /^(\d+?)\1+$/);
});

test('Google Drive', async t => {
  const g = await nachbau();
  t.after(() => g.zu());
  await t.test('Anmeldung mit PKCE, Abmeldung', async () => {
    let da = null;
    const k = new DriveKonto({
      zugang: { id: 'c', geheimnis: 's' },
      adressen: g.adressen,
      speichern: x => {
        da = x;
      }
    });
    gleich.equal(
      await k.anmelden(u => {
        gleich.match(u, /code_challenge_method=S256/);
        return fetch(u);
      }),
      'test@feuerwehr-musterwil.example'
    );
    gleich.equal(da.refresh, 'dauer-1');
    await k.abmelden();
    gleich.equal(da, null);
    gleich.equal(k.angemeldet, false);
  });
  await t.test('fremde Antwort ohne richtigen Zustand zählt nicht', async () => {
    const k = new DriveKonto({ zugang: { id: 'c' }, adressen: g.adressen });
    await gleich.rejects(
      k.anmelden(
        async u => {
          const z = new URL(u).searchParams.get('redirect_uri');
          gleich.equal((await fetch(z + '/?state=falsch&code=x')).status, 400);
        },
        { frist: 300 }
      ),
      /zu lange/
    );
  });
  await t.test('abgelaufene Anmeldung wird verständlich gemeldet', async () => {
    await gleich.rejects(new DriveAblage(konto(g, { token: { refresh: 'alt' } }), 'root').liste([]), {
      name: 'AnmeldungFehler',
      message: /neu anmelden/
    });
  });
  await t.test('gleiche Namen bleiben beide sichtbar, der ältere behält ihn', async () => {
    const o = g.anlegen('doppelt');
    g.anlegen('EP_1.json', o, 'alt');
    g.anlegen('EP_1.json', o, 'neu');
    const a = new DriveAblage(konto(g), o);
    gleich.deepEqual(
      (await a.liste([])).map(x => x.name),
      ['EP_1.json', 'EP_1 (2).json']
    );
    gleich.equal(await text(a, ['EP_1.json']), 'alt');
    gleich.equal(await text(a, ['EP_1 (2).json']), 'neu');
    await a.loeschen(['EP_1.json']);
    gleich.equal(await text(a, ['EP_1.json']), 'neu');
  });
  await t.test('ein Speicherort im Papierkorb wird gemeldet statt leer gezeigt', async () => {
    const o = g.anlegen('Arbeitsordner');
    g.dateien.get(o).trashed = true;
    const a = new DriveAblage(konto(g), o);
    await gleich.rejects(a.liste([]), { name: 'PapierkorbFehler', message: /«Arbeitsordner» liegt .* im Papierkorb/ });
    g.dateien.get(o).trashed = false;
    gleich.deepEqual(await a.liste([]), []);
  });
  await t.test('frisch gelesen gilt sofort, was jemand anderes gespeichert hat', async () => {
    const o = g.anlegen('zuZweit');
    g.anlegen('einstellungen.json', o, 'alt');
    const a = new DriveAblage(konto(g), o),
      b = new DriveAblage(konto(g), o);
    gleich.equal(await text(a, ['einstellungen.json']), 'alt');
    await b.schreiben(['einstellungen.json'], Buffer.from('neu'));
    gleich.equal(Buffer.from((await a.lesen(['einstellungen.json'], true)).inhalt).toString(), 'neu');
  });
  await t.test('gelöscht heisst Papierkorb', async () => {
    const id = g.anlegen('weg.json', 'root', 'x');
    await new DriveAblage(konto(g), 'root').loeschen(['weg.json']);
    gleich.equal(g.dateien.get(id).trashed, true);
  });
  await t.test('Bremse von Google: wartet und versucht es nochmals, legt aber nichts doppelt an', async () => {
    const o = g.anlegen('bremse'),
      a = new DriveAblage(konto(g), o);
    let n = 0;
    g.stoeren(q => (q.method === 'POST' && n++ < 2 ? { status: 429 } : null));
    await a.schreiben(['a.json'], Buffer.from('x'));
    gleich.equal((await a.liste([])).length, 1);
    g.stoeren(q => (q.method === 'POST' ? { status: 500 } : null));
    const vorher = g.rufe.length;
    await gleich.rejects(a.schreiben(['b.json'], Buffer.from('x')), /Fehler 500/);
    gleich.equal(g.rufe.slice(vorher).filter(r => r.startsWith('POST')).length, 1);
    g.stoeren(null);
  });
  await t.test('abgelaufener Zugang wird erneuert', async () => {
    const a = new DriveAblage(konto(g), 'root');
    await a.liste([]);
    g.token = 'zugang-2';
    a.konto.listen.clear();
    gleich.ok((await a.liste([])).length);
  });
  await t.test('unveränderte Dateien kommen aus dem Zwischenspeicher', async () => {
    const d = await fs.mkdtemp(path.join(os.tmpdir(), 'plan118-'));
    t.after(() => fs.rm(d, { recursive: true }));
    g.anlegen('gross.json', 'root', 'inhalt');
    const zahl = () => g.rufe.filter(r => /GET \/drive\/v3\/files\/d/.test(r)).length;
    const a = new DriveAblage(konto(g, { lager: d }), 'root'),
      v = zahl();
    await text(a, ['gross.json']);
    await text(a, ['gross.json']);
    gleich.equal(zahl() - v, 1);
    await a.schreiben(['gross.json'], Buffer.from('anders'));
    gleich.equal(await text(a, ['gross.json']), 'anders');
    gleich.equal(zahl() - v, 1); // auch das selbst Geschriebene ist schon da
  });
  await t.test('Arbeit im Ordner wartet nicht auf Google, Änderungen anderer kommen trotzdem an', async () => {
    const o = g.anlegen('tempo'),
      d = g.anlegen('daten', o),
      fremd = g.anlegen('a.json', d, 'eins'),
      a = new DriveAblage(konto(g), o),
      weg = ['daten', 'a.json'];
    t.after(() => a.konto.ruhen());
    gleich.equal(await text(a, weg), 'eins');
    g.verzug = 300;
    // Das Schreiben meldet den neuen Stand, ohne den Ordner nochmals zu lesen
    await a.schreiben(['daten', 'b.json'], Buffer.from('neu'));
    let zeit = Date.now();
    gleich.deepEqual((await a.liste(['daten'])).map(e => e.name).sort(), ['a.json', 'b.json']);
    gleich.ok(Date.now() - zeit < 100);
    g.anlegen('c.json', d, 'von jemand anderem');
    g.dateien.get(fremd).inhalt = Buffer.from('zwei');
    await new Promise(r => setTimeout(r, 4500));
    zeit = Date.now();
    gleich.equal((await a.liste(['daten'])).length, 3);
    gleich.ok(Date.now() - zeit < 100);
    gleich.equal(await text(a, weg), 'zwei');
    // Nach einer Pause werden die bekannten Ordner gleichzeitig gefragt
    a.konto.ruhen();
    a.geprueft = null;
    for (const e of a.konto.listen.values()) Object.assign(e, { zeit: 0, neue: null });
    zeit = Date.now();
    await a.liste(['daten']);
    gleich.ok(Date.now() - zeit < 550);
    g.verzug = 0;
  });
});
test('Google Drive lehnt ab: warten bei einer Bremse, sonst den Grund nennen', async t => {
  const g = await nachbau();
  t.after(() => g.zu());
  g.anlegen('a.json', 'root', 'eins');
  const k = konto(g),
    a = new DriveAblage(k, 'root'),
    lesen = q => q.method === 'GET' && /files\/d/.test(q.url);
  t.after(() => k.ruhen());
  k.pause = 1;
  let n = 0;
  // Ohne lesbaren Grund, wie die Webseite, die Google bei sehr vielen Anfragen schickt
  g.stoeren(q => (lesen(q) && n++ < 6 ? { status: 403 } : null));
  gleich.equal(await text(a, ['a.json']), 'eins');
  gleich.equal(n, 7);
  g.stoeren(q => (lesen(q) ? { status: 403 } : null));
  await gleich.rejects(text(a, ['a.json']), /bremst gerade/);
  n = 0;
  g.stoeren(q =>
    lesen(q) && ++n ? { status: 403, koerper: { error: { errors: [{ reason: 'cannotDownloadFile' }] } } } : null
  );
  await gleich.rejects(text(a, ['a.json']), e => e.name === 'NotAllowedError' && /cannotDownloadFile/.test(e.message));
  gleich.equal(n, 1);
});
test('Zugangsdatei', () => {
  gleich.equal(zugangLesen('{"installed":{"client_id":"a","client_secret":"b"}}').id, 'a');
  gleich.throws(() => zugangLesen('{"web":{}}'), /Desktop-App/);
  gleich.throws(() => zugangLesen('x'), /keine Zugangsdatei/);
});
