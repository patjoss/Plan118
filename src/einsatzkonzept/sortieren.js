import { auf, formular, klappbar } from './formular.js';
import { merke } from './bearbeiten.js';
import { $, el, knopf, melde } from './grund.js';
import { zustand } from './zustand.js';

/* ---------- Sortieren mit der Maus, am Griff auch mit den Pfeiltasten ---------- */
export const GRIFF = '<svg viewBox="0 0 24 24"><path d="M9 6h.1M15 6h.1M9 12h.1M15 12h.1M9 18h.1M15 18h.1"/></svg>';
export const griff = (l, i, was) => {
  const g = el('button', {
    type: 'button',
    className: 'griff',
    title: 'Ziehen zum Sortieren. Mit der Tastatur: Pfeil nach oben oder unten',
    ariaLabel: was + ' verschieben',
    onkeydown(e) {
      const n = i + ({ ArrowUp: -1, ArrowDown: 1 }[e.key] || 0);
      if (n === i) return;
      e.preventDefault();
      if (n < 0 || n >= l.length) return;
      verschiebe(l, i, n);
      const r = [...$('f-form').querySelectorAll('.reihe')].find(r => r._zieh?.[0] === l && r._zieh[1] === n);
      r?.querySelector('.griff').focus();
    }
  });
  g.innerHTML = GRIFF;
  return g;
};
export const weg = (l, i, was, nachher) =>
  knopf(
    '×',
    () => {
      merke();
      l.splice(i, 1);
      nachher?.();
      formular();
      melde(was + ' gelöscht. Mit «Rückgängig» kommt der Eintrag zurück.');
    },
    { className: 'weg', title: was + ' löschen', ariaLabel: was + ' löschen' }
  );
export function reihe(l, i, was, ...k) {
  const r = el('div', { className: 'reihe' }, griff(l, i, was), ...k, weg(l, i, was));
  r._zieh = [l, i, was];
  return r;
}
export function verschiebe(l, von, nach) {
  if (von === nach) return;
  merke();
  const id = auf.get(zustand.wahl),
    offen = /^a\d+$/.test(id || '') && wahlTeil()?.abschnitte === l ? l[+id.slice(1)] : null;
  l.splice(nach, 0, l.splice(von, 1)[0]);
  if (offen) auf.set(zustand.wahl, 'a' + l.indexOf(offen));
  formular();
}
const wahlTeil = () =>
  zustand.wahl === 'seite1'
    ? zustand.doc.seite1
    : zustand.wahl === 'schluss'
      ? zustand.doc.schluss
      : zustand.doc.bausteine.find(b => b.id === zustand.wahl);
export const halb = (e, r) => {
  const m = r.getBoundingClientRect();
  return e.clientY > m.top + m.height / 2;
};
export const marke = (r, u) => {
  for (const x of document.querySelectorAll('.drunter,.drueber')) if (x !== r) x.classList.remove('drunter', 'drueber');
  r?.classList.toggle('drunter', u);
  r?.classList.toggle('drueber', !u);
};
export function ziehenStart() {
  const F = $('f-form'),
    ziel = e => {
      let r = e.target.closest?.('.reihe');
      while (r && r._zieh?.[0] !== zustand.zug?.l) r = r.parentElement?.closest('.reihe');
      return r;
    };
  F.addEventListener('pointerdown', e => {
    const g = e.target.closest('.griff');
    if (g) g.closest('.reihe').draggable = true;
  });
  F.addEventListener('pointerup', () => {
    for (const r of F.querySelectorAll('.reihe[draggable=true]')) r.draggable = false;
  });
  F.addEventListener('dragstart', e => {
    const r = e.target;
    if (!r._zieh || !r.draggable) return;
    zustand.zug = { l: r._zieh[0], i: r._zieh[1] };
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/x-plan118-reihe', '');
    setTimeout(() => r.classList.add('gezogen'));
  });
  F.addEventListener('dragover', e => {
    if (!zustand.zug?.l) return;
    const r = ziel(e);
    if (!r) return marke(null);
    e.preventDefault();
    marke(r, halb(e, r));
  });
  F.addEventListener('drop', e => {
    if (!zustand.zug?.l) return;
    e.preventDefault();
    const r = ziel(e),
      { l, i } = zustand.zug;
    zustand.zug = null;
    if (!r) return;
    const n = r._zieh[1] + (halb(e, r) ? 1 : 0);
    verschiebe(l, i, n > i ? n - 1 : n);
  });
  F.addEventListener('dragend', e => {
    zustand.zug = null;
    marke(null);
    e.target.classList?.remove('gezogen');
    e.target.draggable = false;
  });
  F.addEventListener('input', () => {
    for (const c of klappbar()) c._kopf();
  });
}
