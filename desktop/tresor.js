'use strict';
/* Was Plan118 aus Google Drive oder von einem WebDAV-Server auf diesem Computer behält, liegt verschlüsselt auf der Platte
   (AES-256-GCM). Den Schlüssel verwahrt der Schlüsselbund des Betriebssystems.
   Aufbau einer Datei: Kennung, Zufallswert (12 Bytes), Prüfwert (16 Bytes), Inhalt. */
const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');

const KENNUNG = Buffer.from('Plan118\0\x01', 'latin1'),
  KOPF = KENNUNG.length + 28;
const istZu = b => b.length >= KOPF && b.subarray(0, KENNUNG.length).equals(KENNUNG);

class Tresor {
  // Ohne Schlüssel bleibt der Inhalt, wie er ist. fruehere: Schlüssel, die nur noch zum Lesen dienen.
  constructor(schluessel = null, fruehere = []) {
    this.schluessel = schluessel;
    this.alle = [schluessel, ...fruehere].filter(Boolean);
  }

  zu(inhalt) {
    if (!this.schluessel) return inhalt;
    const zufall = crypto.randomBytes(12),
      c = crypto.createCipheriv('aes-256-gcm', this.schluessel, zufall),
      geheim = Buffer.concat([c.update(inhalt), c.final()]);
    return Buffer.concat([KENNUNG, zufall, c.getAuthTag(), geheim]);
  }

  // Dateien aus Versionen vor 0.50.0 sind noch offen und kommen unverändert zurück
  auf(b) {
    if (!istZu(b)) return b;
    const i = KENNUNG.length;
    for (const s of this.alle)
      try {
        const d = crypto.createDecipheriv('aes-256-gcm', s, b.subarray(i, i + 12));
        d.setAuthTag(b.subarray(i + 12, KOPF));
        return Buffer.concat([d.update(b.subarray(KOPF)), d.final()]);
      } catch {
        /* anderer Schlüssel oder beschädigt */
      }
    throw new Error('Die Datei lässt sich nicht entschlüsseln.');
  }

  // Verschlüsselt eine Datei aus einer früheren Version an ihrem Platz
  async nachholen(datei) {
    if (!this.schluessel) return;
    const b = await fs.readFile(datei);
    if (istZu(b)) return;
    await fs.writeFile(datei + '.tmp', this.zu(b), { mode: 0o600 });
    await fs.rename(datei + '.tmp', datei);
  }

  async ordnerNachholen(ordner) {
    for (const n of await fs.readdir(ordner).catch(() => []))
      if (n.endsWith('.tmp'))
        await fs.rm(path.join(ordner, n), { force: true }); // nach einem Absturz liegen geblieben
      else await this.nachholen(path.join(ordner, n));
  }
}

/* Holt den Schlüssel aus dem Schlüsselbund oder legt ihn dort an. «bund»: {sicher, hat(k), lesen(k), setzen(k, wert), verschieben(k, nach)}
   Fehlt der Schlüsselbund, gilt für Kopien ein Schlüssel bis zum Schliessen. Wartende Änderungen bleiben dann offen liegen,
   sonst wären sie nach einem Absturz verloren. */
function tresore(bund) {
  const lesen = k => {
      const s = bund.lesen(k);
      return s ? Buffer.from(s, 'base64') : null;
    },
    neu = () => crypto.randomBytes(32);
  let s = lesen('lager');
  const frueher = lesen('lager-frueher');
  if (!s && bund.sicher) {
    // Ein Schlüssel, der sich gerade nicht lesen lässt, wird nie überschrieben
    if (bund.hat('lager')) bund.verschieben('lager', 'lager-frueher');
    s = neu();
    bund.setzen('lager', s.toString('base64'));
  }
  const bleibt = !!s,
    fruehere = frueher ? [frueher] : [];
  return { bleibt, kopien: new Tresor(s || neu()), wartendes: new Tresor(s, fruehere) };
}
module.exports = { Tresor, tresore, istZu };
