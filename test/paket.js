'use strict';
/* Prüft das gebaute Programm: Alles, was beim Bauen in «web» liegt, muss auch im Paket stehen. Aufruf nach «npm run paket». */
const fs = require('node:fs'),
  path = require('node:path'),
  asar = require('@electron/asar'),
  wurzel = path.join(__dirname, '..');
const pakete = fs
  .readdirSync(path.join(wurzel, 'ausgabe'), { recursive: true })
  .filter(n => path.basename(n) === 'app.asar')
  .map(n => path.join(wurzel, 'ausgabe', n));
if (!pakete.length) throw new Error('Kein gebautes Programm in «ausgabe»');
const soll = fs
  .readdirSync(path.join(wurzel, 'web'), { recursive: true, withFileTypes: true })
  .filter(d => d.isFile())
  .map(d => path.relative(wurzel, path.join(d.parentPath, d.name)));
for (const p of pakete) {
  const fehlt = soll.filter(n => {
    try {
      return asar.statFile(p, n).size !== fs.statSync(path.join(wurzel, n)).size;
    } catch {
      return true;
    }
  });
  if (fehlt.length) throw new Error(`${path.relative(wurzel, p)}: fehlt oder ist anders: ${fehlt.join(', ')}`);
  console.log(`${path.relative(wurzel, p)}: ${soll.length} Dateien vollständig`);
}
