/* Was auf die Übersichtskarte kommt: Auswahl nach Zeitraum und Themen, Ausschnitt und Massstab */
export const MASSSTAEBE = [2500, 5000, 7500, 10000, 15000, 20000, 25000, 50000, 100000];
const punkteVon = f => f.g || [f.p];

// von und bis sind Tage, beide zählen ganz dazu
export const imZeitraum = (d, von, bis) =>
  !!d.ab && !!d.bis && (!von || d.bis >= von + 'T00:00') && (!bis || d.ab <= bis + 'T23:59');
const istEntwurf = d => !d.veroeffentlicht;
/* Ergebnis: im Zeitraum gültige Informationen, die älteste zuerst. alle: ohne Rücksicht auf die Themen, für die Zahlen dahinter.
   w: {von, bis, entwurf, arten: {sperrung: true, …}, durchfahrt: {zu: true, …}, ohne: Set der abgewählten} */
export function auswahl(infos, w) {
  const alle = infos
      .filter(d => imZeitraum(d, w.von, w.bis))
      .sort((a, b) => a.ab.localeCompare(b.ab) || (a.nr || '').localeCompare(b.nr || '')),
    zaehlt = alle.filter(d => w.entwurf || !istEntwurf(d)),
    passend = zaehlt.filter(d => w.arten[d.art] && w.durchfahrt[d.durchfahrt]);
  return {
    alle,
    zaehlt,
    entwuerfe: alle.filter(istEntwurf).length,
    passend,
    gezeigt: passend.filter(d => !w.ohne.has(d.id))
  };
}
// zeigen: {zufahrt, umleitung, zeichen}. Was gesperrt ist, steht immer auf der Karte.
export const sichtbar = (formen, zeigen) => formen.filter(f => zeigen[f.typ === 'text' ? 'zeichen' : f.typ] !== false);

// Wohin die Nummer zeigt: Mitte der Sperrung, sonst der erste Punkt
export function ankerpunkt(formen) {
  const f = ['strecke', 'einbahn', 'flaeche'].map(t => formen.find(f => f.typ === t)).find(Boolean);
  if (!f) return formen.length ? punkteVon(formen[0])[0] : null;
  const g = f.g,
    lang = g.slice(1).map((p, i) => Math.hypot(p[0] - g[i][0], p[1] - g[i][1]));
  if (f.typ === 'flaeche') return [0, 1].map(k => g.reduce((s, p) => s + p[k], 0) / g.length);
  let rest = lang.reduce((s, l) => s + l, 0) / 2;
  for (const [i, l] of lang.entries()) {
    if (rest <= l) return [0, 1].map(k => g[i][k] + ((g[i + 1][k] - g[i][k]) * rest) / (l || 1));
    rest -= l;
  }
  return g.at(-1);
}
/* Mitte und Massstab, damit alles im freien Teil des Blatts liegt. frei: [x0, y0, x1, y1] in Punkten, pmm: Punkte pro Millimeter */
export function einpassen(formen, { w, h, frei, pmm, mst: fest }) {
  const p = formen.flatMap(punkteVon);
  if (!p.length) return null;
  const x = p.map(q => q[0]),
    y = p.map(q => q[1]),
    [x0, x1, y0, y1] = [Math.min(...x), Math.max(...x), Math.min(...y), Math.max(...y)],
    noetig = Math.max((x1 - x0) / (frei[2] - frei[0]), (y1 - y0) / (frei[3] - frei[1])) * 1000 * pmm,
    mst = fest || MASSSTAEBE.find(m => m >= Math.max(noetig, 5000)) || MASSSTAEBE.at(-1),
    mpp = mst / 1000 / pmm;
  return {
    mst,
    m: [
      (x0 + x1) / 2 - ((frei[0] + frei[2]) / 2 - w / 2) * mpp,
      (y0 + y1) / 2 + ((frei[1] + frei[3]) / 2 - h / 2) * mpp
    ]
  };
}
