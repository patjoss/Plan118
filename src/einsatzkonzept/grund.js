/* Grundlagen dieses Werkzeugs, dazu die gemeinsamen Helfer */
import '../gemeinsam/projektion.js';
import { zustand } from './zustand.js';
import { Ablage } from '../gemeinsam/ablage.js';
import { el } from '../gemeinsam/dom.js';

export { $, datumCH, el, frage, heute, ichBin, lauf, melde, herunterladen, neueId } from '../gemeinsam/dom.js';
export const { jsPDF } = window.jspdf;
export const klon = o => JSON.parse(JSON.stringify(o));
export const FONT = {}; // Schriften für das PDF als Base64, beim Start gelesen
export const { lies, schreibe, schreibeBald, unterordner, legeAb, auftrag } = Ablage;
export const EINST_LEER = { org: { name: '', farbe: '', logo: '' }, orte: [], gebiet: null, mail: '', dienste: [] };
zustand.einst = structuredClone(EINST_LEER);
export const knopf = (t, f, attr = {}) => el('button', { type: 'button', onclick: f, ...attr }, t);
export const oeffneDatei = (accept, multiple) =>
  new Promise(r => {
    const i = el('input', { type: 'file', accept, multiple });
    i.onchange = () => r([...i.files]);
    i.oncancel = () => r([]);
    i.click();
  });
