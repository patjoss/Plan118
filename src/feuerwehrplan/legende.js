/* ---------- Legende: zeichnet sich aus den Zeichen eines Blatts ---------- */
import { sichtbar } from './abschnitte.js';
import { REIHE, geordnet, linienFarbe, pfeilLinie, umriss } from './elemente.js';
import { ab, sicht } from './geometrie.js';
import { el } from './grund.js';
import { BH, BW } from './blattmass.js';
import { hydranten } from './planliste.js';
import { SYM, Z } from '../teile/signaturen.js';
import { FLAECHEN, LINIEN } from '../teile/zeichen.js';

export function legende(b) {
  const r = new Map(),
    k = b.karte,
    drin = p => {
      const [X, Y] = ab(p, k);
      return X > -5 && Y > -5 && X < BW + 5 && Y < BH + 5;
    };
  for (const e of geordnet().reverse()) {
    if (
      sichtbar(e, b) !== 1 ||
      e.art === 'text' ||
      !(e.pts ? e.pts.some(drin) : drin([sicht(e, b).lon, sicht(e, b).lat]))
    )
      continue;
    const d = e.art === 'sym' ? SYM[e.typ] : e.art === 'linie' ? LINIEN[e.typ] : FLAECHEN[e.typ],
      s = e.art + e.typ + (e.farbe || '') + (e.typ === 'fzg' ? e.text : '');
    if (!r.has(s))
      r.set(s, {
        e,
        name:
          e.typ === 'fzg' && e.text
            ? `Fahrzeug ${e.text}`
            : e.pts && e.text && e.typ !== 'abschnitt' && !LINIEN[e.typ]?.mass
              ? e.text
              : d.name
      });
  }
  if ((b.hydranten && hydranten.some(h => drin(h.p))) || r.has('symhydrant'))
    r.set('symhydrant', { e: { art: 'sym', typ: 'hydrant' }, name: 'Hydrant' });
  const o = [...Object.keys(SYM)];
  return [...r.values()].sort((a, c) => REIHE[c.e.art] - REIHE[a.e.art] || o.indexOf(a.e.typ) - o.indexOf(c.e.typ));
}
const bilder = new Map();
export function legendenBild(e) {
  const s = JSON.stringify([e.art, e.typ, linienFarbe0(e), e.text]);
  if (!bilder.has(s)) bilder.set(s, bildMalen(e));
  return bilder.get(s);
}
function bildMalen(e) {
  const c = el('canvas', { width: 240, height: 144 }),
    x = c.getContext('2d');
  x.scale(4, 4);
  const farbe = linienFarbe0(e);
  if (e.art === 'sym') {
    const d = SYM[e.typ],
      f = Math.min(1, 33 / d.h, 56 / d.w);
    x.translate(30, 18);
    x.scale(f, f);
    d.masse ? Z.stell(x, 32, 18) : d.z(x, { text: e.text ?? d.text });
  } else if (e.art === 'linie') {
    const d = LINIEN[e.typ];
    pfeilLinie(
      x,
      [
        [4, 18],
        [56, 18]
      ],
      farbe,
      d.lw * 1.5,
      d.spitze,
      1.1
    );
    if (d.zeichen) umriss(x, d.zeichen, 19, farbe, 26, 18);
  } else {
    const d = FLAECHEN[e.typ];
    x.setLineDash(d.strich || []);
    Z.poly(
      x,
      [
        [4, 10],
        [30, 3],
        [56, 12],
        [50, 33],
        [10, 31]
      ],
      d.fuell || null,
      farbe,
      d.lw * 1.5
    );
  }
  return c.toDataURL('image/png');
}
const linienFarbe0 = e => (e.pts ? linienFarbe(e) : null);
