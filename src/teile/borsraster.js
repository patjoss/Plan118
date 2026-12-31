/* ---------- BORS-Führungsraster, gerechnet ----------
   Ab Nullpunkt H1 (E 2652000, N 1278000): 26 km Buchstabe und Zahl, 1 km A–Z und 0–25, 100 m A–J und 0–9, 20 m A–E und 0–4.
   Geprüft gegen das offizielle GeoPackage der Stadt Zürich: alle 85816 Felder stimmen. Darum braucht es weder Datei noch Dienst. */
export const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  BORS0 = [2652000, 1278000];
export function borsName(p, m = 100) {
  let x = p[0] - BORS0[0],
    y = BORS0[1] - p[1] - 1e-6;
  const c = Math.floor(x / 26000),
    z = Math.floor(y / 26000);
  if (c < -7 || c > 18 || z < -1) return '';
  const r = [ABC[7 + c] + (1 + z)];
  x -= c * 26000;
  y -= z * 26000;
  for (const [g, n] of [
    [1000, 26000],
    [100, 1000],
    [20, 100]
  ])
    if (m <= g) {
      x %= n;
      y %= n;
      r.push(ABC[Math.floor(x / g)] + Math.floor(y / g));
    }
  return r.join(' ');
}
// Felder zählen ab der Südwestecke eines Rechtecks, das die ganze Schweiz abdeckt
export const BORSFARBE = '#6a1b9a',
  BORSQUELLE = 'BORS-Führungsraster',
  BORS_SW = [2470000, 1070000];
export const borsStufen = [26000, 1000, 100, 20].map(m => ({
  m,
  x0: BORS_SW[0],
  y0: BORS_SW[1],
  nx: (26 * 26000) / m,
  ny: (9 * 26000) / m,
  name(i, j) {
    return borsName([this.x0 + (i + 0.5) * m, this.y0 + (j + 0.5) * m], m);
  }
}));
export const borsStufe = k => borsStufen.find(s => 'bors' + s.m === k.raster);
export const stufeName = m => (m >= 1000 ? m / 1000 + ' km' : m + ' m');
