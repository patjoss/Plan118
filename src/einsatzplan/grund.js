/* Grundlagen dieses Werkzeugs, dazu die gemeinsamen Helfer */
import '../gemeinsam/projektion.js';
import { zustand } from './zustand.js';
import { Nummern } from '../gemeinsam/nummern.js';

export {
  $,
  dateiWaehlen,
  datumCH,
  el,
  frage,
  heute,
  ichBin,
  lauf,
  melde,
  herunterladen,
  isoTag,
  neueId,
  zeilen
} from '../gemeinsam/dom.js';
export const { jsPDF } = window.jspdf;

// Gilt für alle und steht in einstellungen.json. Hier die Werte, solange dort nichts eingetragen ist.
export const EINST_LEER = {
  org: { name: '', farbe: '', logo: '' },
  mail: '',
  dienste: [],
  orte: [],
  gebiet: null,
  nummernform: Nummern.STANDARD,
  pruefjahre: 2,
  basis: 'av',
  fotosVorne: false,
  ziel: ''
};
zustand.einst = structuredClone(EINST_LEER);

export const ladeBild = src =>
  new Promise((r, x) => {
    const i = new Image();
    i.onload = () => r(i);
    i.onerror = () => x(new Error('Ein Bild konnte nicht gelesen werden.'));
    i.src = src;
  });
