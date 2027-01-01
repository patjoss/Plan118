/* Was zum Einsatzplan gehört, aber nicht in den Einsatz: Konzept für Ausbildung, Übungsblätter und Gefährdungsdossier */
import { ABONNIEREN, alarmeFuer } from './alarme.js';
import { aufbauzeit, ausbildung, letzteUebung, uebungsplan, zeitText } from './ausbildung.js';
import { a4 } from '../gemeinsam/druckblatt.js';
import { punktIn } from '../teile/kartenblatt.js';
import { legendeHtml as legende } from '../teile/plankopf.js';
import {
  NORD,
  beschriftet,
  gewaesser,
  kartenblatt,
  phaseBg,
  phaseCss,
  seite,
  tabellen,
  tiefen,
  umbruch,
  vorschlagMarken
} from './blaetter.js';
import { alsSvg, hat, pfeile, sicher, strichBei } from './karte.js';
import { nummern } from './plan.js';
import { HINTERGRUND, PHASEN, hintergrund } from './stufen.js';
import { datumCH, zeilen } from './grund.js';

const liste = l => `<ul>${l.map(t => `<li>${sicher(t)}</li>`).join('')}</ul>`;
const jahreText = n => (+n === 1 ? 'jedes Jahr' : `alle ${+n} Jahre`);

/* ---------- Informations- und Ausbildungskonzept ---------- */
function konzept(d) {
  const x = ausbildung(d),
    n = nummern(d),
    jahr = new Date().getFullYear(),
    nr = a => `<span class="nr" style="${phaseBg(a.phase)};font-size:12px">${n[a.id]}</span> ${sicher(a.titel)}`,
    teil = (titel, wer, innen) =>
      `<section class="teil"><h3>${titel}</h3><p class="wer">Verantwortlich: <b>${sicher(wer || 'noch offen')}</b></p>${innen}</section>`,
    hot = d.schutz.filter(s => s.bewertung === 'hotspot').map(s => s.name),
    formen = [
      +x.proJahr > 0 && [
        'Fachlektion',
        'Kader und Mannschaft',
        'jedes Jahr',
        'Grundlagen und Sicherheit, siehe Seite 1'
      ],
      +x.proJahr > 0 && [
        'Aufträge draussen',
        'Eine Gruppe je Auftrag',
        `${x.proJahr} pro Jahr`,
        'Aufbau am richtigen Ort, Zeit messen, Material prüfen'
      ],
      +x.stabAlle > 0 && [
        'Planübung',
        'Führungsorgan und Kader',
        jahreText(x.stabAlle),
        'Phasen, Entscheide und Meldeweg am Tisch durchspielen'
      ],
      +x.verbundAlle > 0 && [
        'Übung mit allen Partnern',
        d.organe.join(', '),
        jahreText(x.verbundAlle),
        'Mehrere Aufträge gleichzeitig, mit Führung und Funk'
      ]
    ].filter(Boolean);
  return a4(
    seite(
      d,
      'Information und Ausbildung',
      'Seite 1 von 2',
      `<div class="inhalt konzept">${teil(
        'Information',
        x.wer.information,
        liste(x.information) +
          (hot.length ? `<p><b>Zuerst informieren, weil Hotspot:</b> ${hot.map(sicher).join(', ')}</p>` : '')
      )}${teil(
        'Überprüfung und Nachführung',
        x.wer.pruefung,
        `<p>${+x.pruefungAlle > 0 ? `Der ganze Plan wird ${jahreText(x.pruefungAlle)} überprüft.` : ''} ${x.geprueft ? `Zuletzt am ${datumCH(x.geprueft)}.` : 'Noch nie überprüft.'}</p><p><b>Zusätzlich:</b></p>${liste(x.anlaesse)}`
      )}${teil('Ausbildung', x.wer.ausbildung, `<p><b>Das muss jede und jeder können:</b></p>${liste(x.inhalt)}`)}</div>`
    ) +
      seite(
        d,
        'Information und Ausbildung',
        'Seite 2 von 2',
        `<div class="inhalt konzept"><h3>Form und Turnus der Übungen</h3><table class="tb"><tr><th>Form</th><th>Wer</th><th>Wie oft</th><th>Inhalt</th></tr>${formen
          .map(f => `<tr>${f.map((t, i) => `<td>${i ? sicher(t) : `<b>${sicher(t)}</b>`}</td>`).join('')}</tr>`)
          .join(
            ''
          )}</table><h3>Übungsplan</h3><table class="tb plan4"><tr><th>Jahr</th><th>Aufträge</th><th>Dazu</th></tr>${uebungsplan(
          d,
          jahr
        )
          .map(
            z =>
              `<tr><td><b>${z.jahr}</b></td><td>${z.auftraege.map(a => `<div>${nr(a)}</div>`).join('') || '–'}</td><td>${
                [
                  +x.proJahr > 0 && 'Fachlektion',
                  z.stab && 'Planübung',
                  z.verbund && 'Übung mit allen Partnern',
                  z.pruefung && 'Plan überprüfen'
                ]
                  .filter(Boolean)
                  .join('<br>') || '–'
              }</td></tr>`
          )
          .join(
            ''
          )}</table><p class="klein">Zuerst kommt, was noch nie geübt wurde, danach, was am längsten zurückliegt.</p></div>`
      )
  );
}

/* ---------- Übungsblatt je Auftrag ---------- */
function uebungsblatt(d, a) {
  const n = nummern(d),
    z = (t, i) => (i ? `<div class="z"><b>${t}</b><div>${i}</div></div>` : ''),
    leer = (t, hoch = 34) => `<div class="leer" style="min-height:${hoch}px"><small>${t}</small></div>`,
    ausloeser = [n[a.von] && `Meldung aus Auftrag ${n[a.von]}`, a.meldung].filter(Boolean).join(': '),
    zeit = aufbauzeit(a),
    letzte = letzteUebung(a),
    fragen = [
      'Sind Zufahrt und Ort eindeutig beschrieben?',
      'War das Material vollständig und am angegebenen Standort?',
      'Reicht das Personal?',
      'Hält die Massnahme bei der erwarteten Wassertiefe?',
      'Sind Rückzugsweg und Funkverbindung sicher?'
    ];
  return a4(
    seite(
      d,
      `Übungsblatt ${n[a.id]}`,
      'Zum Ausfüllen',
      `<div class="t"><span class="gn">${n[a.id]}</span><div>${sicher(a.titel || 'Auftrag')}</div><span class="ph">Übung</span></div><div class="b">${z(
        'Ziel',
        umbruch(a.absicht)
      )}${z(
        'Lage',
        `Phase ${PHASEN[a.phase].name}.${ausloeser ? ' ' + sicher(ausloeser) + '.' : ''}${a.quelle ? ` Gefahrenquelle: ${sicher(a.quelle)}.` : ''}`
      )}${z('Auftrag', umbruch([a.was, a.wo].filter(Boolean).join('\n')))}${z(
        'Mittel',
        [a.personal && `${sicher(a.personal)} AdF`, ...zeilen(a.material).map(sicher)].filter(Boolean).join(', ') +
          (a.standort ? `<br>Standort: ${sicher(a.standort)}` : '')
      )}${z('Sicherheit', umbruch(a.sicherheit))}${z(
        'Zeitvorgabe',
        zeit ? sicher(zeitText(zeit, datumCH)) : 'Noch keine. Diese Übung misst sie zum ersten Mal.'
      )}${z('Letztes Mal', letzte?.lehren ? umbruch(letzte.lehren) : '')}</div><div class="auswertung"><h3>Auswertung</h3><div class="leerzeile">${leer('Datum')}${leer('Übungsleitung')}${leer('Anzahl AdF')}</div><div class="leerzeile">${leer('Auftrag erteilt um')}${leer('Einsatzbereit um')}${leer('Aufbauzeit in Minuten')}</div><table class="tb"><tr><th>Kontrolle</th><th>Ja</th><th>Nein</th></tr>${fragen
        .map(f => `<tr><td>${f}</td><td class="ka"><i></i></td><td class="ka"><i></i></td></tr>`)
        .join('')}</table>${leer('Was hat gefehlt, was ändern wir?', 110)}</div>`,
      phaseCss(a.phase)
    )
  );
}

/* ---------- Gefährdungsdossier ---------- */
// Wer früh übertritt, steht zuoberst
const schwachstellen = k =>
  k.vorschlaege.filter(v => v.art === 'bach' && v.ab).sort((a, b) => a.ab - b.ab || b.verklaust - a.verklaust);
const FARBE_AB = { 30: '#c8102e', 100: '#d97706', 300: '#6b7280' };
function gefahrenkarte(d, k, tiefe, nr) {
  const x = { ...d, tiefe },
    l = schwachstellen(k);
  return kartenblatt(
    d,
    k,
    HINTERGRUND[tiefe],
    nr,
    V =>
      alsSvg(k, V, { tiefe, routen: d.routen, strich: strichBei(V.mpp) }) +
      (tiefe === 'regen' ? '' : pfeile(k, V)) +
      beschriftet(k, V, []) +
      vorschlagMarken(l, punktIn(V), { r: 17, farbe: v => FARBE_AB[v.ab] || FARBE_AB[300] }),
    `<div class="karte unten">${NORD}<div class="legende"><h3>Schwachstellen</h3>${legende(
      Object.entries(FARBE_AB).map(([q, f]) => [
        `<rect x="10" y="0" width="18" height="18" rx="4" fill="${f}"/>`,
        `Austritt ab HQ${q}`
      ])
    )}</div><div class="legende"><h3>${HINTERGRUND[tiefe].split(',')[0]}</h3>${tiefen(x)}</div><div class="legende" style="padding-right:50px"><h3>Gewässer</h3>${gewaesser({ ...x, fliesspfeile: tiefe !== 'regen' })}</div></div>`
  );
}
const schwachliste = (d, k) =>
  tabellen(
    d,
    'Gefährdungsdossier',
    'Schwachstellen an den Gewässern',
    ['Nr.', 'Gewässer und Ort', 'Austritt ab', 'Schwemmholz'],
    schwachstellen(k).map(
      (v, i) =>
        `<tr><td><span class="qu" style="background:${FARBE_AB[v.ab] || FARBE_AB[300]}">${i + 1}</span></td><td><b>${sicher(v.name)}</b></td><td>HQ${v.ab}</td><td>${v.verklaust ? '<b>Kann stauen</b>' : '–'}</td></tr>`
    ),
    {
      je: 26,
      davor:
        '<p class="klein">Aus der Gefahrenkartierung des Kantons, ohne Stellen, die erst beim Extremhochwasser übertreten. Die Nummern stehen auf den Karten.</p>'
    }
  );
function frueherkennung(d, k) {
  const alarme = alarmeFuer(k.baeche),
    fluesse = new Set(alarme.map(a => a.fluss)),
    namen = [...new Set(schwachstellen(k).map(v => v.name.split(', ')[0]))].filter(n => !fluesse.has(n));
  return tabellen(
    d,
    'Gefährdungsdossier',
    'Früherkennung und Alarmierung',
    ['Gefahrenquelle', 'Früherkennung', 'Alarmierung'],
    [
      ...alarme.map(
        a =>
          `<tr><td><b>${a.fluss}</b></td><td>Abflussmessung von Bund und Kanton</td><td>${Object.values(a.phasen).map(sicher).join('<br>')}</td></tr>`
      ),
      ...namen.map(
        n =>
          `<tr><td><b>${sicher(n)}</b></td><td>Wetterwarnung, Beobachtungsposten vor Ort</td><td>Keine automatische, die Vorwarnzeit ist zu kurz</td></tr>`
      ),
      '<tr><td><b>Starkregen</b></td><td>Gewitterwarnung und Niederschlagsradar von MeteoSchweiz</td><td>Keine, das Wasser ist in Minuten da</td></tr>'
    ],
    {
      danach: `<p class="klein">Die Alarme des Kantons muss die Feuerwehr bestellen: ${ABONNIEREN}</p><p class="klein">Genaue Vorwarnzeiten je Bach gibt es nicht als offene Daten. Sie stehen im Technischen Bericht zur Gefahrenkarte.</p>`
    }
  );
}

/* ---------- Gruppen ---------- */
export const ausbildungsregister = d => ({
  reg: 'Information und Ausbildung',
  l: [
    {
      id: 'konzept',
      name: 'Informations- und Ausbildungskonzept',
      datei: 'Informations- und Ausbildungskonzept',
      machen: () => konzept(d)
    }
  ]
});
// Stehen nie im Dossier, lassen sich ansehen und einzeln als PDF holen
export const beilagen = (d, k) => ({
  uebungsblaetter: {
    reg: 'Übungsblätter, nicht im Dossier',
    datei: 'Übungsblätter Hochwasser',
    l: d.auftraege
      .filter(a => !a.zu)
      .map(a => ({
        id: 'ueb-' + a.id,
        name: `Übungsblatt ${nummern(d)[a.id]}, ${a.titel || 'ohne Titel'}`,
        machen: () => uebungsblatt(d, a)
      }))
  },
  gefaehrdung: {
    reg: 'Gefährdungsdossier, nicht im Dossier',
    datei: 'Gefährdungsdossier Hochwasser',
    l: [
      { id: 'gd-schwach', name: 'Schwachstellen', machen: () => schwachliste(d, k) },
      { id: 'gd-frueh', name: 'Früherkennung und Alarmierung', machen: () => frueherkennung(d, k) },
      ...['30', '100', '300', '1000', 'regen']
        .filter(w => hat(k, w))
        .map((w, i) => ({
          id: 'gd-' + w,
          name: `Karte ${HINTERGRUND[w]}`,
          machen: () => gefahrenkarte(d, k, hintergrund(w), `G${i + 1}`)
        }))
    ]
  }
});
