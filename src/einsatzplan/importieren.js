/* ---------- Einsatzplan aus einer ausgefüllten Vorlage (gemeinsam/einlesen.js) ---------- */
import { importFenster, zahlwort } from '../gemeinsam/importfenster.js';
import { telefonForm } from '../gemeinsam/telefon.js';
import { nachWgs84 } from '../teile/kartenblatt.js';
import { SYM } from '../teile/signaturen.js';
import { adresseSetzen } from './adresse.js';
import { BAUSTEINE, BAU_NEU, bauGefuellt } from './bausteine.js';
import { $, melde } from './grund.js';
import { nummerVorschlagen } from './nummern.js';
import { dirty, leererPlan, oeffne } from './plan.js';
import { zustand } from './zustand.js';

// Feld: [Beschreibung für die KI, mehrzeilig]
const FELDER = {
  name: ['Name des Objekts, zum Beispiel Schulhaus Dorf'],
  strasse: ['Strasse und Hausnummer, zum Beispiel Schulstrasse 13'],
  ort: ['Postleitzahl und Ort, zum Beispiel 8000 Musterdorf'],
  weitereAdressen: ['Weitere Adressen desselben Objekts', true],
  nutzung: ['Nutzung, zum Beispiel Verwaltung, Tiefgarage'],
  personen: ['Anzahl Personen, zum Beispiel Tag 20, Nacht 0'],
  geschosse: ['Geschosse, zum Beispiel 2 UG, EG, 3 OG'],
  wohnungen: ['Anzahl Wohnungen'],
  baujahr: ['Baujahr'],
  heizung: ['Art der Heizung'],
  alarmnet: ['Nummer der Brandmeldeanlage im Alarmnet'],
  sofort: ['Sofortmassnahmen in der richtigen Reihenfolge, eine pro Zeile', true],
  hinweise: ['Gefahren und Hinweise, einer pro Zeile', true],
  funk: ['Funkkanäle, eine Zeile pro Kanal, zum Beispiel Einsatzleitung: Kanal 6', true],
  abgas: ['Abschaltung Gas: Wo und wie', true],
  abstrom: ['Abschaltung Strom und Photovoltaik: Wo und wie', true],
  abwasser: ['Abschaltung Wasser: Wo und wie', true],
  ablueftung: ['Abschaltung Lüftung: Wo und wie', true],
  zufahrt: ['Zufahrt und Aufstellung der Fahrzeuge', true],
  dokumente: ['Weitere Dokumente zum Objekt, eines pro Zeile', true],
  infos: ['Alles Weitere, das im Einsatz hilft', true],
  offen: ['Nur intern: was noch zu klären ist, zum Beispiel Lücken im Dokument', true]
};
const ANLAGEN = {
  bma: 'Brandmeldeanlage (BMA)',
  spa: 'Sprinkleranlage (SPA)',
  pv: 'Photovoltaik',
  erdgas: 'Erdgas im Gebäude',
  schluesselrohr: 'Schlüsselrohr der Feuerwehr'
};
const auswahl = k => [...$('form').elements[k].options].filter(o => !('alt' in o.dataset)).map(o => o.text);
const zeichen = () => Object.entries(SYM).filter(([k, s]) => k !== 'objekt' && s.z && !s.kreis && !k.startsWith('v'));

const vorlageInhalt = () => ({
  anleitung: [
    'Ein Einsatzplan gilt für ein Objekt mit einer Adresse. «felder» erklärt, was wohin gehört.',
    'Das Wichtigste zuerst: Bei den Sofortmassnahmen steht nur, was die Ersten vor Ort gleich tun müssen. Ein Hinweis steht nie doppelt.',
    'Auf die Karte gehören der Zugang zu jedem Haus («eingang»), auf jedes Gebäude mit Photovoltaik das Zeichen «gfpv» und jeder Freischalter («pv»). Fehlt die genaue Lage, nennst du das in der Antwort und bei «offen».',
    'Bei den Anlagen bleibt das Feld leer, wenn das Dokument nichts dazu sagt. «Nein» gilt nur, wenn es dort steht.'
  ],
  felder: {
    ...Object.fromEntries(Object.entries(FELDER).map(([k, [t]]) => [k, t])),
    ...ANLAGEN,
    kontakte: 'Funktion, Name und Telefon, der wichtigste zuerst',
    zeichen: 'Zeichen auf der Karte mit Lage und Drehung in Grad'
  },
  auswahl: {
    ...Object.fromEntries(Object.keys(ANLAGEN).map(k => [k, ['', ...auswahl(k)]])),
    zeichen: Object.fromEntries(zeichen().map(([k, s]) => [k, s.name]))
  },
  beispiele: {
    kontakte: [{ funktion: 'Hauswart', name: 'M. Muster', telefon: '044 000 11 22' }],
    zeichen: [{ typ: 'schluessel', ort: [2672010, 1251020], drehung: 0 }]
  },
  plan: {
    ...Object.fromEntries(Object.entries(FELDER).map(([k, [, mehr]]) => [k, mehr ? [] : ''])),
    ...Object.fromEntries(Object.keys(ANLAGEN).map(k => [k, ''])),
    kontakte: [],
    zeichen: []
  }
});

function lesen(q, L) {
  L.nur(q, [...Object.keys(FELDER), ...Object.keys(ANLAGEN), 'kontakte', 'zeichen'], 'Einsatzplan');
  const p = leererPlan(),
    offen = [];
  for (const [k, [name, mehr]] of Object.entries(FELDER))
    p[k] = mehr ? L.text(q[k], name.split(/[,:]/)[0]) : L.zeile(q[k], name.split(/[,:]/)[0]);
  for (const [k, name] of Object.entries(ANLAGEN)) {
    const da = auswahl(k),
      sonst = da.includes('unbekannt') ? 'unbekannt' : 'Nein',
      w = L.wahl(q[k], name, da, '');
    p[k] = w || sonst;
    // Eine Vorgabe des Programms darf niemand für eine Angabe aus dem Dokument halten
    if (!w) {
      L.hinweis(`${name}: steht nicht im Dokument, eingesetzt ist «${sonst}»`);
      offen.push(name);
    }
  }
  if (offen.length)
    p.offen = [p.offen, 'Nicht im Dokument, bitte klären: ' + offen.join(', ')].filter(Boolean).join('\n');
  p.kontakte = L.liste(q.kontakte, 'Kontakte', 40)
    .map(k => L.objekt(k, 'Kontakte'))
    .map(k => ({
      funktion: L.zeile(k.funktion, 'Kontakte'),
      name: L.zeile(k.name, 'Kontakte'),
      telefon: telefonForm(L.zeile(k.telefon, 'Kontakte', 40))
    }))
    .filter(k => k.funktion || k.name || k.telefon);
  p.karte.symbole = L.liste(q.zeichen, 'Zeichen').flatMap(z => {
    const o = L.objekt(z, 'Zeichen'),
      typ = L.wahl(
        o.typ,
        'Zeichen',
        zeichen().map(([k]) => k),
        ''
      ),
      ort = L.ort(o.ort, 'Zeichen');
    if (!typ || !ort) return [];
    const [lon, lat] = nachWgs84(ort);
    return [{ typ, lon, lat, rot: L.zahl(o.drehung, 'Drehung', -360, 360, 0) }];
  });
  p.bausteine = BAUSTEINE.filter(b => BAU_NEU.includes(b.k) || bauGefuellt(p, b)).map(b => b.k);
  if (!/^\d{4} \S/.test(p.ort)) L.hinweis('PLZ und Ort fehlen, darum gibt es noch keine Nummer');
  return {
    titel: p.name,
    punkte: [
      [p.strasse, p.ort].filter(Boolean).join(', ') || 'Ohne Adresse',
      zahlwort(p.sofort.split('\n').filter(Boolean).length, 'Sofortmassnahme', 'Sofortmassnahmen'),
      zahlwort(p.hinweise.split('\n').filter(Boolean).length, 'Hinweis', 'Hinweise'),
      zahlwort(p.kontakte.length, 'Kontakt', 'Kontakte'),
      zahlwort(p.karte.symbole.length, 'Zeichen auf der Karte', 'Zeichen auf der Karte')
    ],
    anlegen: () => anlegen(p)
  };
}
async function anlegen(p) {
  oeffne(p, true);
  const doc = zustand.doc;
  dirty();
  const gefunden = p.strasse && p.ort && (await adresseSetzen(p.strasse, p.ort).catch(e => (console.warn(e), false)));
  if (gefunden || zustand.doc !== doc) return;
  if (/^\d{4}/.test(p.ort)) await nummerVorschlagen(p.ort.slice(0, 4));
  melde('Diese Adresse ist nicht im amtlichen Verzeichnis. Bitte oben unter «Adresse suchen» wählen.', true);
}
export const importieren = () =>
  importFenster({ art: 'einsatzplan', was: 'ein Entwurf mit Angaben und Kontakten', inhalt: vorlageInhalt, lesen });
