'use strict';
// Speicherort «Google Drive»: direkter Zugriff über die Drive-Schnittstelle, ohne Zusatzprogramm.
// Jede Feuerwehr benutzt ihren eigenen OAuth-Zugang vom Typ «Desktop-App» (docs/google-einrichten.md).
const http = require('node:http');
const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const LOGO = path.join(__dirname, '..', 'web', 'logo.svg');
const { Tresor } = require('./tresor');
const { AblageFehler, nichtGefunden, pruefeTeile } = require('./fehler');

const ORDNER = 'application/vnd.google-apps.folder';
const FELDER = 'id,name,mimeType,createdTime,modifiedTime,md5Checksum,size';
const UMFANG = 'openid email https://www.googleapis.com/auth/drive';
const FRISCH = 4000; // so lange gilt eine Ordnerliste, ohne neu zu fragen (Millisekunden)
const PFLEGE = 2500, // älter wird eine benutzte Liste im Hintergrund erneuert
  WARTEND = 10000, // und gilt so lange weiter, bis die neue da ist
  BENUTZT = 60000; // danach ruht die Pflege
const warte = ms => new Promise(r => setTimeout(r, ms));
const b64url = b => b.toString('base64url');
const zitat = t => t.replace(/\\/g, '\\\\').replace(/'/g, "\\'");

const ADRESSEN = {
  anmelden: 'https://accounts.google.com/o/oauth2/v2/auth',
  token: 'https://oauth2.googleapis.com/token',
  widerrufen: 'https://oauth2.googleapis.com/revoke',
  api: 'https://www.googleapis.com'
};

// Liest die Datei, die Google beim Anlegen des Zugangs zum Herunterladen anbietet
function zugangLesen(text) {
  let j;
  try {
    j = JSON.parse(text);
  } catch {
    throw new Error('Das ist keine Zugangsdatei von Google.');
  }
  if (j.web)
    throw new Error(
      'Dieser Zugang ist vom Typ «Webanwendung». Bitte in Google einen Zugang vom Typ «Desktop-App» anlegen.'
    );
  const z = j.installed;
  if (!z?.client_id)
    throw new Error('In dieser Datei fehlt der Zugang. Bitte die JSON-Datei wählen, die Google beim Anlegen anbietet.');
  return { id: z.client_id, geheimnis: z.client_secret || '' };
}

// Der Grund steht als Kürzel in der Antwort, zum Beispiel «insufficientFilePermissions»
function grundLesen(text) {
  try {
    const { error } = JSON.parse(text);
    return error.errors?.[0]?.reason || error.status || error.message || '';
  } catch {
    return '';
  }
}

class DriveKonto {
  // zugang: {id, geheimnis}. speichern(token) legt das Anmeldetoken verschlüsselt ab.
  constructor({
    zugang,
    token = null,
    speichern = () => {},
    fetch = globalThis.fetch,
    adressen = {},
    lager = null,
    tresor = new Tresor()
  }) {
    Object.assign(this, { zugang, token, speichern, fetch, lager, tresor, adressen: { ...ADRESSEN, ...adressen } });
    this.kurz = null;
    this.pause = 300; // vor dem ersten Wiederholen, danach jedes Mal doppelt so lang
    this.listen = new Map();
  }

  get angemeldet() {
    return !!this.token;
  }

  async anmelden(oeffnen, { frist = 300000 } = {}) {
    const pruef = b64url(crypto.randomBytes(48)),
      zustand = b64url(crypto.randomBytes(24));
    let fertig, kaputt;
    const code = new Promise((r, x) => {
      fertig = r;
      kaputt = x;
    });
    code.catch(() => {});
    const logo = await fs.readFile(LOGO, 'utf8').catch(() => '');
    const server = http.createServer((q, a) => {
      const u = new URL(q.url, 'http://127.0.0.1');
      if (u.pathname !== '/') {
        a.writeHead(404).end();
        return;
      }
      const gut = u.searchParams.get('state') === zustand && u.searchParams.get('code');
      a.writeHead(gut ? 200 : 400, { 'content-type': 'text/html; charset=utf-8', connection: 'close' });
      a.end(
        `<!doctype html><html lang="de-CH"><meta charset="utf-8"><title>Plan118</title><style>body{font:18px/1.5 system-ui,sans-serif;margin:15vh auto;max-width:26em;padding:0 20px;text-align:center}svg{width:110px;height:110px}</style>${logo}<h1>Plan118</h1><p>${gut ? 'Anmeldung abgeschlossen. Du kannst dieses Fenster schliessen und zu Plan118 zurückkehren.' : 'Die Anmeldung wurde nicht abgeschlossen. Bitte in Plan118 nochmals versuchen.'}</p>`
      );
      if (gut) fertig(gut);
      else if (u.searchParams.get('state') === zustand)
        kaputt(new Error('Die Anmeldung bei Google wurde abgebrochen.'));
    });
    await new Promise((r, x) => {
      server.once('error', x);
      server.listen(0, '127.0.0.1', r);
    });
    const zurueck = `http://127.0.0.1:${server.address().port}`,
      uhr = setTimeout(
        () => kaputt(new Error('Die Anmeldung bei Google hat zu lange gedauert. Bitte nochmals versuchen.')),
        frist
      );
    try {
      await oeffnen(
        this.adressen.anmelden +
          '?' +
          new URLSearchParams({
            client_id: this.zugang.id,
            redirect_uri: zurueck,
            response_type: 'code',
            scope: UMFANG,
            state: zustand,
            access_type: 'offline',
            prompt: 'consent select_account',
            code_challenge_method: 'S256',
            code_challenge: b64url(crypto.createHash('sha256').update(pruef).digest())
          })
      );
      const j = await this.tokenHolen({
        grant_type: 'authorization_code',
        code: await code,
        redirect_uri: zurueck,
        code_verifier: pruef
      });
      if (!j.refresh_token) throw new Error('Google hat keine dauerhafte Anmeldung erlaubt. Bitte nochmals anmelden.');
      if (!(j.scope || '').split(' ').includes('https://www.googleapis.com/auth/drive'))
        throw new Error(
          'Der Zugriff auf Google Drive wurde nicht erlaubt. Bitte bei der Anmeldung das Häkchen für Drive setzen.'
        );
      let mail = '';
      try {
        mail = JSON.parse(Buffer.from(j.id_token.split('.')[1], 'base64url')).email || '';
      } catch {
        /* nur zur Anzeige */
      }
      this.token = { refresh: j.refresh_token, mail };
      this.listen.clear();
      await this.speichern(this.token);
      return mail;
    } finally {
      clearTimeout(uhr);
      server.close();
      server.closeAllConnections?.();
    }
  }

  async tokenHolen(felder) {
    const a = await this.netz(this.adressen.token, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: this.zugang.id,
        client_secret: this.zugang.geheimnis,
        ...felder
      }).toString()
    });
    const j = await a.json().catch(() => ({}));
    if (!a.ok) {
      if (j.error === 'invalid_grant') {
        this.kurz = null;
        throw new AblageFehler(
          'AnmeldungFehler',
          'Die Anmeldung bei Google ist abgelaufen. Bitte unter «Einstellungen», «Speicherort» neu anmelden.'
        );
      }
      throw new Error(`Google lehnt die Anmeldung ab (${j.error_description || j.error || a.status}).`);
    }
    this.kurz = { wert: j.access_token, bis: Date.now() + (j.expires_in || 3600) * 1000 - 60000 };
    return j;
  }

  async schluessel() {
    if (!this.token) throw new AblageFehler('AnmeldungFehler', 'Du bist nicht bei Google angemeldet.');
    if (this.kurz && this.kurz.bis > Date.now()) return this.kurz.wert;
    this.holt ??= this.tokenHolen({ grant_type: 'refresh_token', refresh_token: this.token.refresh }).finally(() => {
      this.holt = null;
    });
    await this.holt;
    return this.kurz.wert;
  }

  async abmelden() {
    const t = this.token;
    this.token = null;
    this.kurz = null;
    this.listen.clear();
    await this.speichern(null);
    if (t)
      await this.fetch(this.adressen.widerrufen, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ token: t.refresh }).toString() // nicht in der Adresse, die landet in Protokollen
      }).catch(() => {});
  }

  async netz(url, opt) {
    try {
      return await this.fetch(url, opt);
    } catch {
      throw new AblageFehler('NetzFehler', 'Google Drive ist nicht erreichbar. Bitte die Internetverbindung prüfen.');
    }
  }

  // wiederholbar: Anfragen, die bei einem Wiederholen nichts doppelt anlegen
  async ruf(weg, { par = {}, wiederholbar = true, ...opt } = {}) {
    const url = this.adressen.api + weg + '?' + new URLSearchParams({ supportsAllDrives: 'true', ...par });
    for (let i = 0; ; i++) {
      const a = await this.netz(url, {
        ...opt,
        headers: { ...opt.headers, authorization: 'Bearer ' + (await this.schluessel()) }
      });
      if (a.ok) return a;
      const text = await a.text().catch(() => '');
      if (a.status === 401 && i === 0) {
        this.kurz = null;
        continue;
      }
      const grund = a.status === 403 ? grundLesen(text) : '',
        // Bei sehr vielen Anfragen antwortet Google auch mit einer Webseite statt mit einem Grund
        bremse = a.status === 429 || (a.status === 403 && (!grund || /rateLimitExceeded/i.test(grund)));
      if ((bremse && i < 7) || (wiederholbar && a.status >= 500 && i < 5)) {
        await warte(this.pause * 2 ** i + Math.random() * 200);
        continue;
      }
      if (a.status === 404) throw nichtGefunden('Datei in Google Drive');
      if (a.status === 403)
        throw new AblageFehler(
          'NotAllowedError',
          /accessNotConfigured|has not been used/i.test(text)
            ? 'Die Google-Drive-Schnittstelle ist im Google-Projekt noch nicht eingeschaltet (Anleitung, Schritt 2).'
            : bremse
              ? 'Google Drive bremst gerade, weil zu viele Anfragen kamen. Bitte in ein paar Minuten nochmals versuchen.'
              : (opt.method || 'GET') === 'GET'
                ? `Google Drive gibt die Datei nicht heraus (${grund}).`
                : `Google Drive erlaubt das nicht. Fehlt dir das Schreibrecht auf den Ordner? (${grund})`
        );
      throw new Error(`Google Drive antwortet mit Fehler ${a.status}.`);
    }
  }

  async seiten(weg, par, feld) {
    const l = [];
    let pageToken;
    do {
      const j = await (await this.ruf(weg, { par: { ...par, ...(pageToken ? { pageToken } : {}) } })).json();
      l.push(...(j[feld] || []));
      pageToken = j.nextPageToken;
    } while (pageToken);
    return l;
  }

  // Inhalt eines Ordners. Drive erlaubt gleiche Namen: Die älteste Datei behält ihn, weitere heissen «Name (2).json».
  // Damit fallen doppelt angelegte Pläne gleich auf wie Kopien aus einem Abgleichprogramm.
  inhalt(id, frisch = false) {
    const da = this.listen.get(id),
      jetzt = Date.now();
    this.pflegen();
    if (da && !frisch && jetzt - da.zeit < (da.neue ? WARTEND : FRISCH)) {
      da.benutzt = jetzt;
      return da.liste;
    }
    const e = this.holen(id);
    e.fertig = da?.fertig;
    this.listen.set(id, e);
    return e.liste;
  }

  // fertig: die letzte bekannte Liste, auch wenn sie abgelaufen ist
  holen(id) {
    const e = { zeit: Date.now(), benutzt: Date.now() };
    e.liste = this.seiten(
      '/drive/v3/files',
      {
        q: `'${zitat(id)}' in parents and trashed = false`,
        fields: `nextPageToken,files(${FELDER})`,
        pageSize: '1000',
        includeItemsFromAllDrives: 'true'
      },
      'files'
    ).then(l => {
      const m = new Map();
      for (const f of l.sort((a, b) => a.createdTime.localeCompare(b.createdTime) || a.id.localeCompare(b.id))) {
        if (f.mimeType.startsWith('application/vnd.google-apps.') && f.mimeType !== ORDNER) continue; // Google-Dokumente sind keine Dateien
        let n = f.name.replace(/[\\/]/g, '-');
        if (m.has(n)) {
          if (f.mimeType === ORDNER) {
            m.get(n).weitere = [...(m.get(n).weitere || []), f.id];
            continue;
          }
          const p = n.lastIndexOf('.'),
            [a, b] = p > 0 ? [n.slice(0, p), n.slice(p)] : [n, ''];
          let i = 2;
          while (m.has(`${a} (${i})${b}`)) i++;
          n = `${a} (${i})${b}`;
        }
        m.set(n, { ...f, ordner: f.mimeType === ORDNER });
      }
      e.fertig = m;
      return m;
    });
    e.liste.catch(() => {
      if (this.listen.get(id) === e) this.listen.delete(id);
    });
    return e;
  }

  // Solange jemand arbeitet, bleiben die benutzten Listen von selbst aktuell. So wartet beim Klicken niemand auf Google.
  pflegen() {
    if (this.uhr) return;
    this.uhr = setInterval(() => {
      const jetzt = Date.now();
      let benutzt = false;
      for (const [id, da] of this.listen) {
        if (jetzt - da.benutzt > BENUTZT) continue;
        benutzt = true;
        if (da.neue || !da.fertig || jetzt - da.zeit < PFLEGE) continue;
        const e = (da.neue = this.holen(id));
        e.liste.then(
          () => {
            e.benutzt = da.benutzt;
            // Wurde inzwischen geschrieben oder neu gefragt, gilt jenes
            if (this.listen.get(id) === da) this.listen.set(id, e);
          },
          () => {
            da.neue = null;
          }
        );
      }
      if (!benutzt) this.ruhen();
    }, 500);
    this.uhr.unref?.();
  }

  ruhen() {
    clearInterval(this.uhr);
    this.uhr = null;
  }

  // Nach dem Schreiben kennt man den neuen Stand, ohne den Ordner nochmals zu lesen
  async merken(ordner, name, f) {
    for (let da; (da = this.listen.get(ordner));) {
      const m = await da.liste.catch(() => null);
      if (this.listen.get(ordner) !== da) continue;
      if (!m) return this.vergiss(ordner);
      const neu = new Map(m).set(name, { ...f, ordner: false });
      this.listen.set(ordner, { zeit: da.zeit, benutzt: Date.now(), liste: Promise.resolve(neu), fertig: neu });
      return;
    }
  }

  vergiss(id) {
    this.listen.delete(id);
  }

  // Für die Auswahl des Ordners: Meine Ablage, geteilte Ablagen, für mich freigegebene Ordner
  async auswahl(id) {
    const q = {
      fields: `nextPageToken,files(id,name)`,
      pageSize: '1000',
      includeItemsFromAllDrives: 'true',
      orderBy: 'name'
    };
    if (id === 'ablagen')
      return this.seiten('/drive/v3/drives', { pageSize: '100', fields: 'nextPageToken,drives(id,name)' }, 'drives');
    if (id === 'freigegeben')
      return this.seiten(
        '/drive/v3/files',
        { ...q, q: `sharedWithMe = true and mimeType = '${ORDNER}' and trashed = false` },
        'files'
      );
    return this.seiten(
      '/drive/v3/files',
      { ...q, q: `'${zitat(id)}' in parents and mimeType = '${ORDNER}' and trashed = false` },
      'files'
    );
  }

  async anlegen(name, eltern, inhalt) {
    if (inhalt === undefined)
      return (
        await this.ruf('/drive/v3/files', {
          method: 'POST',
          wiederholbar: false,
          par: { fields: FELDER },
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ name, mimeType: ORDNER, parents: [eltern] })
        })
      ).json();
    const g = 'plan118-' + crypto.randomUUID(),
      daten = Buffer.from(inhalt);
    const body = Buffer.concat([
      Buffer.from(
        `--${g}\r\ncontent-type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name, parents: [eltern] })}\r\n--${g}\r\ncontent-type: ${typ(name)}\r\n\r\n`
      ),
      daten,
      Buffer.from(`\r\n--${g}--`)
    ]);
    return (
      await this.ruf('/upload/drive/v3/files', {
        method: 'POST',
        wiederholbar: false,
        par: { uploadType: 'multipart', fields: FELDER },
        headers: { 'content-type': `multipart/related; boundary=${g}` },
        body
      })
    ).json();
  }

  // Der Zwischenspeicher gilt nur für genau eine Fassung (Prüfsumme von Google)
  imLager(f) {
    return (
      this.lager &&
      f.md5Checksum &&
      path.join(this.lager, crypto.createHash('sha256').update(f.id).digest('hex').slice(0, 32))
    );
  }

  async einlagern(f, inhalt) {
    const datei = this.imLager(f);
    if (!datei) return;
    try {
      await fs.mkdir(this.lager, { recursive: true });
      await fs.writeFile(datei, this.tresor.zu(inhalt), { mode: 0o600 });
    } catch (e) {
      console.warn('Zwischenspeicher', e.message);
    }
  }

  async laden(f) {
    const datei = this.imLager(f);
    if (datei)
      try {
        const b = this.tresor.auf(await fs.readFile(datei));
        if (crypto.createHash('md5').update(b).digest('hex') === f.md5Checksum) return b;
      } catch {
        /* noch nicht da */
      }
    const b = Buffer.from(
      await (await this.ruf(`/drive/v3/files/${encodeURIComponent(f.id)}`, { par: { alt: 'media' } })).arrayBuffer()
    );
    await this.einlagern(f, b);
    return b;
  }
}
const typ = n =>
  ({ json: 'application/json', pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg' })[
    n.split('.').pop().toLowerCase()
  ] || 'application/octet-stream';

class DriveAblage {
  constructor(konto, wurzel) {
    this.konto = konto;
    this.wurzel = wurzel;
    this.legtAn = new Map();
  }

  // Google listet auch einen Ordner im Papierkorb ohne Fehler auf. Ohne diese Prüfung sähe es aus, als gäbe es keine Pläne.
  bereit() {
    if (!this.geprueft || Date.now() - this.geprueft.zeit > 60e3) {
      const lauf = this.konto
        .ruf(`/drive/v3/files/${encodeURIComponent(this.wurzel)}`, { par: { fields: 'name,trashed' } })
        .then(a => a.json())
        .then(f => {
          if (f.trashed)
            throw new AblageFehler(
              'PapierkorbFehler',
              `Der Ordner «${f.name}» liegt in Google Drive im Papierkorb. Bitte dort wiederherstellen oder unter «Einstellungen», «Speicherort» einen anderen wählen.`
            );
        });
      this.geprueft = { zeit: Date.now(), lauf };
      lauf.catch(() => {
        this.geprueft = null;
      });
    }
    return this.geprueft.lauf;
  }

  async ordnerId(teile) {
    const bereit = this.bereit();
    bereit.catch(() => {});
    try {
      return await this.suchen(teile);
    } finally {
      await bereit; // liegt der Speicherort im Papierkorb, zählt diese Meldung
    }
  }

  async suchen(teile) {
    // Die Ordner sind meist schon bekannt. Dann werden alle gleichzeitig gefragt statt einer nach dem anderen.
    for (let i = 0, id = this.wurzel; id && i <= teile.length; i++) {
      this.konto.inhalt(id).catch(() => {});
      id = this.konto.listen.get(id)?.fertig?.get(teile[i])?.id;
    }
    let id = this.wurzel;
    for (const t of pruefeTeile(teile)) {
      let e = (await this.konto.inhalt(id)).get(t);
      if (!e) e = (await this.konto.inhalt(id, true)).get(t);
      if (!e?.ordner) throw nichtGefunden(t);
      id = e.id;
    }
    return id;
  }

  async liste(teile) {
    return [...(await this.konto.inhalt(await this.ordnerId(teile)))].map(([name, f]) => ({
      name,
      art: f.ordner ? 'ordner' : 'datei'
    }));
  }

  async eintrag(teile, frisch) {
    pruefeTeile(teile);
    const f = (await this.konto.inhalt(await this.ordnerId(teile.slice(0, -1)), frisch)).get(teile.at(-1));
    if (!f) throw nichtGefunden(teile.at(-1));
    return f;
  }

  async art(teile) {
    if (!teile.length) return 'ordner';
    return (await this.eintrag(teile).catch(() => this.eintrag(teile, true))).ordner ? 'ordner' : 'datei';
  }

  async lesen(teile, frisch) {
    const f = await this.eintrag(teile, frisch).catch(e => {
      if (e.name !== 'NotFoundError') throw e;
      return this.eintrag(teile, true);
    });
    if (f.ordner) throw nichtGefunden(teile.at(-1));
    return { inhalt: await this.konto.laden(f), geaendert: Date.parse(f.modifiedTime) };
  }

  async ordner(teile) {
    pruefeTeile(teile);
    for (let i = 1; i <= teile.length; i++) {
      const k = JSON.stringify(teile.slice(0, i));
      if (!this.legtAn.has(k))
        this.legtAn.set(
          k,
          (async () => {
            const eltern = await this.ordnerId(teile.slice(0, i - 1));
            if (
              (await this.konto.inhalt(eltern)).get(teile[i - 1])?.ordner ||
              (await this.konto.inhalt(eltern, true)).get(teile[i - 1])?.ordner
            )
              return;
            await this.konto.anlegen(teile[i - 1], eltern);
            this.konto.vergiss(eltern);
          })().finally(() => this.legtAn.delete(k))
        );
      await this.legtAn.get(k);
    }
  }

  // Prüfsumme der Fassung, die jetzt in Drive liegt, oder null. Fragt die Datei selbst, die Liste des Ordners hinkt manchmal nach.
  async summe(teile) {
    const f = await this.eintrag(teile).catch(e => {
      if (e.name !== 'NotFoundError') throw e;
      return this.ordnerId(teile.slice(0, -1))
        .then(id => this.konto.inhalt(id, true))
        .then(l => l.get(teile.at(-1)));
    });
    if (!f) return null;
    const j = await (
      await this.konto.ruf(`/drive/v3/files/${encodeURIComponent(f.id)}`, { par: { fields: 'md5Checksum,trashed' } })
    ).json();
    return j.trashed ? null : j.md5Checksum;
  }

  async schreiben(teile, inhalt) {
    const eltern = await this.ordnerId(teile.slice(0, -1)),
      f = (await this.konto.inhalt(eltern, true)).get(pruefeTeile(teile).at(-1));
    if (f?.ordner) throw new AblageFehler('TypeMismatchError', 'Unter diesem Namen gibt es schon einen Ordner.');
    let neu;
    try {
      neu = f
        ? await (
            await this.konto.ruf(`/upload/drive/v3/files/${encodeURIComponent(f.id)}`, {
              method: 'PATCH',
              par: { uploadType: 'media', fields: FELDER },
              headers: { 'content-type': typ(teile.at(-1)) },
              body: Buffer.from(inhalt)
            })
          ).json()
        : await this.konto.anlegen(teile.at(-1), eltern, inhalt);
    } catch (e) {
      this.konto.vergiss(eltern); // ob Google noch gespeichert hat, ist offen
      throw e;
    }
    await this.konto.einlagern(neu, Buffer.from(inhalt));
    await this.konto.merken(eltern, teile.at(-1), neu);
  }

  // Drive kennt kein «nur anlegen, wenn frei». Darum: anlegen, nachsehen, und bei zwei gleichen gewinnt die ältere.
  async neu(teile, inhalt) {
    const name = pruefeTeile(teile).at(-1),
      eltern = await this.ordnerId(teile.slice(0, -1));
    if ((await this.konto.inhalt(eltern, true)).has(name)) return false;
    const f = await this.konto.anlegen(name, eltern, inhalt),
      sieger = (await this.konto.inhalt(eltern, true)).get(name);
    if (sieger?.id === f.id) return true;
    await this.wegwerfen(f.id);
    this.konto.vergiss(eltern);
    return false;
  }

  // In den Papierkorb statt endgültig, dort holt man sie 30 Tage lang zurück
  wegwerfen(id) {
    return this.konto.ruf(`/drive/v3/files/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: '{"trashed":true}'
    });
  }

  async loeschen(teile) {
    if (!teile.length) throw new AblageFehler('TypeError', 'Der Speicherort selbst wird nie gelöscht.');
    const f = await this.eintrag(teile, true);
    if (f.ordner && ((await this.konto.inhalt(f.id, true)).size || f.weitere))
      throw new AblageFehler('InvalidModificationError', 'Der Ordner ist nicht leer.');
    await this.wegwerfen(f.id);
    this.konto.vergiss(await this.ordnerId(teile.slice(0, -1)));
  }
}
module.exports = { DriveKonto, DriveAblage, zugangLesen };
