'use strict';
const test = require('node:test'),
  gleich = require('node:assert/strict');
const lade = import('../../src/teile/anmeldung.js');
test('Anmeldung: Kopf nur mit Benutzer, Umlaute als UTF-8', async () => {
  const { anmeldeKopf } = await lade;
  gleich.deepEqual(anmeldeKopf({ user: '' }), {});
  gleich.equal(
    Buffer.from(anmeldeKopf({ user: ' anna ', pass: 'schlüssel' }).Authorization.slice(6), 'base64').toString(),
    'anna:schlüssel'
  );
  gleich.equal(Buffer.from(anmeldeKopf({ user: 'anna' }).Authorization.slice(6), 'base64').toString(), 'anna:');
});
test('Anmeldung: Hinweis nur bei Passwort über http', async () => {
  const { offenHinweis } = await lade;
  gleich.match(offenHinweis({ user: 'anna', url: 'http://karten.example/wfs' }), /unverschlüsselt/);
  gleich.equal(offenHinweis({ user: 'anna', url: 'https://karten.example/wfs' }), '');
  gleich.equal(offenHinweis({ user: '', url: 'http://karten.example/wfs' }), '');
});
