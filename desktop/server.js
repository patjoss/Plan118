'use strict';
/* Webserver für die Online-Seite: Verbindung über SFTP oder FTPS, dazu das Hochladen eines Pakets.
   Unverschlüsseltes FTP gibt es nicht. Bei SFTP bestätigt die Person den Schlüssel des Servers, bei FTPS muss sein Zertifikat gültig sein.
   Hochgeladen wird nur, was fehlt. Die neue Fassung gilt erst mit paket.json, der letzten Datei. */
const crypto = require('node:crypto'),
  { isIP } = require('node:net'),
  { Readable, Writable } = require('node:stream');
const FRIST = 20000,
  TAG = 864e5,
  ORDNER = 'plaene',
  PLANDATEI = /^[0-9a-f]{32}\.bin(\.teil)?$/,
  ALTER_ORDNER = /^plaene-\d{4}-\d\d-\d\d-[0-9a-f]{4}$/;

const pfad = (...teile) => teile.filter(Boolean).join('/').replace(/^\/\//, '/');
class SchluesselFrage extends Error {
  constructor(abdruck) {
    super('Der Schlüssel des Servers ist nicht bestätigt.');
    this.abdruck = abdruck;
  }
}

/* ---------- Die zwei Arten der Verbindung ---------- */
class Sftp {
  static async verbinden(z) {
    const { Client } = require('./fremd/ssh2'),
      c = new Client(),
      v = new Sftp();
    let abdruck = '';
    v.c = c;
    v.tot = new Promise((_, nein) => {
      c.on('error', nein);
      c.on('close', () => nein(Object.assign(new Error('Verbindung getrennt'), { code: 'ECONNRESET' })));
    });
    v.tot.catch(() => {});
    // Manche Server fragen das Passwort einzeln ab
    c.on('keyboard-interactive', (_n, _i, _l, fragen, antworten) => antworten(fragen.map(() => z.kennwort)));
    try {
      await Promise.race([
        v.tot,
        new Promise(ja => {
          c.on('ready', ja);
          c.on('connect', () => c.setNoDelay(true)); // sonst wartet jede kleine Datei auf die Leitung
          c.connect({
            host: z.host,
            port: z.port,
            username: z.name,
            password: z.kennwort,
            tryKeyboard: true,
            readyTimeout: FRIST,
            keepaliveInterval: 15000,
            // Läuft vor der Anmeldung: Ein unbekannter Server bekommt das Passwort nie zu sehen
            hostVerifier(k) {
              abdruck = 'SHA256:' + crypto.createHash('sha256').update(k).digest('base64').replace(/=+$/, '');
              return abdruck === z.abdruck;
            }
          });
        })
      ]);
      v.s = await v.ruf(c, 'sftp');
    } catch (e) {
      c.end();
      throw abdruck && abdruck !== z.abdruck ? new SchluesselFrage(abdruck) : e;
    }
    return v;
  }
  ruf(o, name, ...werte) {
    return Promise.race([this.tot, new Promise((ja, nein) => o[name](...werte, (e, r) => (e ? nein(e) : ja(r))))]);
  }
  async liste(p) {
    const l = await this.ruf(this.s, 'readdir', p || '.');
    return new Map(l.map(x => [x.filename, { gross: x.attrs.size, ordner: x.attrs.isDirectory() }]));
  }
  lesen(p) {
    return this.ruf(this.s, 'readFile', p);
  }
  gibt(p) {
    return this.ruf(this.s, 'stat', p).then(
      () => true,
      e => {
        if (e.code === 2) return false;
        throw e;
      }
    );
  }
  schreiben(p, b) {
    return this.ruf(this.s, 'writeFile', p, b);
  }
  // Ersetzt eine vorhandene Datei in einem Schritt. Kann der Server das nicht, geht es über Löschen.
  async umbenennen(von, nach) {
    try {
      await this.ruf(this.s, 'ext_openssh_rename', von, nach);
    } catch (e) {
      if (NETZ(e) && !/does not support/.test(e.message)) throw e;
      await this.loeschen(nach).catch(() => {});
      await this.ruf(this.s, 'rename', von, nach);
    }
  }
  loeschen(p) {
    return this.ruf(this.s, 'unlink', p);
  }
  ordner(p) {
    return this.ruf(this.s, 'mkdir', p);
  }
  ordnerWeg(p) {
    return this.ruf(this.s, 'rmdir', p);
  }
  ende() {
    this.c.end();
  }
}
class Ftps {
  static async verbinden(z) {
    const { Client } = require('./fremd/ftp'),
      v = new Ftps();
    v.c = new Client(FRIST);
    try {
      const tls = { host: z.host, servername: isIP(z.host) ? '' : z.host, minVersion: 'TLSv1.2' };
      if (z.port === 990) await v.c.connectImplicitTLS(z.host, z.port, tls);
      else {
        await v.c.connect(z.host, z.port);
        await v.c.useTLS(tls).catch(e => {
          throw typeof e.code === 'number' ? Object.assign(e, { ohneTls: true }) : e;
        });
      }
      // Erst jetzt, über die verschlüsselte Leitung
      await v.c.login(z.name, z.kennwort);
      await v.c.useDefaultSettings();
      v.daheim = await v.c.pwd();
    } catch (e) {
      v.c.close();
      throw e;
    }
    return v;
  }
  async liste(p) {
    // Manche Server melden ein fehlendes Verzeichnis als leer. Darum zuerst hineingehen.
    if (p) await this.c.cd(p);
    try {
      return new Map((await this.c.list()).map(x => [x.name, { gross: x.size, ordner: x.isDirectory }]));
    } finally {
      if (p) await this.c.cd(this.daheim);
    }
  }
  // Versteckte Dateien fehlen bei manchen Servern in der Liste
  gibt(p) {
    return this.c.size(p).then(
      () => true,
      e => {
        if (e.code === 550) return false;
        throw e;
      }
    );
  }
  async lesen(p) {
    const l = [];
    await this.c.downloadTo(
      new Writable({
        write(b, _, f) {
          l.push(b);
          f();
        }
      }),
      p
    );
    return Buffer.concat(l);
  }
  schreiben(p, b) {
    return this.c.uploadFrom(Readable.from([b], { objectMode: false }), p);
  }
  async umbenennen(von, nach) {
    try {
      await this.c.rename(von, nach);
    } catch (e) {
      if (NETZ(e)) throw e;
      await this.loeschen(nach).catch(() => {});
      await this.c.rename(von, nach);
    }
  }
  loeschen(p) {
    return this.c.remove(p);
  }
  ordner(p) {
    return this.c.send('MKD ' + p);
  }
  ordnerWeg(p) {
    return this.c.send('RMD ' + p);
  }
  ende() {
    this.c.close();
  }
}
// Antworten des Servers tragen eine Nummer. Alles andere ist die Leitung, dort lohnt sich ein neuer Versuch.
const NETZ = e => typeof e.code !== 'number' && !e.level?.startsWith('client-auth') && !(e instanceof SchluesselFrage);

// FTPS baut für jede Datei eine eigene Leitung auf. Lehnt der Server eine ab (425, 426) oder beendet er die Verbindung (421), hilft nur eine neue.
const ABGELEHNT = e => [421, 425, 426].includes(e.code);

/* ---------- Angaben und verständliche Fehler ---------- */
function angabenPruefen({ art, host, port, name, kennwort, ordner = '', seite = '', abdruck = '' }) {
  const nein = t => {
    throw new Error(t);
  };
  if (!['sftp', 'ftps'].includes(art)) nein('Unbekannte Art der Verbindung.');
  host = String(host || '')
    .trim()
    .replace(/^[a-z]+:\/\//i, '')
    .replace(/\/+$/, '');
  if (!/^[a-z0-9.-]+$/i.test(host)) nein('Bitte den Server eintragen, zum Beispiel ftp.example.ch.');
  port = Number(port) || (art === 'sftp' ? 22 : 21);
  if (!Number.isInteger(port) || port < 1 || port > 65535) nein('Der Port muss eine Zahl bis 65535 sein.');
  name = String(name || '').trim();
  if (!name || !kennwort) nein('Bitte Benutzername und Passwort eintragen.');
  if (/[\r\n\0]/.test(kennwort)) nein('Das Passwort enthält ungültige Zeichen.');
  ordner = String(ordner).trim().replace(/\/+$/, '');
  if (/[\\\x00-\x1f]/.test(ordner + name) || ordner.split('/').includes('..')) nein('Das Verzeichnis ist ungültig.');
  seite = String(seite).trim();
  if (seite) {
    const u = URL.canParse(seite) ? new URL(seite) : null;
    if (u?.protocol !== 'https:' || u.username) nein('Die Adresse der Seite muss mit https:// beginnen.');
    seite = (u.origin + u.pathname).replace(/index\.html$/, '').replace(/\/*$/, '/');
  }
  return { art, host, port, name, kennwort: String(kennwort), ordner, seite, abdruck: String(abdruck) };
}
// Der Server zeigt ein gültiges Zertifikat, aber für einen anderen Namen: Die Person sieht, welcher es ist, und entscheidet selbst.
function zertifikatNamen(e) {
  const namen = String(e.cert?.subjectaltname || '')
    .split(', ')
    .map(n => /^DNS:((?:\*\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)+)$/i.exec(n)?.[1])
    .filter(Boolean);
  return namen.length ? namen.slice(0, 3).join(' oder ') : '';
}
function zertifikatSatz(e, z) {
  if (e.code !== 'ERR_TLS_CERT_ALTNAME_INVALID')
    return `Das Zertifikat von ${z.host} ist abgelaufen oder nicht von einer anerkannten Stelle (${e.code}). Bitte beim Hosting nach einem gültigen Zertifikat für FTP fragen.`;
  const namen = zertifikatNamen(e);
  return namen
    ? `Das Zertifikat von ${z.host} lautet auf ${namen}. Gehört dieser Name zu deinem Hosting, trage ihn bei «Server» ein${namen.includes('*') ? ', anstelle des Sterns den Namen aus den Zugangsdaten' : ''}.`
    : `Das Zertifikat von ${z.host} gehört zu einem anderen Namen. Bitte den Servernamen aus den Zugangsdaten des Hostings nehmen, nicht die IP-Adresse oder die eigene Domain.`;
}
function deutsch(e, z) {
  if (e instanceof SchluesselFrage) {
    e.message = `${z.host} zeigt einen anderen Schlüssel als bisher. Bitte unter «Einstellungen», «Online» die Verbindung neu prüfen.`;
    return e;
  }
  const art = z.art === 'sftp' ? 'SFTP' : 'FTPS',
    c = String(e.code ?? ''),
    t = String(e.message);
  const satz =
    e.level === 'client-authentication' || (c === '530' && !e.ohneTls)
      ? `${z.host} nimmt Benutzername oder Passwort nicht an.`
      : /ENOTFOUND|EAI_AGAIN/.test(c + t)
        ? `Der Server ${z.host} wurde nicht gefunden. Bitte Namen und Internetverbindung prüfen.`
        : /CERT|SELF_SIGNED|UNABLE_TO|ALTNAME/i.test(c)
          ? zertifikatSatz(e, z)
          : e.ohneTls
            ? `${z.host} bietet kein verschlüsseltes FTP an. Unverschlüsselt überträgt Plan118 nichts.`
            : /^(552|452)$/.test(c)
              ? 'Auf dem Webserver ist kein Platz mehr.'
              : c === '3' || /^(550|553)$/.test(c)
                ? 'Der Webserver erlaubt das in diesem Verzeichnis nicht.'
                : /ECONNREFUSED|ETIMEDOUT|EHOSTUNREACH|ENETUNREACH/.test(c) || /timed? ?out/i.test(t)
                  ? `${z.host} antwortet auf Port ${z.port} nicht. Bietet das Hosting ${art} an?`
                  : ABGELEHNT(e)
                    ? `${z.host} bricht die Übertragung immer wieder ab (${t}). Bitte später nochmals versuchen. Bietet das Hosting SFTP an, geht es damit zuverlässiger.`
                    : `Die Verbindung zu ${z.host} hat nicht geklappt (${t}).`;
  const f = new Error(satz, { cause: e });
  // Damit es später von selbst nochmals versucht wird
  if (NETZ(e) || ABGELEHNT(e)) f.name = 'NetworkError';
  return f;
}

/* Eine Verbindung, die bei einem Unterbruch einmal neu aufgebaut wird, bei einer abgelehnten Übertragung bis zu dreimal.
   Aufträge laufen nacheinander. */
class Leitung {
  constructor(zugang, verbinden = z => (z.art === 'sftp' ? Sftp : Ftps).verbinden(z)) {
    Object.assign(this, { z: zugang, verbinden, v: null, reihe: Promise.resolve() });
  }
  tun(name, ...werte) {
    const f = this.reihe.then(async () => {
      for (let versuch = 0; ; versuch++)
        try {
          this.v ??= await this.verbinden(this.z);
          return await this.v[name](...werte);
        } catch (e) {
          const mal = ABGELEHNT(e) ? 3 : NETZ(e) ? 1 : 0;
          if (mal) this.trennen();
          if (versuch >= mal || this.zu) throw deutsch(e, this.z);
        }
    });
    this.reihe = f.catch(() => {});
    return f;
  }
  trennen() {
    this.v?.ende();
    this.v = null;
  }
  schliessen() {
    this.zu = true;
    this.trennen();
  }
}

/* ---------- Ein Paket hochladen ---------- */
// Liegt unter der Adresse wirklich, was gerade hochgeladen wurde? «gut», «anders» oder «fehlt»
async function seitePruefen(seite, paket, holen) {
  try {
    const r = await holen(seite + 'paket.json', { signal: AbortSignal.timeout(FRIST) });
    if (!r.ok) return 'fehlt';
    return (await r.json()).verzeichnis === paket.verzeichnis ? 'gut' : 'anders';
  } catch {
    return 'fehlt';
  }
}
/* Beachtet der Webserver die .htaccess? Mit HEAD gefragt: Bei Plesk liefert nginx die Dateien selbst aus,
   dann fehlen bei GET die Kopfzeilen von Apache, obwohl die Regeln gelten. */
async function wirkt(seite, holen) {
  try {
    const r = await holen(seite + 'paket.json', { method: 'HEAD', signal: AbortSignal.timeout(FRIST) });
    return !!r.headers.get('x-frame-options') && r.headers.get('x-content-type-options') === 'nosniff';
  } catch {
    return false;
  }
}
const SCHUTZ = /^# Plan118: /;
const alte = n => [...n].filter(([k, x]) => x.ordner && ALTER_ORDNER.test(k)).map(([k]) => k);
class Hochladen {
  constructor(leitung) {
    this.l = leitung;
    this.ordner = leitung.z.ordner;
    this.angelegt = new Set();
  }
  weg(...n) {
    return pfad(this.ordner, ...n);
  }
  // Zuerst in der Liste nachsehen: Manche FTP-Server trennen die Leitung, wenn man eine fehlende Datei liest
  async paketLesen(n) {
    return n.has('paket.json') ? String(await this.l.tun('lesen', this.weg('paket.json'))) : '';
  }
  // Was liegt im Verzeichnis? Eine fremde Webseite wird nie überschrieben.
  async ansehen() {
    let n;
    try {
      n = await this.l.tun('liste', this.ordner);
    } catch (e) {
      if (!this.ordner || !/^(2|550)$/.test(e.cause?.code)) throw e;
      throw new Error(`Das Verzeichnis «${this.ordner}» gibt es auf dem Server nicht. Bitte zuerst dort anlegen.`, {
        cause: e
      });
    }
    this.paket = null;
    this.roh = await this.paketLesen(n);
    if (this.roh)
      try {
        this.paket = JSON.parse(this.roh);
      } catch (e) {
        if (!(e instanceof SyntaxError)) throw e;
      }
    if (!this.paket?.plan118 && [...n.keys()].some(x => /^index\.(html?|php)$/i.test(x)))
      throw new Error(
        `In «${this.ordner || 'diesem Verzeichnis'}» liegt schon eine andere Webseite. Bitte für Plan118 ein eigenes, leeres Verzeichnis nehmen.`
      );
    return n;
  }
  async beginnen({ kennung, selbst }) {
    const n = await this.ansehen();
    this.kennung = kennung;
    this.wechsel = !!this.paket && this.paket.kennung !== kennung;
    if (this.wechsel && selbst)
      throw new Error(
        'Auf dem Webserver gilt ein anderes Kennwort, als hier eingetragen ist. Trage unter «Einstellungen», «Online» das richtige ein und klicke auf «Jetzt hochladen».'
      );
    if (!n.has(ORDNER)) await this.l.tun('ordner', this.weg(ORDNER));
    this.angelegt.add(ORDNER);
    for (const [k, x] of n) if (x.ordner) this.angelegt.add(k);
    this.da = await this.l.tun('liste', this.weg(ORDNER));
    return {
      da: [...this.da].filter(([k]) => PLANDATEI.test(k)).map(([k, x]) => [`${ORDNER}/${k}`, x.gross]),
      fassung: this.paket?.fassung || '',
      bekannt: !!this.paket && !this.wechsel,
      wechsel: this.wechsel,
      inhalt: this.wechsel ? '' : this.paket?.inhalt || '',
      alteOrdner: alte(n)
    };
  }
  /* Ordner früherer Pakete löschen, die jemand von Hand hochgeladen hat. Nur Dateien, die sicher von Plan118 sind:
     Liegt etwas anderes darin, bleibt der Ordner mit allem, was fremd ist. */
  async aufraeumen(melden = () => {}) {
    const n = await this.ansehen(),
      bleibt = [];
    let geloescht = 0;
    // Zeigt die Seite noch auf einen dieser Ordner, wird sie gebraucht
    if (!this.paket?.plan118 || !n.has(ORDNER) || JSON.stringify(this.paket).includes('plaene-'))
      throw new Error('Die Online-Seite braucht diese Ordner noch. Bitte zuerst «Jetzt hochladen».');
    for (const o of alte(n)) {
      let fremd = false;
      for (const [k, x] of await this.l.tun('liste', this.weg(o))) {
        if (/^\.\.?$/.test(k)) continue;
        if (x.ordner || !PLANDATEI.test(k)) {
          fremd = true;
          continue;
        }
        await this.l.tun('loeschen', this.weg(o, k));
        melden(++geloescht);
      }
      if (fremd) bleibt.push(o);
      else await this.l.tun('ordnerWeg', this.weg(o));
    }
    return { geloescht, bleibt };
  }
  // Zuerst unter einem anderen Namen, damit auf der Seite nie eine halbe Datei steht
  async datei(name, inhalt) {
    if (!/^[a-zA-Z0-9_-][a-zA-Z0-9._-]*(\/[a-zA-Z0-9_-][a-zA-Z0-9._-]*)?$/.test(name))
      throw new Error('Ungültiger Dateiname: ' + name);
    // Eine leere Datei lehnen FTP-Server mit «425 Unable to build data connection» ab, und die Seite braucht keine
    if (!inhalt.length) throw new Error(`Die Datei «${name}» ist leer.`);
    const [ordner, rest] = name.split('/');
    if (rest && !this.angelegt.has(ordner)) {
      await this.l.tun('ordner', this.weg(ordner));
      this.angelegt.add(ordner);
    }
    const ziel = this.weg(name);
    await this.l.tun('schreiben', ziel + '.teil', Buffer.from(inhalt));
    await this.l.tun('umbenennen', ziel + '.teil', ziel);
    if (ordner === ORDNER) this.da.set(rest, { gross: inhalt.length });
  }
  /* Legt die .htaccess ab, aber nur, wenn sich danach nachsehen lässt, dass die Seite noch erscheint. Sonst kommt der alte Zustand zurück.
     Eine fremde .htaccess bleibt immer, wie sie ist.
     Liefert «gut», «adresse» (nicht bekannt), «fremd», «wirkungslos», «abgelehnt» oder «offen» (jetzt nicht zu prüfen). */
  async schuetzen(text, paket, holen, abgelehnt) {
    const { seite } = this.l.z,
      ziel = this.weg('.htaccess'),
      pruefen = () => seitePruefen(seite, paket, holen);
    let alt = null;
    // Zuerst fragen, ob es sie gibt: Manche FTP-Server trennen die Leitung, wenn man eine fehlende Datei liest
    if ((await this.l.tun('liste', this.ordner)).has('.htaccess') || (await this.l.tun('gibt', ziel)))
      try {
        alt = await this.l.tun('lesen', ziel);
      } catch (e) {
        if (e.name === 'NetworkError') throw e;
        return 'fremd'; // da, aber nicht lesbar
      }
    if (alt?.length && !SCHUTZ.test(alt)) return 'fremd';
    if (!seite) return 'adresse';
    if (alt?.length && String(alt) === text) return (await wirkt(seite, holen)) ? 'gut' : 'wirkungslos';
    if (abgelehnt) return 'abgelehnt';
    if ((await pruefen()) !== 'gut') return 'offen';
    const legen = async b => {
      await this.l.tun('schreiben', ziel + '.teil', b);
      await this.l.tun('umbenennen', ziel + '.teil', ziel);
    };
    await legen(Buffer.from(text));
    if ((await pruefen()) === 'gut') return (await wirkt(seite, holen)) ? 'gut' : 'wirkungslos';
    if (alt?.length) await legen(alt);
    else await this.l.tun('loeschen', ziel);
    // Geht es ohne die Datei wieder, lag es an ihr. Sonst war nur die Verbindung weg.
    return (await pruefen()) === 'gut' ? 'abgelehnt' : 'offen';
  }
  /* Ab hier gilt das neue Paket. Dateien, die es nicht mehr braucht, bleiben noch einen Tag, weil jemand die alte Fassung offen haben kann.
     Bei einem neuen Kennwort gehen sie sofort weg. */
  async fertig(paket, noetig, seit = {}, jetzt = Date.now()) {
    // Hat inzwischen ein anderer Computer hochgeladen, fehlt dessen Plan in diesem Paket. Dann beginnt es von vorn.
    if ((await this.paketLesen(await this.l.tun('liste', this.ordner))) !== this.roh)
      throw Object.assign(
        new Error('Ein anderer Computer hat gleichzeitig hochgeladen. Bitte nochmals «Jetzt hochladen».'),
        { name: 'GleichzeitigError' }
      );
    await this.datei('paket.json', Buffer.from(JSON.stringify({ ...paket, kennung: this.kennung })));
    const braucht = new Set(noetig.map(n => n.split('/')[1])),
      neu = {};
    for (const n of this.da.keys()) {
      if (!PLANDATEI.test(n) || braucht.has(n)) continue;
      const ab = seit[n] || jetzt;
      if (this.wechsel || jetzt - ab >= TAG) await this.l.tun('loeschen', this.weg(ORDNER, n));
      else neu[n] = ab;
    }
    return neu;
  }
}

module.exports = { Hochladen, Leitung, SchluesselFrage, angabenPruefen, seitePruefen };
