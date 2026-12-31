/* ---------- Kleine Leiste an der Auswahl und Menü der rechten Maustaste ---------- */
import { bausteinSpeichern } from '../extras.js';
import { auf, sicht } from '../geometrie.js';
import { $, el, lauf } from '../grund.js';
import { merke } from '../plan.js';
import { hydrantBeschriften } from '../swisstopo.js';
import { FB, FH, aufSchirm, ganzesBlatt } from './ansicht.js';
import { alleSichtbaren, waehle, waehleAlle } from './auswahl.js';
import {
  ausblenden,
  ausschneiden,
  drehen,
  duplizieren,
  einsetzen,
  kopieren,
  loeschen,
  punktWeg,
  reihenfolge
} from './befehle.js';
import { beschriftbar, schreibt, textBearbeiten } from './einsetzen.js';
import { alleTreffer, rahmenPunkt } from './fang.js';
import { huelle, male, vereint } from './schirm.js';
import { griffAn } from './zeiger.js';
import { zustand } from '../zustand.js';
import { SYM } from '../../teile/signaturen.js';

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
let leisteFuer = '';
export function werkzeugleiste() {
  const l = $('leiste'),
    an =
      zustand.gesperrt && zustand.gewaehlt.length && !zustand.zug && !zustand.setzen && !schreibt && $('menu').hidden;
  l.hidden = !an;
  if (!an) return;
  const s = zustand.gewaehlt.map(e => e.id).join();
  if (s !== leisteFuer) {
    leisteFuer = s;
    const b = (n, t, f) => {
      const k = el('button', { type: 'button', title: t, ariaLabel: t, onclick: f });
      k.append(bild(n));
      return k;
    };
    l.replaceChildren(
      ...(zustand.wahl && beschriftbar(zustand.wahl)
        ? [b('text', 'Text bearbeiten (Enter)', () => textBearbeiten(zustand.wahl))]
        : []),
      ...(zustand.gewaehlt.some(e => SYM[e.typ]?.dreh) ? [b('drehen', 'Um 45° drehen (R)', () => drehen(45))] : []),
      b('kopie', 'Duplizieren (Ctrl+D)', duplizieren),
      b('vorne', 'Nach vorne', () => reihenfolge(true)),
      b('hinten', 'Nach hinten', () => reihenfolge(false)),
      b('weg', 'Löschen (Entf)', loeschen)
    );
  }
  const h = vereint(zustand.gewaehlt.map(e => huelle(sicht(e, zustand.blatt)))),
    [x, y] = aufSchirm([(h.l + h.r) / 2, h.o]),
    unten = aufSchirm([0, h.u])[1],
    w = l.offsetWidth,
    o = y - l.offsetHeight - (zustand.gewaehlt.some(e => SYM[e.typ]?.dreh) ? 40 : 14);
  l.style.left = Math.max(4, Math.min(FB - w - 4, x - w / 2)) + 'px';
  l.style.top = (o > 4 ? o : Math.min(FH - l.offsetHeight - 4, unten + 16)) + 'px';
}
export function menuZu() {
  if (!$('menu').hidden) {
    $('menu').hidden = true;
    male();
  }
}
export function menuAuf(ev, p) {
  const alle = alleTreffer(p),
    g = zustand.wahl?.pts && griffAn(p);
  if (!g) {
    if (alle.length && !alle.some(t => zustand.gewaehlt.includes(t.e))) waehle(alle[0].e);
    else if (!alle.length) waehle(null);
  }
  const m = $('menu'),
    z = (t, f, k = '') =>
      el(
        'button',
        {
          type: 'button',
          role: 'menuitem',
          onclick() {
            menuZu();
            f();
            $('ebene').focus({ preventScroll: true });
          }
        },
        t,
        el('kbd', {}, k)
      ),
    strich = () => el('hr'),
    n = zustand.gewaehlt.length;
  m.replaceChildren(
    ...(g?.art === 'punkt'
      ? [z('Punkt löschen', () => punktWeg(g.i)), strich()]
      : g?.art === 'neu'
        ? [
            z('Punkt einfügen', () => {
              merke();
              zustand.wahl.pts.splice(g.i, 0, auf(g.p, zustand.blatt.karte));
              male();
            }),
            strich()
          ]
        : []),
    ...(n
      ? [
          ...(zustand.wahl && beschriftbar(zustand.wahl)
            ? [z('Text bearbeiten', () => textBearbeiten(zustand.wahl), 'Enter')]
            : []),
          ...(zustand.wahl?.typ === 'hydrant'
            ? [
                z('Hydrant beschriften', () =>
                  lauf(hydrantBeschriften)({ p: [zustand.wahl.lon, zustand.wahl.lat], nr: '' })
                )
              ]
            : []),
          z('Duplizieren', duplizieren, 'Ctrl+D'),
          z('Kopieren', kopieren, 'Ctrl+C'),
          z('Ausschneiden', ausschneiden, 'Ctrl+X')
        ]
      : []),
    ...(zustand.ablage.length ? [z('Hier einfügen', () => einsetzen(p), 'Ctrl+V')] : []),
    ...(n
      ? [
          strich(),
          z('Nach vorne', () => reihenfolge(true), 'Ctrl+Shift+F'),
          z('Nach hinten', () => reihenfolge(false), 'Ctrl+Shift+B'),
          z('Auf diesem Blatt ausblenden', ausblenden),
          z('Als Baustein speichern', lauf(bausteinSpeichern)),
          strich(),
          z('Löschen', loeschen, 'Entf')
        ]
      : [
          z('Alles auswählen', () => waehleAlle(alleSichtbaren()), 'Ctrl+A'),
          z('Ganzes Blatt zeigen', ganzesBlatt, '0')
        ])
  );
  m.hidden = false;
  const [x, y] = rahmenPunkt(ev);
  m.style.left = Math.max(4, Math.min(FB - m.offsetWidth - 4, x)) + 'px';
  m.style.top = Math.max(4, Math.min(FH - m.offsetHeight - 4, y)) + 'px';
  m.querySelector('button')?.focus();
  male();
}
