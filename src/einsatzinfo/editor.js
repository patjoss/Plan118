/* ---------- Karte im Editor: ansehen, zeichnen, verschieben ---------- */
import { ebenenMalen, ebenenSchirm } from '../teile/ebenen/bild.js';
import {
  ausschnitt,
  kachelAdresse,
  mercAnpassung,
  nachLv95,
  nachWgs84,
  punktIn,
  rund,
  strecke,
  zoomBei,
  zurueckIn
} from '../teile/kartenblatt.js';
import { startKarte } from '../teile/organisation.js';
import { SYM } from '../teile/signaturen.js';
import { eingabe, formAngaben } from './eingabe.js';
import { $, el, lauf, neueId } from './grund.js';
import { BASIS, vermessung, quelle } from './kartenbild.js';
import { FARBE, FORMEN, KARTE, SIGNALE, feldVon, formenMalen, hindernisse, treffer } from './zeichnen.js';
import { selbst, standZeigen } from './werkzeug.js';
import { zustand } from './zustand.js';
import { verlauf } from '../gemeinsam/verlauf.js';

export const V = { m: [0, 0], mpp: 1, w: 800, h: 600 };
export const imEdit = () => !!zustand.d && !$('v-edit').hidden;
export const gewaehlt = () => zustand.d?.formen.find(f => f.id === zustand.wahl);
const px = () => Math.max(0.6, Math.min(1.4, 0.5 / V.mpp)); // Strichgrösse am Bildschirm

/* ---------- Rückgängig ---------- */
export const stand = () => JSON.stringify(zustand.d);
export const { merke, schritt } = verlauf({
  zustand,
  stand: () => stand(),
  setzen: t => standSetzen(t),
  angefasst: () => angefasst()
});
export function angefasst() {
  zustand.geaendert = zustand.seitAnfang = true;
  knoepfe();
  standZeigen();
  selbst.angestossen();
}
export function standSetzen(text) {
  const { nr, revision, veroeffentlicht, basis } = zustand.d;
  zustand.d = { ...JSON.parse(text), nr, revision, veroeffentlicht };
  zustand.letzter = '';
  zustand.neu = null;
  if (!gewaehlt()) zustand.wahl = '';
  angefasst();
  if (zustand.d.basis !== basis) basisWechseln();
  eingabe();
  male();
}
export function knoepfe() {
  $('b-undo').disabled = !zustand.zurueck.length;
  $('b-redo').disabled = !zustand.vor.length;
}

/* ---------- Karte ---------- */
export function groesseLesen() {
  const r = $('rahmen').getBoundingClientRect(),
    c = $('ebene'),
    f = devicePixelRatio || 1;
  V.w = r.width;
  V.h = r.height;
  c.width = Math.round(r.width * f);
  c.height = Math.round(r.height * f);
}
export function karteStarten() {
  zustand.karte?.remove();
  groesseLesen();
  zustand.karte = new maplibregl.Map({
    container: 'karte',
    style: BASIS[zustand.d.basis].style,
    interactive: false,
    transformRequest: kachelAdresse,
    attributionControl: false,
    center: nachWgs84(V.m),
    zoom: 14,
    fadeDuration: 0
  });
  zustand.karte.on('error', e => console.warn(e.error));
  ganz();
}
export function basisWechseln() {
  zustand.karte?.setStyle(BASIS[zustand.d.basis].style, { diff: false });
  $('basis').value = zustand.d.basis;
  male();
}
export function ansicht() {
  if (!zustand.karte || !V.w) return;
  V.mpp = Math.max(0.05, Math.min(400, V.mpp));
  const a = mercAnpassung(V.m),
    s = $('karte').style,
    h = Math.ceil(V.h / a.sy) + 6;
  s.width = V.w + 4 + 'px';
  s.height = h + 'px';
  s.left = '-2px';
  s.top = (V.h - h) / 2 + 'px';
  s.transform = `scale(1,${a.sy})`;
  zustand.karte.resize();
  zustand.karte.jumpTo({ center: nachWgs84(V.m), zoom: zoomBei(V.mpp, a.kx), bearing: a.drehung });
  male();
}
// Alles Gezeichnete zeigen, sonst das Einsatzgebiet
export function ganz() {
  const b = feldVon(zustand.d);
  if (b) {
    V.m = b.m.slice();
    V.mpp = Math.max((b.w * b.mpp) / (V.w - 40), (b.h * b.mpp) / (V.h - 90));
  } else {
    const g = startKarte();
    V.m = nachLv95([g.lon, g.lat]);
    V.mpp = zustand.einst.gebiet ? 1.5 : 60;
  }
  ansicht();
}
let malNr = 0;
export function male() {
  malNr ||= requestAnimationFrame(() => {
    malNr = 0;
    malen();
  });
}
let ueber = null; // Ort unter der Maus
function malen() {
  if (!imEdit()) return;
  const c = $('ebene'),
    f = c.width / V.w,
    x = c.getContext('2d'),
    P = punktIn(V),
    s = px(),
    B = ausschnitt(V);
  x.setTransform(f, 0, 0, f, 0, 0);
  x.clearRect(0, 0, V.w, V.h);
  const ebenen = (zustand.d.basis === 'avf' || V.mpp < 1.2) && vermessung(zustand.d.basis, V);
  if (ebenen)
    ebenenMalen(x, ebenenSchirm(ebenen, B, Math.min(2600, V.w * f), f, male, hindernisse(zustand.d.formen, s)), P);
  $('quelle').textContent = quelle(zustand.d, V);
  const neu = zustand.neu && { typ: zustand.modus, g: [...zustand.neu, ...(ueber ? [ueber] : [])] };
  formenMalen(x, V, [...zustand.d.formen, ...(neu?.g.length > 1 ? [neu] : [])], s);
  if (zustand.neu)
    for (const q of zustand.neu.map(P)) {
      x.beginPath();
      x.arc(...q, 4, 0, 7);
      x.fillStyle = '#111';
      x.fill();
    }
  const w = gewaehlt();
  if (w) {
    x.strokeStyle = '#2f6fd0';
    x.lineWidth = 2;
    for (const [X, Y] of (w.g || [w.p]).map(P)) {
      x.beginPath();
      x.arc(X, Y, w.g ? 6 : 21 * s * (w.gr || 1), 0, 7);
      if (w.g) {
        x.fillStyle = '#fff';
        x.fill();
      }
      x.stroke();
    }
  }
  // So viel zeigt die Karte im Mail und im PDF
  const b = feldVon(zustand.d);
  if (!b) return;
  const g = ausschnitt(b),
    [x0, y1] = P([g[0], g[1]]),
    [x1, y0] = P([g[2], g[3]]);
  x.setLineDash([7, 5]);
  x.strokeStyle = '#374151';
  x.lineWidth = zustand.modus === 'rahmen' ? 3 : 1.5;
  x.strokeRect(x0, y0, x1 - x0, y1 - y0);
  x.setLineDash([]);
  x.font = '12px Barlow,sans-serif';
  x.textAlign = 'left';
  x.textBaseline = 'bottom';
  x.strokeStyle = '#fff';
  x.lineWidth = 3;
  x.strokeText('Ausschnitt für Mail und PDF', x0 + 2, y0 - 3);
  x.fillStyle = '#374151';
  x.fillText('Ausschnitt für Mail und PDF', x0 + 2, y0 - 3);
}

/* ---------- Werkzeugleiste ---------- */
const HILFE = {
  wahl: 'Klick wählt aus, Ziehen verschiebt. Punkte einer Linie lassen sich einzeln ziehen.',
  text: 'Klick setzt den Text',
  rahmen: 'Ziehen verschiebt den Ausschnitt, das Mausrad ändert seine Grösse'
};
export function setModus(m) {
  zustand.modus = m;
  zustand.neu = null;
  if (m !== 'wahl') zustand.wahl = '';
  for (const b of $('leiste').querySelectorAll('[data-m]'))
    b.setAttribute('aria-pressed', String(b.dataset.m === m || (b.dataset.m === 'signal' && !!SYM[m])));
  $('signale').hidden = true;
  $('ebene').style.cursor = { wahl: 'grab', rahmen: 'move' }[m] || 'crosshair';
  $('hinweis').textContent = HILFE[m] || FORMEN[m]?.hilfe || `Klick setzt: ${SYM[m]?.name || 'Signal'}`;
  formAngaben();
  male();
}
export function leiste() {
  const kn = (m, name, farbe) => {
    const b = el(
      'button',
      { type: 'button', onclick: () => setModus(zustand.modus === m ? 'wahl' : m) },
      farbe && el('i', { style: `background:${farbe}` }),
      name
    );
    b.dataset.m = m;
    return b;
  };
  const signal = el('button', { type: 'button', ariaHasPopup: 'true' }, 'Signal');
  signal.dataset.m = 'signal';
  signal.onclick = () => ($('signale').hidden = !$('signale').hidden);
  $('leiste').replaceChildren(
    kn('wahl', 'Auswählen'),
    kn('strecke', 'Strecke sperren', FARBE.rot),
    kn('flaeche', 'Fläche sperren', FARBE.rot),
    kn('einbahn', 'Einbahn', FARBE.einbahn),
    kn('zufahrt', 'Zufahrt', FARBE.zufahrt),
    kn('umleitung', 'Umleitung', FARBE.umleitung),
    signal,
    kn('text', 'Text'),
    kn('rahmen', 'Ausschnitt')
  );
  $('signale').replaceChildren(
    ...SIGNALE.map(s => {
      const c = el('canvas', { width: 88, height: 72 }),
        x = c.getContext('2d'),
        f = Math.min(80 / SYM[s].w, 64 / SYM[s].h);
      x.translate(44, 36);
      x.scale(f, f);
      SYM[s].z(x, {});
      return el('button', { type: 'button', title: SYM[s].name, onclick: () => setModus(s) }, c, SYM[s].name);
    })
  );
}

/* ---------- Maus ---------- */
export const maus = e => {
  const r = $('ebene').getBoundingClientRect();
  return [e.clientX - r.left, e.clientY - r.top];
};
const fang = e => $('ebene').setPointerCapture(e.pointerId);
export function unten(e) {
  const q = maus(e),
    p = zurueckIn(V)(q);
  $('signale').hidden = true;
  $('treffer').hidden = true;
  if (e.button) {
    zustand.zug = { art: 'hand', q, m: V.m.slice() };
    return fang(e);
  }
  $('ebene').focus();
  zustand.zug = { art: 'hand', q, m: V.m.slice(), klick: p };
  if (zustand.modus === 'rahmen' && feldVon(zustand.d)) {
    const b = feldVon(zustand.d);
    zustand.zug = { art: 'rahmen', q, p, m: b.m.slice(), breite: b.w * b.mpp };
  }
  if (zustand.modus === 'wahl') {
    const w = gewaehlt(),
      i = w?.g ? w.g.findIndex(g => strecke(punktIn(V)(g), q) < 10) : -1;
    if (i >= 0) zustand.zug = { art: 'punkt', q, i };
    else {
      const f = treffer(zustand.d.formen, p, V.mpp, px());
      if (f) {
        zustand.wahl = f.id;
        formAngaben();
        zustand.zug = { art: 'form', q, p, alt: structuredClone(f.g || [f.p]) };
        male();
      }
    }
  }
  fang(e);
}
export function bewegen(e) {
  const q = maus(e),
    p = zurueckIn(V)(q),
    z = zustand.zug;
  ueber = p;
  if (!z) {
    if (zustand.neu) male();
    return;
  }
  if (!z.los) {
    if (strecke(q, z.q) < 4) return;
    z.los = 1;
    if (z.art !== 'hand') merke();
  }
  const w = gewaehlt();
  if (z.art === 'hand') {
    V.m = [z.m[0] - (q[0] - z.q[0]) * V.mpp, z.m[1] + (q[1] - z.q[1]) * V.mpp];
    return ansicht();
  }
  const dx = p[0] - (z.p?.[0] ?? 0),
    dy = p[1] - (z.p?.[1] ?? 0);
  if (z.art === 'rahmen') zustand.d.ausschnitt = { m: rund([z.m[0] + dx, z.m[1] + dy]), breite: z.breite };
  else if (z.art === 'punkt') w.g[z.i] = rund(p);
  else {
    const n = z.alt.map(g => rund([g[0] + dx, g[1] + dy]));
    if (w.g) w.g = n;
    else w.p = n[0];
  }
  male();
}
export function oben() {
  const z = zustand.zug;
  zustand.zug = null;
  if (!z) return;
  if (z.los && ['form', 'punkt'].includes(z.art)) formenGeaendert();
  if (z.los && z.art === 'rahmen') formAngaben();
  if (z.art !== 'hand' || z.los || !z.klick) return;
  const p = rund(z.klick);
  if (FORMEN[zustand.modus]) {
    zustand.neu ??= [];
    if (!zustand.neu.length || strecke(zustand.neu.at(-1), p) > 3 * V.mpp) zustand.neu.push(p);
    return male();
  }
  if (zustand.modus === 'wahl') {
    zustand.wahl = '';
    formAngaben();
    return male();
  }
  if (zustand.modus !== 'text' && !SYM[zustand.modus]) return;
  merke();
  const f =
    zustand.modus === 'text'
      ? { id: neueId(), typ: 'text', p, text: 'Text' }
      : { id: neueId(), typ: 'zeichen', sym: zustand.modus, p };
  zustand.d.formen.push(f);
  setModus('wahl');
  zustand.wahl = f.id;
  formAngaben();
  male();
  $('form').querySelector('textarea')?.select();
}
export function formFertig() {
  if (!zustand.neu) return;
  const g = zustand.neu,
    typ = zustand.modus;
  zustand.neu = null;
  if (g.length < FORMEN[typ].punkte) return male();
  merke();
  const f = { id: neueId(), typ, g };
  zustand.d.formen.push(f);
  setModus('wahl');
  zustand.wahl = f.id;
  formenGeaendert();
  male();
}
// Punkt auf einer Linie einfügen
export function doppelt(e) {
  if (zustand.neu) return formFertig();
  const f = gewaehlt();
  if (zustand.modus !== 'wahl' || !f?.g) return;
  const p = zurueckIn(V)(maus(e)),
    l = f.typ === 'flaeche' ? [...f.g, f.g[0]] : f.g;
  let i = 1,
    b = Infinity;
  for (let j = 1; j < l.length; j++) {
    const u = strecke(l[j - 1], p) + strecke(p, l[j]) - strecke(l[j - 1], l[j]);
    if (u < b) [i, b] = [j, u];
  }
  merke();
  f.g.splice(i, 0, rund(p));
  formenGeaendert();
  male();
}
export function loeschen() {
  if (!gewaehlt()) return;
  merke();
  zustand.d.formen = zustand.d.formen.filter(f => f.id !== zustand.wahl);
  zustand.wahl = '';
  formenGeaendert();
  male();
}
export function umkehren() {
  merke();
  gewaehlt().g.reverse();
  male();
}
const formenGeaendert = lauf(async () => {
  eingabe.durchfahrt();
  formAngaben();
  await eingabe.ort();
});
export function zoomen(f, q = [V.w / 2, V.h / 2]) {
  if (zustand.modus === 'rahmen' && feldVon(zustand.d)) {
    const b = feldVon(zustand.d);
    merke('rahmen');
    zustand.d.ausschnitt = { m: b.m, breite: Math.max(60, Math.min(5000, KARTE.w * b.mpp * f)) };
    formAngaben();
    return male();
  }
  const p = zurueckIn(V)(q);
  V.mpp = Math.max(0.05, Math.min(400, V.mpp * f));
  const n = zurueckIn(V)(q);
  V.m = [V.m[0] + p[0] - n[0], V.m[1] + p[1] - n[1]];
  ansicht();
}
