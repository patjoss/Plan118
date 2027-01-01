/* Online: Teil in den Einstellungen und das Hochladen von selbst nach dem Veröffentlichen.
   Das Paket selbst entsteht in onlinepaket.js. Das Kennwort liegt nur auf diesem Computer. */
import { Ablage } from '../gemeinsam/ablage.js';
import { Lader } from '../gemeinsam/lader.js';
import { dialog, el, feld, frage, knopf, lauf, melde } from './grund.js';
import { Einstellungen } from './einstellungen.js';
import { Huelle } from './huelle.js';
import { auftrag } from './speicherort.js';
import { aufServer, bauen, insZip, RUNDEN, salzHolen, umgeschaltet, wirdUmgeschaltet } from './onlinepaket.js';
import { lagorisPasswort } from './lagoris.js';
import { mangel, vorschlag } from './kennwort.js';

/* global TESTBAU */
export const Online = (() => {
  const // Nach dem letzten Veröffentlichen kurz warten, damit mehrere Pläne zusammen hochgehen
    RUHE = TESTBAU ? 1500 : 60000,
    NOCHMALS = 15 * 60000; // nach einem Unterbruch

  /* ---------- Teil in den Einstellungen ---------- */
  const INHALT = [
    [
      'alles',
      'Alles',
      'Einsatzpläne mit Kontakten. Dossier, Feuerwehrplan und alle Dokumente sind darin verlinkt. Grösstes Paket.'
    ],
    ['klein', 'Ohne Dossiers', 'Wie oben, aber ohne Dossiers mit ihren Anhängen. Kleineres Paket.'],
    [
      'ohne',
      'Ohne Kontakte',
      'Ohne die Kontakte. Die PDF von Einsatzplänen und Konzepten fehlen, weil darin Telefonnummern gedruckt sind. Nummern, die jemand in einen freien Text geschrieben hat, bleiben stehen.'
    ]
  ];
  /* Das Paket entsteht im Hintergrund. Fortschritt und Ergebnis bleiben stehen, auch wenn jemand die Seite verlässt und wieder öffnet. */
  const ergebnis = el('div', { className: 'stapel', role: 'status' }),
    mb = n => `${(n / 1e6).toFixed(n < 1e7 ? 1 : 0)} MB`;
  let laeuft = null,
    amServer = false, // Der letzte Lauf ging auf den Webserver
    plaetze = null, // wo Fortschritt und Ergebnis stehen: beim Webserver oder beim ZIP
    starten = []; // Knöpfe, die während der Arbeit weg sind
  const einordnen = () => plaetze?.[amServer ? 'server' : 'zip'].append(ergebnis);
  const zeigen = an => starten.forEach(x => (x.hidden = !an));
  // was.server: auf den Webserver, was.selbst: ohne Klick nach dem Veröffentlichen
  async function imHintergrund(was) {
    if (laeuft) return false;
    const abbruch = (laeuft = { jetzt: false, server: !!was.server }),
      titel = was.server ? 'Online-Seite' : 'Online-Paket',
      ziel = was.server ? aufServer(!!was.selbst, was.zuSchwach) : insZip(was.datei, abbruch),
      schrift = el('p', {}, 'Beginnt …'),
      balken = el('progress', { max: 1, ariaLabel: 'Fortschritt', style: 'width:100%' }),
      halt = el(
        'button',
        {
          type: 'button',
          onclick() {
            abbruch.jetzt = true;
            halt.disabled = true;
            schrift.textContent = 'Wird abgebrochen …';
          }
        },
        'Abbrechen'
      );
    const melden = (t, wie) => {
      if (abbruch.jetzt) return;
      schrift.textContent = t;
      if (wie != null) balken.value = wie;
      Huelle.hintergrund('online', `${titel}: ${wie == null || wie === 1 ? t : t.split(':')[0]}`);
    };
    amServer = !!was.server;
    if (amServer) stoerung = '';
    lageZeigen();
    einordnen();
    zeigen(false);
    melden('Beginnt …');
    ergebnis.replaceChildren(
      el(
        'div',
        { className: 'zeile' },
        Lader.bild(52),
        el('h3', {}, was.server ? 'Online-Seite wird aktualisiert' : 'Online-Paket wird erstellt')
      ),
      schrift,
      balken,
      el(
        'p',
        { className: 'klein' },
        'Du kannst weiterarbeiten, Plan118 muss nur offen bleiben. Beim ersten Mal lädt es für jeden Einsatzplan die Karte neu, danach geht es schneller.'
      ),
      el('div', { className: 'zeile' }, halt)
    );
    try {
      const p = await bauen({ ...was, ziel, abbruch, melden });
      if (was.server) {
        ergebnis.replaceChildren(...hochgeladen(p));
        if (!was.selbst || p.seite === 'anders' || p.seite === 'fehlt') melde(kurz(p), !!SEITE[p.seite]);
      } else {
        ergebnis.replaceChildren(...fertig(p, was.datei));
        melde('Das Online-Paket ist fertig. Mehr dazu unter «Einstellungen», «Online».');
      }
      return true;
    } catch (f) {
      const selbst = f.name === 'AbortError',
        t = was.server
          ? selbst
            ? 'Abgebrochen. Online gilt weiter der bisherige Stand.'
            : `Die Online-Seite ist nicht aktualisiert. ${f.message}`
          : selbst
            ? 'Abgebrochen, es wurde kein Paket erstellt.'
            : `Das Online-Paket hat nicht geklappt. ${f.message}`;
      if (!selbst) console.warn(f);
      if (was.server) stoerung = t;
      ergebnis.replaceChildren(el('p', {}, t));
      // Beim selbständigen Wiederholen nicht jedes Mal melden
      if (!was.leise) melde(t, !selbst);
      await ziel.verwerfen().catch(x => console.warn(x));
      if (was.selbst) throw f;
      return false;
    } finally {
      laeuft = null;
      umgeschaltet();
      Huelle.hintergrund('online', '');
      lageZeigen();
      zeigen(true);
    }
  }
  const hinweise = weg =>
    weg.length
      ? [
          el(
            'details',
            {},
            el('summary', {}, `${weg.length === 1 ? 'Ein Hinweis' : weg.length + ' Hinweise'} zu fehlenden Plänen`),
            el(
              'ul',
              {},
              weg.map(w => el('li', {}, `${w.nr} ${w.name}: ${w.grund}`))
            )
          )
        ]
      : [];
  const eintraege = p => (p.anzahl === 1 ? 'einem Eintrag' : p.anzahl + ' Einträgen');
  const fertig = (p, datei) => [
    el('p', {}, el('b', {}, `${datei.name} mit ${eintraege(p)} ist erstellt (${mb(p.gross)}).`)),
    el(
      'div',
      { className: 'zeile' },
      el('span', { className: 'pfad' }, datei.ordner),
      knopf('Ordner öffnen', () => auftrag('dateiZeigen', datei.id))
    ),
    el(
      'p',
      {},
      'Entpacke das ZIP und lade alles auf den Webserver. Die Anleitung liegt als LIESMICH.txt darin. Das Kennwort gibst du separat weiter.'
    ),
    ...hinweise(p.weg)
  ];
  const SEITE = {
    anders: 'Unter der eingetragenen Adresse erscheint aber ein anderer Stand. Bitte Verzeichnis und Adresse prüfen.',
    fehlt: 'Unter der eingetragenen Adresse ist sie aber nicht zu finden. Bitte Verzeichnis und Adresse prüfen.'
  };
  const kurz = p =>
    p.gleich
      ? 'Online ist schon alles aktuell.'
      : ['Die Online-Seite ist aktualisiert.', SEITE[p.seite]].filter(Boolean).join(' ');
  async function aufraeumen(p) {
    if (
      !(await frage(
        p.alteOrdner.length === 1 ? 'Alten Ordner löschen?' : `${p.alteOrdner.length} alte Ordner löschen?`,
        `Plan118 löscht auf dem Webserver ${p.alteOrdner.join(', ')}. Das lässt sich nicht rückgängig machen. Die Online-Seite bleibt, wie sie ist.`,
        'Löschen'
      ))
    )
      return;
    const { bleibt } = await auftrag('serverAufraeumen');
    p.alteOrdner = [];
    Einstellungen.zeige();
    if (bleibt.length)
      melde(`Noch da, weil fremde Dateien darin liegen: ${bleibt.join(', ')}. Alles andere ist gelöscht.`, true);
    else melde('Der Webserver ist aufgeräumt.');
  }
  const SCHUTZ = {
    adresse:
      'Trage unter «Verbindung ändern» die Adresse der Seite ein. Dann richtet Plan118 auf dem Webserver zusätzlich ein, dass nur https gilt und niemand die Dateien auflisten kann.',
    offen:
      'Unter der eingetragenen Adresse liess sich die Seite nicht prüfen. Den Schutz auf dem Webserver richtet Plan118 darum erst beim nächsten Hochladen ein.',
    fremd: 'Im Verzeichnis liegt schon eine eigene .htaccess. Plan118 lässt sie, wie sie ist.',
    wirkungslos:
      'Der Webserver beachtet die mitgelieferte .htaccess nicht. Bitte beim Hosting einschalten, dass immer https gilt.',
    abgelehnt:
      'Der Webserver verträgt die mitgelieferte .htaccess nicht, Plan118 hat sie wieder entfernt. Bitte beim Hosting einschalten, dass immer https gilt.'
  };
  const schutzText = s =>
    SCHUTZ[s] ||
    (s?.startsWith('fehler: ') ? `Der Schutz auf dem Webserver liess sich nicht einrichten. ${s.slice(8)}` : '');
  const hochgeladen = p => [
    el('p', {}, el('b', {}, kurz(p))),
    el(
      'p',
      { className: 'klein' },
      p.gleich ? `Sie besteht aus ${eintraege(p)}.` : `Sie besteht aus ${eintraege(p)}, hochgeladen: ${mb(p.gross)}.`
    ),
    ...(schutzText(p.schutz) ? [el('p', { className: 'klein' }, schutzText(p.schutz))] : []),
    ...(p.alteOrdner?.length
      ? [
          el(
            'div',
            { className: 'stapel eng' },
            el(
              'p',
              { className: 'klein' },
              `Auf dem Webserver liegt noch von früheren Paketen: ${p.alteOrdner.join(', ')}. Das braucht es nicht mehr.`
            ),
            el(
              'div',
              { className: 'zeile' },
              knopf(p.alteOrdner.length === 1 ? 'Alten Ordner löschen' : 'Alte Ordner löschen', () => aufraeumen(p))
            )
          )
        ]
      : []),
    ...hinweise(p.weg)
  ];

  /* ---------- Von selbst nach dem Veröffentlichen ----------
     «offen» bleibt auf diesem Computer gemerkt, bis alles oben ist. So geht nach einem Unterbruch oder Neustart nichts vergessen. */
  let server = null,
    uhr = 0,
    versuche = 0,
    stoerung = ''; // warum der letzte Lauf scheiterte
  // Eins nach dem anderen, sonst überschreibt eine späte Antwort den neueren Stand und das Automatische bleibt aus
  let reihe = Promise.resolve();
  const standMerken = werte =>
    (reihe = reihe
      .catch(() => {})
      .then(async () => {
        if (werte) await auftrag('serverMerken', werte);
        server = await auftrag('serverStand');
        lageZeigen();
      }));
  // Unten im Menü steht immer, ob online schon alles aktuell ist. Während des Hochladens steht dort der Fortschritt.
  const lage = () => {
    if (stoerung) return ['fehlt', 'nicht aktualisiert', stoerung];
    if (server.offen)
      return [
        'offen',
        'folgt in Kürze',
        'Änderungen gehen etwa eine Minute nach dem letzten Veröffentlichen von selbst hoch.'
      ];
    if (!server.zeit) return ['offen', 'noch nie hochgeladen', ''];
    const d = new Date(server.zeit),
      heute = d.toDateString() === new Date().toDateString();
    return [
      '',
      `aktuell, ${d.toLocaleString('de-CH', heute ? { timeStyle: 'short' } : { dateStyle: 'short' })}`,
      `Zuletzt aktualisiert: ${d.toLocaleString('de-CH', { dateStyle: 'medium', timeStyle: 'short' })}.`
    ];
  };
  function lageZeigen() {
    const n = document.getElementById('n-online');
    n.hidden = !server?.auto || !!laeuft?.server;
    if (n.hidden) return;
    const [art, text, mehr] = lage();
    n.className = art;
    n.textContent = `Online: ${text}`;
    n.title = mehr;
    n.onclick = lauf(() => Einstellungen.springe('online'));
  }
  const planen = nach => {
    clearTimeout(uhr);
    uhr = setTimeout(() => vonSelbst().catch(f => console.warn(f)), nach);
  };
  async function beginnen() {
    await standMerken();
    if (server?.auto && server.offen) planen(RUHE);
  }
  function zielGeaendert() {
    if (!server?.auto) return;
    versuche = 0;
    stoerung = '';
    if (!server.offen) {
      server.offen = true;
      standMerken({ offen: true }).catch(f => console.warn(f));
    }
    lageZeigen();
    planen(RUHE);
  }
  async function vonSelbst() {
    if (!server?.auto) return;
    // Zuerst fertig veröffentlichen
    if (laeuft || Huelle.nebenbei.size) return planen(RUHE);
    const kennwort = (await auftrag('geheimLesen', 'online'))?.kennwort;
    if (!kennwort) {
      stoerung = 'Das Kennwort der Online-Seite fehlt auf diesem Computer.';
      lageZeigen();
      if (!versuche++)
        melde('Die Online-Seite braucht das Kennwort. Bitte unter «Einstellungen», «Online» eintragen.', true);
      return;
    }
    const e = JSON.parse((await Ablage.lies(Ablage.wurzel('arbeit', ''), 'einstellungen.json', true)) || '{}');
    // Was ab jetzt veröffentlicht wird, löst einen neuen Lauf aus
    server.offen = false;
    await standMerken({ offen: false });
    try {
      const ok = await imHintergrund({
        server: true,
        selbst: true,
        leise: versuche > 0,
        kennwort,
        inhalt: e.online?.inhalt || 'alles',
        weitere: !!e.online?.weitere,
        e
      });
      if (!ok) throw new Error('Es läuft schon.');
      versuche = 0;
      await standMerken({ zeit: Date.now() });
    } catch (f) {
      await standMerken({ offen: true });
      versuche++;
      if (f.name === 'NetworkError') planen(NOCHMALS);
    }
  }

  // Verbindung zum Webserver einrichten. Liefert true, wenn sie steht.
  function verbindung(z) {
    const art = el(
        'select',
        {
          onchange() {
            port.placeholder = art.value === 'sftp' ? '22' : '21';
          }
        },
        el('option', { value: 'sftp' }, 'SFTP'),
        el('option', { value: 'ftps' }, 'FTPS (verschlüsseltes FTP)')
      ),
      eingabe = (wert, mehr) => el('input', { value: wert || '', autocomplete: 'off', spellcheck: false, ...mehr }),
      host = eingabe(z?.host, { placeholder: 'ftp.example.ch' }),
      port = eingabe(z && z.port !== (z.art === 'sftp' ? 22 : 21) ? z.port : '', { inputMode: 'numeric' }),
      name = eingabe(z?.name),
      kennwort = el('input', { type: 'password', autocomplete: 'off', placeholder: z ? 'unverändert' : '' }),
      ordner = eingabe(z?.ordner, { placeholder: 'z. B. public_html/plaene' }),
      seite = eingabe(z?.seite, { placeholder: 'https://plaene.example.ch' }),
      status = el('p', { className: 'fehlertext', role: 'status' });
    art.value = z?.art || 'sftp';
    art.onchange();
    const angaben = abdruck => ({
      art: art.value,
      host: host.value.trim(),
      port: port.value.trim(),
      name: name.value.trim(),
      kennwort: kennwort.value,
      ordner: ordner.value,
      seite: seite.value,
      abdruck
    });
    return dialog(
      el(
        'div',
        { className: 'stapel eng' },
        el('h2', {}, 'Verbindung zum Webserver'),
        el(
          'p',
          { className: 'klein' },
          'Die Angaben findest du in den Zugangsdaten deines Hostings. Das Passwort bleibt verschlüsselt auf diesem Computer.'
        ),
        feld('Art', art, 'SFTP, wenn das Hosting es anbietet, sonst FTPS.'),
        feld('Server', host, 'Der Name aus den Zugangsdaten, nicht die IP-Adresse.'),
        feld('Port', port, 'Leer lassen, wenn das Hosting keinen nennt.'),
        feld('Benutzername', name),
        feld('Passwort', kennwort),
        feld(
          'Verzeichnis',
          ordner,
          'Muss auf dem Server schon bestehen und nur für Plan118 sein. Leer, wenn der Benutzer direkt dort landet.'
        ),
        feld('Adresse der Seite', seite, 'Freiwillig. Plan118 prüft damit, ob die Seite wirklich erscheint.'),
        status
      ),
      zu =>
        el(
          'div',
          { className: 'zeile', style: 'margin-top:16px' },
          el('div', { className: 'sp' }),
          el('button', { type: 'button', onclick: () => zu(false) }, 'Abbrechen'),
          knopf(
            'Verbindung prüfen',
            async () => {
              status.textContent = '';
              try {
                let r = await auftrag('serverSetzen', angaben(z?.host === host.value.trim() ? z.abdruck : ''));
                if (r.abdruck && !r.host) {
                  if (!(await schluesselFrage(host.value.trim(), r))) return;
                  r = await auftrag('serverSetzen', angaben(r.abdruck));
                  if (!r.host)
                    throw new Error('Der Schlüssel des Servers wechselt ständig. Bitte beim Hosting nachfragen.');
                }
                server = r;
                zu(true);
              } catch (f) {
                status.textContent = f.message;
              }
            },
            { className: 'haupt' }
          )
        )
    );
  }
  const schluesselFrage = (host, { abdruck, anders }) =>
    dialog(
      el(
        'div',
        { className: 'stapel' },
        el('h2', {}, anders ? 'Der Server zeigt einen neuen Schlüssel' : 'Ist das der richtige Server?'),
        el(
          'p',
          {},
          anders
            ? `${host} hat einen anderen Schlüssel als bisher. Das kann nach einem Umbau beim Hosting so sein. Es kann aber auch jemand dazwischen sein. Bitte zuerst beim Hosting nachfragen.`
            : `Beim ersten Mal kennt Plan118 ${host} noch nicht. Viele Hostings nennen diesen Fingerabdruck in ihrer Anleitung. Danach prüft Plan118 ihn jedes Mal selbst.`
        ),
        el('p', { className: 'pfad' }, abdruck)
      ),
      zu =>
        el(
          'div',
          { className: 'zeile', style: 'margin-top:24px' },
          el('div', { className: 'sp' }),
          el('button', { type: 'button', onclick: () => zu(false) }, 'Abbrechen'),
          el(
            'button',
            { type: 'button', className: anders ? '' : 'haupt', onclick: () => zu(true) },
            'Stimmt, verbinden'
          )
        )
    );

  // «gilt» sagt, ob die Seite noch gefragt ist. Der Fortschritt steht nur einmal da: Eine überholte Anzeige nähme ihn der neuen weg.
  async function felder(e, gilt) {
    let gemerkt = (await auftrag('geheimLesen', 'online'))?.kennwort || '';
    const wer = { org: e.org?.name, orte: e.orte };
    let inhalt = e.online?.inhalt || 'alles',
      weitere = !!e.online?.weitere,
      behalten = !!gemerkt || e.online?.merken !== false;
    const kw = el('input', {
      value: gemerkt || vorschlag(wer),
      autocomplete: 'off',
      spellcheck: false,
      ariaLabel: 'Kennwort für die Online-Pläne'
    });
    const merkfeld = el('input', {
      type: 'checkbox',
      checked: behalten,
      onchange(x) {
        behalten = x.target.checked;
      }
    });
    // Ein Kennwort von früher gilt weiter, sonst stünden alle vor verschlossener Tür
    const schwach = el('p', { className: 'fehlertext', role: 'status' }),
      schwachZeigen = () => {
        const f = gemerkt && kw.value.trim() === gemerkt && mangel(gemerkt, wer);
        schwach.hidden = !f;
        schwach.textContent = f
          ? `Dieses Kennwort ist leicht zu erraten. ${f} Es gilt weiter, bis du es wechselst. Nach dem Wechsel melden sich alle mit dem neuen an.`
          : '';
      };
    kw.oninput = schwachZeigen;
    schwachZeigen();
    /* Kennwort prüfen und merken, Auswahl in die Einstellungen.
       amServer: Ob ein schwaches Kennwort dort schon gilt, zeigt sich erst beim Hochladen. Gemerkt wird es darum erst danach. */
    async function bereit({ immer, amServer } = {}) {
      const kennwort = kw.value.trim();
      const fehlt = kennwort !== gemerkt && mangel(kennwort, wer),
        zuSchwach = fehlt && `${fehlt} Die Dateien liegen offen im Internet, nur das Kennwort schützt sie.`;
      if (zuSchwach && !amServer) throw new Error(zuSchwach);
      await Huelle.gesichert();
      return async () => {
        if (immer) merkfeld.checked = behalten = true;
        ergebnis.replaceChildren();
        const merken = async () => {
          // LAGORIS kommt mit dem bisherigen Passwort nicht mehr an die Pläne
          if (server && e.online?.lagoris && gemerkt && kennwort !== gemerkt) await standMerken({ lagorisNeu: true });
          await auftrag('geheimSetzen', 'online', behalten ? { kennwort } : null);
          gemerkt = behalten ? kennwort : '';
          schwachZeigen();
        };
        if (!zuSchwach) await merken();
        if (e.online?.inhalt !== inhalt || !!e.online?.weitere !== weitere || (e.online?.merken !== false) !== behalten)
          e = await Ablage.einstellungenAendern(Ablage.wurzel('arbeit', ''), d => {
            d.online = { ...d.online, inhalt, weitere, merken: behalten };
          });
        return { kennwort, inhalt, weitere, e, zuSchwach, merken };
      };
    }
    async function erstellen() {
      if (laeuft) return;
      const weiter = await bereit();
      // Zuerst der Ort, danach läuft alles ohne weitere Frage durch
      const datei = await auftrag(
        'dateiBeginnen',
        'Wo soll das Online-Paket gespeichert werden?',
        `Plan118_Online_${new Date().toLocaleDateString('sv')}.zip`
      );
      if (!datei) return;
      // Nicht warten: Die Bedienung bleibt frei
      imHintergrund({ ...(await weiter()), datei });
    }
    async function jetztHochladen() {
      if (laeuft) return;
      const was = await (await bereit({ immer: server.auto, amServer: true }))();
      clearTimeout(uhr);
      await standMerken({ offen: false });
      imHintergrund({ ...was, server: true })
        .then(async ok => {
          if (ok && was.zuSchwach) await was.merken();
          await standMerken(ok ? { zeit: Date.now() } : { offen: true });
          serverZeigen();
          await lagorisZeigen();
          if (ok && server.lagorisNeu && e.online?.lagoris)
            melde('Das Kennwort ist neu. LAGORIS braucht jetzt das neue Passwort, es steht unter «LAGORIS».');
        })
        .catch(f => console.warn(f));
    }
    const serverTeil = el('div', { className: 'stapel' }),
      lagorisTeil = el('div', { className: 'stapel' });
    // LAGORIS liest die Dateien der Online-Seite. Darum geht es erst, wenn sie auf dem Webserver liegt und die Adresse bekannt ist.
    async function lagorisZeigen() {
      const an = !!e.online?.lagoris,
        fehlt = !server?.zeit
          ? 'Zuerst oben den Webserver verbinden und «Jetzt hochladen».'
          : !server.seite
            ? 'Zuerst unter «Verbindung ändern» die Adresse der Seite eintragen.'
            : !gemerkt
              ? 'Zuerst das Kennwort auf diesem Computer merken und nochmals hochladen.'
              : inhalt === 'ohne'
                ? 'Mit «Ohne Kontakte» gibt es keine PDF, die LAGORIS holen könnte. Bitte einen anderen Inhalt wählen.'
                : '';
      const schalter = el('input', {
        type: 'checkbox',
        checked: an,
        disabled: !!fehlt && !an,
        onchange: lauf(async () => {
          const neu = schalter.checked;
          if (laeuft) {
            schalter.checked = !neu;
            throw new Error('Die Online-Seite wird gerade erstellt. Bitte kurz warten.');
          }
          await salzHolen(e, Ablage.wurzel('arbeit', ''));
          e = await Ablage.einstellungenAendern(Ablage.wurzel('arbeit', ''), d => {
            d.online = { ...d.online, lagoris: neu };
          });
          await standMerken({ lagorisNeu: false });
          await lagorisZeigen();
          await jetztHochladen(); // erst danach gilt es auch auf dem Webserver
        })
      });
      const zeile = (titel, wert) =>
        el(
          'label',
          {},
          titel,
          el(
            'div',
            { className: 'zeile' },
            el('input', { value: wert, readOnly: true, onfocus: x => x.target.select() }),
            knopf('Kopieren', async () => {
              await navigator.clipboard.writeText(wert);
              melde(`${titel} kopiert.`);
            })
          )
        );
      const angaben =
        an && !fehlt
          ? [
              ...(server.lagorisNeu
                ? [
                    el(
                      'div',
                      { className: 'warnung zeile', role: 'status' },
                      el(
                        'span',
                        {},
                        'Das Kennwort ist neu, darum auch das Passwort für LAGORIS. Trage es dort ein, sonst holt LAGORIS keine Einsatzpläne mehr.'
                      ),
                      knopf('Ist eingetragen', async () => {
                        await standMerken({ lagorisNeu: false });
                        await lagorisZeigen();
                      })
                    )
                  ]
                : []),
              zeile('Adresse für LAGORIS', server.seite),
              zeile('Passwort für LAGORIS', await lagorisPasswort(gemerkt, e.online.salz, RUNDEN)),
              el(
                'p',
                { className: 'klein' },
                'Beides in LAGORIS unter «Admin», «Module», «Plan118» eintragen. Das Passwort öffnet alle Pläne samt Kontakten. Es wechselt mit dem Kennwort der Online-Seite.'
              )
            ]
          : [];
      lagorisTeil.replaceChildren(
        el('label', { className: 'ck' }, schalter, 'Schnittstelle für LAGORIS'),
        ...(fehlt ? [el('p', { className: 'klein' }, fehlt)] : []),
        ...angaben
      );
    }
    const serverKnoepfe = el('div', { className: 'zeile' }),
      zipKnoepfe = el('div', { className: 'zeile' }, knopf('Paket erstellen', erstellen));
    function serverZeigen() {
      const einrichten = async () => {
        if (await verbindung(server)) {
          serverZeigen();
          await lagorisZeigen();
        }
      };
      if (!server) {
        zipKnoepfe.firstChild.className = 'haupt';
        serverKnoepfe.replaceChildren(knopf('Webserver verbinden', einrichten));
        serverTeil.replaceChildren(serverKnoepfe);
        return;
      }
      zipKnoepfe.firstChild.className = '';
      serverKnoepfe.replaceChildren(
        knopf('Jetzt hochladen', jetztHochladen, { className: 'haupt' }),
        knopf('Verbindung ändern', einrichten),
        knopf('Trennen', async () => {
          clearTimeout(uhr);
          await auftrag('serverTrennen');
          server = null;
          serverZeigen();
          await lagorisZeigen();
        })
      );
      const auto = el('input', {
        type: 'checkbox',
        checked: !!server.auto,
        onchange: lauf(async () => {
          const an = auto.checked;
          try {
            if (an) await (await bereit({ immer: true }))();
            await standMerken({ auto: an });
            if (an && server.offen) planen(RUHE);
          } catch (f) {
            auto.checked = !an;
            throw f;
          }
        })
      });
      serverTeil.replaceChildren(
        el(
          'p',
          { className: 'gut' },
          `Verbunden mit ${server.host} als ${server.name}${server.ordner ? `, Verzeichnis ${server.ordner}` : ''}.`
        ),
        el('label', { className: 'ck' }, auto, 'Nach dem Veröffentlichen automatisch aktualisieren'),
        el(
          'p',
          { className: 'klein' },
          [
            server.zeit
              ? `Zuletzt aktualisiert: ${new Date(server.zeit).toLocaleString('de-CH', { dateStyle: 'medium', timeStyle: 'short' })}.`
              : 'Noch nie hochgeladen.',
            server.offen ? 'Es gibt noch nicht hochgeladene Änderungen.' : '',
            'Das gilt für Pläne, die an diesem Computer veröffentlicht werden.'
          ]
            .filter(Boolean)
            .join(' ')
        ),
        serverKnoepfe
      );
    }
    await standMerken();
    if (!gilt()) return [];
    serverZeigen();
    await lagorisZeigen();
    if (!gilt()) return [];
    starten = [serverKnoepfe, zipKnoepfe];
    zeigen(!laeuft);
    plaetze = { server: el('div', { className: 'platz' }), zip: el('div', { className: 'platz' }) };
    einordnen();
    return [
      el('h3', {}, 'Online-Seite'),
      el(
        'p',
        {},
        'Alle veröffentlichten Einsatzpläne als einfache Webseite: Übersicht mit Suche und Karte, dazu eine Seite pro Plan. Die Pläne sind verschlüsselt und öffnen sich nur mit dem Kennwort. Auf der Anmeldeseite stehen Name und Logo eurer Organisation.'
      ),
      el(
        'label',
        {},
        'Kennwort',
        el(
          'div',
          { className: 'zeile' },
          kw,
          knopf('Anderes vorschlagen', () => {
            kw.value = vorschlag(wer);
            schwachZeigen();
          })
        ),
        el(
          'small',
          {},
          gemerkt
            ? 'Das ist das Kennwort vom letzten Paket. Bleibt es gleich, müssen sich die anderen nicht neu anmelden.'
            : 'Ein Vorschlag, du kannst ihn ändern. Alle benutzen dasselbe Kennwort.'
        )
      ),
      schwach,
      el('label', { className: 'ck' }, merkfeld, 'Kennwort auf diesem Computer merken'),
      el(
        'fieldset',
        { className: 'auswahl' },
        el('legend', {}, 'Inhalt'),
        INHALT.map(([k, n, t]) =>
          el(
            'label',
            {},
            el('input', {
              type: 'radio',
              name: 'online-inhalt',
              value: k,
              checked: inhalt === k,
              onchange() {
                inhalt = k;
                lagorisZeigen().catch(f => console.warn(f));
              }
            }),
            el('span', {}, el('b', {}, n), el('small', {}, t))
          )
        )
      ),
      el(
        'label',
        { className: 'ck' },
        el('input', {
          type: 'checkbox',
          checked: weitere,
          onchange(x) {
            weitere = x.target.checked;
          }
        }),
        'Einsatzkonzepte und Waldbrandkarten ebenfalls in die Übersicht aufnehmen'
      ),
      el('h3', {}, 'Direkt auf den Webserver'),
      el(
        'p',
        { className: 'klein' },
        'Plan118 lädt die Seite über SFTP oder FTPS hoch, danach immer nur, was sich geändert hat.'
      ),
      serverTeil,
      plaetze.server,
      el('h3', {}, 'LAGORIS'),
      el(
        'p',
        { className: 'klein' },
        'LAGORIS ist eine Einsatzführung für Feuerwehren. Eröffnet dort jemand einen Einsatz an der Adresse eines Einsatzplans, holt LAGORIS das Dossier von der Online-Seite und legt es in den Einsatz.'
      ),
      lagorisTeil,
      el('h3', {}, 'Als ZIP'),
      el(
        'p',
        { className: 'klein' },
        'Zum selber Hochladen. Zuerst wählst du, wo das Paket gespeichert wird. Danach entsteht es im Hintergrund.'
      ),
      zipKnoepfe,
      plaetze.zip
    ];
  }
  return {
    beginnen,
    felder,
    zielGeaendert,
    // Ein Unterbruch beim Hochladen schadet nicht, der Rest folgt beim nächsten Start
    beschaeftigt: () =>
      laeuft?.server
        ? wirdUmgeschaltet() && 'Die Online-Seite wird gerade umgeschaltet. Bitte einen Moment warten.'
        : laeuft && 'Das Online-Paket wird noch erstellt. Bitte warten oder abbrechen.'
  };
})();
