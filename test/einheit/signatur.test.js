'use strict';
const test = require('node:test'),
  gleich = require('node:assert/strict'),
  crypto = require('node:crypto'),
  fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path'),
  { load } = require('js-yaml'),
  { ordnerSignieren } = require('../../bau/signieren'),
  { pruefen } = require('../../desktop/signatur');

const paar = () => {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('ed25519');
  return [privateKey.export({ type: 'pkcs8', format: 'pem' }), publicKey.export({ type: 'spki', format: 'pem' })];
};
const NEIN = /nicht von Plan118 unterschrieben/;

test('Unterschrift: gilt nur für genau diese Datei, Version und diesen Schlüssel', async t => {
  const o = fs.mkdtempSync(path.join(os.tmpdir(), 'signatur-'));
  t.after(() => fs.rmSync(o, { recursive: true }));
  const datei = path.join(o, 'Plan118.rpm'),
    yml = path.join(o, 'latest-linux.yml'),
    [geheim, oeffentlich] = paar();
  fs.writeFileSync(datei, 'Paket');
  fs.writeFileSync(path.join(o, 'Plan118.deb'), 'anderes');
  const alt =
    "version: 1.1.0\nfiles:\n  - url: Plan118.rpm\n    sha512: aa==\n    size: 5\n  - url: Plan118.deb\n    sha512: bb==\n    size: 7\npath: Plan118.deb\nsha512: bb==\nreleaseDate: '2026-12-28T13:16:26.378Z'\n";
  fs.writeFileSync(yml, alt);
  await ordnerSignieren(o, '1.1.0', geheim, oeffentlich);
  const neu = load(fs.readFileSync(yml, 'utf8')),
    { url: name, signatur } = neu.files[0],
    gut = { datei, version: '1.1.0', name, signatur };
  // Bis auf die Unterschrift bleibt die Datei gleich, damit ältere Versionen sie weiter lesen
  for (const f of neu.files) delete f.signatur;
  gleich.deepEqual(neu, load(alt));

  await pruefen(gut, oeffentlich);
  await gleich.rejects(pruefen({ ...gut, version: '1.2.0' }, oeffentlich), NEIN);
  await gleich.rejects(pruefen({ ...gut, name: 'Plan118.deb' }, oeffentlich), NEIN);
  await gleich.rejects(pruefen({ ...gut, signatur: undefined }, oeffentlich), NEIN);
  await gleich.rejects(pruefen({ ...gut, signatur: '' }, oeffentlich), NEIN);
  await gleich.rejects(pruefen(gut, paar()[1]), NEIN);
  fs.appendFileSync(datei, '!');
  await gleich.rejects(pruefen(gut, oeffentlich), NEIN);
});

test('Release: ohne oder mit fremdem Schlüssel entsteht keine Unterschrift', async t => {
  const o = fs.mkdtempSync(path.join(os.tmpdir(), 'signatur-'));
  t.after(() => fs.rmSync(o, { recursive: true }));
  fs.writeFileSync(path.join(o, 'Plan118.rpm'), 'Paket');
  const yml = 'version: 1.1.0\nfiles:\n  - url: Plan118.rpm\n    sha512: aa==\n';
  fs.writeFileSync(path.join(o, 'latest-linux.yml'), yml);
  await gleich.rejects(ordnerSignieren(o, '1.1.0', '', paar()[1]), /PLAN118_SIGNATUR fehlt/);
  await gleich.rejects(ordnerSignieren(o, '1.1.0', paar()[0], paar()[1]), NEIN);
  gleich.equal(fs.readFileSync(path.join(o, 'latest-linux.yml'), 'utf8'), yml);
});
