/* ---------- Angaben links neben der Karte ---------- */
import { SYM } from '../teile/signaturen.js';
import { dokumenteZeigen } from './dokumente.js';
import { gewaehlt, loeschen, male, merke, umkehren } from './editor.js';
import { $, el } from './grund.js';
import { ortVorschlagen, plaeneNahe } from './orte.js';
import { ARTEN, DURCHFAHRT, titelVorschlag } from './texte.js';
import { zeitFehler } from './zeit.js';
import { FORMEN } from './zeichnen.js';
import { zustand } from './zustand.js';

const setzen = (k, w) => {
  merke('feld-' + k);
  zustand.d[k] = w;
};
function feld(k, name, attr = {}, art = 'input') {
  const e = el(art, { value: zustand.d[k] || '', ...attr });
  e.id = 'f-' + k;
  e.oninput = () => {
    setzen(k, e.value);
    if (k === 'titel') titelZeigen();
    if (k === 'ab' || k === 'bis') zeitZeigen();
    // Was jemand selbst schreibt, überschreibt kein Vorschlag mehr
    if (k === 'ort' || k === 'titel') zustand.d.selbst = { ...zustand.d.selbst, [k]: !!e.value.trim() };
  };
  return el('label', {}, name, e);
}
function wahl(k, name, liste) {
  return el(
    'fieldset',
    { className: 'knopfwahl' },
    el('legend', {}, name),
    ...Object.entries(liste).map(([w, x]) => {
      const e = el('input', { type: 'radio', name: k, value: w, checked: zustand.d[k] === w });
      e.onchange = () => {
        setzen(k, w);
        zustand.d.selbst = { ...zustand.d.selbst, [k]: true };
        titelRaten();
      };
      return el('label', {}, e, el('span', { className: w }, x.name || x));
    })
  );
}
const zeitZeigen = () => {
  const f = zustand.d.ab && zustand.d.bis ? zeitFehler(zustand.d) : '';
  $('zeitfehler').textContent = f;
  $('zeitfehler').hidden = !f;
};
const titelZeigen = () => {
  $('titel').textContent = zustand.d.titel || 'Neue Einsatzinformation';
};
// Aus Ort und Durchfahrt entsteht ein Titel, solange niemand selbst einen schreibt
function titelRaten() {
  if (zustand.d.selbst?.titel) return;
  const t = titelVorschlag(zustand.d);
  if (!t) return;
  zustand.d.titel = t;
  if ($('f-titel')) $('f-titel').value = t;
  titelZeigen();
}
export function eingabe() {
  $('angaben').replaceChildren(
    wahl('art', 'Art', ARTEN),
    feld('titel', 'Titel', { placeholder: 'zum Beispiel: Schulstrasse gesperrt', maxLength: 80 }),
    el(
      'div',
      { className: 'zwei' },
      feld('ab', 'Von', { type: 'datetime-local', step: 900 }),
      feld('bis', 'Bis', { type: 'datetime-local', step: 900 })
    ),
    el('p', { id: 'zeitfehler', className: 'fehler', hidden: true }),
    feld('ort', 'Ort', { placeholder: 'Wird vorgeschlagen, sobald etwas gesperrt ist' }),
    wahl('durchfahrt', 'Durchfahrt für die Feuerwehr', DURCHFAHRT),
    feld('zufahrt', 'Zufahrt und Hinweise', { rows: 2, placeholder: 'zum Beispiel: über Bachweg' }, 'textarea'),
    feld('grund', 'Grund', { placeholder: 'zum Beispiel: Belagsarbeiten' }),
    feld('auskunft', 'Auskunft', { placeholder: 'Name und Telefon' })
  );
  titelZeigen();
  zeitZeigen();
  dokumenteZeigen();
  formAngaben();
}
// Ist nur eine Einbahn eingezeichnet, passt die Durchfahrt dazu, solange niemand selbst wählt
eingabe.durchfahrt = () => {
  const d = zustand.d,
    typen = new Set(d.formen.map(f => f.typ));
  if (d.selbst?.durchfahrt || !['zu', 'einbahn'].includes(d.durchfahrt)) return;
  const neu = typen.has('einbahn') && !typen.has('strecke') && !typen.has('flaeche') ? 'einbahn' : 'zu';
  if (neu === d.durchfahrt) return;
  d.durchfahrt = neu;
  const e = document.querySelector(`#angaben [name=durchfahrt][value=${neu}]`);
  if (e) e.checked = true;
  titelRaten();
};
let ortNr = 0;
eingabe.ort = async () => {
  if (zustand.d.selbst?.ort) return;
  const nr = ++ortNr,
    d = zustand.d,
    t = await ortVorschlagen(d.formen).catch(e => (console.warn(e), ''));
  if (nr !== ortNr || zustand.d !== d || !t || d.selbst?.ort) return;
  d.ort = t;
  if ($('f-ort')) $('f-ort').value = t;
  titelRaten();
};
// Angaben zur gewählten Form und die Einsatzpläne in der Nähe
export function formAngaben() {
  if (!zustand.d) return;
  const f = gewaehlt(),
    teile = [];
  if (f) {
    const name = f.typ === 'zeichen' ? SYM[f.sym]?.name : f.typ === 'text' ? 'Text' : FORMEN[f.typ].name;
    teile.push(el('b', {}, name));
    if (f.typ === 'text') {
      const t = el('textarea', { rows: 2, value: f.text, ariaLabel: 'Text auf der Karte' });
      t.oninput = () => {
        merke('text' + f.id);
        gewaehlt().text = t.value;
        male();
      };
      teile.push(t);
    }
    const regler = (k, text, min, max, step, vor) => {
      const r = el('input', { type: 'range', min, max, step, value: f[k] ?? vor });
      r.oninput = () => {
        merke(k + f.id);
        gewaehlt()[k] = +r.value;
        male();
      };
      return el('label', {}, text, r);
    };
    if (f.p) teile.push(regler('gr', 'Grösse', 0.5, 2.5, 0.1, 1));
    if (f.typ === 'zeichen') teile.push(regler('rot', 'Drehung', 0, 355, 5, 0));
    if (['einbahn', 'zufahrt', 'umleitung'].includes(f.typ))
      teile.push(el('button', { type: 'button', onclick: umkehren }, 'Richtung umkehren'));
    teile.push(el('button', { type: 'button', onclick: loeschen }, 'Löschen'));
  }
  $('form').hidden = !f;
  $('form').replaceChildren(...teile);
  $('b-auto').hidden = !zustand.d.ausschnitt;
  const l = plaeneNahe(zustand.d),
    n = l.filter(x => x.an).length;
  $('betroffen').hidden = !l.length;
  $('betroffen').replaceChildren(
    el('b', {}, n === 1 ? '1 Einsatzplan betroffen' : `${n || 'Kein'} ${n ? 'Einsatzpläne' : 'Einsatzplan'} betroffen`),
    ...l.map(({ p, m, an }) => {
      const e = el('input', { type: 'checkbox', checked: an });
      e.onchange = () => {
        merke();
        zustand.d.betroffen = { ...zustand.d.betroffen, [p.nr]: e.checked };
        formAngaben();
      };
      return el(
        'label',
        { className: 'ck' },
        e,
        el('span', {}, `${p.titel} ${p.name}`, el('small', {}, m ? `${m} m entfernt` : 'im betroffenen Bereich'))
      );
    }),
    el('p', { className: 'klein' }, 'Dort steht der Hinweis online, solange er gilt.')
  );
}
