'use strict';
/* node test/oberflaeche/alle.js [Reihe …]
   Jede Testreihe läuft in einem eigenen Prozess, unter Linux zwei gleichzeitig. Unter Windows bremst das System verdeckte
   Fenster, darum dort eine nach der anderen. */
const { fork } = require('node:child_process');
const REIHEN = [
  'ordner',
  'einsatzkonzept',
  'feuerwehrplan',
  'uebernahme',
  'kontakte',
  'wechsel',
  'vorgaben',
  'mappe',
  'drive',
  'waldkarten',
  'einsatzinfo',
  'uebersichtskarte',
  'hochwasser',
  'webdav',
  'server',
  'zugang',
  'importieren',
  'konzept-einlesen',
  'uebersicht',
  'gwr',
  'lizenz',
  'anleitung',
  'online'
];

async function reihe(n) {
  try {
    await require('./' + n)(async (name, f) => {
      const z = Date.now();
      await f();
      console.log(`✓ ${n}: ${name} (${Date.now() - z} ms)`);
    });
    process.exit(0);
  } catch (e) {
    console.log(`✗ ${n}: ${e.stack || e}`);
    process.exit(1);
  }
}
async function alle(offen) {
  // Nach «npm ci» wird Electron erst beim ersten Zugriff ausgepackt. Das muss fertig sein, bevor zwei Reihen gleichzeitig starten.
  require('electron');
  let schlecht = 0;
  const einer = async () => {
    for (let n; (n = offen.shift());) {
      const k = fork(__filename, ['--eine', n], { stdio: 'inherit' });
      if (await new Promise(r => k.once('exit', r))) schlecht++;
    }
  };
  await Promise.all(Array.from({ length: process.platform === 'linux' ? 2 : 1 }, einer));
  process.exit(schlecht ? 1 : 0);
}
const wahl = process.argv.slice(2);
if (wahl[0] === '--eine') reihe(wahl[1]);
else {
  const fremd = wahl.filter(n => !REIHEN.includes(n));
  if (fremd.length) throw new Error('Diese Testreihe gibt es nicht: ' + fremd.join(', '));
  alle(REIHEN.filter(n => !wahl.length || wahl.includes(n)));
}
