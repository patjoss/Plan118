/* ---------- Automatisch speichern (gemeinsam/autospeichern.js) ---------- */
import { imZiel } from '../gemeinsam/ziel.js';
import { einzeln } from '../gemeinsam/einzeln.js';
import { epZum, funkVorlage, neuDialog, neuerFunk, planAusEp } from './abschnitte.js';
import { eigenschaften } from './eigenschaften.js';
import { schlauchLaenge } from './geometrie.js';
import { $, datumCH, el, frage, isoTag, lauf, melde } from './grund.js';
import { nrFreigeben } from './nummern.js';
import { oeffne } from './plan.js';
import {
  auftrag,
  dateiname,
  einstellungenLesen,
  hydrantenLesen,
  lies,
  listeLaden,
  ordnerLaden,
  pdfHolen,
  plaene,
  planOrdner,
  pruefenBis,
  schreibe,
  zeige
} from './planliste.js';
import {
  FILTER,
  falte,
  filterWahl,
  filterWeg,
  liste,
  listeGeaendert,
  positionZurueck,
  pruefHinweise,
  suchIndex
} from './plansuche.js';
import { speichern } from './speichern.js';
import { STAND, planOrt, planStand, ukAus, ukEinpassen, ukZeigen } from './uebersichtskarte.js';
import { ansichtSetzen } from './zeichenflaeche/ansicht.js';
import { schreibt, textFertig } from './zeichenflaeche/einsetzen.js';
import { male } from './zeichenflaeche/schirm.js';
import { zustand } from './zustand.js';
import { Ablage } from '../gemeinsam/ablage.js';
import { Autospeichern } from '../gemeinsam/autospeichern.js';
import { Nummern } from '../gemeinsam/nummern.js';
import { ebenenLaden } from '../teile/ebenen/grund.js';
import { fpNr } from '../teile/organisation.js';
import { pubAktuell } from '../gemeinsam/pubknopf.js';

export const uhrzeit = () => new Date().toLocaleTimeString('de-CH', { hour: '2-digit', minute: '2-digit' });
export function sicherStand(t, fehler) {
  $('sicher').textContent = t;
  $('sicher').classList.toggle('fehler', !!fehler);
}
export function dirty() {
  zustand.geaendert = zustand.seitAnfang = true;
  standZeigen();
  selbst.angestossen();
}
export function standZeigen() {
  const v = zustand.doc.veroeffentlicht,
    neu = v?.revision !== zustand.doc.revision || zustand.geaendert;
  pubAktuell($('b-pub'), !neu && imZiel(v, zustand) && !zustand.pdfFehlt);
  $('stand').textContent =
    (zustand.doc.freigabe ? `Freigegeben von ${zustand.doc.freigabe.von}. ` : 'Noch nicht freigegeben. ') +
    (!v
      ? 'Noch nicht veröffentlicht.'
      : neu
        ? `Seit dem Veröffentlichen am ${datumCH(v.datum)} geändert.`
        : zustand.pdfFehlt
          ? 'Das PDF fehlt im Veröffentlichungsordner. Bitte nochmals veröffentlichen.'
          : `Veröffentlicht am ${datumCH(v.datum)}.`);
  $('b-verwerfen').hidden = !zustand.seitAnfang;
  $('b-verwerfen').textContent = zustand.anfang ? 'Änderungen verwerfen' : 'Neuen Plan verwerfen';
}
// Jemand kann das PDF gelöscht haben. Dann bleibt «Veröffentlichen» offen, auch wenn am Plan nichts geändert ist.
export async function pdfSuchen() {
  const p = zustand.doc;
  if (!imZiel(p.veroeffentlicht, zustand)) return;
  const da = await pdfHolen(p);
  if (zustand.doc !== p || da) return;
  zustand.pdfFehlt = true;
  standZeigen();
}
export const selbst = Autospeichern({
  offen: () => !!zustand.doc && zustand.geaendert,
  mitten: () => (!!zustand.zug && zustand.zug.art !== 'zeichnen') || !!schreibt,
  sichern: speichern,
  zeigen(art, text) {
    if (!zustand.doc) return;
    sicherStand(
      {
        offen: 'Wird gleich gespeichert …',
        speichert: 'Wird gespeichert …',
        gut: `Gespeichert um ${uhrzeit()}`,
        wartet: text,
        halt: 'Nicht gespeichert, weil jemand anderes den Plan geändert hat',
        fehler: 'Nicht gespeichert, neuer Versuch folgt: ' + text
      }[art],
      ['halt', 'fehler'].includes(art)
    );
    if (art === 'gut') standZeigen();
  }
});
export const planVerlassen = einzeln(async () => {
  if (!zustand.doc) return true;
  textFertig();
  // Bis die Liste da ist, nimmt der Plan keine Eingaben mehr an. Sie gingen bei trägem Speicher sonst verloren.
  $('v-edit').inert = true;
  try {
    if (
      !(await selbst.jetzt()) &&
      !(await frage(`${$('sicher').textContent}. Diese Änderungen verwerfen?`, 'Verwerfen'))
    )
      return false;
    planZu();
    await listeLaden();
    zeige('liste');
    ukZeigen();
    positionZurueck();
    return true;
  } finally {
    $('v-edit').inert = false;
  }
});
function planZu() {
  selbst.stopp();
  zustand.geaendert = false;
  zustand.karte?.remove();
  zustand.karte = null;
  zustand.doc = null;
}
// Zurück zum Stand beim Öffnen. Ein neuer Plan verschwindet ganz.
export async function aenderungenVerwerfen() {
  if (
    !(await frage(
      zustand.anfang
        ? 'Alle Änderungen seit dem Öffnen oder seit dem letzten Veröffentlichen verwerfen?'
        : 'Den neuen Plan mit allem, was eingezeichnet ist, löschen?',
      'Verwerfen'
    ))
  )
    return;
  await selbst.exklusiv(async () => {
    const dir = await planOrdner(),
      da = zustand.istNeu ? null : JSON.parse((await lies(dir, dateiname(zustand.doc.nr))) || 'null');
    if (da && da.revision !== zustand.doc.revision)
      throw new Error(
        `${da.bearbeitetVon || 'Jemand'} hat diesen Plan inzwischen geändert. Bitte zuerst zurück zur Liste.`
      );
    if (zustand.anfang) {
      const p = { ...structuredClone(zustand.anfang), revision: zustand.doc.revision };
      // War der alte Stand veröffentlicht, ist er es weiterhin
      if (da && da.revision !== zustand.anfang.revision) {
        p.revision++;
        if (zustand.anfang.veroeffentlicht?.revision === zustand.anfang.revision)
          p.veroeffentlicht.revision = p.revision;
        await schreibe(dir, dateiname(p.nr), JSON.stringify(p));
      }
      zustand.geaendert = false;
      zustand.listeAlt = true;
      zustand.karte?.remove();
      zustand.karte = null;
      oeffne(p, false);
      melde('Die Änderungen sind verworfen.');
      return;
    }
    if (da) await dir.removeEntry(dateiname(zustand.doc.nr));
    await nrFreigeben(zustand.doc.nr, zustand.doc.uid);
    planZu();
    await listeLaden();
    zeige('liste');
    ukZeigen();
    positionZurueck();
    melde('Der neue Plan ist gelöscht.');
  });
}

/* ---------- Einstellungen dieses Werkzeugs ---------- */
let eFunk = [];
function eFunkZeigen() {
  $('e-funk').replaceChildren(
    ...eFunk.map((z, i) =>
      el(
        'div',
        { className: 'funkz' },
        el('input', {
          value: z[0],
          placeholder: 'z. B. Feuerwehr, Polizei, Sanität',
          ariaLabel: 'Organisation oder Aufgabe',
          oninput(e) {
            z[0] = e.target.value;
          }
        }),
        el('input', {
          value: z[1],
          placeholder: 'Kanal',
          ariaLabel: 'Kanal',
          oninput(e) {
            z[1] = e.target.value;
          }
        }),
        el(
          'button',
          {
            type: 'button',
            ariaLabel: 'Zeile entfernen',
            onclick() {
              eFunk.splice(i, 1);
              eFunkZeigen();
            }
          },
          '×'
        )
      )
    )
  );
}

/* ---------- Verbindung zur Hülle (Startseite, Einstellungen) ---------- */
let ansichtVorher = 'liste';
export const Werkzeug = (window.Werkzeug = {
  art: 'feuerwehrplan',
  async laden() {
    const s = await auftrag('stand');
    zustand.wurzel = Ablage.wurzel('arbeit', s.orte.arbeit.name);
    zustand.ziel = s.orte.ziel ? Ablage.wurzel('ziel', s.orte.ziel.name) : null;
    await ordnerLaden();
    zeige('liste');
  },
  async einstellungenNeu() {
    const s = await auftrag('stand');
    zustand.ziel = s.orte.ziel ? Ablage.wurzel('ziel', s.orte.ziel.name) : null;
    await einstellungenLesen();
    if (!zustand.doc) await listeLaden();
    else eigenschaften();
  },
  async frisch() {
    if (zustand.listeAlt) await listeLaden();
  },
  // Hydranten, Ebenen oder ein Einsatzplan haben sich geändert
  async fremdGeaendert() {
    zustand.listeAlt = true;
    hydrantenLesen(await lies(zustand.wurzel, 'hydranten.json'));
    await ebenenLaden();
    if (zustand.doc) {
      eigenschaften();
      male();
    }
  },
  gross: () => !$('v-edit').hidden, // die Leiste links ist beim Zeichnen schmal, damit der Plan mehr Platz hat
  ungespeichert: () => !!zustand.doc && zustand.geaendert,
  // Jemand anderes hat diese Datei geändert, bevor die eigene Fassung hochgeladen war. Ist sie hier offen, fragt das nächste Speichern.
  inzwischenGeaendert(name) {
    const d = zustand.doc;
    if (!d || dateiname(d.nr) !== name) return false;
    d.revision = -1;
    zustand.geaendert = true;
    return true;
  },
  sichern: () => selbst.jetzt(),
  grund: () => $('sicher').textContent,
  zeigeWerkzeug() {
    if (zustand.doc && zustand.geaendert) selbst.jetzt();
    if (!$('v-einst').hidden) zeige(ansichtVorher);
    if (!$('v-liste').hidden) {
      liste();
      ukZeigen();
      if (!this.gezeigt) {
        this.gezeigt = true;
        ukEinpassen();
      }
    } else if (zustand.doc) {
      ansichtSetzen(zustand.S, zustand.VX, zustand.VY);
      male();
    }
  },
  zeigeEinstellung() {
    if ($('v-einst').hidden) ansichtVorher = $('v-edit').hidden ? 'liste' : 'edit';
    $('e-schlauch').value = schlauchLaenge();
    eFunk = structuredClone(funkVorlage());
    eFunkZeigen();
    zeige('einst');
  },
  async zurListe() {
    this.zeigeWerkzeug();
    return planVerlassen();
  },
  async suche(text) {
    if (!(await this.zurListe())) return;
    filterWeg();
    $('suche').value = text;
    listeGeaendert();
  },
  async filter(offen) {
    if (!(await this.zurListe())) return;
    filterWeg();
    filterWahl.offen = offen;
    listeGeaendert();
  },
  async farbe(f) {
    if (!(await this.zurListe())) return;
    filterWeg();
    if (f !== 'alle') for (const k in STAND) if (k !== f) ukAus.add(k);
    listeGeaendert();
  },
  async neu() {
    if (await this.zurListe()) await neuDialog(false);
  },
  // Vom Einsatzplan aus: den Feuerwehrplan mit derselben Nummer öffnen oder gleich anlegen
  async zuEinsatzplan(nr) {
    if (!(await this.zurListe())) return;
    await listeLaden();
    const p = plaene.find(p => p.nr === nr);
    if (p) return oeffne(structuredClone(p), false);
    const ep = await epZum(nr);
    if (!ep) throw new Error('Der Einsatzplan ist noch nicht gespeichert.');
    await planAusEp(ep, neuerFunk());
  },
  // Für das Online-Paket: Der Feuerwehrplan steht dort beim Einsatzplan mit derselben Nummer
  async paket() {
    await listeLaden();
    const l = [],
      weg = [];
    for (const p of plaene) {
      const v = p.veroeffentlicht;
      if (!imZiel(v, zustand)) {
        weg.push({ nr: fpNr(p.nr), name: p.name, grund: 'noch nicht veröffentlicht' });
        continue;
      }
      l.push({
        gruppe: 'Feuerwehrpläne',
        datum: v.datum,
        fassung: `${v.datum} ${v.revision}`,
        schluessel: Nummern.schluessel(p.nr),
        datei: v.datei,
        nr: fpNr(p.nr),
        name: p.name,
        adresse: p.strasse || '',
        ort: p.ort || '',
        pos: null,
        blatt: async () => null,
        pdf: [
          {
            name: 'Feuerwehrplan',
            art: 'fplan',
            hole: () => pdfHolen(p)
          }
        ],
        hinweis:
          v.revision === p.revision ? '' : `Der Feuerwehrplan wird überarbeitet. Das PDF ist vom ${datumCH(v.datum)}.`
      });
    }
    return { l, weg };
  },
  nummer: s => plaene.find(p => Nummern.schluessel(p.nr) === s)?.nr,
  zustand(nr) {
    const p = zustand.doc?.nr === nr ? zustand.doc : plaene.find(p => p.nr === nr);
    return p
      ? { stand: planStand(p), blaetter: p.blaetter.length, veroeffentlicht: imZiel(p.veroeffentlicht, zustand) }
      : null;
  },
  async oeffneNr(nr) {
    if (!(await this.zurListe())) return;
    const p = plaene.find(p => p.nr === nr);
    if (p) oeffne(structuredClone(p), false);
  },
  termine: () =>
    plaene
      .filter(p => p.freigabe && p.datum)
      .map(p => ({ ...eintrag(p), art: 'pruefung', datum: isoTag(pruefenBis(p)), text: 'Feuerwehrplan prüfen' })),
  // Für «Offene Punkte». Wer den Plan freigegeben hat, hat die Hinweise gesehen, darum zählen sie nur vorher.
  offenePunkte: () =>
    plaene
      .map(p => ({
        ...eintrag(p),
        ort: p.ort,
        lage: planOrt(p),
        punkte: [
          ...FILTER.offen
            .werte(p)
            .filter(w => w !== 'Nichts offen')
            .map(w => ({ art: 'stand', kurz: w })),
          ...(p.freigabe ? [] : pruefHinweise(p)).map(h => ({ art: 'angabe', kurz: h.text }))
        ]
      }))
      .filter(p => p.punkte.length),
  finde(text) {
    const w = falte(text).split(/\s+/).filter(Boolean);
    return plaene
      .filter(p => {
        const s = suchIndex(p).alles;
        return w.every(x => s.includes(x));
      })
      .map(eintrag);
  },
  stand() {
    const z = new Map();
    for (const p of plaene)
      for (const w of FILTER.offen.werte(p)) if (w !== 'Nichts offen') z.set(w, (z.get(w) || 0) + 1);
    return {
      name: 'Feuerwehrpläne',
      einzeln: 'Feuerwehrplan',
      neu: 'Neuer Feuerwehrplan',
      rot: 'nicht freigegeben',
      anzahl: plaene.length,
      farben: Object.fromEntries(Object.keys(STAND).map(k => [k, plaene.filter(p => planStand(p) === k).length])),
      doppelt: 0,
      offen: FILTER.offen.folge.filter(k => z.has(k)).map(k => ({ text: k, n: z.get(k) })),
      zuletzt: [...plaene]
        .sort((a, b) => b.datum.localeCompare(a.datum))
        .slice(0, 6)
        .map(p => ({ ...eintrag(p), am: p.datum, zeit: datumCH(p.datum), von: p.bearbeitetVon || '' }))
    };
  }
});
const eintrag = p => ({
  nr: p.nr,
  titel: fpNr(p.nr),
  name: p.name,
  adresse: [p.strasse, p.ort].filter(Boolean).join(', '),
  stand: planStand(p),
  standName: STAND[planStand(p)].name
});

export function einrichten() {
  $('b-efunk').onclick = () => {
    eFunk.push(['', '']);
    eFunkZeigen();
    $('e-funk').lastChild.querySelector('input').focus();
  };

  $('b-esichern').onclick = lauf(async () => {
    const s = +$('e-schlauch').value;
    if (!(s >= 5 && s <= 100)) throw new Error('Bitte eine Schlauchlänge zwischen 5 und 100 Metern eintragen.');
    await Ablage.einstellungenAendern(zustand.wurzel, e => {
      e.schlauch = s;
      e.funkvorlage = eFunk.map(z => z.map(t => t.trim())).filter(z => z[0]);
    });
    await einstellungenLesen();
    melde('Gespeichert.');
  });

  parent.Huelle?.bereit(Werkzeug);
}
