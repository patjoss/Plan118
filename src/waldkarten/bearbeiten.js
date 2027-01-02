/* ---------- Bearbeiten ---------- */
import { $, el, lauf } from './grund.js';
import { ebenenQuellen } from '../teile/ebenen/grund.js';
import { SYM } from '../teile/signaturen.js';
import { fremd, planStand } from './bestand.js';
import { FORMATE, MM, blattSicht } from './druck.js';
import { eigenschaften } from './eigenschaften.js';
import { kachelAdresse, mercAnpassung, stilHolen, wgs, zoomBei } from './geo.js';
import { BASIS } from './grundkarten.js';
import { KLASSEN, KL_IDS } from './kategorien.js';
import { vorschauAn, vorschauZeigen } from './vorschau.js';
import { da, jetzt, wegeGeaendert, wegeLaden } from './wege.js';
import { selbst, standZeigen, zeige } from './werkzeug.js';
import { male } from './zeichenflaeche.js';
import { ZEICHEN, ausschnitt, canvasStift, HYDRANT, zufahrtMalen, zName } from './zeichnen.js';
import { zustand } from './zustand.js';
import { verlauf } from '../gemeinsam/verlauf.js';

export const V = { m: [0, 0], mpp: 3, w: 800, h: 600 }; // Ansicht am Bildschirm
export const imEdit = () => !!zustand.k && !$('v-edit').hidden;
export const stand = () => JSON.stringify({ gel: zustand.gel, k: zustand.k });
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
  const s = JSON.parse(text),
    b = zustand.k.basis,
    bn = zustand.k.namen,
    id = zustand.wahl?.id;
  // Zeitstempel erneuern, damit das Zurückgenommene beim Speichern gilt
  const alt = new Map([...zustand.gel.abschnitte, ...zustand.gel.zeichen].map(o => [o.id, JSON.stringify(o)])),
    frisch = (neu, jetztDa) => {
      const vonAndern = new Map(jetztDa.filter(o => fremd.get(o.id) === o).map(o => [o.id, o])),
        ids = new Set(neu.map(o => o.id));
      neu = neu.map(o => vonAndern.get(o.id) || o);
      for (const o of neu) if (alt.get(o.id) !== JSON.stringify(o) && !vonAndern.has(o.id)) o.t = jetzt();
      return [
        ...neu,
        ...jetztDa.filter(o => !ids.has(o.id)).map(o => vonAndern.get(o.id) || { ...o, weg: 1, t: jetzt() })
      ];
    };
  zustand.gel = {
    abschnitte: frisch(s.gel.abschnitte, zustand.gel.abschnitte),
    zeichen: frisch(s.gel.zeichen, zustand.gel.zeichen)
  };
  // Ob die Karte online steht, ist sofort gespeichert und gehört nicht zu «Rückgängig»
  const { revision, veroeffentlicht, online } = zustand.k;
  zustand.k = { ...s.k, revision, veroeffentlicht, online };
  quelleText();
  wegeGeaendert();
  angefasst();
  zustand.letzter = '';
  zustand.wahl = [...da(zustand.gel.abschnitte), ...da(zustand.gel.zeichen)].find(o => o.id === id) || null;
  if (zustand.k.basis !== b || zustand.k.namen !== bn) hintergrundWechseln();
  titel();
  knoepfe();
  eigenschaften();
  male();
}
export function knoepfe() {
  $('b-undo').disabled = !zustand.zurueck.length;
  $('b-redo').disabled = !zustand.vor.length;
}
export function titel() {
  $('titel').textContent = zustand.k.name;
}
export function oeffne(karteDaten, neu = false) {
  selbst.stopp();
  zustand.k = structuredClone(karteDaten);
  zustand.zurueck = [];
  zustand.vor = [];
  zustand.geaendert = false;
  zustand.istNeu = neu;
  zustand.seitAnfang = neu;
  zustand.anfangGruen = planStand(zustand.k) === 'gruen';
  zustand.anfang = stand();
  $('sicher').textContent = '';
  standZeigen();
  zustand.wahl = zustand.ueber = zustand.neuerWeg = null;
  zeige('edit');
  if (vorschauAn) vorschauZeigen(false);
  titel();
  werkzeug();
  setModus('wahl');
  karteStarten();
  ganz();
  knoepfe();
}
export function groesseLesen() {
  const r = $('rahmen').getBoundingClientRect(),
    c = $('ebene'),
    f = devicePixelRatio || 1;
  V.w = r.width;
  V.h = r.height;
  c.width = Math.round(r.width * f);
  c.height = Math.round(r.height * f);
}
function karteStarten() {
  zustand.karte?.remove();
  groesseLesen();
  zustand.karte = new maplibregl.Map({
    container: 'karte',
    style: { version: 8, sources: {}, layers: [] },
    interactive: false,
    transformRequest: kachelAdresse,
    attributionControl: false,
    center: wgs(zustand.k.mitte),
    zoom: 14,
    fadeDuration: 0
  });
  zustand.karte.on('error', e => console.warn(e.error));
  hintergrundWechseln();
  ansicht();
}
export const faltMass = k => {
  const f = FORMATE[k.format];
  return Math.round(f.w / f.falt[0] / MM) + ' × ' + Math.round(f.h / f.falt[1] / MM);
};
export const quelleText = () => {
  $('quelle').textContent = [BASIS[zustand.k.basis].quelle, ...ebenenQuellen(zustand.k.ebenen)].join(' | ');
};
export const hintergrundWechseln = lauf(async () => {
  quelleText();
  const fuer = zustand.k,
    s = await stilHolen(zustand.k);
  if (zustand.k === fuer || zustand.k?.basis === fuer.basis) zustand.karte.setStyle(s, { diff: false });
});
let ladeTimer;
export function ansicht() {
  if (!zustand.karte || !V.w) return;
  V.mpp = Math.max(0.15, Math.min(40, V.mpp));
  const a = mercAnpassung(V.m),
    d = $('karte').style,
    h = Math.ceil(V.h / a.sy) + 6,
    w = V.w + 4;
  d.width = w + 'px';
  d.height = h + 'px';
  d.left = '-2px';
  d.top = (V.h - h) / 2 + 'px';
  d.transform = `scale(1,${a.sy})`;
  zustand.karte.resize();
  zustand.karte.jumpTo({ center: wgs(V.m), zoom: zoomBei(V.mpp, a.kx), bearing: a.drehung });
  male();
  clearTimeout(ladeTimer);
  ladeTimer = setTimeout(lauf(nachladen), 250);
}
export const nahGenug = () => V.mpp <= 6;
async function nachladen() {
  if ($('v-edit').hidden) return;
  if (!nahGenug()) {
    hinweis();
    return;
  }
  const b = ausschnitt(V);
  $('hinweis').textContent = 'Wege werden geladen …';
  try {
    await wegeLaden(b, male);
  } finally {
    hinweis();
    male();
  }
}
export function ganz() {
  const b = blattSicht(zustand.k);
  V.m = zustand.k.mitte.slice();
  V.mpp = Math.max((b.w * b.mpp) / (V.w - 30), (b.h * b.mpp) / (V.h - 30));
  ansicht();
}
const HINWEIS = {
  wahl: 'Klick auf einen Weg oder ein Zeichen',
  teilen: 'Klick auf den Weg an der Stelle, wo die Befahrbarkeit wechselt',
  weg: 'Punkte klicken, Doppelklick oder Enter beendet den Weg',
  rahmen: 'Karte ziehen, bis der Ausschnitt stimmt'
};
export function hinweis() {
  $('hinweis').textContent =
    !nahGenug() && zustand.modus !== 'wahl' && zustand.modus !== 'rahmen'
      ? 'Näher heranzoomen, dann erscheinen die Wege'
      : KLASSEN[zustand.modus]
        ? `Klick auf Abschnitte: ${KLASSEN[zustand.modus].name}. Gedrückt über mehrere fahren geht auch.`
        : zustand.modus === 'weg0'
          ? 'Klick auf Abschnitte setzt sie zurück auf nicht beurteilt'
          : HINWEIS[zustand.modus] || `Klick setzt: ${zName(zustand.modus)}`;
}
export function setModus(m) {
  zustand.modus = m;
  zustand.neuerWeg = null;
  if (m !== 'wahl') zustand.wahl = null;
  for (const b of $('werkzeug').querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.m === m));
  $('ebene').style.cursor = m === 'wahl' ? 'grab' : m === 'rahmen' ? 'move' : 'crosshair';
  hinweis();
  eigenschaften();
  male();
}
function probe(m) {
  const c = el('canvas', { width: 108, height: 66 }),
    x = c.getContext('2d'),
    S = canvasStift(x);
  x.scale(3, 3);
  const q = KLASSEN[m];
  if (q)
    S.linie(
      [
        [3, 16],
        [13, 7],
        [33, 9]
      ],
      q.f,
      q.w * 1.2,
      q.d
    );
  else if (m === 'weg0')
    S.linie(
      [
        [3, 16],
        [13, 7],
        [33, 9]
      ],
      '#555',
      1.8,
      [5, 4]
    );
  else if (m === 'zufahrt') zufahrtMalen(S, [30, 4], 60, 18, 6);
  else if (m === 'hydrant') S.kreis(18, 11, 5, HYDRANT, '#ffffff', 0.7);
  else if (m === 'text') S.text('Text', 18, 11, 12, '#111');
  else if (SYM[m]) S.bild(m, 18, 11, Math.min(20 / SYM[m].h, 32 / SYM[m].w));
  else if (m === 'teilen') {
    S.linie(
      [
        [2, 11],
        [14, 11]
      ],
      '#33a02c',
      3
    );
    S.linie(
      [
        [22, 11],
        [34, 11]
      ],
      '#ff9f00',
      3
    );
    S.linie(
      [
        [18, 3],
        [18, 19]
      ],
      '#111',
      1.5
    );
  } else if (m === 'weg') {
    S.linie(
      [
        [4, 17],
        [14, 6],
        [32, 12]
      ],
      '#111',
      1.6
    );
    for (const p of [
      [4, 17],
      [14, 6],
      [32, 12]
    ])
      S.kreis(...p, 2.4, '#fff', '#111', 1.2);
  } else if (m === 'wahl')
    S.flaeche(
      [
        [13, 2],
        [13, 18],
        [17.3, 14],
        [20, 20],
        [22.6, 18.8],
        [20, 13],
        [25.6, 13]
      ],
      '#111'
    );
  else if (m === 'rahmen')
    S.flaeche(
      [
        [5, 3],
        [31, 3],
        [31, 19],
        [5, 19]
      ],
      null,
      '#111',
      2
    );
  return c;
}
export const TASTEN = { v: 'wahl', 0: 'weg0', t: 'teilen', w: 'weg', z: 'zufahrt' };
export function werkzeug() {
  const kn = (m, name) => {
    const t = Object.entries(TASTEN).find(e => e[1] === m)?.[0],
      b = el(
        'button',
        {
          type: 'button',
          onclick() {
            setModus(zustand.modus === m && m !== 'wahl' ? 'wahl' : m);
          }
        },
        probe(m),
        name,
        ...(t ? [el('kbd', {}, t.toUpperCase())] : [])
      );
    b.dataset.m = m;
    return b;
  };
  $('werkzeug').replaceChildren(
    kn('wahl', 'Auswählen'),
    el('h3', {}, 'Befahrbar für'),
    ...KL_IDS.map(m => kn(m, KLASSEN[m].name)),
    kn('weg0', 'nicht beurteilt'),
    el('h3', {}, 'Wege'),
    kn('teilen', 'Abschnitt teilen'),
    kn('weg', 'Fehlenden Weg zeichnen'),
    el('h3', {}, 'Zeichen'),
    ...ZEICHEN.map(z => kn(z, zName(z))),
    el('h3', {}, 'Ausschnitt'),
    kn('rahmen', 'Ausschnitt verschieben')
  );
}
