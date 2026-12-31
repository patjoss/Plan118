/* ---------- Tastenkürzel im Karteneditor ---------- */
import { $ } from '../grund.js';
import { ganzeKarte, zoomen } from './ansicht.js';
import {
  alleWaehlen,
  ausschneiden,
  bearbeiten,
  drehen,
  duplizieren,
  einsetzen,
  keRedo,
  keUndo,
  keWeg,
  kopieren,
  reihenfolge,
  ruecken,
  textEingabe,
  textFertig
} from './befehle.js';
import { KE, keNeu } from './editor.js';
import { ausschnittModus } from './leiste.js';
import { menuOffen, menuZu } from './menu.js';
import { paletteFiltern, werkzeug } from './palette.js';

const PFEIL = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] };
function menuTaste(t) {
  const l = [...$('ke-menu').querySelectorAll('button')],
    i = l.indexOf(document.activeElement);
  if (t === 'escape') menuZu();
  else if (t === 'arrowdown' || t === 'arrowup') l[(i + (t === 'arrowdown' ? 1 : -1) + l.length) % l.length].focus();
  else return false;
  return true;
}
// Gibt zurück, was die Taste tut, oder nichts
function befehl(ev, t) {
  const auf = ev.target === $('ke-c');
  if (ev.ctrlKey || ev.metaKey) {
    if (t === 'z') return ev.shiftKey ? keRedo : keUndo;
    if (ev.shiftKey) return { f: () => reihenfolge(true), b: () => reihenfolge(false) }[t];
    if (t === 'c' && String(getSelection())) return;
    return { y: keRedo, a: alleWaehlen, c: kopieren, x: ausschneiden, v: () => einsetzen(), d: duplizieren }[t];
  }
  if (t === 'escape') {
    if (KE.ausschnitt) return () => ausschnittModus(false);
    if (KE.werkzeug) return () => werkzeug(null);
    if (KE.gew.length)
      return () => {
        KE.gew = [];
        keNeu();
      };
    return;
  }
  if (t === 'delete' || t === 'backspace') return keWeg;
  if (t === '?') return () => $('d-ke-kuerzel').showModal();
  if (PFEIL[t] && KE.gew.length && ev.target.type !== 'range')
    return () => ruecken(PFEIL[t].map(n => n * (ev.shiftKey ? 10 : 1)));
  if (t === 'r' && !ev.altKey) return () => drehen(ev.shiftKey ? -45 : 45);
  if (!auf) return;
  const f = { '+': () => zoomen(1.25), '-': () => zoomen(1 / 1.25), 0: ganzeKarte }[t];
  if (f) return f;
  if (t === ' ')
    return () => {
      KE.raum = true;
      $('ke-c').style.cursor = 'grab';
    };
  if (t === 'enter' || t === 'f2') return bearbeiten;
  if (t === 't') return () => werkzeug({ art: 'text', typ: '' });
}
function taste(ev) {
  const t = ev.key.toLowerCase(),
    halt = () => {
      ev.preventDefault();
      ev.stopPropagation();
    };
  if (menuOffen()) {
    if (menuTaste(t)) halt();
    return;
  }
  const feld = /INPUT|TEXTAREA|SELECT/.test(ev.target.tagName) && !['range', 'checkbox'].includes(ev.target.type);
  // In einem Feld gehören die Tasten dem Feld, nur Escape verlässt es
  if (feld && t !== 'escape') return;
  const tut = !KE.zug && befehl(ev, t);
  if (!tut) return;
  halt();
  tut();
}
export function tastaturVerbinden() {
  const d = $('d-karte'),
    f = $('ke-schreiben');
  d.addEventListener('keydown', taste);
  d.addEventListener(
    'pointerdown',
    ev => {
      if (!ev.target.closest('#ke-menu')) menuZu();
    },
    true
  );
  const raumAus = () => {
    if (!KE.raum) return;
    KE.raum = false;
    $('ke-c').style.cursor = '';
  };
  addEventListener('keyup', ev => {
    if (ev.key === ' ') raumAus();
  });
  addEventListener('blur', raumAus);
  f.oninput = textEingabe;
  f.onblur = textFertig;
  f.onkeydown = ev => {
    ev.stopPropagation();
    if (ev.key !== 'Escape' && !(ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey))) return;
    ev.preventDefault();
    textFertig();
    $('ke-c').focus({ preventScroll: true });
  };
  $('ke-psuche').oninput = paletteFiltern;
  $('ke-hilfe').onclick = () => $('d-ke-kuerzel').showModal();
  $('ke-hilfe-zu').onclick = () => $('d-ke-kuerzel').close();
}
