/* ---------- Anlegen, öffnen, automatisch speichern, veröffentlichen und die Verbindung zur Hülle ---------- */
import { ausbildung } from './ausbildung.js';
import { imZiel, zielMarke } from '../gemeinsam/ziel.js';
import { einzeln } from '../gemeinsam/einzeln.js';
import { Ablage } from '../gemeinsam/ablage.js';
import { Autospeichern } from '../gemeinsam/autospeichern.js';
import { sauber } from '../gemeinsam/dateiname.js';
import { nachWgs84 } from '../teile/kartenblatt.js';
import { reiter, reiterLeiste, zeigen } from './ansichten.js';
import { bausteineZeigen } from './bausteinseite.js';
import {
  STAND,
  datei,
  einstellungenLesen,
  filter,
  filterStart,
  fotosAufraeumen,
  fotosVon,
  karteLesen,
  karteSchreiben,
  liste,
  listeLaden,
  ordner,
  planStand,
  speichern
} from './bestand.js';
import { blattFuer } from './blaetter.js';
import { alleBlaetter, blattPdf, drucken, einzelne, ordnerPdf } from './druck.js';
import { $, auftrag, datumCH, el, frage, heute, lies, melde, legeAb, unterordner } from './grund.js';
import { auspacken, hat } from './karte.js';
import { onlineEintrag } from './online.js';
import { fehlt, neuerPlan, offeneVorschlaege } from './plan.js';
import { amZiehen, ganz, groesseLesen, imEdit, male } from './sicht.js';
import { knoepfe, stand, standSetzen } from './stand.js';
import { zustand } from './zustand.js';
import { pubAktuell, pubLaeuft } from '../gemeinsam/pubknopf.js';

let vorher = 'liste'; // Ansicht vor den Einstellungen
const uhrzeit = () => new Date().toLocaleTimeString('de-CH', { hour: '2-digit', minute: '2-digit' });
function zeige(v) {
  for (const x of ['liste', 'edit', 'einst']) $('v-' + x).hidden = x !== v;
  if (parent.Huelle?.seite === 'hochwasser') parent.Huelle.schmal(v === 'edit');
}
export function standZeigen() {
  const d = zustand.d;
  if (!d) return;
  const v = d.veroeffentlicht,
    neu = planStand(d) !== 'gruen';
  pubAktuell($('b-pub'), !neu && imZiel(v, zustand));
  $('stand').textContent = !v
    ? 'Noch nicht veröffentlicht.'
    : neu
      ? `Seit dem Veröffentlichen am ${datumCH(v.datum)} geändert.`
      : `Veröffentlicht am ${datumCH(v.datum)}.`;
}

/* ---------- Automatisch speichern (gemeinsam/autospeichern.js) ---------- */
export const selbst = Autospeichern({
  offen: () => !!zustand.d && zustand.geaendert,
  mitten: amZiehen,
  sichern,
  zeigen(art, text) {
    if (!zustand.d) return;
    $('sicher').textContent = {
      offen: 'Wird gleich gespeichert …',
      speichert: 'Wird gespeichert …',
      gut: `Gespeichert um ${uhrzeit()}`,
      wartet: text,
      halt: 'Nicht gespeichert, weil jemand anderes diesen Plan geändert hat',
      fehler: 'Nicht gespeichert, neuer Versuch folgt: ' + text
    }[art];
    $('sicher').classList.toggle('fehler', ['halt', 'fehler'].includes(art));
    if (art === 'gut') standZeigen();
  }
});
const inListe = d => {
  const i = zustand.plaene.findIndex(o => o.id === d.id),
    n = structuredClone(d);
  i < 0 ? zustand.plaene.push(n) : (zustand.plaene[i] = n);
};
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
          `${dort.von || 'Jemand'} hat diesen Plan inzwischen geändert. Mit deiner Fassung überschreiben?`,
          'Überschreiben'
        ))
      )
        return false;
      d.revision = dort.revision;
    }
    d.offen = offeneVorschlaege(d, zustand.karte);
    await speichern(d);
    inListe(d);
    return (gut = true);
  } finally {
    if (!gut) zustand.geaendert = true;
  }
}

/* ---------- Karte einer Gemeinde aus offenen Daten laden (arbeiter.js) ---------- */
let arbeit = null;
function holen(name) {
  return new Promise((r, x) => {
    const w = new Worker('arbeiter.js'),
      ende = f => wert => {
        w.terminate();
        arbeit = null;
        $('d-laden').close();
        f(wert);
      },
      gut = ende(r),
      schlecht = ende(x);
    arbeit = { halt: () => schlecht(new DOMException('Abgebrochen', 'AbortError')) };
    $('laden-titel').textContent = `Daten für ${name}`;
    $('laden-text').textContent = 'Verbindung wird aufgebaut';
    $('laden-teil').value = 0;
    $('d-laden').showModal();
    w.onerror = e => schlecht(new Error(e.message || 'Die Karte lässt sich nicht laden.'));
    w.onmessage = ({ data }) => {
      if (data.fertig) return gut(new Blob([data.fertig]));
      if (data.fehler) return schlecht(new Error(data.fehler));
      $('laden-text').textContent = data.text;
      $('laden-teil').value = data.teil;
    };
    w.postMessage(name);
  });
}
export const ladenAbbrechen = () => arbeit?.halt();
// Alte Karten haben noch nicht jeden Hintergrund
function tiefenwahl() {
  const { karte, d } = zustand;
  for (const o of $('tiefe').options) o.hidden = o.disabled = o.value !== '0' && !hat(karte, o.value);
  $('tiefe').value = hat(karte, d.tiefe) ? d.tiefe : 300;
}
export async function karteLaden() {
  const d = zustand.d,
    blob = await holen(d.gemeinde.name),
    k = await auspacken(blob);
  if (k.gemeinde.bfsnr !== d.gemeinde.bfsnr)
    throw new Error('Der Kanton liefert unter diesem Namen eine andere Gemeinde.');
  await karteSchreiben(d.id, blob);
  zustand.karte = k;
  tiefenwahl();
  zeigen();
  melde('Karte und Wassertiefen sind aktuell.');
}
export async function neuePlanung(ort) {
  // «8953 Dietikon» aus den Einstellungen oder nur der Name
  const name = ort.replace(/^\s*\d{4}\s*/, '').trim();
  if (!name) throw new Error('Bitte eine Gemeinde eingeben.');
  const da = zustand.plaene.find(d => d.gemeinde.name.toLowerCase() === name.toLowerCase());
  if (da) return oeffne(da);
  const blob = await holen(name),
    k = await auspacken(blob),
    id = String(k.gemeinde.bfsnr);
  // Jemand anderes kann ihn inzwischen angelegt haben
  if (await lies(await ordner(), datei({ id }), true)) await listeLaden();
  else {
    await karteSchreiben(id, blob);
    const d = neuerPlan(id, k.gemeinde);
    Object.assign(d.blatt, blattFuer(k.g));
    d.offen = k.vorschlaege.length;
    await speichern(d);
    inListe(d);
  }
  await oeffne(zustand.plaene.find(d => d.id === id));
  reiter('vorschlaege');
}

/* ---------- Öffnen und schliessen ---------- */
const karteVon = async id => {
  try {
    return await auspacken(await karteLesen(id));
  } catch (e) {
    if (e.name === 'NotFoundError') return null;
    throw e;
  }
};
export async function oeffne(plan) {
  selbst.stopp();
  melde('Karte wird geöffnet …');
  let k = await karteVon(plan.id);
  if (!k) {
    // Die Kartendatei fehlt: neu holen, der Plan selbst ist davon unabhängig
    const blob = await holen(plan.gemeinde.name);
    await karteSchreiben(plan.id, blob);
    k = await auspacken(blob);
  }
  melde('');
  const d = structuredClone(plan);
  d.mitte = [(k.g[0] + k.g[2]) / 2, (k.g[1] + k.g[3]) / 2];
  ausbildung(d);
  Object.assign(zustand, {
    d,
    karte: k,
    zurueck: [],
    vor: [],
    geaendert: false,
    seitAnfang: false,
    wahl: null,
    setzen: null,
    fotos: fotosVon(d)
  });
  zustand.anfang = stand();
  $('sicher').textContent = '';
  $('titel').textContent = `Hochwasser ${d.gemeinde.name}`;
  tiefenwahl();
  zeige('edit');
  reiterLeiste();
  reiter(d.einsatz ? 'einsatz' : 'karte');
  groesseLesen();
  ganz();
  knoepfe();
  standZeigen();
}
export const verlassen = einzeln(async () => {
  if (!zustand.d) return true;
  if (zustand.druckt) throw new Error('Die PDF werden noch erstellt. Bitte kurz warten.');
  const gut = await selbst.jetzt();
  if (!gut && !(await frage(`${$('sicher').textContent}. Diese Änderungen verwerfen?`, 'Verwerfen'))) return false;
  selbst.stopp();
  const { d, fotos } = zustand;
  Object.assign(zustand, { geaendert: false, d: null, karte: null, wahl: null, setzen: null });
  if (gut) await fotosAufraeumen(fotos, fotosVon(d));
  zeige('liste');
  await listeLaden();
  return true;
});
export async function aenderungenVerwerfen() {
  if (
    !(await frage(
      'Alle Änderungen seit dem Öffnen oder seit dem letzten Veröffentlichen verwerfen? Der Verlauf eines Einsatzes bleibt.',
      'Verwerfen'
    ))
  )
    return;
  const war = JSON.parse(zustand.anfang);
  standSetzen(zustand.anfang);
  // War der alte Stand veröffentlicht, ist er es weiterhin
  if (zustand.d.veroeffentlicht?.fassung === war.fassung) zustand.d.fassung = war.fassung;
  zustand.zurueck = [];
  zustand.seitAnfang = false;
  zeigen();
  knoepfe();
  standZeigen();
  await selbst.jetzt();
}

/* ---------- PDF ---------- */
let pdf = null;
async function blattZeigen() {
  const { d, karte } = zustand,
    b = alleBlaetter(d, karte)
      .flatMap(g => g.l)
      .find(b => b.id === $('vor-wahl').value);
  $('vor').hidden = true;
  melde('PDF wird erstellt …');
  try {
    pdf = new Blob([await blattPdf(await b.machen())], { type: 'application/pdf' });
  } finally {
    melde('');
  }
  if (!$('d-vor').open || $('vor-wahl').value !== b.id) return;
  URL.revokeObjectURL($('vor').src);
  $('vor').src = URL.createObjectURL(pdf);
  $('vor').hidden = false;
}
export const pdfDatei = () => pdf && [pdf, sauber($('vor-wahl').selectedOptions[0].textContent) + '.pdf'];
// Zeigt zuerst das Blatt, an dem man gerade arbeitet
export async function pdfZeigen(id) {
  const { d, karte, wahl } = zustand,
    g = alleBlaetter(d, karte);
  id ??=
    (wahl?.art === 'auftrag' && wahl.id) ||
    { vorschlaege: 'ws-karte', schutz: 'schutzkarte', phasen: 'ablauf', mittel: 'mittel', ausbildung: 'konzept' }[
      zustand.reiter
    ] ||
    'karte';
  $('vor-wahl').replaceChildren(
    ...g
      .filter(x => x.l.length)
      .map(x =>
        el(
          'optgroup',
          { label: [x.nr, x.reg].filter(Boolean).join(' ') },
          ...x.l.map(b => el('option', { value: b.id, selected: b.id === id }, b.name))
        )
      )
  );
  if (!$('d-vor').open) $('d-vor').showModal();
  await blattZeigen();
}
export { blattZeigen };

const ABLAGE = 'Einsatzpläne Hochwasser';
export const zielOrdner = d => unterordner(zustand.ziel, ABLAGE, sauber(d.gemeinde.name));
export async function veroeffentlichen() {
  if (!zustand.ziel)
    throw new Error('Bitte zuerst unter «Einstellungen», «Speicherort» den Veröffentlichungsordner wählen.');
  const l = fehlt(zustand.d);
  if (l.length && !(await frage(`Noch offen: ${l.join('. ')}. Trotzdem veröffentlichen?`, 'Veröffentlichen'))) return;
  pubLaeuft($('b-pub'), true);
  zustand.druckt = true;
  try {
    if (!(await selbst.jetzt())) throw new Error($('sicher').textContent);
    const d = zustand.d,
      fassung = d.fassung || 0,
      fest = structuredClone(d),
      g = await drucken(fest, zustand.karte, t => melde(t + ' …')),
      ganzes = `Einsatzplanung Hochwasser ${sauber(d.gemeinde.name)}.pdf`,
      dateien = [{ name: ganzes, titel: 'Ganzes Dossier', pdf: await ordnerPdf(fest, g) }, ...einzelne(g)];
    melde('Wird veröffentlicht …');
    const o = zielOrdner(d),
      wo = name => {
        const t = name.split('/'),
          n = t.pop();
        return [unterordner(o, ...t), n];
      };
    for (const f of dateien) await legeAb(...wo(f.name), f.pdf);
    const alt = d.veroeffentlicht,
      jetzt = new Set(dateien.map(f => f.name));
    if (imZiel(alt, zustand))
      for (const { name } of alt.dateien)
        if (!jetzt.has(name)) {
          const [q, n] = wo(name);
          await q.removeEntry(n).catch(e => {
            if (e.name !== 'NotFoundError') throw e;
          });
        }
    await selbst.exklusiv(async () => {
      d.veroeffentlicht = {
        datum: heute(),
        zeit: new Date().toISOString(),
        ziel: zielMarke(zustand),
        fassung,
        dateien: dateien.map(({ name, titel, fassung }) => ({ name, titel, fassung }))
      };
      await speichern(d);
      inListe(d);
    });
    zustand.seitAnfang = (d.fassung || 0) !== fassung;
    if (!zustand.seitAnfang) zustand.anfang = stand();
    standZeigen();
    parent.Huelle?.standNeu();
    melde(`${dateien.length} PDF veröffentlicht in ${ABLAGE} / ${d.gemeinde.name}`);
  } finally {
    zustand.druckt = false;
    pubLaeuft($('b-pub'), false);
    zeigen();
  }
}

/* ---------- Verbindung zur Hülle ---------- */
const eintrag = d => ({
  nr: d.id,
  titel: 'Hochwasser',
  name: d.gemeinde.name,
  adresse: `${d.auftraege.length} Aufträge`,
  stand: planStand(d),
  standName: STAND[planStand(d)]
});
const holer = (d, name) => async () => {
  const t = name.split('/'),
    n = t.pop();
  let q = zielOrdner(d);
  for (const x of t) q = await q.getDirectoryHandle(x);
  return (await q.getFileHandle(n)).getFile();
};
export const Werkzeug = (window.Werkzeug = {
  art: 'hochwasser',
  async laden() {
    await this.einstellungenNeu();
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
    if (zustand.listeAlt && !zustand.d) await listeLaden();
  },
  async fremdGeaendert() {},
  gross: () => !$('v-edit').hidden,
  // Für das Online-Paket: der veröffentlichte Stand
  // Für «Ordner drucken»: jedes Blatt einzeln, damit sich einzelne Blätter ersetzen lassen
  async blaetter() {
    if (!zustand.d) await listeLaden();
    const l = [],
      weg = [];
    for (const d of zustand.plaene) {
      const v = d.veroeffentlicht;
      if (!imZiel(v, zustand)) {
        weg.push({ nr: 'Hochwasser', name: d.gemeinde.name, grund: 'noch nicht veröffentlicht' });
        continue;
      }
      for (const f of v.dateien.filter(f => !f.titel))
        l.push({
          gruppe: 'Einsatzpläne Hochwasser',
          schluessel: `${d.id}/${f.name}`,
          nr: 'Hochwasser',
          name: f.name.replace(/\.pdf$/, '').replace(/^.*\//, ''),
          adresse: d.gemeinde.name,
          ort: d.gemeinde.name,
          datum: v.datum,
          fassung: f.fassung || v.zeit,
          pdf: [{ name: 'Blatt', art: 'hochwasser', hole: holer(d, f.name) }]
        });
    }
    return { l, weg };
  },
  async paket() {
    if (!zustand.d) await listeLaden();
    const l = [],
      weg = [];
    for (const d of zustand.plaene.filter(d => d.online)) {
      const v = d.veroeffentlicht,
        aktuell = planStand(d) === 'gruen';
      if (!imZiel(v, zustand)) {
        weg.push({ nr: 'Hochwasser', name: d.gemeinde.name, grund: 'noch nicht veröffentlicht' });
        continue;
      }
      const k = await karteVon(d.id);
      if (!k) {
        weg.push({ nr: 'Hochwasser', name: d.gemeinde.name, grund: 'die Karte fehlt, bitte den Plan einmal öffnen' });
        continue;
      }
      l.push(
        onlineEintrag(
          d,
          nachWgs84([(k.g[0] + k.g[2]) / 2, (k.g[1] + k.g[3]) / 2]),
          async () => k,
          aktuell,
          v.dateien
            .filter(f => f.titel || !f.name.includes('/'))
            .map(f => ({
              name: f.titel || f.name.replace(/\.pdf$/, ''),
              art: f.titel ? 'dossier' : 'hochwasser',
              hole: holer(d, f.name)
            }))
        )
      );
    }
    return { l, weg };
  },
  beschaeftigt: () =>
    arbeit
      ? 'Die Karte einer Gemeinde wird noch geladen.'
      : zustand.druckt
        ? 'Die PDF für Hochwasser werden noch erstellt.'
        : '',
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
    if (!$('v-einst').hidden) zeige(vorher);
    if (imEdit()) {
      groesseLesen();
      male();
    } else liste();
  },
  zeigeEinstellung() {
    if ($('v-einst').hidden) vorher = zustand.d ? 'edit' : 'liste';
    bausteineZeigen();
    zeige('einst');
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
    if (await this.zurListe()) neuFragen();
  },
  async oeffneNr(id) {
    if (!(await this.zurListe())) return;
    const d = zustand.plaene.find(d => d.id === id);
    if (d) await oeffne(d);
  },
  offenePunkte: () =>
    zustand.plaene
      .map(d => ({
        ...eintrag(d),
        punkte: [
          planStand(d) !== 'gruen' && {
            art: 'stand',
            kurz: planStand(d) === 'rot' ? 'Noch nicht veröffentlicht' : 'Änderungen nicht veröffentlicht'
          },
          d.offen > 0 && {
            art: 'stand',
            kurz: 'Vorschläge zu prüfen',
            marke: `${d.offen} ${d.offen === 1 ? 'Vorschlag' : 'Vorschläge'} zu prüfen`
          },
          ...fehlt(d).map(kurz => ({ art: 'stand', kurz }))
        ].filter(Boolean)
      }))
      .filter(x => x.punkte.length),
  termine: () => [],
  finde(text) {
    const w = text.toLowerCase().split(/\s+/).filter(Boolean);
    return zustand.plaene
      .filter(d => {
        const s = ['hochwasser', d.gemeinde.name, ...d.schutz.map(s => s.name), ...d.auftraege.map(a => a.titel)]
          .join(' ')
          .toLowerCase();
        return w.every(x => s.includes(x));
      })
      .map(eintrag);
  },
  stand() {
    const l = zustand.plaene,
      farben = Object.fromEntries(Object.keys(STAND).map(f => [f, l.filter(d => planStand(d) === f).length]));
    return {
      name: 'Hochwasserpläne',
      einzeln: 'Hochwasserplan',
      neu: 'Neuer Hochwasserplan',
      rot: 'noch nicht veröffentlicht',
      anzahl: l.length,
      farben,
      doppelt: 0,
      offen: ['gelb', 'rot'].filter(f => farben[f]).map(f => ({ text: STAND[f], n: farben[f] })),
      zuletzt: [...l]
        .sort((a, b) => (b.t || '').localeCompare(a.t || ''))
        .slice(0, 6)
        .map(d => ({ ...eintrag(d), am: d.t || '', zeit: datumCH(d.t), von: d.von || '' }))
    };
  }
});
export function neuFragen() {
  $('n-orte').replaceChildren(
    ...(zustand.einst.orte || []).map(o => el('option', { value: o.replace(/^\d{4}\s*/, '') }))
  );
  $('n-ort').value = '';
  $('d-neu').showModal();
}
export function einrichten() {
  filterStart();
  parent.Huelle?.bereit(Werkzeug);
}
