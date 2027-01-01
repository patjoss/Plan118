/* ---------- Nummern auf einem Kartenblatt, immer als SVG ---------- */
import { sicher } from '../gemeinsam/druckblatt.js';

/* Nummer im Kreis mit Zeiger auf den Ort. w: Richtung in Grad, l: Länge */
export function zeiger(
  [x, y],
  { nr, farbe, schrift = '#16181d', w = 45, l = 70, r = 21, dunkel = false, id = '', an = false }
) {
  const a = (w * Math.PI) / 180,
    X = x + l * Math.cos(a),
    Y = y - l * Math.sin(a),
    b = r * 0.45,
    nx = Math.sin(a) * b,
    ny = Math.cos(a) * b,
    z = n => n.toFixed(1),
    gr = nr.length > 2 ? r * 0.78 : r * 1.1;
  return `<g class="zeiger${an ? ' an' : ''}"${id ? ` data-id="${sicher(id)}"` : ''}><path d="M${z(x)} ${z(y)}L${z(X + nx)} ${z(Y + ny)}L${z(X - nx)} ${z(Y - ny)}Z" fill="${dunkel ? '#111111' : farbe}" stroke="#111111" stroke-width="${z(r / 16)}"/><circle cx="${z(X)}" cy="${z(Y)}" r="${r}" fill="${farbe}" stroke="#16181d" stroke-width="${z(r / 12)}"/><text x="${z(X)}" y="${z(Y + gr * 0.36)}" text-anchor="middle" font-size="${z(gr)}" font-weight="700" fill="${schrift}">${sicher(nr)}</text></g>`;
}
// Richtung, in der die Nummer am wenigsten stört
export function richtungen(punkte, l) {
  const kreise = [];
  return punkte.map((p, i) => {
    let best = 45,
      wert = -Infinity;
    for (let w = 15; w < 375; w += 15) {
      const a = (w * Math.PI) / 180,
        q = [p[0] + l * Math.cos(a), p[1] - l * Math.sin(a)],
        d = (r, s) => Math.min(s, Math.hypot(q[0] - r[0], q[1] - r[1])),
        v =
          Math.min(...kreise.map(k => d(k, 150)), ...punkte.map((r, j) => (j === i ? 150 : d(r, 150))), 150) -
          Math.abs(((w + 120) % 360) - 180) * 0.05;
      if (v > wert) [wert, best] = [v, w];
    }
    const a = (best * Math.PI) / 180;
    kreise.push([p[0] + l * Math.cos(a), p[1] - l * Math.sin(a)]);
    return best;
  });
}
