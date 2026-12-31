'use strict';
const test = require('node:test'),
  gleich = require('node:assert/strict'),
  fs = require('node:fs/promises'),
  os = require('node:os'),
  path = require('node:path'),
  { DavAblage, DavKonto, adresseLesen, antwortLesen } = require('../../desktop/webdav'),
  nachbau = require('../webdav-nachbau');

test('Adresse: nur verschlüsselt, ausser auf dem eigenen Computer', () => {
  gleich.equal(adresseLesen('cloud.example.ch'), 'https://cloud.example.ch/');
  gleich.equal(adresseLesen(' https://a:b@cloud.example.ch/dav?x=1 '), 'https://cloud.example.ch/dav/');
  gleich.equal(adresseLesen('http://127.0.0.1:8080'), 'http://127.0.0.1:8080/');
  gleich.throws(() => adresseLesen('http://cloud.example.ch'), /https/);
  gleich.throws(() => adresseLesen('ftp://cloud.example.ch'), /https/);
  gleich.throws(() => adresseLesen('https://'), /keine gültige/);
});
test('Antworten verschiedener Server', () => {
  const l = antwortLesen(
    `<?xml version="1.0"?><D:multistatus xmlns:D="DAV:" xmlns:x="andere"><D:response><D:href>https://h/dav/Ver%C3%B6ffentlicht/</D:href><D:propstat><D:prop><D:resourcetype><D:collection/></D:resourcetype></D:prop></D:propstat><D:propstat><D:prop><D:getetag/></D:prop><D:status>HTTP/1.1 404 Not Found</D:status></D:propstat></D:response>
    <D:response><D:href>/dav/a%20%26%20b.json</D:href><D:propstat><D:prop><x:collection/><D:resourcetype/><D:getetag><![CDATA["1-a"]]></D:getetag></D:prop></D:propstat></D:response></D:multistatus>`,
    'https://h/dav/'
  );
  gleich.deepEqual(l, [
    { teile: ['dav', 'Veröffentlicht'], ordner: true, etag: '' },
    { teile: ['dav', 'a & b.json'], ordner: false, etag: '"1-a"' }
  ]);
});
test('Anmelden findet die Adresse von Nextcloud, ein falsches Kennwort wird nur einmal versucht', async t => {
  const g = await nachbau();
  t.after(() => g.zu());
  const z = await DavKonto.anmelden(g);
  gleich.equal(z.adresse, g.adresse + 'remote.php/webdav/');
  await gleich.rejects(DavKonto.anmelden({ ...g, kennwort: 'falsch' }), { name: 'AnmeldungFehler' });
  g.kennwort = 'geändert';
  const a = new DavAblage(new DavKonto({ zugang: z }), []);
  g.log.length = 0;
  for (let i = 0; i < 3; i++) await gleich.rejects(a.liste([]), { name: 'AnmeldungFehler' });
  gleich.equal(g.log.length, 1);
});
test('Kein WebDAV, nicht erreichbar oder umgeleitet', async () => {
  const mit = fetch => DavKonto.anmelden({ adresse: 'https://h', name: 'a', kennwort: 'b', fetch });
  await gleich.rejects(
    mit(async () => new Response('<html>', { status: 200 })),
    /antwortet kein WebDAV/
  );
  await gleich.rejects(
    mit(async (u, o) => {
      gleich.equal(o.redirect, 'error');
      throw new TypeError('x');
    }),
    { name: 'NetzFehler' }
  );
});
test('Ein Server, der «nur wenn frei» nicht kennt, wird nicht genommen', async t => {
  for (const bedingt of [true, false]) {
    const g = await nachbau({ bedingt });
    t.after(() => g.zu());
    const a = new DavAblage(new DavKonto({ zugang: await DavKonto.anmelden(g) }), []);
    if (bedingt) await a.eignung();
    else await gleich.rejects(a.eignung(), /dieselbe Plannummer/);
    gleich.deepEqual([...g.dateien.keys()], ['']); // nichts bleibt liegen
  }
});
test('Zwischenspeicher: unveränderte Pläne lädt niemand zweimal, geänderte sofort', async t => {
  const g = await nachbau(),
    lager = await fs.mkdtemp(path.join(os.tmpdir(), 'plan118-'));
  t.after(() => g.zu());
  t.after(() => fs.rm(lager, { recursive: true }));
  const zugang = await DavKonto.anmelden(g),
    a = new DavAblage(new DavKonto({ zugang, lager }), []),
    b = new DavAblage(new DavKonto({ zugang }), []),
    text = async (...x) => String((await a.lesen(...x)).inhalt);
  for (let i = 0; i < 5; i++) await b.neu([`${i}.json`], 'alt');
  for (let i = 0; i < 5; i++) gleich.equal(await text([`${i}.json`]), 'alt');
  g.log.length = 0;
  for (let i = 0; i < 5; i++) gleich.equal(await text([`${i}.json`]), 'alt');
  gleich.equal(g.log.length, 1); // nur die Ordnerliste
  await b.schreiben(['0.json'], 'neu');
  gleich.equal(await text(['0.json'], true), 'neu');
  // Eine beschädigte Datei im Zwischenspeicher zählt nicht
  for (const n of await fs.readdir(lager)) await fs.appendFile(path.join(lager, n), 'x');
  gleich.equal(await text(['1.json']), 'alt');
});
test('Eine übrig gebliebene Sperre blockiert nicht für immer', async t => {
  const g = await nachbau();
  t.after(() => g.zu());
  const a = new DavAblage(new DavKonto({ zugang: await DavKonto.anmelden(g) }), []);
  g.dateien.set('.x.json.sperre', null);
  t.mock.timers.enable({ apis: ['Date'] });
  const lauf = a.neu(['x.json'], 'neu');
  t.mock.timers.tick(16000);
  gleich.equal(await lauf, true);
  gleich.deepEqual([...g.dateien.keys()], ['', 'x.json']);
});
test('Fehlt der Speicherort, sieht es nicht nach einem leeren Bestand aus', async t => {
  const g = await nachbau();
  t.after(() => g.zu());
  const a = new DavAblage(new DavKonto({ zugang: await DavKonto.anmelden(g) }), ['Weg']);
  await gleich.rejects(a.liste([]), { name: 'OrdnerFehler' });
  await gleich.rejects(a.ordner(['daten']), { name: 'OrdnerFehler' });
});
