'use strict';
// Speicherort «WebDAV»: Nextcloud, ownCloud, viele NAS und Webserver, ohne Zusatzprogramm.
const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const sax = require('sax');
const { Tresor } = require('./tresor');
const { AblageFehler, VERSTECKT, nichtGefunden, pruefeTeile } = require('./fehler');

const FRISCH = 4000, // so lange gilt eine Ordnerliste, ohne neu zu fragen (Millisekunden)
  SPERRE = 15000, // länger dauert das Anlegen einer Datei nie
  FRIST = 60000,
  FRIST_SCHREIBEN = 600000;
const FRAGE =
  '<?xml version="1.0" encoding="utf-8"?><propfind xmlns="DAV:"><prop><resourcetype/><getetag/></prop></propfind>';
const LOKAL = /^(127\.0\.0\.1|\[::1\]|localhost)$/;
const warte = ms => new Promise(r => setTimeout(r, ms));
const stark = etag => (/^"/.test(etag || '') ? etag : ''); // «W/…» sagt nicht sicher, dass der Inhalt gleich ist

// Antwort auf PROPFIND: [{teile, ordner, etag}], teile ist der ganze Pfad auf dem Server
function antwortLesen(xml, adresse) {
  const l = [],
    p = sax.parser(true, { xmlns: true }),
    weg = [];
  let e, text;
  p.onopentag = k => {
    const n = k.uri === 'DAV:' ? k.local : '';
    weg.push(n);
    text = '';
    if (n === 'response') e = { teile: null, ordner: false, etag: '' };
    if (n === 'collection' && weg.at(-2) === 'resourcetype') e.ordner = true;
  };
  p.ontext = p.oncdata = t => {
    text += t;
  };
  p.onclosetag = () => {
    const n = weg.pop();
    if (n === 'href' && weg.at(-1) === 'response')
      e.teile = new URL(text.trim(), adresse).pathname.split('/').filter(Boolean).map(decodeURIComponent);
    if (n === 'getetag' && text.trim()) e.etag = text.trim();
    if (n === 'response' && e.teile) l.push(e);
  };
  p.onerror = x => {
    throw x;
  };
  p.write(xml).close();
  return l;
}

// Aus der Eingabe wird eine vollständige Adresse. Das Kennwort geht nur verschlüsselt über die Leitung.
function adresseLesen(text) {
  let u;
  try {
    u = new URL(/^[a-z]+:\/\//i.test(text.trim()) ? text.trim() : 'https://' + text.trim());
  } catch {
    throw new Error('Das ist keine gültige Adresse.');
  }
  if (u.protocol !== 'https:' && !(u.protocol === 'http:' && LOKAL.test(u.hostname)))
    throw new Error('Die Adresse muss mit https:// beginnen, sonst wäre das Kennwort unterwegs lesbar.');
  return u.origin + u.pathname.replace(/\/*$/, '/');
}

class DavKonto {
  // zugang: {adresse, name, kennwort}
  constructor({ zugang, fetch = globalThis.fetch, lager = null, tresor = new Tresor() }) {
    Object.assign(this, { ...zugang, fetch, lager, tresor });
    this.listen = new Map();
    this.gesperrt = false;
  }

  // Sucht die WebDAV-Adresse. Bei Nextcloud und ownCloud genügt die Adresse der Webseite.
  static async anmelden({ adresse, name, kennwort, ...mehr }) {
    const a = adresseLesen(adresse);
    let fehler;
    for (const adresse of [a, a + 'remote.php/webdav/']) {
      const zugang = { adresse, name, kennwort },
        k = new DavKonto({ zugang, ...mehr });
      try {
        await k.liste([]);
        return zugang;
      } catch (e) {
        if (e.name === 'AnmeldungFehler') throw e;
        fehler ??= e;
      }
    }
    throw fehler.name === 'NetzFehler' ? fehler : new Error('Unter dieser Adresse antwortet kein WebDAV-Server.');
  }

  get server() {
    return new URL(this.adresse).host;
  }

  url(teile, ordner) {
    return this.adresse + teile.map(encodeURIComponent).join('/') + (ordner && teile.length ? '/' : '');
  }

  async netz(url, opt) {
    try {
      return await this.fetch(url, opt);
    } catch {
      throw new AblageFehler(
        'NetzFehler',
        `Der Server ${this.server} ist nicht erreichbar. Bitte Adresse, Internetverbindung und Zertifikat prüfen.`
      );
    }
  }

  // gut: Antworten, mit denen der Aufrufer selbst umgeht. einmal: nicht wiederholen, weil sich das Ergebnis dabei ändert
  async ruf(method, teile, { ordner = false, gut = [], einmal = false, headers = {}, body } = {}) {
    // Nach einem falschen Kennwort nicht weiterfragen, sonst sperrt der Server das Konto
    if (this.gesperrt) throw this.falsch();
    for (let i = 0; ; i++) {
      const a = await this.netz(this.url(teile, ordner), {
        method,
        body,
        headers: {
          ...headers,
          authorization: 'Basic ' + Buffer.from(`${this.name}:${this.kennwort}`).toString('base64')
        },
        redirect: 'error', // die Anmeldung geht an keinen anderen Server
        signal: AbortSignal.timeout(body ? FRIST_SCHREIBEN : FRIST)
      });
      if (a.ok || gut.includes(a.status)) return a;
      await a.arrayBuffer().catch(() => {});
      if ([429, 500, 502, 503, 504].includes(a.status) && !einmal && i < 4) {
        await warte(300 * 2 ** i);
        continue;
      }
      throw this.fehler(a.status, teile.at(-1) || this.server);
    }
  }

  falsch() {
    return new AblageFehler(
      'AnmeldungFehler',
      `Der Server ${this.server} nimmt Benutzername oder Kennwort nicht an. Bitte neu anmelden.`
    );
  }

  fehler(status, name) {
    if (status === 401) {
      this.gesperrt = true;
      return this.falsch();
    }
    if (status === 403) return new AblageFehler('NotAllowedError', `Der Server erlaubt das nicht: ${name}`);
    if (status === 404 || status === 409) return nichtGefunden(name);
    if (status === 423)
      return new AblageFehler('NotAllowedError', `Die Datei ist auf dem Server gerade gesperrt: ${name}`);
    if (status === 507) return new Error('Auf dem Server ist kein Platz mehr.');
    return new Error(`Der Server ${this.server} antwortet mit Fehler ${status}.`);
  }

  // Inhalt eines Ordners: Name → {ordner, etag}
  liste(teile, frisch = false) {
    const k = teile.join('/'),
      da = this.listen.get(k);
    if (da && !frisch && Date.now() - da.zeit < FRISCH) return da.liste;
    const e = { zeit: Date.now(), liste: this.listeHolen(teile) };
    this.listen.set(k, e);
    e.liste.catch(() => {
      if (this.listen.get(k) === e) this.listen.delete(k);
    });
    return e.liste;
  }

  async listeHolen(teile) {
    const a = await this.ruf('PROPFIND', teile, {
      ordner: true,
      headers: { depth: '1', 'content-type': 'application/xml; charset=utf-8' },
      body: FRAGE
    });
    if (a.status !== 207) throw new Error(`Der Server ${this.server} spricht kein WebDAV.`);
    const l = antwortLesen(await a.text(), this.adresse),
      // Der Ordner selbst steht auch in der Antwort, mit dem kürzesten Pfad
      tiefe = Math.min(...l.map(e => e.teile.length));
    if (l.length === 1 && !l[0].ordner)
      throw new AblageFehler('TypeMismatchError', `Das ist kein Ordner: ${teile.at(-1)}`);
    return new Map(
      l
        .filter(e => e.teile.length === tiefe + 1 && !VERSTECKT.test(e.teile.at(-1)))
        .map(e => [e.teile.at(-1), { ordner: e.ordner, etag: stark(e.etag) }])
    );
  }

  vergiss(teile) {
    this.listen.delete(teile.join('/'));
  }

  /* Der Zwischenspeicher gilt nur für genau eine Fassung (ETag des Servers). Zuvorderst steht eine Zeile mit den Angaben dazu. */
  imLager(teile) {
    return this.lager && path.join(this.lager, crypto.createHash('sha256').update(this.url(teile)).digest('hex'));
  }

  async ausLager(teile) {
    const datei = this.imLager(teile);
    if (!datei) return null;
    try {
      const b = this.tresor.auf(await fs.readFile(datei)),
        i = b.indexOf(10),
        { etag, geaendert, summe } = JSON.parse(b.subarray(0, i)),
        inhalt = b.subarray(i + 1);
      return summe === crypto.createHash('sha256').update(inhalt).digest('hex') ? { etag, geaendert, inhalt } : null;
    } catch {
      return null; // noch nicht da oder unvollständig
    }
  }

  async einlagern(teile, { etag, geaendert, inhalt }) {
    const datei = this.imLager(teile);
    if (!datei || !stark(etag)) return;
    try {
      const summe = crypto.createHash('sha256').update(inhalt).digest('hex');
      await fs.mkdir(this.lager, { recursive: true });
      await fs.writeFile(
        datei,
        this.tresor.zu(Buffer.concat([Buffer.from(JSON.stringify({ etag, geaendert, summe }) + '\n'), inhalt])),
        { mode: 0o600 }
      );
    } catch (e) {
      console.warn('Zwischenspeicher', e.message);
    }
  }
}

class DavAblage {
  constructor(konto, wurzel) {
    this.konto = konto;
    this.wurzel = wurzel; // Pfad ab der Adresse des Kontos
  }

  pfad(teile) {
    return [...this.wurzel, ...pruefeTeile(teile)];
  }

  // Fehlt der Speicherort selbst, darf das nicht aussehen, als gäbe es keine Pläne
  async inhalt(teile, frisch) {
    try {
      return await this.konto.liste(this.pfad(teile), frisch);
    } catch (e) {
      if (e.name === 'NotFoundError' && !teile.length)
        throw new AblageFehler(
          'OrdnerFehler',
          `Der Ordner «${this.wurzel.at(-1) || this.konto.server}» ist auf dem Server nicht mehr da.`
        );
      throw e;
    }
  }

  async liste(teile) {
    return [...(await this.inhalt(teile))].map(([name, e]) => ({ name, art: e.ordner ? 'ordner' : 'datei' }));
  }

  async eintrag(teile, frisch = false) {
    const da = (await this.inhalt(teile.slice(0, -1), frisch)).get(pruefeTeile(teile).at(-1));
    if (da) return da;
    if (frisch) throw nichtGefunden(teile.at(-1));
    return this.eintrag(teile, true);
  }

  async art(teile) {
    if (!teile.length) return 'ordner';
    return (await this.eintrag(teile)).ordner ? 'ordner' : 'datei';
  }

  // Ist die Ordnerliste frisch und die Fassung bekannt, braucht es keine Anfrage. Sonst schickt der Server nur, was neu ist.
  async lesen(teile, frisch) {
    const p = this.pfad(teile),
      da = await this.konto.ausLager(p);
    if (da && !frisch) {
      const e = await this.eintrag(teile);
      if (e.etag === da.etag) return { inhalt: da.inhalt, geaendert: da.geaendert };
    }
    const a = await this.konto.ruf('GET', p, { gut: [304], headers: da ? { 'if-none-match': da.etag } : {} });
    if (a.status === 304) return { inhalt: da.inhalt, geaendert: da.geaendert };
    const neu = {
      etag: a.headers.get('etag'),
      geaendert: Date.parse(a.headers.get('last-modified')) || Date.now(),
      inhalt: Buffer.from(await a.arrayBuffer())
    };
    await this.konto.einlagern(p, neu);
    return { inhalt: neu.inhalt, geaendert: neu.geaendert };
  }

  async ordner(teile) {
    pruefeTeile(teile);
    for (let i = 1; i <= teile.length; i++) {
      const t = teile.slice(0, i),
        eltern = t.slice(0, -1);
      if ((await this.inhalt(eltern)).get(t.at(-1))?.ordner) continue;
      // 405: Es gibt ihn schon, vielleicht hat ihn gerade jemand anderes angelegt
      const a = await this.konto.ruf('MKCOL', this.pfad(t), { ordner: true, gut: [405] });
      this.konto.vergiss(this.pfad(eltern));
      if (a.status === 405 && !(await this.eintrag(t, true)).ordner)
        throw new AblageFehler('TypeMismatchError', `Unter diesem Namen gibt es schon eine Datei: ${t.at(-1)}`);
    }
  }

  async ablegen(teile, inhalt, mehr) {
    const p = this.pfad(teile);
    try {
      return await this.konto.ruf('PUT', p, { body: Buffer.from(inhalt), ...mehr });
    } finally {
      this.konto.vergiss(p.slice(0, -1));
    }
  }

  // Prüfsumme der Fassung, die jetzt auf dem Server liegt, oder null. Unverändertes schickt der Server nicht nochmals.
  async summe(teile) {
    await this.inhalt(teile.slice(0, -1)); // fehlt schon der Ordner, ist die Datei nicht einfach gelöscht
    try {
      const { inhalt } = await this.lesen(teile, true);
      return crypto.createHash('md5').update(inhalt).digest('hex');
    } catch (e) {
      if (e.name === 'NotFoundError') return null;
      throw e;
    }
  }

  async schreiben(teile, inhalt) {
    await this.ablegen(teile, inhalt);
  }

  /* Legt die Datei nur an, wenn es sie noch nicht gibt. «If-None-Match» allein genügt nicht: Manche Server prüfen zuerst und
     schreiben danach, dann gewinnen bei zwei gleichzeitigen Anfragen beide. Einen Ordner legt dagegen jeder Server nur einmal an.
     Darum gilt ein versteckter Ordner neben der Datei als Sperre, solange sie entsteht. */
  async neu(teile, inhalt) {
    const sperre = this.pfad([...teile.slice(0, -1), `.${pruefeTeile(teile).at(-1)}.sperre`]),
      loesen = () => this.konto.ruf('DELETE', sperre, { ordner: true, gut: [404] }),
      belegt = Date.now() + SPERRE;
    for (let alt = false; !(await this.sperren(sperre));) {
      if ((await this.inhalt(teile.slice(0, -1), true)).has(teile.at(-1))) return false;
      if (Date.now() > belegt) {
        if (alt) throw new Error('Auf dem Server wird gerade etwas angelegt. Bitte nochmals versuchen.');
        // Übrig geblieben, weil jemandem mittendrin die Verbindung abbrach
        await loesen();
        alt = true;
      } else await warte(100 + Math.random() * 200);
    }
    try {
      const a = await this.ablegen(teile, inhalt, { gut: [412], einmal: true, headers: { 'if-none-match': '*' } });
      return a.status !== 412;
    } finally {
      await loesen().catch(e => console.warn('Sperre', e.message));
    }
  }

  // Kommen zwei genau gleichzeitig, melden einige Server dem zweiten einen allgemeinen Fehler statt 405
  async sperren(p) {
    return (await this.konto.ruf('MKCOL', p, { ordner: true, einmal: true, gut: [405, 500] })).ok;
  }

  async loeschen(teile) {
    if (!teile.length) throw new AblageFehler('TypeError', 'Der Speicherort selbst wird nie gelöscht.');
    const p = this.pfad(teile),
      { ordner } = await this.eintrag(teile, true);
    // WebDAV löscht einen Ordner samt Inhalt
    if (ordner && (await this.inhalt(teile, true)).size)
      throw new AblageFehler('InvalidModificationError', 'Der Ordner ist nicht leer.');
    try {
      await this.konto.ruf('DELETE', p, { ordner });
    } finally {
      this.konto.vergiss(p);
      this.konto.vergiss(p.slice(0, -1));
    }
  }

  // Vor der ersten Benutzung: Darf man schreiben, und hält sich der Server an «nur anlegen, wenn frei»?
  // Ohne das könnten zwei Personen dieselbe Plannummer bekommen.
  async eignung() {
    const name = [`plan118-test-${crypto.randomUUID()}.txt`],
      ordner = this.pfad([`.${name}.sperre`]);
    await this.neu(name, 'eins');
    let doppelt;
    try {
      doppelt = await this.neu(name, 'zwei');
      await this.sperren(ordner);
      doppelt ||= await this.sperren(ordner);
    } finally {
      await this.konto.ruf('DELETE', ordner, { ordner: true, gut: [404] });
      await this.loeschen(name);
    }
    if (doppelt)
      throw new Error(
        'Dieser Server kann nicht verhindern, dass zwei Personen dieselbe Plannummer bekommen. Bitte einen Ordner nehmen, den ein Programm mit dem Server abgleicht.'
      );
  }
}
module.exports = { DavAblage, DavKonto, adresseLesen, antwortLesen };
