/* Ordner drucken: Deckblatt, Verzeichnis, Register, Vorblätter und die Liste der Änderungen. Dazu der Vergleich mit dem, was schon im Ordner liegt. */
import { deckseite, mit, sicher, trennseite } from '../gemeinsam/druckblatt.js';
import { datumCH, heute } from '../gemeinsam/dom.js';
import { Organisation } from '../gemeinsam/organisation.js';
import { WERKZEUGE } from './huelle.js';
import { ohnePlz } from './mappenwahl.js';

export const MIT_ORT = ['einsatzplan', 'feuerwehrplan'],
  ZIEL = 'https://plan118.invalid/'; // Platzhalter für Links im Druck, daraus werden Sprünge im PDF
export const nameVon = a => WERKZEUGE.find(w => w[0] === a)[2];
export const ganzerName = m => [m.name, m.ordner].filter(Boolean).join(', ');
export const standText = s =>
  s.ab
    ? new Date(s.ab + 'T12:00').toLocaleDateString('de-CH', { dateStyle: 'long' })
    : new Date(s.zeit).toLocaleString('de-CH', { dateStyle: 'long', timeStyle: 'short' });
export const strasse = x =>
  x.adresse
    .split(',')[0]
    .trim()
    .replace(/\s+\d.*$/, '');
/* Welche Blätter eines Plans anders sind als im Ordner. Doppelseitig sind zwei Seiten ein Blatt.
   welche: Seiten zum Drucken, text: was damit zu tun ist */
export function blattVergleich(alt, neu, je) {
  const blatt = (l, i) => l.slice(i, i + je).join(),
    seiten = (von, bis) => (von === bis ? `Seite ${von}` : `Seite ${von}–${bis}`),
    welche = [],
    bereiche = [];
  for (let i = 0; i < neu.length; i += je) {
    if (blatt(alt, i) === blatt(neu, i)) continue;
    const bis = Math.min(i + je, neu.length);
    for (let n = i; n < bis; n++) welche.push(n);
    if (bereiche.at(-1)?.[1] === i) bereiche.at(-1)[1] = bis;
    else bereiche.push([i, bis]);
  }
  const ab = Math.ceil(neu.length / je) * je;
  return {
    welche,
    text: [
      welche.length === neu.length ? 'alle' : bereiche.map(([a, b]) => seiten(a + 1, b)).join(', '),
      alt.length > ab && `${seiten(ab + 1, alt.length)} herausnehmen`
    ]
      .filter(Boolean)
      .join('; ')
  };
}
export function unterschied(m, { reg, liste }) {
  // Nur ein Datum bekannt: Was seither veröffentlicht wurde, kommt ganz. Im Zweifel lieber einmal zu viel.
  if (m.stand?.ab) {
    const neu = liste.filter(x => !x.datum || x.datum.slice(0, 10) >= m.stand.ab),
      dabei = new Set(neu);
    return {
      neu,
      ersetzt: [],
      nurVorblatt: liste.filter(x => !dabei.has(x) && x.siehe.some(y => dabei.has(y))),
      raus: [],
      reg: reg.filter(a => liste.filter(x => x.art === a).every(x => dabei.has(x)))
    };
  }
  const alt = m.stand?.l || {},
    ids = new Set(liste.map(x => x.id));
  return {
    neu: liste.filter(x => !alt[x.id]),
    ersetzt: liste.filter(x => alt[x.id] && alt[x.id].f !== x.fassung),
    nurVorblatt: liste.filter(x => alt[x.id]?.f === x.fassung && alt[x.id].v !== x.vorblatt),
    raus: Object.entries(alt)
      .filter(([id]) => !ids.has(id))
      .map(([, x]) => x),
    reg: reg.filter((a, i) => m.stand?.reg[i] !== a)
  };
}
/* ---------- Blätter ---------- */
export function vorlagen(m, reg, liste, org, logo, zeit) {
  const da = [...new Set(liste.filter(x => MIT_ORT.includes(x.art) && x.ort.trim()).map(x => ohnePlz(x.ort)))],
    // Bei ausgewählten Plänen sagt das Deckblatt, woher sie sind
    orteText = m.nurWahl
      ? (da.length < 5 && da.join(', ')) || 'Ausgewählte Pläne'
      : m.orte.map(ohnePlz).join(', ') || 'Alle Ortschaften';
  const wappen = `<span>${logo ? `<img src="${logo.png}" alt="">` : ''}</span>`,
    fuss = `<div class="fu">${mit()}<span>Stand ${standText({ zeit })}</span></div>`,
    seite = (titel, unter, innen) =>
      `<div class="a4"><div class="rot bk">${wappen}<div><b>${sicher(ganzerName(m))}</b><br>${sicher(Organisation.name(org))}</div><div><b>${sicher(titel)}</b><br>${sicher(unter)}</div></div><div class="inhalt">${innen}</div>${fuss}</div>`,
    zu = (id, t) => `<a href="${ZIEL}${encodeURIComponent(id)}">${sicher(t)}</a>`,
    kurz = (t, n) => (t.length > n ? t.slice(0, n - 1) + '…' : t);
  // Tabellen auf Seiten verteilen: jede Zeile ist gleich hoch, ein Titel zählt doppelt
  const JE = 27;
  const verteilt = (titel, gruppen) => {
    const seiten = [[]];
    let n = 0;
    for (const { titel: t, kopf, zeilen } of gruppen) {
      if (n + 3 > JE) {
        seiten.push([]);
        n = 0;
      }
      let offen = [];
      const ab = () => {
        if (offen.length)
          seiten
            .at(-1)
            .push(
              `<h3>${t}</h3><table class="tb fest"><tr>${kopf.map(([k, b]) => `<th style="width:${b}">${k}</th>`).join('')}</tr>${offen.join('')}</table>`
            );
        offen = [];
      };
      n += 2;
      let zwischen = ''; // Zwischentitel, gilt für die folgenden Zeilen
      const titelzeile = () => {
        offen.push(`<tr class="zw"><td colspan="${kopf.length}">${zwischen}</td></tr>`);
        n++;
      };
      for (const z of zeilen) {
        const neu = !Array.isArray(z);
        // Ein Zwischentitel steht nie allein zuunterst
        if (n + (neu ? 1 : 0) >= JE) {
          ab();
          seiten.push([]);
          n = 2;
          if (!neu && zwischen) titelzeile();
        }
        if (neu) {
          zwischen = z.zwischen;
          titelzeile();
          continue;
        }
        offen.push(`<tr>${z.map(x => `<td>${x}</td>`).join('')}</tr>`);
        n++;
      }
      ab();
    }
    return seiten.map((s, i) => seite(titel, `Seite ${i + 1} von ${seiten.length}`, s.join('')));
  };
  // Ohne Adressen gehört der Platz der Bezeichnung
  const tabelle = (l, strassen) => {
      const mit = l.some(x => x.adresse);
      let vorher = '';
      return {
        kopf: [
          ['Nr.', '17%'],
          ['Bezeichnung', mit ? '40%' : '69%'],
          ...(mit ? [['Adresse, Gebiet', '29%']] : []),
          ['Stand', '14%']
        ],
        zeilen: l.flatMap(x => {
          const s = strassen ? strasse(x) : '',
            neu = s && s !== vorher;
          vorher = s;
          return [
            ...(neu ? [{ zwischen: sicher(s) }] : []),
            [zu(x.id, x.nr), sicher(x.name), ...(mit ? [sicher(x.adresse)] : []), datumCH(x.datum)]
          ];
        })
      };
    },
    kurzliste = (titel, x) => ({
      titel,
      kopf: [
        ['Register', '14%'],
        ['Nr.', '24%'],
        ['Bezeichnung', '62%']
      ],
      zeilen: x.map(y => [y.reg, sicher(y.nr), sicher(kurz(y.name, 60))])
    }),
    ersetzliste = x => ({
      titel: 'Ersetzen',
      kopf: [
        ['Register', '11%'],
        ['Nr.', '18%'],
        ['Bezeichnung', '38%'],
        ['Blätter', '33%']
      ],
      zeilen: x.map(y => [y.reg, sicher(y.nr), sicher(kurz(y.name, 42)), sicher(kurz(y.blaetter.text, 42))])
    });
  return {
    deck: () => [
      deckseite({
        wappen,
        titel: sicher(m.name),
        unter: sicher(m.ordner || orteText),
        klein: `${m.ordner ? sicher(orteText) + '<br>' : ''}${sicher(Organisation.name(org))}<br>Erstellt am ${datumCH(heute())}`
      })
    ],
    verzeichnis: () =>
      verteilt(
        'Inhaltsverzeichnis',
        reg
          .flatMap((a, i) => {
            const da = liste.filter(x => x.art === a),
              orte = MIT_ORT.includes(a) ? [...new Set(da.map(x => ohnePlz(x.ort)))] : [];
            // Bei mehreren Ortschaften steht jede für sich, so ist eine Adresse schneller gefunden
            return (orte.length > 1 ? orte : [null]).map(o => ({
              titel: `${i + 1}&ensp;${sicher(nameVon(a))}${o === null ? '' : `, ${sicher(o || 'ohne Ortschaft')}`}`,
              ...tabelle(
                da.filter(x => o === null || ohnePlz(x.ort) === o),
                MIT_ORT.includes(a)
              )
            }));
          })
          .filter(g => g.zeilen.length)
      ),
    register: a => [
      trennseite(
        reg.indexOf(a) + 1,
        `${sicher(nameVon(a))}<br><a class="zurueck" href="${ZIEL}inhalt">Zum Inhaltsverzeichnis</a>`,
        fuss
      )
    ],
    vorblatt: x => [
      seite(
        `Register ${x.reg}`,
        x.nr,
        `<h2>${sicher(x.name || x.nr)}</h2><p class="gross">${sicher([x.nr, x.adresse, MIT_ORT.includes(x.art) && x.ort].filter(Boolean).join(', '))}</p><h3>Siehe auch</h3><table class="tb fest"><tr><th style="width:14%">Register</th><th style="width:24%">Nr.</th><th>Bezeichnung</th></tr>${x.siehe
          .slice(0, 28)
          .map(y => `<tr><td>${y.reg}</td><td>${zu(y.id, y.nr)}</td><td>${sicher(kurz(y.name, 60))}</td></tr>`)
          .join(
            ''
          )}</table>${x.siehe.length > 28 ? `<p>und ${x.siehe.length - 28} weitere</p>` : ''}<p><a href="${ZIEL}inhalt">Zum Inhaltsverzeichnis</a></p>`
      )
    ],
    aenderungen: u =>
      verteilt(
        'Änderungen',
        [
          kurzliste(m.stand.ab ? 'Neu einlegen oder ersetzen' : 'Neu einlegen', u.neu),
          ersetzliste(u.ersetzt),
          kurzliste(
            'Nur das Vorblatt einlegen oder ersetzen',
            u.nurVorblatt.filter(x => x.siehe.length)
          ),
          kurzliste(
            'Nur das Vorblatt herausnehmen',
            u.nurVorblatt.filter(x => !x.siehe.length)
          ),
          kurzliste('Herausnehmen', u.raus),
          {
            titel: 'Herausnehmen',
            kopf: [['Pläne', '100%']],
            zeilen: m.stand.ab ? [['Alles, was nicht im neuen Inhaltsverzeichnis steht']] : []
          }
        ].filter(g => g.zeilen.length)
      )
  };
}
