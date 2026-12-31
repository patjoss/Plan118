/* Verwalten */
import { el, melde, neueId } from '#werkzeug';
import { ebBearbeiten, ebDatum, ebHeute } from './bearbeiten.js';
import { ebNeu } from './bild.js';
import { ebGeoLesen } from './dateien.js';
import { ebCss } from './felder.js';
import { EB } from './anschluss.js';
import { EB_ARTEN, ebDatei, ebenenSpeichern } from './grund.js';
import { ebLaeuft } from './hintergrund.js';
import { ebWfsHolen } from './wfs.js';
import { ebEigene, ebGilt, ebOeffentlich, ebOhne, ebQuellen } from '../ebenenquellen.js';

export let ebD = null;
function ebFenster() {
  ebCss();
  if (ebD) return ebD;
  ebD = el('dialog', { id: 'd-ebenen' });
  document.body.append(ebD);
  return ebD;
}
export const ebKnopf = (t, f, attr = {}) => el('button', { type: 'button', onclick: f, ...attr }, t);
export function ebenenDialog() {
  const d = ebFenster(),
    zeig = () =>
      d.replaceChildren(
        el('h2', {}, 'Kartenebenen'),
        el(
          'p',
          { className: 'klein' },
          'Diese Liste gilt für alle Werkzeuge. Auf einer Karte erscheint eine Ebene erst, wenn du sie dort einschaltest.'
        ),
        ...[...ebLaeuft.values()].map(t =>
          el('p', { className: 'klein', role: 'status' }, t, ' Du kannst dieses Fenster schliessen.')
        ),
        el(
          'ul',
          {},
          ...ebEigene().flatMap(k => {
            const alle = ebQuellen(k),
              mehrere = alle.length > 1;
            return [
              ...(mehrere
                ? [
                    el(
                      'li',
                      { className: 'eb-kopf' },
                      el('span', {}, k.name, el('small', {}, `${alle.length} Quellen, ein Schalter`))
                    )
                  ]
                : []),
              ...alle.map(e =>
                el(
                  'li',
                  { className: mehrere ? 'eb-teil' : '' },
                  el(
                    'span',
                    {},
                    mehrere ? ebGilt(e) : e.name,
                    el(
                      'small',
                      {},
                      [
                        !mehrere && e.gilt && 'nur ' + e.gilt,
                        EB_ARTEN[e.art],
                        e.quelle,
                        e.stand && 'Stand ' + ebDatum(e.stand)
                      ]
                        .filter(Boolean)
                        .join(', ')
                    )
                  ),
                  ...(e.art === 'wfs' && !ebLaeuft.has(e.id)
                    ? [
                        ebKnopf('Neu holen', async v => {
                          const b = v.currentTarget;
                          b.disabled = true;
                          b.textContent = 'Wird geholt …';
                          try {
                            const t = await ebWfsHolen(e),
                              n = ebGeoLesen(t).length;
                            await EB.schreibe(ebDatei(e), t);
                            await ebenenSpeichern(l => {
                              const o = l.find(o => o.id === e.id);
                              if (o) o.stand = ebHeute();
                            });
                            zeig();
                            ebNeu();
                            melde(`${e.name}: ${n} Objekte geholt.`);
                          } catch (f) {
                            zeig();
                            d.querySelector('p').textContent = `${e.name}: ${f.message}`;
                            d.querySelector('p').className = 'klein eb-fehler';
                          }
                        })
                      ]
                    : []),
                  ...(ebLaeuft.has(e.id)
                    ? []
                    : [
                        ebKnopf('Ändern', () => ebBearbeiten(e, zeig)),
                        ebKnopf('Entfernen', v => weg(v.currentTarget, e))
                      ])
                )
              ),
              el(
                'li',
                { className: 'eb-dazu' },
                ebKnopf(
                  '+ Weitere Quelle',
                  () =>
                    ebBearbeiten(
                      {
                        id: neueId(),
                        zu: k.id,
                        name: k.name,
                        art: k.art,
                        url: '',
                        layer: [],
                        deckkraft: k.deckkraft,
                        quelle: '',
                        ...(k.farbe ? { farbe: k.farbe } : {})
                      },
                      zeig,
                      true
                    ),
                  { title: `Zum Beispiel von einer anderen Gemeinde. Erscheint mit «${k.name}» zusammen.` }
                )
              )
            ];
          }),
          ...(ebEigene().length ? [] : [el('li', {}, 'Noch keine eigenen Ebenen.')])
        ),
        el(
          'div',
          { className: 'zeile' },
          ebKnopf('+ Eigene Ebene', () =>
            ebBearbeiten({ id: neueId(), name: '', art: 'wms', url: '', layer: [], quelle: '' }, zeig, true)
          )
        ),
        ...ebOeffentlich(e => ebBearbeiten(e, zeig)),
        el(
          'div',
          { className: 'zeile' },
          el('div', { className: 'sp' }),
          ebKnopf('Schliessen', () => d.close(), { className: 'haupt' })
        )
      );
  // Entfernen in zwei Klicks statt mit einem weiteren Fenster
  const weg = async (b, e) => {
    if (!b.dataset.sicher) {
      b.dataset.sicher = 1;
      b.textContent = 'Wirklich entfernen? Gilt für alle Karten';
      return;
    }
    try {
      await ebenenSpeichern(l => ebOhne(l, e.id));
      zeig();
      ebNeu();
    } catch (f) {
      melde(f.message, true);
    }
  };
  zeig();
  if (!d.open) d.showModal();
}
