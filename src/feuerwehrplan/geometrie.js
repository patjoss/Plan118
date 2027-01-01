/* ---------- Geometrie ---------- */
import { BH, BW, LINKS } from './blattmass.js';
import { hydranten } from './planliste.js';
import { zustand } from './zustand.js';

// Mitte des freien Kartenteils, rechts der Spalte
const MX = (LINKS + BW) / 2,
  MY = BH / 2;
export const WELT = z => 512 * 2 ** z,
  mx = l => (l + 180) / 360,
  my = b => (1 - Math.asinh(Math.tan((b * Math.PI) / 180)) / Math.PI) / 2;
export const ab = (ll, k) => [(mx(ll[0]) - mx(k.lon)) * WELT(k.zoom) + MX, (my(ll[1]) - my(k.lat)) * WELT(k.zoom) + MY]; // Länge/Breite nach Planpunkten
export const auf = (p, k) => [
  ((p[0] - MX) / WELT(k.zoom) + mx(k.lon)) * 360 - 180,
  (Math.atan(Math.sinh(Math.PI * (1 - 2 * ((p[1] - MY) / WELT(k.zoom) + my(k.lat))))) * 180) / Math.PI
];
export const lv = ll => proj4('WGS84', 'EPSG:2056', [ll[0], ll[1]]);
export const meter = (a, b) =>
  Math.hypot((a[0] - b[0]) * Math.cos((a[1] * Math.PI) / 180) * 111320, (a[1] - b[1]) * 111195);
export const PT = 0.000352778,
  masstab = k => (40075016.686 * Math.cos((k.lat * Math.PI) / 180)) / WELT(k.zoom) / PT,
  zoomFuer = (n, lat) => Math.log2((40075016.686 * Math.cos((lat * Math.PI) / 180)) / (n * PT) / 512);
export function dicht(e) {
  const p = e.pts;
  if (!e.kurve || p.length < 3) return p; // geschwungen: Catmull-Rom durch alle Punkte
  const r = [];
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i - 1] || p[i],
      b = p[i],
      c = p[i + 1],
      d = p[i + 2] || c;
    for (let j = 0; j < 12; j++) {
      const t = j / 12;
      r.push(
        [0, 1].map(
          n =>
            0.5 *
            (2 * b[n] +
              (c[n] - a[n]) * t +
              (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t +
              (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t ** 3)
        )
      );
    }
  }
  r.push(p.at(-1));
  return r;
}
export function laenge(e) {
  const p = dicht(e).map(lv);
  let s = 0;
  for (let i = 1; i < p.length; i++) s += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
  return s;
}
export const rund10 = m => (m < 50 ? Math.round(m) : Math.round(m / 10) * 10);
// 10 % Reserve: 15 m brauchen einen Schlauch, 19 m zwei, 95 m sechs (Vorgabe der Feuerwehr)
export const schlauchLaenge = () => +(zustand.einst.schlauch || 20);
export const schlaeuche = (m, s = schlauchLaenge()) => Math.max(1, Math.ceil((m * 1.1) / s - 1e-9));
export const anzahlText = n => (n === 1 ? '1 Schlauch' : n + ' Schläuche');
export const spur = e => e.pts.map(p => p.map(v => v.toFixed(6))).join(';');
export const vorz = n => (n > 0 ? '+' : n < 0 ? '−' : '±') + Math.abs(n);
// Ein eingezeichneter Hydrant entfällt, sobald der Arbeitsordner denselben liefert
export const doppelt = (e, b) =>
  e.typ === 'hydrant' && b.hydranten && hydranten.some(h => meter(h.p, [e.lon, e.lat]) < 8);

// Ein Element kann auf einem Blatt eine eigene Lage haben, z. B. auseinandergezogene Fahrzeuge auf der Übersicht
export const sicht = (e, b) => {
  const s = e.orte?.[b.id] ? { ...e, ...e.orte[b.id] } : e;
  if (!alsNummer(s) || !s.ziel) return s;
  const [lon, lat] = auf(nummernOrt(s, b), b.karte);
  return { ...s, lon, lat };
};
export const setzeOrt = (e, w) => Object.assign(e.orte?.[zustand.blatt.id] || e, w);

/* Texte mit Zeiger stehen als Nummer auf der Karte und ausgeschrieben in der Spalte links, ausser jemand will den Kasten.
   Ihr Kasten gibt die Richtung vor. Wie weit die Nummer vom Ziel weg ist (zl, in Punkten), bleibt bei jedem Massstab gleich. */
export const alsNummer = e => e.art === 'text' && (e.nummer ?? !!e.ziel);
export const NUMMER = 13, // Radius
  ZEIGER = 44;
const klemme = (v, a, b) => Math.max(a, Math.min(b, v));
export const aufsBlatt = ([x, y]) => x >= 0 && y >= 0 && x <= BW && y <= BH;
// Das kleinere Kartenfeld vor dem neuen Plankopf, um dieselbe Mitte
export const imAltenFeld = ([x, y]) => Math.abs(x - MX) <= 579 && Math.abs(y - MY) <= 347;
export const aufBlatt = (ll, k) => aufsBlatt(ab(ll, k));
function nummernOrt(e, b) {
  const z = ab(e.ziel, b.karte),
    p = ab([e.lon, e.lat], b.karte),
    r = NUMMER * b.gr * (e.gr || 1) + 3,
    innen = ([x, y]) => [klemme(x, r, BW - r), klemme(y, r, BH - r)];
  if (!aufsBlatt(z)) {
    // Das Ziel liegt neben dem Blatt: Die Nummer steht am Rand, in der Richtung des Ziels
    const q = innen(p),
      s = spitze(q, z),
      n = Math.hypot(s[0] - q[0], s[1] - q[1]) || 1,
      l = Math.min(n, ZEIGER * b.gr);
    return innen([s[0] + ((q[0] - s[0]) * l) / n, s[1] + ((q[1] - s[1]) * l) / n]);
  }
  const d = [p[0] - z[0], p[1] - z[1]],
    n = Math.hypot(...d),
    l = e.zl ?? ZEIGER * b.gr * (e.gr || 1);
  return innen(n < 1 ? [z[0] + l * 0.7, z[1] - l * 0.7] : [z[0] + (d[0] * l) / n, z[1] + (d[1] * l) / n]);
}
// Wo der Zeiger endet: am Ziel oder am Blattrand
export function spitze([x, y], z) {
  const dx = z[0] - x,
    dy = z[1] - y,
    t = Math.min(1, dx > 0 ? (BW - x) / dx : dx < 0 ? -x / dx : 1, dy > 0 ? (BH - y) / dy : dy < 0 ? -y / dy : 1);
  return [x + dx * t, y + dy * t];
}
// Nach dem Verschieben von Nummer oder Ziel: Der neue Abstand gilt
export function abstandMerken(e, b) {
  const s = { ...e, ...e.orte?.[b.id] };
  if (!alsNummer(s) || !s.ziel || !aufBlatt(s.ziel, b.karte)) return;
  const [p, z] = [ab([s.lon, s.lat], b.karte), ab(s.ziel, b.karte)];
  setzeOrt(e, { zl: Math.round(Math.hypot(p[0] - z[0], p[1] - z[1])) });
}
