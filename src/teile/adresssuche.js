/* Feld «Adresse suchen» über der Karte: Treffer des Bundes, Klick springt hin */
import { $, el, lauf } from '../gemeinsam/dom.js';
import { nachLv95 } from './kartenblatt.js';

export function adresssuche(hin, { feld = $('suche'), box = $('treffer') } = {}) {
  let nr = 0,
    uhr = 0;
  async function suchen() {
    const t = feld.value.trim(),
      meine = ++nr;
    if (t.length < 2) return (box.hidden = true);
    const r = await fetch(
      'https://api3.geo.admin.ch/rest/services/api/SearchServer?' +
        new URLSearchParams({
          searchText: t,
          type: 'locations',
          origins: 'address,gg25,gazetteer',
          limit: 8,
          lang: 'de'
        })
    );
    if (meine !== nr || !r.ok) return;
    const l = (await r.json()).results;
    box.replaceChildren(
      ...l.map(x =>
        el(
          'button',
          {
            type: 'button',
            onclick() {
              box.hidden = true;
              hin(nachLv95([x.attrs.lon, x.attrs.lat]));
            }
          },
          x.attrs.label.replace(/<[^>]+>/g, '')
        )
      ),
      ...(l.length ? [] : [el('p', { className: 'klein' }, 'Nichts gefunden')])
    );
    box.hidden = false;
  }
  feld.oninput = () => {
    clearTimeout(uhr);
    uhr = setTimeout(lauf(suchen), 300);
  };
  feld.onkeydown = e => {
    if (e.key === 'Enter') box.querySelector('button')?.click();
    if (e.key === 'Escape') box.hidden = true;
  };
}
