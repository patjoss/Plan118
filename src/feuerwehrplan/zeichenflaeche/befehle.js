/* ---------- Befehle für die Auswahl ---------- */
import { sichtbar } from '../abschnitte.js';
import { eigenschaften } from '../eigenschaften.js';
import { ab, auf, setzeOrt, sicht } from '../geometrie.js';
import { melde, neueId } from '../grund.js';
import { merke } from '../plan.js';
import { hoeheHolen } from '../swisstopo.js';
import { waehle, waehleAlle } from './auswahl.js';
import { huelle, male, vereint } from './schirm.js';
import { verschiebeUm } from './zeiger.js';
import { zustand } from '../zustand.js';
import { SYM } from '../../teile/signaturen.js';

export function loeschen() {
  if (!zustand.gewaehlt.length) return;
  merke();
  const w = new Set(zustand.gewaehlt),
    ids = new Set(zustand.gewaehlt.map(e => e.id));
  zustand.doc.elemente = zustand.doc.elemente.filter(x => !w.has(x));
  for (const b of zustand.doc.blaetter) b.aus = b.aus.filter(i => !ids.has(i));
  zustand.ueber = null;
  waehle(null);
}
export function kopie(e) {
  const n = structuredClone(sicht(e, zustand.blatt));
  delete n.orte;
  n.id = neueId();
  return n;
}
const verschoben = (e, d) => {
  verschiebeUm([{ e, b: structuredClone(e) }], d);
  if (e.ziel) {
    const q = ab(e.ziel, zustand.blatt.karte);
    e.ziel = auf([q[0] + d[0], q[1] + d[1]], zustand.blatt.karte);
  }
  return e;
};
export function duplizieren() {
  if (!zustand.gewaehlt.length) return;
  merke();
  const n = zustand.gewaehlt.map(e => verschoben(kopie(e), [18, 18]));
  zustand.doc.elemente.push(...n);
  waehleAlle(n);
  n.forEach(e => hoeheHolen(e));
}
export function kopieren() {
  if (!zustand.gewaehlt.length) return;
  zustand.ablage = zustand.gewaehlt.map(e => {
    const n = structuredClone(sicht(e, zustand.blatt));
    delete n.orte;
    return n;
  });
  zustand.ablageBlatt = zustand.blatt.id;
  melde(
    zustand.ablage.length === 1
      ? 'Kopiert. Mit Ctrl+V einfügen, auch auf einem anderen Blatt.'
      : `${zustand.ablage.length} Elemente kopiert.`
  );
}
export function ausschneiden() {
  kopieren();
  loeschen();
}
export function einsetzen(p) {
  if (!zustand.ablage.length) return;
  merke();
  const n = zustand.ablage.map(e => ({
    ...structuredClone(e),
    id: neueId(),
    abschnitt: zustand.doc.abschnitte.some(f => f.id === e.abschnitt) ? e.abschnitt : '',
    ...(e.nurBlatt ? { nurBlatt: zustand.blatt.id } : {})
  }));
  if (p) {
    const h = vereint(n.map(huelle));
    n.forEach(e => verschoben(e, [p[0] - (h.l + h.r) / 2, p[1] - (h.o + h.u) / 2]));
  } else if (zustand.ablageBlatt === zustand.blatt.id) n.forEach(e => verschoben(e, [18, 18]));
  // Auf einem Abschnittsblatt muss das Eingefügte auch sichtbar sein
  for (const e of n)
    if (!sichtbar(e, zustand.blatt) || sichtbar(e, zustand.blatt) < 1)
      e.abschnitt = zustand.blatt.abschnitte?.length === 1 ? zustand.blatt.abschnitte[0] : '';
  zustand.doc.elemente.push(...n);
  zustand.ablage = n.map(e => structuredClone(e));
  zustand.ablageBlatt = zustand.blatt.id;
  waehleAlle(n);
}
export function reihenfolge(vorne) {
  if (!zustand.gewaehlt.length) return;
  merke();
  const w = new Set(zustand.gewaehlt),
    l = zustand.doc.elemente.filter(e => w.has(e)),
    r = zustand.doc.elemente.filter(e => !w.has(e));
  zustand.doc.elemente = vorne ? [...r, ...l] : [...l, ...r];
  male();
}
export function ausblenden() {
  merke();
  for (const e of zustand.gewaehlt) if (!zustand.blatt.aus.includes(e.id)) zustand.blatt.aus.push(e.id);
  waehle(null);
}
export function drehen(w) {
  const l = zustand.gewaehlt.filter(e => SYM[e.typ]?.dreh);
  if (!l.length) return;
  merke('drehen');
  for (const e of l) setzeOrt(e, { rot: ((sicht(e, zustand.blatt).rot || 0) + w + 360) % 360 });
  eigenschaften();
  male();
}
export function ruecken(d) {
  merke(zustand.gewaehlt.map(e => e.id) + 'pfeil');
  verschiebeUm(
    zustand.gewaehlt.map(e => ({ e, b: structuredClone(sicht(e, zustand.blatt)) })),
    d
  );
  male();
}
export function ausrichten(wie) {
  const l = zustand.gewaehlt.filter(e => !e.pts).map(e => ({ e, h: huelle(sicht(e, zustand.blatt)) }));
  if (l.length < 2) return;
  merke();
  const g = vereint(l.map(q => q.h)),
    hin = (q, x, y) => verschiebeUm([{ e: q.e, b: structuredClone(sicht(q.e, zustand.blatt)) }], [x, y]);
  if (wie === 'vx' || wie === 'vy') {
    const x = wie === 'vx',
      m = q => (x ? (q.h.l + q.h.r) / 2 : (q.h.o + q.h.u) / 2);
    l.sort((a, b) => m(a) - m(b));
    const a = m(l[0]),
      s = (m(l.at(-1)) - a) / (l.length - 1);
    l.forEach((q, i) => {
      const d = a + i * s - m(q);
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
export function punktWeg(i) {
  if (!zustand.wahl?.pts || zustand.wahl.pts.length <= (zustand.wahl.art === 'flaeche' ? 3 : 2))
    return melde('Mehr Punkte lassen sich nicht löschen.');
  merke();
  zustand.wahl.pts.splice(i, 1);
  hoeheHolen(zustand.wahl);
  eigenschaften();
  male();
}
