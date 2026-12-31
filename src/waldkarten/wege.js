/* ---------- Wege: Einteilung pro Abschnitt, gemeinsam für alle Karten ---------- */
import { dist, laenge, naechster, rund, stueck } from './geo.js';
import { ichBin, neueId } from './grund.js';
import { zustand } from './zustand.js';

export const ART = {
  0: 'Ausfahrt',
  1: 'Einfahrt',
  2: 'Autobahn',
  3: 'Raststätte',
  4: 'Verbindung',
  5: 'Zufahrt',
  6: 'Dienstzufahrt',
  8: '10 m Strasse',
  9: '6 m Strasse',
  10: '4 m Strasse',
  11: '3 m Strasse',
  12: 'Platz',
  14: 'Fähre',
  15: '2 m Weg',
  16: '1 m Weg',
  17: '1 m Wegfragment',
  18: '2 m Wegfragment',
  19: 'Markierte Spur',
  20: '8 m Strasse',
  21: 'Autostrasse',
  22: 'Klettersteig',
  23: 'Provisorium'
};
export const istWeg = a => a >= 15 && a <= 18;
export const da = l => l.filter(o => !o.weg);
// Suchgitter über alle eingeteilten Abschnitte
const ZELLE = 60;
let gitter = null;
export function gitterBauen() {
  gitter = new Map();
  for (const s of da(zustand.gel.abschnitte))
    for (let i = 1; i < s.g.length; i++) {
      const a = s.g[i - 1],
        b = s.g[i],
        n = Math.ceil(dist(a, b) / ZELLE) || 1,
        ks = new Set();
      for (let j = 0; j <= n; j++)
        ks.add(
          Math.floor((a[0] + ((b[0] - a[0]) * j) / n) / ZELLE) +
            ',' +
            Math.floor((a[1] + ((b[1] - a[1]) * j) / n) / ZELLE)
        );
      for (const k of ks) (gitter.get(k) || gitter.set(k, []).get(k)).push([a, b]);
    }
}
export function gedeckt(p, tol = 4) {
  const cx = Math.floor(p[0] / ZELLE),
    cy = Math.floor(p[1] / ZELLE);
  for (let x = -1; x < 2; x++)
    for (let y = -1; y < 2; y++)
      for (const s of gitter.get(cx + x + ',' + (cy + y)) || []) if (naechster(s, p).d <= tol) return true;
  return false;
}
// swisstopo-Wege im Gebiet, in Kacheln zu 500 m direkt vom Bund
const KACHEL = 500;
export const kacheln = new Map(),
  roh = new Map();
let restCache = new Map(),
  ladeFehler = 0;
function kachelListe(b) {
  const r = [];
  for (let x = Math.floor(b[0] / KACHEL); x * KACHEL < b[2]; x++)
    for (let y = Math.floor(b[1] / KACHEL); y * KACHEL < b[3]; y++) r.push([x, y]);
  return r;
}
async function kachelLaden(x, y) {
  const b = [x * KACHEL, y * KACHEL, (x + 1) * KACHEL, (y + 1) * KACHEL].join(',');
  for (let offset = 0; ; offset += 200) {
    const r = await fetch(
      'https://api3.geo.admin.ch/rest/services/all/MapServer/identify?' +
        new URLSearchParams({
          geometry: b,
          geometryType: 'esriGeometryEnvelope',
          imageDisplay: '500,500,96',
          mapExtent: b,
          tolerance: 0,
          layers: 'all:ch.swisstopo.swisstlm3d-strassen',
          sr: 2056,
          geometryFormat: 'geojson',
          lang: 'de',
          limit: 200,
          offset
        })
    );
    if (!r.ok) throw new Error('swisstopo antwortet nicht (' + r.status + ')');
    const l = (await r.json()).results;
    for (const f of l) {
      if (roh.has(f.id)) continue;
      const e = f.properties,
        t = f.geometry.type === 'MultiLineString' ? f.geometry.coordinates : [f.geometry.coordinates];
      roh.set(
        f.id,
        t.map((g, i) => {
          const h = g.map(c => [c[0], c[1]]),
            xs = h.map(c => c[0]),
            ys = h.map(c => c[1]);
          return {
            id: f.id + '-' + i,
            g: h,
            art: +e.objektart,
            belag: +e.belagsart,
            sperre: +e.verkehrsbeschraenkung === 1900,
            name: e.strassenname || '',
            b: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
          };
        })
      );
    }
    if (l.length < 200) return;
  }
}
export async function wegeLaden(b, fertig) {
  const offen = kachelListe(b).filter(([x, y]) => !kacheln.has(x + ',' + y));
  await Promise.all(
    Array.from({ length: 5 }, async () => {
      for (let k; (k = offen.shift());) {
        const n = k.join(',');
        if (kacheln.has(n)) continue;
        const p = kachelLaden(...k);
        kacheln.set(n, p);
        try {
          await p;
          ladeFehler = 0;
          fertig?.();
        } catch (e) {
          kacheln.delete(n);
          if (!ladeFehler++) throw e;
        }
      }
    })
  );
  await Promise.all(kachelListe(b).map(k => kacheln.get(k.join(','))));
}
// Teile eines swisstopo-Wegs, die noch nicht eingeteilt sind. Kreuzungen zählen nicht als eingeteilt.
function reste(f) {
  let r = restCache.get(f.id);
  if (r) return r;
  const L = laenge(f.g),
    n = Math.max(2, Math.ceil(L / 4)),
    st = L / n;
  const l = [];
  for (let i = 0; i < n; i++) {
    const m = (i + 0.5) * st,
      q = stueck(f.g, m - 0.05, m + 0.05)[0] || f.g[0],
      c = gedeckt(q);
    if (l.length && l.at(-1)[0] === c) l.at(-1)[2] = i + 1;
    else l.push([c, i, i + 1]);
  }
  while (l.length > 1) {
    let j = 0;
    l.forEach((s, i) => {
      if (s[2] - s[1] < l[j][2] - l[j][1]) j = i;
    });
    if ((l[j][2] - l[j][1]) * st >= 18) break;
    const a = l[j - 1],
      b = l[j + 1],
      z = !b || (a && a[2] - a[1] >= b[2] - b[1]) ? a : b;
    z[1] = Math.min(z[1], l[j][1]);
    z[2] = Math.max(z[2], l[j][2]);
    l.splice(j, 1);
    for (let i = 1; i < l.length;)
      if (l[i][0] === l[i - 1][0]) {
        l[i - 1][2] = l[i][2];
        l.splice(i, 1);
      } else i++;
  }
  r = l
    .filter(s => !s[0])
    .map(([, a, b], i) => ({
      id: f.id + '/' + i,
      roh: true,
      k: '',
      art: f.art,
      belag: f.belag,
      sperre: f.sperre,
      name: f.name,
      g: l.length === 1 ? f.g : stueck(f.g, a * st, b * st)
    }))
    .filter(s => s.g.length > 1);
  restCache.set(f.id, r);
  return r;
}
export function wegeGeaendert(orte) {
  gitterBauen();
  if (!orte) {
    restCache = new Map();
    return;
  }
  for (const fs of roh.values())
    for (const f of fs)
      if (
        orte.some(g =>
          g.some(p => p[0] > f.b[0] - 120 && p[0] < f.b[2] + 120 && p[1] > f.b[1] - 120 && p[1] < f.b[3] + 120)
        )
      )
        restCache.delete(f.id);
}
export const schneidet = (g, b) => {
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  for (const [x, y] of g) {
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    y0 = Math.min(y0, y);
    y1 = Math.max(y1, y);
  }
  return x1 > b[0] && x0 < b[2] && y1 > b[1] && y0 < b[3];
};
// Noch nicht eingeteilte Wege und Strassen in einem Gebiet (ohne Autobahnen)
export function offene(b) {
  const r = [];
  for (const fs of roh.values())
    for (const f of fs)
      if (
        f.b[2] > b[0] &&
        f.b[0] < b[2] &&
        f.b[3] > b[1] &&
        f.b[1] < b[3] &&
        !(f.art <= 2) &&
        f.art !== 21 &&
        f.art !== 12
      )
        r.push(...reste(f));
  return r.filter(s => schneidet(s.g, b));
}
export const jetzt = () => new Date().toISOString();
export const stempel = o => Object.assign(o, { t: jetzt(), von: ichBin() });
// Abschnitt einteilen. Aus einem swisstopo-Weg wird dabei ein eigener Eintrag.
export function einteilen(s, k) {
  if (s.roh) {
    if (!k) return null;
    const n = stempel({ id: neueId(), k, g: s.g.map(rund), art: s.art, belag: s.belag, name: s.name });
    zustand.gel.abschnitte.push(n);
    wegeGeaendert([n.g]);
    return n;
  }
  if (!k && !s.eigen) {
    Object.assign(stempel(s), { weg: 1 });
    wegeGeaendert([s.g]);
    return null;
  }
  s.k = k;
  return stempel(s);
}
export function teilen(s, p) {
  const n = naechster(s.g, p),
    a = [...s.g.slice(0, n.i), n.q].map(rund),
    b = [n.q, ...s.g.slice(n.i)].map(rund);
  if (laenge(a) < 3 || laenge(b) < 3) return null;
  const { id, roh: _, g, ...rest } = s;
  if (!s.roh) Object.assign(stempel(s), { weg: 1 });
  const r = [a, b].map(g => stempel({ ...structuredClone(rest), id: neueId(), g }));
  zustand.gel.abschnitte.push(...r);
  wegeGeaendert([s.g]);
  return r;
}
// Mit dem anschliessenden Abschnitt verbinden
export function nachbarn(s) {
  const e = [s.g[0], s.g.at(-1)];
  return da(zustand.gel.abschnitte).filter(
    o => o !== s && [o.g[0], o.g.at(-1)].some(p => e.some(q => dist(p, q) < 1.5))
  );
}
export function verbinden(s, o) {
  let g = s.g.slice(),
    h = o.g.slice();
  if (dist(g.at(-1), h[0]) > 1.5) {
    if (dist(g.at(-1), h.at(-1)) < 1.5) h.reverse();
    else if (dist(g[0], h[0]) < 1.5) g.reverse();
    else {
      const t = g;
      g = h;
      h = t;
    }
  }
  Object.assign(stempel(o), { weg: 1 });
  s.g = [...g, ...h.slice(1)];
  stempel(s);
  wegeGeaendert([s.g]);
  return s;
}
