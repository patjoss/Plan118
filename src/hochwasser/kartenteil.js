/* Reiter «Karte»: was auf das Blatt kommt, Massstab, Notfallroute, Daten des Kantons */
import { FORMATE, MASSSTAEBE } from './blaetter.js';
import { $, datumCH, el, lauf } from './grund.js';
import { auswahl, feld, knopf, listenfeld } from './felder.js';
import { merke } from './stand.js';
import { setzen } from './sicht.js';
import { zeigen } from './ansichten.js';
import { aenderungenVerwerfen, karteLaden } from './werkzeug.js';
import { HINTERGRUND, hintergrund } from './stufen.js';
import { hat } from './karte.js';
import { zustand } from './zustand.js';

export function kartenteil() {
  const { d, karte: k } = zustand,
    blatt = () => zustand.d.blatt,
    plan = () => zustand.d;
  return [
    el('h2', {}, 'Blatt'),
    el(
      'div',
      { className: 'zwei' },
      auswahl('Format', blatt, 'format', Object.fromEntries(Object.keys(FORMATE).map(f => [f, f + ' quer']))),
      auswahl(
        'Massstab',
        blatt,
        'mst',
        Object.fromEntries(MASSSTAEBE.map(m => [m, `1:${m}`])),
        () => (blatt().mst = +blatt().mst)
      )
    ),
    knopf('Blatt verschieben', () => setzen(zustand.setzen?.was === 'blatt' ? null : { was: 'blatt' })),
    auswahl(
      'Hintergrund der gedruckten Karten',
      plan,
      'tiefe',
      Object.fromEntries(Object.entries(HINTERGRUND).filter(([w]) => hat(k, w))),
      () => {
        plan().tiefe = hintergrund(plan().tiefe);
        $('tiefe').value = plan().tiefe;
      }
    ),
    !hat(k, 1000) &&
      el('p', { className: 'klein' }, 'Extremhochwasser und Starkregen gibt es, sobald du die Daten unten neu lädst.'),
    auswahl('Fliesspfeile aus der Gefahrenkarte', plan, 'fliesspfeile', {
      '': 'Nicht zeigen',
      ja: 'In der Gemeinde zeigen'
    }),
    el('h2', {}, 'Notfallroute'),
    d.routen.length
      ? el(
          'ul',
          { className: 'marken' },
          ...d.routen.map(n =>
            el(
              'li',
              {},
              n,
              knopf(
                '×',
                () => {
                  merke();
                  plan().routen = plan().routen.filter(x => x !== n);
                  zeigen();
                },
                { ariaLabel: `${n} entfernen` }
              )
            )
          )
        )
      : el(
          'p',
          { className: 'klein' },
          'Strassen, auf denen die Einsatzkräfte auch bei Hochwasser durchkommen sollen.'
        ),
    knopf('Strassen anklicken', () => setzen({ was: 'route' })),
    el('h2', {}, 'Plankopf'),
    listenfeld('Beteiligte, je Zeile eine', plan, 'organe'),
    el(
      'div',
      { className: 'zwei' },
      feld('Gezeichnet', plan, 'gezeichnet', { maxLength: 12 }),
      feld('Kontrolliert', plan, 'kontrolliert', { maxLength: 12 })
    ),
    el('h2', {}, 'Daten des Kantons'),
    el(
      'p',
      { className: 'klein' },
      `Geladen am ${datumCH(k.datum)}. Die Gefahrenkarte ändert selten, einmal im Jahr neu laden genügt.`
    ),
    knopf(
      'Neu laden',
      lauf(() => karteLaden())
    ),
    zustand.seitAnfang && [
      el('h2', {}, 'Plan'),
      el(
        'p',
        { className: 'klein' },
        'Setzt alles auf den Stand beim Öffnen oder beim letzten Veröffentlichen zurück.'
      ),
      knopf('Änderungen verwerfen', lauf(aenderungenVerwerfen))
    ]
  ];
}
