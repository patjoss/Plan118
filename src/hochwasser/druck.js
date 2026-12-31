/* PDF aus den Blättern. Gezeichnet wird in einem unsichtbaren Fenster des Programms (desktop/drucken.js). */
import { sauber } from '../gemeinsam/dateiname.js';
import { blaetter, deckblaetter, dokument, workshop } from './blaetter.js';
import { auftrag, datumCH, heute } from './grund.js';
import { fotoLesen } from './bestand.js';

const { PDFDocument } = window.PDFLib;
export async function blattPdf(blatt) {
  return new Uint8Array(await auftrag('drucken', await dokument(blatt)));
}
// Zum Ansehen. Der Workshop steht nur hier, nicht im Dossier.
export const alleBlaetter = (d, k) => [...blaetter(d, k, fotoLesen), workshop(d, k)];
export async function zusammen(teile) {
  const p = await PDFDocument.create();
  for (const t of teile) {
    const q = await PDFDocument.load(t);
    for (const s of await p.copyPages(q, q.getPageIndices())) p.addPage(s);
  }
  p.setCreator('Plan118');
  p.setProducer('Plan118');
  return p;
}
const pfadName = t =>
  t
    .split('/')
    .map(x => sauber(x).slice(0, 90))
    .join('/');

// Gleicher Inhalt, gleiche Fassung. Das Datum von heute auf dem Blatt zählt nicht, sonst wäre morgen jedes Blatt neu.
async function fassungVon({ b, h, html }) {
  const t = new TextEncoder().encode([b, h, html.replaceAll(datumCH(heute()), '')].join());
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', t))]
    .slice(0, 8)
    .map(x => x.toString(16).padStart(2, '0'))
    .join('');
}
/* Jedes Blatt einmal drucken. Ergebnis: [{gruppe, blatt, pdf}] */
export async function drucken(d, k, melden = () => {}) {
  const g = blaetter(d, k, fotoLesen),
    alle = g.flatMap(gruppe => gruppe.l.map(blatt => ({ gruppe, blatt }))),
    aus = [];
  for (const [i, x] of alle.entries()) {
    melden(`Blatt ${i + 1} von ${alle.length}: ${x.blatt.name}`);
    const b = await x.blatt.machen();
    aus.push({ ...x, pdf: await blattPdf(b), fassung: await fassungVon(b) });
  }
  return { gruppen: g, l: aus };
}
export const einzelne = ({ l }) =>
  l.map(x => ({ name: pfadName(x.blatt.datei) + '.pdf', pdf: x.pdf, fassung: x.fassung }));
// Ein PDF für den Ordner: Deckblatt, dann je Register ein Trennblatt und seine Blätter
export async function ordnerPdf(d, { gruppen, l }) {
  const teile = [await blattPdf(deckblaetter.deckblatt(d))];
  for (const g of gruppen) {
    teile.push(await blattPdf(deckblaetter.register(d, g.nr, g.reg)));
    for (const x of l) if (x.gruppe === g) teile.push(x.pdf);
  }
  const p = await zusammen(teile);
  p.setTitle(`Einsatzplanung Hochwasser ${d.gemeinde.name}`);
  return p.save();
}
export function zipBauen(dateien) {
  const o = {};
  for (const { name, pdf } of dateien) o[name] = [pdf, { level: 0 }];
  return new Promise((r, x) => fflate.zip(o, (e, b) => (e ? x(e) : r(new Blob([b], { type: 'application/zip' })))));
}
