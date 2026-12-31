'use strict';
const test = require('node:test'),
  gleich = require('node:assert/strict'),
  crypto = require('node:crypto'),
  { lesen } = require('../../desktop/lizenz'),
  { giltFuer, HINWEIS, hinweis, hinweisAb, lizenzStand } = require('../../src/gemeinsam/lizenz.js');

// Schlüssel, wie der Herausgeber sie ausstellt
const neu = () => crypto.generateKeyPairSync('ed25519'),
  oeffentlich = p => p.publicKey.export({ format: 'der', type: 'spki' }).toString('base64'),
  ausstellen = (p, x) => {
    const inhalt = Buffer.from(JSON.stringify(x));
    return `P118-${inhalt.toString('base64url')}.${crypto.sign(null, inhalt, p.privateKey).toString('base64url')}`;
  };
const MUSTER = { nr: '2027-001', name: 'Feuerwehr Musterwil «Süd»', bis: '2028-01-01' };

test('Schlüssel: das Programm liest ihn, auch umgebrochen', () => {
  const d = neu(),
    s = ausstellen(d, MUSTER);
  gleich.deepEqual(lesen(s, oeffentlich(d)), MUSTER);
  gleich.deepEqual(lesen(`\n ${s.match(/.{1,40}/g).join('\r\n')} `, oeffentlich(d)), MUSTER);
});
test('Schlüssel: verändert, fremd, unvollständig oder ohne öffentlichen Schlüssel gilt er nicht', () => {
  const [d, fremd] = [neu(), neu()],
    s = ausstellen(d, MUSTER),
    spaeter = Buffer.from(JSON.stringify({ ...MUSTER, bis: '2099-01-01' })).toString('base64url');
  gleich.throws(() => lesen(s, oeffentlich(fremd)), /nicht gültig/);
  gleich.throws(() => lesen(`P118-${spaeter}.${s.split('.')[1]}`, oeffentlich(d)), /nicht gültig/);
  gleich.throws(() => lesen(s.slice(0, -10), oeffentlich(d)), /nicht gültig/);
  for (const t of ['', undefined, 'P118-abc', 'Hallo']) gleich.throws(() => lesen(t, oeffentlich(d)), /P118-/);
  gleich.throws(() => lesen(s, ''), /noch keine Lizenzschlüssel/);
});
test('Stand: Erinnerung ab 30 Tagen vorher, 60 Tage Nachfrist', () => {
  const l = { bis: '2027-12-31' },
    stand = t => lizenzStand(l, t);
  gleich.equal(lizenzStand(null), 'frei');
  gleich.equal(stand('2027-11-30'), 'gueltig');
  gleich.equal(stand('2027-12-01'), 'bald');
  gleich.equal(stand('2027-12-31'), 'bald');
  gleich.equal(stand('2028-01-01'), 'nachfrist');
  gleich.equal(stand('2028-02-29'), 'nachfrist');
  gleich.equal(stand('2028-03-01'), 'abgelaufen');
  gleich.equal(hinweisAb(l), '2028-03-01');
});
test('Organisation: nur die eigene, die Schreibweise ist egal', () => {
  const l = { name: 'Feuerwehr Übungsdorf-Süd', bis: '2099-01-01' };
  for (const n of [l.name, 'feuerwehr übungsdorf süd ', 'FEUERWEHR UEBUNGSDORF - SUED']) gleich.ok(giltFuer(l, n), n);
  for (const n of ['Feuerwehr Übungsdorf', 'Feuerwehr Musterwil', '', undefined]) gleich.ok(!giltFuer(l, n), n);
  gleich.equal(lizenzStand({ ...l, fremd: true }), 'fremd');
});
test('Hinweis: weg mit gültiger Lizenz, sonst immer da', t => {
  gleich.equal(hinweis(), HINWEIS);
  t.after(() => delete globalThis.parent);
  globalThis.parent = { Huelle: { lizenz: { bis: '2099-01-01' } } };
  gleich.equal(hinweis(), '');
  globalThis.parent.Huelle.lizenz.fremd = true;
  gleich.equal(hinweis(), HINWEIS);
  globalThis.parent.Huelle.lizenz = { bis: '2020-01-01' };
  gleich.equal(hinweis(), HINWEIS);
});
