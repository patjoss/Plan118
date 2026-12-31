/* ---------- Rückgängig: gilt für Zeichen und Kartenausschnitt ---------- */
import { $ } from '../grund.js';
import { dirty } from '../plan.js';
import { ansichtSetzen, symbole } from './ansicht.js';
import { textFertig } from './einsetzen.js';
import { symZeigen } from './karte.js';
import { paletteStand } from './palette.js';
import { zustand } from '../zustand.js';

export let undo = [],
  redo = [],
  letzterGrund = '',
  letzteZeit = 0;
const abbild = () =>
  JSON.stringify({
    symbole: symbole(),
    gebaeude: zustand.doc.karte.gebaeude || [],
    gewaesser: zustand.doc.karte.gewaesser || [],
    lon: zustand.doc.karte.lon,
    lat: zustand.doc.karte.lat,
    zoom: zustand.doc.karte.zoom
  });
export function merke(grund = '') {
  const t = Date.now();
  if (!grund || grund !== letzterGrund || t - letzteZeit > 1500) {
    undo.push(abbild());
    if (undo.length > 80) undo.shift();
  }
  letzterGrund = grund;
  letzteZeit = t;
  redo = [];
  dirty();
  undoKnoepfe();
}
export function schritt(von, nach) {
  if (!von.length || !zustand.gesperrt) return;
  textFertig();
  if (!von.length) return;
  nach.push(abbild());
  const i = zustand.gew.map(s => symbole().indexOf(s)),
    alt = von.pop();
  Object.assign(zustand.doc.karte, JSON.parse(alt));
  letzterGrund = '';
  zustand.zug = null;
  zustand.ueber = null;
  zustand.gew = i.map(n => symbole()[n]).filter(Boolean);
  ansichtSetzen(zustand.S, zustand.VX, zustand.VY);
  symZeigen();
  dirty();
  undoKnoepfe();
}
function undoKnoepfe() {
  $('b-undo').disabled = !undo.length;
  $('b-redo').disabled = !redo.length;
}
function undoLeeren() {
  undo = [];
  redo = [];
  letzterGrund = '';
  undoKnoepfe();
}
export function zeichnenNeu() {
  undoLeeren();
  zustand.schreibt = null;
  $('schreiben').hidden = $('menu').hidden = true;
  zustand.gew = [];
  zustand.gebaeudeWahl = false;
  $('b-gebaeude').ariaPressed = 'false';
  zustand.einz = zustand.ueber = zustand.geist = zustand.zug = zustand.setzen = null;
  paletteStand();
}
