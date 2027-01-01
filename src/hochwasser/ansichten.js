/* Die Reiter des Editors. Jeder zeichnet seine Seitenleiste oder Seite aus dem Plan neu. */
import { $, el } from './grund.js';
import { gewaehlt } from './stand.js';
import { groesseLesen, hin, male, setzen } from './sicht.js';
import { zustand } from './zustand.js';
import { auftraege } from './auftraege.js';
import { ausbildungsseite } from './ausbildungsseite.js';
import { einsatz } from './einsatz.js';
import { kartenteil } from './kartenteil.js';
import { mittel, pakete, phasen } from './seiten.js';
import { schutzgueter } from './schutz.js';
import { vorschlaege } from './vorschlaege.js';

// Name, Inhalt, mit Karte daneben
const REITER = {
  karte: ['Karte', kartenteil, true],
  vorschlaege: ['Vorschläge', vorschlaege, true],
  schutz: ['Schutzgüter', schutzgueter, true],
  auftraege: ['Aufträge', auftraege, true],
  phasen: ['Phasen', phasen, false],
  mittel: ['Mittel', mittel, false],
  ausbildung: ['Ausbildung', ausbildungsseite, false],
  pakete: ['Pakete', pakete, false],
  einsatz: ['Einsatz', einsatz, true]
};
export function reiter(name) {
  zustand.reiter = name;
  zustand.wahl = null;
  setzen(null);
  for (const b of $('teile').children) b.setAttribute('aria-pressed', String(b.dataset.r === name));
  zeigen();
  $('links').scrollTop = 0;
}
export function reiterLeiste() {
  $('teile').replaceChildren(
    ...Object.entries(REITER).map(([k, [name]]) => {
      const b = el('button', { type: 'button', onclick: () => reiter(k) }, name);
      b.dataset.r = k;
      return b;
    })
  );
}
export function zeigen() {
  if (!zustand.d) return;
  const [, inhalt, karte] = REITER[zustand.reiter],
    links = $('links'),
    oben = links.scrollTop,
    war = $('mitte').hidden;
  $('mitte').hidden = !karte;
  $('teilung').classList.toggle('breit', !karte);
  links.replaceChildren(...inhalt().flat().filter(Boolean));
  links.scrollTop = oben;
  if (karte && war) groesseLesen();
  male();
}
// Etwas auswählen. hinsehen: Karte dorthin bewegen, schreiben: gleich den Namen eingeben
export function waehle(art, id, { hinsehen = true, schreiben = false } = {}) {
  zustand.wahl = art ? { art, id } : null;
  const w = gewaehlt();
  zeigen();
  if (w?.p && hinsehen) hin(w.p);
  $('links').querySelector('.an')?.scrollIntoView({ block: 'nearest' });
  if (schreiben) $('links').querySelector('.erstes')?.focus();
}
