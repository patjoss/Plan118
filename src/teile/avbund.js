/* ---------- «AV farbig» ausserhalb des Kantons Zürich ----------
   Einzelne Flächen gibt es offen nur vom Kanton Zürich. Für die übrigen Kantone, auch für Enklaven, kommt das Bild
   der amtlichen Vermessung vom Bund und wird in die Farben unserer Karte umgefärbt. */
import { umfaerben } from './avton.js';
import { weg } from './vermessung.js';

const HOECHSTENS = 2000; // so breit und hoch darf ein Bild vom Dienst sein
async function holeBild([e0, n0, e1, n1], breite, hoehe, signal) {
  let r;
  try {
    r = await fetch(
      'https://wms.geo.admin.ch/?' +
        new URLSearchParams({
          SERVICE: 'WMS',
          VERSION: '1.3.0',
          REQUEST: 'GetMap',
          LAYERS: 'ch.kantone.cadastralwebmap-farbe',
          STYLES: '',
          CRS: 'EPSG:2056',
          BBOX: [e0, n0, e1, n1].join(','),
          WIDTH: Math.max(1, Math.round(breite)),
          HEIGHT: Math.max(1, Math.round(hoehe)),
          FORMAT: 'image/png',
          TRANSPARENT: 'TRUE',
          DPI: 192,
          MAP_RESOLUTION: 192
        }),
      { signal, credentials: 'omit' }
    );
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    throw new Error('Die amtliche Vermessung des Bundes ist nicht erreichbar.', { cause: e });
  }
  if (!r.ok || !/^image\//.test(r.headers.get('content-type') || ''))
    throw new Error('Die amtliche Vermessung des Bundes antwortet nicht.');
  return createImageBitmap(await r.blob());
}
// Holt den Ausschnitt g in Stücken und legt sie mit P auf die Zeichenfläche, auch leicht gedreht
async function karteLegen(x, g, m, P, signal) {
  const b = (g[2] - g[0]) * m,
    h = (g[3] - g[1]) * m,
    n = Math.ceil(b / HOECHSTENS),
    k = Math.ceil(h / HOECHSTENS),
    e = i => g[0] + ((g[2] - g[0]) * i) / n,
    o = j => g[1] + ((g[3] - g[1]) * j) / k;
  await Promise.all(
    Array.from({ length: n * k }, async (_, z) => {
      const i = z % n,
        j = Math.floor(z / n),
        bild = await holeBild([e(i), o(j), e(i + 1), o(j + 1)], b / n, h / k, signal),
        [a, r, u] = [P([e(i), o(j + 1)]), P([e(i + 1), o(j + 1)]), P([e(i), o(j)])];
      x.save();
      x.transform(
        (r[0] - a[0]) / bild.width,
        (r[1] - a[1]) / bild.width,
        (u[0] - a[0]) / bild.height,
        (u[1] - a[1]) / bild.height,
        ...a
      );
      x.imageSmoothingQuality = 'high';
      x.drawImage(bild, 0, 0);
      x.restore();
    })
  );
}
// Teile des Bilds, die der Kanton Zürich nicht abdeckt. boden: alle Flächen der Bodenbedeckung, sie sind lückenlos.
export function ausserhalb(boden, P, W, H) {
  const c = Object.assign(document.createElement('canvas'), { width: W, height: H }),
    x = c.getContext('2d', { willReadFrequently: true });
  x.fillRect(0, 0, W, H);
  x.globalCompositeOperation = 'destination-out';
  x.lineWidth = 1.5; // schliesst die feinen Nähte zwischen den Flächen
  for (const f of boden) {
    weg(x, f, P);
    x.fill('evenodd');
    x.stroke();
  }
  const d = x.getImageData(0, 0, W, H).data;
  let n = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 128) n++;
  return n > W * H * 0.0005 ? c : null;
}

export async function bundMalen(x, maske, farben, g, m, P, signal) {
  const c = Object.assign(document.createElement('canvas'), { width: x.canvas.width, height: x.canvas.height }),
    y = c.getContext('2d', { willReadFrequently: true });
  y.fillStyle = '#fff';
  y.fillRect(0, 0, c.width, c.height);
  await karteLegen(y, g, m, P, signal);
  const d = y.getImageData(0, 0, c.width, c.height);
  umfaerben(d.data, farben);
  y.putImageData(d, 0, 0);
  y.globalCompositeOperation = 'destination-in';
  y.drawImage(maske, 0, 0);
  x.drawImage(c, 0, 0);
}
