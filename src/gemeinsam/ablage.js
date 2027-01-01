/* Zugriff auf den Speicherort. Die Griffe verhalten sich wie die Ordner und Dateien der File System Access API,
   dahinter liegt aber ein Ordner oder Google Drive (desktop/ordner.js, desktop/drive.js). */
export const Ablage = (() => {
  const bruecke = window.plan118 || window.parent.plan118;
  async function auftrag(name, ...werte) {
    const a = await bruecke.auftrag(name, ...werte);
    if (a.fehler)
      throw a.fehler.name === 'Error' || a.fehler.name === 'TypeError'
        ? new Error(a.fehler.text)
        : new DOMException(a.fehler.text, a.fehler.name);
    // Veröffentlichtes hat geändert: Die Online-Seite kommt von selbst nach (huelle/online.js)
    if (werte[0] === 'ziel' && ['schreiben', 'ablegen', 'neu', 'loeschen'].includes(name))
      window.parent.Huelle?.zielGeaendert?.();
    return a.wert;
  }
  // Nur diese Arten zeigt Plan118 in einem Fenster an, alles andere wird heruntergeladen
  const TYPEN = {
    pdf: 'application/pdf',
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    webp: 'image/webp',
    txt: 'text/plain',
    json: 'application/json'
  };
  const typ = n => TYPEN[n.split('.').pop().toLowerCase()] || 'application/octet-stream';
  const bytes = async x => new Uint8Array(await new Blob([x]).arrayBuffer());

  class Datei {
    constructor(ort, teile) {
      Object.assign(this, { kind: 'file', ort, teile, name: teile.at(-1) });
    }
    // frisch: bei Google Drive nachfragen, statt der kurz gemerkten Ordnerliste zu glauben
    async getFile(frisch = false) {
      const { inhalt, geaendert } = await auftrag('lesen', this.ort, this.teile, frisch);
      return new File([inhalt], this.name, { type: typ(this.name), lastModified: geaendert });
    }
    async createWritable() {
      const teile = [];
      return {
        write: async x => {
          teile.push(x);
        },
        close: async () => auftrag('schreiben', this.ort, this.teile, await bytes(new Blob(teile)))
      };
    }
  }
  class Ordner {
    constructor(ort, name, teile = []) {
      Object.assign(this, { kind: 'directory', ort, teile, name });
    }
    async getDirectoryHandle(name, { create = false } = {}) {
      const teile = [...this.teile, name];
      if (create) await auftrag('ordner', this.ort, teile);
      else if ((await auftrag('art', this.ort, teile)) !== 'ordner')
        throw new DOMException('Das ist kein Ordner: ' + name, 'TypeMismatchError');
      return new Ordner(this.ort, name, teile);
    }
    // Ob es die Datei gibt, zeigt sich erst beim Lesen. Das spart bei Google Drive eine Anfrage.
    async getFileHandle(name) {
      return new Datei(this.ort, [...this.teile, name]);
    }
    async *entries() {
      for (const { name, art } of await auftrag('liste', this.ort, this.teile))
        yield [
          name,
          art === 'ordner'
            ? new Ordner(this.ort, name, [...this.teile, name])
            : new Datei(this.ort, [...this.teile, name])
        ];
    }
    removeEntry(name) {
      return auftrag('loeschen', this.ort, [...this.teile, name]);
    }
    async neu(name, inhalt) {
      return auftrag('neu', this.ort, [...this.teile, name], await bytes(inhalt));
    } // false, wenn es die Datei schon gibt
    async isSameEntry(o) {
      return (await auftrag('lage', this.ort, o.ort)) === 'gleich' && this.teile.join('/') === o.teile.join('/');
    }
    async resolve(o) {
      return ['gleich', 'innen'].includes(await auftrag('lage', this.ort, o.ort)) ? [] : null;
    }
    async queryPermission() {
      return 'granted';
    }
    async requestPermission() {
      return 'granted';
    }
  }
  const lies = async (dir, name, frisch) => {
    try {
      return await (await (await dir.getFileHandle(name)).getFile(frisch)).text();
    } catch (e) {
      if (e.name === 'NotFoundError') return null;
      throw e;
    }
  };
  const schreibe = async (dir, name, inhalt) => {
    const w = await (await dir.getFileHandle(name)).createWritable();
    await w.write(inhalt);
    await w.close();
  };
  // Sofort auf diesem Computer gesichert. Zu Google Drive oder WebDAV geht es danach im Hintergrund (desktop/nachlauf.js).
  const schreibeBald = async (dir, name, inhalt) =>
    auftrag('schreibenBald', dir.ort, [...dir.teile, name], await bytes(inhalt));
  // Ordner, den es noch nicht geben muss. Er entsteht, wenn etwas darin abgelegt wird.
  const unterordner = (dir, ...teile) =>
    teile.length ? new Ordner(dir.ort, teile.at(-1), [...dir.teile, ...teile]) : dir;
  // Fertige Dateien, die nur Plan118 schreibt: ersetzt die frühere Fassung, ohne auf das Hochladen zu warten
  const legeAb = async (dir, name, inhalt) => auftrag('ablegen', dir.ort, [...dir.teile, name], await bytes(inhalt));
  // einstellungen.json gilt für alle und für alle Werkzeuge. Immer den neusten Stand lesen und nur das Eigene ändern.
  // Die Sperre gilt für das ganze Programm: Schreiben zwei Werkzeuge gleichzeitig, geht nichts verloren.
  const einstellungenAendern = (wurzel, f) =>
    navigator.locks.request('einstellungen', async () => {
      const t = await lies(wurzel, 'einstellungen.json', true);
      let e = {};
      if (t)
        try {
          e = JSON.parse(t);
        } catch {
          throw new Error('Die Datei einstellungen.json ist beschädigt. Es wurde nichts geändert.');
        }
      await f(e);
      await schreibe(wurzel, 'einstellungen.json', JSON.stringify(e, null, 2));
      return e;
    });
  return {
    auftrag,
    typ,
    Ordner,
    lies,
    schreibe,
    schreibeBald,
    unterordner,
    legeAb,
    einstellungenAendern,
    wurzel: (ort, name) => new Ordner(ort, name)
  };
})();
