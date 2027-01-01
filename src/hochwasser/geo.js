/* Rechnen mit Flächen und Linien: vereinfachen, als Pfad schreiben, auf ein Raster übertragen.
   Die Karte rechnet in Dezimetern ab der Ecke oben links, y zeigt nach unten. Ein Pfad gilt so für die Leinwand (Path2D) und für SVG. */
export const ZELLE = 2; // Meter pro Rasterzelle

// Douglas-Peucker ohne Rekursion
export function vereinfacht(l, tol) {
  if (l.length < 3) return l;
  const zu = l[0][0] === l.at(-1)[0] && l[0][1] === l.at(-1)[1],
    da = new Uint8Array(l.length),
    stapel = [];
  da[0] = da[l.length - 1] = 1;
  if (zu) {
    // Ein geschlossener Rand beginnt und endet am selben Punkt, darum am entferntesten Punkt teilen
    let w = 0,
      d = -1;
    l.forEach((p, i) => {
      const e = (p[0] - l[0][0]) ** 2 + (p[1] - l[0][1]) ** 2;
      if (e > d) [d, w] = [e, i];
    });
    da[w] = 1;
    stapel.push([0, w], [w, l.length - 1]);
  } else stapel.push([0, l.length - 1]);
  while (stapel.length) {
    const [a, b] = stapel.pop(),
      [x, y] = l[a],
      dx = l[b][0] - x,
      dy = l[b][1] - y,
      n = Math.hypot(dx, dy);
    let w = 0,
      d = tol;
    for (let i = a + 1; i < b; i++) {
      const e = n ? Math.abs((l[i][0] - x) * dy - (l[i][1] - y) * dx) / n : Math.hypot(l[i][0] - x, l[i][1] - y);
      if (e > d) [d, w] = [e, i];
    }
    if (w) {
      da[w] = 1;
      stapel.push([a, w], [w, b]);
    }
  }
  return l.filter((_, i) => da[i]);
}
export const flaeche = r => {
  let s = 0;
  for (let i = 1; i < r.length; i++) s += r[i - 1][0] * r[i][1] - r[i][0] * r[i - 1][1];
  return Math.abs(s / 2);
};
export const ringe = g => (g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []);
export const linien = g =>
  g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : [];
export const kasten = l => {
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of l) {
    if (x < b[0]) b[0] = x;
    if (y < b[1]) b[1] = y;
    if (x > b[2]) b[2] = x;
    if (y > b[3]) b[3] = y;
  }
  return b;
};
export const schneidet = (a, b) => a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];

// Punkt der Karte (LV95) in Dezimeter ab der Ecke und zurück
export const hin = g => p => [Math.round((p[0] - g[0]) * 10), Math.round((g[3] - p[1]) * 10)],
  her = g => q => [g[0] + q[0] / 10, g[3] - q[1] / 10];
export function pfad(l, g, zu) {
  let t = '',
    x = 0,
    y = 0;
  const H = hin(g);
  l.forEach((p, i) => {
    const [a, b] = H(p);
    if (!i) t = `M${a} ${b}l`;
    else if (a !== x || b !== y) t += `${a - x} ${b - y} `;
    [x, y] = [a, b];
  });
  return t.endsWith('l') ? '' : t.trimEnd() + (zu ? 'z' : '');
}

// Sammelt Pfade in Feldern von 500 m. Gezeichnet wird nur, was im Bild liegt.
export function sammler(g, seite = 500) {
  const felder = new Map();
  return {
    dazu(l, zu) {
      const d = pfad(l, g, zu);
      if (!d) return;
      const b = kasten(l),
        k = `${Math.floor((b[0] + b[2]) / 2 / seite)},${Math.floor((b[1] + b[3]) / 2 / seite)}`,
        f = felder.get(k);
      if (!f) felder.set(k, { b, d: [d] });
      else {
        f.d.push(d);
        f.b = [Math.min(f.b[0], b[0]), Math.min(f.b[1], b[1]), Math.max(f.b[2], b[2]), Math.max(f.b[3], b[3])];
      }
    },
    fertig: () => [...felder.values()].map(f => [f.b.map(Math.round), f.d.join('')])
  };
}

export const inFlaeche = ([x, y], rs) => {
  let drin = false;
  for (const r of rs)
    for (let i = 1; i < r.length; i++) {
      const [a, b] = r[i - 1],
        [c, d] = r[i];
      if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a) drin = !drin;
    }
  return drin;
};

/* Raster über der ganzen Gemeinde. Ein Wert pro Zelle: 0 trocken, 1 bis 7 Stufe der Wassertiefe */
export const raster = g => ({
  g,
  w: Math.ceil((g[2] - g[0]) / ZELLE),
  h: Math.ceil((g[3] - g[1]) / ZELLE)
});
// Ruft f(Zelle) für jede Zelle auf, deren Mitte in der Fläche liegt
export function zellen(R, rs, f) {
  const zeilen = new Map(),
    z = v => (R.g[3] - v) / ZELLE - 0.5;
  for (const r of rs)
    for (let i = 1; i < r.length; i++) {
      const [a, b] = r[i - 1],
        [c, d] = r[i],
        y0 = z(b),
        y1 = z(d);
      if (y0 === y1) continue;
      const bis = Math.min(R.h - 1, Math.ceil(Math.max(y0, y1)) - 1);
      for (let y = Math.max(0, Math.ceil(Math.min(y0, y1))); y <= bis; y++) {
        const x = (a + ((y - y0) / (y1 - y0)) * (c - a) - R.g[0]) / ZELLE - 0.5;
        if (!zeilen.has(y)) zeilen.set(y, []);
        zeilen.get(y).push(x);
      }
    }
  for (const [y, l] of zeilen) {
    l.sort((a, b) => a - b);
    for (let i = 1; i < l.length; i += 2) {
      const bis = Math.min(R.w - 1, Math.ceil(l[i]) - 1);
      for (let x = Math.max(0, Math.ceil(l[i - 1])); x <= bis; x++) f(y * R.w + x);
    }
  }
}
function zelleBei(R, p) {
  const x = Math.floor((p[0] - R.g[0]) / ZELLE),
    y = Math.floor((R.g[3] - p[1]) / ZELLE);
  return x < 0 || y < 0 || x >= R.w || y >= R.h ? -1 : y * R.w + x;
}
// Tiefste Stufe in einer Fläche samt einer Zelle Rand. Eine einzelne nasse Zelle zählt nicht.
export function tiefsteIn(R, werte, rs) {
  const l = new Set(),
    n = new Uint32Array(8);
  zellen(R, rs, i => {
    for (const d of [0, 1, -1, R.w, -R.w]) l.add(i + d);
  });
  for (const i of l) n[werte[i] || 0]++;
  for (let s = 7, summe = 0; s > 0; s--) if ((summe += n[s]) > 1) return s;
  return 0;
}
// Ein Punkt an der tiefsten Stelle einer Fläche. Bei gewinkelten Flächen läge der Schwerpunkt manchmal daneben.
export function tiefsterPunkt(R, werte, rs) {
  let best = -1,
    s = -1;
  zellen(R, rs, i => {
    if (werte[i] > s) [s, best] = [werte[i], i];
  });
  return best < 0 ? rs[0][0] : [R.g[0] + ((best % R.w) + 0.5) * ZELLE, R.g[3] - (Math.floor(best / R.w) + 0.5) * ZELLE];
}
// Tiefste Stufe im Umkreis von r Metern
export function tiefsteUm(R, werte, p, r = 6) {
  let s = werte[zelleBei(R, p)] || 0;
  for (let y = -r; y <= r; y += ZELLE)
    for (let x = -r; x <= r; x += ZELLE)
      if (x * x + y * y <= r * r) s = Math.max(s, werte[zelleBei(R, [p[0] + x, p[1] + y])] || 0);
  return s;
}
// Gleiche Werte nacheinander als [Wert, Anzahl]
export function packen(werte) {
  const l = [];
  for (let i = 0; i < werte.length;) {
    let j = i + 1;
    while (j < werte.length && werte[j] === werte[i]) j++;
    l.push(werte[i], j - i);
    i = j;
  }
  return l;
}
export function entpacken(l, n) {
  const w = new Uint8Array(n);
  for (let i = 0, p = 0; i < l.length; p += l[i + 1], i += 2) if (l[i]) w.fill(l[i], p, p + l[i + 1]);
  return w;
}
