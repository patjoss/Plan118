import { ROTB } from '../farben.js';
import { PT } from '../seiten.js';
import { datenStand, hydQuellen, hydranten, malHydranten, malRaster } from '../daten.js';
import { BORSQUELLE, borsStufe } from '../../teile/borsraster.js';
import { qrCode } from '../extras.js';
import { el } from '../grund.js';
import { BASEN, bildDazu, bilder, osmBild, strichfarbe, vektorBild } from './grundkarten.js';
import { zustand } from '../zustand.js';
import { ebZeilen, ebenenBild } from '../../teile/ebenen/bild.js';
import { ebenenQuellen, mitBasis, mitParzellen } from '../../teile/ebenen/grund.js';
import { GEW_QUELLE, gewaesserMalen } from '../../teile/gewaesser.js';
import { hellen } from '../../teile/avton.js';
import { istAv } from '../../teile/vermessung.js';
import { SYM, Z } from '../../teile/signaturen.js';
import { blattzeichen } from '../../teile/blattzeichen.js';

export const ebListe = k => (k.ebenen || []).join();
export async function grundkarte(k, v, signal, px = 1600) {
  const l = k.ebenen || [],
    [c, e] = await Promise.all([
      grundBild(k, v, signal, px),
      ebenenBild(
        mitBasis(k, l),
        [k.e - k.b / 2, k.n - (k.b * v) / 2, k.e + k.b / 2, k.n + (k.b * v) / 2],
        px,
        px / 900,
        signal
      )
    ]);
  if (e?.fehler.length)
    throw new Error(e.fehler.join(' ') + ' Bitte später nochmals versuchen oder die Ebene ausschalten.');
  if (e) c.getContext('2d').drawImage(e.c, 0, 0, c.width, c.height);
  return {
    id: await bildDazu(c.toDataURL('image/jpeg', 0.88)),
    e: k.e,
    n: k.n,
    b: k.b,
    v,
    basis: k.basis,
    parzellen: mitParzellen(k),
    ...(l.length ? { ebenen: [...l], quellen: ebenenQuellen(l) } : {})
  };
}
async function grundBild(k, v, signal, px) {
  const h = k.b * v,
    H = Math.round(px * v);
  if (k.basis === 'osm' || /\.vt$/.test(BASEN[k.basis][1])) {
    const c = await (k.basis === 'osm' ? osmBild : vektorBild)(k, h, px, H, signal);
    return c;
  }
  const u =
    'https://wms.geo.admin.ch/?' +
    new URLSearchParams({
      SERVICE: 'WMS',
      VERSION: '1.3.0',
      REQUEST: 'GetMap',
      LAYERS: BASEN[k.basis][1],
      STYLES: '',
      CRS: 'EPSG:2056',
      BBOX: [k.e - k.b / 2, k.n - h / 2, k.e + k.b / 2, k.n + h / 2].join(','),
      WIDTH: px,
      HEIGHT: H,
      FORMAT: istAv(k.basis) ? 'image/png' : 'image/jpeg',
      DPI: 192,
      MAP_RESOLUTION: 192
    });
  let a;
  try {
    a = await fetch(u, { signal });
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    throw new Error('Die Karte von swisstopo ist nicht erreichbar. Besteht eine Internetverbindung?', { cause: e });
  }
  if (!a.ok || !/image/.test(a.headers.get('content-type')))
    throw new Error('swisstopo liefert für diesen Ausschnitt keine Karte.');
  const b = await createImageBitmap(await a.blob()),
    c = el('canvas', { width: px, height: H }),
    x = c.getContext('2d');
  x.fillStyle = '#fff';
  x.fillRect(0, 0, px, H);
  x.drawImage(b, 0, 0);
  if (istAv(k.basis)) hellen(x);
  if (k.basis === 'landes') {
    x.globalAlpha = 0.42;
    x.fillStyle = '#fff';
    x.fillRect(0, 0, px, H);
  } // Landeskarte zurücknehmen, damit die Zeichen auffallen
  return c;
}
export const bgPasst = (k, v) =>
  k.eigen ||
  (k.bg &&
    k.bg.basis === k.basis &&
    mitParzellen(k.bg) === mitParzellen(k) &&
    ebListe(k.bg) === ebListe(k) &&
    k.bg.e === k.e &&
    k.bg.n === k.n &&
    k.bg.b === k.b &&
    k.bg.v >= v - 0.004);
export async function eigenesBild(datei) {
  const b = await createImageBitmap(datei).catch(() => {
      throw new Error('Diese Datei ist kein lesbares Bild. Bitte JPG oder PNG verwenden.');
    }),
    f = Math.min(1, 2000 / Math.max(b.width, b.height)),
    c = el('canvas', { width: Math.round(b.width * f), height: Math.round(b.height * f) }),
    x = c.getContext('2d');
  x.fillStyle = '#fff';
  x.fillRect(0, 0, c.width, c.height);
  x.drawImage(b, 0, 0, c.width, c.height);
  const v = c.height / c.width;
  return {
    eigen: true,
    e: 0,
    n: 0,
    b: 1000,
    el: [],
    bg: { id: await bildDazu(c.toDataURL('image/jpeg', 0.86)), e: 0, n: 0, b: 1000, v }
  };
}
/* Zeichnen. mm = Bildpunkte pro Millimeter auf dem Papier */
// Eigene Bilder passen immer ganz in den Rahmen
export const sicht = (k, w, h) => {
  const m = w / (k.eigen && k.bg ? Math.max(k.bg.b, (k.bg.b * k.bg.v * w) / h) : k.b);
  return {
    ab: ([e, n]) => [(e - k.e) * m + w / 2, (k.n - n) * m + h / 2],
    auf: ([x, y]) => [(x - w / 2) / m + k.e, k.n - (y - h / 2) / m],
    m
  };
};
export function textKasten(x, e, mm) {
  const pt = 8.5 * (e.gr || 1),
    px = pt * PT * mm,
    z = String(e.text || ' ').split('\n');
  let w = 0;
  z.forEach((t, i) => {
    x.font = `${i ? '' : 'bold '}${px}px EK`;
    w = Math.max(w, x.measureText(t).width);
  });
  return { z, px, w: w + 2.6 * mm, h: z.length * px * 1.22 + 1.4 * mm };
}
const TEXTSTIL = { rot: [ROTB, '#fff'], gelb: ['#ffe600', '#111'], weiss: ['#fff', '#111'], schwarz: ['#111', '#fff'] };
export function malElement(x, e, S, mm) {
  if (e.art === 'gewaesser') return gewaesserMalen(x, e.linien, S.ab, 2 * mm * (e.gr || 1), e.farbe);
  if (e.art === 'sym') {
    const d = SYM[e.typ];
    if (!d) return;
    const f = 0.3 * mm * (e.gr || 1);
    x.save();
    x.translate(...S.ab(e.p));
    x.scale(f, f);
    if (d.dreh) x.rotate(((e.rot || 0) * Math.PI) / 180);
    d.z(x, { ...e, text: e.text || d.text });
    x.restore();
    return;
  }
  if (e.art === 'strich') {
    const p = e.pts.map(S.ab),
      lw = (e.typ === 'sperre' ? 1.6 : e.typ === 'pfeil' ? 0.9 : 0.6) * mm * (e.gr || 1),
      f = strichfarbe(e);
    x.save();
    x.strokeStyle = x.fillStyle = f;
    x.lineWidth = lw;
    x.lineJoin = 'round';
    const n = p.length,
      [a, b] = [p[n - 2], p[n - 1]],
      w = Math.atan2(b[1] - a[1], b[0] - a[0]),
      L = lw * 4.2;
    x.beginPath();
    p.forEach((q, i) =>
      i
        ? x.lineTo(
            ...(e.typ === 'pfeil' && i === n - 1 ? [b[0] - L * 0.8 * Math.cos(w), b[1] - L * 0.8 * Math.sin(w)] : q)
          )
        : x.moveTo(...q)
    );
    x.stroke();
    if (e.typ === 'pfeil') {
      x.beginPath();
      x.moveTo(...b);
      for (const s of [0.42, -0.42]) x.lineTo(b[0] - L * Math.cos(w + s), b[1] - L * Math.sin(w + s));
      x.closePath();
      x.fill();
    }
    x.restore();
    return;
  }
  if (e.art === 'text') {
    const [X, Y] = S.ab(e.p),
      k = textKasten(x, e, mm),
      [f, c] = TEXTSTIL[e.stil] || TEXTSTIL.weiss;
    x.save();
    if (e.ziel) {
      const q = S.ab(e.ziel),
        dunkel = e.stil === 'rot' ? ROTB : '#111';
      x.strokeStyle = dunkel;
      x.lineWidth = 0.45 * mm;
      x.beginPath();
      x.moveTo(X, Y);
      x.lineTo(...q);
      x.stroke();
      if (e.punkt !== false) {
        x.fillStyle = ROTB;
        x.strokeStyle = '#fff';
        x.lineWidth = 0.3 * mm;
        x.beginPath();
        x.arc(...q, 1.3 * mm, 0, 7);
        x.fill();
        x.stroke();
      }
    }
    x.fillStyle = f;
    x.strokeStyle = e.stil === 'rot' ? ROTB : '#111';
    x.lineWidth = 0.25 * mm;
    x.fillRect(X - k.w / 2, Y - k.h / 2, k.w, k.h);
    x.strokeRect(X - k.w / 2, Y - k.h / 2, k.w, k.h);
    x.fillStyle = c;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    k.z.forEach((t, i) => {
      x.font = `${i ? '' : 'bold '}${k.px}px EK`;
      x.fillText(t, X, Y + (i - (k.z.length - 1) / 2) * k.px * 1.22);
    });
    x.restore();
  }
}
export const RANG = { gewaesser: -1, strich: 0, sym: 1, text: 2 };
export function malKarte(x, k, w, h, mm) {
  const S = sicht(k, w, h);
  x.save();
  x.fillStyle = '#fff';
  x.fillRect(0, 0, w, h);
  const b = k.bg && bilder.get(k.bg.id)?.bild;
  if (b) {
    const g = k.bg,
      [X, Y] = S.ab([g.e - g.b / 2, g.n + (g.b * g.v) / 2]);
    x.drawImage(b, X, Y, g.b * S.m, g.b * g.v * S.m);
  }
  if (!k.eigen) {
    malRaster(x, k, S, w, h, mm);
    if (k.hyd) malHydranten(x, k, S, w, h, mm);
  }
  [...k.el].sort((a, b) => RANG[a.art] - RANG[b.art]).forEach(e => malElement(x, e, S, mm));
  if (!k.eigen) {
    const L = [5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000].filter(n => n * S.m <= 42 * mm).pop() || 5,
      W = L * S.m,
      X = 3 * mm,
      Y = h - 3.2 * mm;
    x.fillStyle = '#ffffffe0';
    x.fillRect(X - 1.5 * mm, Y - 4.6 * mm, W + 3 * mm, 6 * mm);
    x.strokeStyle = '#111';
    x.lineWidth = 0.6 * mm;
    x.beginPath();
    x.moveTo(X, Y - 1.4 * mm);
    x.lineTo(X, Y);
    x.lineTo(X + W, Y);
    x.lineTo(X + W, Y - 1.4 * mm);
    x.stroke();
    x.fillStyle = '#111';
    x.font = `bold ${2.6 * mm}px EK`;
    x.textAlign = 'center';
    x.textBaseline = 'alphabetic';
    x.fillText(L >= 1000 ? L / 1000 + ' km' : L + ' m', X + W / 2, Y - 1.3 * mm);
    x.save();
    x.translate(w - 5 * mm, 8 * mm);
    x.scale(mm * 0.34, mm * 0.34);
    x.fillStyle = '#ffffffe8';
    x.fillRect(-9, -19, 18, 38);
    Z.poly(
      x,
      [
        [0, -17],
        [6, 0],
        [0, -4],
        [-6, 0]
      ],
      '#111'
    );
    x.font = 'bold 12px EK';
    x.textAlign = 'center';
    x.fillStyle = '#111';
    x.fillText('N', 0, 14);
    x.restore();
    const hq = k.hyd && hydQuellen(k, S, w, h),
      q = [
        BASEN[k.basis][2],
        hq && 'Hydranten: ' + hq,
        borsStufe(k) && BORSQUELLE,
        k.el.some(e => e.art === 'gewaesser') && GEW_QUELLE,
        ...(k.bg?.quellen || [])
      ].filter(Boolean);
    x.font = `${1.7 * mm}px EK`;
    x.textAlign = 'right';
    ebZeilen(x, q, w - L * S.m - 9 * mm)
      .reverse()
      .forEach((t, i) => {
        const tw = x.measureText(t).width,
          y = h - i * 2.2 * mm;
        x.fillStyle = '#ffffffd8';
        x.fillRect(w - tw - 1.6 * mm, y - 2.6 * mm, tw + 1.6 * mm, (i ? 2.2 : 2.6) * mm);
        x.fillStyle = '#333';
        x.fillText(t, w - 0.8 * mm, y - 0.8 * mm);
      });
  }
  x.restore();
}
// Ohne eigene Bezeichnung erscheinen Linien und Pfeile nicht in der Legende
const elementName = e =>
  e.art === 'sym'
    ? SYM[e.typ]?.name
    : e.art === 'gewaesser'
      ? e.name || 'Gewässer'
      : e.typ === 'sperre'
        ? 'Sperre'
        : '';
// Legende entsteht aus den gesetzten Zeichen. Eine eigene Bezeichnung am Zeichen ersetzt den Namen.
export function legende(k) {
  const m = new Map();
  if (!k.eigen && k.hyd && hydranten.length)
    m.set('h', { key: JSON.stringify(['sym', 'hydrant', '', '', 'Hydrant']), name: 'Hydrant' });
  for (const e of k.el) {
    if (e.art === 'text' || e.leg === '-') continue;
    const n = e.leg || elementName(e);
    if (!n) continue;
    const key = JSON.stringify([e.art, e.typ, e.farbe || '', e.text || '', n]);
    if (!m.has(key)) m.set(key, { key, name: n });
  }
  return [...m.values()];
}
const zeichenBild = new Map();
export function legendenBild(key) {
  if (zeichenBild.has(key)) return zeichenBild.get(key);
  const [art, typ, farbe, text] = JSON.parse(key),
    c = el('canvas', { width: 152, height: 84 }),
    x = c.getContext('2d');
  if (art === 'sym') {
    const d = SYM[typ],
      f = Math.min(80 / d.h, 148 / d.w);
    x.translate(76, 42);
    x.scale(f, f);
    d.z(x, { text: text || d.text });
  } else {
    const S = { ab: p => p };
    malElement(
      x,
      {
        art,
        typ,
        farbe,
        pts: [
          [14, 42],
          [138, 42]
        ],
        linien: [
          [
            [14, 42],
            [138, 42]
          ]
        ]
      },
      S,
      typ === 'sperre' ? 9 : 12
    );
  }
  zeichenBild.set(key, c);
  return c;
}
export const fertig = new Map();
export function kartenBild(k, w, h) {
  if (!k || !k.bg || !bilder.get(k.bg.id)?.bild) return null;
  const key = '#' + JSON.stringify([k, Math.round(w * 10), Math.round(h * 10), k.hyd || k.raster ? datenStand : 0]);
  if (!fertig.has(key)) {
    const mm = Math.min(10, 3000 / w),
      c = el('canvas', { width: Math.round(w * mm), height: Math.round(h * mm) });
    malKarte(c.getContext('2d'), k, c.width, c.height, mm);
    fertig.set(key, c);
    if (fertig.size > zustand.fertigMax) fertig.delete(fertig.keys().next().value);
  } else {
    const c = fertig.get(key);
    fertig.delete(key);
    fertig.set(key, c);
  }
  return key;
}
export function bildVon(src) {
  if (src === 'logo') return zustand.logoBild;
  if (src.startsWith('qr:')) return qrCode(src.slice(3));
  if (src.startsWith('icon:')) {
    if (!zeichenBild.has(src)) zeichenBild.set(src, blattzeichen(src.slice(5), '#e3001b', 'EK'));
    return zeichenBild.get(src);
  }
  if (src.startsWith('leg:')) return legendenBild(src.slice(4));
  return fertig.get(src);
}
