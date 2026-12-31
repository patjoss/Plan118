/* ---------- Verbindung zur Hülle (Startseite, Einstellungen) ---------- */
import { alles } from './aufbau.js';
import { ekPaket } from './ausgabe.js';
import { alleKarten, oeffne, selbst } from './bearbeiten.js';
import { bedienung, einstellungenLesen, schriftenLaden } from './bedienung.js';
import { datei, ladeAlles, ordnerAblage } from './bestand.js';
import { datenLaden } from './daten.js';
import { offeneRm } from './extras.js';
import { pruefe } from './freigabe.js';
import { $, auftrag, datumCH } from './grund.js';
import { formular } from './formular.js';
import { neuDialog } from './neu.js';
import { stammLaden } from './stammdaten.js';
import { filter, liste, stand, zeige, zurListe } from './uebersicht.js';
import { vorschau, vorschauBald } from './vorschau.js';
import { zustand } from './zustand.js';
import { epLaden, epMalen, verknuepfen, zuText } from './zuteilung.js';
import { Ablage } from '../gemeinsam/ablage.js';

let ansichtVorher = 'liste';
const zeitVon = d => d.stand || '';
export const Werkzeug = (window.Werkzeug = {
  art: 'einsatzkonzept',
  async laden() {
    const s = await auftrag('stand');
    zustand.wurzel = Ablage.wurzel('arbeit', s.orte.arbeit.name);
    zustand.ziel = s.orte.ziel ? Ablage.wurzel('ziel', s.orte.ziel.name) : null;
    zustand.ablage = await ordnerAblage();
    await einstellungenLesen();
    await schriftenLaden();
    bedienung();
    await datenLaden();
    await ladeAlles();
    zeige('liste');
    liste();
  },
  async einstellungenNeu() {
    const s = await auftrag('stand');
    zustand.ziel = s.orte.ziel ? Ablage.wurzel('ziel', s.orte.ziel.name) : null;
    await einstellungenLesen();
    await datenLaden();
    if (zustand.doc) alles();
    else liste();
  },
  async frisch() {
    if (zustand.listeAlt && !zustand.doc) await ladeAlles();
  },
  // Hydranten, Raster oder Ebenen haben sich geändert
  async fremdGeaendert() {
    await datenLaden();
    if (zustand.doc) vorschauBald();
  },
  gross: () => !$('v-edit').hidden,
  ungespeichert: () => !!zustand.doc && zustand.offen,
  // Jemand anderes hat diese Datei geändert, bevor die eigene Fassung hochgeladen war. Ist sie hier offen, fragt das nächste Speichern.
  inzwischenGeaendert(name) {
    const d = zustand.doc;
    if (!d || datei(d.nr) !== name) return false;
    d.revision = -1;
    zustand.offen = true;
    return true;
  },
  sichern: () => selbst.jetzt(),
  grund: () => $('gespeichert').textContent,
  zeigeWerkzeug() {
    if (zustand.doc && zustand.offen) selbst.jetzt();
    if (!$('v-einst').hidden) zeige(ansichtVorher);
    if (zustand.doc) {
      // Eine eingefügte Waldbrandkarte kann sich inzwischen geändert haben
      if (alleKarten(zustand.doc).some(k => k.wald)) formular();
      vorschau();
      epLaden().then(epMalen);
    } else liste();
  },
  paket: ekPaket,
  alleKonzepte: () => zustand.konzepte.map(k => ({ nr: k.nr, titel: k.titel })),
  // Vom Einsatzplan aus verknüpfen
  async verknuepfen(ek, nr) {
    const d = zustand.doc?.nr === ek ? zustand.doc : zustand.konzepte.find(k => k.nr === ek);
    if (!d) throw new Error(`${ek} ist nicht mehr da.`);
    await verknuepfen(d, nr);
  },
  async zeigeEinstellung() {
    if ($('v-einst').hidden) ansichtVorher = zustand.doc ? 'edit' : 'liste';
    $('v-einst').firstElementChild.append($('stamm-teil'));
    $('st-weg').hidden = true;
    zeige('einst');
    await stammLaden();
  },
  async zurListe() {
    this.zeigeWerkzeug();
    return zurListe();
  },
  async suche(text) {
    if (!(await this.zurListe())) return;
    filter.nur({ text });
  },
  async filter(text) {
    if (!(await this.zurListe())) return;
    filter.nur({ werte: { stand: text } });
  },
  async farbe(f) {
    if (await this.zurListe()) filter.nur({ farbe: f });
  },
  async neu() {
    if (await this.zurListe()) neuDialog();
  },
  async oeffneNr(nr) {
    if (await this.zurListe()) await oeffne(nr);
  },
  termine: () =>
    zustand.konzepte
      .filter(d => d.freigabe && d.pruefen)
      .map(d => ({
        nr: d.nr,
        titel: d.nr,
        name: d.titel || 'Ohne Titel',
        art: 'pruefung',
        datum: d.pruefen,
        text: 'Einsatzkonzept prüfen'
      })),
  // Für «Offene Punkte». Wer das Konzept veröffentlicht hat, hat die Hinweise gesehen, darum zählen sie nur beim Entwurf.
  offenePunkte: () =>
    zustand.konzepte
      .map(d => {
        const [s] = stand(d);
        return {
          ...eintragFuer(d),
          punkte: [
            ...(s === 'Freigegeben' ? [] : [{ art: 'stand', kurz: s === 'Entwurf' ? 'Noch nicht veröffentlicht' : s }]),
            ...(offeneRm(d) ? [{ art: 'auftrag', kurz: 'Rückmeldung offen' }] : []),
            ...(d.freigabe ? [] : pruefe(d).filter(h => !h.tipp)).map(h => ({
              art: 'angabe',
              kurz: h.t.replace(/\.$/, '')
            }))
          ]
        };
      })
      .filter(d => d.punkte.length),
  finde(text) {
    const w = text.toLowerCase().split(/\s+/).filter(Boolean);
    return zustand.konzepte
      .filter(d => {
        const s = JSON.stringify([
          d.nr,
          d.titel,
          d.untertitel,
          zuText(d),
          d.art,
          d.bausteine.map(b => b.titel)
        ]).toLowerCase();
        return w.every(x => s.includes(x));
      })
      .map(eintragFuer);
  },
  stand() {
    const z = new Map();
    for (const d of zustand.konzepte) {
      const [s] = stand(d);
      if (s !== 'Freigegeben') z.set(s, (z.get(s) || 0) + 1);
    }
    return {
      name: 'Einsatzkonzepte',
      einzeln: 'Einsatzkonzept',
      neu: 'Neues Einsatzkonzept',
      rot: 'nicht freigegeben',
      anzahl: zustand.konzepte.length,
      farben: Object.fromEntries(
        ['gruen', 'gelb', 'rot'].map(f => [f, zustand.konzepte.filter(d => stand(d)[1] === f).length])
      ),
      doppelt: 0,
      offen: ['Stammdaten geändert', 'Prüfung fällig', 'Prüfung bald fällig', 'Entwurf']
        .filter(k => z.has(k))
        .map(k => ({ text: k, n: z.get(k) })),
      zuletzt: [...zustand.konzepte]
        .sort((a, b) => zeitVon(b).localeCompare(zeitVon(a)))
        .slice(0, 6)
        .map(d => ({ ...eintragFuer(d), am: zeitVon(d), zeit: datumCH(zeitVon(d)), von: d.gezeichnet || '' }))
    };
  }
});
const eintragFuer = d => {
  const [standName, farbe] = stand(d);
  return { nr: d.nr, titel: d.nr, name: d.titel || 'Ohne Titel', adresse: d.untertitel || '', stand: farbe, standName };
};

export function einrichten() {
  parent.Huelle?.bereit(Werkzeug);
}
