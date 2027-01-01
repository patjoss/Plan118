/* ---------- Zeiger ---------- */
import { paletteStand } from '../blaetter.js';
import { eigenschaften } from '../eigenschaften.js';
import { schriftOrt } from '../elemente.js';
import { PT, ab, abstandMerken, auf, laenge, masstab, setzeOrt, sicht } from '../geometrie.js';
import { $, lauf, melde } from '../grund.js';
import { merke } from '../plan.js';
import { hoeheHolen, hydrantBeschriften } from '../swisstopo.js';
import { ansichtSetzen, zoomen } from './ansicht.js';
import { alleSichtbaren, waehle, waehleAlle } from './auswahl.js';
import { kopie } from './befehle.js';
import { einfuegen, neuesElement, setzeHin, textFertig } from './einsetzen.js';
import { alleTreffer, ausrichtFang, fang, naheHydrant, planPunkt, rahmenPunkt, treffer } from './fang.js';
import { hinweis } from './karte.js';
import { menuAuf, menuZu } from './leiste.js';
import { zuletztMerken } from './palette.js';
import { griffe, huelle, kasten, male, vereint } from './schirm.js';
import { zustand } from '../zustand.js';
import { SYM } from '../../teile/signaturen.js';
import { LINIEN } from '../../teile/zeichen.js';

const finger = new Map();
let gekniffen = null;
const fassen = ev => {
  try {
    $('ebene').setPointerCapture(ev.pointerId);
  } catch {}
};
// Leitungen und Hinweispfeile, die an einem bewegten Zeichen enden, kommen mit
function angehaengt(l) {
  const r = [],
    k = zustand.blatt.karte;
  for (const s of l) {
    if (s.art !== 'sym' || SYM[s.typ].kreis || s.orte?.[zustand.blatt.id]) continue;
    const b = kasten(s),
      bb = { ...b, w: b.w + 12 / zustand.S, h: b.h + 12 / zustand.S },
      in_ = ll => {
        const p = ab(ll, k),
          c = Math.cos(-b.rot),
          n = Math.sin(-b.rot),
          x = p[0] - b.X,
          y = p[1] - b.Y;
        return Math.abs(x * c - y * n) <= bb.w / 2 && Math.abs(x * n + y * c) <= bb.h / 2;
      };
    for (const e of alleSichtbaren()) {
      if (l.includes(e)) continue;
      if (e.art === 'linie')
        for (const i of [0, e.pts.length - 1])
          if (in_(e.pts[i]) && !r.some(q => q.e === e && q.i === i)) r.push({ e, i, p: [...e.pts[i]] });
      if (e.ziel && in_(e.ziel) && !r.some(q => q.e === e)) r.push({ e, i: -1, p: [...e.ziel] });
    }
  }
  return r;
}
function schiebeStart(p, t, ev) {
  return {
    art: 'schieben',
    e: t.e,
    von: p,
    neu: true,
    klon: ev.ctrlKey || ev.metaKey,
    bilder: null,
    shift: ev.shiftKey
  };
}
function schiebeLos() {
  if (zustand.zug.klon) {
    const n = zustand.gewaehlt.map(kopie);
    zustand.doc.elemente.push(...n);
    waehleAlle(n);
  }
  zustand.zug.bilder = zustand.gewaehlt.map(e => ({ e, b: structuredClone(sicht(e, zustand.blatt)) }));
  zustand.zug.mit = zustand.zug.klon ? [] : angehaengt(zustand.gewaehlt);
  const fest = zustand.gewaehlt.filter(e => !e.pts);
  zustand.zug.huelle = fest.length ? vereint(fest.map(e => huelle(sicht(e, zustand.blatt)))) : null;
  zustand.zug.ausser = new Set([...zustand.gewaehlt]);
}
export function verschiebeUm(bilder, d, mit = []) {
  const k = zustand.blatt.karte,
    v = ll => {
      const q = ab(ll, k);
      return auf([q[0] + d[0], q[1] + d[1]], k);
    };
  for (const { e, b } of bilder) {
    if (b.pts) {
      e.pts = b.pts.map(v);
      if (b.lp) setzeOrt(e, { lp: v(b.lp) });
    } else {
      const [lon, lat] = v([b.lon, b.lat]);
      setzeOrt(e, { lon, lat });
    }
  }
  for (const m of mit) {
    if (m.i < 0) m.e.ziel = v(m.p);
    else m.e.pts[m.i] = v(m.p);
  }
  for (const { e } of bilder) abstandMerken(e, zustand.blatt);
}
export function runter(ev) {
  menuZu();
  textFertig();
  $('ebene').focus({ preventScroll: true });
  const p = planPunkt(ev),
    r = rahmenPunkt(ev);
  if (ev.pointerType === 'touch') {
    finger.set(ev.pointerId, r);
    if (finger.size === 2) {
      if (zustand.zug?.art !== 'zeichnen') zustand.zug = null;
      const [a, b] = [...finger.values()];
      gekniffen = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] };
      fassen(ev);
      return;
    }
  }
  if (ev.button === 2 && zustand.zug?.art === 'zeichnen') return fertig();
  if (ev.button || zustand.raum || zustand.hand) {
    zug0 = zustand.zug?.art === 'zeichnen' ? zustand.zug : null;
    zustand.zug = { art: 'ansicht', r, VX: zustand.VX, VY: zustand.VY, rechts: ev.button === 2 };
    fassen(ev);
    $('ebene').style.cursor = 'grabbing';
    return;
  }
  if (zustand.zug?.art === 'zeichnen') {
    const l = zustand.zug.e.pts.at(-1),
      a = ab(l, zustand.blatt.karte);
    if (zustand.zug.zu) return fertig();
    const q = fang(p, zustand.zug.e, ev, l);
    if (Math.hypot(a[0] - p[0], a[1] - p[1]) > 3 / zustand.S) zustand.zug.e.pts.push(q);
    male();
    return;
  }
  if (zustand.setzen) {
    if (zustand.setzen.art === 'sym' || zustand.setzen.art === 'text') {
      setzeHin(p, ev.shiftKey || zustand.setzen.dauer);
      return;
    }
    if (zustand.setzen.art === 'hydrant') {
      const h = naheHydrant(p, 18);
      if (!h) return melde('Hier ist kein Hydrant. Setze das Zeichen «Hydrant», wenn einer fehlt.', true);
      lauf(hydrantBeschriften)(h);
      return;
    }
    const e = neuesElement({ art: zustand.setzen.art, typ: zustand.setzen.typ, pts: [] });
    if (zustand.setzen.art === 'linie') {
      const d = LINIEN[zustand.setzen.typ];
      Object.assign(e, { kurve: !!d.kurve, mass: !!d.mass, hoeheZeigen: !!d.mass });
    }
    zuletztMerken(zustand.setzen);
    zustand.zug = { art: 'zeichnen', e, start: p, r0: r, dauer: zustand.setzen.dauer ? zustand.setzen : null };
    e.pts.push(fang(p, e, ev));
    zustand.setzen = null;
    zustand.gewaehlt = [];
    zustand.wahl = null;
    fassen(ev);
    hinweis();
    male();
    return;
  }
  if (zustand.wahl && !ev.shiftKey && !ev.ctrlKey) {
    const g = griffAn(p);
    if (g) {
      const s = sicht(zustand.wahl, zustand.blatt);
      merke();
      if (g.art === 'neu') zustand.wahl.pts.splice(g.i, 0, auf(g.p, zustand.blatt.karte));
      zustand.zug = { art: g.art === 'neu' ? 'punkt' : g.art, i: g.i, e: zustand.wahl };
      if (g.art === 'ecke') {
        const b = kasten(s);
        zustand.zug.b = b;
        zustand.zug.gr = zustand.wahl.gr || 1;
        zustand.zug.d = Math.hypot(g.p[0] - b.X, g.p[1] - b.Y);
      }
      // Die Nummer bleibt, wo sie ist, nur ihre Spitze bewegt sich
      if (g.art === 'ziel') setzeOrt(zustand.wahl, { lon: s.lon, lat: s.lat });
      fassen(ev);
      return;
    }
  }
  const alle = alleTreffer(p);
  let t = alle.find(t => zustand.gewaehlt.includes(t.e)) || alle[0];
  if (ev.altKey && alle.length > 1) t = alle[(alle.findIndex(t => zustand.gewaehlt.includes(t.e)) + 1) % alle.length]; // Alt: das nächste darunter
  if (!t) {
    zustand.zug =
      ev.pointerType === 'touch'
        ? { art: 'ansicht', r, VX: zustand.VX, VY: zustand.VY, leer: true }
        : { art: 'rahmen', von: p, dazu: ev.shiftKey ? [...zustand.gewaehlt] : [] };
    fassen(ev);
    return;
  }
  if (ev.shiftKey) {
    waehleAlle(zustand.gewaehlt.includes(t.e) ? zustand.gewaehlt.filter(e => e !== t.e) : [...zustand.gewaehlt, t.e]);
    return;
  }
  if (!zustand.gewaehlt.includes(t.e)) waehle(t.e);
  zustand.zug =
    t.t === 'schrift' && zustand.gewaehlt.length === 1
      ? { art: 'schrift', e: t.e, von: p, so: schriftOrt(sicht(t.e, zustand.blatt), zustand.blatt.karte), neu: true }
      : schiebeStart(p, t, ev);
  fassen(ev);
}
let zug0 = null; // angefangene Linie, während die Ansicht verschoben wird
export const griffAn = p =>
  griffe(zustand.wahl)
    .map(g => ({ ...g, d: Math.hypot(g.p[0] - p[0], g.p[1] - p[1]) }))
    .filter(g => g.d < 9 / zustand.S)
    .sort((a, b) => (a.art === 'neu') - (b.art === 'neu') || a.d - b.d)[0];
const ZEIGER = { punkt: 'grab', neu: 'copy', ziel: 'grab', dreh: 'grab', ecke: 'nwse-resize' };
export function bewegt(ev) {
  const p = planPunkt(ev),
    r = rahmenPunkt(ev),
    k = zustand.blatt.karte,
    stil = $('ebene').style;
  if (finger.has(ev.pointerId)) {
    finger.set(ev.pointerId, r);
    if (gekniffen && finger.size === 2) {
      const [a, b] = [...finger.values()],
        d = Math.hypot(a[0] - b[0], a[1] - b[1]),
        m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      zustand.VX += m[0] - gekniffen.m[0];
      zustand.VY += m[1] - gekniffen.m[1];
      zoomen(d / gekniffen.d, ...m);
      gekniffen = { d, m };
      return;
    }
  }
  if (!zustand.zug) {
    if (zustand.setzen) {
      zustand.geist = p;
      stil.cursor = zustand.setzen.art === 'sym' || zustand.setzen.art === 'text' ? 'none' : 'crosshair';
      male();
      return;
    }
    const g = zustand.wahl && griffAn(p),
      t = g ? null : treffer(p);
    stil.cursor =
      zustand.raum || zustand.hand
        ? 'grab'
        : g
          ? g.art === 'ecke' && g.i % 2
            ? 'nesw-resize'
            : ZEIGER[g.art]
          : t
            ? 'move'
            : 'default';
    if (zustand.ueber !== (t?.e || null)) {
      zustand.ueber = t?.e || null;
      male();
    }
    return;
  }
  const e = zustand.zug.e;
  if (zustand.zug.art === 'ansicht') {
    if (Math.hypot(r[0] - zustand.zug.r[0], r[1] - zustand.zug.r[1]) > 3) zustand.zug.bewegt = true;
    if (zustand.zug.bewegt)
      ansichtSetzen(zustand.S, zustand.zug.VX + r[0] - zustand.zug.r[0], zustand.zug.VY + r[1] - zustand.zug.r[1]);
    return;
  }
  if (zustand.zug.art === 'zeichnen') {
    const s = zustand.zug.e.art === 'flaeche' && zustand.zug.e.pts.length > 2 && ab(zustand.zug.e.pts[0], k);
    zustand.zug.zu = !!s && Math.hypot(s[0] - p[0], s[1] - p[1]) < 10 / zustand.S;
    zustand.zug.maus = zustand.zug.zu ? zustand.zug.e.pts[0] : fang(p, zustand.zug.e, ev, zustand.zug.e.pts.at(-1));
    stil.cursor = 'crosshair';
    male();
    return;
  }
  if (zustand.zug.art === 'rahmen') {
    if (zustand.zug.bis || Math.hypot(p[0] - zustand.zug.von[0], p[1] - zustand.zug.von[1]) > 4 / zustand.S)
      zustand.zug.bis = p;
    male();
    return;
  }
  if (zustand.zug.neu) {
    if (Math.hypot(p[0] - zustand.zug.von[0], p[1] - zustand.zug.von[1]) < 3 / zustand.S) return;
    merke();
    zustand.zug.neu = false;
    if (zustand.zug.art === 'schieben') schiebeLos();
  }
  zustand.zug.maus0 = p;
  zustand.zug.text = '';
  if (zustand.zug.art === 'punkt') {
    e.pts[zustand.zug.i] = fang(p, e, ev, e.pts[zustand.zug.i - 1] || e.pts[zustand.zug.i + 1]);
    if (e.art === 'linie') zustand.zug.text = Math.round(laenge(e)) + ' m';
  } else if (zustand.zug.art === 'ziel') {
    e.ziel = auf(p, k);
    abstandMerken(e, zustand.blatt);
  } else if (zustand.zug.art === 'ecke') {
    const b = zustand.zug.b;
    if (SYM[e.typ]?.kreis) {
      const m = Math.max(Math.abs(p[0] - b.X), Math.abs(p[1] - b.Y)) * masstab(k) * PT;
      e.r = Math.max(5, ev.altKey ? Math.round(m) : Math.round(m / 5) * 5);
      zustand.zug.text = 'Radius ' + e.r + ' m';
    } else if (SYM[e.typ]?.masse) {
      const c = Math.cos(-b.rot),
        s = Math.sin(-b.rot),
        x = p[0] - b.X,
        y = p[1] - b.Y,
        m = masstab(k) * PT;
      e.l = Math.max(1, Math.round(Math.abs(x * c - y * s) * 2 * m * 2) / 2);
      e.b = Math.max(1, Math.round(Math.abs(x * s + y * c) * 2 * m * 2) / 2);
      zustand.zug.text = `${e.l} × ${e.b} m`;
    } else {
      e.gr =
        Math.round(
          Math.max(0.2, Math.min(3, (zustand.zug.gr * Math.hypot(p[0] - b.X, p[1] - b.Y)) / zustand.zug.d)) * 20
        ) / 20;
      zustand.zug.text = Math.round(e.gr * 100) + ' %';
    }
  } else if (zustand.zug.art === 'dreh') {
    const b = kasten(sicht(e, zustand.blatt));
    let w = (Math.atan2(p[0] - b.X, b.Y - p[1]) * 180) / Math.PI;
    if (ev.shiftKey) w = Math.round(w / 15) * 15;
    else if (!ev.altKey) {
      const n = Math.round(w / 45) * 45;
      if (Math.abs(w - n) < 4) w = n;
    }
    const rot = Math.round((w + 360) % 360) % 360;
    setzeOrt(e, { rot });
    zustand.zug.text = rot + '°';
  } else {
    let d = [p[0] - zustand.zug.von[0], p[1] - zustand.zug.von[1]];
    zustand.linienHilfe = [];
    if (zustand.zug.art === 'schrift')
      setzeOrt(e, { lp: auf([zustand.zug.so[0] + d[0], zustand.zug.so[1] + d[1]], k) });
    else {
      if (ev.shiftKey) d = Math.abs(d[0]) > Math.abs(d[1]) ? [d[0], 0] : [0, d[1]];
      else if (!ev.altKey && zustand.zug.huelle) d = ausrichtFang(zustand.zug.huelle, d, zustand.zug.ausser);
      verschiebeUm(zustand.zug.bilder, d, zustand.zug.mit);
    }
  }
  male();
}
export function hoch(ev) {
  finger.delete(ev.pointerId);
  if (finger.size < 2) gekniffen = null;
  if (!zustand.zug) return;
  const z = zustand.zug,
    p = planPunkt(ev);
  zustand.linienHilfe = [];
  if (z.art === 'zeichnen') {
    // Ziehen ergibt sofort eine Linie mit zwei Punkten
    const q = rahmenPunkt(ev);
    if (z.start && Math.hypot(q[0] - z.r0[0], q[1] - z.r0[1]) > 14) {
      z.e.pts.push(fang(p, z.e, ev, z.e.pts[0]));
      if (z.e.art === 'linie') {
        z.start = null;
        return fertig();
      }
    }
    z.start = null;
    male();
    return;
  }
  zustand.zug = null;
  if (z.art === 'ansicht') {
    zustand.zug = zug0;
    zug0 = null;
    $('ebene').style.cursor = '';
    if (z.rechts && !z.bewegt) menuAuf(ev, p);
    else if (z.leer && !z.bewegt) waehle(null);
    male();
    return;
  }
  if (z.art === 'rahmen') {
    if (!z.bis) return waehleAlle(z.dazu);
    const [a, b] = [z.von, z.bis],
      q = { l: Math.min(a[0], b[0]), r: Math.max(a[0], b[0]), o: Math.min(a[1], b[1]), u: Math.max(a[1], b[1]) };
    // Zeichen und Texte bei Berührung, Linien und Flächen nur ganz umschlossen, sonst greift man immer den Perimeter mit
    const l = alleSichtbaren().filter(e => {
      const h = huelle(sicht(e, zustand.blatt));
      return e.pts || SYM[e.typ]?.kreis
        ? h.l >= q.l && h.r <= q.r && h.o >= q.o && h.u <= q.u
        : h.r >= q.l && h.l <= q.r && h.u >= q.o && h.o <= q.u;
    });
    return waehleAlle([...new Set([...z.dazu, ...l])]);
  }
  if (z.neu) {
    if (z.klon && zustand.gewaehlt.length > 1) waehleAlle(zustand.gewaehlt.filter(e => e !== z.e));
    else if (zustand.gewaehlt.length > 1) waehle(z.e);
    male();
    return;
  }
  for (const e of new Set([z.e, ...zustand.gewaehlt, ...(z.mit || []).map(m => m.e)])) hoeheHolen(e);
  eigenschaften();
  male();
}
export function fertig() {
  if (zustand.zug?.art !== 'zeichnen') return;
  const { e, dauer } = zustand.zug;
  zustand.zug = null;
  if (e.pts.length < (e.art === 'flaeche' ? 3 : 2)) {
    hinweis();
    male();
    return;
  }
  einfuegen(e);
  hoeheHolen(e);
  if (dauer) {
    zustand.setzen = dauer;
    paletteStand();
    hinweis();
  }
}
export function abbrechen() {
  if (zustand.zug?.art === 'zeichnen') zustand.zug = null;
  zustand.setzen = null;
  zustand.geist = null;
  paletteStand();
  hinweis();
  male();
}
