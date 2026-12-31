import { druckfein } from '../gemeinsam/druckfein.js';
import { el } from './grund.js';
import { BASIS, KARTE_PT, KARTE_PX, kartenStil, meterPx } from './grundkarten.js';
import { hydrImBild } from './hydranten.js';
import { ebBlatt } from './kartenebenen.js';
import { SYM, Z } from '../teile/signaturen.js';
import { BW } from './zeichenflaeche/ansicht.js';
import { zustand } from './zustand.js';
import { avTextMalen } from '../teile/avkarte.js';
import { ebZeilen, ebenenDruck, ebenenMalen } from '../teile/ebenen/bild.js';
import { ebenenQuellen, mitBasis } from '../teile/ebenen/grund.js';
import { GEW_QUELLE, gewaesserMalen } from '../teile/gewaesser.js';
import { hausnrHolen } from '../teile/hausnummern.js';
import { AV_QUELLE, istAv, objektMalen } from '../teile/vermessung.js';
import { karteBereit } from '../teile/kartebereit.js';

const textZeilen = t => String(t || ' ').split('\n');
function textMass(t) {
  const x = document.createElement('canvas').getContext('2d');
  x.font = 'bold 15px Arial';
  return Math.ceil(Math.max(...textZeilen(t).map(z => x.measureText(z).width))) + 10;
}
// Breite und Höhe in Kartenpixeln. gr ist die Vergrösserung des Zeichens, Stellflächen sind massstäblich.
export function symMass(s, ppm) {
  const d = SYM[s.typ],
    g = s.gr || 1;
  if (s.typ === 'text') return [textMass(s.text) * g, (4 + 18 * textZeilen(s.text).length) * g];
  if (!d) return [20, 20];
  return d.masse
    ? ppm
      ? [Math.max(6, (s.l || 11) * ppm), Math.max(6, (s.b || 6) * ppm)]
      : [d.w, d.h]
    : [d.w * g, d.h * g];
}
export function symCanvas(s, ppm) {
  let [w, h] = symMass(s, ppm);
  if (SYM[s.typ]?.dreh && s.rot) {
    const a = (s.rot * Math.PI) / 180,
      c = Math.abs(Math.cos(a)),
      d = Math.abs(Math.sin(a));
    [w, h] = [w * c + h * d, w * d + h * c];
  }
  const c = el('canvas', { width: Math.ceil(w * 2), height: Math.ceil(h * 2) });
  c.style.width = w + 'px';
  c.style.height = h + 'px';
  const x = c.getContext('2d');
  x.scale(2, 2);
  x.translate(w / 2, h / 2);
  zeichneSymbol(x, s, ppm);
  return c;
}
export function zeichneSymbol(x, s, ppm) {
  // Mittelpunkt bei 0/0, ppm = Kartenpixel pro Meter
  x.save();
  const g = s.gr || 1;
  if (s.typ === 'text') {
    const t = textZeilen(s.text),
      w = textMass(s.text),
      h = 4 + 18 * t.length;
    x.scale(g, g);
    x.fillStyle = '#fffffff0';
    x.fillRect(-w / 2, -h / 2, w, h);
    x.strokeStyle = '#111';
    x.lineWidth = 1;
    x.strokeRect(-w / 2 + 0.5, -h / 2 + 0.5, w - 1, h - 1);
    t.forEach((z, i) => Z.text(x, z, 15, '#111', 12 + 18 * i - h / 2));
  } else if (SYM[s.typ]) {
    const d = SYM[s.typ];
    if (d.dreh) x.rotate(((s.rot || 0) * Math.PI) / 180);
    if (d.masse) Z.stell(x, ...symMass(s, ppm));
    else {
      x.scale(g, g);
      d.z(x);
    }
  }
  x.restore();
}
const HAUSNR_ZOOM = 16.5;
export const mitHausnr = k => istAv(k.basis) && k.hausnummern !== false && k.zoom >= HAUSNR_ZOOM;
const HAUSNR_NAH = 17.2; // weiter weg: kleinere Schrift, keine Nebengebäude
const hausnrStil = (nr, zoom) =>
  nr.includes('.') ? { px: 9.5, f: '#777', s: 'normal' } : { px: zoom < HAUSNR_NAH ? 10 : 12.5, f: '#111', s: 'bold' };
export function hausnrZeichnen(x, { nr, av }, zoom) {
  if (av) return avTextMalen(x, av, zoom < HAUSNR_NAH ? 10 : 13, 1);
  const t = hausnrStil(nr, zoom);
  x.font = `${t.s} ${t.px}px Arial`;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.lineJoin = 'round';
  x.lineWidth = 3;
  x.strokeStyle = '#ffffffe6';
  x.strokeText(nr, 0, 0);
  x.fillStyle = t.f;
  x.fillText(nr, 0, 0);
}
// Verdeckt ein Zeichen die Nummer, rückt sie daneben. projekt rechnet Koordinaten in Kartenpixel um.
export function hausnrOrte(liste, k, projekt) {
  const ppm = meterPx(k),
    belegt = [
      ...k.symbole.filter(s => s.typ !== 'flaeche').map(s => [projekt([s.lon, s.lat]), ...symMass(s, ppm)]),
      ...(k.hydranten ? zustand.hydranten.map(h => [projekt(h), SYM.hydrant.w, SYM.hydrant.h]) : [])
    ];
  return liste
    .filter(h => k.zoom >= HAUSNR_NAH || !h.nr.includes('.'))
    .map(h => {
      const q = projekt(h.ll),
        b = h.nr.length * 3.6 + 3,
        frei = ([dx, dy]) =>
          belegt.every(([p, w, o]) => Math.abs(p.x - q.x - dx) > w / 2 + b || Math.abs(p.y - q.y - dy) > o / 2 + 7);
      return {
        ...h,
        ab: [
          [0, 0],
          [0, 21],
          [0, -21],
          [26, 0],
          [-26, 0],
          [0, 34],
          [0, -34],
          [42, 0],
          [-42, 0]
        ].find(frei) || [0, 0]
      };
    });
}
// Massstab, Nordpfeil und Quelle, gleich am Bildschirm und im Druck
export function beiwerk(x, k, H, hyd) {
  const mpp = 1 / meterPx(k),
    L = [5, 10, 20, 50, 100, 200, 500, 1000].filter(n => n / mpp <= 170).pop() || 5,
    b = L / mpp;
  x.save();
  x.textBaseline = 'alphabetic';
  x.fillStyle = '#ffffffe6';
  x.fillRect(8, H - 34, b + 20, 26);
  x.strokeStyle = '#111';
  x.lineWidth = 2;
  x.beginPath();
  x.moveTo(18, H - 20);
  x.lineTo(18, H - 14);
  x.lineTo(18 + b, H - 14);
  x.lineTo(18 + b, H - 20);
  x.stroke();
  x.fillStyle = '#111';
  x.font = '12px Arial';
  x.textAlign = 'center';
  x.fillText(L + ' m', 18 + b / 2, H - 19);
  x.save();
  x.translate(KARTE_PX - 26, 34);
  x.fillStyle = '#ffffffe6';
  x.fillRect(-16, -26, 32, 52);
  x.fillStyle = '#111';
  x.beginPath();
  x.moveTo(0, -22);
  x.lineTo(7, -4);
  x.lineTo(-7, -4);
  x.fill();
  x.font = 'bold 18px Arial';
  x.fillText('N', 0, 16);
  x.restore();
  x.font = '10px Arial';
  x.textAlign = 'right';
  const q = [
    BASIS[k.basis].quelle,
    ...(k.hydranten && hyd ? [`Hydranten: ${hyd}`] : []),
    ...(k.gebaeude?.length ? [`Gebäude: ${AV_QUELLE}`] : []),
    ...(k.gewaesser?.length ? [GEW_QUELLE] : []),
    ...ebenenQuellen(k.ebenen)
  ];
  ebZeilen(x, q, k.ebenen?.length || k.gebaeude?.length || k.gewaesser?.length ? KARTE_PX - b - 50 : Infinity)
    .reverse()
    .forEach((t, i) => {
      const w = x.measureText(t).width,
        y = H - i * 12;
      x.fillStyle = '#ffffffe6';
      x.fillRect(KARTE_PX - w - 10, y - 16, w + 10, i ? 12 : 16);
      x.fillStyle = '#333';
      x.fillText(t, KARTE_PX - 5, y - 4.5);
    });
  x.restore();
}
export const imAusschnitt = ([x, y]) => x >= 0 && y >= 0 && x <= BW && y <= zustand.BH;
export async function karteBild(p, hoehePt) {
  const F = druckfein(3),
    H = Math.round((KARTE_PX * hoehePt) / KARTE_PT),
    k = p.karte;
  const div = el('div');
  div.style.cssText = `position:fixed;left:-9000px;top:0;width:${KARTE_PX}px;height:${H}px`;
  document.body.append(div);
  let m,
    fehler = 0;
  try {
    m = new maplibregl.Map({
      container: div,
      style: kartenStil(k, KARTE_PX, H, F),
      center: [k.lon, k.lat],
      zoom: k.zoom,
      minZoom: 12,
      maxZoom: 20,
      interactive: false,
      attributionControl: false,
      fadeDuration: 0,
      pixelRatio: F,
      canvasContextAttributes: { preserveDrawingBuffer: true }
    });
    await karteBereit(m, { frist: 45000, fehler: () => fehler++ });
    const c = el('canvas', { width: KARTE_PX * F, height: H * F }),
      x = c.getContext('2d');
    x.fillStyle = '#fff';
    x.fillRect(0, 0, c.width, c.height);
    x.drawImage(m.getCanvas(), 0, 0, c.width, c.height);
    x.scale(F, F);
    const vonLv = p => {
      const q = m.project(proj4('EPSG:2056', 'EPSG:4326', p));
      return [q.x, q.y];
    };
    ebenenMalen(
      x,
      await ebenenDruck(k.schlicht ? k.ebenen : mitBasis(k, k.ebenen), ebBlatt(k, H), KARTE_PX * F, F),
      vonLv
    );
    for (const g of k.gewaesser || []) gewaesserMalen(x, g.linien, vonLv, 7);
    objektMalen(x, k.gebaeude, vonLv);
    const setze = (s, ll) => {
      const q = m.project(ll),
        R = 60 + 20 * meterPx(k);
      if (q.x < -R || q.y < -R || q.x > KARTE_PX + R || q.y > H + R) return;
      x.save();
      x.translate(q.x, q.y);
      zeichneSymbol(x, s, meterPx(k));
      x.restore();
    };
    if (mitHausnr(k))
      try {
        for (const h of hausnrOrte(await hausnrHolen(m.getBounds(), k.basis), k, ll => m.project(ll))) {
          const q = m.project(h.ll);
          x.save();
          x.translate(q.x + h.ab[0], q.y + h.ab[1]);
          hausnrZeichnen(x, h, k.zoom);
          x.restore();
        }
      } catch (e) {
        fehler++;
        console.warn(e);
      }
    if (k.hydranten) zustand.hydranten.forEach(h => setze({ typ: 'hydrant' }, h));
    k.symbole.forEach(s => setze(s, [s.lon, s.lat]));
    beiwerk(x, k, H, k.hydranten ? hydrImBild(m.getBounds()) : '');
    return { bild: c.toDataURL('image/jpeg', 0.92), fehler };
  } finally {
    m?.remove();
    div.remove();
  }
}
