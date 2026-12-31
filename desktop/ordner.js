'use strict';
// Speicherort «Ordner»: lokale Festplatte, Netzlaufwerk oder ein Ordner, den ein Cloud-Programm abgleicht.
const fs = require('node:fs/promises');
const path = require('node:path');
const { AblageFehler, VERSTECKT, nichtGefunden, pruefeTeile } = require('./fehler');

const warte = ms => new Promise(r => setTimeout(r, ms));
let zaehler = 0;

class OrdnerAblage {
  constructor(basis) {
    this.basis = basis;
  }

  pfad(teile) {
    if (process.platform === 'win32' && teile.some(t => /[<>:"|?*]/.test(t)))
      throw new AblageFehler('TypeError', 'Dieser Name ist unter Windows nicht erlaubt.');
    return path.join(this.basis, ...pruefeTeile(teile));
  }

  async fange(name, f) {
    try {
      return await f();
    } catch (e) {
      if (e.code === 'ENOENT' || e.code === 'ENOTDIR') throw nichtGefunden(name);
      if (e.code === 'ENOTEMPTY') throw new AblageFehler('InvalidModificationError', 'Der Ordner ist nicht leer.');
      if (e.code === 'EACCES' || e.code === 'EPERM')
        throw new AblageFehler('NotAllowedError', `Kein Schreibrecht oder Datei in Gebrauch: ${name}`);
      throw e;
    }
  }

  liste(teile) {
    return this.fange(teile.at(-1) || this.basis, async () => {
      const l = await fs.readdir(this.pfad(teile), { withFileTypes: true });
      return l
        .filter(e => !VERSTECKT.test(e.name) && (e.isFile() || e.isDirectory()))
        .map(e => ({ name: e.name, art: e.isDirectory() ? 'ordner' : 'datei' }));
    });
  }

  art(teile) {
    return this.fange(teile.at(-1) || this.basis, async () => {
      const s = await fs.stat(this.pfad(teile));
      return s.isDirectory() ? 'ordner' : 'datei';
    });
  }

  lesen(teile) {
    return this.fange(teile.at(-1), async () => {
      const p = this.pfad(teile);
      const [inhalt, s] = await Promise.all([fs.readFile(p), fs.stat(p)]);
      return { inhalt, geaendert: Math.round(s.mtimeMs) };
    });
  }

  ordner(teile) {
    return this.fange(teile.at(-1), () => fs.mkdir(this.pfad(teile), { recursive: true }).then(() => {}));
  }

  // Zuerst daneben schreiben, dann umbenennen. So bleibt bei einem Absturz die alte Fassung ganz.
  schreiben(teile, inhalt) {
    return this.fange(teile.at(-1), async () => {
      const ziel = this.pfad(teile),
        neben = path.join(path.dirname(ziel), `.plan118-${process.pid}-${++zaehler}.tmp`);
      try {
        await fs.writeFile(neben, inhalt);
        for (let i = 0; ; i++) {
          try {
            await fs.rename(neben, ziel);
            return;
          } catch (e) {
            // Virenschutz und Abgleichprogramme halten Dateien unter Windows kurz fest
            if (!['EPERM', 'EACCES', 'EBUSY'].includes(e.code) || i >= 6) throw e;
            await warte(80 * 2 ** i);
          }
        }
      } catch (e) {
        await fs.rm(neben, { force: true }).catch(() => {});
        throw e;
      }
    });
  }

  // Legt die Datei nur an, wenn es sie noch nicht gibt. Liefert true, wenn sie jetzt uns gehört.
  neu(teile, inhalt) {
    return this.fange(teile.at(-1), async () => {
      try {
        await fs.writeFile(this.pfad(teile), inhalt, { flag: 'wx' });
        return true;
      } catch (e) {
        if (e.code === 'EEXIST') return false;
        throw e;
      }
    });
  }

  loeschen(teile) {
    return this.fange(teile.at(-1), async () => {
      if (!teile.length) throw new AblageFehler('TypeError', 'Der Speicherort selbst wird nie gelöscht.');
      const p = this.pfad(teile),
        s = await fs.stat(p);
      if (s.isDirectory()) await fs.rmdir(p);
      else await fs.unlink(p);
    });
  }
}
module.exports = { OrdnerAblage };
