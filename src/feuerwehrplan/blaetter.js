/* ---------- Bedienung: Palette, Blätter, Eigenschaften ---------- */
import { abschnittTitel } from './abschnitte.js';
import { pfeilLinie, umriss } from './elemente.js';
import { $, el, neueId } from './grund.js';
import { merke, neuesBlatt } from './plan.js';
import { blattOeffnen, einpassen } from './zeichenflaeche/karte.js';
import { zustand } from './zustand.js';
import { SYM, Z } from '../teile/signaturen.js';
import { FLAECHEN, LINIEN, TEXTE } from '../teile/zeichen.js';

export function probe(typ, art) {
  const c = el('canvas', { width: 120, height: 72 }),
    x = c.getContext('2d');
  x.scale(2, 2);
  c.style.width = '60px';
  c.style.height = '36px';
  if (art === 'sym') {
    const d = SYM[typ],
      f = Math.min(1, 34 / d.h, 56 / d.w);
    x.translate(30, 18);
    x.scale(f, f);
    d.masse ? Z.stell(x, 32, 18) : d.z(x, { text: d.text });
  } else if (art === 'linie') {
    const d = LINIEN[typ];
    pfeilLinie(
      x,
      [
        [8, 26],
        [26, 14],
        [52, 18]
      ],
      d.farbe,
      d.lw,
      d.spitze,
      0.8
    );
    if (d.zeichen) umriss(x, d.zeichen, 13, d.farbe, 27, 15);
  } else if (art === 'flaeche') {
    const d = FLAECHEN[typ];
    if (d.strich) x.setLineDash([5, 3]);
    Z.poly(
      x,
      [
        [8, 12],
        [30, 4],
        [52, 14],
        [46, 32],
        [14, 30]
      ],
      d.fuell || null,
      d.farbe,
      d.lw
    );
  } else if (art === 'text') {
    const [f, s, r] = TEXTE[typ];
    if (f) Z.feld(x.translate(30, 18) || x, 50, 22, f, r, 1);
    else x.translate(30, 18);
    Z.text(x, 'Text', 12, s, 0.6);
  } else {
    x.translate(20, 18);
    SYM.hydrant.z(x);
    Z.text(x, '32', 12, '#111', 0, 20);
  }
  return c;
}
export function paletteStand() {
  for (const b of $('palette').querySelectorAll('.pg button'))
    b.setAttribute('aria-pressed', String(!!zustand.setzen && b.dataset.k === zustand.setzen.art + zustand.setzen.typ));
}
export function blattReiter() {
  $('blaetter').replaceChildren(
    ...zustand.doc.blaetter.map(b => {
      const k = el(
        'button',
        {
          type: 'button',
          onclick() {
            blattOeffnen(b);
          }
        },
        b.titel
      );
      k.setAttribute('role', 'tab');
      k.setAttribute('aria-selected', String(b === zustand.blatt));
      return k;
    }),
    el(
      'select',
      {
        ariaLabel: 'Blatt hinzufügen',
        onchange(e) {
          blattDazu(e.target.value);
        }
      },
      el('option', { value: '' }, '+ Blatt'),
      ...zustand.doc.abschnitte
        .filter(f => f.name && !zustand.doc.blaetter.some(b => b.abschnitte?.length === 1 && b.abschnitte[0] === f.id))
        .map(f => el('option', { value: 'a:' + f.id }, abschnittTitel(f.name))),
      ...['Schadenplatzorganisation', 'Situationsplan', 'Fluchtweg Tiere', 'Fluchtwege', 'Leeres Blatt'].map(t =>
        el('option', { value: 't:' + t }, t)
      ),
      el('option', { value: 'k' }, 'Dieses Blatt kopieren')
    )
  );
}
function blattDazu(w) {
  if (!w) return;
  merke();
  let b;
  if (w === 'k') b = { ...structuredClone(zustand.blatt), id: neueId(), titel: zustand.blatt.titel + ' (Kopie)' };
  else if (w[0] === 'a') {
    const f = zustand.doc.abschnitte.find(f => f.id === w.slice(2));
    b = neuesBlatt(abschnittTitel(f.name), zustand.blatt.karte, [f.id]);
    const k =
      zustand.doc.elemente.some(e => e.abschnitt === f.id) &&
      einpassen({ ...b, aus: zustand.doc.elemente.filter(e => e.abschnitt !== f.id).map(e => e.id) });
    if (k) Object.assign(b.karte, k);
  }
  // Ein neues Themenblatt zeigt nur Allgemeines, die Abschnitte lassen sich rechts einschalten
  else b = neuesBlatt(w.slice(2), zustand.blatt.karte, w === 't:Schadenplatzorganisation' ? null : []);
  if (w === 'k')
    for (const e of zustand.doc.elemente)
      if (e.orte?.[zustand.blatt.id]) e.orte[b.id] = structuredClone(e.orte[zustand.blatt.id]);
  zustand.doc.blaetter.push(b);
  blattOeffnen(b);
}
