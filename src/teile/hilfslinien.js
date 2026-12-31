/* Einrasten an Kanten und Mitten der anderen Zeichen.
   h und andere: Rechtecke {l, r, o, u}. d: Verschiebung [x, y]. S: Massstab der Ansicht. */
export function ausrichten(h, d, andere, S) {
  const verschiebung = [...d],
    linien = [];
  for (const [i, a, b, q, s] of [
    [0, 'l', 'r', 'o', 'u'],
    [1, 'o', 'u', 'l', 'r']
  ]) {
    let best = 5 / S,
      wert = null;
    for (const o of andere)
      for (const x of [o[a], (o[a] + o[b]) / 2, o[b]])
        for (const y of [h[a], (h[a] + h[b]) / 2, h[b]]) {
          const n = x - (y + d[i]);
          if (Math.abs(n) < best) {
            best = Math.abs(n);
            wert = { n, x, o };
          }
        }
    if (!wert) continue;
    verschiebung[i] = d[i] + wert.n;
    const j = 1 - i,
      von = Math.min(wert.o[q], h[q] + d[j]) - 6 / S,
      bis = Math.max(wert.o[s], h[s] + d[j]) + 6 / S,
      punkt = k => (i ? [k, wert.x] : [wert.x, k]);
    linien.push([punkt(von), punkt(bis)]);
  }
  return { verschiebung, linien };
}
