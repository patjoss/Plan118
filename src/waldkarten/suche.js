/* ---------- Suche ---------- */
import { V, ansicht } from './bearbeiten.js';
import { bors, borsSuchen } from './geo.js';
import { $, el } from './grund.js';

let suchNr = 0;
export async function suchen() {
  const t = $('suche').value.trim(),
    box = $('treffer'),
    nr = ++suchNr;
  if (t.length < 2) {
    box.hidden = true;
    return;
  }
  const f = borsSuchen(t, V.m),
    geh = (p, mpp) => {
      box.hidden = true;
      V.m = p;
      V.mpp = mpp;
      ansicht();
      $('ebene').focus();
    };
  if (f) {
    box.replaceChildren(
      el(
        'button',
        {
          onclick() {
            geh(f.m, Math.max(0.6, f.g / 140));
          }
        },
        'Rasterfeld ' + bors(f.m, f.g)
      )
    );
    box.hidden = false;
    return;
  }
  const r = await fetch(
    'https://api3.geo.admin.ch/rest/services/api/SearchServer?' +
      new URLSearchParams({
        searchText: t,
        type: 'locations',
        origins: 'address,gg25,gazetteer',
        sr: 2056,
        limit: 8,
        lang: 'de'
      })
  );
  if (nr !== suchNr || !r.ok) return;
  const l = (await r.json()).results;
  box.replaceChildren(
    ...l.map(x =>
      el(
        'button',
        {
          onclick() {
            geh([x.attrs.y, x.attrs.x], 1.2);
          }
        },
        x.attrs.label.replace(/<[^>]+>/g, '')
      )
    ),
    ...(l.length ? [] : [el('p', { className: 'klein' }, 'Nichts gefunden')])
  );
  box.hidden = false;
}
