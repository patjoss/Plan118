/* ---------- Zeichen links im Karteneditor: anklicken oder auf die Karte ziehen ---------- */
import { trennen } from '../../teile/trennen.js';
import { $, el, neueId } from '../grund.js';
import { falte } from '../../gemeinsam/suchtext.js';
import { legendenBild } from './bild.js';
import { keMerke, textBearbeiten } from './befehle.js';
import { KE, keHinweis, keMal, keNeu } from './editor.js';
import { KARTENSYM } from './grundkarten.js';
import { keSeite, keSicht } from './ansicht.js';
import { ausschnittModus, leisteStand } from './leiste.js';
import { aufFlaeche, kePunkt } from './zeiger.js';

const HINWEIS = {
  strich: 'In der Karte ziehen, um die Linie zu zeichnen.',
  text: 'Auf die Stelle klicken, die beschriftet wird.',
  gewaesser: 'Bach oder Fluss anklicken. Der ganze Lauf wird markiert.',
  sym: 'In die Karte klicken, um das Zeichen zu setzen.'
};
const gleich = (a, b) => !!a && !!b && a.art === b.art && a.typ === b.typ;
export function werkzeug(w, weiter = false) {
  KE.werkzeug = w;
  KE.weiter = weiter && w?.art !== 'gewaesser';
  KE.geist = null;
  if (w) {
    KE.gew = [];
    KE.hand = false;
    ausschnittModus(false);
  }
  keNeu();
  keHinweis(w ? HINWEIS[w.art] + (KE.weiter ? ' Mehrere nacheinander, fertig mit Escape.' : '') : '');
  werkzeugStand();
  leisteStand();
}
function werkzeugStand() {
  for (const b of $('ke-links').querySelectorAll('.werk button'))
    b.setAttribute('aria-pressed', String(gleich(KE.werkzeug, b.werk)));
}
export function neuesElement(w, o) {
  const k = KE.k,
    e = { id: neueId(), art: w.art, typ: w.typ };
  if (w.art === 'strich')
    return {
      ...e,
      pts: [
        [o[0] - k.b * 0.05, o[1]],
        [o[0] + k.b * 0.05, o[1]]
      ]
    };
  if (w.art === 'text') {
    const s = keSeite(),
      auf = k.eigen || keSicht().ab(o)[1] - s.y > s.h * 0.25 ? 1 : -1;
    return { ...e, text: 'Text', stil: 'rot', ziel: o, p: [o[0] + k.b * 0.09, o[1] + auf * k.b * 0.06] };
  }
  return { ...e, p: o };
}
export function setzeHin(o, weiter = false) {
  keMerke();
  const w = KE.werkzeug,
    e = neuesElement(w, o);
  KE.k.el.push(e);
  if (weiter) {
    KE.gew = [];
    return keMal();
  }
  werkzeug(null);
  KE.gew = [e.id];
  keNeu();
  if (e.art === 'text') setTimeout(() => textBearbeiten(e, true));
}
function knopf(art, typ, name) {
  const w = { art, typ };
  let gezogen = false;
  const bild = () => {
      const k = art === 'text' ? null : legendenBild(JSON.stringify([art, typ, '', '', name]));
      return k ? el('img', { src: k.toDataURL(), alt: '', height: 30, draggable: false }) : el('b', {}, 'Aa');
    },
    b = el(
      'button',
      {
        type: 'button',
        'aria-label': name,
        title: name + (art === 'gewaesser' ? '' : ': auf die Karte ziehen oder anklicken, Doppelklick für mehrere'),
        onclick(ev) {
          if (gezogen) return;
          if (ev.detail > 1) werkzeug(w, true);
          else werkzeug(gleich(KE.werkzeug, w) ? null : w);
        }
      },
      bild(),
      el('span', {}, trennen(name))
    );
  b.werk = w;
  b.dataset.name = falte(name);
  if (art === 'gewaesser') return b;
  b.onpointerdown = ev => {
    if (ev.button || ev.pointerType === 'touch') return;
    const { clientX: x0, clientY: y0 } = ev;
    let f = null;
    const weg = () => {
        for (const [n, h] of Object.entries(hoerer)) removeEventListener(n, h, true);
        f?.remove();
        document.body.classList.remove('ke-zieht');
        setTimeout(() => {
          gezogen = false;
        });
      },
      hoerer = {
        pointermove(e) {
          if (!f) {
            if (Math.hypot(e.clientX - x0, e.clientY - y0) < 6) return;
            gezogen = true;
            werkzeug(w);
            f = el('div', { className: 'ke-fliegt' }, bild());
            $('d-karte').append(f);
            document.body.classList.add('ke-zieht');
          }
          const drin = aufFlaeche(e);
          f.style.left = e.clientX + 'px';
          f.style.top = e.clientY + 'px';
          f.hidden = drin;
          KE.geist = drin ? neuesElement(w, keSicht().auf(kePunkt(e))) : null;
          keMal();
        },
        pointerup(e) {
          const g = gezogen;
          weg();
          if (g) aufFlaeche(e) ? setzeHin(keSicht().auf(kePunkt(e))) : werkzeug(null);
        },
        pointercancel() {
          weg();
          werkzeug(null);
        },
        keydown(e) {
          if (e.key !== 'Escape') return;
          e.preventDefault();
          e.stopPropagation();
          weg();
          werkzeug(null);
        }
      };
    for (const [n, h] of Object.entries(hoerer)) addEventListener(n, h, true);
  };
  return b;
}
const gruppe = (titel, offen, ...l) => {
  const d = el('details', { open: offen }, el('summary', {}, titel), el('div', { className: 'werk' }, ...l));
  d.dataset.g = titel;
  return d;
};
export function paletteBauen() {
  const g = {},
    da = $('ke-sym').querySelectorAll('details'),
    offen = new Set(
      da.length ? [...da].filter(d => d.open).map(d => d.dataset.g) : ['Häufig', 'Objekt', 'Löschwasser und Geräte']
    );
  $('ke-basis').replaceChildren(
    knopf('text', '', 'Beschriftung'),
    knopf('strich', 'sperre', 'Sperre'),
    knopf('strich', 'pfeil', 'Pfeil'),
    knopf('strich', 'linie', 'Linie'),
    ...(KE.k.eigen ? [] : [knopf('gewaesser', '', 'Bach oder Fluss')])
  );
  for (const [k, d] of KARTENSYM) (g[d.g || 'Häufig'] ??= []).push(knopf('sym', k, d.name));
  $('ke-sym').replaceChildren(...Object.entries(g).map(([n, l]) => gruppe(n, offen.has(n), ...l)));
  $('ke-psuche').value = '';
}
let vorher = null; // welche Gruppen vor dem Suchen offen waren
export function paletteFiltern() {
  const w = falte($('ke-psuche').value).split(/\s+/).filter(Boolean),
    l = [...$('ke-sym').querySelectorAll('details')];
  if (w.length) vorher ??= l.map(d => d.open);
  for (const b of $('ke-links').querySelectorAll('.werk button')) b.hidden = !w.every(x => b.dataset.name.includes(x));
  l.forEach((d, i) => {
    d.hidden = !d.querySelector('button:not([hidden])');
    d.open = w.length ? true : (vorher?.[i] ?? d.open);
  });
  if (!w.length) vorher = null;
}
