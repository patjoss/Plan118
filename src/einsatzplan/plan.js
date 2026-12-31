/* ---------- Einsatzplan bearbeiten ---------- */
import { mitParzellen } from '../teile/ebenen/grund.js';
import { AUFTRAG_FELDER, auftragZeigen, befristetZeigen, pruefungZeigen } from './planpruefung.js';
import { UEB_FELDER } from './uebersicht.js';
import { gwrZeigen } from './adresse.js';
import { anhaengeZeigen } from './anhangnamen.js';
import { BAU_NEU, bausteineVon, bausteineZeigen, kartenZeigen, segBauen } from './bausteine.js';
import { basisZeigen } from './bedienung.js';
import { fotosZeigen } from './fotos.js';
import { $, datumCH, el, heute, ichBin, melde } from './grund.js';
import { pvZeigen } from './gwr.js';
import { ebenenZeigen } from './kartenebenen.js';
import { kontakteNeu, kontakteZeigen } from './kontaktliste.js';
import { nrStand, uidVon } from './nummern.js';
import { aktuell, hier, unveraendert, zeige } from './planliste.js';
import { jaNein, positionMerken } from './plansuche.js';
import { selbst, sicherStand } from './speichern.js';
import { karteStarten } from './zeichenflaeche/karte.js';
import { zeichnenNeu } from './zeichenflaeche/verlauf.js';
import { quittungenZeigen } from './quittungen.js';
import { zustand } from './zustand.js';
import { epNr, startKarte } from '../teile/organisation.js';
import { pubAktuell } from '../gemeinsam/pubknopf.js';

const FELDER = [
  'name',
  'nr',
  'strasse',
  'ort',
  'bma',
  'spa',
  'alarmnet',
  'pv',
  'erdgas',
  'schluesselrohr',
  'sofort',
  'hinweise',
  'dokumente',
  'infos',
  'weitereAdressen',
  'funk',
  'nutzung',
  'personen',
  'geschosse',
  'wohnungen',
  'baujahr',
  'heizung',
  'zufahrt',
  'abgas',
  'abstrom',
  'abwasser',
  'ablueftung',
  ...AUFTRAG_FELDER,
  ...UEB_FELDER
];
export function leererPlan() {
  return {
    schema: 1,
    nr: '',
    name: '',
    strasse: '',
    ort: '',
    bma: 'Nein',
    spa: 'Nein',
    alarmnet: '',
    pv: 'Nein',
    erdgas: 'Nein',
    schluesselrohr: 'Ja',
    sofort: '',
    hinweise: '',
    dokumente: '',
    infos: '',
    nutzung: '',
    personen: '',
    geschosse: '',
    wohnungen: '',
    baujahr: '',
    heizung: '',
    zufahrt: '',
    abgas: '',
    abstrom: '',
    abwasser: '',
    ablueftung: '',
    uName: '',
    uNotiz: '',
    uErstellt: '',
    uZugaenge: '',
    uKontrolliert: '',
    zustaendig: '',
    erledigenBis: '',
    offen: '',
    passtSo: [],
    befristet: [],
    anhaenge: [],
    kontakte: [],
    karte: { ...startKarte(), basis: zustand.einst.basis, parzellen: false, hydranten: true, symbole: [] },
    fotos: [null, null],
    rohrTitel: '',
    rohre: [],
    quittungen: [],
    infobilder: [],
    weitereAdressen: '',
    funk: '',
    revision: 0
  };
}
export function oeffne(p, neu) {
  if (!neu && zustand.inArbeit.has(p.nr))
    return melde(`${epNr(p.nr)} wird gerade veröffentlicht. Bitte einen Moment warten.`);
  positionMerken(p);
  zustand.karte?.remove();
  zustand.karte = null;
  selbst.stopp();
  zustand.doc = { ...leererPlan(), ...p };
  zustand.doc.bausteine = neu && !p.bausteine ? [...BAU_NEU] : [...bausteineVon(zustand.doc)];
  zustand.doc.uid = uidVon(zustand.doc);
  zustand.istNeu = zustand.nrFrei = neu;
  zustand.nrAuto = false;
  zustand.neueDateien = new Map();
  zustand.wegDateien = [];
  zeichnenNeu();
  if (neu && zustand.teil === 'karte') zustand.teil = 'angaben';
  /* ein neuer Plan beginnt bei den Angaben */ zeige('edit');
  scrollTo(0, 0);
  const f = $('form');
  for (const k of ['bma', 'spa']) anlageSetzen(f.elements[k], zustand.doc[k]);
  for (const k of FELDER) if (k !== 'bma' && k !== 'spa') f.elements[k].value = zustand.doc[k] ?? '';
  if (zustand.doc.alarmnet === '-') f.elements.alarmnet.value = '';
  $('mehr-adressen').open = !!zustand.doc.weitereAdressen;
  f.elements.nr.readOnly = !neu;
  nrStand('');
  $('adresse').value = $('adresse2').value = '';
  $('treffer').replaceChildren();
  $('treffer2').replaceChildren();
  basisZeigen();
  $('hydr').checked = zustand.doc.karte.hydranten;
  $('hausnr').checked = zustand.doc.karte.hausnummern !== false;
  $('parz').checked = mitParzellen(zustand.doc.karte);
  ebenenZeigen();
  kontakteZeigen();
  anhaengeZeigen();
  fotosZeigen();
  quittungenZeigen();
  karteStarten();
  titel();
  uebernahmeZeigen();
  gwrZeigen();
  pvZeigen();
  befristetZeigen();
  bausteineZeigen();
  kartenZeigen();
  auftragZeigen();
  zustand.geaendert = zustand.druckNeu = false;
  zustand.anfang = neu ? null : structuredClone(zustand.doc);
  zustand.seitAnfang = false;
  sicherStand('');
  standZeigen();
}
// Alarmnet braucht es nur, wenn eine Anlage zur Feuerwehr alarmiert. Eine private BMA tut das nicht.
export const alarmnetNoetig = p => [p.bma, p.spa].some(v => jaNein(v) === 'Ja' && !/privat/i.test(v));
export function alarmnetZeigen() {
  $('alarmnet-feld').hidden = !alarmnetNoetig(zustand.doc);
}
// Ältere Pläne haben freien Text, zum Beispiel «keine». Er bleibt im Plan, bis jemand etwas anderes wählt.
export function anlageSetzen(s, v) {
  s.querySelector('[data-alt]')?.remove();
  const da = [...s.options].find(o => o.text === v);
  if (!da && jaNein(v) !== 'Nein') s.append(el('option', { 'data-alt': '' }, v));
  s.value = da || jaNein(v) !== 'Nein' ? v : 'Nein';
  segBauen(s);
  alarmnetZeigen();
}
export function titel() {
  $('titel').textContent =
    (zustand.doc.nr ? epNr(zustand.doc.nr) + ' ' : '') + (zustand.doc.name || 'Neuer Einsatzplan');
  $('fotobereich').hidden = zustand.doc.schluesselrohr !== 'Ja';
}
export function dirty() {
  zustand.druckNeu = true;
  internGeaendert();
}
export function internGeaendert() {
  zustand.geaendert = zustand.seitAnfang = true;
  standZeigen();
  selbst.angestossen();
} // Angaben, die nicht auf dem Einsatzplan stehen
export const jetzt = () => {
  const d = new Date();
  return heute() + 'T' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
};
export const zeitCH = iso => datumCH(iso) + (iso.length > 10 ? ', ' + iso.slice(11, 16) + ' Uhr' : '');
export const geaendertMerken = p => {
  p.geaendert = { am: jetzt(), von: ichBin() };
};
export function standText(p) {
  const v = p.veroeffentlicht && hier(p) ? p.veroeffentlicht : null;
  if (!v) return 'Noch nicht veröffentlicht.';
  const g = p.geaendert || { am: p.datum || '' };
  return (
    `Veröffentlicht am ${zeitCH(v.zeit || v.datum)}. ` +
    (aktuell(p)
      ? 'Seither keine Änderungen.'
      : unveraendert(p) && kontakteNeu(p)
        ? 'Seither wurde ein Kontakt geändert, bitte neu veröffentlichen.'
        : unveraendert(p)
          ? 'Ein befristeter Hinweis darauf ist abgelaufen, bitte neu veröffentlichen.'
          : `Seither geändert${g.am ? ' am ' + zeitCH(g.am) : ''}${g.von ? ' von ' + g.von : ''}, noch nicht veröffentlicht.`)
  );
}
export function standZeigen() {
  $('stand').textContent = standText(zustand.doc);
  $('stand').classList.toggle('offen', zustand.druckNeu || !aktuell(zustand.doc));
  $('b-verwerfen').hidden = !zustand.seitAnfang;
  $('b-verwerfen').textContent = zustand.anfang ? 'Änderungen verwerfen' : 'Neuen Plan verwerfen';
  pubAktuell($('b-speichern'), !zustand.druckNeu && aktuell(zustand.doc));
  pruefungZeigen();
}
// Aus Word übernommene Pläne zeigen den alten Plan zum Vergleich, bis jemand sie das erste Mal speichert
export function uebernahmeZeigen() {
  const u = zustand.doc.uebernahme;
  $('uebernahme').hidden = !u;
  if (!u) return;
  $('u-text').textContent = u.hinweise.join(' ');
  $('u-bild').hidden = !u.karte;
  if (u.karte) $('u-bild').src = u.karte;
}
