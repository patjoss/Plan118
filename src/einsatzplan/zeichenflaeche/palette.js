/* ---------- Palette: anklicken oder auf die Karte ziehen ---------- */
import { $, el } from '../grund.js';
import { symCanvas } from '../kartenbild.js';
import { falte } from '../plansuche.js';
import { SYM } from '../../teile/signaturen.js';
import { waehle } from './auswahl.js';
import { planPunkt } from './einrasten.js';
import { abbrechen, setzeHin, textFertig, vorlage } from './einsetzen.js';
import { hinweis, sperren } from './karte.js';
import { gebaeudeWahl } from './objekt.js';
import { male } from './schirm.js';
import { zustand } from '../zustand.js';
import { trennen } from '../../teile/trennen.js';
import { ziehbar } from '../../teile/ziehknopf.js';

const zeichenName = t => (t === 'text' ? 'Text' : SYM[t]?.name);
let zuletzt = [];
try {
  zuletzt = JSON.parse(localStorage.getItem('ep-zuletzt')) || [];
} catch {}
export function zuletztMerken(t) {
  if (zuletzt[0] === t) return;
  zuletzt = [t, ...zuletzt.filter(x => x !== t)].slice(0, 6);
  localStorage.setItem('ep-zuletzt', JSON.stringify(zuletzt));
  zuletztZeigen();
}
export function werkzeug(typ, dauer) {
  textFertig();
  if (zustand.gebaeudeWahl) gebaeudeWahl(false);
  if (!zustand.gesperrt) sperren(true);
  zustand.zug = null;
  zustand.hand = false;
  $('b-hand').ariaPressed = 'false';
  waehle(null);
  zustand.setzen = { typ, dauer };
  paletteStand();
  hinweis();
  male();
}
export function paletteStand() {
  for (const b of $('palette').querySelectorAll('.pg button'))
    b.ariaPressed = String(zustand.setzen?.typ === b.dataset.k);
}
const probe = typ => symCanvas(vorlage(typ, 0, 0));
function palettenKnopf(typ) {
  const name = zeichenName(typ),
    b = el(
      'button',
      {
        type: 'button',
        ariaLabel: name,
        title: name + '. Auf die Karte ziehen oder anklicken, Doppelklick für mehrere',
        onclick() {
          if (zustand.setzen?.typ === typ && !zustand.setzen.dauer) return abbrechen();
          werkzeug(typ);
        },
        ondblclick() {
          werkzeug(typ, typ !== 'objekt');
        }
      },
      probe(typ),
      el('span', {}, trennen(name))
    );
  b.dataset.k = typ;
  b.dataset.name = falte(name + ' ' + (SYM[typ]?.g || ''));
  ziehbar(b, {
    flaeche: $('ebene'),
    bild: () => probe(typ),
    beginnen: () => werkzeug(typ),
    ueber(e) {
      zustand.geist = e && planPunkt(e);
      male();
    },
    setzen: e => setzeHin(planPunkt(e), false),
    abbrechen
  });
  return b;
}
function zuletztZeigen() {
  const b = $('p-zuletzt'),
    l = zuletzt.filter(zeichenName);
  b.hidden = !l.length;
  b.querySelector('.pg').replaceChildren(...l.map(palettenKnopf));
  paletteStand();
}
export function paletteBauen() {
  const box = (t, ...b) => el('details', { open: true }, el('summary', {}, t), el('div', { className: 'pg' }, ...b)),
    z = box('Zuletzt verwendet'),
    e = Object.entries(SYM);
  z.id = 'p-zuletzt';
  $('palette').replaceChildren(
    el('input', {
      id: 'p-suche',
      type: 'search',
      placeholder: 'Zeichen suchen',
      ariaLabel: 'Zeichen suchen',
      oninput: paletteFiltern,
      onkeydown(e) {
        if (e.key === 'Enter')
          [...$('palette').querySelectorAll('.pg button')].find(b => !b.hidden && !b.closest('#p-zuletzt'))?.click();
      }
    }),
    box('Häufig', ...e.filter(([, d]) => !d.g).map(([k]) => palettenKnopf(k)), palettenKnopf('text')),
    z,
    ...[...new Set(e.map(([, d]) => d.g).filter(Boolean))].map(g =>
      box(g, ...e.filter(([, d]) => d.g === g).map(([k]) => palettenKnopf(k)))
    )
  );
  zuletztZeigen();
}
function paletteFiltern() {
  const w = falte($('p-suche').value).split(/\s+/).filter(Boolean);
  for (const d of $('palette').querySelectorAll('details')) {
    let n = 0;
    for (const b of d.querySelectorAll('.pg button')) {
      b.hidden = !w.every(x => b.dataset.name.includes(x));
      n += !b.hidden;
    }
    d.hidden = !n || (w.length > 0 && d.id === 'p-zuletzt');
    if (w.length) d.open = true;
  }
}
