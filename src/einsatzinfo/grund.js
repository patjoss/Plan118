/* Grundlagen dieses Werkzeugs, dazu die gemeinsamen Helfer */
import '../gemeinsam/projektion.js';
import { Ablage } from '../gemeinsam/ablage.js';
import { zustand } from './zustand.js';

export {
  $,
  dateiWaehlen,
  datumCH,
  el,
  frage,
  herunterladen,
  heute,
  ichBin,
  lauf,
  melde,
  neueId
} from '../gemeinsam/dom.js';
export const { jsPDF } = window.jspdf;
export const { lies, schreibe, schreibeBald, unterordner, legeAb, auftrag } = Ablage;
export const EINST_LEER = { org: { name: '', farbe: '', logo: '' }, orte: [], gebiet: null, dienste: [] };
zustand.einst = structuredClone(EINST_LEER);
