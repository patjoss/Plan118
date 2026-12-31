/* Massnahmen zu einem Ort: für jede Phase ein Auftrag, aus einem passenden Baustein oder leer */
import { artenVon, auftragAus, bausteine, empfohlen, kurz, passt } from './bausteine.js';
import { kreis } from './auftraege.js';
import { el } from './grund.js';
import { knopf } from './felder.js';
import { merke } from './stand.js';
import { nummern, stelleVon, vorschlaegeVon } from './plan.js';
import { reiter, waehle, zeigen } from './ansichten.js';
import { PHASEN } from './stufen.js';
import { zustand } from './zustand.js';

const FOLGE = Object.keys(PHASEN);
const gewaesserVon = v => v.gewaesser ?? (v.art === 'bach' ? v.name.split(', ')[0] : '');
export const ortVon = v => ({ name: v.name, p: v.p, gewaesser: gewaesserVon(v) });
function oeffneAuftrag(id) {
  reiter('auftraege');
  waehle('auftrag', id);
}
// Auswahl der Bausteine, die passenden zuerst
export function bausteinWahl(name, liste, arten, vorgabe, leer = true) {
  const gut = liste.filter(b => passt(b, arten)),
    rest = liste.filter(b => !gut.includes(b)),
    opt = b => el('option', { value: b.id, selected: b.id === vorgabe?.id }, kurz(b));
  return el(
    'select',
    { ariaLabel: name },
    !!gut.length && el('optgroup', { label: 'Passend' }, ...gut.map(opt)),
    !!rest.length && el('optgroup', { label: 'Weitere' }, ...rest.map(opt)),
    leer && el('option', { value: '' }, 'Leerer Auftrag')
  );
}
// Neuer Auftrag für denselben Ort in einer anderen Phase
function dazu(erster, phase, baustein) {
  merke();
  const d = zustand.d,
    stelle = stelleVon(erster),
    da = d.auftraege.filter(a => stelleVon(a) === stelle),
    // Ausgelöst wird er durch die Meldung aus der Phase davor
    davor = da.filter(a => FOLGE.indexOf(a.phase) < FOLGE.indexOf(phase)).at(-1),
    a = auftragAus(
      baustein,
      { name: erster.wo || erster.titel, p: erster.p, gewaesser: erster.quelle },
      {
        phase,
        stelle,
        // Die Zeiger auf der Karte sollen sich nicht decken
        w: (((((erster.w ?? 45) + 90 * da.length + 180) % 360) + 360) % 360) - 180,
        ...(davor && { von: davor.id, meldung: 'Markierung überschritten' })
      }
    );
  d.auftraege.push(a);
  return a;
}
export function massnahmen(erster, hier = '') {
  const d = zustand.d,
    n = nummern(d),
    stelle = stelleVon(erster),
    da = d.auftraege.filter(a => stelleVon(a) === stelle),
    ids = da.flatMap(a => [a.aus, ...(a.deckt || [])]).filter(Boolean),
    arten = artenVon(vorschlaegeVon(d, zustand.karte).filter(v => ids.includes(v.id))),
    alle = bausteine(zustand.einst);
  return el(
    'div',
    { className: 'massnahmen' },
    el('b', {}, 'Massnahmen je Phase'),
    ...FOLGE.map(p => {
      const l = alle.filter(b => b.phase === p),
        dort = da.filter(a => a.phase === p),
        wahl = bausteinWahl(`Baustein Phase ${PHASEN[p].name}`, l, arten, empfohlen(l, p, arten));
      return el(
        'div',
        { className: 'stelle', style: `--p:${PHASEN[p].farbe}` },
        el('small', {}, PHASEN[p].name),
        ...dort.map(a =>
          el(
            'button',
            {
              type: 'button',
              className: 'mini',
              disabled: a.id === hier,
              onclick: () => oeffneAuftrag(a.id)
            },
            kreis(n[a.id], p),
            a.titel || 'Ohne Titel'
          )
        ),
        el(
          'div',
          { className: 'zeile' },
          wahl,
          knopf(
            '+',
            () => {
              const a = dazu(
                erster,
                p,
                l.find(b => b.id === wahl.value)
              );
              if (hier || !wahl.value) oeffneAuftrag(a.id);
              else zeigen();
            },
            { ariaLabel: `Auftrag in Phase ${PHASEN[p].name} hinzufügen` }
          )
        )
      );
    })
  );
}
