/* ---------- Prüfen ---------- */
import { V, ansicht, setModus } from './bearbeiten.js';
import { blattSicht } from './druck.js';
import { eigenschaften } from './eigenschaften.js';
import { knopf } from '../gemeinsam/felder.js';
import { bors, dist, laenge, naechster } from './geo.js';
import { $, el, melde } from './grund.js';
import { KLASSEN } from './kategorien.js';
import { da, istWeg, offene, schneidet, wegeLaden } from './wege.js';
import { ausschnitt } from './zeichnen.js';
import { zustand } from './zustand.js';

function pruefe() {
  const b = ausschnitt(blattSicht(zustand.k)),
    drin = p => p[0] > b[0] && p[0] < b[2] && p[1] > b[1] && p[1] < b[3],
    r = [],
    zu = da(zustand.gel.zeichen).filter(z => z.typ === 'zufahrt'),
    ab_ = da(zustand.gel.abschnitte).filter(s => schneidet(s.g, b)),
    nr = new Map();
  for (const z of zu) (nr.get(z.nr) || nr.set(z.nr, []).get(z.nr)).push(z);
  for (const [n, l] of nr)
    if (l.some(z => drin(z.p)))
      if (!n) r.push([`${l.length} Zufahrt ohne Nummer`, l[0].p, l[0]]);
      else if (l.length > 1)
        r.push([`Zufahrt ${n} gibt es ${l.length}-mal: ${l.map(z => bors(z.p)).join(' und ')}`, l[1].p, l[1]]);
  for (const z of zu.filter(z => drin(z.p)))
    if (!ab_.some(s => KLASSEN[s.k] && !KLASSEN[s.k].gesperrt && naechster(s.g, z.p).d < 60))
      r.push([`Zufahrt ${z.nr}: kein befahrbarer Weg in der Nähe`, z.p, z]);
  const alt = new Date();
  alt.setFullYear(alt.getFullYear() - 5);
  const a = ab_.filter(s => s.t && new Date(s.t) < alt);
  if (a.length) r.push([`${a.length} Abschnitte seit über 5 Jahren nicht geprüft`, a[0].g[0], a[0]]);
  // Sackgassen für das TLF: Ende ohne Anschluss und ohne Wendeplatz in 60 m
  const off = offene(b).filter(s => !istWeg(s.art)),
    wege = ab_.filter(s => s.k === 'tlf' || s.k === 'alle');
  for (const s of wege.filter(s => s.k === 'tlf'))
    for (const p of [s.g[0], s.g.at(-1)])
      if (
        drin(p) &&
        ![...wege, ...off].some(o => o !== s && naechster(o.g, p).d < 7) &&
        !da(zustand.gel.zeichen).some(z => z.typ === 'wende' && dist(z.p, p) < 60)
      )
        r.push([`Tanklöschfahrzeug: Weg endet in ${bors(p)} ohne Wendeplatz`, p, s]);
  const u = [...offene(b).filter(s => istWeg(s.art)), ...ab_.filter(s => !s.k)],
    m = u.reduce((n, s) => n + laenge(s.g), 0);
  if (u.length)
    r.push([
      `${(m / 1000).toFixed(1)} km Wege im Ausschnitt sind nicht beurteilt (grau gestrichelt, auch im Siedlungsgebiet)`,
      u.sort((x, y) => laenge(y.g) - laenge(x.g))[0].g[0]
    ]);
  return r;
}
export async function pruefZeigen() {
  melde('Wege im Ausschnitt werden geladen …');
  await wegeLaden(ausschnitt(blattSicht(zustand.k)), null);
  melde('');
  const l = pruefe();
  $('pruef-n').textContent = l.length ? `${l.length} Hinweise` : 'Keine Hinweise';
  $('pruef-liste').replaceChildren(
    ...l.map(([t, p, o]) =>
      el(
        'li',
        {},
        knopf(t, () => {
          $('d-pruef').close();
          setModus('wahl');
          zustand.wahl = o || null;
          V.m = p.slice();
          V.mpp = 1.2;
          ansicht();
          eigenschaften();
        })
      )
    )
  );
  $('d-pruef').showModal();
}
