'use strict';
const test = require('node:test'),
  gleich = require('node:assert/strict'),
  fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path');
const { bereinigt, regLesen, vorgabenLesen } = require('../../desktop/vorgaben');

const hex = t => [...Buffer.from(t + '\0', 'utf16le')].map(b => b.toString(16).padStart(2, '0'));

test('Export der Registrierung: Text mit Umlauten und Pfade mit Variablen, auch über mehrere Zeilen', () => {
  const h = hex('%USERPROFILE%\\Feuerwehr Übung'),
    umbrochen = h.slice(0, 20).join(',') + ',\\\r\n  ' + h.slice(20).join(',');
  gleich.deepEqual(
    regLesen(
      [
        '\uFEFFWindows Registry Editor Version 5.00',
        '',
        '[HKEY_LOCAL_MACHINE\\Software\\Plan118\\Vorgaben]',
        String.raw`"Speicherort"="\\\\server\\Einsatzpläne"`,
        `"Arbeitsordner"=hex(2):${umbrochen}`,
        '"Zahl"=dword:00000001',
        ''
      ].join('\r\n')
    ),
    { speicherort: String.raw`\\server\Einsatzpläne`, arbeitsordner: '%USERPROFILE%\\Feuerwehr Übung' }
  );
});
test('Vorgaben: Variablen ausschreiben, unvollständige Angaben weglassen, Updates ausschalten', () => {
  const umgebung = { OneDrive: 'C:\\Users\\anna\\OneDrive' };
  gleich.deepEqual(bereinigt({ speicherort: ' %onedrive%\\Feuerwehr ', updates: 'aus' }, umgebung), {
    speicherort: 'C:\\Users\\anna\\OneDrive\\Feuerwehr',
    updates: false
  });
  gleich.deepEqual(bereinigt({ arbeitsordner: '/a' }, {}), { updates: true });
  gleich.deepEqual(bereinigt({ arbeitsordner: '/a', veroeffentlichungsordner: '$NICHTS/b' }, {}), {
    arbeitsordner: '/a',
    veroeffentlichungsordner: '$NICHTS/b',
    updates: true
  });
  gleich.deepEqual(bereinigt({ speicherort: 5, updates: 'ein' }, {}), { updates: true });
});
test('Datei mit Vorgaben: fehlt sie oder ist sie beschädigt, gilt keine', async t => {
  const d = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'plan118-vorgaben-')), 'vorgaben.json');
  t.mock.method(console, 'error', () => {});
  gleich.deepEqual(await vorgabenLesen(d), { updates: true });
  fs.writeFileSync(d, '{"Speicherort":"/srv/feuerwehr"}');
  gleich.deepEqual(await vorgabenLesen(d), { speicherort: '/srv/feuerwehr', updates: true });
  fs.writeFileSync(d, '{');
  gleich.deepEqual(await vorgabenLesen(d), { updates: true });
});
