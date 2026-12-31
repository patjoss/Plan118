/* ---------- Leiste unter der Karte: Eigenschaften der Auswahl ---------- */
import { $, el } from '../grund.js';
import { SYM, SYMNAME } from '../../teile/signaturen.js';
import { FB, FH, aufSchirm, ganzerPlan, symbole } from './ansicht.js';
import { drehbar, huelle, vereint, waehle, waehleAlle } from './auswahl.js';
import {
  ausschneiden,
  drehen,
  duplizieren,
  einsetzen,
  kopieren,
  loeschen,
  ohneObjekt,
  reihenfolge
} from './befehle.js';
import { alleTreffer, rahmenPunkt } from './einrasten.js';
import { textBearbeiten } from './einsetzen.js';
import { male } from './schirm.js';
import { zustand } from '../zustand.js';

export function symLeiste() {
  const s = zustand.einz,
    dreh = zustand.gew.some(drehbar),
    frei = zustand.gew.filter(x => !SYM[x.typ]?.masse);
  $('symwerk').hidden = !zustand.gew.length;
  if (!zustand.gew.length) return;
  $('symname').textContent = s ? SYMNAME[s.typ] || 'Text' : zustand.gew.length + ' Zeichen';
  $('symdreh').hidden = !dreh;
  $('symrot').value = zustand.gew.find(drehbar)?.rot || 0;
  $('symgross').hidden = !frei.length;
  $('symgr').value = Math.round((frei[0]?.gr || 1) * 100);
  $('symmass').hidden = !SYM[s?.typ]?.masse;
  if (document.activeElement !== $('syml')) $('syml').value = s?.l || 11;
  if (document.activeElement !== $('symb')) $('symb').value = s?.b || 6;
  $('b-symtext').hidden = s?.typ !== 'text';
  $('symrichten').hidden = zustand.gew.length < 2;
  for (const b of $('symrichten').querySelectorAll('[data-wie^=v]')) b.hidden = zustand.gew.length < 3;
}

/* ---------- Kleine Leiste an der Auswahl und Menü der rechten Maustaste ---------- */
const BILD = {
  text: 'M4 5h12M10 5v11',
  kopie: 'M7 7h9v9H7zM4 13V4h9',
  vorne: 'M4 4h8v8H4zM8 14v2h8V8h-2',
  hinten: 'M8 8h8v8H8zM12 6V4H4v8h2',
  drehen: 'M15 6a6 6 0 1 0 1 5M15 2v4h-4',
  weg: 'M4 6h12M8 6V4h4v2M6 6l1 11h6l1-11'
};
const bild = n => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 20 20');
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('d', BILD[n]);
  s.append(p);
  return s;
};
let leisteFuer = null;
export function werkzeugleiste() {
  const l = $('auswahlleiste'),
    an =
      zustand.gesperrt &&
      zustand.gew.length &&
      !zustand.zug &&
      !zustand.setzen &&
      !zustand.schreibt &&
      $('menu').hidden;
  l.hidden = !an;
  if (!an) return;
  if (zustand.gew !== leisteFuer) {
    leisteFuer = zustand.gew;
    const b = (n, t, f) => {
      const k = el('button', { type: 'button', title: t, ariaLabel: t, onclick: f });
      k.append(bild(n));
      return k;
    };
    l.replaceChildren(
      ...(zustand.einz?.typ === 'text'
        ? [b('text', 'Text bearbeiten (Enter)', () => textBearbeiten(zustand.einz))]
        : []),
      ...(zustand.gew.some(drehbar) ? [b('drehen', 'Um 45° drehen (R)', () => drehen(45))] : []),
      ...(ohneObjekt(zustand.gew).length ? [b('kopie', 'Duplizieren (Ctrl+D)', duplizieren)] : []),
      b('vorne', 'Nach vorne', () => reihenfolge(true)),
      b('hinten', 'Nach hinten', () => reihenfolge(false)),
      b('weg', 'Löschen (Entf)', loeschen)
    );
  }
  const h = vereint(zustand.gew.map(huelle)),
    [x, y] = aufSchirm([(h.l + h.r) / 2, h.o]),
    unten = aufSchirm([0, h.u])[1],
    w = l.offsetWidth,
    o = y - l.offsetHeight - (zustand.gew.some(drehbar) ? 40 : 14);
  l.style.left = Math.max(4, Math.min(FB - w - 4, x - w / 2)) + 'px';
  l.style.top =
    Math.max(4, o > 4 ? Math.min(o, FH - l.offsetHeight - 4) : Math.min(FH - l.offsetHeight - 4, unten + 16)) + 'px';
}
export function menuZu() {
  if (!$('menu').hidden) {
    $('menu').hidden = true;
    male();
  }
}
export function menuAuf(ev, p) {
  const alle = alleTreffer(p);
  if (alle.length && !alle.some(s => zustand.gew.includes(s))) waehle(alle[0]);
  else if (!alle.length) waehle(null);
  const m = $('menu'),
    z = (t, f, k = '') =>
      el(
        'button',
        {
          type: 'button',
          role: 'menuitem',
          onclick() {
            menuZu();
            $('ebene').focus({ preventScroll: true });
            f();
          }
        },
        t,
        el('kbd', {}, k)
      ),
    strich = () => el('hr'),
    n = zustand.gew.length,
    kop = ohneObjekt(zustand.gew).length;
  m.replaceChildren(
    ...(zustand.einz?.typ === 'text' ? [z('Text bearbeiten', () => textBearbeiten(zustand.einz), 'Enter')] : []),
    ...(kop
      ? [
          z('Duplizieren', duplizieren, 'Ctrl+D'),
          z('Kopieren', kopieren, 'Ctrl+C'),
          z('Ausschneiden', ausschneiden, 'Ctrl+X')
        ]
      : []),
    ...(zustand.ablage.length ? [z('Hier einfügen', () => einsetzen(p), 'Ctrl+V')] : []),
    ...(n
      ? [
          ...(kop ? [strich()] : []),
          z('Nach vorne', () => reihenfolge(true), 'Ctrl+Shift+F'),
          z('Nach hinten', () => reihenfolge(false), 'Ctrl+Shift+B'),
          strich(),
          z('Löschen', loeschen, 'Entf')
        ]
      : [z('Alles auswählen', () => waehleAlle([...symbole()]), 'Ctrl+A'), z('Ganzen Plan zeigen', ganzerPlan, '0')])
  );
  m.hidden = false;
  const [x, y] = rahmenPunkt(ev);
  m.style.left = Math.max(4, Math.min(FB - m.offsetWidth - 4, x)) + 'px';
  m.style.top = Math.max(4, Math.min(FH - m.offsetHeight - 4, y)) + 'px';
  m.querySelector('button')?.focus({ preventScroll: true });
  male();
}
