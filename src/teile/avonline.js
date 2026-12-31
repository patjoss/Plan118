/* ---------- «AV farbig» auf der Online-Seite ----------
   Zeichnet den sichtbaren Ausschnitt mit etwas Rand als Bild und legt es auf die Karte der Seite (online/seite.js). */
import '../gemeinsam/projektion.js';
import { avKarteMalen, avTextMalen, umrandeteMalen } from './avkarte.js';
import { hausnrHolen } from './hausnummern.js';

const RAND = 0.12,
  MAX_KM2 = 5,
  MAX_PX = 4000, // grössere Bilder kann nicht jedes Handy zeigen
  NUMMERN_AB = 1.1; // Punkte pro Meter
const mercY = lat => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)),
  lv = p => proj4('EPSG:4326', 'EPSG:2056', p);

// Rechnet LV95 in Bildpunkte um. Über einen so kleinen Ausschnitt genügt dafür eine lineare Umrechnung aus drei Ecken.
function umrechnung([w, s, e, n], W, H) {
  const o = lv([w, n]),
    r = lv([e, n]),
    u = lv([w, s]),
    a = [r[0] - o[0], r[1] - o[1]],
    b = [u[0] - o[0], u[1] - o[1]],
    det = a[0] * b[1] - a[1] * b[0];
  return ([x, y]) => {
    const p = x - o[0],
      q = y - o[1];
    return [((p * b[1] - q * b[0]) / det) * W, ((a[0] * q - a[1] * p) / det) * H];
  };
}

// grenzen: LngLatBounds der Karte, breite: ihre Breite in Punkten, gebaeude: in Einsatzplänen markierte.
// Liefert {bild, ecken} oder null, wenn der Ausschnitt zu gross ist.
export async function zeichnen(grenzen, breite, gebaeude, signal) {
  const [[w0, s0], [e0, n0]] = grenzen.toArray(),
    dx = (e0 - w0) * RAND,
    dy = (n0 - s0) * RAND,
    f = [w0 - dx, s0 - dy, e0 + dx, n0 + dy],
    [w, s, e, n] = f,
    ecken = [
      [w, n],
      [e, n],
      [e, s],
      [w, s]
    ],
    q = ecken.map(lv),
    x = q.map(p => p[0]),
    y = q.map(p => p[1]),
    g = [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)];
  if ((g[2] - g[0]) * (g[3] - g[1]) > MAX_KM2 * 1e6) return null;
  const punkte = breite * (1 + 2 * RAND),
    hoch = (punkte * (mercY(n) - mercY(s))) / (((e - w) * Math.PI) / 180),
    fein = Math.min(2, Math.max(1.5, devicePixelRatio), MAX_PX / punkte, MAX_PX / hoch),
    bild = Object.assign(document.createElement('canvas'), {
      width: Math.round(punkte * fein),
      height: Math.round(hoch * fein)
    }),
    c = bild.getContext('2d'),
    P = umrechnung(f, bild.width, bild.height),
    m = bild.width / Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]),
    innen = new maplibregl.LngLatBounds([w, s], [e, n]),
    [nummern] = await Promise.all([
      m / fein < NUMMERN_AB
        ? []
        : hausnrHolen(innen, 'avf').catch(f => {
            if (f.name !== 'AbortError') console.warn(f);
            return [];
          }),
      avKarteMalen(c, g, P, m, fein, signal)
    ]);
  umrandeteMalen(c, gebaeude, P, fein);
  for (const h of nummern) {
    if (h.nr.includes('.') && m / fein < 1.8) continue;
    c.save();
    c.translate(...P(lv(h.ll)));
    avTextMalen(c, h.av || { text: h.nr, dreh: 0, hali: 1, vali: 2 }, 11 * fein, fein);
    c.restore();
  }
  return { bild, ecken };
}
