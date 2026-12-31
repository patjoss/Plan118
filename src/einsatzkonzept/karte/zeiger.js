/* ---------- Maus und Finger auf der Karte ---------- */
import { $, klon, lauf, neueId } from '../grund.js';
import { keSeite, keSicht, schieben, zoomen } from './ansicht.js';
import { abzug, inGrenzen, keMerke, textFertig, bearbeiten, verschiebe } from './befehle.js';
import { KE, keHinweis, keMal, keMalBald, keNachladen, keNeu, keWahl } from './editor.js';
import { menuAuf, menuZu } from './menu.js';
import { neuesElement, setzeHin, werkzeug } from './palette.js';
import { beweglich, einrasten, griffBei, keRahmen, keTreffer, mitte, umriss, vereint } from './rahmen.js';
import { gewaesserAn } from '../../teile/gewaesser.js';

export function kePunkt(ev) {
  const c = $('ke-c'),
    b = c.getBoundingClientRect();
  return [((ev.clientX - b.left) * c.width) / b.width, ((ev.clientY - b.top) * c.height) / b.height];
}
export function aufFlaeche(ev) {
  const b = $('ke-c').getBoundingClientRect();
  return ev.clientX > b.left && ev.clientX < b.right && ev.clientY > b.top && ev.clientY < b.bottom;
}
// Ein schon markiertes Gewässer wird nur ausgewählt
const gewaesserKlick = lauf(async (o, r) => {
  const k = KE.k;
  keHinweis('Gewässer wird gesucht …');
  let g;
  try {
    g = await gewaesserAn(o, Math.max(5, r));
  } catch (e) {
    return keHinweis(e.message);
  }
  if (KE.k !== k) return;
  if (!g) return keHinweis('Hier ist kein Bach oder Fluss. Bitte näher an die Linie klicken.');
  let e = k.el.find(x => x.art === 'gewaesser' && x.nr === g.nr);
  if (!e) {
    keMerke();
    e = { id: neueId(), art: 'gewaesser', typ: '', ...g };
    k.el.push(e);
  }
  werkzeug(null);
  KE.gew = [e.id];
  keNeu();
});
const zugKarte = p =>
  KE.ausschnitt
    ? { art: 'karte', von: p, e: KE.k.e, n: KE.k.n }
    : { art: 'ansicht', von: p, x: KE.ansicht.x, y: KE.ansicht.y };
function zugAuswahl(p) {
  const l = beweglich();
  return { art: 'el', von: p, l: l.map(e => ({ e, alt: klon(e) })), h: l.length && vereint(l.map(e => keRahmen(e))) };
}
function runter(ev) {
  if (KE.zug) return;
  const c = $('ke-c'),
    p = kePunkt(ev),
    o = keSicht().auf(p),
    w = KE.werkzeug;
  textFertig();
  menuZu();
  c.focus({ preventScroll: true });
  if (ev.button > 2) return;
  c.setPointerCapture(ev.pointerId);
  if (ev.button || KE.raum || KE.hand || KE.ausschnitt) {
    KE.zug = { ...zugKarte(p), menu: ev.button === 2 };
    return;
  }
  if (w?.art === 'gewaesser') return void gewaesserKlick(o, (12 * devicePixelRatio) / keSicht().m);
  if (w?.art === 'strich') {
    keMerke();
    const e = { ...neuesElement(w, o), pts: [o, o.slice()] };
    KE.k.el.push(e);
    KE.gew = [e.id];
    KE.zug = { art: 'griff', von: p, neu: e, g: { setze: q => (e.pts[1] = q) } };
    if (!KE.weiter) werkzeug(null);
    KE.gew = [e.id];
    return keNeu();
  }
  if (w) {
    ev.preventDefault();
    return setzeHin(o, KE.weiter);
  }
  const g = griffBei(p);
  if (g) {
    const z = zugAuswahl(p);
    let m = z.h && mitte(z.h);
    // Gedreht wird um den Punkt, an dem das Zeichen sitzt
    if (g.art === 'dreh' || (g.art === 'gr' && z.l.length === 1)) m = keSicht().ab(z.l[0].e.p);
    KE.zug = { ...z, art: g.art === 'gr' || g.art === 'dreh' ? g.art : 'griff', g, m };
    return;
  }
  const e = keTreffer(p);
  if (ev.shiftKey && e) {
    KE.gew = KE.gew.includes(e.id) ? KE.gew.filter(x => x !== e.id) : [...KE.gew, e.id];
    return keNeu();
  }
  if (!e) {
    KE.zug = { art: 'rahmen', von: p, dazu: ev.shiftKey ? KE.gew : [] };
    if (!ev.shiftKey) KE.gew = [];
    return keNeu();
  }
  const schon = KE.gew.includes(e.id);
  if (!schon) KE.gew = [e.id];
  KE.zug = { ...zugAuswahl(p), nur: schon && KE.gew.length > 1 ? e.id : null, kopie: ev.ctrlKey || ev.metaKey };
  keNeu();
}
const ZIEHEN = {
  griff(z, p) {
    z.g.setze(keSicht().auf(p));
  },
  gr(z, p) {
    const S = keSicht(),
      weit = q => Math.hypot(q[0] - z.m[0], q[1] - z.m[1]),
      f = weit(p) / Math.max(1, weit(z.von)),
      mitteK = S.auf(z.m),
      um = q => [mitteK[0] + (q[0] - mitteK[0]) * f, mitteK[1] + (q[1] - mitteK[1]) * f];
    for (const { e, alt } of z.l) {
      if (e.art !== 'strich') e.gr = inGrenzen((alt.gr || 1) * f);
      if (z.l.length < 2) continue;
      if (alt.p) e.p = um(alt.p);
      if (alt.pts) e.pts = alt.pts.map(um);
    }
    KE.anzeige = { p, text: Math.round((z.l.length > 1 ? f : z.l[0].e.gr) * 100) + ' %' };
  },
  dreh(z, p, ev) {
    const n = ev.shiftKey ? 45 : ev.altKey ? 1 : 5,
      w = (Math.atan2(p[0] - z.m[0], z.m[1] - p[1]) * 180) / Math.PI + (z.g.unten ? 180 : 0),
      r = (((Math.round(w / n) * n) % 360) + 360) % 360;
    z.l[0].e.rot = r;
    KE.anzeige = { p, text: r + '°' };
  },
  el(z, p, ev) {
    if (!z.l.length) return;
    let d = [p[0] - z.von[0], p[1] - z.von[1]];
    if (ev.shiftKey) d = Math.abs(d[0]) > Math.abs(d[1]) ? [d[0], 0] : [0, d[1]];
    KE.hilfslinien = [];
    if (!ev.altKey && !ev.shiftKey) d = einrasten(z.h, d);
    const { m } = keSicht();
    for (const { e, alt } of z.l) verschiebe(e, alt, [d[0] / m, -d[1] / m], z.l.length > 1);
  },
  rahmen(z, p) {
    z.bis = p;
    const h = vereint([
        { l: p[0], r: p[0], o: p[1], u: p[1] },
        { l: z.von[0], r: z.von[0], o: z.von[1], u: z.von[1] }
      ]),
      drin = KE.k.el.filter(e => {
        if (e.art === 'gewaesser') return false;
        const [x, y] = mitte(keRahmen(e));
        return x > h.l && x < h.r && y > h.o && y < h.u;
      });
    KE.gew = [...new Set([...z.dazu, ...drin.map(e => e.id)])];
  },
  ansicht(z, p) {
    schieben(z.x + p[0] - z.von[0], z.y + p[1] - z.von[1]);
  },
  // Nur im Modus «Ausschnitt ändern»
  karte(z, p) {
    const { m } = keSicht();
    KE.k.e = z.e - (p[0] - z.von[0]) / m;
    KE.k.n = z.n + (p[1] - z.von[1]) / m;
  }
};
function bewegt(ev) {
  const z = KE.zug,
    p = kePunkt(ev);
  if (!z) return schwebt(p, ev);
  if (!z.los) {
    if (Math.hypot(p[0] - z.von[0], p[1] - z.von[1]) < 4 * devicePixelRatio) return;
    z.los = true;
    if (!z.neu && !['rahmen', 'ansicht'].includes(z.art)) keMerke();
    z.g?.beginne?.();
    if (z.kopie && z.l.length) {
      const l = abzug(z.l.map(q => q.e));
      KE.k.el.push(...l);
      KE.gew = l.map(e => e.id);
      z.l = l.map(e => ({ e, alt: klon(e) }));
    }
  }
  ZIEHEN[z.art](z, p, ev);
  keMalBald();
}
// Ohne gedrückte Taste: Vorschau des gewählten Zeichens und passender Mauszeiger
function schwebt(p, ev) {
  const c = $('ke-c'),
    w = KE.werkzeug;
  if (w && ev.pointerType !== 'touch' && (w.art === 'sym' || w.art === 'text')) {
    KE.geist = neuesElement(w, keSicht().auf(p));
    keMalBald();
  }
  c.style.cursor =
    KE.hand || KE.raum || KE.ausschnitt
      ? 'grab'
      : w
        ? 'crosshair'
        : griffBei(p)?.zeiger || (keTreffer(p) ? 'move' : 'default');
}
function hoch(ev) {
  const z = KE.zug;
  if (!z) return;
  KE.zug = KE.anzeige = null;
  KE.hilfslinien = [];
  if (z.neu && !z.los) z.neu.pts = neuesElement(z.neu, z.neu.pts[0]).pts;
  if (z.art === 'karte' && z.los) keNachladen();
  if (z.menu && !z.los && !KE.ausschnitt && ev.type === 'pointerup') return menuAuf(ev);
  if (z.nur && !z.los) KE.gew = [z.nur];
  if (KE.weiter && z.neu) KE.gew = [];
  keNeu();
  draussen();
}
// Neben der Karte wird nichts gedruckt
function draussen() {
  const e = keWahl();
  if (!e?.p || KE.werkzeug) return;
  const s = keSeite(),
    l = umriss(e);
  if (l.every(([x, y]) => x < s.x || y < s.y || x > s.x + s.w || y > s.y + s.h))
    keHinweis('Liegt neben der Karte und wird nicht gedruckt.');
}
function doppelt(ev) {
  if (KE.werkzeug || KE.hand || KE.ausschnitt || ev.shiftKey) return;
  const p = kePunkt(ev),
    g = griffBei(p),
    e = keWahl();
  if (e?.art === 'strich' && g?.art === 'punkt' && e.pts.length > 2) {
    keMerke();
    e.pts.splice(g.i, 1);
    return keNeu();
  }
  const t = keTreffer(p);
  if (!t) return;
  KE.gew = [t.id];
  keNeu();
  bearbeiten();
}
function rad(ev) {
  ev.preventDefault();
  if (KE.zug) return;
  textFertig();
  menuZu();
  const p = kePunkt(ev),
    f = Math.exp(Math.max(-0.4, Math.min(0.4, ev.deltaY * 0.0015)));
  if (!KE.ausschnitt) return zoomen(1 / f, p);
  keMerke('zoom');
  const o = keSicht().auf(p);
  KE.k.b = Math.max(60, Math.min(20000, KE.k.b * f));
  const q = keSicht().auf(p);
  KE.k.e += o[0] - q[0];
  KE.k.n += o[1] - q[1];
  keMal();
  keNachladen();
}
export function zeigerVerbinden() {
  const c = $('ke-c');
  c.onpointerdown = runter;
  c.onpointermove = bewegt;
  c.onpointerup = c.onpointercancel = hoch;
  c.onpointerleave = () => {
    if (!KE.geist || KE.zug) return;
    KE.geist = null;
    keMal();
  };
  c.ondblclick = doppelt;
  c.oncontextmenu = ev => ev.preventDefault();
  c.addEventListener('wheel', rad, { passive: false });
}
