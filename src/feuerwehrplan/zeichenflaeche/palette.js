/* ---------- Palette: anklicken oder auf den Plan ziehen ---------- */
import { paletteStand, probe } from '../blaetter.js';
import { eigenschaften } from '../eigenschaften.js';
import { bausteineZeigen } from '../extras.js';
import { $, el } from '../grund.js';
import { falte } from '../plansuche.js';
import { setzeHin, textFertig } from './einsetzen.js';
import { planPunkt } from './fang.js';
import { hinweis, sperren } from './karte.js';
import { male } from './schirm.js';
import { abbrechen } from './zeiger.js';
import { zustand } from '../zustand.js';
import { SYM } from '../../teile/signaturen.js';
import { FLAECHEN, GRUPPEN, LINIEN } from '../../teile/zeichen.js';
import { trennen } from '../../teile/trennen.js';
import { ziehbar } from '../../teile/ziehknopf.js';

let zuletzt = [];
try {
  zuletzt = JSON.parse(localStorage.getItem('fp-zuletzt')) || [];
} catch {}
export function zuletztMerken({ art, typ }) {
  if (art === 'hydrant') return;
  const k = art + ':' + typ;
  if (zuletzt[0] === k) return;
  zuletzt = [k, ...zuletzt.filter(x => x !== k)].slice(0, 8);
  localStorage.setItem('fp-zuletzt', JSON.stringify(zuletzt));
  zuletztZeigen();
}
export function werkzeug(art, typ, dauer) {
  textFertig();
  if (!zustand.gesperrt) sperren(true);
  zustand.zug = null;
  zustand.hand = false;
  $('b-hand').ariaPressed = 'false';
  zustand.gewaehlt = [];
  zustand.wahl = null;
  zustand.setzen = { art, typ, dauer };
  paletteStand();
  eigenschaften();
  hinweis();
  male();
}
function palettenKnopf(art, typ, name) {
  const einzeln = art === 'sym' || art === 'text', // Linien und Flächen zeichnet man Punkt für Punkt
    b = el(
      'button',
      {
        type: 'button',
        ariaLabel: name,
        title: name + (einzeln ? '. Auf den Plan ziehen oder anklicken, Doppelklick für mehrere' : ''),
        onclick() {
          if (zustand.setzen?.art === art && zustand.setzen.typ === typ && !zustand.setzen.dauer) return abbrechen();
          werkzeug(art, typ);
        },
        ondblclick() {
          werkzeug(art, typ, true);
        }
      },
      probe(typ, art),
      el('span', {}, trennen(name))
    );
  b.dataset.k = art + typ;
  b.dataset.name = falte(name);
  if (einzeln)
    ziehbar(b, {
      flaeche: $('ebene'),
      bild: () => probe(typ, art),
      versatz: [-30, -18],
      beginnen: () => werkzeug(art, typ),
      ueber(e) {
        zustand.geist = e && planPunkt(e);
        male();
      },
      setzen: e => setzeHin(planPunkt(e), false),
      abbrechen
    });
  return b;
}
const nameVon = k => {
  const [a, t] = k.split(':');
  return a === 'sym'
    ? SYM[t]?.name
    : a === 'linie'
      ? LINIEN[t]?.name
      : a === 'flaeche'
        ? FLAECHEN[t]?.name
        : TEXTNAME[t];
};
const TEXTNAME = { weiss: 'Text', rot: 'Warteraum, rot', gelb: 'Hinweis mit Pfeil', blau: 'Text ohne Rahmen' };
function zuletztZeigen() {
  const b = $('p-zuletzt');
  if (!b) return;
  const l = zuletzt.filter(nameVon);
  b.hidden = !l.length;
  b.querySelector('.pg').replaceChildren(...l.map(k => palettenKnopf(...k.split(':'), nameVon(k))));
  paletteStand();
}
export function paletteBauen() {
  const box = (t, offen, ...b) =>
      el('details', { open: offen }, el('summary', {}, t), el('div', { className: 'pg' }, ...b)),
    z = box('Zuletzt verwendet', true);
  z.id = 'p-zuletzt';
  $('palette').replaceChildren(
    el('input', {
      id: 'p-suche',
      type: 'search',
      placeholder: 'Zeichen suchen',
      ariaLabel: 'Zeichen suchen',
      oninput: paletteFiltern,
      onkeydown(e) {
        if (e.key === 'Enter') {
          const b = [...$('palette').querySelectorAll('.pg button')].find(b => !b.hidden && !b.closest('#p-zuletzt'));
          b?.click();
        }
      }
    }),
    z,
    box(
      'Leitungen, Wege und Flächen',
      true,
      ...Object.entries(LINIEN).map(([k, d]) => palettenKnopf('linie', k, d.name)),
      ...Object.entries(FLAECHEN).map(([k, d]) => palettenKnopf('flaeche', k, d.name))
    ),
    box(
      'Beschriftung',
      true,
      palettenKnopf('hydrant', '', 'Hydrant beschriften'),
      ...Object.entries(TEXTNAME).map(([k, n]) => palettenKnopf('text', k, n))
    ),
    ...GRUPPEN.map((g, i) =>
      box(
        g,
        i < 4,
        ...Object.entries(SYM)
          .filter(([, d]) => d.g === g)
          .map(([k, d]) => palettenKnopf('sym', k, d.name))
      )
    )
  );
  $('p-zuletzt').after(
    el('details', { id: 'p-bau', open: true }, el('summary', {}, 'Eigene Bausteine'), el('div', { className: 'bau' }))
  );
  bausteineZeigen();
  zuletztZeigen();
}
function paletteFiltern() {
  const w = falte($('p-suche').value).split(/\s+/).filter(Boolean);
  for (const d of $('palette').querySelectorAll('details')) {
    d.dataset.offen ??= String(d.open);
    if (d.id === 'p-bau') {
      d.hidden = w.length > 0;
      if (!w.length) delete d.dataset.offen;
      continue;
    }
    let n = 0;
    for (const b of d.querySelectorAll('.pg button')) {
      b.hidden = !w.every(x => b.dataset.name.includes(x));
      n += !b.hidden;
    }
    d.hidden = !n || (w.length > 0 && d.id === 'p-zuletzt');
    if (w.length) d.open = true;
    else {
      d.open = d.dataset.offen === 'true';
      delete d.dataset.offen;
    }
  }
}
