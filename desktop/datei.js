'use strict';
/* Eine grosse Datei an einem Ort, den die Person zu Beginn wählt. Sie entsteht stückweise daneben als «.teil» und bekommt erst am Schluss ihren Namen.
   Die Oberfläche kennt nur die Nummer und den angezeigten Pfad, schreiben kann sie nirgends sonst. */
const fs = require('node:fs'),
  path = require('node:path');

class NeueDatei {
  // Öffnet sofort: Ist der Ort nicht beschreibbar, zeigt sich das vor der Arbeit und nicht danach
  static async beginnen(pfad) {
    const d = new NeueDatei();
    d.pfad = pfad;
    d.teil = pfad + '.teil';
    d.griff = await fs.promises.open(d.teil, 'w').catch(e => {
      throw new Error(
        `In «${path.dirname(pfad)}» lässt sich nichts speichern (${e.code}). Bitte einen anderen Ort wählen.`
      );
    });
    return d;
  }
  async schreiben(stueck) {
    try {
      await this.griff.writeFile(stueck);
    } catch (e) {
      throw e.code === 'ENOSPC' ? new Error('Am gewählten Ort ist zu wenig Platz.') : e;
    }
  }
  async fertig() {
    await this.griff.sync();
    await this.griff.close();
    await fs.promises.rename(this.teil, this.pfad);
  }
  async verwerfen() {
    await this.griff.close().catch(() => {});
    await fs.promises.rm(this.teil, { force: true });
  }
  verwerfenSofort() {
    fs.rmSync(this.teil, { force: true });
  }
}
module.exports = { NeueDatei };
