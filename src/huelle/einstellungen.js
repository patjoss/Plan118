/* Eine Einstellungsseite für alle Werkzeuge. Steht beim Teil ein Werkzeug, zeigt ihn dieses selbst an, rechts neben der Auswahl. */
import { zielEintragen, zielErgaenzen } from '../gemeinsam/ziel.js';
import { Ablage } from '../gemeinsam/ablage.js';
import { gebietVon } from '../gemeinsam/gebiet.js';
import { datumCH, heute } from '../gemeinsam/dom.js';
import { giltFuer, HINWEIS, hinweisAb, lizenzStand } from '../gemeinsam/lizenz.js';
import { Modus } from '../gemeinsam/modus.js';
import { Nummern } from '../gemeinsam/nummern.js';
import { $, bild, dialog, el, feld, frage, knopf, lauf, melde, orgFelder, orgZeigen } from './grund.js';
import { Huelle } from './huelle.js';
import { Nachlauf } from './nachlauf.js';
import { Online } from './online.js';
import { orteFelder } from './orte.js';
import { vorschlag } from './kennwort.js';
import { Zugang } from './zugang.js';
import { falte } from '../gemeinsam/suchtext.js';
import {
  ARTEN,
  allesKopieren,
  grundlagenKopieren,
  zielKopieren,
  auftrag,
  angemeldet,
  anmeldeFelder,
  istArbeitsordner,
  kandidatWaehlen,
  lagePruefen,
  namenIn,
  uebernahmeErgaenzen,
  ortAnlegen,
  ortPruefen
} from './speicherort.js';

export const Einstellungen = (() => {
  /* Gruppen mit ihren Teilen. «gilt» sagt, ob ein Teil für alle in der Feuerwehr gilt oder nur für diesen Computer.
     «worte» findet die Suche zusätzlich zu Titel und Text, «wert» zeigt auf der Übersicht, was eingestellt ist. */
  const zahl = (l, eins, viele) => (l?.length ? `${l.length} ${l.length === 1 ? eins : viele}` : '');
  const GRUPPEN = [
    [
      'Unsere Feuerwehr',
      {
        organisation: {
          titel: 'Organisation',
          bild: 'organisation',
          text: 'Name, Logo, Farbe und E-Mail auf den Plänen',
          worte: 'wappen fusszeile absender',
          wert: () => e.org?.name
        },
        nummern: {
          titel: 'Ortschaften und Nummern',
          bild: 'ort',
          text: 'Einsatzgebiet und Form der Plannummern',
          worte: 'plz postleitzahl gemeinde gebiet plannummer variablen',
          wert: () => (e.orte?.length > 2 ? zahl(e.orte, 'Ortschaft', 'Ortschaften') : e.orte?.join(', '))
        },
        kontakte: {
          titel: 'Kontaktliste',
          bild: 'kontakte',
          text: 'Personen und Telefonnummern, die in mehreren Plänen vorkommen',
          worte: 'telefon adressbuch hauswart',
          werkzeug: 'einsatzplan'
        },
        zugang: {
          titel: 'Kennwort der Organisation',
          bild: 'schloss',
          text: 'Plan118 mit einem Kennwort öffnen und die Zugangsdaten verschlüsseln',
          worte: 'passwort schutz verschlüsselung zugang ftp webserver sicherheit vergessen',
          wert: () => (e.schutz ? 'Eingeschaltet' : 'Kein Kennwort')
        },
        lizenz: {
          titel: 'Lizenz',
          bild: 'lizenz',
          text: 'Lizenzschlüssel eintragen und Ablauf ansehen',
          worte: 'schlüssel kaufen bezahlen hinweis fusszeile freie version',
          wert: () =>
            Huelle.lizenz && !Huelle.lizenz.fremd ? 'Gültig bis ' + datumCH(Huelle.lizenz.bis) : 'Freie Version'
        }
      }
    ],
    [
      'Pläne',
      {
        plaene: {
          titel: 'Einsatzpläne',
          bild: 'plan',
          text: 'Karte für neue Pläne, Prüfung und Fotos vom Schlüsselrohr',
          worte: 'av farbig luftbild prüfjahre seite 1',
          wert: () => 'Neue Pläne: ' + KARTEN[e.basis || 'av']
        },
        feuerwehrplan: {
          titel: 'Feuerwehrpläne',
          bild: 'fplan',
          text: 'Schlauchlänge und Funkkanäle für neue Pläne',
          worte: 'schläuche funk kanal',
          werkzeug: 'feuerwehrplan',
          wert: () => e.schlauch && `Schlauch: ${e.schlauch} m`
        },
        einsatzkonzept: {
          titel: 'Einsatzkonzepte',
          bild: 'konzept',
          text: 'Stammdaten, die in mehreren Konzepten vorkommen',
          worte: 'stammdaten kürzel funk kontakte material rega',
          werkzeug: 'einsatzkonzept'
        },
        waldkarten: {
          titel: 'Waldbrandkarten',
          bild: 'wald',
          text: 'Kategorien der Befahrbarkeit und eigenes Bild neben der Karte',
          worte: 'wege strassen schadenplatz',
          werkzeug: 'waldkarten'
        },
        hochwasser: {
          titel: 'Hochwasserpläne',
          bild: 'wasser',
          text: 'Bausteine für Aufträge an eure Organisation anpassen',
          worte: 'baustein auftrag massnahme phase material sperren objektschutz',
          werkzeug: 'hochwasser'
        }
      }
    ],
    [
      'Karte',
      {
        hydranten: {
          titel: 'Hydranten',
          bild: 'hydrant',
          text: 'Hydranten pro Ortschaft, aus einem WFS-Dienst oder einer Datei',
          worte: 'wfs geopackage gpkg wasser löschwasser',
          werkzeug: 'einsatzplan',
          wert: () => zahl(e.dienste, 'Quelle', 'Quellen')
        },
        ebenen: {
          titel: 'Kartenebenen',
          bild: 'ebenen',
          text: 'Werkleitungen, Gefahrenkarten und Karten des Bundes',
          worte: 'wms wmts wfs geojson leitungskataster abwasser wasser swisstopo layer',
          werkzeug: 'einsatzplan',
          wert: () => zahl(e.ebenen, 'eigene Ebene', 'eigene Ebenen')
        }
      }
    ],
    [
      'Speichern und weitergeben',
      {
        speicherort: {
          titel: 'Speicherort',
          bild: 'ordner',
          text: 'Wo Pläne und fertige PDF liegen, Anmeldung bei Google oder WebDAV',
          worte: 'google drive nextcloud arbeitsordner veröffentlichungsordner netzlaufwerk konto abmelden',
          gilt: 'ich',
          wert: () => stand.orte?.arbeit?.anzeige
        },
        ortsordner: {
          titel: 'Ordner pro Ortschaft',
          bild: 'ordner',
          text: 'Fertige Pläne zusätzlich in einem eigenen Ordner ablegen',
          worte: 'gemeinde kopie veröffentlichen',
          werkzeug: 'einsatzplan',
          gilt: 'ich'
        },
        online: {
          titel: 'Online',
          bild: 'handy',
          text: 'Pläne als Webseite mit Kennwort, fürs Handy und den Computer',
          worte: 'html zip webserver sftp ftps ftp hosting hochladen passwort paket mobile internet'
        }
      }
    ],
    [
      'Dieser Computer',
      {
        darstellung: {
          titel: 'Name und Darstellung',
          bild: 'person',
          text: 'Dein Name auf den Plänen, helle oder dunkle Ansicht',
          worte: 'bearbeiter dunkel hell modus dark',
          gilt: 'ich',
          wert: () =>
            [localStorage.getItem('name'), { hell: 'hell', dunkel: 'dunkel' }[Modus.jetzt()] || 'wie das System']
              .filter(Boolean)
              .join(', ')
        },
        version: {
          titel: 'Version und Update',
          bild: 'update',
          text: 'Nach Updates suchen, Autor und Lizenz',
          worte: 'github aktualisieren open source agpl piktogramme',
          gilt: 'ich',
          wert: () => 'Plan118 ' + stand.version
        }
      }
    ]
  ];
  const TEILE = Object.assign({}, ...GRUPPEN.map(([, teile]) => teile));
  const KARTEN = {
    basemap: 'Basiskarte',
    hell: 'Basiskarte hell',
    av: 'AV hell (amtliche Vermessung)',
    avf: 'AV farbig',
    osm: 'Swiss OSM',
    luft: 'Luftbild'
  };
  const UEBERSICHT = 'uebersicht';
  let jetzt = UEBERSICHT,
    gesucht = '',
    e = {},
    stand = {};
  const wurzel = () => Ablage.wurzel('arbeit', '');
  async function speichern(f) {
    e = await Ablage.einstellungenAendern(wurzel(), f);
    orgZeigen(e.org);
    await Huelle.lizenzLesen(e);
    await Huelle.einstellungenNeu();
    melde('Gespeichert.');
  }
  // Schreibt nur, was auf der Seite geändert wurde. Sonst gingen Änderungen verloren, die inzwischen jemand anderes gespeichert hat.
  // «vorher» sind die Werte beim Öffnen der Seite, samt Standardwerten: Auch die gelten nicht als Änderung.
  const geaendert = (d, neu, vorher) => {
    for (const [k, w] of Object.entries(neu)) if (JSON.stringify(w) !== JSON.stringify(vorher[k])) d[k] = w;
  };
  async function geaendertesSpeichern(neu, vorher) {
    await speichern(d => geaendert(d, neu, vorher));
    Object.assign(vorher, neu);
  }
  const offen = new Set(); // aufgeklappte Anmeldungen
  const speicherKnopf = f => el('div', { className: 'zeile' }, knopf('Speichern', f, { className: 'haupt' }));

  const INHALT = {
    organisation() {
      const org = { name: '', farbe: '', logo: '', ...e.org };
      let mail = e.mail || '';
      const vorher = { org: { ...org }, mail };
      return [
        ...orgFelder(org, () => {}),
        feld(
          'E-Mail in der Fusszeile',
          el('input', {
            type: 'email',
            value: mail,
            placeholder: 'einsatzplanung@feuerwehr-musterwil.ch',
            oninput(x) {
              mail = x.target.value;
            }
          }),
          'Für Rückmeldungen zu den Plänen. Darf leer bleiben.'
        ),
        speicherKnopf(() => {
          if (!org.name.trim()) throw new Error('Bitte den Namen eurer Organisation eintragen.');
          const orgNeu = { ...org, name: org.name.trim() };
          return speichern(d => {
            geaendert((d.org ??= {}), orgNeu, vorher.org);
            geaendert(d, { mail: mail.trim() }, vorher);
          }).then(() => Object.assign(vorher, { org: orgNeu, mail: mail.trim() }));
        })
      ];
    },
    async speicherort() {
      const s = await auftrag('stand');
      // Anmeldung bei einem Dienst, mit dem Wechsel dorthin und dem Abmelden. Zugeklappt, solange niemand sie braucht.
      const dienst = (art, titel, wo, abmelden) => {
        const da = angemeldet(art, s);
        return el(
          'details',
          {
            className: 'dienst',
            open: offen.has(art),
            ontoggle(x) {
              offen[x.target.open ? 'add' : 'delete'](art);
            }
          },
          el(
            'summary',
            {},
            bild('wolke'),
            el('b', {}, titel),
            el('span', { className: 'gilt' + (da ? ' ja' : '') }, da ? 'Angemeldet' : 'Nicht angemeldet')
          ),
          el(
            'div',
            { className: 'stapel eng' },
            ...anmeldeFelder(art, s, () => zeige()),
            da &&
              el(
                'div',
                { className: 'zeile' },
                s.art !== art && knopf(`${wo} speichern`, () => arbeitWechseln(art), { className: 'haupt' }),
                knopf('Abmelden', async () => {
                  if (
                    await frage(
                      'Abmelden?',
                      s.art === art
                        ? 'Danach kann Plan118 die Pläne erst wieder lesen, wenn du dich neu anmeldest.'
                        : 'Deine Pläne bleiben erreichbar.',
                      'Abmelden'
                    )
                  ) {
                    if (!(await Nachlauf.vorAbmelden())) return;
                    await auftrag(abmelden);
                    zeige();
                  }
                })
              )
          )
        );
      };
      const zeile = (titel, o, text, f) =>
        el(
          'div',
          { className: 'ort' },
          el(
            'div',
            {},
            el('b', {}, titel),
            el('div', {}, o ? o.anzeige : 'noch nicht gewählt'),
            el('small', { className: 'klein' }, text)
          ),
          !s.vorgabe && knopf(o ? 'Wechseln' : 'Wählen', f)
        );
      return [
        el(
          'p',
          {},
          {
            drive: 'Plan118 speichert direkt in Google Drive.',
            webdav: 'Plan118 speichert direkt auf dem WebDAV-Server.',
            ordner: s.vorgabe
              ? 'Eure IT gibt den Speicherort vor. Ändern kann ihn nur sie.'
              : 'Plan118 speichert in einem Ordner.'
          }[s.art]
        ),
        zeile(
          'Arbeitsordner',
          s.orte.arbeit,
          'Pläne, Fotos, Anhänge und Einstellungen. Hier arbeitet nur Plan118.',
          () => arbeitWechseln()
        ),
        zeile('Veröffentlichungsordner', s.orte.ziel, 'Fertige PDF, abgelegt nach Ortschaft, Strasse und Nummer.', () =>
          zielWechseln(s.art)
        ),
        s.orte.ziel &&
          el(
            'p',
            { className: 'klein' },
            'Gelten Pläne nach einem Wechsel als nicht veröffentlicht? ',
            knopf('Inhalt aus früherem Ordner holen', () => zielHolen(s), { className: 'link' })
          ),
        ...(s.vorgabe
          ? []
          : [
              el('h3', {}, 'Anmeldungen'),
              el('p', { className: 'klein' }, 'Nur nötig, wenn Plan118 ohne Ordner direkt bei einem Dienst speichert.'),
              dienst('drive', 'Google Drive', 'In Google Drive', 'googleAbmelden'),
              dienst('webdav', 'WebDAV, zum Beispiel Nextcloud', 'Auf dem WebDAV-Server', 'webdavAbmelden')
            ])
      ];
    },
    nummern() {
      const d = { orte: [...(e.orte || [])], form: e.nummernform || Nummern.STANDARD },
        vorher = { orte: d.orte, gebiet: e.gebiet, nummernform: d.form },
        probe = el('small', {});
      const pruef = () => {
        const f = Nummern.formFehler(d.form.trim());
        probe.textContent = f || `So sieht eine Nummer aus: ${Nummern.beispiel(d.form.trim())}`;
        probe.className = f ? 'fehlertext' : 'klein';
      };
      pruef();
      return [
        el('h3', {}, 'Ortschaften'),
        orteFelder(d.orte, l => (d.orte = l)),
        el('p', { className: 'klein' }, 'Für die Adresssuche, die Hydranten und die Karte.'),
        el(
          'label',
          {},
          'Form der Plannummer',
          el('input', {
            value: d.form,
            spellcheck: false,
            oninput(x) {
              d.form = x.target.value;
              pruef();
            }
          }),
          probe
        ),
        el(
          'p',
          { className: 'klein' },
          'Variablen: {PLZ} Postleitzahl, {NR:4} laufende Nummer mit vier Stellen, {JAHR} aktuelles Jahr, {ART} Planart, zum Beispiel EP. Bestehende Pläne behalten ihre Nummer. Jede Nummer gibt es pro Organisation nur einmal, 8953-049 und 8953-0049 gelten als gleich.'
        ),
        speicherKnopf(async () => {
          const f = d.form.trim(),
            x = Nummern.formFehler(f);
          if (x) throw new Error(x);
          const orte = d.orte,
            gleich = JSON.stringify(orte) === JSON.stringify(vorher.orte),
            gebiet = gleich && e.gebiet ? e.gebiet : await gebietVon(orte);
          return geaendertesSpeichern({ orte, gebiet, nummernform: f }, vorher);
        })
      ];
    },
    plaene() {
      let basis = e.basis || 'av',
        jahre = e.pruefjahre || 2,
        vorne = !!e.fotosVorne;
      const vorher = { basis, fotosVorne: vorne, pruefjahre: jahre };
      return [
        feld(
          'Karte für neue Pläne',
          el(
            'select',
            {
              onchange(x) {
                basis = x.target.value;
              }
            },
            ...Object.entries(KARTEN).map(([k, n]) => el('option', { value: k, selected: k === basis }, n))
          )
        ),
        feld(
          'Prüfung fällig nach (Jahre)',
          el('input', {
            type: 'number',
            min: 1,
            max: 10,
            value: jahre,
            oninput(x) {
              jahre = +x.target.value;
            }
          }),
          'Danach wird ein Plan in der Liste gelb.'
        ),
        feld(
          'Fotos vom Schlüsselrohr',
          el(
            'select',
            {
              onchange(x) {
                vorne = x.target.value === '1';
              }
            },
            el('option', { value: '', selected: !vorne }, 'Auf Seite 2, damit die Karte gross ist'),
            el('option', { value: '1', selected: vorne }, 'Auf Seite 1, unter einer kleineren Karte')
          ),
          'Gilt beim nächsten Veröffentlichen.'
        ),
        speicherKnopf(() =>
          geaendertesSpeichern({ basis, fotosVorne: vorne, pruefjahre: Math.min(10, Math.max(1, jahre || 2)) }, vorher)
        )
      ];
    },
    async zugang() {
      if (e.schutz && !(await Zugang.pruefen(e, 'Abbrechen')))
        return [el('p', {}, 'Dieser Computer kennt das Kennwort der Organisation noch nicht.')];
      const da = !!e.schutz,
        alt = el('input', { type: 'password', autocomplete: 'off', spellcheck: false }),
        kw = el('input', {
          value: vorschlag({ org: e.org?.name, orte: e.orte }),
          autocomplete: 'off',
          spellcheck: false
        }),
        setzen = async neu => {
          if (da && !alt.value.trim()) throw new Error('Bitte zuerst das bisherige Kennwort eintragen.');
          await Zugang.setzen(neu, alt.value.trim());
          await zeige();
        };
      return [
        el(
          'p',
          {},
          'Alle, die mit Plan118 arbeiten, geben dieses Kennwort an ihrem Computer einmal ein. Vorher öffnet sich Plan118 nicht. Damit sind auch das Kennwort der Online-Seite und der Zugang zum Webserver im Arbeitsordner verschlüsselt.'
        ),
        el(
          'p',
          { className: 'klein' },
          'Die Pläne selbst sind nicht verschlüsselt. Wer sie sehen darf, regeln die Rechte am Arbeitsordner. Anmeldungen bei Kartendiensten bleiben dort lesbar.'
        ),
        da && feld('Bisheriges Kennwort', alt),
        feld(
          'Neues Kennwort',
          kw,
          'Ein Vorschlag, du kannst ihn ändern. Nimm ein anderes als für die Online-Seite und notiere es. ' +
            (da
              ? 'Plan118 fragt danach an allen anderen Computern nach dem neuen.'
              : 'Die anderen brauchen es beim nächsten Start.')
        ),
        el(
          'div',
          { className: 'zeile' },
          knopf(
            da ? 'Kennwort ändern' : 'Kennwort setzen',
            async () => {
              const neu = kw.value.trim();
              if (!neu) throw new Error('Bitte ein Kennwort eintragen.');
              await setzen(neu);
              melde(
                `Das Kennwort der Organisation ist ${da ? 'geändert' : 'gesetzt'}. Gib es allen weiter, die mit Plan118 arbeiten.`
              );
            },
            { className: 'haupt' }
          ),
          da &&
            knopf('Kennwort entfernen', async () => {
              if (
                await frage(
                  'Kennwort entfernen?',
                  'Danach öffnet sich Plan118 ohne Kennwort, und die Zugangsdaten stehen lesbar im Arbeitsordner.',
                  'Entfernen'
                )
              ) {
                await setzen('');
                melde('Plan118 öffnet sich wieder ohne Kennwort.');
              }
            })
        ),
        da && Zugang.vergessen(e, wurzel(), () => zeige())
      ].filter(Boolean);
    },
    online: gilt => Online.felder(e, gilt),
    darstellung() {
      const n = el('input', { value: localStorage.getItem('name') || '' });
      return [
        feld('Mein Name', n, 'Steht als Bearbeiter auf den Plänen, die du speicherst.'),
        speicherKnopf(() => {
          localStorage.setItem('name', n.value.trim());
          melde('Gespeichert.');
        }),
        el('h3', {}, 'Darstellung'),
        el(
          'div',
          { className: 'modi', role: 'group', ariaLabel: 'Darstellung' },
          ...[
            ['hell', 'Hell'],
            ['dunkel', 'Dunkel'],
            ['', 'Wie das System']
          ].map(([k, n]) =>
            el(
              'button',
              {
                type: 'button',
                className: 'modus',
                ariaPressed: String(Modus.jetzt() === k),
                onclick() {
                  Modus.setzen(k);
                  zeige();
                }
              },
              el('span', { className: 'probe ' + (k || 'system') }, el('i', {}), el('i', {})),
              n
            )
          )
        ),
        el('p', { className: 'klein' }, 'Karten, Pläne und PDF bleiben immer hell, damit sie aussehen wie auf Papier.')
      ];
    },
    lizenz() {
      const l = Huelle.lizenz,
        stand = lizenzStand(l),
        eintragen = el('textarea', {
          id: 'e-schluessel',
          rows: 4,
          spellcheck: false,
          placeholder: 'P118-…',
          ariaLabel: 'Lizenzschlüssel'
        });
      const TEXT = {
        frei: `Alle Funktionen sind frei. Auf jedem Ausdruck steht klein «${HINWEIS}».`,
        fremd: `Dieser Schlüssel gilt nur für «${l?.name}», eure Organisation heisst «${e.org?.name || ''}». Darum steht «${HINWEIS}» auf den Ausdrucken. Wenn sich euer Name geändert hat, bekommt ihr einen neuen Schlüssel.`,
        gueltig: 'Auf den Ausdrucken steht kein Hinweis auf Plan118.',
        bald: 'Die Lizenz läuft bald ab. Für die Verlängerung bekommt ihr einen neuen Schlüssel.',
        nachfrist: `Die Lizenz ist abgelaufen. Ab ${l && datumCH(hinweisAb(l))} steht wieder «${HINWEIS}» auf den Ausdrucken. Sonst ändert sich nichts.`,
        abgelaufen: `Die Lizenz ist abgelaufen, auf den Ausdrucken steht wieder «${HINWEIS}». Alles andere geht weiter wie bisher.`
      }[stand];
      return [
        el('p', {}, el('b', {}, l ? `Lizenziert für ${l.name}` : 'Freie Version')),
        l && el('p', {}, `Lizenz ${l.nr}, ${l.bis < heute() ? 'abgelaufen am' : 'gültig bis'} ${datumCH(l.bis)}`),
        el('p', { role: 'status' }, TEXT),
        e.lizenz && !l && el('p', { className: 'warnung' }, 'Der eingetragene Schlüssel ist nicht gültig.'),
        !l &&
          el(
            'div',
            { className: 'zeile' },
            knopf('Mehr auf plan118.ch', () => auftrag('oeffnen', 'https://plan118.ch/#preis'))
          ),
        el('h3', {}, l ? 'Neuen Schlüssel eintragen' : 'Lizenzschlüssel eintragen'),
        el(
          'p',
          { className: 'klein' },
          'Den ganzen Schlüssel aus der Mail einfügen. Einmal genügt, er gilt für alle in eurer Feuerwehr. Ausgestellt ist er auf ihren Namen, bei einer anderen gilt er nicht.'
        ),
        eintragen,
        el(
          'div',
          { className: 'zeile' },
          knopf(
            'Eintragen',
            async () => {
              const text = eintragen.value.replace(/\s+/g, ''),
                neu = await auftrag('lizenzPruefen', text);
              if (lizenzStand(neu) === 'abgelaufen')
                throw new Error(`Dieser Schlüssel ist am ${datumCH(neu.bis)} abgelaufen.`);
              if (!giltFuer(neu, e.org?.name))
                throw new Error(
                  `Dieser Schlüssel gilt nur für «${neu.name}». Eure Organisation heisst in Plan118 «${e.org?.name || ''}».`
                );
              if (l && !l.fremd && neu.bis < l.bis)
                throw new Error(`Der bisherige Schlüssel gilt länger, bis ${datumCH(l.bis)}. Er bleibt eingetragen.`);
              await speichern(d => (d.lizenz = text));
              await zeige();
              melde(`Danke. Plan118 ist lizenziert für ${neu.name}.`);
            },
            { className: 'haupt' }
          ),
          e.lizenz &&
            knopf('Schlüssel entfernen', async () => {
              if (
                !(await frage(
                  'Schlüssel entfernen?',
                  `Danach steht auf den Ausdrucken wieder «${HINWEIS}».`,
                  'Entfernen'
                ))
              )
                return;
              await speichern(d => delete d.lizenz);
              await zeige();
            })
        )
      ];
    },
    async version() {
      const s = await auftrag('updateStand'),
        TEXT = {
          ruhe: 'Noch nicht nach Updates gesucht.',
          entwicklung: 'Diese Version läuft aus dem Quellcode und aktualisiert sich nicht selbst.',
          dev: 'Testversion. Bitte nur mit einer Kopie der Pläne verwenden. Neue Testversionen lädst du von Hand.',
          it: 'Neue Versionen verteilt eure IT.',
          sucht: 'Suche nach Updates …',
          aktuell: 'Plan118 ist aktuell.',
          keine: 'Keine Version gefunden. Bitte später nochmals versuchen.',
          fehler: 'Die Suche nach Updates hat nicht geklappt. Bitte die Internetverbindung prüfen.',
          laedt: `Update wird geladen: ${s.prozent || 0} %`,
          installiert: `Version ${s.neu} wird installiert. Das kann eine Minute dauern, danach startet Plan118 neu.`,
          neu: `Version ${s.neu} ist verfügbar.`
        };
      return [
        el(
          'div',
          { className: 'plan118' },
          el('img', { src: 'logo.svg', alt: '' }),
          el('p', {}, el('b', {}, `Plan118 ${s.version}`), 'Einsatzplanung für Schweizer Feuerwehren')
        ),
        el('p', { role: 'status' }, TEXT[s.art]),
        s.text && el('p', { style: 'white-space:pre-line' }, s.text),
        el(
          'div',
          { className: 'zeile' },
          s.art === 'neu'
            ? knopf(
                'Jetzt installieren',
                async () => {
                  await Huelle.gesichert();
                  await auftrag('updateInstallieren');
                },
                { className: 'haupt' }
              )
            : !['it', 'dev'].includes(s.art) &&
                knopf(
                  'Nach Updates suchen',
                  async () => {
                    await auftrag('updatePruefen');
                    zeige();
                  },
                  { disabled: ['laedt', 'installiert'].includes(s.art) }
                ),
          knopf('Projekt auf GitHub', () => auftrag('oeffnen', 'https://github.com/patjoss/Plan118'))
        ),
        el('p', { className: 'klein' }, 'Piktogramme: FKS/VKF. Karten: swisstopo, OpenStreetMap-Mitwirkende.'),
        el(
          'p',
          { className: 'klein' },
          'Open-Source-Projekt von Patrick Joss für Schweizer Feuerwehren, kein offizieller Dienst und keine Alarmierung. Ohne Gewähr. Quellcode: AGPL-3.0.'
        )
      ];
    }
  };

  async function arbeitWechseln(art = null) {
    const s = await auftrag('stand');
    await Huelle.gesichert();
    art ??= await dialog(el('div', { className: 'stapel eng' }, el('h2', {}, 'Wohin wechseln?')), zu =>
      el(
        'div',
        { className: 'stapel eng', style: 'margin-top:16px' },
        ...ARTEN.map(([art, ic, name]) =>
          el('button', { type: 'button', className: 'wahl', onclick: () => zu(art) }, bild(ic), el('b', {}, name))
        ),
        el('button', { type: 'button', onclick: () => zu(null) }, 'Abbrechen')
      )
    );
    if (!art) return;
    if (!angemeldet(art, s)) {
      offen.add(art);
      await zeige('speicherort');
      throw new Error('Bitte zuerst unten anmelden.');
    }
    const k = await kandidatWaehlen(art, 'Gemeinsamen Ordner wählen');
    if (!k) return;
    const f = await ortPruefen(k),
      alt = wurzel();
    if (f.arbeit && (await auftrag('lage', 'arbeit', f.arbeit.id)) === 'gleich') {
      melde('Dieser Ordner ist schon gewählt.');
      return;
    }
    if (f.bestehend) {
      const g = Ablage.wurzel(f.arbeit.id, f.arbeit.name),
        dortige = JSON.parse((await Ablage.lies(g, 'einstellungen.json', true)) || '{}');
      if (!(await Zugang.pruefen(dortige, 'Abbrechen', g))) return;
    }
    if (await auftrag('lage', 'arbeit', k.id))
      throw new Error('Dieser Ordner liegt im bisherigen Arbeitsordner oder enthält ihn. Bitte einen anderen wählen.');
    const ziel = s.orte.ziel && Ablage.wurzel('ziel', s.orte.ziel.name);
    let wie = '';
    if (!f.bestehend) {
      wie = await umzugWahl(`«${k.anzeige}» ist noch leer`, [
        [
          'kopieren',
          'Bisherigen Inhalt kopieren',
          `Alle Pläne, Anhänge und Einstellungen${ziel ? ' und die fertigen PDF' : ''}. Der bisherige Ort bleibt unverändert.`
        ],
        ['neu', 'Neu beginnen', 'Ohne Pläne. Organisation, Ortschaften, Kontakte und Kartenebenen kommen mit.']
      ]);
      if (!wie) return;
    }
    await ortAnlegen(f);
    if (f.ziel) await lagePruefen(f.arbeit.id, f.ziel.id);
    const dort = Ablage.wurzel(f.arbeit.id, f.arbeit.name);
    if (wie === 'kopieren') {
      if (ziel && f.ziel) await zielKopieren(ziel, Ablage.wurzel(f.ziel.id, f.ziel.name), laeuft);
      await allesKopieren(alt, dort, laeuft);
    } else if (wie) await grundlagenKopieren(alt, dort);
    if (f.ziel)
      await Ablage.einstellungenAendern(dort, d => {
        if (wie) zielEintragen(d, f.ziel.name, s.orte.ziel, wie === 'neu');
        else if (d.ziel !== f.ziel.name) zielEintragen(d, f.ziel.name, null);
      });
    await uebernahmeErgaenzen(dort);
    // Ein Werkzeug, das noch lädt, läse sonst halb am alten und halb am neuen Ort
    await Huelle.nachladen;
    await auftrag('festlegen', 'ziel', f.ziel?.id ?? null);
    await auftrag('festlegen', 'arbeit', f.arbeit.id);
    await Huelle.neuLaden();
    neuZeichnen();
    melde('');
    if (wie)
      await frage(
        'Der Speicherort ist gewechselt',
        (wie === 'kopieren'
          ? 'Alles liegt jetzt am neuen Ort. '
          : 'Plan118 beginnt hier ohne Pläne. Die bisherigen liegen unverändert am alten Ort. ') +
          'Alle anderen in der Feuerwehr müssen den neuen Ort auch wählen.',
        'Verstanden',
        'Schliessen'
      );
  }
  const laeuft = t => melde(t);
  const umzugWahl = (titel, moeglich) =>
    dialog(el('div', { className: 'stapel eng' }, el('h2', {}, titel)), zu =>
      el(
        'div',
        { className: 'stapel eng', style: 'margin-top:16px' },
        ...moeglich.map(([wert, name, text]) =>
          el(
            'button',
            { type: 'button', className: 'wahl', onclick: () => zu(wert) },
            bild(wert === 'neu' ? 'neu' : 'ordner'),
            el('span', {}, el('b', {}, name), el('small', {}, text))
          )
        ),
        el('button', { type: 'button', onclick: () => zu(null) }, 'Abbrechen')
      )
    );
  async function zielPruefen(k) {
    await lagePruefen('arbeit', k.id);
    const n = await namenIn(Ablage.wurzel(k.id, k.name));
    if (istArbeitsordner(n))
      throw new Error('In diesem Ordner liegen Arbeitsdaten. Bitte einen eigenen Ordner für die fertigen PDF wählen.');
    return n;
  }
  async function zielWechseln(art) {
    const k = await kandidatWaehlen(art, 'Veröffentlichungsordner wählen');
    if (!k) return;
    const inhalt = await zielPruefen(k),
      alt = (await auftrag('stand')).orte.ziel,
      einst = JSON.parse((await Ablage.lies(wurzel(), 'einstellungen.json')) || '{}');
    if (alt) {
      const l = await auftrag('lage', 'ziel', k.id);
      if (l === 'gleich') return melde('Dieser Ordner ist schon gewählt.');
      if (l) throw new Error('Einer der beiden Ordner liegt im anderen. Bitte einen getrennten Ordner wählen.');
    }
    // Hat jemand anderes schon auf diesen Ordner gewechselt, zieht dieser Computer nur nach
    const nachziehen = !alt || (einst.ziel === k.name && alt.name !== k.name);
    let wie = '';
    if (!nachziehen) {
      await Huelle.gesichert();
      wie = await umzugWahl('Was passiert mit den bisherigen PDF?', [
        [
          'kopieren',
          'Bisherigen Inhalt kopieren',
          `Alles aus «${alt.anzeige}» kommt in den neuen Ordner. Die Pläne gelten weiterhin als veröffentlicht.` +
            (inhalt.size ? ' Gleichnamige Dateien dort werden ersetzt.' : '')
        ],
        ...(inhalt.size
          ? [['da', 'Der Inhalt ist schon dort', 'Zum Beispiel, wenn du den Ordner verschoben oder umbenannt hast.']]
          : []),
        ['neu', 'Neu beginnen', 'Alle Pläne gelten als nicht veröffentlicht, bis du sie neu veröffentlichst.']
      ]);
      if (!wie) return;
      if (wie === 'kopieren') await zielKopieren(Ablage.wurzel('ziel', alt.name), Ablage.wurzel(k.id, k.name), laeuft);
    }
    await Huelle.nachladen;
    await auftrag('festlegen', 'ziel', k.id);
    if (wie || einst.ziel !== k.name)
      await Ablage.einstellungenAendern(wurzel(), d => zielEintragen(d, k.name, wie ? alt : null, wie === 'neu'));
    await Huelle.einstellungenNeu();
    neuZeichnen();
    melde(wie === 'kopieren' ? 'Der Inhalt ist kopiert, der neue Ordner gilt.' : '');
  }
  // Nachträglich, wenn beim Wechsel niemand kopiert hat
  async function zielHolen(s) {
    const vorher = s.vorher.ziel,
      wo =
        vorher &&
        (await umzugWahl('Aus welchem Ordner?', [
          ['vorher', 'Aus dem letzten Ordner', vorher.anzeige],
          ['ordner', 'Aus einem anderen Ordner', 'Zum Beispiel, wenn du schon mehrmals gewechselt hast']
        ]));
    if (vorher && !wo) return;
    const k =
      wo === 'vorher'
        ? { id: 'vorher:ziel', name: vorher.name }
        : await kandidatWaehlen(s.art, 'Früheren Veröffentlichungsordner wählen');
    if (!k) return;
    await zielPruefen(k);
    if (await auftrag('lage', 'ziel', k.id))
      throw new Error('Das ist der jetzige Veröffentlichungsordner oder ein Teil davon. Bitte den früheren wählen.');
    // Was hier schon veröffentlicht ist, ist neuer und bleibt
    await zielKopieren(Ablage.wurzel(k.id, k.name), Ablage.wurzel('ziel', s.orte.ziel.name), laeuft, true);
    await Ablage.einstellungenAendern(wurzel(), d => zielErgaenzen(d, k.name));
    await Huelle.einstellungenNeu();
    neuZeichnen();
    melde('Die PDF sind da. Die Pläne gelten wieder als veröffentlicht.');
  }

  // Jede Zwischenüberschrift beginnt eine neue Karte
  function karten(inhalt) {
    const l = [[]];
    for (const x of inhalt.filter(Boolean)) {
      if (x.tagName === 'H3' && l.at(-1).length) l.push([]);
      l.at(-1).push(x);
    }
    return l.map(k => el('section', { className: 'einstkarte stapel' }, ...k));
  }
  const nurHier = t => t.gilt === 'ich',
    marke = t =>
      el(
        'span',
        { className: 'gilt' + (nurHier(t) ? ' ich' : '') },
        nurHier(t) ? 'Nur dieser Computer' : 'Gilt für alle'
      );
  const oeffnen = k => {
    $('e-inhalt').replaceChildren(); // sonst ginge verloren, was man während des Lesens noch einträgt
    return zeige(k);
  };
  function treffer() {
    const worte = falte(gesucht).split(/\s+/).filter(Boolean),
      passt = (gruppe, t) => {
        const s = falte([gruppe, t.titel, t.text, t.worte].join(' '));
        return worte.every(w => s.includes(w));
      };
    return GRUPPEN.map(([name, teile]) => [name, Object.entries(teile).filter(([, t]) => passt(name, t))]).filter(
      ([, l]) => l.length
    );
  }
  function uebersicht() {
    const l = treffer();
    return l.length
      ? l.map(([name, teile]) =>
          el(
            'section',
            {},
            el('h2', {}, name),
            el(
              'div',
              { className: 'einstwahl' },
              ...teile.map(([k, t]) => {
                const wert = t.wert?.();
                return el(
                  'button',
                  { type: 'button', ariaLabel: t.titel, title: wert || '', onclick: lauf(() => oeffnen(k)) },
                  el('span', { className: 'kachelbild' }, bild(t.bild)),
                  el('span', {}, el('b', {}, t.titel), el('small', {}, t.text), wert && el('i', {}, wert))
                );
              })
            )
          )
        )
      : [el('p', {}, `Zu «${gesucht.trim()}» gibt es keine Einstellung.`)];
  }
  function kopf() {
    if ($('e-suche')) return;
    const suche = el('input', {
      id: 'e-suche',
      type: 'search',
      placeholder: 'Einstellung suchen',
      ariaLabel: 'Einstellung suchen',
      oninput: lauf(async () => {
        gesucht = suche.value;
        if (jetzt !== UEBERSICHT) await zeige(UEBERSICHT);
        else $('e-inhalt').replaceChildren(...uebersicht());
      }),
      onkeydown(x) {
        const erster = x.key === 'Enter' && gesucht.trim() && treffer()[0]?.[1][0];
        if (erster) lauf(() => oeffnen(erster[0]))();
      }
    });
    $('e-kopf').replaceChildren(el('h1', {}, 'Einstellungen'), el('div', { className: 'sp' }), suche);
  }
  function auswahl(teil) {
    $('e-nav').replaceChildren(
      el('button', { type: 'button', className: 'alle', onclick: lauf(() => zeige(UEBERSICHT)) }, 'Alle Einstellungen'),
      ...GRUPPEN.flatMap(([name, teile]) => [
        el('h2', {}, name),
        ...Object.entries(teile).map(([k, t]) => {
          const b = el('button', { type: 'button', onclick: lauf(() => oeffnen(k)) }, bild(t.bild), t.titel);
          if (k === teil) b.setAttribute('aria-current', 'page');
          return b;
        })
      ])
    );
    const t = TEILE[teil];
    $('e-titel').replaceChildren(
      el('div', {}, el('h2', {}, t.titel), el('p', { className: 'klein' }, t.text)),
      marke(t)
    );
  }

  // Nur der letzte Aufruf darf zeichnen. Sonst ersetzt eine späte Antwort Felder, in denen schon etwas steht.
  let aufruf = 0;
  async function zeige(teil = jetzt) {
    const dieser = ++aufruf,
      alles = teil === UEBERSICHT,
      imWerkzeug = TEILE[teil]?.werkzeug;
    jetzt = teil;
    kopf();
    if (!alles) {
      gesucht = $('e-suche').value = '';
      auswahl(teil);
    }
    $('e-nav').hidden = $('e-titel').hidden = alles;
    $('programm').classList.toggle('geteilt', !!imWerkzeug);
    if (imWerkzeug) {
      const w = await Huelle.werkzeug(imWerkzeug);
      if (dieser !== aufruf) return;
      Huelle.rahmenZeigen(imWerkzeug);
      // Geht darin gerade ein Plan auf, käme er sonst nachträglich vor die Einstellungen
      await Promise.resolve(Huelle.amOeffnen.get(imWerkzeug)).catch(() => {});
      if (dieser !== aufruf || $('einstellungen').hidden) return;
      w.zeigeEinstellung(teil);
      return;
    }
    Huelle.rahmenZeigen(null);
    e = JSON.parse((await Ablage.lies(wurzel(), 'einstellungen.json')) || '{}');
    if (alles) stand = await auftrag('stand');
    const inhalt = alles ? uebersicht() : karten(await INHALT[teil](() => dieser === aufruf));
    if (dieser !== aufruf) return;
    $('e-inhalt').replaceChildren(...inhalt);
    $('e-inhalt').scrollTop = 0;
  }
  // Nach langer Arbeit im Hintergrund: Wer inzwischen anderswo ist, bleibt dort
  const neuZeichnen = () => !$('einstellungen').hidden && zeige();
  // Von aussen direkt zu einer Einstellung. Wer inzwischen woanders hinklickte, bleibt dort.
  async function springe(teil) {
    await Huelle.zeige('einst');
    if (Huelle.seite === 'einst') await zeige(teil);
  }
  return {
    zeige,
    springe,
    uebersicht: () => zeige(UEBERSICHT),
    teil: () => jetzt,
    istOffen: t => !$('einstellungen').hidden && jetzt === t
  };
})();
