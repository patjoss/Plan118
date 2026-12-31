/* ---------- Befehle für die Auswahl im Karteneditor ---------- */
import { $, klon, neueId } from '../grund.js';
import { KE, keHinweis, keMal, keNachladen, keNeu, keWahl, keWahlen } from './editor.js';
import { keSicht } from './ansicht.js';
import { leisteStand } from './leiste.js';
import { beweglich, halb, keRahmen, mitte, vereint } from './rahmen.js';
import { SYM } from '../../teile/signaturen.js';

export const GR = [0.2, 2.5];
export const inGrenzen = g => Math.max(GR[0], Math.min(GR[1], Math.round(g * 20) / 20));
/* Rückgängig. Gleiche Handgriffe kurz nacheinander (g) zählen als einer */
export function keMerke(g = '') {
  const t = Date.now();
  if (!g || g !== KE.grund || t - KE.zeit > 1500) {
    KE.zurueck.push(JSON.stringify(KE.k));
    if (KE.zurueck.length > 60) KE.zurueck.shift();
  }
  KE.vor = [];
  KE.grund = g;
  KE.zeit = t;
  keStapel();
}
export function keStapel() {
  leisteStand();
}
function schritt(von, nach) {
  if (!von.length || KE.zug) return;
  nach.push(JSON.stringify(KE.k));
  KE.k = JSON.parse(von.pop());
  KE.grund = '';
  KE.gew = KE.gew.filter(id => KE.k.el.some(e => e.id === id));
  keNeu();
  keNachladen();
}
export const keUndo = () => schritt(KE.zurueck, KE.vor),
  keRedo = () => schritt(KE.vor, KE.zurueck);

export function keWeg() {
  if (!KE.gew.length) return;
  keMerke();
  KE.k.el = KE.k.el.filter(e => !KE.gew.includes(e.id));
  KE.gew = [];
  keNeu();
}
export const alleWaehlen = () => {
  KE.gew = KE.k.el.map(e => e.id);
  keNeu();
};
// Das Ziel einer einzelnen Beschriftung bleibt am Ort, in einer Gruppe wandert es mit
export function verschiebe(e, alt, [dx, dy], mitZiel) {
  const m = q => [q[0] + dx, q[1] + dy];
  if (alt.p) e.p = m(alt.p);
  if (alt.pts) e.pts = alt.pts.map(m);
  if (alt.ziel && mitZiel) e.ziel = m(alt.ziel);
}
const inKarte = ([x, y]) => [x / keSicht().m, -y / keSicht().m];
function dazu(l) {
  KE.k.el.push(...l);
  KE.gew = l.map(e => e.id);
  keNeu();
}
export const abzug = l => l.map(e => ({ ...klon(e), id: neueId() }));
export function duplizieren() {
  const l = abzug(beweglich()),
    d = KE.k.b * 0.03;
  if (!l.length) return;
  keMerke();
  for (const e of l) verschiebe(e, e, [d, -d], l.length > 1);
  dazu(l);
}
let ablage = null; // bleibt beim Wechsel in eine andere Karte
export const hatAblage = () => !!ablage;
export function kopieren() {
  const l = beweglich();
  if (!l.length) return;
  ablage = { el: klon(l), m: keSicht().auf(mitte(vereint(l.map(e => keRahmen(e))))), b: KE.k.b, karte: KE.karte };
  keHinweis(
    l.length === 1 ? 'Kopiert. Mit Ctrl+V einfügen, auch in einer anderen Karte.' : `${l.length} Zeichen kopiert.`
  );
}
export function ausschneiden() {
  if (!beweglich().length) return;
  kopieren();
  KE.gew = beweglich().map(e => e.id);
  keWeg();
}
// Ohne Stelle: in derselben Karte leicht versetzt, in einer anderen in der Mitte
export function einsetzen(p) {
  if (!ablage) return;
  keMerke();
  const l = abzug(ablage.el),
    gleich = ablage.karte === KE.karte,
    f = gleich ? 1 : KE.k.b / ablage.b,
    d = KE.k.b * 0.03,
    z = p || (gleich ? [ablage.m[0] + d, ablage.m[1] - d] : [KE.k.e, KE.k.n]),
    um = q => [z[0] + (q[0] - ablage.m[0]) * f, z[1] + (q[1] - ablage.m[1]) * f];
  for (const e of l) {
    for (const s of ['p', 'ziel']) if (e[s]) e[s] = um(e[s]);
    if (e.pts) e.pts = e.pts.map(um);
  }
  if (gleich) ablage = { ...ablage, el: klon(l), m: z };
  dazu(l);
}
export function reihenfolge(vorne) {
  if (!KE.gew.length) return;
  keMerke();
  const l = keWahlen(),
    r = KE.k.el.filter(e => !l.includes(e));
  KE.k.el = vorne ? [...r, ...l] : [...l, ...r];
  keMal();
}
export function ruecken(d) {
  const l = beweglich();
  if (!l.length) return;
  keMerke('pfeil' + KE.gew);
  const o = inKarte(d.map(n => n * devicePixelRatio));
  for (const e of l) verschiebe(e, e, o, l.length > 1);
  keMal();
}
export function drehen(w) {
  const l = keWahlen().filter(e => SYM[e.typ]?.dreh);
  if (!l.length) return;
  keMerke('drehen');
  for (const e of l) e.rot = ((e.rot || 0) + w + 360) % 360;
  keNeu();
}
export function ausrichten(wie) {
  const l = beweglich().map(e => ({ e, h: keRahmen(e) }));
  if (l.length < 2) return;
  keMerke();
  const g = vereint(l.map(q => q.h)),
    [gx, gy] = mitte(g),
    hin = (q, x, y) => verschiebe(q.e, q.e, inKarte([x, y]), true);
  if (wie === 'vx' || wie === 'vy') {
    const i = wie === 'vx' ? 0 : 1,
      m = q => mitte(q.h)[i];
    l.sort((a, b) => m(a) - m(b));
    const a = m(l[0]),
      w = (m(l.at(-1)) - a) / (l.length - 1);
    l.forEach((q, n) => {
      const d = a + n * w - m(q);
      hin(q, i ? 0 : d, i ? d : 0);
    });
  } else
    for (const q of l) {
      const h = q.h,
        [x, y] = mitte(h);
      hin(
        q,
        ...{
          l: [g.l - h.l, 0],
          m: [gx - x, 0],
          r: [g.r - h.r, 0],
          o: [0, g.o - h.o],
          z: [0, gy - y],
          u: [0, g.u - h.u]
        }[wie]
      );
    }
  keMal();
}

/* ---------- Text direkt auf der Karte ---------- */
let schreibt = null;
// Beschriftungen und Zeichen, die ein Wort tragen, zum Beispiel ein Wegweiser
export const mitText = e => e?.art === 'text' || (e?.art === 'sym' && SYM[e.typ]?.text != null);
export function textBearbeiten(e, neu) {
  if (!mitText(e)) return;
  textFertig();
  const f = $('ke-schreiben'),
    c = $('ke-c'),
    b = c.getBoundingClientRect(),
    r = $('ke-flaeche').getBoundingClientRect(),
    [x, y] = keSicht().ab(e.p),
    [, h] = halb(e),
    t = e.text || (e.art === 'sym' ? SYM[e.typ].text : ''),
    z = e.art === 'sym' ? 2 : t.split('\n').length;
  schreibt = { id: e.id, neu, gemerkt: neu };
  f.value = t;
  f.maxLength = e.art === 'sym' ? 12 : 200;
  f.style.left = b.left - r.left + x / devicePixelRatio + 'px';
  f.style.top = b.top - r.top + y / devicePixelRatio + 'px';
  f.style.fontSize = Math.max(14, Math.min(60, (2 * h) / devicePixelRatio / z / 1.35)) + 'px';
  f.hidden = false;
  f.focus();
  f.select();
}
export function textEingabe() {
  const e = schreibt && KE.k?.el.find(x => x.id === schreibt.id);
  if (!e) return;
  if (!schreibt.gemerkt) {
    keMerke();
    schreibt.gemerkt = true;
  }
  e.text = $('ke-schreiben').value;
  keMal();
}
export function textFertig() {
  if (!schreibt) return;
  const { id, neu } = schreibt,
    e = KE.k?.el.find(x => x.id === id);
  schreibt = null;
  $('ke-schreiben').hidden = true;
  if (!e) return;
  if (e.art === 'text' && !e.text.trim()) {
    if (!neu && !KE.zurueck.length) keMerke();
    KE.k.el = KE.k.el.filter(x => x !== e);
    KE.gew = KE.gew.filter(x => x !== id);
  }
  keNeu();
}
// Doppelklick: Text direkt auf der Karte, sonst das erste Feld rechts
export function bearbeiten() {
  const e = keWahl();
  if (mitText(e)) textBearbeiten(e);
  else if (e) $('ke-eigen').querySelector('input:not([type="range"], [type="checkbox"])')?.select();
}
