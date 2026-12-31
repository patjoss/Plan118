/* Eingabefelder, die direkt in den Plan schreiben */
import { el, zeilen } from './grund.js';
import { merke } from './stand.js';
import { male } from './sicht.js';
import { zustand } from './zustand.js';

let nr = 0;
/* wo(): Objekt im Plan. Es wird bei jeder Eingabe neu geholt, weil «Rückgängig» den Plan ersetzt. */
export function feld(name, wo, k, { zeilen: hoch = 0, danach, lesen = x => x, text = x => x, ...attr } = {}) {
  const grund = 'feld' + ++nr,
    e = el(hoch ? 'textarea' : 'input', { value: text(wo()?.[k] ?? ''), ...(hoch ? { rows: hoch } : {}), ...attr });
  e.oninput = () => {
    const o = wo();
    if (!o) return;
    merke(grund);
    o[k] = lesen(e.value);
    danach?.(e.value);
    male();
  };
  return el('label', {}, name, e);
}
export function auswahl(name, wo, k, werte, danach) {
  const e = el(
    'select',
    {},
    ...Object.entries(werte).map(([w, t]) => el('option', { value: w, selected: String(wo()?.[k] ?? '') === w }, t))
  );
  e.onchange = () => {
    const o = wo();
    if (!o) return;
    merke();
    o[k] = e.value;
    danach?.();
    male();
  };
  return el('label', {}, name, e);
}
// Eine Liste, im Feld je Zeile ein Eintrag
export const listenfeld = (name, wo, k, hoch = 3) =>
  feld(name, wo, k, { zeilen: hoch, lesen: zeilen, text: l => (l || []).join('\n') });
export const finde = (liste, id) => () => zustand.d?.[liste].find(x => x.id === id);
export const knopf = (text, f, attr = {}) => el('button', { type: 'button', onclick: f, ...attr }, text);
// Der Titel in der Liste folgt der Eingabe
export const titelZeigen = t => (document.querySelector('#links .eintrag.an .was b').textContent = t || 'Ohne Titel');
