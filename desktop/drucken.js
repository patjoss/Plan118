'use strict';
/* Macht aus einer fertigen HTML-Seite ein PDF. Das Fenster ist unsichtbar, führt keine Skripte aus und darf nichts laden,
   weder aus dem Internet noch vom Computer. Schrift und Bilder stecken in der Seite. */
const { BrowserWindow, app, session } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
const { fileURLToPath } = require('node:url');

let zuletzt = Promise.resolve(),
  erlaubt = '';
// Pfade vergleichen, nicht Adressen: «~» in Windows-Kurznamen steht je nach Fassung verschieden in der Adresse
function istBlatt(url) {
  try {
    return path.resolve(fileURLToPath(url)) === erlaubt;
  } catch {
    return false; // keine Datei auf diesem Computer
  }
}
function sitzung() {
  const s = session.fromPartition('drucken'); // nur im Arbeitsspeicher
  s.webRequest.onBeforeRequest((d, f) => f({ cancel: !d.url.startsWith('data:') && !istBlatt(d.url) }));
  s.setPermissionRequestHandler((_, __, f) => f(false));
  return s;
}
async function eines(html) {
  const ordner = await fs.mkdtemp(path.join(app.getPath('temp'), 'plan118-druck-')),
    datei = path.join(ordner, 'blatt.html');
  let w;
  try {
    await fs.writeFile(datei, html, { mode: 0o600 });
    erlaubt = path.resolve(datei);
    w = new BrowserWindow({
      show: false,
      webPreferences: {
        session: sitzung(),
        sandbox: true,
        contextIsolation: true,
        javascript: false,
        webviewTag: false
      }
    });
    w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    w.webContents.on('will-navigate', e => e.preventDefault());
    await w.loadFile(erlaubt);
    return await w.webContents.printToPDF({ printBackground: true, preferCSSPageSize: true });
  } finally {
    w?.destroy();
    await fs.rm(ordner, { recursive: true, force: true });
  }
}
// Eines nach dem anderen: Grosse Karten brauchen viel Arbeitsspeicher
exports.drucken = html => {
  if (typeof html !== 'string') throw new Error('Es gibt nichts zu drucken.');
  const p = zuletzt.then(() => eines(html));
  zuletzt = p.catch(() => {});
  return p;
};
