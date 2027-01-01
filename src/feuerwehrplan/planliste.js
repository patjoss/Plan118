/* ---------- Ordner und Dateien ---------- */
import { nacheinander } from '../gemeinsam/nacheinander.js';
import { abschnitteVonPlan } from './abschnitte.js';
import { bausteineLaden } from './extras.js';
import { meter } from './geometrie.js';
import { $, melde } from './grund.js';
import { liste, natuerlich } from './plansuche.js';
import { epPunkteLaden } from './uebersichtskarte.js';
import { zustand } from './zustand.js';
import { Ablage } from '../gemeinsam/ablage.js';
import { ebenenLaden } from '../teile/ebenen/grund.js';
import { orgAnwenden } from '../teile/organisation.js';

const EINST_LEER = {
  org: { name: '', farbe: '', logo: '' },
  orte: [],
  gebiet: null,
  pruefjahre: 2,
  schlauch: 20,
  funkvorlage: null,
  basis: 'av',
  dienste: []
};
export let hydranten = [],
  hydrQuellen = [],
  plaene = [],
  eps = null;
zustand.einst = structuredClone(EINST_LEER);
export const { lies, schreibe, schreibeBald, unterordner, legeAb, auftrag } = Ablage;
export async function ordnerHandle(teile, create, d) {
  for (const t of teile) d = await d.getDirectoryHandle(t, { create });
  return d;
}
export const planOrdner = () => zustand.wurzel.getDirectoryHandle('feuerwehrplaene', { create: true });
export const dateiname = nr => `FP_${nr}.json`,
  pdfName = nr => `FP_${nr}_Detailplaene.pdf`;
const wennDa = f =>
  f().catch(e => {
    if (e.name === 'NotFoundError') return null;
    throw e;
  });
const pdfAus = (teile, datei, d) =>
  wennDa(async () => (await (await ordnerHandle(teile, false, d)).getFileHandle(datei)).getFile());
// Ist der Einsatzplan umgezogen, liegt das PDF nicht mehr im alten Ordner. Die Kopie beim Einsatzplan ist dieselbe Fassung.
export const pdfHolen = async p =>
  (await pdfAus(p.veroeffentlicht.ordner, p.veroeffentlicht.datei, zustand.ziel)) ||
  pdfAus(['anhaenge', p.nr], p.veroeffentlicht.datei, zustand.wurzel);
export async function ordnerLaden() {
  await einstellungenLesen();
  hydrantenLesen(await lies(zustand.wurzel, 'hydranten.json'));
  eps = null;
  await ebenenLaden();
  await bausteineLaden();
  await listeLaden();
}
export function hydrantenLesen(text) {
  const h = JSON.parse(text || '{}');
  hydrQuellen =
    h.quellen || (h.punkte ? [{ art: 'datei', name: 'früher eingelesen', stand: h.stand, punkte: h.punkte }] : []);
  hydranten = [];
  // Derselbe Hydrant aus zwei Quellen erscheint einmal, der WFS geht vor. Ein dritter Wert im Punkt ist die Nummer.
  for (const q of [...hydrQuellen].sort((a, b) => (a.art !== 'wfs') - (b.art !== 'wfs'))) {
    const bisher = hydranten.slice();
    for (const p of q.punkte)
      if (!bisher.some(b => meter(b.p, p) < 8))
        hydranten.push({ p: [p[0], p[1]], nr: p[2] != null ? String(p[2]) : '', q });
  }
}
export async function einstellungenLesen() {
  zustand.einst = {
    ...structuredClone(EINST_LEER),
    ...JSON.parse((await lies(zustand.wurzel, 'einstellungen.json')) || '{}')
  };
  await orgAnwenden();
}
export const listeLaden = nacheinander(async () => {
  zustand.listeAlt = false;
  plaene = [];
  const defekt = [];
  for await (const [n, h] of (await planOrdner()).entries()) {
    if (h.kind !== 'file' || !n.endsWith('.json')) continue;
    try {
      const p = JSON.parse(await (await h.getFile()).text());
      if (n !== dateiname(p.nr)) defekt.push(n);
      // Pläne aus der Zeit, als Funkkanäle und Abschnitte dasselbe waren
      else plaene.push({ ...p, abschnitte: abschnitteVonPlan(p) });
    } catch {
      defekt.push(n);
    }
  }
  plaene.sort((a, b) => natuerlich(a.nr, b.nr));
  await epPunkteLaden();
  liste();
  parent.Huelle?.standNeu();
  if (defekt.length)
    melde('Diese Dateien im Ordner «feuerwehrplaene» bitte prüfen (Kopie oder defekt): ' + defekt.join(', '), true);
});
// Prüfintervall wie bei den Einsatzplänen
export const pruefenBis = p => {
    const t = new Date(p.datum);
    t.setFullYear(t.getFullYear() + (zustand.einst.pruefjahre || 2));
    return t;
  },
  faellig = p => pruefenBis(p) < new Date();
export function zeige(v) {
  for (const x of ['liste', 'edit', 'einst']) $('v-' + x).hidden = x !== v;
  if (parent.Huelle?.seite === 'feuerwehrplan') parent.Huelle.schmal(v === 'edit');
}
export async function epListe() {
  eps = [];
  let d;
  try {
    d = await zustand.wurzel.getDirectoryHandle('daten');
  } catch (e) {
    if (e.name === 'NotFoundError') return eps;
    throw e;
  }
  const rest = [];
  for await (const [n, h] of d.entries()) if (/^EP_.+\.json$/.test(n) && !/ \(\d+\)\.json$/.test(n)) rest.push(h);
  await Promise.all(
    Array.from({ length: 8 }, async () => {
      for (let h; (h = rest.pop());)
        try {
          const p = JSON.parse(await (await h.getFile()).text());
          eps.push({ nr: p.nr, name: p.name, strasse: p.strasse, ort: p.ort, karte: p.karte });
        } catch (e) {
          console.warn(h.name, e);
        }
    })
  );
  return eps.sort((a, b) => natuerlich(a.nr, b.nr));
}
