/* ---------- Der Feuerwehrplan im Dossier ----------
   Er gehört von selbst zum Einsatzplan mit derselben Nummer. Sein PDF hängt als Anhang am Plan, lässt sich aber nicht
   von Hand entfernen: Beim nächsten Veröffentlichen käme sonst auch das PDF im Veröffentlichungsordner weg. */
import { imZiel } from '../gemeinsam/ziel.js';
import { holeAnhang, holeDatei, ordnerHandle } from './dossier.js';
import { legeAb, lies, unter, unterordner } from './planliste.js';
import { zustand } from './zustand.js';

export const fpDatei = nr => `FP_${nr}_Detailplaene.pdf`;
const fpWerkzeug = () => parent.Huelle?.geladen.feuerwehrplan;
export const fpStand = nr => (nr && fpWerkzeug()?.zustand(nr)) || null;
// Gehört dieser Anhang dem veröffentlichten Feuerwehrplan? Dann führt ihn Plan118 nach.
export const istFp = (a, p) => a.datei === fpDatei(p.nr) && !!fpStand(p.nr)?.veroeffentlicht;

// Das PDF des veröffentlichten Feuerwehrplans. undefined: nicht veröffentlicht, null: das PDF fehlt
export async function fpHolen(nr) {
  const t = zustand.ziel && (await lies(await unter('feuerwehrplaene'), `FP_${nr}.json`)),
    v = t && JSON.parse(t).veroeffentlicht;
  if (!imZiel(v, zustand)) return undefined;
  try {
    return await holeDatei(await ordnerHandle(v.ordner, false, zustand.ziel), v.datei);
  } catch (e) {
    if (e.name === 'NotFoundError') return null;
    throw e;
  }
}
// Vor dem Veröffentlichen: hängt den Feuerwehrplan an, falls er fehlt. Liefert false, wenn sein PDF nirgends mehr liegt.
export async function fpDazu(p) {
  const datei = fpDatei(p.nr),
    da = p.anhaenge.some(a => a.datei === datei);
  if (da && (await holeAnhang(p, datei))) return true;
  const f = await fpHolen(p.nr);
  if (f === undefined) return true;
  if (!f) return false;
  await legeAb(unterordner(zustand.wurzel, 'anhaenge', p.nr), datei, f);
  if (!da) p.anhaenge.push({ typ: 'FP', datei });
  return true;
}
