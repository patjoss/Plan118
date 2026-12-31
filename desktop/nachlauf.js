'use strict';
/* Speichern ohne Warten: Eine Änderung liegt zuerst auf diesem Computer und geht im Hintergrund zu Google Drive oder WebDAV.
   Bis sie dort ist, liest Plan118 überall die eigene Fassung. Sie übersteht Absturz und Neustart.
   Vor dem Hochladen wird verglichen: Hat jemand anderes die Datei inzwischen geändert, wird nichts überschrieben.
   Veröffentlichtes (ablegen) entsteht nur in Plan118 und ersetzt die frühere Fassung immer. Es kann gross sein und liegt darum
   nur auf der Platte, nicht im Arbeitsspeicher. */
const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const { Tresor } = require('./tresor');
const { AblageFehler } = require('./fehler');

const summeVon = b => crypto.createHash('md5').update(b).digest('hex');
const ortSchluessel = o => JSON.stringify([o.art, o.id || '', o.server || '', o.teile || []]);
const NACHHALL = 60000; // so lange kann ein Dienst nach dem Hochladen noch die vorherige Fassung melden
const GLEICHZEITIG = 3; // so viele veröffentlichte Dateien gehen miteinander hinauf
const GEMERKT = 60e6; // so viel Gelesenes bleibt für den Fall, dass die Verbindung abbricht (Bytes)
const KEIN_ERSATZ = ['NotFoundError', 'NotAllowedError', 'PapierkorbFehler', 'OrdnerFehler', 'TypeError'];

class Nachlauf {
  // bauen(ort): Zugriff auf den Dienst. melden(stand): nach jeder Änderung.
  constructor({
    ordner,
    tresor = new Tresor(),
    bauen,
    melden = () => {},
    ruhe = 8000,
    nochmals = [5000, 15000, 30000, 60000]
  }) {
    Object.assign(this, { ordner, tresor, bauen, melden, ruhe, nochmals });
    this.offen = new Map(); // was noch hinauf muss
    this.gelesen = new Map(); // zuletzt gelesene oder hochgeladene Fassung pro Datei
    this.alt = new Map(); // eigene Fassungen, die gerade ersetzt wurden: Schlüssel → Map(Summe → Zeit)
    this.platte = Promise.resolve();
    this.ordnerDa = new Set(); // diese Ordner gibt es beim Dienst, das fragt niemand jedes Mal neu
    this.ordnerLauf = Promise.resolve();
    this.frei = GLEICHZEITIG;
    this.schlange = [];
  }

  /* ---------- Auf diesem Computer ---------- */
  // Eine Schreibarbeit nach der anderen. Klappt eine nicht, geht das Hochladen trotzdem weiter.
  aufPlatte(f) {
    return (this.platte = this.platte.then(f).catch(e => console.error('Zwischenspeicher', e.message)));
  }

  datei(e, endung) {
    return path.join(this.ordner, crypto.createHash('sha256').update(e.k).digest('hex').slice(0, 40) + endung);
  }

  // Zuerst daneben schreiben, dann umbenennen. So ist nach einem Absturz immer eine Fassung ganz.
  async ersetzen(ziel, inhalt) {
    await fs.mkdir(this.ordner, { recursive: true });
    await fs.writeFile(ziel + '.tmp', this.tresor.zu(Buffer.from(inhalt)), { mode: 0o600 });
    await fs.rename(ziel + '.tmp', ziel);
  }

  async holen(datei) {
    return this.tresor.auf(await fs.readFile(datei));
  }

  angaben(e) {
    return this.ersetzen(
      this.datei(e, '.json'),
      JSON.stringify({ ort: e.ort, teile: e.teile, basis: e.basis, versuch: e.versuch, zeit: e.zeit, immer: e.immer })
    );
  }

  // Beim Start: Was beim letzten Mal nicht mehr hinauf kam, geht jetzt
  async laden() {
    for (const n of await fs.readdir(this.ordner).catch(() => [])) {
      if (!n.endsWith('.json')) continue;
      try {
        const e = JSON.parse(await this.holen(path.join(this.ordner, n)));
        e.k = ortSchluessel(e.ort) + JSON.stringify(e.teile);
        const inhalt = await this.holen(this.datei(e, '.inhalt'));
        if (!e.immer) Object.assign(e, { inhalt, summe: summeVon(inhalt) });
        if (!this.offen.has(e.k)) this.offen.set(e.k, { ...e, nr: 1, fehlschlaege: 0, letzte: 0 });
      } catch (x) {
        console.error('Zwischenspeicher', n, x.message);
      }
    }
    this.aufPlatte(() => this.tresor.ordnerNachholen(this.ordner)); // was eine Version vor 0.50.0 hinterliess
    for (const e of this.offen.values()) this.planen(e);
    this.melden(this.stand());
  }

  stand() {
    const l = [...this.offen.values()];
    return {
      offen: l.length,
      fehler: l.find(e => e.fehler)?.fehler || '',
      konflikte: l.filter(e => e.konflikt).map(e => ({ k: e.k, teile: e.teile }))
    };
  }

  /* ---------- Merken ---------- */
  merken(k, inhalt, geaendert) {
    const summe = summeVon(inhalt);
    this.gelesen.delete(k);
    this.gelesen.set(k, { summe, inhalt, geaendert });
    let n = 0;
    for (const [q, x] of [...this.gelesen].reverse())
      if ((n += x.inhalt.length) > GEMERKT && q !== k) this.gelesen.delete(q);
    return summe;
  }

  ersetzt(k, summe) {
    if (!summe) return;
    if (!this.alt.has(k)) this.alt.set(k, new Map());
    this.alt.get(k).set(summe, Date.now());
  }

  warEigene(k, summe) {
    return Date.now() - (this.alt.get(k)?.get(summe) || 0) < NACHHALL;
  }

  /* ---------- Speichern und hochladen ---------- */
  async setze(ort, teile, inhalt, basis) {
    const k = ortSchluessel(ort) + JSON.stringify(teile);
    let e = this.offen.get(k);
    if (e?.konflikt)
      throw new AblageFehler('KonfliktFehler', 'Diese Datei wurde inzwischen an einem anderen Ort geändert.');
    const neu = !e;
    if (neu) this.offen.set(k, (e = { k, ort, teile, basis, versuch: null, nr: 0, fehlschlaege: 0, letzte: 0 }));
    e.inhalt = Buffer.from(inhalt);
    e.summe = summeVon(e.inhalt);
    e.zeit = Date.now();
    e.nr++;
    await this.aufPlatte(async () => {
      if (this.offen.get(k) !== e) return;
      await this.ersetzen(this.datei(e, '.inhalt'), e.inhalt);
      if (neu) await this.angaben(e);
    });
    this.planen(e);
    this.melden(this.stand());
  }

  // Veröffentlichtes: gesichert, sobald es auf der Platte liegt. Geht das nicht, wartet man wie früher auf den Dienst.
  async ablegen(ort, teile, inhalt) {
    const k = ortSchluessel(ort) + JSON.stringify(teile),
      b = Buffer.from(inhalt);
    let e, fehler;
    await this.aufPlatte(async () => {
      const x = { k, ort, teile, immer: true, zeit: Date.now() };
      try {
        await this.ersetzen(this.datei(x, '.inhalt'), b);
        await this.angaben(x);
      } catch (y) {
        fehler = y;
        return;
      }
      // Erst jetzt gilt die neue Fassung. Ein Hochladen, das noch läuft, bemerkt sie an der Nummer.
      e = this.offen.get(k);
      if (!e) this.offen.set(k, (e = { ...x, nr: 0, fehlschlaege: 0, letzte: 0 }));
      e.zeit = x.zeit;
      e.nr++;
    });
    if (fehler) {
      console.error('Zwischenspeicher', fehler.message);
      const alt = this.offen.get(k);
      if (alt) {
        await this.anhalten(alt);
        await this.weg(alt);
      }
      const a = this.bauen(ort);
      await this.ordnerSichern(a, ort, teile.slice(0, -1));
      await a.schreiben(teile, b);
    } else this.planen(e);
    this.melden(this.stand());
  }

  // Einer nach dem anderen, sonst legen zwei Dateien denselben neuen Ordner doppelt an
  ordnerSichern(a, ort, teile) {
    if (!teile.length) return;
    const k = ortSchluessel(ort) + JSON.stringify(teile),
      lauf = this.ordnerLauf.then(async () => {
        if (this.ordnerDa.has(k)) return;
        await a.ordner(teile);
        this.ordnerDa.add(k);
      });
    this.ordnerLauf = lauf.catch(() => {});
    return lauf;
  }

  async anhalten(e) {
    clearTimeout(e.uhr);
    await e.laeuft;
    clearTimeout(e.uhr);
  }

  async platz(f) {
    if (this.frei) this.frei--;
    else await new Promise(r => this.schlange.push(r));
    try {
      return await f();
    } finally {
      const r = this.schlange.shift();
      if (r) r();
      else this.frei++;
    }
  }

  planen(e, sofort = false) {
    if (e.laeuft || e.konflikt || this.offen.get(e.k) !== e) return;
    if (e.uhr && e.fehler && !sofort) return; // der nächste Versuch ist schon geplant
    clearTimeout(e.uhr);
    const wartet = e.fehler
      ? this.nochmals[Math.min(e.fehlschlaege - 1, this.nochmals.length - 1)]
      : e.eilig
        ? 0
        : e.letzte + this.ruhe - Date.now();
    e.uhr = setTimeout(() => this.hoch(e), sofort ? 0 : Math.max(0, wartet));
  }

  hoch(e) {
    e.uhr = null;
    e.laeuft = (e.immer ? this.platz(() => this.ersetzenDort(e)) : this.hochladen(e))
      .catch(x => {
        e.fehler = x.message;
        e.fehlschlaege++;
      })
      .finally(() => {
        e.laeuft = null;
        this.planen(e);
        this.melden(this.stand());
      });
  }

  async hochladen(e) {
    const { inhalt, summe, nr } = e,
      a = this.bauen(e.ort),
      dort = await a.summe(e.teile);
    if (dort !== summe) {
      // versuch: ging schon einmal hinauf, nur die Antwort kam nicht mehr an
      if (dort !== e.basis && (!e.versuch || dort !== e.versuch) && !this.warEigene(e.k, dort)) {
        e.konflikt = true;
        e.fehler = '';
        return;
      }
      e.versuch = summe;
      await this.aufPlatte(() => this.angaben(e));
      await a.schreiben(e.teile, inhalt);
    }
    this.ersetzt(e.k, e.basis);
    if (e.nr === nr) this.merken(e.k, inhalt, e.zeit);
    Object.assign(e, { basis: summe, versuch: null, fehler: '', fehlschlaege: 0, letzte: Date.now() });
    if (e.nr === nr) await this.weg(e);
    else await this.aufPlatte(() => this.angaben(e));
  }

  async ersetzenDort(e) {
    const { nr } = e,
      inhalt = await this.holen(this.datei(e, '.inhalt')),
      a = this.bauen(e.ort);
    try {
      await this.ordnerSichern(a, e.ort, e.teile.slice(0, -1));
      if ((await a.summe(e.teile)) !== summeVon(inhalt)) await a.schreiben(e.teile, inhalt);
    } catch (x) {
      if (x.name === 'NotFoundError') this.ordnerDa.clear(); // jemand hat den Ordner gelöscht
      throw x;
    }
    if (/\.json$/i.test(e.teile.at(-1))) this.merken(e.k, inhalt, e.zeit);
    Object.assign(e, { fehler: '', fehlschlaege: 0, letzte: Date.now() });
    if (e.nr === nr) await this.weg(e);
  }

  weg(e) {
    clearTimeout(e.uhr);
    if (this.offen.get(e.k) === e) this.offen.delete(e.k);
    return this.aufPlatte(async () => {
      if (this.offen.has(e.k)) return; // inzwischen gibt es schon wieder etwas Neues
      await fs.rm(this.datei(e, '.json'), { force: true });
      await fs.rm(this.datei(e, '.inhalt'), { force: true });
    });
  }

  // Alles sofort hinauf, zum Beispiel vor dem Schliessen. Endet, wenn alles oben ist oder etwas nicht geht.
  async jetzt() {
    const dran = [...this.offen.values()].map(e => ({ e, bisher: e.fehlschlaege }));
    for (const { e } of dran) {
      e.eilig = true;
      this.planen(e, true);
    }
    while (dran.some(({ e, bisher }) => this.offen.get(e.k) === e && !e.konflikt && e.fehlschlaege <= bisher))
      await new Promise(r => setTimeout(r, 50));
    for (const { e } of dran) e.eilig = false;
    return this.stand();
  }

  /* Jemand anderes war schneller. Ist die Datei gerade offen, entscheidet die Person dort («offen»).
     Sonst kommt die eigene Fassung als Kopie daneben («kopie»). Liefert den Namen der Kopie. */
  async klaeren(k, wie) {
    const e = this.offen.get(k);
    if (!e?.konflikt) return '';
    let name = '';
    if (wie === 'kopie') {
      const z = new Date(e.zeit),
        zwei = n => String(n).padStart(2, '0'),
        letzter = e.teile.at(-1),
        p = letzter.lastIndexOf('.'),
        wann = `${zwei(z.getDate())}.${zwei(z.getMonth() + 1)}. ${zwei(z.getHours())}.${zwei(z.getMinutes())}.${zwei(z.getSeconds())}`;
      name = `${letzter.slice(0, p)} (nicht übernommen ${wann})${letzter.slice(p)}`;
      await this.bauen(e.ort).schreiben([...e.teile.slice(0, -1), name], e.inhalt);
    }
    this.gelesen.delete(k);
    await this.weg(e);
    this.melden(this.stand());
    return name;
  }

  /* ---------- Zugriff für das Programm ---------- */
  // Gleich wie der Dienst selbst, aber mit den Fassungen, die noch nicht oben sind
  huelle(ort, a) {
    const v = ortSchluessel(ort),
      schl = teile => v + JSON.stringify(teile),
      da = teile => {
        const e = this.offen.get(schl(teile));
        return e && !e.konflikt ? e : null;
      },
      // Veröffentlichtes in diesem Ordner, das noch nicht oben ist
      darin = t =>
        [...this.offen.values()].filter(
          e => e.immer && ortSchluessel(e.ort) === v && e.teile.length > t.length && t.every((x, i) => e.teile[i] === x)
        ),
      sonst = l => x => {
        if (x.name !== 'NotFoundError' || !l) throw x;
        return l;
      };
    return {
      liste: async t => {
        const mehr = darin(t),
          l = await a.liste(t).catch(sonst(mehr.length && [])),
          namen = new Set(l.map(x => x.name));
        for (const { teile } of mehr) {
          const name = teile[t.length];
          if (!namen.has(name)) l.push({ name, art: teile.length > t.length + 1 ? 'ordner' : 'datei' });
          namen.add(name);
        }
        return l;
      },
      art: async t => (darin(t).length ? 'ordner' : da(t)?.immer ? 'datei' : a.art(t)),
      ordner: async t => {
        await this.ordnerSichern(a, ort, t);
      },
      ordnerId: t => a.ordnerId(t),
      lesen: async (teile, frisch) => {
        const eigen = () => {
          const e = da(teile);
          return e && !e.immer && { inhalt: e.inhalt, geaendert: e.zeit };
        };
        if (eigen()) return eigen();
        const fertig = da(teile);
        if (fertig) {
          const inhalt = await this.holen(this.datei(fertig, '.inhalt')).catch(() => null);
          if (inhalt) return { inhalt, geaendert: fertig.zeit }; // sonst ist es soeben hinaufgekommen
        }
        const k = schl(teile),
          json = /\.json$/i.test(teile.at(-1) || '');
        let r;
        try {
          r = await a.lesen(teile, frisch);
        } catch (x) {
          if (x.name === 'NotFoundError') this.ordnerDa.clear();
          // Ohne Verbindung geht die Arbeit an einem offenen Plan weiter
          const m = this.gelesen.get(k);
          if (!m || KEIN_ERSATZ.includes(x.name)) throw x;
          return eigen() || { inhalt: m.inhalt, geaendert: m.geaendert };
        }
        if (eigen()) return eigen();
        if (!json) return r;
        const m = this.gelesen.get(k),
          b = Buffer.from(r.inhalt);
        if (m && this.warEigene(k, summeVon(b)) && m.summe !== summeVon(b))
          return { inhalt: m.inhalt, geaendert: m.geaendert };
        this.merken(k, b, r.geaendert);
        return r;
      },
      schreiben: async (teile, inhalt) => {
        if (this.offen.get(schl(teile))?.immer) return this.ablegen(ort, teile, inhalt);
        if (this.offen.has(schl(teile))) return this.setze(ort, teile, inhalt);
        await a.schreiben(teile, inhalt);
        const k = schl(teile),
          vorher = this.gelesen.get(k)?.summe;
        if (!/\.json$/i.test(teile.at(-1))) return;
        const jetzt = this.merken(k, Buffer.from(inhalt), Date.now());
        if (vorher !== jetzt) this.ersetzt(k, vorher);
      },
      // Nur für Dateien, die Plan118 vorher gelesen hat. Sonst wäre unbekannt, worauf die Änderung beruht.
      schreibenBald: async (teile, inhalt) => {
        const k = schl(teile),
          m = this.gelesen.get(k);
        if (!this.offen.has(k) && !m) return a.schreiben(teile, inhalt);
        return this.setze(ort, teile, inhalt, m?.summe);
      },
      ablegen: (teile, inhalt) => this.ablegen(ort, teile, inhalt),
      neu: async (teile, inhalt) => {
        if (this.offen.has(schl(teile))) return false;
        const gut = await a.neu(teile, inhalt);
        if (gut && /\.json$/i.test(teile.at(-1))) this.merken(schl(teile), Buffer.from(inhalt), Date.now());
        return gut;
      },
      loeschen: async teile => {
        // Sonst ginge das, was noch hinauf soll, in einen gelöschten Ordner
        if (darin(teile).length) throw new AblageFehler('InvalidModificationError', 'Der Ordner ist nicht leer.');
        const e = this.offen.get(schl(teile));
        if (e) await this.anhalten(e);
        this.ordnerDa.clear();
        try {
          await a.loeschen(teile);
        } catch (x) {
          // War es noch gar nie oben, ist mit dem Vergessen alles gelöscht
          if (!e?.immer || x.name !== 'NotFoundError') {
            if (e) this.planen(e, true);
            throw x;
          }
        }
        this.gelesen.delete(schl(teile));
        if (e) await this.weg(e);
      }
    };
  }
}
module.exports = { Nachlauf, summeVon };
