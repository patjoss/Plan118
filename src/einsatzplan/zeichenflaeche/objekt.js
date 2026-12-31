/* ---------- Gebäude und Gewässer anklicken und markieren ---------- */
import { $, el, lauf, melde } from '../grund.js';
import { meterPx } from '../grundkarten.js';
import { ebLvAuf } from '../kartenebenen.js';
import { waehle } from './auswahl.js';
import { abbrechen, textFertig } from './einsetzen.js';
import { hinweis, sperren } from './karte.js';
import { paletteStand } from './palette.js';
import { male } from './schirm.js';
import { merke } from './verlauf.js';
import { zustand } from '../zustand.js';
import { gewaesserAn } from '../../teile/gewaesser.js';
import { gebaeudeAn, imGebaeude } from '../../teile/vermessung.js';

const markiert = () => zustand.doc.karte.gebaeude || [];
export function gebaeudeWahl(an) {
  if (an) {
    textFertig();
    if (!zustand.gesperrt) sperren(true);
    abbrechen();
    waehle(null);
    zustand.hand = false;
    $('b-hand').ariaPressed = 'false';
  }
  zustand.gebaeudeWahl = an;
  $('b-gebaeude').ariaPressed = String(an);
  $('ebene').style.cursor = an ? 'crosshair' : '';
  paletteStand();
  hinweis();
  male();
}
function setze(was, liste) {
  merke();
  zustand.doc.karte[was] = liste;
  male();
}
// Liegen mehrere übereinander, zum Beispiel Haus und Tiefgarage, bestimmt der Mensch
function auswaehlen(da) {
  return new Promise(r => {
    const an = new Set(markiert().map(g => g.id)),
      d = el('dialog', { ariaLabel: 'Gebäude auswählen' }),
      felder = da.map(g => {
        const i = el('input', { type: 'checkbox', checked: an.has(g.id) });
        return [g, i];
      });
    d.append(
      el('h2', {}, 'Hier liegen mehrere Gebäude'),
      el('p', {}, 'Welche gehören zum Objekt dieses Plans?'),
      ...felder.map(([g, i]) => el('label', { className: 'ck' }, i, ' ' + g.name)),
      el(
        'div',
        { className: 'zeile' },
        el('div', { className: 'sp' }),
        el('button', { type: 'button', onclick: () => d.close() }, 'Abbrechen'),
        el('button', { type: 'button', className: 'haupt', onclick: () => d.close('ok') }, 'Übernehmen')
      )
    );
    d.onclose = () => {
      d.remove();
      r(d.returnValue === 'ok' ? felder.filter(([, i]) => i.checked).map(([g]) => g) : null);
    };
    document.body.append(d);
    d.showModal();
  });
}
// Liegt an der Stelle kein Gebäude, zählt der nächste Bach oder Fluss bis 12 Bildpunkte daneben
async function gewaesserKlick(lv, plan) {
  const g = await gewaesserAn(lv, Math.max(5, 12 / zustand.S / meterPx(plan.karte)));
  if (zustand.doc !== plan) return;
  if (!g)
    return melde(
      'Hier ist kein Gebäude und kein Gewässer. Umrisse von Gebäuden gibt es vorerst nur für den Kanton Zürich.',
      true
    );
  const alt = plan.karte.gewaesser || [],
    rest = alt.filter(x => x.nr !== g.nr);
  setze('gewaesser', rest.length < alt.length ? rest : [...rest, g]);
}
let sucht = false;
export const gebaeudeKlick = lauf(async p => {
  if (sucht) return;
  sucht = true;
  $('ebene').style.cursor = 'progress';
  const plan = zustand.doc,
    lv = ebLvAuf(p, plan.karte);
  try {
    let da;
    try {
      da = await gebaeudeAn(lv);
    } catch (e) {
      // Ohne Internet lässt sich eine Markierung wenigstens entfernen
      da = markiert().filter(g => imGebaeude(lv, g));
      if (!da.length) throw e;
    }
    if (zustand.doc !== plan) return;
    if (!da.length) return await gewaesserKlick(lv, plan);
    const ids = new Set(da.map(g => g.id)),
      rest = markiert().filter(g => !ids.has(g.id)),
      neu = da.length > 1 ? await auswaehlen(da) : markiert().some(g => ids.has(g.id)) ? [] : da;
    if (neu && zustand.doc === plan) setze('gebaeude', [...rest, ...neu]);
  } finally {
    sucht = false;
    $('ebene').style.cursor = zustand.gebaeudeWahl ? 'crosshair' : '';
  }
});
