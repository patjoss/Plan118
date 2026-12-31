import { nutzungsfarbe, uebrigeFarbe } from './normfarben.js';

export const ebFelder = l => [...new Set(l.flatMap(o => Object.keys(o.w)))].filter(k => k !== 'fid'),
  ebWerte = (l, k) => {
    const m = new Map();
    for (const o of l) {
      const v = String(o.w[k] ?? '').trim();
      if (v) m.set(v, (m.get(v) || 0) + 1);
    }
    return [...m].sort((a, b) => b[1] - a[1]).map(a => a[0]);
  };
// Reihe für Werte ohne Vorgabe
const EB_REIHE = [
  '#7b1fa2',
  '#d32f2f',
  '#1565c0',
  '#2e7d32',
  '#ef6c00',
  '#00838f',
  '#6d4c41',
  '#c2185b',
  '#558b2f',
  '#455a64'
];
export function ebStilRaten(e, l) {
  const k = ebFelder(l);
  if (!k.includes(e.farbfeld)) {
    const a = k
      .map(n => [n, ebWerte(l, n)])
      .filter(([, w]) => w.length > 1 && w.length <= 20)
      .map(([n, w]) => [n, w.filter(nutzungsfarbe).length])
      .filter(a => a[1] > 1)
      .sort((a, b) => b[1] - a[1])[0];
    ebFaerben(e, l, a?.[0] || '');
  } else ebFaerben(e, l, e.farbfeld, e.farben);
  if (e.textfeld && !k.includes(e.textfeld)) delete e.textfeld;
}
export function ebFaerben(e, l, feld, alt = {}) {
  if (!feld) {
    delete e.farbfeld;
    delete e.farben;
    return;
  }
  const w = ebWerte(l, feld).slice(0, 20),
    aw = w.some(nutzungsfarbe);
  e.farbfeld = feld;
  e.farben = Object.fromEntries(
    w.map((v, i) => [v, alt[v] || (aw ? nutzungsfarbe(v) || uebrigeFarbe : EB_REIHE[i % EB_REIHE.length])])
  );
}
