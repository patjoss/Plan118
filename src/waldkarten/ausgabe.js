/* ---------- Speichern, PDF, QGIS ---------- */
import { gelSpeichern, liste } from './bestand.js';
import { pdfErstellen, pdfName } from './druck.js';
import { ausw } from '../gemeinsam/felder.js';
import { $, el, lauf, melde } from './grund.js';
import { katWahl } from './kategorien.js';
import { feldRaten, klasseRaten, qgisLesen, qgisUebernehmen } from './qgis.js';
import { zustand } from './zustand.js';
import { pdfVorschau } from '../gemeinsam/pdfvorschau.js';

export let pdf = null;
export async function pdfZeigen() {
  melde('PDF wird erstellt, das dauert einen Moment …');
  $('b-pdf').disabled = true;
  try {
    pdf = await pdfErstellen(zustand.k);
  } finally {
    $('b-pdf').disabled = false;
  }
  melde('');
  pdfVorschau(pdf, zustand.k.name, pdfName(zustand.k));
}
let qDaten = null;
export function qgisWaehlen() {
  const i = el('input', { type: 'file', accept: '.gpkg,.geojson,.json,.qgz,.qgs,.shp,.zip' });
  i.onchange = lauf(async () => {
    melde('Datei wird gelesen …');
    qDaten = await qgisLesen(i.files[0]);
    melde('');
    $('q-ebene').replaceChildren(...qDaten.map((e, i) => el('option', { value: i }, `${e.name} (${e.zeilen.length})`)));
    const j = qDaten.findIndex(e => /befahr/i.test(Object.keys(e.zeilen[0].w).join()));
    $('q-ebene').value = Math.max(0, j);
    qEbene();
    $('d-qgis').showModal();
  });
  i.click();
}
export function qEbene() {
  const e = qDaten[$('q-ebene').value];
  $('q-feld').replaceChildren(
    el('option', { value: '' }, 'Bitte wählen'),
    ...Object.keys(e.zeilen[0].w).map(n => el('option', { value: n }, n))
  );
  $('q-feld').value = feldRaten(e);
  qWerte();
}
export function qWerte() {
  const e = qDaten[$('q-ebene').value],
    f = $('q-feld').value,
    m = new Map();
  if (f)
    for (const z of e.zeilen) {
      const w = String(z.w[f] ?? '');
      m.set(w, (m.get(w) || 0) + 1);
    }
  $('q-ok').disabled = !f || m.size > 30;
  $('q-werte').replaceChildren(
    ...(m.size > 30
      ? [el('p', {}, 'Dieses Feld hat zu viele verschiedene Werte.')]
      : [...m].map(([w, n]) => {
          const l = ausw(
            `«${w || 'leer'}», ${n} Abschnitte`,
            [['', 'nicht übernehmen'], ...katWahl()],
            klasseRaten(w),
            () => {}
          );
          l.dataset.w = w;
          return l;
        }))
  );
}
export async function qOk() {
  const plan = {};
  for (const l of $('q-werte').querySelectorAll('label')) plan[l.dataset.w] = l.querySelector('select').value;
  const r = qgisUebernehmen(qDaten[$('q-ebene').value], $('q-feld').value, plan);
  await gelSpeichern();
  $('d-qgis').close();
  liste();
  parent.Huelle?.standNeu();
  melde(`${r.neu.length} Abschnitte eingelesen${r.weg.length ? `, ${r.weg.length} bisherige ersetzt` : ''}.`);
}
