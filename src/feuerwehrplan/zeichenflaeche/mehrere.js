/* ---------- Mehrere gewählt: gemeinsame Eigenschaften ---------- */
import { sichtFelder } from '../abschnitte.js';
import { regler } from '../eigenschaften.js';
import { knopf } from '../../gemeinsam/felder.js';
import { bausteinSpeichern } from '../extras.js';
import { el, lauf } from '../grund.js';
import { merke } from '../plan.js';
import { ausblenden, ausrichten, duplizieren, loeschen } from './befehle.js';
import { male } from './schirm.js';
import { zustand } from '../zustand.js';

export function mehrereFelder() {
  const l = zustand.gewaehlt,
    kn = (w, t) => knopf(t, () => ausrichten(w)),
    fest = l.filter(e => !e.pts).length;
  return [
    el('h3', {}, `${l.length} Elemente gewählt`),
    ...(fest > 1
      ? [
          el('p', { className: 'klein' }, 'Ausrichten'),
          el(
            'div',
            { className: 'knoepfe drei3' },
            kn('l', 'Links'),
            kn('m', 'Mitte'),
            kn('r', 'Rechts'),
            kn('o', 'Oben'),
            kn('z', 'Mitte'),
            kn('u', 'Unten')
          ),
          ...(fest > 2
            ? [el('div', { className: 'knoepfe' }, kn('vx', 'Waagrecht verteilen'), kn('vy', 'Senkrecht verteilen'))]
            : [])
        ]
      : []),
    regler(
      'Grösse',
      l[0].gr || 1,
      v => {
        merke('mehrgr');
        for (const e of l) e.gr = v;
        male();
      },
      0.2,
      3
    ),
    sichtFelder(l),
    el(
      'div',
      { className: 'knoepfe' },
      knopf('Als Baustein speichern', lauf(bausteinSpeichern)),
      knopf('Duplizieren', duplizieren),
      knopf('Hier ausblenden', ausblenden),
      knopf('Löschen', loeschen)
    )
  ];
}
