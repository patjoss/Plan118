/* ---------- Werkzeugleiste über der Karte ---------- */
import { $, el } from '../grund.js';
import { ganzeKarte, zoomen } from './ansicht.js';
import { drehen, duplizieren, keRedo, keUndo, keWeg, reihenfolge } from './befehle.js';
import { KE, keMal, keNeu, keWahlen } from './editor.js';
import { werkzeug } from './palette.js';
import { beweglich } from './rahmen.js';
import { SYM } from '../../teile/signaturen.js';

const drehbar = () => keWahlen().some(e => SYM[e.typ]?.dreh);
// [id, Name, Taste, Zeichnung, was es tut, wann es geht]
// Als Funktion, weil sich die Dateien des Editors gegenseitig brauchen und erst nach dem Laden alles da ist
const knoepfe = () => [
  [
    [
      'ke-zurueck',
      'Rückgängig',
      'Ctrl+Z',
      'M9 7L4.500 11.500 9 16M5 11.500h9a5 5 0 0 1 0 10h-3',
      keUndo,
      () => KE.zurueck.length
    ],
    [
      'ke-vor',
      'Wiederholen',
      'Ctrl+Y',
      'M15 7l4.500 4.500L15 16M19 11.500h-9a5 5 0 0 0 0 10h3',
      keRedo,
      () => KE.vor.length
    ]
  ],
  [
    ['ke-doppelt', 'Duplizieren', 'Ctrl+D', 'M8 8h12v12H8zM16 8V4H4v12h4', duplizieren, () => beweglich().length],
    [
      'ke-drehen',
      'Um 45° drehen',
      'R',
      'M19 12a7 7 0 1 1-2.500-5.400M17 2.500v4.500h-4.500',
      () => drehen(45),
      drehbar
    ],
    [
      'ke-vorne',
      'Ganz nach vorne',
      'Ctrl+Shift+F',
      'M4 4h10v10H4z|M10 17v3h10V10h-3',
      () => reihenfolge(true),
      () => KE.gew.length
    ],
    [
      'ke-hinten',
      'Ganz nach hinten',
      'Ctrl+Shift+B',
      'M4 4h10v3M4 4v10h3|M10 10h10v10H10z',
      () => reihenfolge(false),
      () => KE.gew.length
    ],
    ['ke-loeschen', 'Löschen', 'Entf', 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5', keWeg, () => KE.gew.length]
  ],
  [
    ['ke-kleiner', 'Ansicht verkleinern', '-', 'M5 12h14', () => zoomen(1 / 1.25)],
    ['ke-zoom', 'Ganze Karte zeigen', '0', '', ganzeKarte],
    ['ke-groesser', 'Ansicht vergrössern', '+', 'M5 12h14M12 5v14', () => zoomen(1.25)],
    [
      'ke-hand',
      'Ansicht schieben',
      'Leertaste halten',
      'M12 3v18M3 12h18M9.500 5.500L12 3l2.500 2.500M9.500 18.500L12 21l2.500-2.500M5.500 9.500L3 12l2.500 2.500M18.500 9.500L21 12l-2.500 2.500',
      hand
    ]
  ]
];
function bild(d) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('aria-hidden', 'true');
  for (const t of d.split('|')) {
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', t);
    s.append(p);
  }
  return s;
}
function hand() {
  KE.hand = !KE.hand;
  if (KE.hand) werkzeug(null);
  leisteStand();
}
// Verschieben und Zoomen wirken jetzt auf den Ausschnitt, der gedruckt wird
export function ausschnittModus(an) {
  if (KE.ausschnitt === an || (an && KE.k.eigen)) return;
  if (an) {
    werkzeug(null);
    KE.gew = [];
    KE.hand = false;
  }
  KE.ausschnitt = an;
  $('ke-modus').hidden = !an;
  keNeu();
}
export function leisteBauen() {
  $('ke-knoepfe').replaceChildren(
    ...knoepfe().map(g =>
      el(
        'div',
        { className: 'gr' },
        ...g.map(([id, name, taste, d, tut]) =>
          el(
            'button',
            {
              id,
              type: 'button',
              title: `${name} (${taste})`,
              ariaLabel: name,
              onclick() {
                tut();
                $('ke-c').focus({ preventScroll: true });
              }
            },
            d ? bild(d) : '100 %'
          )
        )
      )
    )
  );
  $('ke-ausschnitt').onclick = () => ausschnittModus(!KE.ausschnitt);
  $('ke-modus-zu').onclick = () => {
    ausschnittModus(false);
    keMal();
  };
}
export function leisteStand() {
  for (const g of knoepfe()) for (const [id, , , , , geht] of g) if (geht) $(id).disabled = !geht();
  $('ke-hand').ariaPressed = String(KE.hand);
  $('ke-ausschnitt').ariaPressed = String(KE.ausschnitt);
}
