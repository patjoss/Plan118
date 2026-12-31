/* Kartenblatt auf dem Landesnetz: rechnet in LV95-Metern. Die Hintergrundkarte (Mercator) wird dafür leicht gedreht und gestreckt.
   Eine Sicht V ist {m: Mitte in LV95, mpp: Meter pro Punkt, w, h}. */
import '../gemeinsam/projektion.js';
import { el } from '#werkzeug';
import { SYM } from './signaturen.js';

export const nachLv95 = ll => proj4('WGS84', 'EPSG:2056', [ll[0], ll[1]]),
  nachWgs84 = p => proj4('EPSG:2056', 'WGS84', [p[0], p[1]]);
export const strecke = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const UMF = 40075016.686,
  merc = p => {
    const [l, b] = nachWgs84(p);
    return [(l / 360) * UMF, (Math.asinh(Math.tan((b * Math.PI) / 180)) / (2 * Math.PI)) * UMF];
  };
export function mercAnpassung(m) {
  const w = merc([m[0] - 500, m[1]]),
    o = merc([m[0] + 500, m[1]]),
    s = merc([m[0], m[1] - 500]),
    n = merc([m[0], m[1] + 500]),
    kx = strecke(w, o) / 1000,
    ky = strecke(s, n) / 1000;
  return { kx, sy: kx / ky, drehung: (Math.atan2(n[0] - s[0], n[1] - s[1]) * 180) / Math.PI };
}
export const zoomBei = (mpp, kx) => Math.log2(UMF / (512 * mpp * kx));
// Nächster Punkt auf einer Linie: Abstand, Segment, Punkt
export function naechster(g, p) {
  let b = { d: Infinity };
  for (let i = 1; i < g.length; i++) {
    const [x, y] = g[i - 1],
      dx = g[i][0] - x,
      dy = g[i][1] - y,
      l = dx * dx + dy * dy,
      t = l ? Math.max(0, Math.min(1, ((p[0] - x) * dx + (p[1] - y) * dy) / l)) : 0,
      q = [x + t * dx, y + t * dy],
      d = strecke(p, q);
    if (d < b.d) b = { d, i, q };
  }
  return b;
}
export const rund = p => [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10];
// Alle Kacheln über die Hauptadresse des Bundes holen statt über nummerierte Nebenadressen
export const kachelAdresse = url => ({ url: url.replace(/vectortiles\d\.geo\.admin\.ch/, 'vectortiles.geo.admin.ch') });
export const punktIn = V => p => [(p[0] - V.m[0]) / V.mpp + V.w / 2, V.h / 2 - (p[1] - V.m[1]) / V.mpp],
  zurueckIn = V => q => [V.m[0] + (q[0] - V.w / 2) * V.mpp, V.m[1] - (q[1] - V.h / 2) * V.mpp];
export const ausschnitt = (V, r = 0) => [
  V.m[0] - (V.w / 2) * V.mpp - r,
  V.m[1] - (V.h / 2) * V.mpp - r,
  V.m[0] + (V.w / 2) * V.mpp + r,
  V.m[1] + (V.h / 2) * V.mpp + r
];
export function canvasStift(x) {
  const pfad = (p, zu) => {
    x.beginPath();
    p.forEach((q, i) => (i ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1])));
    if (zu) x.closePath();
  };
  return {
    linie(p, f, w, d) {
      pfad(p);
      x.setLineDash(d || []);
      x.lineCap = x.lineJoin = 'round';
      x.strokeStyle = f;
      x.lineWidth = w;
      x.stroke();
      x.setLineDash([]);
    },
    flaeche(p, f, s, w) {
      pfad(p, true);
      if (f) {
        x.fillStyle = f;
        x.fill();
      }
      if (s) {
        x.lineJoin = 'round';
        x.strokeStyle = s;
        x.lineWidth = w;
        x.stroke();
      }
    },
    kreis(a, b, r, f, s, w) {
      x.beginPath();
      x.arc(a, b, r, 0, 7);
      if (f) {
        x.fillStyle = f;
        x.fill();
      }
      if (s) {
        x.strokeStyle = s;
        x.lineWidth = w;
        x.stroke();
      }
    },
    text(t, a, b, px, f, o = {}) {
      x.font = `${o.normal ? '' : 'bold '}${px}px Arial,Helvetica,sans-serif`;
      x.textAlign = o.align || 'center';
      x.textBaseline = 'middle';
      if (!o.ohne) {
        x.lineJoin = 'round';
        x.strokeStyle = '#ffffffd9';
        x.lineWidth = px * 0.28;
        x.strokeText(t, a, b);
      }
      x.fillStyle = f;
      x.fillText(t, a, b);
    },
    bild(typ, a, b, s, rot) {
      x.save();
      x.translate(a, b);
      x.scale(s, s);
      x.rotate(((rot || 0) * Math.PI) / 180);
      SYM[typ].z(x, {});
      x.restore();
    }
  };
}

// Karte unsichtbar aufbauen und als Bild liefern, f = Bildpunkte pro Punkt
export async function hintergrundBild(stil, V, f) {
  const a = mercAnpassung(V.m),
    h = V.h / a.sy + 4,
    w = V.w + 4,
    div = el('div');
  div.style.cssText = `position:fixed;left:-99999px;top:0;width:${w}px;height:${h}px`;
  document.body.append(div);
  let m;
  try {
    const p = Math.min(f, 8192 / Math.max(w, h));
    m = new maplibregl.Map({
      container: div,
      style: stil,
      center: nachWgs84(V.m),
      zoom: zoomBei(V.mpp, a.kx),
      bearing: a.drehung,
      interactive: false,
      transformRequest: kachelAdresse,
      attributionControl: false,
      fadeDuration: 0,
      pixelRatio: p / 8,
      maxCanvasSize: [8192, 8192],
      canvasContextAttributes: { preserveDrawingBuffer: true }
    });
    let fehler = 0;
    m.on('error', e => {
      console.warn(e.error);
      fehler++;
    });
    await new Promise((r, x) => {
      const t = setTimeout(
        () => x(new Error('Der Kartenhintergrund lädt zu lange. Bitte nochmals versuchen.')),
        120000
      );
      m.once('idle', () => {
        m.once('idle', () => {
          clearTimeout(t);
          r();
        });
        m.setPixelRatio(p);
        m.triggerRepaint();
      });
    }); // klein laden, erst am Schluss einmal gross zeichnen
    if (fehler)
      throw new Error(
        'Ein Teil des Kartenhintergrunds fehlt. Bitte die Internetverbindung prüfen und nochmals versuchen.'
      );
    const q = m.getCanvas(),
      c = el('canvas', { width: Math.round(V.w * p), height: Math.round(V.h * p) }),
      x = c.getContext('2d');
    x.fillStyle = '#fff';
    x.fillRect(0, 0, c.width, c.height);
    const H = h * a.sy * p;
    x.drawImage(q, (c.width - w * p) / 2, (c.height - H) / 2, w * p, H);
    return c;
  } finally {
    m?.remove();
    div.remove();
  }
}
