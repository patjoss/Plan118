/* Stellen {p: [x, y]} der Reihe nach: Was nah beieinander liegt, folgt aufeinander, ohne Sprünge quer über die Karte */
const weg = (a, b) => (a && b ? Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1]) : 0);
// Kurzer Weg durch alle Stellen: im Westen beginnen, immer zur nächsten, danach Umwege umdrehen, bis nichts mehr besser wird
export function rundgang(l) {
  const rest = [...l].sort((a, b) => a.p[0] - b.p[0] || a.p[1] - b.p[1]),
    r = rest.splice(0, 1);
  while (rest.length) {
    let n = 0;
    for (let i = 1; i < rest.length; i++) if (weg(r.at(-1), rest[i]) < weg(r.at(-1), rest[n])) n = i;
    r.push(...rest.splice(n, 1));
  }
  for (let besser = true, runde = 0; besser && runde < 50; runde++) {
    besser = false;
    for (let i = 0; i < r.length - 1; i++)
      for (let j = i + 1; j < r.length; j++) {
        const heute = weg(r[i - 1], r[i]) + weg(r[j], r[j + 1]),
          neu = weg(r[i - 1], r[j]) + weg(r[i], r[j + 1]);
        if (neu < heute - 0.01) {
          r.splice(i, j - i + 1, ...r.slice(i, j + 1).reverse());
          besser = true;
        }
      }
  }
  return r;
}
// Neue kommen dort dazu, wo der Umweg am kleinsten ist. Die übrige Reihenfolge bleibt.
export function einreihen(r, neue) {
  r = [...r];
  for (const v of neue) {
    let n = 0,
      um = Infinity;
    for (let i = 0; i <= r.length; i++) {
      const u = weg(r[i - 1], v) + weg(v, r[i]) - weg(r[i - 1], r[i]);
      if (u < um) [um, n] = [u, i];
    }
    r.splice(n, 0, v);
  }
  return r;
}
