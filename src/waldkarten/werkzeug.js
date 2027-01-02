/* ---------- Automatisch speichern (gemeinsam/autospeichern.js) ---------- */
import { imZiel, zielMarke } from '../gemeinsam/ziel.js';
import { einzeln } from '../gemeinsam/einzeln.js';
import { Ablage } from '../gemeinsam/ablage.js';
import { markeOnline } from '../teile/ortsmarke.js';
import { Autospeichern } from '../gemeinsam/autospeichern.js';
import { ebenenLaden } from '../teile/ebenen/grund.js';
import { SCHWEIZ } from '../teile/organisation.js';
import { angefasst, ansicht, groesseLesen, knoepfe, oeffne, stand, standSetzen } from './bearbeiten.js';
import {
  STAND,
  einstellungenLesen,
  freierName,
  fremd,
  gelLaden,
  gelSpeichern,
  filter,
  filterStart,
  hydrantenLesen,
  kDatei,
  karteSpeichern,
  liste,
  listeLaden,
  onlineSetzen,
  planStand,
  skizzeEntfernen,
  skizzeLaden,
  skizzeWaehlen,
  skizzeZeigen,
  wkOrdner
} from './bestand.js';
import { FORMATE, pdfErstellen, pdfName } from './druck.js';
import { eigenschaften } from './eigenschaften.js';
import { kartenbild, kartenstand } from './einfuegen.js';
import { $, auftrag, datumCH, frage, heute, lauf, lies, melde, neueId, legeAb, unterordner } from './grund.js';
import { KAT_VORGABE, katListe, katMalen, katSichern, katZeigen } from './kategorien.js';
import { vorschauAn, vorschauZeigen } from './vorschau.js';
import { da, jetzt } from './wege.js';
import { male, wegFertig } from './zeichenflaeche.js';
import { zustand } from './zustand.js';
import { pubAktuell, pubLaeuft } from '../gemeinsam/pubknopf.js';

const uhrzeit = () => new Date().toLocaleTimeString('de-CH', { hour: '2-digit', minute: '2-digit' });
export function standZeigen() {
  if (!zustand.k) return;
  const v = zustand.k.veroeffentlicht,
    neu = zustand.geaendert || planStand(zustand.k) !== 'gruen';
  pubAktuell($('b-pub'), !neu && imZiel(v, zustand));
  $('stand').textContent = !v
    ? 'Noch nicht veröffentlicht.'
    : neu
      ? `Seit dem Veröffentlichen am ${datumCH(v.datum)} geändert.`
      : `Veröffentlicht am ${datumCH(v.datum)}.`;
  $('b-verwerfen').hidden = !zustand.seitAnfang;
  $('b-verwerfen').textContent = zustand.istNeu ? 'Neue Karte verwerfen' : 'Änderungen verwerfen';
}
export const selbst = Autospeichern({
  offen: () => !!zustand.k && zustand.geaendert,
  mitten: () => !!zustand.zug || !!zustand.neuerWeg?.length,
  sichern,
  zeigen(art, text) {
    if (!zustand.k) return;
    $('sicher').textContent = {
      offen: 'Wird gleich gespeichert …',
      speichert: 'Wird gespeichert …',
      gut: `Gespeichert um ${uhrzeit()}`,
      wartet: text,
      halt: 'Nicht gespeichert, weil jemand anderes die Karte geändert hat',
      fehler: 'Nicht gespeichert, neuer Versuch folgt: ' + text
    }[art];
    $('sicher').classList.toggle('fehler', ['halt', 'fehler'].includes(art));
    if (art === 'gut') standZeigen();
  }
});
async function sichern() {
  zustand.geaendert = false;
  let gut = false;
  try {
    await gelSpeichern();
    const t = await lies(await wkOrdner(), kDatei(zustand.k)),
      dort = t ? JSON.parse(t) : null;
    if (dort && (dort.revision || 0) !== (zustand.k.revision || 0)) {
      if (
        !(await frage(
          `${dort.von || 'Jemand'} hat Ausschnitt oder Darstellung dieser Karte inzwischen geändert. Mit deiner Fassung überschreiben? Wege und Zeichen sind schon gespeichert.`,
          'Überschreiben'
        ))
      )
        return false;
      zustand.k.revision = dort.revision;
    }
    await karteSpeichern(zustand.k);
    const i = zustand.karten.findIndex(o => o.id === zustand.k.id),
      n = structuredClone(zustand.k);
    i < 0 ? zustand.karten.push(n) : (zustand.karten[i] = n);
    return (gut = true);
  } finally {
    if (!gut) zustand.geaendert = true;
  }
}
export async function onlineWahl(an) {
  const k = zustand.k;
  try {
    if (!(await selbst.jetzt())) throw new Error($('sicher').textContent);
    await selbst.exklusiv(async () => {
      const { online, revision, veroeffentlicht } = await onlineSetzen(k.id, an);
      k.online = online;
      // Hat jemand anderes die Karte inzwischen geändert, fragt das nächste Speichern
      if (revision === (k.revision || 0) + 1) Object.assign(k, { revision, veroeffentlicht });
    });
  } finally {
    if (zustand.k) eigenschaften();
    standZeigen();
  }
}
// Mit art beginnt eine Befahrbarkeitskarte: gleiche Wege und Zeichen, ohne Raster
export function neueKarte(art, mitte) {
  const g = zustand.einst.gebiet || SCHWEIZ;
  oeffne(
    {
      id: neueId(),
      name: freierName('Neue Karte'),
      titel: art || 'Waldbrandkarte',
      massstab: 5000,
      format: 'A3',
      mitte: mitte || zustand.karten[0]?.mitte || [Math.round((g[0] + g[2]) / 2), Math.round((g[1] + g[3]) / 2)],
      basis: 'hell',
      raster: art ? 0 : 100
    },
    true
  );
  angefasst();
  eigenschaften();
  $('eigen').querySelector('input').select();
}
function karteZu() {
  selbst.stopp();
  zustand.geaendert = false;
  zustand.karte?.remove();
  zustand.karte = null;
  zustand.k = null;
  zustand.wahl = zustand.ueber = null;
}
export const karteVerlassen = einzeln(async () => {
  if (!zustand.k) return true;
  if (zustand.neuerWeg?.length > 1) wegFertig();
  zustand.neuerWeg = null;
  if (!(await selbst.jetzt()) && !(await frage(`${$('sicher').textContent}. Diese Änderungen verwerfen?`, 'Verwerfen')))
    return false;
  if (vorschauAn) await vorschauZeigen(false);
  karteZu();
  await gelLaden();
  zeige('liste');
  await listeLaden();
  return true;
});
// Zurück zum Stand beim Öffnen. Was andere inzwischen eingetragen haben, bleibt.
export async function aenderungenVerwerfen() {
  if (
    !(await frage(
      zustand.istNeu
        ? 'Die neue Karte mit allem, was du seither eingezeichnet hast, löschen?'
        : 'Alle Änderungen seit dem Öffnen oder seit dem letzten Veröffentlichen verwerfen? Das gilt auch für Wege und Zeichen.',
      'Verwerfen'
    ))
  )
    return;
  const v = zustand.k.veroeffentlicht,
    war = zustand.anfangGruen && ![...fremd.values()].some(o => (o.t || '') > v.zeit);
  zustand.neuerWeg = null;
  standSetzen(zustand.anfang);
  zustand.zurueck = [];
  zustand.vor = [];
  if (zustand.istNeu) {
    await selbst.exklusiv(async () => {
      await gelSpeichern();
      const d = await wkOrdner();
      if (await lies(d, kDatei(zustand.k))) await d.removeEntry(kDatei(zustand.k));
      zustand.geaendert = false;
    });
    if (vorschauAn) await vorschauZeigen(false);
    karteZu();
    await gelLaden();
    zeige('liste');
    await listeLaden();
    return melde('Die neue Karte ist gelöscht.');
  }
  if (!(await selbst.jetzt())) return;
  // War der alte Stand veröffentlicht, ist er es weiterhin
  if (war)
    await selbst.exklusiv(async () => {
      zustand.k.veroeffentlicht = { ...v, revision: zustand.k.revision + 1, zeit: jetzt() };
      await karteSpeichern(zustand.k);
      zustand.karten[zustand.karten.findIndex(o => o.id === zustand.k.id)] = structuredClone(zustand.k);
    });
  zustand.seitAnfang = false;
  zustand.anfang = stand();
  knoepfe();
  standZeigen();
  melde('Die Änderungen sind verworfen.');
}
export async function veroeffentlichen() {
  if (!zustand.ziel)
    throw new Error('Bitte zuerst unter «Einstellungen», «Speicherort» den Veröffentlichungsordner wählen.');
  if (!zustand.k.name.trim()) throw new Error('Bitte zuerst einen Namen für die Karte eintragen.');
  const name = pdfName(zustand.k),
    gleich = zustand.karten.find(o => o.id !== zustand.k.id && pdfName(o) === name);
  if (gleich)
    throw new Error(
      `Eine andere Karte heisst schon «${gleich.name}». Bitte einen eigenen Namen eintragen, sonst überschreibt das PDF das andere.`
    );
  if (!(await selbst.jetzt())) throw new Error($('sicher').textContent);
  pubLaeuft($('b-pub'), true);
  melde('Wird veröffentlicht, das dauert einen Moment …');
  try {
    await selbst.exklusiv(async () => {
      const zeit = jetzt(),
        rev = zustand.k.revision,
        d = await pdfErstellen(zustand.k),
        ordner = unterordner(zustand.ziel, 'Waldbrandkarten'),
        alt = zustand.k.veroeffentlicht;
      if (zustand.geaendert || zustand.k.revision !== rev)
        throw new Error('Die Karte hat sich während des Veröffentlichens geändert. Bitte nochmals veröffentlichen.');
      await legeAb(ordner, name, d);
      // Unter dem früheren Namen soll kein altes PDF liegen bleiben
      if (
        alt?.datei &&
        alt.datei !== name &&
        imZiel(alt, zustand) &&
        !zustand.karten.some(o => o.id !== zustand.k.id && pdfName(o) === alt.datei)
      )
        await ordner.removeEntry(alt.datei).catch(e => {
          if (e.name !== 'NotFoundError') throw e;
        });
      zustand.k.veroeffentlicht = {
        datum: heute(),
        zeit,
        datei: name,
        ziel: zielMarke(zustand),
        raster: zustand.k.raster || 0,
        revision: (zustand.k.revision || 0) + 1
      };
      await karteSpeichern(zustand.k);
      zustand.karten[zustand.karten.findIndex(o => o.id === zustand.k.id)] = structuredClone(zustand.k);
    });
    zustand.istNeu = zustand.seitAnfang = false;
    zustand.anfangGruen = true;
    zustand.anfang = stand();
    knoepfe();
    standZeigen();
    melde(`Veröffentlicht in Waldbrandkarten / ${name}`);
  } finally {
    pubLaeuft($('b-pub'), false);
  }
}

/* ---------- Verbindung zur Hülle (Startseite, Einstellungen) ---------- */
let ansichtVorher = 'liste';
export function zeige(v) {
  for (const x of ['liste', 'edit', 'einst']) $('v-' + x).hidden = x !== v;
  if (parent.Huelle?.seite === 'waldkarten') parent.Huelle.schmal(v === 'edit');
}
// Die offene Karte ist gespeichert auch in der Liste, darum nur ohne offene Karte neu lesen
async function frischLesen() {
  if (zustand.k) return selbst.jetzt();
  await gelLaden();
  await listeLaden();
}
export const Werkzeug = (window.Werkzeug = {
  art: 'waldkarten',
  async laden() {
    const s = await auftrag('stand');
    zustand.wurzel = Ablage.wurzel('arbeit', s.orte.arbeit.name);
    zustand.ziel = s.orte.ziel ? Ablage.wurzel('ziel', s.orte.ziel.name) : null;
    await einstellungenLesen();
    await ebenenLaden();
    await hydrantenLesen();
    await skizzeLaden();
    await gelLaden();
    zeige('liste');
    await listeLaden();
  },
  async einstellungenNeu() {
    const s = await auftrag('stand');
    zustand.ziel = s.orte.ziel ? Ablage.wurzel('ziel', s.orte.ziel.name) : null;
    await einstellungenLesen();
    if (zustand.k) {
      eigenschaften();
      male();
    } else liste();
  },
  async frisch() {
    if (zustand.listeAlt && !zustand.k) {
      await gelLaden();
      await listeLaden();
    }
  },
  // Hydranten oder Ebenen haben sich geändert
  async fremdGeaendert() {
    await hydrantenLesen();
    await ebenenLaden();
    if (zustand.k) {
      eigenschaften();
      male();
    }
  },
  gross: () => !$('v-edit').hidden,
  // Für das Online-Paket
  async paket() {
    await frischLesen();
    const l = [],
      weg = [];
    for (const o of zustand.karten) {
      if (o.online === false) continue;
      const v = o.veroeffentlicht;
      if (!v?.datei || !imZiel(v, zustand)) {
        weg.push({ nr: 'Waldbrand', name: o.name, grund: 'noch nicht veröffentlicht' });
        continue;
      }
      l.push({
        gruppe: 'Waldbrandkarten',
        schluessel: o.id,
        datum: v.datum,
        fassung: v.zeit,
        nr: 'Waldbrand',
        name: o.name,
        adresse: `1:${o.massstab}`,
        ort: 'Waldbrandkarten',
        ...markeOnline(o.marke, o.mitte, 'karte'),
        raster: v.raster ?? (o.raster || 0),
        blatt: async () => null,
        pdf: [
          {
            name: 'Waldbrandkarte',
            art: 'wald',
            hole: async () =>
              (await (await zustand.ziel.getDirectoryHandle('Waldbrandkarten')).getFileHandle(v.datei)).getFile()
          }
        ],
        hinweis: planStand(o) === 'gruen' ? '' : `Die Karte wird überarbeitet. Das PDF ist vom ${datumCH(v.datum)}.`
      });
    }
    return { l, weg };
  },
  // Für das Einsatzkonzept: Karten zur Auswahl, eine Karte als Bild (einfuegen.js)
  async zumEinfuegen() {
    await frischLesen();
    return zustand.karten.map(k => ({
      id: k.id,
      titel: k.titel || 'Waldbrandkarte',
      name: k.name,
      raster: k.raster || 0
    }));
  },
  kartenbild,
  async kartenstand(id) {
    await frischLesen();
    return kartenstand(id);
  },
  ungespeichert: () => !!zustand.k && zustand.geaendert,
  // Jemand anderes hat diese Datei geändert, bevor die eigene Fassung hochgeladen war. Ist sie hier offen, fragt das nächste Speichern.
  inzwischenGeaendert(name) {
    const d = zustand.k;
    if (!d || kDatei(d) !== name) return false;
    d.revision = -1;
    zustand.geaendert = true;
    return true;
  },
  sichern: () => selbst.jetzt(),
  grund: () => $('sicher').textContent,
  zeigeWerkzeug() {
    if (zustand.k && zustand.geaendert) selbst.jetzt();
    if (!$('v-einst').hidden) zeige(ansichtVorher);
    if (zustand.k) {
      groesseLesen();
      ansicht();
    } else liste();
  },
  zeigeEinstellung() {
    if ($('v-einst').hidden) ansichtVorher = zustand.k ? 'edit' : 'liste';
    skizzeZeigen();
    katZeigen();
    zeige('einst');
  },
  async zurListe() {
    this.zeigeWerkzeug();
    return karteVerlassen();
  },
  async suche(text) {
    if (!(await this.zurListe())) return;
    filter.nur({ text });
  },
  async filter(text) {
    if (!(await this.zurListe())) return;
    filter.nur({ farbe: Object.keys(STAND).find(f => STAND[f] === text) });
  },
  async farbe(f) {
    return this.filter(STAND[f]);
  },
  async neu(art, mitte) {
    if (await this.zurListe()) neueKarte(art, mitte);
  },
  async oeffneNr(id) {
    if (!(await this.zurListe())) return;
    const o = zustand.karten.find(o => o.id === id);
    if (o) oeffne(o);
  },
  offenePunkte: () =>
    zustand.karten
      .filter(k => planStand(k) !== 'gruen')
      .map(k => ({
        ...eintragFuer(k),
        punkte: [
          {
            art: 'stand',
            kurz: planStand(k) === 'rot' ? 'Noch nicht veröffentlicht' : 'Änderungen nicht veröffentlicht'
          }
        ]
      })),
  finde(text) {
    const w = text.toLowerCase().split(/\s+/).filter(Boolean);
    return zustand.karten
      .filter(k => {
        const s = `${k.titel || ''} ${k.name}`.toLowerCase();
        return w.every(x => s.includes(x));
      })
      .map(eintragFuer);
  },
  stand() {
    const n = f => zustand.karten.filter(k => planStand(k) === f).length,
      farben = Object.fromEntries(Object.keys(STAND).map(f => [f, n(f)]));
    return {
      name: 'Waldbrandkarten',
      einzeln: 'Waldbrandkarte',
      neu: 'Neue Waldbrandkarte',
      rot: 'noch nicht veröffentlicht',
      anzahl: zustand.karten.length,
      farben,
      doppelt: 0,
      offen: ['gelb', 'rot'].filter(f => farben[f]).map(f => ({ text: STAND[f], n: farben[f] })),
      zuletzt: [...zustand.karten]
        .sort((a, b) => (b.t || '').localeCompare(a.t || ''))
        .slice(0, 6)
        .map(k => ({ ...eintragFuer(k), am: k.t || '', zeit: datumCH(k.t), von: k.von || '' }))
    };
  }
});
const eintragFuer = k => ({
  nr: k.id,
  titel: 'Waldbrand',
  name: k.name,
  adresse: `1:${k.massstab}, ${FORMATE[k.format].name}`,
  stand: planStand(k),
  standName: STAND[planStand(k)]
});

export function einrichten() {
  filterStart();

  $('b-kat').onclick = () => {
    katListe.push({ id: neueId(), name: '', f: '#7b3fa0', art: 'voll', w: 2.83 });
    katMalen();
    $('kat').lastChild.querySelector('input').focus();
  };

  $('b-katok').onclick = lauf(() => katSichern(katListe));

  $('b-katvor').onclick = lauf(async () => {
    const weg = da(zustand.gel.abschnitte).filter(s => s.k && !KAT_VORGABE.some(q => q.id === s.k)).length;
    if (
      await frage(
        'Wieder die fünf Kategorien von Plan118 nehmen?' +
          (weg ? ` ${weg} Wegabschnitte gelten danach als nicht beurteilt.` : ''),
        'Vorgabe nehmen'
      )
    )
      await katSichern(structuredClone(KAT_VORGABE));
  });

  $('b-bild').onclick = lauf(skizzeWaehlen);

  $('b-bildweg').onclick = lauf(skizzeEntfernen);

  parent.Huelle?.bereit(Werkzeug);
}
