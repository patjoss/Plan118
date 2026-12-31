/* ---------- Menü der rechten Maustaste ---------- */
import { $, el } from '../grund.js';
import {
  alleWaehlen,
  ausschneiden,
  bearbeiten,
  duplizieren,
  einsetzen,
  hatAblage,
  keWeg,
  mitText,
  kopieren,
  reihenfolge
} from './befehle.js';
import { KE, keNeu, keWahl } from './editor.js';
import { keSicht } from './ansicht.js';
import { beweglich, keTreffer } from './rahmen.js';
import { kePunkt } from './zeiger.js';

export const menuOffen = () => !$('ke-menu').hidden;
export function menuZu() {
  $('ke-menu').hidden = true;
}
export function menuAuf(ev) {
  const p = kePunkt(ev),
    o = keSicht().auf(p),
    t = keTreffer(p),
    m = $('ke-menu'),
    r = $('ke-flaeche').getBoundingClientRect();
  if (!t) KE.gew = [];
  else if (!KE.gew.includes(t.id)) KE.gew = [t.id];
  keNeu();
  const punkt = (name, taste, tut, an = true) =>
      an &&
      el(
        'button',
        {
          type: 'button',
          role: 'menuitem',
          onclick() {
            menuZu();
            $('ke-c').focus({ preventScroll: true });
            tut();
          }
        },
        name,
        el('kbd', {}, taste)
      ),
    fest = !beweglich().length,
    l = t
      ? [
          punkt('Text bearbeiten', 'Enter', bearbeiten, mitText(keWahl())),
          punkt('Kopieren', 'Ctrl+C', kopieren, !fest),
          punkt('Ausschneiden', 'Ctrl+X', ausschneiden, !fest),
          punkt('Duplizieren', 'Ctrl+D', duplizieren, !fest),
          punkt('Ganz nach vorne', 'Ctrl+Shift+F', () => reihenfolge(true), !fest),
          punkt('Ganz nach hinten', 'Ctrl+Shift+B', () => reihenfolge(false), !fest),
          punkt('Löschen', 'Entf', keWeg)
        ]
      : [
          punkt('Hier einfügen', 'Ctrl+V', () => einsetzen(o), hatAblage()),
          punkt('Alles auswählen', 'Ctrl+A', alleWaehlen, !!KE.k.el.length)
        ];
  const da = l.filter(Boolean);
  if (!da.length) return;
  m.replaceChildren(...da);
  m.hidden = false;
  m.style.left = Math.max(0, Math.min(ev.clientX - r.left, r.width - m.offsetWidth)) + 'px';
  m.style.top = Math.max(0, Math.min(ev.clientY - r.top, r.height - m.offsetHeight)) + 'px';
  da[0].focus();
}
