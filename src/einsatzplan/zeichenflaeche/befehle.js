/* ---------- Befehle für die Auswahl ---------- */
import { melde } from '../grund.js';
import { FB, FH, symbole } from './ansicht.js';
import { drehbar, huelle, vereint } from './auswahl.js';
import { symZeigen } from './karte.js';
import { symLeiste } from './leiste.js';
import { male } from './schirm.js';
import { merke } from './verlauf.js';
import { verschiebeUm } from './zeiger.js';
import { zustand } from '../zustand.js';

export function loeschen() {
  if (!zustand.gew.length) return;
  merke();
  zustand.doc.karte.symbole = symbole().filter(s => !zustand.gew.includes(s));
  zustand.ueber = null;
  zustand.gew = [];
  symZeigen();
}
function zEinfuegen(n) {
  symbole().push(...n);
  zustand.gew = n;
  symZeigen();
}
export const ohneObjekt = l => l.filter(s => s.typ !== 'objekt'); // Den Objektpunkt gibt es nur einmal
export function duplizieren() {
  const n = ohneObjekt(zustand.gew).map(s => structuredClone(s));
  if (!n.length) return;
  merke();
  verschiebeUm(
    n.map(s => ({ s, b: { ...s } })),
    [18, 18]
  );
  zEinfuegen(n);
}
export function kopieren() {
  const l = ohneObjekt(zustand.gew);
  if (!l.length) return;
  zustand.ablage = structuredClone(l);
  zustand.ablagePlan = zustand.doc.nr;
  melde(l.length === 1 ? 'Kopiert. Mit Ctrl+V einfügen.' : `${l.length} Zeichen kopiert.`);
}
export function ausschneiden() {
  kopieren();
  loeschen();
}
export function einsetzen(p) {
  if (!zustand.ablage.length) return;
  merke();
  const n = structuredClone(zustand.ablage),
    b = n.map(s => ({ s, b: { ...s } }));
  if (!p && zustand.ablagePlan !== zustand.doc.nr)
    p = [(FB / 2 - zustand.VX) / zustand.S, (FH / 2 - zustand.VY) / zustand.S];
  if (p) {
    const h = vereint(n.map(huelle));
    verschiebeUm(b, [p[0] - (h.l + h.r) / 2, p[1] - (h.o + h.u) / 2]);
  } else verschiebeUm(b, [18, 18]);
  zustand.ablage = structuredClone(n);
  zustand.ablagePlan = zustand.doc.nr;
  zEinfuegen(n);
}
export function reihenfolge(vorne) {
  if (!zustand.gew.length) return;
  merke();
  const l = symbole().filter(s => zustand.gew.includes(s)),
    r = symbole().filter(s => !zustand.gew.includes(s));
  zustand.doc.karte.symbole = vorne ? [...r, ...l] : [...l, ...r];
  male();
}
export function drehen(w) {
  const l = zustand.gew.filter(drehbar);
  if (!l.length) return;
  merke('drehen');
  for (const s of l) s.rot = ((s.rot || 0) + w + 360) % 360;
  symLeiste();
  male();
}
export function ruecken(d) {
  merke('pfeil' + zustand.gew.map(s => symbole().indexOf(s)));
  verschiebeUm(
    zustand.gew.map(s => ({ s, b: { ...s } })),
    d
  );
  male();
}
export function ausrichten(wie) {
  const l = zustand.gew.map(s => ({ s, h: huelle(s) }));
  if (l.length < 2) return;
  merke();
  const g = vereint(l.map(q => q.h)),
    hin = (q, x, y) => verschiebeUm([{ s: q.s, b: { ...q.s } }], [x, y]);
  if (wie === 'vx' || wie === 'vy') {
    const x = wie === 'vx',
      m = q => (x ? (q.h.l + q.h.r) / 2 : (q.h.o + q.h.u) / 2);
    l.sort((a, b) => m(a) - m(b));
    const a = m(l[0]),
      w = (m(l.at(-1)) - a) / (l.length - 1);
    l.forEach((q, i) => {
      const d = a + i * w - m(q);
      hin(q, x ? d : 0, x ? 0 : d);
    });
  } else
    for (const q of l) {
      const h = q.h;
      hin(
        q,
        ...{
          l: [g.l - h.l, 0],
          m: [(g.l + g.r - h.l - h.r) / 2, 0],
          r: [g.r - h.r, 0],
          o: [0, g.o - h.o],
          z: [0, (g.o + g.u - h.o - h.u) / 2],
          u: [0, g.u - h.u]
        }[wie]
      );
    }
  male();
}
