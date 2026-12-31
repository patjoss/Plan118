/* ---------- Nummer eines neuen Feuerwehrplans ---------- */
import { ichBin } from './grund.js';
import { listeLaden } from './planliste.js';
import { zustand } from './zustand.js';
import { Nummern } from '../gemeinsam/nummern.js';
import { fpNr, nrGleich } from '../teile/organisation.js';

const ordnerAuf = n => zustand.wurzel.getDirectoryHandle(n, { create: true });
// Alle Nummern von Einsatz- und Feuerwehrplänen, frisch gelesen. Kopien wie «FP_8953-0048 (1).json» zählen mit.
async function belegteNummern() {
  const r = { EP: [], FP: [] };
  for (const [art, ort] of [
    ['EP', 'daten'],
    ['FP', 'feuerwehrplaene']
  ])
    for await (const [n] of (await ordnerAuf(ort)).entries()) {
      const m = n.match(/^(?:EP|FP)_(.+?)(?: \(\d+\))?\.json$/);
      if (m) r[art].push(m[1]);
    }
  return r;
}
// Der Feuerwehrplan bekommt die Nummer seines Einsatzplans. Reserviert wird, damit nicht zwei Personen ihn gleichzeitig anlegen.
export async function nrReservieren(nr, uid) {
  const r = await Nummern.reservieren(await ordnerAuf('nummern'), 'FP', nr, uid, ichBin());
  if ((await belegteNummern()).FP.some(n => nrGleich(n, nr))) {
    await nrFreigeben(nr, uid);
    await listeLaden();
    throw new Error(`${fpNr(nr)} gibt es schon.`);
  }
  if (!r.gut) {
    await nrFreigeben(nr, uid);
    throw new Error(`${fpNr(nr)} ist gerade${r.von ? ` bei ${r.von}` : ''} in Arbeit.`);
  }
}
export async function nrFreigeben(nr, uid) {
  const dir = await ordnerAuf('nummern');
  for (const a of ['EP', 'FP']) await Nummern.freigeben(dir, a, nr, uid).catch(e => console.warn(e));
}
