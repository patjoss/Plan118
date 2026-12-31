import { ebKopf, ebLv, ebVon } from './grund.js';

export async function ebHole(d, url, signal) {
  let a;
  try {
    a = await fetch(url, { signal, headers: ebKopf(d), credentials: 'omit' });
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    throw new Error('Der Dienst ist nicht erreichbar oder erlaubt den Zugriff aus dem Browser nicht.', { cause: e });
  }
  if (a.status === 401 || a.status === 403)
    throw Object.assign(new Error('Der Dienst verlangt eine Anmeldung oder lehnt sie ab.'), { anmeldung: true });
  if (!a.ok) throw new Error(`Der Dienst antwortet mit Fehler ${a.status}.`);
  return a;
}
export async function ebBildHolen(d, url, signal) {
  const a = await ebHole(d, url, signal);
  if (!/^image\//.test(a.headers.get('content-type') || '')) {
    const t = await a.text();
    throw new Error(
      'Der Dienst liefert kein Bild' +
        (t.match(/<ServiceException[^>]*>\s*([^<]{3,160})/)?.[1] ? ': ' + RegExp.$1.trim() : '.')
    );
  }
  return createImageBitmap(await a.blob());
}
export function ebUrl(d, par) {
  let u;
  try {
    u = new URL(d.url.trim());
  } catch {
    throw new Error('Bitte eine gültige Adresse eintragen, sie beginnt mit https://');
  }
  const weg = [
    'service',
    'request',
    'version',
    'layers',
    'layer',
    'styles',
    'style',
    'format',
    'bbox',
    'width',
    'height',
    'crs',
    'srs',
    'transparent',
    'sld_version',
    'typename',
    'typenames',
    'outputformat',
    'srsname',
    'count',
    'maxfeatures',
    'startindex',
    'resulttype'
  ];
  for (const k of [...u.searchParams.keys()]) if (weg.includes(k.toLowerCase())) u.searchParams.delete(k);
  for (const [k, v] of Object.entries(par)) u.searchParams.set(k, v);
  return u.href;
}

/* Bild einer Ebene in LV95: g=[West,Süd,Ost,Nord], m = Bildpunkte pro Meter */
// Bild mit bekannter Lage einpassen. In einem Ausschnitt von wenigen Kilometern genügt affin.
export function ebEinpassen(x, b, crs, [x0, y0, x1, y1], P, rand = 0) {
  const o = P(ebLv(crs, [x0, y1])),
    r = P(ebLv(crs, [x1, y1])),
    u = P(ebLv(crs, [x0, y0]));
  x.save();
  x.transform(
    (r[0] - o[0]) / b.width,
    (r[1] - o[1]) / b.width,
    (u[0] - o[0]) / b.height,
    (u[1] - o[1]) / b.height,
    o[0],
    o[1]
  );
  x.imageSmoothingQuality = 'high';
  x.drawImage(b, 0, 0, b.width + rand, b.height + rand);
  x.restore();
}
function ebRahmen(crs, [x0, y0, x1, y1]) {
  const e = [
      [x0, y0],
      [x1, y0],
      [x1, y1],
      [x0, y1]
    ].map(p => ebVon(crs, p)),
    X = e.map(p => p[0]),
    Y = e.map(p => p[1]);
  return [Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y)];
}
export async function ebWms(d, x, g, m, P, signal) {
  const crs = d.crs || 'EPSG:2056',
    [x0, y0, x1, y1] = ebRahmen(crs, g),
    mx = ((m * (g[2] - g[0])) / (x1 - x0)) * (crs === 'EPSG:2056' ? 1 : 1.02),
    B = (x1 - x0) * mx,
    H = (y1 - y0) * mx,
    n = Math.ceil(B / 2000),
    k = Math.ceil(H / 2000),
    l = []; // sehr grosse Blätter in Stücken
  for (let i = 0; i < n; i++)
    for (let j = 0; j < k; j++)
      l.push([
        x0 + ((x1 - x0) * i) / n,
        y0 + ((y1 - y0) * j) / k,
        x0 + ((x1 - x0) * (i + 1)) / n,
        y0 + ((y1 - y0) * (j + 1)) / k
      ]);
  await Promise.all(
    l.map(async s => {
      const alt = /^1\.[01]/.test(d.version || ''),
        dpi = 192,
        u = ebUrl(d, {
          SERVICE: 'WMS',
          VERSION: d.version || '1.3.0',
          REQUEST: 'GetMap',
          LAYERS: d.layer.join(','),
          STYLES: d.layer.map(() => '').join(','),
          [alt ? 'SRS' : 'CRS']: crs,
          BBOX: s.join(','),
          WIDTH: Math.max(1, Math.round(B / n)),
          HEIGHT: Math.max(1, Math.round(H / k)),
          FORMAT: 'image/png',
          TRANSPARENT: 'TRUE',
          DPI: dpi,
          MAP_RESOLUTION: dpi
        });
      ebEinpassen(x, await ebBildHolen(d, u, signal), crs, s, P);
    })
  );
}
export const EB_WELT = 20037508.342789244,
  ebXyz = () =>
    Array.from({ length: 21 }, (_, z) => ({
      id: String(z),
      r: (2 * EB_WELT) / 256 / 2 ** z,
      x0: -EB_WELT,
      y0: EB_WELT,
      w: 256,
      h: 256,
      nx: 2 ** z,
      ny: 2 ** z
    }));
export async function ebWmts(d, x, g, m, P, signal) {
  const w = d.wmts || { vorlage: d.url, crs: 'EPSG:3857', stufen: null },
    crs = w.crs,
    stufen = w.stufen || ebXyz(),
    [x0, y0, x1, y1] = ebRahmen(crs, g),
    ziel = ((x1 - x0) / ((g[2] - g[0]) * m)) * 1.6; // Meter pro Bildpunkt, etwas gröber als der Druck, damit Schrift lesbar bleibt
  const spanne = s => [
    Math.max(0, Math.floor((x0 - s.x0) / s.r / s.w)),
    Math.min(s.nx - 1, Math.floor((x1 - s.x0) / s.r / s.w)),
    Math.max(0, Math.floor((s.y0 - y1) / s.r / s.h)),
    Math.min(s.ny - 1, Math.floor((s.y0 - y0) / s.r / s.h))
  ];
  const l = [...stufen].sort((a, b) => b.r - a.r);
  let i = l.findIndex(s => s.r <= ziel * 1.01);
  if (i < 0) i = l.length - 1;
  const zahl = s => {
    const [a, b, c, e] = spanne(s);
    return Math.max(0, b - a + 1) * Math.max(0, e - c + 1);
  };
  while (i > 0 && zahl(l[i]) > 240) i--;
  const versuch = async s => {
    const [a, b, c, e] = spanne(s),
      k = [];
    for (let X = a; X <= b; X++) for (let Y = c; Y <= e; Y++) k.push([X, Y]);
    let gut = 0,
      fehlt = null;
    await Promise.all(
      k.map(async ([X, Y]) => {
        const u = w.vorlage
          .replace(/\{(TileMatrix|z)\}/g, s.id)
          .replace(/\{(TileCol|x)\}/g, X)
          .replace(/\{(TileRow|y)\}/g, Y);
        let b;
        try {
          b = await ebBildHolen(d, u, signal);
        } catch (f) {
          if (f.name === 'AbortError') throw f;
          if (/Fehler (404|400|204)/.test(f.message)) {
            fehlt = f;
            return;
          }
          throw f;
        }
        gut++;
        ebEinpassen(
          x,
          b,
          crs,
          [s.x0 + X * s.w * s.r, s.y0 - (Y + 1) * s.h * s.r, s.x0 + (X + 1) * s.w * s.r, s.y0 - Y * s.h * s.r],
          P,
          (0.6 * b.width) / s.w
        );
      })
    );
    return gut || !k.length ? null : fehlt;
  };
  let f = null;
  for (let v = 0; v < 4 && i >= 0; v++, i--) {
    f = await versuch(l[i]);
    if (!f) return;
  }
  if (f) throw f;
} // eigene Kacheln hören oft früher auf: dann gröber
