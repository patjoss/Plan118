import { EB } from '../teile/ebenen/anschluss.js';
import { ebAktiv } from '../teile/ebenen/grund.js';
import { bausteineZeigen } from './bausteine.js';
import { $ } from './grund.js';
import { dirty } from './plan.js';
import { lies, schreibe } from './planliste.js';
import { BW, ab, auf } from './zeichenflaeche/ansicht.js';
import { male } from './zeichenflaeche/schirm.js';
import { zustand } from './zustand.js';
import { ebUm } from '../teile/ebenen/bild.js';
import { ebenenFelder } from '../teile/ebenen/felder.js';
import { gebiet, zugaengeErgaenzen } from '../teile/organisation.js';

// Kartenebenen pro Plan (Bausteine in ebenen.js, in allen Kartentools gleich)
Object.assign(EB, {
  orte: () => zustand.einst.orte || [],
  lies: (n, frisch) => lies(zustand.wurzel, n, frisch),
  dienste: zugaengeErgaenzen,
  gebiet: () => gebiet(),
  schreibe: (n, t) => {
    if (n === 'einstellungen.json') zustand.einst.ebenen = JSON.parse(t).ebenen;
    return schreibe(zustand.wurzel, n, t).then(() => parent.Huelle?.grundlagenGeaendert('einsatzplan'));
  },
  geaendert() {
    if (zustand.doc && !$('v-edit').hidden) {
      ebenenZeigen();
      bausteineZeigen();
      male();
    }
  },
  probe: () => (zustand.doc && !$('v-edit').hidden ? ebBlatt(zustand.doc.karte, zustand.BH) : null)
});
export const ebLvAuf = (p, k) => proj4('EPSG:4326', 'EPSG:2056', auf(p, k)),
  ebAuf = k => p => ab(proj4('EPSG:2056', 'EPSG:4326', p), k);
export const ebBlatt = (k, H) => {
  const d = (H - zustand.BH) / 2;
  return ebUm(
    [
      [0, -d],
      [BW, -d],
      [BW, zustand.BH + d],
      [0, zustand.BH + d]
    ].map(p => ebLvAuf(p, k))
  );
}; // auf() rechnet mit der Höhe BH
export function ebenenZeigen() {
  const n = ebAktiv(zustand.doc.karte.ebenen).length;
  $('eb-titel').textContent = 'Kartenebenen' + (n ? ` (${n} eingeschaltet)` : '');
  $('eb-felder').replaceChildren(
    ...ebenenFelder(zustand.doc.karte.ebenen, v => {
      zustand.doc.karte.ebenen = v;
      dirty();
      ebenenZeigen();
      male();
    }).slice(1)
  );
}
