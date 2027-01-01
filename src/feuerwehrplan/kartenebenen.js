/* ---------- Kartenebenen pro Blatt (Bausteine in ebenen.js) ---------- */
import { EB } from '../teile/ebenen/anschluss.js';
import { wgs } from './bors.js';
import { eigenschaften } from './eigenschaften.js';
import { ab, auf, lv } from './geometrie.js';
import { $ } from './grund.js';
import { BH, BW } from './blattmass.js';
import { lies, schreibe } from './planliste.js';
import { male } from './zeichenflaeche/schirm.js';
import { zustand } from './zustand.js';
import { ebUm } from '../teile/ebenen/bild.js';
import { gebiet, zugaengeErgaenzen } from '../teile/organisation.js';

Object.assign(EB, {
  orte: () => zustand.einst.orte || [],
  lies: (n, frisch) => lies(zustand.wurzel, n, frisch),
  dienste: zugaengeErgaenzen,
  gebiet: () => gebiet(),
  schreibe: (n, t) => schreibe(zustand.wurzel, n, t).then(() => parent.Huelle?.grundlagenGeaendert('feuerwehrplan')),
  geaendert() {
    if (zustand.doc && !$('v-edit').hidden) {
      eigenschaften();
      male();
    }
  },
  probe: () => (zustand.doc && !$('v-edit').hidden ? ebBlatt(zustand.blatt.karte) : null)
});
export const ebBlatt = k =>
    ebUm(
      [
        [0, 0],
        [BW, 0],
        [BW, BH],
        [0, BH]
      ].map(p => lv(auf(p, k)))
    ),
  ebAuf = k => p => ab(wgs(p[0], p[1]), k);
