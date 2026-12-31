'use strict';
// Updates kommen aus den Releases des öffentlichen GitHub-Repositorys
const QUELLE = { provider: 'github', owner: 'patjoss', repo: 'Plan118' };

const alsText = notizen =>
  String(notizen || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .trim()
    .slice(0, 1500);

class Updates {
  // updater gibt es nur im installierten Programm, sonst null.
  // paket(datei) installiert unter Linux, neuStarten() folgt darauf. Unter Windows macht der Updater beides.
  // paketArt: «deb» oder «rpm», sonst null
  // echt({datei, version, name, signatur}) wirft, wenn das Paket nicht von uns unterschrieben ist
  // ohne: warum es keinen updater gibt, «entwicklung» oder «it» (die IT verteilt neue Versionen)
  constructor({ version, updater, ohne = 'entwicklung', melden, echt, paket = null, paketArt = null, neuStarten }) {
    Object.assign(this, { version, updater, ohne, melden, echt, paket, paketArt, neuStarten });
    this.stand = { art: updater ? 'ruhe' : ohne, version };
    if (!updater) return;
    updater.autoDownload = false;
    updater.autoInstallOnAppQuit = false;
    updater.logger = null;
    updater.on('download-progress', p => this.setze({ ...this.stand, art: 'laedt', prozent: Math.round(p.percent) }));
    updater.on('error', () => {}); // Fehler kommen auch bei checkForUpdates und downloadUpdate an
    updater.setFeedURL(QUELLE);
  }

  setze(s) {
    this.stand = { ...s, version: this.version };
    this.melden(this.stand);
  }

  start() {
    if (this.updater) this.pruefen();
  }

  async pruefen() {
    if (!this.updater) {
      this.setze({ art: this.ohne });
      return this.stand;
    }
    if (['laedt', 'installiert'].includes(this.stand.art)) return this.stand;
    this.setze({ art: 'sucht' });
    try {
      const r = await this.updater.checkForUpdates(),
        neu = r?.isUpdateAvailable && r.updateInfo;
      if (neu) this.nurEigenes(neu);
      this.info = neu;
      this.setze(neu ? { art: 'neu', neu: neu.version, text: alsText(neu.releaseNotes) } : { art: 'aktuell' });
    } catch (e) {
      this.setze({ art: this.grund(e) });
    }
    return this.stand;
  }

  // electron-updater soll nicht selbst zwischen .deb und .rpm wählen: Hier bleibt nur das eigene stehen
  nurEigenes(info) {
    if (!this.paketArt || !info.files) return;
    info.files = info.files.filter(f => f.url.endsWith('.' + this.paketArt));
    if (!info.files.length) throw new Error(`Die neue Version enthält kein .${this.paketArt}-Paket.`);
  }

  grund(e) {
    return /\b404\b|\b406\b|Unable to find latest|No published versions/i.test(e.message) ? 'keine' : 'fehler';
  }

  async installieren() {
    const vorher = this.stand;
    if (vorher.art !== 'neu') throw new Error('Es ist kein Update bereit. Bitte zuerst nach Updates suchen.');
    this.setze({ ...vorher, art: 'laedt', prozent: 0 });
    let dateien;
    try {
      dateien = await this.updater.downloadUpdate();
    } catch {
      this.setze(vorher);
      throw new Error('Das Update konnte nicht geladen werden. Bitte später nochmals versuchen.');
    }
    try {
      const paket = this.info.files[0];
      await this.echt({ datei: dateien[0], version: this.info.version, name: paket.url, signatur: paket.signatur });
    } catch (e) {
      this.setze(vorher);
      throw e;
    }
    if (!this.paket) return void setImmediate(() => this.updater.quitAndInstall(false, true));
    this.setze({ ...vorher, art: 'installiert' });
    try {
      await this.paket(dateien[0]);
    } catch (e) {
      this.setze(vorher);
      throw e;
    }
    setImmediate(this.neuStarten);
  }
}
module.exports = { Updates };
