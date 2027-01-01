/* Das verschlüsselte Paket für einen Webserver.
   Jede Datei ist mit AES-256-GCM verschlüsselt, der Schlüssel entsteht aus dem Kennwort (PBKDF2). Offen lesbar sind nur Name, Logo und Farbe der Organisation.
   Das Salz steht in den Einstellungen, damit eine gemerkte Anmeldung auch beim nächsten Paket gilt. */
import blattCss from '../online/blatt.css?text';
import blattJs from '../online/blatt.js?text';
import htaccess from '../online/htaccess.txt?text';
import offlineJs from '../online/offline.js?text';
import swJs from '../online/sw.js?text';
import seiteCss from '../online/seite.css?text';
import seiteHtml from '../online/seite.html?text';
import seiteJs from '../online/seite.js?text';
import logo from '../../bau/logo.svg?text';
import { Ablage } from '../gemeinsam/ablage.js';
import { Organisation } from '../gemeinsam/organisation.js';
import { frage, zeichnung } from './grund.js';
import { Huelle, WERKZEUGE } from './huelle.js';
import { lagorisListe, lagorisPasswort } from './lagoris.js';
import { auftrag } from './speicherort.js';

export const RUNDEN = 600000;
const GROSS = 1.8e9,
  STUECK = 16e6; // so viel geht auf einmal an die Datei
const zufall = n => [...crypto.getRandomValues(new Uint8Array(n))].map(b => b.toString(16).padStart(2, '0')).join(''),
  b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))),
  text = s => new TextEncoder().encode(s);
// herausgeben: Der Schlüssel lässt sich danach auslesen, das braucht nur die Schnittstelle für LAGORIS
async function schluesselAus(kw, salz, herausgeben = false) {
  const roh = await crypto.subtle.importKey('raw', text(kw.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: salz, iterations: RUNDEN },
    roh,
    { name: 'AES-GCM', length: 256 },
    herausgeben,
    ['encrypt']
  );
}
async function zu(k, daten) {
  const iv = crypto.getRandomValues(new Uint8Array(12)),
    c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, daten)),
    b = new Uint8Array(12 + c.length);
  b.set(iv);
  b.set(c, 12);
  return b;
}

/* Dateien heissen nach ihrem Inhalt. Handys laden darum beim nächsten Paket nur, was sich geändert hat.
   Der Name entsteht mit einem Schlüssel aus dem Kennwort und verrät dem Webserver nichts über den Inhalt. */
async function namensgeber(kw, salz) {
  const roh = await crypto.subtle.importKey('raw', text(kw.normalize('NFC')), 'PBKDF2', false, ['deriveKey']),
    k = await crypto.subtle.deriveKey(
      { name: 'PBKDF2', hash: 'SHA-256', salt: new Uint8Array([...salz, ...text('namen')]), iterations: RUNDEN },
      roh,
      { name: 'HMAC', hash: 'SHA-256', length: 256 },
      false,
      ['sign']
    );
  return async b =>
    [...new Uint8Array(await crypto.subtle.sign('HMAC', k, b))]
      .slice(0, 16)
      .map(x => x.toString(16).padStart(2, '0'))
      .join('');
}

const kennung = async l =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', await new Blob(l).arrayBuffer()))]
    .slice(0, 6)
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');

// Schreibt laufend in Blobs, damit auch viele Pläne nicht alle gleichzeitig im Arbeitsspeicher liegen
function zip() {
  const teile = [];
  let gross = 0,
    schlecht = null;
  const z = new fflate.Zip((e, stueck) => {
    if (e) schlecht = e;
    else {
      teile.push(new Blob([stueck]));
      gross += stueck.length;
    }
  });
  return {
    datei(name, inhalt) {
      const d = new fflate.ZipPassThrough(name);
      z.add(d);
      d.push(typeof inhalt === 'string' ? text(inhalt) : inhalt, true);
      if (schlecht) throw schlecht;
    },
    gross: () => gross,
    fertig() {
      z.end();
      if (schlecht) throw schlecht;
      return new Blob(teile, { type: 'application/zip' });
    }
  };
}

/* ---------- Wohin das Paket geht: in ein ZIP oder direkt auf den Webserver ---------- */
export function insZip(datei, abbruch) {
  const z = zip(),
    voll = () => {
      if (z.gross() > GROSS)
        throw new Error('Das Paket wird zu gross. Bitte bei «Inhalt» eine kleinere Auswahl nehmen.');
    };
  return {
    ordner: tag => `plaene-${tag.toLocaleDateString('sv')}-${zufall(2)}`,
    beginnen: () => {},
    hat: () => false,
    ablegen(n, b) {
      z.datei(n, b);
      voll();
    },
    async schluss({ index, teile, lizenzen, paket, stand, ordner }) {
      z.datei('index.html', index);
      z.datei('sw.js', swJs);
      z.datei('.htaccess', htaccess);
      for (const [n, b] of Object.entries(teile)) z.datei(n, b);
      z.datei('LIZENZEN.txt', lizenzen);
      z.datei('LIESMICH.txt', LIESMICH(stand, ordner));
      z.datei('paket.json', JSON.stringify(paket));
      const blob = z.fertig();
      for (let i = 0; i < blob.size; i += STUECK) {
        if (abbruch.jetzt) throw new DOMException('Abgebrochen', 'AbortError');
        await auftrag('dateiSchreiben', datei.id, new Uint8Array(await blob.slice(i, i + STUECK).arrayBuffer()));
      }
      await auftrag('dateiFertig', datei.id);
      return { gross: blob.size };
    },
    verwerfen: () => auftrag('dateiVerwerfen', datei.id)
  };
}
/* Auf dem Webserver liegen die Pläne immer im Ordner «plaene». Weil sie nach ihrem Inhalt heissen, fehlt nur, was neu ist.
   Alles geht zuerst neben das bisherige Paket, erst paket.json schaltet um (desktop/server.js). */
// zuSchwach sagt, warum das Kennwort nicht genügt. Gilt es auf dem Webserver schon, darf es bleiben.
// ersetzen: Jemand hat das bekannte Kennwort bewusst geändert. Sonst fragt es zuerst, denn ein anderes sperrt alle aus.
export function aufServer({ selbst, zuSchwach, ersetzen }) {
  let da, fassung, inhalt, alteOrdner;
  const noetig = [];
  let neu = 0;
  return {
    ordner: () => 'plaene',
    async beginnen(kennung) {
      const r = await auftrag('hochladenBeginnen', { kennung, selbst });
      if (zuSchwach && !r.bekannt) throw new Error(zuSchwach);
      if (
        r.wechsel &&
        !ersetzen &&
        !(await frage(
          'Kennwort der Online-Seite ersetzen?',
          'Auf dem Webserver gilt ein anderes Kennwort als das eingetragene. Ersetzt du es, kommt mit dem bisherigen niemand mehr auf die Seite, auch LAGORIS nicht. Kennst du das bisherige, brich ab und trage es ein.',
          'Ersetzen'
        ))
      )
        throw new DOMException('Abgebrochen', 'AbortError');
      da = new Map(r.da);
      ({ fassung, inhalt, alteOrdner } = r);
    },
    hat(n, gross) {
      noetig.push(n);
      return da.get(n) === gross;
    },
    async ablegen(n, b) {
      await auftrag('hochladenDatei', n, b);
      neu += b.length;
    },
    gleich: k => k === inhalt && { alteOrdner },
    schutz: () => auftrag('hochladenSchutz', htaccess),
    async schluss({ index, teile, lizenzen, paket, melden }) {
      umschalten = true;
      if (fassung !== paket.fassung)
        for (const [n, b] of Object.entries({
          ...teile,
          'LIZENZEN.txt': lizenzen,
          'sw.js': swJs,
          'index.html': index
        })) {
          melden(`Die Seite wird erneuert: ${n}`, 1);
          await auftrag('hochladenDatei', n, typeof b === 'string' ? text(b) : b);
        }
      return { gross: neu, alteOrdner, ...(await auftrag('hochladenFertig', paket, noetig, htaccess)) };
    },
    verwerfen: () => auftrag('hochladenEnde')
  };
}
// Seite und Pläne passen gerade nicht zusammen, jetzt nicht schliessen
let umschalten = false;
export const wirdUmgeschaltet = () => umschalten;
export const umgeschaltet = () => (umschalten = false);

const LIESMICH = (stand, ordner) => `Online-Paket von Plan118, Stand ${stand}

1. Dieses ZIP entpacken.
2. Alle Dateien und den Ordner «${ordner}» auf den Webserver laden, am besten in ein eigenes Verzeichnis.
3. Die Adresse mit https:// öffnen und das Kennwort eingeben. Ohne https lassen sich die Pläne nicht öffnen.

Die Datei «.htaccess» schützt die Seite auf den meisten Webservern zusätzlich: immer https, keine Liste der Dateien, kein Einbetten.
Manche Programme zeigen Dateien mit einem Punkt am Anfang nicht an. Liegt dort schon eine eigene «.htaccess», behalte deine.
Zeigt die Seite danach einen Fehler, lösche die neue wieder.

Beim nächsten Paket: die neuen Dateien hochladen, vorhandene überschreiben und danach den alten Ordner «plaene-…» löschen.

Als App: Die Seite lässt sich am Handy als «Plan118» installieren. Unter «Offline» lädt sie alle Pläne aufs Gerät.
Neue Pakete holt sie von selbst, sobald jemand sie mit Internet öffnet, und lädt dabei nur, was sich geändert hat.

Die Pläne sind verschlüsselt. Verlässt jemand die Feuerwehr, erstellt ein Paket mit einem neuen Kennwort und löscht den alten Ordner.
Wer die alten Dateien schon kopiert hat, kann sie mit dem alten Kennwort weiterhin öffnen. Das gilt auch für Geräte, auf die sie geladen sind.
`;
// PDF, die es bei der gewählten Auswahl nicht gibt
const OHNE = { klein: ['dossier'], ohne: ['plan', 'dossier', 'konzept', 'info'] };

// Steht in den gemeinsamen Einstellungen und entsteht beim ersten Mal
export async function salzHolen(e, wurzel) {
  if (e.online?.salz) return e.online.salz;
  const salz = b64(crypto.getRandomValues(new Uint8Array(16))),
    neu = await Ablage.einstellungenAendern(wurzel, d => {
      d.online = { ...d.online, salz: d.online?.salz || salz };
    });
  return neu.online.salz;
}

export async function bauen({ kennwort, inhalt, weitere, e, melden, abbruch, ziel }) {
  const halt = () => {
      if (abbruch.jetzt) throw new DOMException('Abgebrochen', 'AbortError');
    },
    wurzel = Ablage.wurzel('arbeit', '');
  const salz = await salzHolen(e, wurzel),
    lagoris = !!e.online?.lagoris;
  const alles = [],
    weg = [];
  for (const [name, , titel] of WERKZEUGE) {
    halt();
    melden(`${titel} werden gelesen …`);
    const w = await Huelle.werkzeug(name),
      p = await w.paket({ ohneKontakte: inhalt === 'ohne' });
    alles.push(...p.l);
    weg.push(...p.weg);
  }
  // Der Feuerwehrplan gehört zum Einsatzplan mit derselben Nummer
  const nachNr = new Map(alles.filter(x => x.gruppe === 'Einsatzpläne').map(x => [x.schluessel, x])),
    l = alles
      .filter(x => {
        const ep = x.gruppe === 'Feuerwehrpläne' && nachNr.get(x.schluessel);
        if (!ep) return true;
        ep.pdf.push(...x.pdf);
        ep.hinweis = [ep.hinweis, x.hinweis].filter(Boolean).join(' ');
        return false;
      })
      .filter(x => weitere || ['Einsatzpläne', 'Einsatzinformationen', 'Einsatzpläne Hochwasser'].includes(x.gruppe));
  if (!l.length)
    throw new Error(
      `Es ist noch nichts veröffentlicht. Ins Online-Paket kommen nur veröffentlichte ${weitere ? 'Pläne' : 'Einsatzpläne'}.`
    );
  const salzB = Uint8Array.from(atob(salz), c => c.charCodeAt(0)),
    k = await schluesselAus(kennwort, salzB, lagoris),
    nenne = await namensgeber(kennwort, salzB),
    drin = new Set(),
    tag = new Date(),
    stand = tag.toLocaleString('de-CH', { dateStyle: 'medium', timeStyle: 'short' }),
    ordner = ziel.ordner(tag),
    V = [],
    fuerLagoris = [];
  let abgelehnt = 0; // nacheinander
  await ziel.beginnen(await nenne(text('plan118')));
  // Fehler des Ziels beenden den Lauf, Fehler eines einzelnen Plans nicht
  let zielFehler = null;
  const ablegen = async (b, mit = k) => {
    const n = `${ordner}/${await nenne(b)}.bin`;
    if (drin.has(n)) return n;
    drin.add(n);
    if (!ziel.hat(n, b.byteLength + 28))
      // 12 Bytes Startwert und 16 Bytes Prüfwert
      try {
        await ziel.ablegen(n, await zu(mit, b));
      } catch (f) {
        throw (zielFehler = f);
      }
    return n;
  };
  for (const [i, x] of l.entries()) {
    halt();
    melden(`${i + 1} von ${l.length}: ${x.nr} ${x.name}`, i / l.length);
    const hinweise = [x.hinweis].filter(Boolean);
    let blatt = null,
      gross = 0;
    const pdf = [],
      groesse = {};
    try {
      const b = await x.blatt();
      if (b) {
        const d = text(JSON.stringify(inhalt === 'ohne' ? { ...b, teile: b.teile.filter(t => !t.privat) } : b));
        gross = d.length;
        blatt = await ablegen(d);
      }
    } catch (f) {
      if (zielFehler) throw f;
      console.warn(f);
      weg.push({ nr: x.nr, name: x.name, grund: 'ohne Seite fürs Handy: ' + f.message });
    }
    for (const p of x.pdf) {
      if (OHNE[inhalt]?.includes(p.art)) continue;
      halt();
      const f = await p.hole().catch(f => {
        if (f.name === 'NotFoundError') return null;
        // Eine einzelne gesperrte Datei hält das Paket nicht auf. Wird alles abgelehnt, liegt es am Speicherort.
        if (f.name !== 'NotAllowedError' || ++abgelehnt >= 5) throw new Error(`${x.nr}, ${p.name}: ${f.message}`);
        weg.push({ nr: x.nr, name: x.name, grund: `${p.name} fehlt. ${f.message}` });
        return false;
      });
      if (f === false) continue;
      abgelehnt = 0;
      if (!f) {
        weg.push({ nr: x.nr, name: x.name, grund: `${p.name} liegt nicht mehr im Veröffentlichungsordner` });
        continue;
      }
      pdf.push({
        name: p.name,
        art: p.art,
        mb: Math.max(0.1, f.size / 1e6).toFixed(1),
        datei: await ablegen(await f.arrayBuffer())
      });
      groesse[p.art] = f.size;
    }
    if (!blatt && !pdf.length) {
      weg.push({ nr: x.nr, name: x.name, grund: 'ohne die weggelassenen PDF gibt es nichts zu zeigen' });
      continue;
    }
    fuerLagoris.push({ ...x, id: x.schluessel, pdf: pdf.map(p => ({ ...p, gross: groesse[p.art] })) });
    V.push({
      gruppe: x.gruppe,
      nr: x.nr,
      name: x.name,
      adresse: x.adresse,
      ort: x.ort,
      pos: x.pos,
      ...(x.zeichen ? { zeichen: x.zeichen } : {}),
      ...(x.farbe ? { farbe: x.farbe, auf: x.auf } : {}),
      ...(x.form ? { form: x.form } : {}),
      haus: x.haus,
      ...(x.raster == null ? {} : { raster: x.raster }),
      blatt,
      gross,
      pdf,
      ...(pdf.some(p => p.art === 'dossier') ? { inhalt: x.inhalt, notizen: x.notizen } : {}),
      ...(x.bis ? { ab: x.ab, bis: x.bis, kurz: x.kurz, plaene: x.plaene, formen: x.formen } : {}),
      hinweis: hinweise.join(' ')
    });
  }
  if (!V.length) throw new Error('Mit dieser Auswahl gibt es nichts zu zeigen.');
  halt();
  melden('Das Paket wird fertiggestellt …', 1);
  const org = e.org,
    // Ohne eigenes Logo steht nur der Name da, das Zeichen von Plan118 kommt unten
    orgLogo = org?.logo ? (await Organisation.alsPng(Organisation.logo(org), 240)).png : '',
    farbe = Organisation.farbe(org),
    aufFarbe = Organisation.schrift(org) ? '#fff' : '#16181d',
    // Dieselben Bilder wie im Menü von Plan118
    symbole = Object.fromEntries(
      WERKZEUGE.map(([w, b, n]) => [w === 'hochwasser' ? 'Einsatzpläne Hochwasser' : n, zeichnung(b)])
    ),
    liste = { org: Organisation.name(org), logo: orgLogo, farbe, aufFarbe, symbole, l: V },
    plaene = lagoris && lagorisListe(fuerLagoris),
    gleich = await nenne(text(JSON.stringify(plaene ? [liste, plaene] : liste)));
  // Fehlt eine Datei im Programm, darf sie nie leer auf der Seite landen
  const holen = async n => {
    const r = await fetch('fremd/' + n),
      b = new Uint8Array(await r.arrayBuffer());
    if (!r.ok || !b.length) throw new Error(`Im Programm fehlt die Datei «${n}». Bitte Plan118 neu installieren.`);
    return b;
  };
  const fremd = {};
  for (const n of ['maplibre-gl.js', 'proj4.js', 'qrcode.js', 'avfarbig.js', 'planquadrat.js', 'maplibre-gl.css'])
    fremd[n] = await holen(n);
  for (const n of await (await fetch('fremd/pdf/dateien.json')).json()) fremd['pdf/' + n] = await holen('pdf/' + n);
  // Als App heisst die Seite Plan118 und trägt dessen Logo
  const symbol = async n =>
      new Uint8Array(await (await fetch((await Organisation.alsPng('icon.png', n)).png)).arrayBuffer()),
    teile = {
      'seite.css': blattCss + seiteCss,
      'blatt.js': blattJs,
      'offline.js': offlineJs,
      'seite.js': seiteJs,
      'logo.svg': logo,
      'icon-192.png': await symbol(192),
      'icon-512.png': await symbol(512),
      'manifest.json': JSON.stringify({
        name: 'Plan118',
        short_name: 'Plan118',
        description: 'Einsatzpläne, auch ohne Internet',
        lang: 'de-CH',
        id: './',
        start_url: './',
        scope: './',
        display: 'standalone',
        // Damit malt Android die Leiste mit dem Strich ganz unten, und zwar in beiden Designs gleich. Dunkel fällt sie
        // am wenigsten auf: die Farbe des Grunds im dunklen Design. Die Leiste oben folgt den Angaben in seite.html
        background_color: '#14171b',
        theme_color: '#14171b',
        icons: [192, 512].map(n => ({ src: `icon-${n}.png`, sizes: `${n}x${n}`, type: 'image/png' }))
      }),
      ...fremd
    };
  const fassung = await kennung([seiteHtml, Organisation.name(org), orgLogo, farbe, ...Object.entries(teile).flat()]);
  // Weder Pläne noch Seite haben geändert: Dann müssen die Handys auch nichts holen
  const schonDa = ziel.gleich?.(gleich + fassung);
  if (schonDa) {
    const schutz = await ziel.schutz();
    await ziel.verwerfen();
    return { weg, anzahl: V.length, gleich: true, ...schonDa, schutz };
  }
  const verzeichnis = await ablegen(text(JSON.stringify({ ...liste, stand })));
  let zugang = null;
  if (plaene) {
    const lSalz = b64((await crypto.subtle.digest('SHA-256', new Uint8Array([...salzB, 1]))).slice(0, 16)),
      kL = await schluesselAus(
        await lagorisPasswort(kennwort, salz, RUNDEN),
        Uint8Array.from(atob(lSalz), c => c.charCodeAt(0))
      ),
      inhaltL = {
        lagoris: 1,
        org: liste.org,
        stand: tag.toISOString(),
        schluessel: b64(new Uint8Array(await crypto.subtle.exportKey('raw', k))),
        plaene
      };
    zugang = { runden: RUNDEN, salz: lSalz, datei: await ablegen(text(JSON.stringify(inhaltL)), kL) };
  }
  // Name, Logo und Farbe der Organisation stehen offen auf der Anmeldeseite, alles andere erst nach dem Kennwort
  const sicher = t => t.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`),
    offen = {
      org: sicher(Organisation.name(org)),
      // Masse stehen auch im HTML, damit ein Bild ohne Stil nie den ganzen Bildschirm füllt
      'org-logo': orgLogo && `<img src="${sicher(orgLogo)}" alt="" width="88">`,
      'logo-fuss': logo.replace(
        /<svg([^>]*)>/,
        (_, a) => `<svg${a.replace(/ (width|height)="[^"]*"/g, '')} width="36" height="36">`
      ),
      farbe: sicher(farbe),
      'auf-farbe': aufFarbe,
      fassung
    };
  const index = seiteHtml.replace(/{{([a-z-]+)}}/g, (_, k) => offen[k]);
  halt();
  const ende = await ziel.schluss({
    index,
    teile,
    lizenzen: await holen('LIZENZEN.txt'),
    stand,
    ordner,
    melden,
    paket: {
      plan118: 1,
      runden: RUNDEN,
      salz,
      verzeichnis,
      fassung,
      inhalt: gleich + fassung,
      ...(zugang ? { lagoris: zugang } : {}),
      // Was die App ausser den Plänen aufs Gerät lädt, mit Grösse
      seite: [
        ['seite-' + fassung, index.length],
        ...Object.entries(teile).map(([n, b]) => [`${n}?v=${fassung}`, b.length])
      ]
    }
  });
  return { ...ende, weg, anzahl: V.length };
}
