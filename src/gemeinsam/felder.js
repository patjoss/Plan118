/* Felder für die Eigenschaften neben der Karte */
import { el } from './dom.js';

export const eing = (name, wert, f, attr = {}) =>
  el('label', {}, name, el('input', { value: wert ?? '', ...attr, oninput: e => f(e.target.value) }));
export const haken = (name, an, f) =>
  el(
    'label',
    { className: 'ck' },
    el('input', { type: 'checkbox', checked: an, onchange: e => f(e.target.checked) }),
    name
  );
// opt: [[Wert, Text], …]
export const ausw = (name, opt, wert, f) =>
  el(
    'label',
    {},
    name,
    el(
      'select',
      { onchange: e => f(e.target.value) },
      ...opt.map(([v, t]) => el('option', { value: v, selected: String(v) === String(wert) }, t))
    )
  );
export const knopf = (t, f) => el('button', { type: 'button', onclick: f }, t);
