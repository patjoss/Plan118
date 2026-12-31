/* ---------- Verbindung zur Hülle (Startseite, Einstellungen) ---------- */
import {
  fpSetzen,
  konzeptLoesen,
  konzeptNummer,
  ganzVeroeffentlichen,
  konzeptSetzen,
  konzepteZeigen
} from './konzepte.js';
import { fpZeigen } from './bausteine.js';
import { planVerlassen } from './bedienung.js';
import { $, EINST_LEER, isoTag } from './grund.js';
import { epPaket } from './handy.js';
import { diensteZeigen } from './hydranten.js';
import { ebenenZeigen } from './kartenebenen.js';
import { kontakteEinstellen } from './kontaktliste.js';
import { konflikte } from './nummern.js';
import { ortszeilen } from './ortsordner.js';
import { leererPlan, oeffne, standZeigen, zeitCH } from './plan.js';
import { adressen, dateiname, lies, listeLaden, ordnerLaden, unter, zeige } from './planliste.js';
import { auftrag, auftragSpaet, auftragText, pruefOffen } from './planpruefung.js';
import { FILTER, falte, filterWahl, filterWeg, liste, listeGeaendert, suchIndex } from './plansuche.js';
import { selbst } from './speichern.js';
import { STAND, planOrt, planStand, ukAus, ukZeigen } from './uebersichtskarte.js';
import { zustand } from './zustand.js';
import { Ablage } from '../gemeinsam/ablage.js';
import { Nummern } from '../gemeinsam/nummern.js';
import { ebD, ebenenDialog } from '../teile/ebenen/dialog.js';
import { ebCss } from '../teile/ebenen/felder.js';
import { ebenen, ebenenLaden } from '../teile/ebenen/grund.js';
import { ebOeffentlich } from '../teile/ebenenquellen.js';
import { hintergrundLaeuft } from './serie.js';
import { epNr, orgAnwenden, zugaengeErgaenzen } from '../teile/organisation.js';

let ansichtVorher = 'liste';
export const Werkzeug = (window.Werkzeug = {
  art: 'einsatzplan',
  async laden() {
    const s = await Ablage.auftrag('stand');
    zustand.wurzel = Ablage.wurzel('arbeit', s.orte.arbeit.name);
    zustand.ziel = s.orte.ziel ? Ablage.wurzel('ziel', s.orte.ziel.name) : null;
    zustand.ortsOrdner = Object.fromEntries(
      Object.entries(s.orte)
        .filter(([k]) => k.startsWith('ort:'))
        .map(([k, o]) => [k.slice(4), Ablage.wurzel(k, o.name)])
    );
    await ordnerLaden();
    zeige('liste');
  },
  // Nach einer Änderung in den Einstellungen: neu lesen, ein offener Plan bleibt offen
  async einstellungenNeu() {
    const s = await Ablage.auftrag('stand');
    zustand.ziel = s.orte.ziel ? Ablage.wurzel('ziel', s.orte.ziel.name) : null;
    const e = await lies(zustand.wurzel, 'einstellungen.json');
    zustand.einst = { ...structuredClone(EINST_LEER), ...(e ? JSON.parse(e) : {}) };
    zustand.einst.dienste = await zugaengeErgaenzen(zustand.einst.dienste);
    await orgAnwenden();
    if (!zustand.doc) await listeLaden();
    else standZeigen();
  },
  async frisch() {
    if (zustand.listeAlt) await listeLaden();
  },
  // Für die Einsatzkonzepte: alle Pläne mit Ort und Verknüpfungen, neu gelesen, falls sich etwas geändert hat
  async plaeneKurz() {
    if (zustand.listeAlt && !zustand.doc) await listeLaden();
    const l =
      zustand.doc && !zustand.istNeu
        ? [...zustand.plaene.filter(p => p.nr !== zustand.doc.nr), zustand.doc]
        : zustand.plaene;
    return l.map(p => {
      const [lon, lat] = planOrt(p) || [];
      return {
        nr: p.nr,
        titel: epNr(p.nr),
        name: p.name || '',
        strasse: p.strasse || '',
        ort: p.ort || '',
        lon,
        lat,
        konzepte: p.konzepte || [],
        entwurf: !p.veroeffentlicht ? 'noch nie veröffentlicht' : p.uebernahme ? 'übernommen, noch nicht geprüft' : ''
      };
    });
  },
  konzeptSetzen,
  konzeptLoesen,
  konzeptNummer,
  fpSetzen,
  ganzVeroeffentlichen,
  paket: epPaket,
  // Nummer, wie sie der Plan schreibt. Leer, wenn es ihn nicht gibt.
  nummer: s => zustand.plaene.find(p => Nummern.schluessel(p.nr) === s)?.nr,
  // Ein anderes Werkzeug hat etwas an einem Einsatzplan geändert, zum Beispiel einen Anhang
  async fremdGeaendert() {
    zustand.listeAlt = true;
    await ebenenLaden();
    zustand.einst.ebenen = ebenen;
    if (!zustand.doc || zustand.geaendert || zustand.istNeu) return;
    const p = JSON.parse((await lies(await unter('daten'), dateiname(zustand.doc.nr))) || 'null');
    if (p && p.revision !== zustand.doc.revision) oeffne(p, false);
  },
  // Für den Kalender: Aufträge, befristete Hinweise und fällige Prüfungen. Ohne Datum steht der Auftrag in einer eigenen Liste.
  termine() {
    return zustand.plaene.flatMap(p => {
      const wo = { nr: p.nr, titel: epNr(p.nr), name: p.name || p.strasse || '(ohne Name)' },
        l = [];
      if (auftrag(p))
        l.push({
          ...wo,
          art: 'auftrag',
          datum: p.erledigenBis || '',
          text: (p.offen || '').trim() || 'Auftrag',
          wer: (p.zustaendig || '').trim()
        });
      for (const b of p.befristet || [])
        if ((b.text || '').trim() && b.bis) l.push({ ...wo, art: 'hinweis', datum: b.bis, text: b.text.trim() });
      if (p.veroeffentlicht && p.datum) {
        const d = new Date(p.datum);
        d.setFullYear(d.getFullYear() + zustand.einst.pruefjahre);
        l.push({ ...wo, art: 'pruefung', datum: isoTag(d), text: 'Einsatzplan prüfen' });
      }
      return l;
    });
  },
  // Für «Offene Punkte»: was zu tun ist und welche Angaben fehlen. Mit «Passt so» bestätigte Punkte sind nicht dabei.
  offenePunkte() {
    return zustand.plaene
      .map(p => ({
        nr: p.nr,
        titel: epNr(p.nr),
        name: p.name || p.strasse || '(ohne Name)',
        adresse: [p.strasse, p.ort].filter(Boolean).join(', '),
        ort: p.ort,
        lage: planOrt(p) || (p.karte?.lon ? [p.karte.lon, p.karte.lat] : null),
        punkte: [
          ...FILTER.stand
            .werte(p)
            .filter(w => w !== 'Nichts offen')
            .map(w =>
              w.startsWith('Auftrag')
                ? {
                    art: 'auftrag',
                    kurz: w,
                    text: [(p.offen || '').trim(), auftragText(p)].filter(Boolean).join(', '),
                    spaet: auftragSpaet(p)
                  }
                : { art: 'stand', kurz: w }
            ),
          ...pruefOffen(p).map(q => ({ art: 'angabe', kurz: q.kurz, text: q.text }))
        ]
      }))
      .filter(p => p.punkte.length);
  },
  finde(text) {
    const w = falte(text).split(/\s+/).filter(Boolean);
    return zustand.plaene
      .filter(p => {
        const s = suchIndex(p).alles;
        return w.every(x => s.includes(x));
      })
      .map(p => ({
        nr: p.nr,
        titel: epNr(p.nr),
        name: p.name || p.strasse || '(ohne Name)',
        adresse: [...adressen(p), p.ort].filter(Boolean).join(', '),
        stand: planStand(p),
        standName: STAND[planStand(p)].name
      }));
  },
  gross: () => zustand.teil === 'karte' && !$('v-edit').hidden,
  ungespeichert: () => !!zustand.doc && zustand.geaendert,
  beschaeftigt: () => hintergrundLaeuft() && 'Das Veröffentlichen läuft noch. Bitte warten oder anhalten.',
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
    if (zustand.doc) {
      fpZeigen();
      konzepteZeigen();
    }
    if (zustand.doc && zustand.geaendert) selbst.jetzt();
    if (!$('v-einst').hidden) {
      // Der Plan kann inzwischen zugegangen sein
      if (zustand.doc && ansichtVorher === 'edit') {
        zeige('edit');
        ebenenZeigen();
      } else {
        zeige('liste');
        liste();
      }
    } else if (!$('v-liste').hidden) ukZeigen();
  },
  zeigeEinstellung(teil) {
    if ($('v-einst').hidden) ansichtVorher = $('v-edit').hidden ? 'liste' : 'edit';
    zeige('einst');
    for (const d of $('v-einst').children) d.hidden = d.dataset.teil !== teil;
    $('v-einst').classList.toggle('breit', teil === 'kontakte');
    if (teil === 'hydranten') {
      zustand.dienste = structuredClone(zustand.einst.dienste);
      diensteZeigen();
    }
    if (teil === 'ebenen') this.kartenListe();
    if (teil === 'kontakte') kontakteEinstellen();
    if (teil === 'ortsordner') ortszeilen($('e-orte-ziele'));
  },
  kartenListe() {
    ebCss();
    $('e-karten').replaceChildren(...ebOeffentlich());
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
  async filter(stand) {
    if (!(await this.zurListe())) return;
    filterWeg();
    filterWahl.stand = stand;
    listeGeaendert();
  },
  // Von der Startseite: nur Pläne mit dieser Farbe zeigen
  async farbe(f) {
    if (!(await this.zurListe())) return;
    filterWeg();
    if (f !== 'alle') for (const k in STAND) if (k !== f) ukAus.add(k);
    listeGeaendert();
  },
  async neu() {
    if (await this.zurListe()) oeffne(leererPlan(), true);
  },
  async oeffneNr(nr) {
    if (!(await this.zurListe())) return;
    const p = zustand.plaene.find(p => p.nr === nr);
    if (p) oeffne(structuredClone(p), false);
  },
  stand() {
    const z = new Map();
    for (const p of zustand.plaene)
      for (const w of FILTER.stand.werte(p)) if (w !== 'Nichts offen') z.set(w, (z.get(w) || 0) + 1);
    const zeit = p => p.geaendert?.am || p.datum || '';
    return {
      name: 'Einsatzpläne',
      einzeln: 'Einsatzplan',
      neu: 'Neuer Einsatzplan',
      rot: 'noch nicht veröffentlicht',
      anzahl: zustand.plaene.length,
      farben: Object.fromEntries(
        Object.keys(STAND).map(k => [k, zustand.plaene.filter(p => planStand(p) === k).length])
      ),
      doppelt: konflikte.length,
      offen: FILTER.stand.folge.filter(k => z.has(k)).map(k => ({ text: k, n: z.get(k) })),
      zuletzt: [...zustand.plaene]
        .sort((a, b) => zeit(b).localeCompare(zeit(a)))
        .slice(0, 6)
        .map(p => ({
          nr: p.nr,
          titel: epNr(p.nr),
          name: p.name || p.strasse || '(ohne Name)',
          adresse: [p.strasse, p.ort].filter(Boolean).join(', '),
          am: zeit(p),
          zeit: zeit(p) ? zeitCH(zeit(p)) : '',
          von: p.bearbeitetVon || '',
          stand: planStand(p),
          standName: STAND[planStand(p)].name
        })),
      dienste: zustand.einst.dienste.length
    };
  }
});

export function einrichten() {
  $('b-ebenen').onclick = () => {
    ebenenDialog();
    ebD.onclose = () => {
      if (!$('v-einst').hidden) Werkzeug.kartenListe();
    };
  };

  parent.Huelle?.bereit(Werkzeug);
}
