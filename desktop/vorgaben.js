'use strict';
/* Vorgaben der IT: Ordner und Umgang mit Updates, für alle Benutzer eines Computers.
   Windows: Registrierung «Software\Plan118\Vorgaben», zuerst HKLM, dann HKCU. Der Installer schreibt sie aus seinen Schaltern.
   Linux: /etc/plan118/vorgaben.json. Lesbar für alle, änderbar nur für die Verwaltung des Computers. */
const { execFile } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const DATEI = '/etc/plan118/vorgaben.json';
const SCHLUESSEL = String.raw`Software\Plan118\Vorgaben`;
const NAMEN = ['speicherort', 'arbeitsordner', 'veroeffentlichungsordner', 'updates'];

// Inhalt einer .reg-Datei. Namen in Kleinbuchstaben, REG_SZ und REG_EXPAND_SZ (hex(2), UTF-16) werden zu Text.
function regLesen(text) {
  const werte = {};
  for (const z of text.replace(/\\\r?\n\s*/g, '').split(/\r?\n/)) {
    const [, name, sz, hex] = /^"([^"]+)"=(?:"(.*)"|hex\(2\):([0-9a-f,]*))$/i.exec(z) || [];
    if (!name) continue;
    werte[name.toLowerCase()] =
      sz === undefined
        ? Buffer.from(hex.replaceAll(',', ''), 'hex').toString('utf16le').replace(/\0+$/, '')
        : sz.replace(/\\(["\\])/g, '$1');
  }
  return werte;
}
/* «reg export» schreibt UTF-16. Die Ausgabe von «reg query» käme im Zeichensatz der Konsole, und Umlaute gingen verloren. */
function ausRegistrierung(wurzel) {
  const datei = path.join(os.tmpdir(), `plan118-${crypto.randomUUID()}.reg`),
    reg = path.join(process.env.SystemRoot || String.raw`C:\Windows`, 'System32', 'reg.exe');
  return new Promise(fertig =>
    execFile(
      reg,
      ['export', `${wurzel}\\${SCHLUESSEL}`, datei, '/y', '/reg:64'],
      { windowsHide: true, timeout: 5000 },
      () => {
        try {
          fertig(regLesen(fs.readFileSync(datei, 'utf16le')));
        } catch {
          fertig({}); // Es gibt keine Vorgaben
        } finally {
          fs.rmSync(datei, { force: true });
        }
      }
    )
  );
}
function ausDatei(datei) {
  try {
    const werte = JSON.parse(fs.readFileSync(datei, 'utf8'));
    return Object.fromEntries(Object.entries(werte).map(([k, w]) => [k.toLowerCase(), w]));
  } catch (e) {
    if (e.code !== 'ENOENT') console.error(datei, e.message);
    return {};
  }
}
// %OneDrive%\Feuerwehr oder $HOME/Feuerwehr: Jeder Benutzer hat seinen eigenen Pfad
const ausgeschrieben = (pfad, umgebung) =>
  pfad.replace(/%([^%]+)%|\$\{?(\w+)\}?/g, (ganz, win, linux) => {
    const name = (win || linux).toLowerCase(),
      treffer = Object.keys(umgebung).find(k => k.toLowerCase() === name);
    return treffer ? umgebung[treffer] : ganz;
  });

function bereinigt(werte, umgebung = process.env) {
  const v = {};
  for (const k of NAMEN)
    if (typeof werte[k] === 'string' && werte[k].trim()) v[k] = ausgeschrieben(werte[k].trim(), umgebung);
  // Mit einem gemeinsamen Speicherort sind die beiden einzelnen Ordner überflüssig, der Arbeitsordner braucht sein Gegenstück
  if (v.speicherort || !v.arbeitsordner || !v.veroeffentlichungsordner) {
    delete v.arbeitsordner;
    delete v.veroeffentlichungsordner;
  }
  return { ...v, updates: !/^(aus|0|nein|off)$/i.test(v.updates || '') };
}
async function vorgabenLesen(testdatei) {
  if (testdatei || process.platform !== 'win32') return bereinigt(ausDatei(testdatei || DATEI));
  const [computer, benutzer] = await Promise.all(['HKLM', 'HKCU'].map(ausRegistrierung));
  return bereinigt({ ...benutzer, ...computer });
}
module.exports = { bereinigt, regLesen, vorgabenLesen };
