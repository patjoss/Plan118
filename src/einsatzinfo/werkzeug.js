/* ---------- Öffnen, automatisch speichern, veröffentlichen und die Verbindung zur Hülle ---------- */
import { imZiel, zielMarke } from '../gemeinsam/ziel.js';
import { einzeln } from '../gemeinsam/einzeln.js';
import { Ablage } from '../gemeinsam/ablage.js';
import { Autospeichern } from '../gemeinsam/autospeichern.js';
import { ebenenLaden } from '../teile/ebenen/grund.js';
import { nachWgs84 } from '../teile/kartenblatt.js';
import {
  STAND,
  datei,
  einstellungenLesen,
  filter,
  filterStart,
  infoStand,
  pubStand,
  liste,
  listeLaden,
  nummerFrei,
  ordner,
  plaeneLesen,
  sortiert,
  speichern
} from './bestand.js';
import { dokumenteAufraeumen } from './dokumente.js';
import { pdfVorschau } from '../gemeinsam/pdfvorschau.js';
import { dateiName, pdfErstellen } from './druck.js';
import {
  ansicht,
  angefasst,
  groesseLesen,
  imEdit,
  karteStarten,
  knoepfe,
  leiste,
  male,
  setModus,
  stand,
  standSetzen
} from './editor.js';
import { eingabe } from './eingabe.js';
import { $, auftrag, datumCH, el, frage, heute, lies, melde, neueId, legeAb, unterordner } from './grund.js';
import { BASIS } from './kartenbild.js';
import { onlineEintrag } from './online.js';
import { betroffene } from './orte.js';
import { ARTEN, DURCHFAHRT } from './texte.js';
import { karteNeu, karteSchliessen } from './uebersichtskarte.js';
import { fehlt } from './versenden.js';
import { LAGEN, lage, zeitraum } from './zeit.js';
import { zustand } from './zustand.js';
import { pubAktuell, pubLaeuft } from '../gemeinsam/pubknopf.js';

const uhrzeit = () => new Date().toLocaleTimeString('de-CH', { hour: '2-digit', minute: '2-digit' });
export function zeige(v) {
  for (const x of ['liste', 'edit', 'karte']) $('v-' + x).hidden = x !== v;
  if (parent.Huelle?.seite === 'einsatzinfo') parent.Huelle.schmal(v !== 'liste');
}
export function standZeigen() {
  const d = zustand.d;
  if (!d) return;
  const v = d.veroeffentlicht,
    neu = zustand.geaendert || pubStand(d) !== 'gruen';
  pubAktuell($('b-pub'), !neu && imZiel(v, zustand));
  $('stand').textContent = [
    d.nr,
    !v
      ? 'Noch nicht veröffentlicht.'
      : neu
        ? `Seit dem Veröffentlichen am ${datumCH(v.datum)} geändert.`
        : `Veröffentlicht am ${datumCH(v.datum)}.`
  ]
    .filter(Boolean)
    .join(' · ');
  $('b-verwerfen').hidden = !zustand.seitAnfang;
  $('b-verwerfen').textContent = zustand.istNeu ? 'Verwerfen' : 'Änderungen verwerfen';
}

/* ---------- Automatisch speichern (gemeinsam/autospeichern.js) ---------- */
export const selbst = Autospeichern({
  offen: () => !!zustand.d && zustand.geaendert,
  mitten: () => !!zustand.zug || !!zustand.neu?.length,
  sichern,
  zeigen(art, text) {
    if (!zustand.d) return;
    $('sicher').textContent = {
      offen: 'Wird gleich gespeichert …',
      speichert: 'Wird gespeichert …',
      gut: `Gespeichert um ${uhrzeit()}`,
      wartet: text,
      halt: 'Nicht gespeichert, weil jemand anderes diese Information geändert hat',
      fehler: 'Nicht gespeichert, neuer Versuch folgt: ' + text
    }[art];
    $('sicher').classList.toggle('fehler', ['halt', 'fehler'].includes(art));
    if (art === 'gut') standZeigen();
  }
});
const inListe = d => {
  const i = zustand.infos.findIndex(o => o.id === d.id),
    n = structuredClone(d);
  i < 0 ? zustand.infos.push(n) : (zustand.infos[i] = n);
};
const inhalt = ({ dokumente: _d, t: _t, von: _v, revision: _r, veroeffentlicht: _p, ...rest }) =>
  JSON.stringify(Object.entries(rest).sort());
async function sichern() {
  zustand.geaendert = false;
  let gut = false;
  const d = zustand.d;
  try {
    const t = await lies(await ordner(), datei(d)),
      dort = t ? JSON.parse(t) : null;
    if (dort && (dort.revision || 0) !== (d.revision || 0)) {
      if (
        !(await frage(
          `${dort.von || 'Jemand'} hat diese Information inzwischen geändert. Mit deiner Fassung überschreiben?`,
          'Überschreiben'
        ))
      )
        return false;
      d.revision = dort.revision;
    }
    d.plaene = betroffene(d);
    // Das PDF zeigt die Dokumente nicht. Ändern nur sie, bleibt das Veröffentlichte aktuell.
    if (dort?.veroeffentlicht?.revision === dort?.revision && d.veroeffentlicht && inhalt(dort) === inhalt(d))
      d.veroeffentlicht = { ...d.veroeffentlicht, revision: d.revision + 1 };
    await speichern(d);
    inListe(d);
    return (gut = true);
  } finally {
    if (!gut) zustand.geaendert = true;
  }
}

/* ---------- Öffnen und schliessen ---------- */
export function oeffne(info, neu = false) {
  selbst.stopp();
  Object.assign(zustand, {
    d: structuredClone(info),
    zurueck: [],
    vor: [],
    geaendert: false,
    istNeu: neu,
    seitAnfang: neu,
    wahl: '',
    neu: null,
    dokumente: [...(info.dokumente || [])]
  });
  zustand.anfang = stand();
  $('sicher').textContent = '';
  zeige('edit');
  leiste();
  $('basis').replaceChildren(...Object.entries(BASIS).map(([k, b]) => el('option', { value: k }, b.name)));
  $('basis').value = zustand.d.basis;
  eingabe();
  karteStarten();
  setModus(neu && !zustand.d.formen.length ? 'strecke' : 'wahl');
  knoepfe();
  standZeigen();
  // Neue Einsatzpläne sollen als «betroffen» erscheinen, ohne dass jemand neu startet
  const d = zustand.d;
  plaeneLesen().then(() => zustand.d === d && eingabe());
}
export function neueInfo(vorlage = {}) {
  oeffne(
    {
      art: 'sperrung',
      titel: '',
      ab: '',
      bis: '',
      ort: '',
      durchfahrt: 'zu',
      zufahrt: '',
      grund: '',
      auskunft: '',
      formen: [],
      ausschnitt: null,
      basis: 'av',
      ...vorlage,
      id: neueId()
    },
    true
  );
}
function zu() {
  selbst.stopp();
  zustand.karte?.remove();
  Object.assign(zustand, { geaendert: false, karte: null, d: null, wahl: '', neu: null });
}
export const verlassen = einzeln(async () => {
  if (!zustand.d) {
    karteSchliessen();
    return true;
  }
  if (!(await selbst.jetzt()) && !(await frage(`${$('sicher').textContent}. Diese Änderungen verwerfen?`, 'Verwerfen')))
    return false;
  // Nicht Gespeichertes verworfen: Dann gilt die Datei im Ordner, und nichts wird gelöscht
  const { dokumente, d, geaendert } = zustand;
  zu();
  if (!geaendert) await dokumenteAufraeumen(dokumente, d.dokumente);
  zeige('liste');
  await listeLaden();
  return true;
});
export async function aenderungenVerwerfen() {
  if (
    !(await frage(
      zustand.istNeu
        ? 'Die neue Einsatzinformation löschen?'
        : 'Alle Änderungen seit dem Öffnen oder seit dem letzten Veröffentlichen verwerfen?',
      'Verwerfen'
    ))
  )
    return;
  if (zustand.istNeu) {
    await selbst.exklusiv(async () => {
      const o = await ordner(),
        d = zustand.d;
      if (await lies(o, datei(d))) await o.removeEntry(datei(d));
      await nummerFrei(d);
      await dokumenteAufraeumen(zustand.dokumente);
      zustand.geaendert = false;
    });
    zu();
    zeige('liste');
    return listeLaden();
  }
  const war = JSON.parse(zustand.anfang),
    aktuell = war.veroeffentlicht && war.veroeffentlicht.revision === war.revision;
  standSetzen(zustand.anfang);
  zustand.zurueck = [];
  if (!(await selbst.jetzt())) return;
  // War der alte Stand veröffentlicht, ist er es weiterhin
  if (aktuell)
    await selbst.exklusiv(async () => {
      zustand.d.veroeffentlicht = { ...war.veroeffentlicht, revision: zustand.d.revision + 1 };
      await speichern(zustand.d);
      inListe(zustand.d);
    });
  zustand.seitAnfang = false;
  zustand.anfang = stand();
  knoepfe();
  standZeigen();
}

/* ---------- PDF ---------- */
export async function pdfZeigen() {
  const f = fehlt(zustand.d);
  if (f) throw new Error(f);
  let pdf;
  melde('PDF wird erstellt …');
  $('b-pdf').disabled = true;
  try {
    if (!(await selbst.jetzt())) throw new Error($('sicher').textContent);
    pdf = await pdfErstellen(zustand.d);
  } finally {
    $('b-pdf').disabled = false;
  }
  melde('');
  pdfVorschau(pdf, zustand.d.titel, dateiName(zustand.d) + '.pdf');
}
const ABLAGE = 'Einsatzinformationen';
export async function veroeffentlichen() {
  if (!zustand.ziel)
    throw new Error('Bitte zuerst unter «Einstellungen», «Speicherort» den Veröffentlichungsordner wählen.');
  const f = fehlt(zustand.d);
  if (f) throw new Error(f);
  pubLaeuft($('b-pub'), true);
  melde('Wird veröffentlicht …');
  try {
    // Auch ohne Änderung einmal speichern: Danach steht die Nummer fest
    if (!zustand.d.nr) angefasst();
    if (!(await selbst.jetzt())) throw new Error($('sicher').textContent);
    const d = zustand.d,
      name = dateiName(d) + '.pdf';
    await selbst.exklusiv(async () => {
      const rev = d.revision,
        b = await pdfErstellen(d),
        o = unterordner(zustand.ziel, ABLAGE),
        alt = d.veroeffentlicht;
      if (zustand.geaendert || d.revision !== rev)
        throw new Error(
          'Die Angaben haben sich während des Veröffentlichens geändert. Bitte nochmals veröffentlichen.'
        );
      await legeAb(o, name, b);
      if (alt?.datei && alt.datei !== name && imZiel(alt, zustand))
        await o.removeEntry(alt.datei).catch(e => {
          if (e.name !== 'NotFoundError') throw e;
        });
      d.veroeffentlicht = {
        datum: heute(),
        zeit: new Date().toISOString(),
        datei: name,
        ziel: zielMarke(zustand),
        revision: (d.revision || 0) + 1
      };
      await speichern(d);
      inListe(d);
    });
    zustand.istNeu = zustand.seitAnfang = false;
    zustand.anfang = stand();
    knoepfe();
    standZeigen();
    parent.Huelle?.standNeu();
    melde(`Veröffentlicht in ${ABLAGE} / ${name}`);
  } finally {
    pubLaeuft($('b-pub'), false);
  }
}

/* ---------- Verbindung zur Hülle ---------- */
const eintrag = d => ({
  nr: d.id,
  titel: d.nr || 'Neu',
  name: d.titel || 'Ohne Titel',
  adresse: [d.ort, zeitraum(d)].filter(Boolean).join(', '),
  stand: infoStand(d),
  standName: [...new Set([LAGEN[lage(d)], STAND[infoStand(d)]])].join(', ')
});
const laufend = () => zustand.infos.filter(d => lage(d) !== 'vorbei');
export const Werkzeug = (window.Werkzeug = {
  art: 'einsatzinfo',
  async laden() {
    await this.einstellungenNeu();
    await ebenenLaden();
    zeige('liste');
    await listeLaden();
  },
  async einstellungenNeu() {
    const s = await auftrag('stand');
    zustand.wurzel = Ablage.wurzel('arbeit', s.orte.arbeit.name);
    zustand.ziel = s.orte.ziel ? Ablage.wurzel('ziel', s.orte.ziel.name) : null;
    await einstellungenLesen();
    zustand.listeAlt = true;
  },
  async frisch() {
    if (!zustand.listeAlt || zustand.d) return;
    await listeLaden();
    karteNeu();
  },
  async fremdGeaendert() {
    await ebenenLaden();
    if (zustand.d) male();
  },
  gross: () => !$('v-edit').hidden || !$('v-karte').hidden,
  // Für das Online-Paket: nur Veröffentlichtes, das nicht vorbei ist
  async paket() {
    if (!zustand.d) await listeLaden();
    const l = [],
      weg = [];
    for (const d of laufend()) {
      const v = d.veroeffentlicht;
      if (!v?.datei || !imZiel(v, zustand))
        weg.push({ nr: d.nr || 'Neu', name: d.titel || 'Ohne Titel', grund: 'noch nicht veröffentlicht' });
      else
        l.push(
          onlineEintrag(d, nachWgs84, async () =>
            (await (await zustand.ziel.getDirectoryHandle(ABLAGE)).getFileHandle(v.datei)).getFile()
          )
        );
    }
    return { l, weg };
  },
  ungespeichert: () => !!zustand.d && zustand.geaendert,
  // Jemand anderes hat diese Datei geändert, bevor die eigene Fassung hochgeladen war. Ist sie hier offen, fragt das nächste Speichern.
  inzwischenGeaendert(name) {
    const d = zustand.d;
    if (!d || datei(d) !== name) return false;
    d.revision = -1;
    zustand.geaendert = true;
    return true;
  },
  sichern: () => selbst.jetzt(),
  grund: () => $('sicher').textContent,
  zeigeWerkzeug() {
    if (imEdit()) {
      groesseLesen();
      ansicht();
    } else liste();
  },
  async zurListe() {
    this.zeigeWerkzeug();
    return verlassen();
  },
  async suche(text) {
    if (await this.zurListe()) filter.nur({ text });
  },
  async filter(text) {
    if (await this.zurListe()) filter.nur({ farbe: Object.keys(STAND).find(f => STAND[f] === text) });
  },
  async farbe(f) {
    return this.filter(STAND[f]);
  },
  async neu() {
    if (await this.zurListe()) neueInfo();
  },
  async oeffneNr(id) {
    if (!(await this.zurListe())) return;
    const d = zustand.infos.find(d => d.id === id);
    if (d) oeffne(d);
  },
  // Was vorbei ist, muss niemand mehr veröffentlichen
  offenePunkte: () =>
    laufend()
      .filter(d => infoStand(d) !== 'gruen')
      .map(d => ({
        ...eintrag(d),
        punkte: [
          {
            art: 'stand',
            kurz: infoStand(d) === 'rot' ? 'Noch nicht veröffentlicht' : 'Änderungen nicht veröffentlicht'
          }
        ]
      })),
  termine: () =>
    zustand.infos
      .filter(d => d.ab && d.bis)
      .map(d => ({
        datum: d.ab.slice(0, 10),
        bis: d.bis.slice(0, 10),
        art: 'sperrung',
        titel: d.nr || 'Neu',
        name: d.titel || 'Ohne Titel',
        nr: d.id,
        text: d.titel || ARTEN[d.art],
        wer: `${DURCHFAHRT[d.durchfahrt].name}, ${zeitraum(d)}`
      })),
  finde(text) {
    const w = text.toLowerCase().split(/\s+/).filter(Boolean);
    return sortiert(zustand.infos)
      .filter(d => {
        const s = [d.nr, d.titel, d.ort, d.grund].join(' ').toLowerCase();
        return w.every(x => s.includes(x));
      })
      .map(eintrag);
  },
  stand() {
    const l = laufend(),
      farben = Object.fromEntries(Object.keys(STAND).map(f => [f, l.filter(d => infoStand(d) === f).length]));
    return {
      name: 'Einsatzinformationen',
      einzeln: 'Einsatzinformation',
      neu: 'Neue Einsatzinformation',
      rot: 'noch nicht veröffentlicht',
      anzahl: l.length,
      farben,
      doppelt: 0,
      offen: ['gelb', 'rot'].filter(f => farben[f]).map(f => ({ text: STAND[f], n: farben[f] })),
      zuletzt: [...zustand.infos]
        .sort((a, b) => (b.t || '').localeCompare(a.t || ''))
        .slice(0, 6)
        .map(d => ({ ...eintrag(d), am: d.t || '', zeit: datumCH(d.t), von: d.von || '' }))
    };
  }
});
export function einrichten() {
  filterStart();
  parent.Huelle?.bereit(Werkzeug);
}
