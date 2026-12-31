import { ebenenMalen, ebenenSchirm } from '../teile/ebenen/bild.js';
import { V, ansicht, knoepfe, merke, nahGenug, setModus } from './bearbeiten.js';
import { blattSicht } from './druck.js';
import { eigenschaften } from './eigenschaften.js';
import { bors, dist, naechster, rund } from './geo.js';
import { $, el, melde, neueId } from './grund.js';
import { KLASSEN } from './kategorien.js';
import { vorschauAn, vorschauSpaeter } from './vorschau.js';
import { da, einteilen, istWeg, offene, schneidet, stempel, teilen, wegeGeaendert } from './wege.js';
import {
  ZEICHEN,
  alleHydranten,
  ausschnitt,
  canvasStift,
  punktIn,
  schriftPunkt,
  zeichneInhalt,
  zurueckIn
} from './zeichnen.js';
import { zustand } from './zustand.js';

let malNr;
export function male() {
  if (vorschauAn) return vorschauSpaeter();
  if (malNr) return;
  malNr = requestAnimationFrame(() => {
    malNr = 0;
    malen();
  });
}
const sFaktor = () => Math.max(0.55, Math.min(1.5, blattSicht(zustand.k).mpp / V.mpp)) * (zustand.k.gr || 1);
function malen() {
  if (!zustand.k || $('v-edit').hidden) return;
  const c = $('ebene'),
    f = c.width / V.w,
    x = c.getContext('2d');
  x.setTransform(f, 0, 0, f, 0, 0);
  x.clearRect(0, 0, V.w, V.h);
  const S = canvasStift(x),
    g = sFaktor(),
    P = punktIn(V);
  ebenenMalen(x, ebenenSchirm(zustand.k.ebenen, ausschnitt(V), Math.min(2600, V.w * f), f, male), P);
  if (nahGenug()) for (const s of offene(ausschnitt(V))) if (istWeg(s.art)) S.linie(s.g.map(P), '#555555', 1.6, [5, 5]);
  for (const s of da(zustand.gel.abschnitte))
    if (!s.k && schneidet(s.g, ausschnitt(V))) S.linie(s.g.map(P), '#555555', 1.6, [5, 5]);
  const h = zeichneInhalt(S, V, zustand.k, g);
  for (const [o, farbe] of [
    [zustand.ueber, '#2f6fd066'],
    [zustand.wahl, '#2f6fd0aa']
  ])
    if (o?.g) {
      const p = o.g.map(P);
      S.linie(p, farbe, 9);
      if (o === zustand.wahl) for (const q of [p[0], p.at(-1)]) S.kreis(...q, 5, '#fff', '#2f6fd0', 2);
    }
  if (zustand.wahl?.p) {
    const [X, Y] = P(zustand.wahl.p);
    S.kreis(X, Y, 19 * g, null, '#2f6fd0', 2.5);
    if (zustand.wahl.typ === 'zufahrt') {
      const q = griff(g);
      S.linie([[X, Y], q], '#2f6fd0', 1.5);
      S.kreis(...q, 6, '#fff', '#2f6fd0', 2);
    }
  }
  if (zustand.neuerWeg?.length)
    S.linie([...zustand.neuerWeg, ueberPunkt || zustand.neuerWeg.at(-1)].map(P), '#111', 2.4, [6, 5]);
  // Druckrahmen: ausserhalb abgedunkelt
  const b = blattSicht(zustand.k),
    B = ausschnitt(b),
    [x0, y1] = P([B[0], B[1]]),
    [x1, y0] = P([B[2], B[3]]);
  x.save();
  x.beginPath();
  x.rect(0, 0, V.w, V.h);
  x.rect(x0, y0, x1 - x0, y1 - y0);
  x.fillStyle = '#0000003d';
  x.fill('evenodd');
  x.restore();
  S.flaeche(
    [
      [x0, y0],
      [x1, y0],
      [x1, y1],
      [x0, y1]
    ],
    null,
    '#111111',
    zustand.modus === 'rahmen' ? 4 : 2
  );
  if (h === 'zu fein' && zustand.k.raster) S.text('Raster erst beim Heranzoomen sichtbar', V.w / 2, 18, 13, '#111');
}
let ueberPunkt = null;
const griff = g => {
  const [X, Y] = punktIn(V)(zustand.wahl.p),
    w = ((zustand.wahl.rot || 0) * Math.PI) / 180;
  return [X + Math.sin(w) * 36 * g, Y - Math.cos(w) * 36 * g];
};
function trefferWeg(p, px = 9) {
  const tol = px * V.mpp,
    b = [p[0] - tol, p[1] - tol, p[0] + tol, p[1] + tol];
  let r = null;
  const pr = (s, m) => {
    if (!schneidet(s.g, b)) return;
    const d = naechster(s.g, p).d * m;
    if (d < tol && (!r || d < r.d)) r = { d, s };
  };
  for (const s of da(zustand.gel.abschnitte)) pr(s, 0.8);
  if (nahGenug()) for (const s of offene(b)) pr(s, istWeg(s.art) ? 1 : 1.2);
  return r?.s || null;
}
function trefferZeichen(q) {
  const g = sFaktor(),
    P = punktIn(V);
  let r = null;
  for (const z of da(zustand.gel.zeichen)) {
    if ((zustand.k.aus || []).includes(z.typ)) continue;
    const a = P(z.p),
      rad = z.typ === 'hydrant' ? 8 : 15 * g * (z.gr || 1),
      d = Math.hypot(a[0] - q[0], a[1] - q[1]);
    if (d < rad && (!r || d < r.d)) r = { d, z };
    if (z.nr && z.typ === 'zufahrt') {
      const s = schriftPunkt(z, V, g),
        e = Math.hypot(s[0] - q[0], s[1] - q[1]);
      if (e < 13 * g && (!r || e < r.d)) r = { d: e, z, schrift: 1 };
    }
  }
  return r;
}
export const maus = e => {
  const r = $('ebene').getBoundingClientRect();
  return [e.clientX - r.left, e.clientY - r.top];
};
function malenKlasse(s) {
  if (!s) return;
  const z = zustand.modus === 'weg0' ? '' : zustand.modus;
  if ((s.k === z && !s.roh) || (s.roh && !z)) return;
  merke(zustand.zug ? 'malen' + zustand.zug.nr : '');
  zustand.wahl = null;
  const n = einteilen(s, z);
  zustand.ueber = n;
  male();
}
let zugNr = 0;
export function unten(e) {
  if (e.button === 2 || e.button === 1) {
    zustand.zug = { art: 'hand', q: maus(e), m: V.m.slice() };
    return fang(e);
  }
  if (e.button) return;
  $('ebene').focus();
  $('treffer').hidden = true;
  const q = maus(e),
    p = zurueckIn(V)(q);
  if (KLASSEN[zustand.modus] || zustand.modus === 'weg0') {
    const s = trefferWeg(p);
    if (s) {
      zustand.zug = { art: 'malen', nr: ++zugNr };
      zustand.letzter = '';
      malenKlasse(s);
      return fang(e);
    }
    zustand.zug = { art: 'hand', q, m: V.m.slice() };
    return fang(e);
  }
  if (zustand.modus === 'rahmen') {
    merke();
    zustand.zug = { art: 'rahmen', p, m: zustand.k.mitte.slice() };
    return fang(e);
  }
  if (zustand.modus === 'wahl') {
    const g = sFaktor();
    if (zustand.wahl?.typ === 'zufahrt' && Math.hypot(...griff(g).map((v, i) => v - q[i])) < 10) {
      merke();
      zustand.zug = { art: 'drehen' };
      return fang(e);
    }
    const z = trefferZeichen(q);
    if (z) {
      zustand.wahl = z.z;
      eigenschaften();
      male();
      zustand.zug = {
        art: z.schrift ? 'schrift' : 'zeichen',
        q,
        p,
        o: z.schrift ? zurueckIn(V)(schriftPunkt(z.z, V, g)) : z.z.p.slice(),
        lp: z.z.lp?.slice()
      };
      return fang(e);
    }
  }
  zustand.zug = { art: 'hand', q, m: V.m.slice(), klick: p };
  fang(e);
}
const fang = e => $('ebene').setPointerCapture(e.pointerId);
export function bewegen(e) {
  const q = maus(e),
    p = zurueckIn(V)(q);
  ueberPunkt = p;
  fuss(p);
  if (!zustand.zug) {
    const n =
      ['wahl', 'teilen'].includes(zustand.modus) || KLASSEN[zustand.modus] || zustand.modus === 'weg0'
        ? trefferWeg(p)
        : null;
    if (n?.id !== zustand.ueber?.id) {
      zustand.ueber = n;
      male();
    }
    if (zustand.neuerWeg) male();
    return;
  }
  if (zustand.zug.art === 'hand') {
    if (!zustand.zug.los && Math.hypot(q[0] - zustand.zug.q[0], q[1] - zustand.zug.q[1]) < 4) return;
    zustand.zug.los = 1;
    V.m = [zustand.zug.m[0] - (q[0] - zustand.zug.q[0]) * V.mpp, zustand.zug.m[1] + (q[1] - zustand.zug.q[1]) * V.mpp];
    ansicht();
  } else if (zustand.zug.art === 'malen') malenKlasse(trefferWeg(p, 5));
  else if (zustand.zug.art === 'rahmen') {
    zustand.k.mitte = [
      Math.round(zustand.zug.m[0] + p[0] - zustand.zug.p[0]),
      Math.round(zustand.zug.m[1] + p[1] - zustand.zug.p[1])
    ];
    male();
  } else if (zustand.zug.art === 'drehen') {
    const a = punktIn(V)(zustand.wahl.p);
    zustand.wahl.rot = Math.round((Math.atan2(q[0] - a[0], a[1] - q[1]) * 180) / Math.PI + 360) % 360;
    stempel(zustand.wahl);
    male();
  } else {
    if (!zustand.zug.los) {
      if (Math.hypot(q[0] - zustand.zug.q[0], q[1] - zustand.zug.q[1]) < 4) return;
      zustand.zug.los = 1;
      merke();
    }
    const dx = p[0] - zustand.zug.p[0],
      dy = p[1] - zustand.zug.p[1],
      n = rund([zustand.zug.o[0] + dx, zustand.zug.o[1] + dy]);
    if (zustand.zug.art === 'schrift') zustand.wahl.lp = n;
    else {
      zustand.wahl.p = n;
      if (zustand.zug.lp) zustand.wahl.lp = rund([zustand.zug.lp[0] + dx, zustand.zug.lp[1] + dy]);
    }
    stempel(zustand.wahl);
    male();
  }
}
export function oben() {
  const z = zustand.zug;
  zustand.zug = null;
  if (!z) return;
  if (z.art === 'malen') return eigenschaften();
  if (z.art !== 'hand' || z.los || !z.klick) return;
  const p = z.klick;
  if (zustand.modus === 'wahl') {
    zustand.wahl = trefferWeg(p);
    eigenschaften();
    male();
  } else if (zustand.modus === 'teilen') {
    const s = trefferWeg(p);
    if (!s) return melde('Hier ist kein Weg.');
    merke();
    const r = teilen(s, p);
    if (!r) {
      zustand.zurueck.pop();
      knoepfe();
      return melde('So nah am Ende lässt sich der Weg nicht teilen.');
    }
    setModus('wahl');
    zustand.wahl = r[0];
    eigenschaften();
    male();
    melde('Geteilt. Wähle jetzt für jeden Teil die Befahrbarkeit.');
  } else if (zustand.modus === 'weg') {
    zustand.neuerWeg ??= [];
    if (!zustand.neuerWeg.length || dist(zustand.neuerWeg.at(-1), p) > 3 * V.mpp) zustand.neuerWeg.push(rund(p));
    male();
  } else if (ZEICHEN.includes(zustand.modus)) {
    merke();
    const n = stempel({
      id: neueId(),
      typ: zustand.modus,
      p: rund(p),
      nr: zustand.modus === 'zufahrt' ? naechsteNr(p) : zustand.modus === 'text' ? 'Text' : '',
      ...(zustand.modus === 'zufahrt' ? { rot: richtung(p) } : {})
    });
    zustand.gel.zeichen.push(n);
    setModus('wahl');
    zustand.wahl = n;
    eigenschaften();
    male();
    $('eigen').querySelector('input,textarea')?.select();
  }
}
export function wegFertig() {
  if (!zustand.neuerWeg) return;
  const g = zustand.neuerWeg;
  zustand.neuerWeg = null;
  if (g.length < 2) return male();
  merke();
  const n = stempel({ id: neueId(), k: '', g, eigen: 1, name: '' });
  zustand.gel.abschnitte.push(n);
  wegeGeaendert([g]);
  setModus('wahl');
  zustand.wahl = n;
  eigenschaften();
  male();
}
// Vorschlag: Nummer nach der nächsten Zufahrt weiterzählen, Pfeil in Wegrichtung
function naechsteNr(p) {
  const z = da(zustand.gel.zeichen)
      .filter(z => z.typ === 'zufahrt' && /^\d+$/.test(z.nr))
      .sort((a, b) => dist(a.p, p) - dist(b.p, p))[0],
    alle = new Set(
      da(zustand.gel.zeichen)
        .filter(z => z.typ === 'zufahrt')
        .map(z => z.nr)
    );
  let n = z ? +z.nr + 1 : 1;
  while (alle.has(String(n))) n++;
  return String(n);
}
function richtung(p) {
  const s = trefferWeg(p, 25);
  if (!s) return 0;
  const n = naechster(s.g, p),
    a = s.g[n.i - 1],
    b = s.g[n.i];
  return Math.round((Math.atan2(b[0] - a[0], b[1] - a[1]) * 180) / Math.PI + 360) % 360;
}
function fuss(p) {
  const n = alleHydranten()
    .map(h => [dist(h.p, p), h])
    .sort((a, b) => a[0] - b[0])[0];
  $('fuss').replaceChildren(
    'Feld ',
    el('b', {}, bors(p, zustand.k.raster === 20 ? 20 : 100)),
    ` | ${Math.round(p[0]).toLocaleString('de-CH')} / ${Math.round(p[1]).toLocaleString('de-CH')}`,
    ...(n
      ? [` | nächster Hydrant ${n[1].nr ? 'Nr. ' + n[1].nr + ' ' : ''}${Math.round(n[0] / 10) * 10} m Luftlinie`]
      : [])
  );
}
export function zoomen(f, q = [V.w / 2, V.h / 2]) {
  const p = zurueckIn(V)(q);
  V.mpp = Math.max(0.15, Math.min(40, V.mpp * f));
  const n = zurueckIn(V)(q);
  V.m = [V.m[0] + p[0] - n[0], V.m[1] + p[1] - n[1]];
  ansicht();
}
export function loeschen() {
  if (!zustand.wahl || zustand.wahl.roh) return;
  merke();
  if (zustand.wahl.g) (Object.assign(stempel(zustand.wahl), { weg: 1 }), wegeGeaendert([zustand.wahl.g]));
  else Object.assign(stempel(zustand.wahl), { weg: 1 });
  zustand.wahl = null;
  eigenschaften();
  male();
}
