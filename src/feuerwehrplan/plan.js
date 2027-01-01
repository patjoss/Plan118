/* ---------- Plan ---------- */
import { mitParzellen } from '../teile/ebenen/grund.js';
import { abschnitteVonPlan, epAbgleich } from './abschnitte.js';
import { $, lauf, melde, neueId } from './grund.js';
import { GRAU } from './grundkarten.js';
import { zeige } from './planliste.js';
import { positionMerken } from './plansuche.js';
import { dirty, pdfSuchen, selbst, sicherStand, standZeigen } from './werkzeug.js';
import { blattOeffnen } from './zeichenflaeche/karte.js';
import { male } from './zeichenflaeche/schirm.js';
import { spalteBereit } from './spalte.js';
import { zustand } from './zustand.js';
import { fpNr } from '../teile/organisation.js';

export let zurueck = [],
  vor = [];
export const neuesBlatt = (titel, k, abschnitte = null) => ({
  id: neueId(),
  titel,
  karte: {
    lon: k.lon,
    lat: k.lat,
    zoom: k.zoom,
    ...(k.basis ? { basis: k.basis, grau: !!k.grau, parzellen: mitParzellen(k) } : { ...GRAU, parzellen: false })
  },
  abschnitte,
  blass: false,
  hydranten: true,
  gr: 1,
  aus: []
});
export function oeffne(p, neu) {
  positionMerken(p);
  selbst.stopp();
  zustand.doc = p;
  zustand.doc.abschnitte = abschnitteVonPlan(p);
  zustand.doc.uid ??= crypto.randomUUID();
  zustand.anfang = neu ? null : structuredClone(p);
  zustand.seitAnfang = false;
  zustand.gewaehlt = [];
  zustand.ueber = null;
  zustand.istNeu = neu;
  zustand.pdfFehlt = false;
  zurueck = [];
  vor = [];
  zustand.wahl = zustand.setzen = zustand.zug = null;
  zustand.blatt = zustand.doc.blaetter[0];
  zeige('edit');
  zustand.geaendert = neu;
  planTitel();
  blattOeffnen(zustand.blatt);
  // Logo, Schrift und Farbe der Organisation sind erst nach einem Augenblick da
  lauf(async () => {
    await spalteBereit();
    male();
  })();
  sicherStand('');
  standZeigen();
  lauf(epAbgleich)();
  lauf(pdfSuchen)();
}
export function planTitel() {
  $('titel').textContent = `${fpNr(zustand.doc.nr)} ${zustand.doc.name}`;
}
// Vor jeder Änderung aufrufen: Stand für «Rückgängig» merken. Eine Freigabe gilt nur für den freigegebenen Stand.
export const stand = () =>
  JSON.stringify({
    elemente: zustand.doc.elemente,
    blaetter: zustand.doc.blaetter,
    funk: zustand.doc.funk,
    abschnitte: zustand.doc.abschnitte,
    b: zustand.blatt.id
  });
let letzterGrund = '',
  letzteZeit = 0;
export function merke(grund = '') {
  const t = Date.now();
  if (!grund || grund !== letzterGrund || t - letzteZeit > 1500) {
    zurueck.push(stand());
    if (zurueck.length > 80) zurueck.shift();
  }
  letzterGrund = grund;
  letzteZeit = t;
  vor = [];
  dirty();
  if (zustand.doc.freigabe) {
    zustand.doc.freigabe = null;
    melde('Der Plan ist geändert und muss neu freigegeben werden.');
  }
  undoKnoepfe();
}
export function schritt(von, nach) {
  if (!von.length) return;
  nach.push(stand());
  const s = JSON.parse(von.pop());
  Object.assign(zustand.doc, { elemente: s.elemente, blaetter: s.blaetter, funk: s.funk, abschnitte: s.abschnitte });
  zustand.doc.freigabe = null;
  dirty();
  letzterGrund = '';
  const w = new Set(zustand.gewaehlt.map(e => e.id));
  zustand.blatt = zustand.doc.blaetter.find(b => b.id === s.b) || zustand.doc.blaetter[0];
  zustand.zug = null;
  zustand.ueber = null;
  zustand.gewaehlt = zustand.doc.elemente.filter(e => w.has(e.id));
  zustand.wahl = zustand.gewaehlt.length === 1 ? zustand.gewaehlt[0] : null;
  blattOeffnen(zustand.blatt, true);
}
export function undoKnoepfe() {
  $('b-undo').disabled = !zurueck.length;
  $('b-redo').disabled = !vor.length;
}
