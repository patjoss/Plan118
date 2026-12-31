/* ---------- Vorschau ---------- */
import { aufbau } from './aufbau.js';
import { formular, zeigFeld } from './formular.js';
import { $, el, melde } from './grund.js';
import { bildVon } from './karte/bild.js';
import { malSeite, seitenBauen } from './seiten.js';
import { abfrage } from './stammwerte.js';
import { zustand } from './zustand.js';

let vTimer;
export let seiten = [];
const vorKeys = []; // was in welcher Vorschauseite gezeichnet ist
export const vorschauBald = () => {
  clearTimeout(vTimer);
  vTimer = setTimeout(vorschau, 180);
};
export function vorschau() {
  if (!zustand.doc) return;
  try {
    const a = seitenBauen(zustand.doc, abfrage(zustand.doc));
    seiten = a.seiten;
  } catch (e) {
    console.error(e);
    melde('Die Vorschau lässt sich nicht zeichnen: ' + e.message, true);
    return;
  }
  const v = $('vorschau'),
    bw = v.clientWidth - 36;
  while (v.children.length > seiten.length) v.lastChild.remove();
  seiten.forEach((p, i) => {
    let c = v.children[i];
    if (!c) {
      c = el('canvas', { onclick: vKlick });
      c.tabIndex = -1;
      v.append(c);
      vorKeys[i] = '';
    }
    const css = bw * zustand.zoom * Math.min(1, (p.w / 210) * (p.w > p.h ? 0.72 : 1)),
      k = (css * devicePixelRatio) / p.w,
      key = k.toFixed(3) + JSON.stringify(p.ops);
    c.style.width = css + 'px';
    c.dataset.i = i;
    c.setAttribute('aria-label', 'Seite ' + (i + 1));
    c.classList.toggle(
      'aktiv',
      p.zonen.some(z => z.b === zustand.wahl)
    );
    if (vorKeys[i] !== key) {
      malSeite(c, p, k, bildVon);
      vorKeys[i] = key;
    }
  });
  $('seitenzahl').textContent = seiten.length === 1 ? '1 Seite' : seiten.length + ' Seiten';
}
function vKlick(ev) {
  const c = ev.currentTarget,
    p = seiten[+c.dataset.i],
    y = (ev.offsetY / c.clientHeight) * p.h,
    z = p.zonen.find(z => y >= z.y0 && y <= z.y1) || p.zonen[0];
  if (!z) return;
  const b = z.f === 'dok' ? 'schluss' : z.b;
  if (zustand.wahl !== b) waehle(b, false);
  zeigFeld(z.f);
}
export function waehle(id, rollen = true) {
  zustand.wahl = id;
  aufbau();
  formular();
  const cs = [...$('vorschau').children];
  cs.forEach((c, i) => c.classList.toggle('aktiv', !!seiten[i]?.zonen.some(z => z.b === id)));
  if (rollen) {
    const c = cs.find(c => c.classList.contains('aktiv'));
    c?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }
}
