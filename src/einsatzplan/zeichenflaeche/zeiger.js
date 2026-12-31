/* ---------- Zeiger ---------- */
import { $ } from '../grund.js';
import { meterPx } from '../grundkarten.js';
import { SYM } from '../../teile/signaturen.js';
import { ab, ansichtSetzen, auf, symbole, zoomen } from './ansicht.js';
import { griffe, huelle, vereint, waehle, waehleAlle, zKasten } from './auswahl.js';
import { alleTreffer, einrasten, planPunkt, rahmenPunkt, treffer } from './einrasten.js';
import { setzeHin, textFertig } from './einsetzen.js';
import { symZeigen } from './karte.js';
import { menuAuf, menuZu } from './leiste.js';
import { gebaeudeKlick } from './objekt.js';
import { male } from './schirm.js';
import { merke } from './verlauf.js';
import { zustand } from '../zustand.js';

const finger = new Map();
let gekniffen = null;
const fassen = ev => {
  try {
    $('ebene').setPointerCapture(ev.pointerId);
  } catch {}
};
function schiebeLos() {
  if (zustand.zug.klon) {
    const n = zustand.gew.filter(s => s.typ !== 'objekt').map(s => structuredClone(s));
    if (n.length) {
      symbole().push(...n);
      waehleAlle(n);
    }
  }
  zustand.zug.bilder = zustand.gew.map(s => ({ s, b: { ...s } }));
  zustand.zug.huelle = vereint(zustand.gew.map(huelle));
  zustand.zug.ausser = new Set(zustand.gew);
}
export function verschiebeUm(bilder, d) {
  for (const { s, b } of bilder) {
    const q = ab([b.lon, b.lat], zustand.doc.karte);
    [s.lon, s.lat] = auf([q[0] + d[0], q[1] + d[1]], zustand.doc.karte);
  }
}
const griffAn = p =>
  griffe(zustand.einz)
    .map(g => ({ ...g, d: Math.hypot(g.p[0] - p[0], g.p[1] - p[1]) }))
    .filter(g => g.d < 9 / zustand.S)
    .sort((a, b) => a.d - b.d)[0];
export function runter(ev) {
  menuZu();
  textFertig();
  $('ebene').focus({ preventScroll: true });
  const p = planPunkt(ev),
    r = rahmenPunkt(ev);
  if (ev.pointerType === 'touch') {
    finger.set(ev.pointerId, r);
    if (finger.size === 2) {
      zustand.zug = null;
      const [a, b] = [...finger.values()];
      gekniffen = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] };
      fassen(ev);
      return;
    }
  }
  if (ev.button || zustand.raum || zustand.hand) {
    zustand.zug = { art: 'ansicht', r, VX: zustand.VX, VY: zustand.VY, rechts: ev.button === 2 };
    fassen(ev);
    $('ebene').style.cursor = 'grabbing';
    return;
  }
  if (zustand.gebaeudeWahl) return void gebaeudeKlick(p);
  if (zustand.setzen) return setzeHin(p, ev.shiftKey || zustand.setzen.dauer);
  if (zustand.einz && !ev.shiftKey && !ev.ctrlKey) {
    const g = griffAn(p);
    if (g) {
      merke();
      const b = zKasten(zustand.einz);
      zustand.zug = {
        art: g.art,
        s: zustand.einz,
        b,
        gr: zustand.einz.gr || 1,
        d: Math.hypot(g.p[0] - b.X, g.p[1] - b.Y)
      };
      fassen(ev);
      return;
    }
  }
  const alle = alleTreffer(p);
  let t = alle.find(s => zustand.gew.includes(s)) || alle[0];
  if (ev.altKey && alle.length > 1) t = alle[(alle.findIndex(s => zustand.gew.includes(s)) + 1) % alle.length]; // Alt: das nächste darunter
  if (!t) {
    zustand.zug =
      ev.pointerType === 'touch'
        ? { art: 'ansicht', r, VX: zustand.VX, VY: zustand.VY, leer: true }
        : { art: 'rahmen', von: p, dazu: ev.shiftKey ? [...zustand.gew] : [] };
    fassen(ev);
    return;
  }
  if (ev.shiftKey) return waehleAlle(zustand.gew.includes(t) ? zustand.gew.filter(s => s !== t) : [...zustand.gew, t]);
  if (!zustand.gew.includes(t)) waehle(t);
  zustand.zug = { art: 'schieben', s: t, von: p, neu: true, klon: ev.ctrlKey || ev.metaKey };
  fassen(ev);
}
export function bewegt(ev) {
  const p = planPunkt(ev),
    r = rahmenPunkt(ev),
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
    if (zustand.gebaeudeWahl) return;
    if (zustand.setzen) {
      zustand.geist = p;
      stil.cursor = 'none';
      male();
      return;
    }
    const g = zustand.einz && griffAn(p),
      t = g ? null : treffer(p);
    stil.cursor =
      zustand.raum || zustand.hand
        ? 'grab'
        : g
          ? g.art === 'dreh'
            ? 'grab'
            : g.i % 2
              ? 'nesw-resize'
              : 'nwse-resize'
          : t
            ? 'move'
            : 'default';
    if (zustand.ueber !== t) {
      zustand.ueber = t;
      male();
    }
    return;
  }
  const s = zustand.zug.s;
  if (zustand.zug.art === 'ansicht') {
    if (Math.hypot(r[0] - zustand.zug.r[0], r[1] - zustand.zug.r[1]) > 3) zustand.zug.bewegt = true;
    if (zustand.zug.bewegt)
      ansichtSetzen(zustand.S, zustand.zug.VX + r[0] - zustand.zug.r[0], zustand.zug.VY + r[1] - zustand.zug.r[1]);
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
    schiebeLos();
  }
  zustand.zug.maus = p;
  zustand.zug.text = '';
  if (zustand.zug.art === 'ecke') {
    const b = zustand.zug.b;
    if (SYM[s.typ]?.masse) {
      const c = Math.cos(-b.rot),
        n = Math.sin(-b.rot),
        x = p[0] - b.X,
        y = p[1] - b.Y,
        m = 2 / meterPx(zustand.doc.karte),
        mass = v => Math.max(1, Math.min(60, Math.round(Math.abs(v) * m * 2) / 2));
      s.l = mass(x * c - y * n);
      s.b = mass(x * n + y * c);
      zustand.zug.text = `${s.l} × ${s.b} m`;
    } else {
      s.gr =
        Math.round(
          Math.max(0.2, Math.min(3, (zustand.zug.gr * Math.hypot(p[0] - b.X, p[1] - b.Y)) / zustand.zug.d)) * 20
        ) / 20;
      zustand.zug.text = Math.round(s.gr * 100) + ' %';
    }
  } else if (zustand.zug.art === 'dreh') {
    const b = zustand.zug.b;
    let w = (Math.atan2(p[0] - b.X, b.Y - p[1]) * 180) / Math.PI;
    if (ev.shiftKey) w = Math.round(w / 15) * 15;
    else if (!ev.altKey) {
      const n = Math.round(w / 45) * 45;
      if (Math.abs(w - n) < 4) w = n;
    }
    s.rot = Math.round((w + 360) % 360) % 360;
    zustand.zug.text = s.rot + '°';
  } else {
    let d = [p[0] - zustand.zug.von[0], p[1] - zustand.zug.von[1]];
    zustand.hilfslinien = [];
    if (ev.shiftKey) d = Math.abs(d[0]) > Math.abs(d[1]) ? [d[0], 0] : [0, d[1]];
    else if (!ev.altKey) d = einrasten(zustand.zug.huelle, d, zustand.zug.ausser);
    verschiebeUm(zustand.zug.bilder, d);
  }
  male();
}
export function hoch(ev) {
  finger.delete(ev.pointerId);
  if (finger.size < 2) gekniffen = null;
  if (!zustand.zug) return;
  const z = zustand.zug,
    p = planPunkt(ev);
  zustand.zug = null;
  zustand.hilfslinien = [];
  if (z.art === 'ansicht') {
    $('ebene').style.cursor = '';
    if (z.rechts && !z.bewegt) menuAuf(ev, p);
    else if (z.leer && !z.bewegt) waehle(null);
    male();
    return;
  }
  if (z.art === 'rahmen') {
    if (!z.bis) return waehleAlle(z.dazu);
    const [a, b] = [z.von, z.bis],
      l = Math.min(a[0], b[0]),
      r = Math.max(a[0], b[0]),
      o = Math.min(a[1], b[1]),
      u = Math.max(a[1], b[1]);
    return waehleAlle([
      ...new Set([
        ...z.dazu,
        ...symbole().filter(s => {
          const h = huelle(s);
          return h.r >= l && h.l <= r && h.u >= o && h.o <= u;
        })
      ])
    ]);
  }
  if (z.neu) {
    if (z.klon && zustand.gew.length > 1) waehleAlle(zustand.gew.filter(s => s !== z.s));
    else if (zustand.gew.length > 1) waehle(z.s);
    male();
    return;
  }
  symZeigen();
}
