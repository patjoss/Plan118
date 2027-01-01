'use strict';
/* Node lädt «fetch» und was dazugehört erst beim ersten Zugriff. Selten misslang das mitten im Start
   («markResourceTiming» fehlte), und das Fenster blieb leer. Darum gleich zu Beginn, bevor etwas dazwischenkommt. */
performance.now();
new Request('data:,', { headers: new Headers() });
const { app, BrowserWindow, Menu, dialog, ipcMain, net, protocol, safeStorage, session, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { AblageFehler } = require('./fehler');
const { NeueDatei } = require('./datei');
const { drucken } = require('./drucken');
const { OrdnerAblage } = require('./ordner');
const { DriveKonto, DriveAblage, zugangLesen } = require('./drive');
const { neuStarten, paketInstallieren } = require('./paket');
const { lesen: lizenzLesen } = require('./lizenz');
const { pruefen: signaturPruefen } = require('./signatur');
const { Hochladen, Leitung, SchluesselFrage, angabenPruefen, seitePruefen } = require('./server');
const { Updates } = require('./update');
const { bereinigt: vorgabenBereinigt, vorgabenLesen } = require('./vorgaben');
const { DavAblage, DavKonto } = require('./webdav');
const { Nachlauf } = require('./nachlauf');
const { tresore } = require('./tresor');

// Nur für Tests: eigenes Datenverzeichnis und nachgebildetes Google
const TEST = !app.isPackaged && process.env.PLAN118_TEST ? JSON.parse(process.env.PLAN118_TEST) : null;
if (TEST) app.setPath('userData', TEST.daten);
if (TEST?.schluesselbund) safeStorage.setUsePlainTextEncryption(true); // nachgebildeter Schlüsselbund
// Datum und Uhrzeit in den Eingabefeldern wie in der Schweiz üblich, auch auf einem englischen Betriebssystem
app.commandLine.appendSwitch('lang', 'de-CH');
const WEB = path.join(__dirname, '..', 'web'),
  DEV = app.isPackaged && app.getVersion().includes('-dev'), // «Plan118 Dev», siehe bau/paket.js
  HERKUNFT = 'app://plan118',
  ABGEBROCHEN = -3, // net::ERR_ABORTED, zum Beispiel ein verhinderter Seitenwechsel
  EXTERN = /^(https?:|mailto:|tel:)/; // nur solche Adressen gehen an den Browser
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }
]);

/* ---------- Angaben, die nur auf diesem Computer gelten ---------- */
const konfigDatei = () => path.join(app.getPath('userData'), 'konfig.json');
let konfig = { art: null, orte: {}, zugang: null, geheim: {} };
function konfigLaden() {
  try {
    konfig = { ...konfig, ...JSON.parse(fs.readFileSync(konfigDatei(), 'utf8')) };
  } catch (e) {
    if (e.code !== 'ENOENT') console.error('konfig.json', e);
  }
}
function konfigSichern() {
  const d = konfigDatei();
  fs.mkdirSync(path.dirname(d), { recursive: true });
  fs.writeFileSync(d + '.neu', JSON.stringify(konfig, null, 2), { mode: 0o600 });
  fs.renameSync(d + '.neu', d);
}
// Passwörter und Anmeldung liegen verschlüsselt mit dem Schlüssel des Betriebssystems. Fehlt dieser, gelten sie nur bis zum Schliessen.
const fluechtig = new Map();
const verschluesselbar = () =>
  safeStorage.isEncryptionAvailable() &&
  (process.platform !== 'linux' || !!TEST?.schluesselbund || safeStorage.getSelectedStorageBackend() !== 'basic_text');
function geheimSetzen(k, wert) {
  fluechtig.delete(k);
  delete konfig.geheim[k];
  if (wert != null) {
    if (verschluesselbar()) konfig.geheim[k] = safeStorage.encryptString(JSON.stringify(wert)).toString('base64');
    else fluechtig.set(k, wert);
  }
  konfigSichern();
}
function geheimLesen(k) {
  if (fluechtig.has(k)) return fluechtig.get(k);
  try {
    return konfig.geheim[k] ? JSON.parse(safeStorage.decryptString(Buffer.from(konfig.geheim[k], 'base64'))) : null;
  } catch (e) {
    console.error('Geheimnis nicht lesbar', k, e.message);
    return null;
  }
}

/* ---------- Kopien und wartende Änderungen auf diesem Computer ---------- */
const lager = (name = 'zwischenspeicher') => path.join(app.getPath('userData'), name);
let tresor; // verschlüsselt sie (tresor.js)
async function tresorOeffnen() {
  tresor = tresore({
    sicher: verschluesselbar(),
    hat: k => !!konfig.geheim[k],
    lesen: geheimLesen,
    setzen: geheimSetzen,
    verschieben(k, nach) {
      konfig.geheim[nach] = konfig.geheim[k];
    }
  });
  const kopien = [lager(), davLager()];
  // Kopien mit dem Schlüssel einer früheren Sitzung sind nicht mehr lesbar
  if (!tresor.bleibt) for (const o of kopien) await fs.promises.rm(o, { recursive: true, force: true });
  else if (!konfig.lagerZu)
    (async () => {
      for (const o of kopien) await tresor.kopien.ordnerNachholen(o);
      konfig.lagerZu = true;
      konfigSichern();
    })().catch(e => console.error('Zwischenspeicher', e.message));
}

/* ---------- Speicherorte ---------- */
let konto = null,
  dav = null; // Anmeldung bei Google und beim WebDAV-Server
const ablagen = new Map(),
  kandidaten = new Map(); // Kandidat: gewählter, aber noch nicht festgelegter Ordner
const netzHolen = (u, o) => net.fetch(u, { ...o, credentials: 'omit', cache: 'no-store' });
// Der eingebaute Zugang gilt für alle. Eine Feuerwehr kann stattdessen ihren eigenen wählen.
function eingebauterZugang() {
  try {
    return zugangLesen(
      fs.readFileSync(TEST ? TEST.eingebaut || '' : path.join(__dirname, 'google-client.json'), 'utf8')
    );
  } catch (e) {
    if (e.code !== 'ENOENT') console.error('google-client.json', e.message);
    return null;
  }
}
const zugang = () => konfig.zugang || (eingebaut ??= eingebauterZugang());
let eingebaut;
function kontoBauen() {
  ablagen.clear();
  konto = zugang()
    ? new DriveKonto({
        zugang: zugang(),
        token: geheimLesen('google'),
        speichern: t => geheimSetzen('google', t),
        fetch: netzHolen,
        adressen: TEST?.google || {},
        lager: lager(),
        tresor: tresor.kopien
      })
    : null;
}
const davLager = () => lager('zwischenspeicher-webdav');
function davBauen() {
  ablagen.clear();
  const zugang = geheimLesen('webdav');
  dav = zugang && new DavKonto({ zugang, fetch: netzHolen, lager: davLager(), tresor: tresor.kopien });
}
// «vorher:ziel» ist der Ordner, der vor dem letzten Wechsel galt
const ortVon = id =>
  kandidaten.get(id) || konfig.orte[id] || (id.startsWith('vorher:') ? konfig.vorher?.[id.slice(7)] : undefined);
function ablage(id) {
  if (ablagen.has(id)) return ablagen.get(id);
  const o = ortVon(id);
  if (!o) throw new Error('Dieser Speicherort ist noch nicht gewählt.');
  const a = o.art === 'ordner' ? new OrdnerAblage(o.pfad) : nachlauf.huelle(o, dienst(o));
  ablagen.set(id, a);
  return a;
}
// Google Drive oder WebDAV. Was dort gespeichert wird, geht über den Nachlauf (nachlauf.js).
function dienst(o) {
  if (o.art === 'drive' && !konto)
    throw new Error('Die Anmeldung bei Google fehlt. Bitte unter «Einstellungen», «Speicherort» anmelden.');
  if (o.art === 'webdav' && dav?.adresse !== o.server)
    throw new AblageFehler(
      'AnmeldungFehler',
      `Die Anmeldung bei ${new URL(o.server).host} fehlt. Bitte unter «Einstellungen», «Speicherort» anmelden.`
    );
  return o.art === 'drive' ? new DriveAblage(konto, o.id) : new DavAblage(dav, o.teile);
}
let nachlauf;
function davKonto() {
  if (!dav) throw new Error('Bitte zuerst beim WebDAV-Server anmelden.');
  return dav;
}
const davOrt = teile => ({
  art: 'webdav',
  server: dav.adresse,
  teile,
  name: teile.at(-1) || dav.server,
  anzeige: [dav.server, ...teile].join(' / ')
});
let nr = 0;
function kandidat(o) {
  const id = 'k' + ++nr;
  kandidaten.set(id, o);
  return { id, name: o.name, anzeige: o.anzeige || o.pfad || o.name };
}
const beschrieben = orte =>
  Object.fromEntries(
    Object.entries(orte).map(([k, o]) => [k, { name: o.name, art: o.art, anzeige: o.anzeige || o.pfad || o.name }])
  );
/* Ordner, die eure IT vorgibt (vorgaben.js). «offen», bis dieser Benutzer sie übernommen hat, auch nach einer Änderung. */
let vorgaben;
const vorgabeOrdner = () => vorgaben.speicherort || vorgaben.arbeitsordner;
const vorgabeMarke = () => [vorgaben.speicherort, vorgaben.arbeitsordner, vorgaben.veroeffentlichungsordner].join('|');
/* Den letzten Ordner legt der erste Benutzer an, nicht der Installer: Der läuft oft als SYSTEM und erreicht kein Netzlaufwerk.
   Der Ordner darüber muss schon da sein, sonst entstünde bei getrenntem Laufwerk ein zweiter, falscher Speicherort. */
async function vorgegeben(pfad) {
  if (!path.isAbsolute(pfad)) throw new Error('Das ist kein vollständiger Pfad.');
  await fs.promises.mkdir(pfad).catch(e => {
    if (e.code === 'ENOENT') throw new Error('Der Ordner darüber fehlt.');
    if (!fs.existsSync(pfad)) throw new Error(`Der Ordner lässt sich nicht öffnen (${e.code}).`);
  });
  return kandidat({ art: 'ordner', pfad, name: path.basename(pfad) || pfad });
}
const oeffentlich = () => ({
  art: konfig.art,
  vorgabe: vorgabeOrdner() ? { ordner: vorgabeOrdner(), offen: konfig.vorgabe !== vorgabeMarke() } : null,
  orte: beschrieben(konfig.orte),
  vorher: beschrieben(konfig.vorher || {}),
  google: { zugang: !!zugang(), angemeldet: !!konto?.angemeldet, mail: konto?.token?.mail || '' },
  webdav: { angemeldet: !!dav, server: dav?.server || '', name: dav?.name || '' },
  geheimSicher: verschluesselbar(),
  version: app.getVersion(),
  plattform: process.platform
});

// Dateien, die gerade entstehen, und fertige, deren Ordner sich zeigen lässt
let ziehen = null;
function ziehenWeg() {
  if (ziehen) fs.rmSync(ziehen.ordner, { recursive: true, force: true });
  ziehen = null;
}
const entstehend = new Map(),
  fertige = new Map();
function entstehende(id) {
  const d = entstehend.get(id);
  if (!d) throw new Error('Diese Datei ist nicht offen.');
  return d;
}
/* Webserver für die Online-Seite. Der Zugang steht in einstellungen.json und gilt für alle, hier liegt eine verschlüsselte Kopie davon.
   «gemeinsam»: Er kam von dort. Fehlt er dort später, hat ihn jemand für alle getrennt. */
const serverZugang = () => geheimLesen('online-server');
function serverStand() {
  const z = serverZugang();
  if (!z) return null;
  const { kennwort: _k, ...rest } = z;
  return { ...rest, ...konfig.online };
}
let hochladen = null; // das Paket, das gerade auf den Webserver geht
function hochladenEnde() {
  hochladen?.l.schliessen();
  hochladen = null;
}
function laufendes() {
  if (!hochladen) throw new Error('Es wird gerade nichts hochgeladen.');
  return hochladen;
}
/* Die Pläne sind schon oben. Scheitert nur der Schutz, gilt das Hochladen trotzdem.
   Hat der Webserver genau diese .htaccess abgelehnt, wird sie nicht bei jedem Hochladen wieder ausprobiert. */
async function serverSchutz(h, htaccess, paket = h.paket) {
  try {
    const r = await h.schuetzen(htaccess, paket, netzHolen, konfig.onlineAbgelehnt === htaccess);
    if (r === 'abgelehnt' && konfig.onlineAbgelehnt !== htaccess) {
      konfig.onlineAbgelehnt = htaccess;
      konfigSichern();
    }
    return r;
  } catch (e) {
    console.warn('.htaccess', e.message);
    return 'fehler: ' + e.message;
  }
}
let fenster, updates;
// «deb» oder «rpm», unter Windows und im Quellcode null
function paketArt() {
  try {
    const art = fs.readFileSync(path.join(process.resourcesPath, 'package-type'), 'utf8').trim();
    return ['deb', 'rpm'].includes(art) ? art : null;
  } catch {
    return null;
  }
}
/* Diese Version ist zu alt für die gemeinsamen Daten (versionen.js). Dann bleibt alles lesbar, geschrieben wird nichts.
   «ordner» gehört nicht dazu: Damit öffnen die Werkzeuge auch bestehende Ordner. */
let gesperrtBis = null;
const SCHREIBT = new Set(['schreiben', 'schreibenBald', 'ablegen', 'neu', 'loeschen']);
const AUFTRAEGE = {
  sperren(version) {
    gesperrtBis = version;
  },
  stand: oeffentlich,
  liste: (id, t) => ablage(id).liste(t),
  art: (id, t) => ablage(id).art(t),
  lesen: (id, t, frisch) => ablage(id).lesen(t, frisch === true),
  ordner: (id, t) => ablage(id).ordner(t),
  schreiben: (id, t, b) => ablage(id).schreiben(t, b),
  // Ein Ordner auf dem Computer ist schnell genug, dort gibt es nichts nachzuladen
  schreibenBald(id, t, b) {
    const a = ablage(id);
    return a.schreibenBald ? a.schreibenBald(t, b) : a.schreiben(t, b);
  },
  // Fertige Dateien ablegen, fehlende Ordner entstehen dabei. Zu Google Drive oder WebDAV geht es im Hintergrund.
  async ablegen(id, t, b) {
    const a = ablage(id);
    if (a.ablegen) return a.ablegen(t, b);
    if (t.length > 1) await a.ordner(t.slice(0, -1));
    return a.schreiben(t, b);
  },
  nachlaufStand: () => nachlauf.stand(),
  nachlaufJetzt: () => nachlauf.jetzt(),
  nachlaufKlaeren: (k, wie) => nachlauf.klaeren(k, wie),
  neu: (id, t, b) => ablage(id).neu(t, b),
  loeschen: (id, t) => ablage(id).loeschen(t),
  async ordnerWaehlen(titel) {
    const pfad = TEST
      ? TEST.ordner.shift()
      : (
          await dialog.showOpenDialog(fenster, {
            title: titel,
            properties: ['openDirectory', 'createDirectory', 'promptToCreate']
          })
        ).filePaths[0];
    return pfad ? kandidat({ art: 'ordner', pfad, name: path.basename(pfad) || pfad }) : null;
  },
  vorgabeOrte: async () =>
    vorgaben.speicherort
      ? { oben: await vorgegeben(vorgaben.speicherort) }
      : {
          arbeit: await vorgegeben(vorgaben.arbeitsordner),
          ziel: await vorgegeben(vorgaben.veroeffentlichungsordner)
        },
  vorgabeUebernommen() {
    konfig.vorgabe = vorgabeMarke();
    konfigSichern();
  },
  driveListe: id => {
    if (!konto) throw new Error('Der Google-Zugang fehlt.');
    return konto.auswahl(id);
  },
  driveOrdnerNeu: async (eltern, name) => {
    const f = await konto.anlegen(name, eltern);
    konto.vergiss(eltern);
    return { id: f.id, name: f.name };
  },
  driveWaehlen: (id, name, anzeige) => kandidat({ art: 'drive', id, name, anzeige }),
  // Unterordner auf dem WebDAV-Server, teile ist der Pfad ab der Adresse
  async webdavListe(teile) {
    return [...(await davKonto().liste(teile, true))].filter(([, e]) => e.ordner).map(([name]) => ({ name }));
  },
  webdavOrdnerNeu: (teile, name) => new DavAblage(davKonto(), teile).ordner([name]),
  async webdavWaehlen(teile) {
    await new DavAblage(davKonto(), teile).eignung();
    return kandidat(davOrt(teile));
  },
  async webdavAnmelden(adresse, name, kennwort) {
    geheimSetzen('webdav', await DavKonto.anmelden({ adresse, name, kennwort, fetch: netzHolen }));
    davBauen();
    nachlauf.jetzt();
    return oeffentlich();
  },
  async webdavAbmelden() {
    geheimSetzen('webdav', null);
    davBauen();
    await fs.promises.rm(davLager(), { recursive: true, force: true });
    return oeffentlich();
  },
  // Unterordner eines Speicherorts als eigener Kandidat, z. B. «Arbeitsordner» im gemeinsamen Ordner
  async unterordner(id, name) {
    const o = ortVon(id),
      a = ablage(id);
    if ((await a.art([name])) !== 'ordner') throw new Error('Das ist kein Ordner.');
    if (o.art === 'webdav') return kandidat(davOrt([...o.teile, name]));
    return kandidat(
      o.art === 'drive'
        ? { art: 'drive', id: await a.ordnerId([name]), name, anzeige: (o.anzeige || o.name) + ' / ' + name }
        : { art: 'ordner', pfad: path.join(o.pfad, name), name }
    );
  },
  festlegen(rolle, id) {
    if (!/^(arbeit|ziel|ort:.{1,80})$/.test(rolle)) throw new Error('Unbekannter Speicherort.');
    if (id === null) delete konfig.orte[rolle];
    else {
      const o = kandidaten.get(id);
      if (!o) throw new Error('Bitte den Ordner nochmals wählen.');
      if (konfig.orte[rolle]) konfig.vorher = { ...konfig.vorher, [rolle]: konfig.orte[rolle] };
      konfig.orte[rolle] = { ...o };
      ablagen.delete('vorher:' + rolle);
      if (rolle === 'arbeit') konfig.art = o.art;
    }
    ablagen.delete(rolle);
    konfigSichern();
    return oeffentlich();
  },
  // Derselbe Ordner oder einer im anderen? Liefert 'gleich', 'innen' (b liegt in a), 'aussen' (a liegt in b) oder ''
  lage(a, b) {
    const x = ortVon(a),
      y = ortVon(b);
    if (!x || !y || x.art !== y.art) return '';
    if (x.art === 'drive') return x.id === y.id ? 'gleich' : '';
    if (x.art === 'webdav' && x.server !== y.server) return '';
    const [von, nach] = x.art === 'webdav' ? [x, y].map(o => path.resolve('/', ...o.teile)) : [x.pfad, y.pfad],
      r = path.relative(von, nach);
    if (!r) return 'gleich';
    const drin = r => r !== '..' && !r.startsWith('..' + path.sep) && !path.isAbsolute(r);
    return drin(r) ? 'innen' : drin(path.relative(nach, von)) ? 'aussen' : '';
  },
  async zugangWaehlen() {
    const d = TEST
      ? TEST.zugang
      : (
          await dialog.showOpenDialog(fenster, {
            title: 'Zugangsdatei von Google wählen',
            filters: [{ name: 'JSON', extensions: ['json'] }],
            properties: ['openFile']
          })
        ).filePaths[0];
    if (!d) return oeffentlich();
    const z = zugangLesen(fs.readFileSync(d, 'utf8'));
    if (z.id !== zugang()?.id) geheimSetzen('google', null);
    konfig.zugang = z;
    konfigSichern();
    kontoBauen();
    return oeffentlich();
  },
  async googleAnmelden() {
    if (!konto) throw new Error('In dieser Version ist die Anmeldung bei Google noch nicht eingebaut.');
    await konto.anmelden(u => (TEST ? net.fetch(u) : shell.openExternal(u)));
    nachlauf.jetzt();
    fenster?.focus();
    return oeffentlich();
  },
  async googleAbmelden() {
    await konto?.abmelden();
    await fs.promises.rm(lager(), { recursive: true, force: true });
    return oeffentlich();
  },
  // Speicherort und Name zuerst, geschrieben wird später in Stücken
  async dateiBeginnen(titel, name) {
    const art = path.extname(name).slice(1);
    const { canceled, filePath } = await dialog.showSaveDialog(fenster, {
      title: titel,
      defaultPath: path.join(konfig.paketOrdner || app.getPath('downloads'), path.basename(name)),
      filters: [{ name: art.toUpperCase(), extensions: [art] }],
      properties: ['createDirectory', 'showOverwriteConfirmation']
    });
    if (canceled || !filePath) return null;
    const pfad = path.extname(filePath) ? filePath : `${filePath}.${art}`,
      id = 'd' + ++nr;
    entstehend.set(id, await NeueDatei.beginnen(pfad));
    konfig.paketOrdner = path.dirname(pfad);
    konfigSichern();
    return { id, name: path.basename(pfad), ordner: path.dirname(pfad) };
  },
  dateiSchreiben: (id, stueck) => entstehende(id).schreiben(stueck),
  async dateiFertig(id) {
    const d = entstehende(id);
    await d.fertig();
    entstehend.delete(id);
    fertige.set(id, d.pfad);
  },
  async dateiVerwerfen(id) {
    const d = entstehende(id);
    entstehend.delete(id);
    await d.verwerfen();
  },
  dateiZeigen(id) {
    if (fertige.has(id)) shell.showItemInFolder(fertige.get(id));
  },
  serverStand,
  // Prüft die Verbindung und merkt sie sich. Liefert { abdruck }, wenn die Person zuerst den Schlüssel des Servers bestätigen muss.
  async serverSetzen(w) {
    const alt = serverZugang(),
      gleich = alt && ['art', 'host', 'name'].every(k => alt[k] === w[k]) && alt.port === (Number(w.port) || alt.port);
    // Das gemerkte Passwort geht nur an denselben Server
    const z = angabenPruefen({ ...w, kennwort: w.kennwort || (gleich ? alt.kennwort : '') }),
      l = new Leitung(z);
    try {
      await new Hochladen(l).ansehen();
    } catch (e) {
      if (!(e instanceof SchluesselFrage)) throw e;
      return { abdruck: e.abdruck, anders: !!alt && alt.host === z.host && !!alt.abdruck && alt.abdruck !== e.abdruck };
    } finally {
      l.schliessen();
    }
    geheimSetzen('online-server', z);
    delete konfig.onlineAbgelehnt;
    konfigSichern();
    return serverStand();
  },
  // Der Zugang samt Passwort, damit ihn die Oberfläche in einstellungen.json schreiben kann
  serverTeilen: () => serverZugang(),
  // Der Zugang aus einstellungen.json. Geprüft wird er erst beim Hochladen, dort zeigt sich auch ein neuer Schlüssel.
  serverUebernehmen(w) {
    const z = angabenPruefen(w),
      neu = JSON.stringify(z) !== JSON.stringify(serverZugang());
    if (!neu && konfig.online?.gemeinsam) return;
    if (neu) {
      geheimSetzen('online-server', z);
      delete konfig.onlineAbgelehnt;
    }
    konfig.online = { ...konfig.online, gemeinsam: true };
    konfigSichern();
  },
  serverTrennen() {
    geheimSetzen('online-server', null);
    delete konfig.online;
    konfigSichern();
  },
  // Was die Oberfläche sich dazu merkt: auto (nach dem Veröffentlichen), offen (noch nicht hochgeladen), zeit (zuletzt)
  serverMerken(werte) {
    const erlaubt = Object.entries(werte).filter(([k]) => ['auto', 'offen', 'zeit'].includes(k));
    konfig.online = { ...konfig.online, ...Object.fromEntries(erlaubt) };
    konfigSichern();
  },
  async hochladenBeginnen(was) {
    const z = serverZugang();
    if (!z) throw new Error('Die Verbindung zum Webserver ist noch nicht eingerichtet.');
    hochladenEnde();
    const h = (hochladen = new Hochladen(new Leitung(z)));
    try {
      return await h.beginnen(was);
    } catch (e) {
      hochladenEnde();
      throw e;
    }
  },
  hochladenDatei: (name, inhalt) => laufendes().datei(name, inhalt),
  async hochladenFertig(paket, noetig, htaccess) {
    const h = laufendes(),
      { seite } = h.l.z;
    konfig.onlineVerwaist = await h.fertig(paket, noetig, konfig.onlineVerwaist);
    konfigSichern();
    const schutz = await serverSchutz(h, htaccess, paket);
    hochladenEnde();
    return { seite: seite && (await seitePruefen(seite, paket, netzHolen)), schutz };
  },
  hochladenSchutz: htaccess => serverSchutz(laufendes(), htaccess),
  hochladenEnde,
  async serverAufraeumen() {
    if (hochladen) throw new Error('Es wird gerade hochgeladen. Bitte kurz warten.');
    const z = serverZugang();
    if (!z) throw new Error('Die Verbindung zum Webserver ist noch nicht eingerichtet.');
    const l = new Leitung(z);
    try {
      return await new Hochladen(l).aufraeumen();
    } finally {
      l.schliessen();
    }
  },
  // Anhänge für ein Mail: liegen kurz als Dateien da, damit man sie in ein anderes Programm ziehen kann
  async ziehenBereit(dateien) {
    ziehenWeg();
    const ordner = await fs.promises.mkdtemp(path.join(app.getPath('temp'), 'plan118-'));
    ziehen = { ordner, dateien: [] };
    for (const { name, inhalt } of dateien) {
      const d = path.join(ordner, path.basename(name));
      await fs.promises.writeFile(d, inhalt, { mode: 0o600 });
      ziehen.dateien.push(d);
    }
  },
  ziehen() {
    if (ziehen?.dateien.length)
      fenster.webContents.startDrag({
        file: ziehen.dateien[0],
        files: ziehen.dateien,
        icon: path.join(WEB, 'ziehen.png')
      });
  },
  drucken,
  geheimLesen: k => geheimLesen('wfs:' + k),
  geheimSetzen: (k, w) => geheimSetzen('wfs:' + k, w),
  async oeffnen(url) {
    if (!EXTERN.test(url)) throw new Error('Diese Adresse wird nicht geöffnet.');
    await shell.openExternal(url);
  },
  updatePruefen: () => updates.pruefen(),
  updateInstallieren: () => updates.installieren(),
  updateStand: () => updates.stand,
  lizenzPruefen: text => lizenzLesen(text, TEST?.lizenz)
};

function sicherheit() {
  const s = session.defaultSession;
  s.setPermissionRequestHandler((_, recht, f) => f(['clipboard-sanitized-write', 'fullscreen'].includes(recht)));
  s.setPermissionCheckHandler((_, recht) => ['clipboard-sanitized-write', 'fullscreen'].includes(recht));
  // Viele WFS- und WMS-Dienste erlauben den Zugriff aus einem Browser nicht. Plan118 ist kein Browser und zeigt keine fremden Seiten an,
  // darum darf die Oberfläche solche Antworten lesen. Anmeldedaten schickt sie nur, wenn sie für den Dienst eingetragen sind.
  s.webRequest.onHeadersReceived({ urls: ['https://*/*', 'http://*/*'] }, (d, f) => {
    const h = Object.fromEntries(Object.entries(d.responseHeaders || {}).filter(([k]) => !/^access-control-/i.test(k)));
    h['Access-Control-Allow-Origin'] = ['*'];
    h['Access-Control-Allow-Headers'] = ['Authorization, Content-Type'];
    h['Access-Control-Allow-Methods'] = ['GET, HEAD, OPTIONS'];
    f({ responseHeaders: h, ...(d.method === 'OPTIONS' ? { statusLine: 'HTTP/1.1 204 No Content' } : {}) });
  });
  const CSP =
    "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' https: http: data: blob:; connect-src 'self' https: http: data: blob:; frame-src 'self' blob:; object-src 'self' blob:; base-uri 'none'; form-action 'none'";
  protocol.handle('app', async q => {
    const u = new URL(q.url),
      datei = path.normalize(path.join(WEB, decodeURIComponent(u.pathname === '/' ? '/index.html' : u.pathname)));
    if (u.host !== 'plan118' || !datei.startsWith(WEB + path.sep)) return new Response('', { status: 404 });
    // Direkt lesen: Über net.fetch schlug das selten schon beim Start fehl, und das Fenster blieb leer
    const inhalt = await fs.promises.readFile(datei).catch(() => null);
    if (!inhalt) return new Response('', { status: 404 });
    return new Response(inhalt, {
      headers: {
        'content-type': DATEITYP[path.extname(datei)] || 'application/octet-stream',
        'content-security-policy': CSP,
        'x-content-type-options': 'nosniff'
      }
    });
  });
}

const DATEITYP = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.wasm': 'application/wasm'
};

function fensterOeffnen() {
  fenster = new BrowserWindow({
    width: 1500,
    height: 950,
    minWidth: 900,
    minHeight: 620,
    show: false,
    backgroundColor: '#ffffff',
    title: DEV ? 'Plan118 Dev' : 'Plan118',
    autoHideMenuBar: true,
    icon: path.join(WEB, 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      plugins: true,
      spellcheck: false,
      backgroundThrottling: false // Pläne werden auch bei verkleinertem Fenster veröffentlicht
    }
  });
  if (DEV) fenster.on('page-title-updated', e => e.preventDefault());
  fenster.once('ready-to-show', () => {
    fenster.show();
  });
  const c = fenster.webContents;
  c.setWindowOpenHandler(({ url }) => {
    if (url.startsWith(`blob:${HERKUNFT}/`))
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width: 1000,
          height: 900,
          autoHideMenuBar: true,
          webPreferences: { preload: undefined, plugins: true, sandbox: true }
        }
      };
    if (EXTERN.test(url)) shell.openExternal(url).catch(() => {});
    return { action: 'deny' };
  });
  c.on('will-navigate', (e, url) => {
    if (!url.startsWith(HERKUNFT + '/')) e.preventDefault();
  });
  // Ein geöffneter Anhang ist nur zum Ansehen da: keine weiteren Fenster, kein Wechsel auf eine andere Seite
  c.on('did-create-window', ({ webContents: w }, { url: anhang }) => {
    w.setWindowOpenHandler(() => ({ action: 'deny' }));
    // Auch das Laden des Anhangs selbst meldet sich hier
    w.on('will-navigate', (e, url) => url !== anhang && e.preventDefault());
  });
  // Die Oberfläche speichert offene Änderungen und schliesst das Fenster danach selbst
  if (TEST && !TEST.schliessen) c.on('will-prevent-unload', e => e.preventDefault());
  fenster.on('closed', () => {
    fenster = null;
  });
  // Selten lädt Chromium die eigene Seite beim Start nicht, das Fenster bliebe leer. Dann nochmals, höchstens dreimal.
  const laden = () => fenster?.loadURL(HERKUNFT + '/index.html').catch(() => {});
  let versuche = 0;
  c.on('did-fail-load', (e, nr, text, url, haupt) => {
    if (!haupt || nr === ABGEBROCHEN || !url.startsWith(HERKUNFT + '/') || versuche++ >= 3) return;
    console.error('Startseite nicht geladen:', nr, text);
    setTimeout(laden, 200);
  });
  // Noch seltener beginnt das Laden und bleibt stehen, ohne einen Fehler zu melden
  const steht = setInterval(() => (fenster && versuche++ < 3 ? laden() : clearInterval(steht)), 8000);
  c.once('dom-ready', () => clearInterval(steht));
  laden();
}

if (!TEST && !app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => {
    if (fenster) {
      if (fenster.isMinimized()) fenster.restore();
      fenster.focus();
    }
  });
  app.whenReady().then(async () => {
    konfigLaden();
    // Vorgaben der IT zeigen auf die echten Pläne, sie gelten nur für die normale Version
    vorgaben = DEV ? vorgabenBereinigt({}) : await vorgabenLesen(TEST?.vorgaben);
    await tresorOeffnen();
    kontoBauen();
    davBauen();
    nachlauf = new Nachlauf({
      ordner: lager('ausstehend'),
      tresor: tresor.wartendes,
      bauen: dienst,
      melden: s => fenster?.webContents.send('nachlauf', s),
      ...(TEST ? { ruhe: 300, nochmals: [600] } : {})
    });
    nachlauf.laden();
    sicherheit();
    if (app.isPackaged) Menu.setApplicationMenu(null);
    if (konfig.geheim.update) geheimSetzen('update', null); // Bis 0.52.0 brauchte es für Updates einen Schlüssel von GitHub
    updates = new Updates({
      version: app.getVersion(),
      updater: app.isPackaged && vorgaben.updates && !DEV ? require('electron-updater').autoUpdater : null,
      ohne: DEV ? 'dev' : vorgaben.updates ? 'entwicklung' : 'it',
      melden: s => fenster?.webContents.send('update', s),
      echt: signaturPruefen,
      paket: paketArt() && (datei => paketInstallieren(paketArt(), datei)),
      paketArt: paketArt(),
      neuStarten() {
        neuStarten();
        app.quit();
      }
    });
    ipcMain.handle('auftrag', async (e, name, werte) => {
      if (e.senderFrame?.url.startsWith(HERKUNFT + '/') !== true || !Object.hasOwn(AUFTRAEGE, name))
        return { fehler: { name: 'NotAllowedError', text: 'Nicht erlaubt.' } };
      if (gesperrtBis !== null && SCHREIBT.has(name))
        return {
          fehler: {
            name: 'VeraltetFehler',
            text: `Dein Plan118 ist zu alt, es wurde nichts gespeichert. Es braucht mindestens Version ${gesperrtBis}.`
          }
        };
      try {
        return { wert: await AUFTRAEGE[name](...werte) };
      } catch (x) {
        if (x.name === 'Error') console.error(name, x.message);
        return { fehler: { name: x.name, text: x.message } };
      }
    });
    fensterOeffnen();
    updates.start();
  });
  app.on('window-all-closed', () => app.quit());
  app.on('will-quit', () => {
    for (const d of entstehend.values()) d.verwerfenSofort();
    ziehenWeg();
  });
}
