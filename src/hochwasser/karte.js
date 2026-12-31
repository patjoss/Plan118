/* Karte einer Gemeinde: auspacken und zeichnen. Dieselben Schichten gibt es für den Bildschirm (Leinwand) und für den Druck (SVG).
   Eine Sicht V ist {m: Mitte in LV95, mpp: Meter pro Punkt, w, h}. */
import { ausschnitt, punktIn } from '../teile/kartenblatt.js';
import { entpacken, her, inFlaeche, raster, schneidet, tiefsteUm } from './geo.js';
import { EHQ_FARBE, EREIGNISSE, STUFEN } from './stufen.js';

export async function auspacken(blob) {
  const k = await new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).json();
  if (k.v !== 1)
    throw new Error('Diese Karte stammt aus einer neueren Version von Plan118. Bitte Plan118 aktualisieren.');
  k.R = raster(k.g);
  const rand = k.grenze.map(r => r.map(her(k.g)));
  k.pfeile = k.pfeile.filter(p => inFlaeche(p, rand)); // nur in der eigenen Gemeinde
  // Das Raster ist gross und wird nur gebraucht, wenn jemand etwas auf die Karte setzt
  k.tiefeAn = p => {
    k.tiefen ??= Object.fromEntries(Object.entries(k.raster).map(([q, l]) => [q, entpacken(l, k.R.w * k.R.h)]));
    return Object.fromEntries(Object.keys(EREIGNISSE).map(q => [q, tiefsteUm(k.R, k.tiefen[q], p, 10)]));
  };
  k.regenAn = p => {
    k.regenWerte ??= k.regen && entpacken(k.regen, k.R.w * k.R.h);
    return k.regenWerte ? tiefsteUm(k.R, k.regenWerte, p, 8) : 0;
  };
  const H = her(k.g);
  k.eingedolt = (k.eingedolt || []).map(l => l.map(H));
  k.strassen = k.strassen.map(([name, l]) => ({ name, l: l.map(H) }));
  k.baeche = k.baeche.map(([name, l]) => ({ name, l: l.map(H) }));
  k.rand = [[k.g, k.grenze.map(r => 'M' + r.map(p => p.join(' ')).join('L') + 'Z').join('')]];
  return k;
}
export const GRENZE = '#2e6b2c',
  WASSER = '#3d89bb',
  EINGEDOLT = '#f01818';

// Schichten von unten nach oben. Breiten in Punkten, «mitWachsen» heisst: in Metern
function schichten(k, { tiefe, routen = [], grenze = true, strich = 1 }) {
  const E = k.ebenen,
    // Karten vor 0.20.0 haben jenseits der Kantonsgrenze nichts
    F = k.fern || { wasser: [], bahn: [], wege: [] },
    l = [
      { t: F.wasser, f: WASSER },
      { t: F.bahn, s: '#d5d5d5', m: 3 },
      ...F.wege.map(([m, t]) => ({ t, s: '#b9b9b9', m, plus: 2.2 })),
      ...F.wege.map(([m, t]) => ({ t, s: '#ffffff', m })),
      { t: E.bahn, f: '#f1f1f1', s: '#c9c9c9', b: 0.8 },
      { t: E.strasse, f: '#ffffff' },
      { t: E.ehq, f: EHQ_FARBE, s: EHQ_FARBE, m: 0.9 }
    ];
  if (tiefe) k.tief[tiefe].forEach((t, i) => l.push({ t, f: STUFEN[i + 1][1], s: STUFEN[i + 1][1], m: 0.9 }));
  l.push(
    { t: E.strasse, s: '#b9b9b9', b: 1.1 },
    { t: E.haus, f: '#b0b0b0' },
    { t: E.wasser, f: WASSER },
    { t: E.offen, s: WASSER, b: 3.2 },
    { t: E.eingedolt, s: EINGEDOLT, b: 2.8, d: [8, 5] }
  );
  if (grenze) l.push({ t: k.rand, s: GRENZE, b: 5 });
  const w = new Set(routen),
    r = k.strassen.filter(s => w.has(s.name));
  if (r.length) l.push({ linien: r.map(s => s.l), s: '#111111', b: 3 });
  return l.map(x => ({ ...x, b: (x.b || 0) * strich, plus: (x.plus || 0) * strich, d: x.d?.map(n => n * strich) }));
}
// Striche werden dünner, wenn man weit weg ist
export const strichBei = mpp => Math.max(0.3, Math.min(1.6, 1 / mpp));

export function malen(x, k, V, was) {
  const B = ausschnitt(V),
    P = punktIn(V),
    [ox, oy] = P([k.g[0], k.g[3]]),
    f = 0.1 / V.mpp,
    basis = x.getTransform();
  x.lineJoin = 'round';
  for (const s of schichten(k, { ...was, strich: strichBei(V.mpp) })) {
    x.fillStyle = s.f;
    x.strokeStyle = s.s;
    if (s.linien) {
      x.lineWidth = s.b;
      x.setLineDash([]);
      x.beginPath();
      for (const l of s.linien) l.forEach((p, i) => (i ? x.lineTo(...P(p)) : x.moveTo(...P(p))));
      x.stroke();
      continue;
    }
    x.translate(ox, oy);
    x.scale(f, f);
    x.lineWidth = (Math.max(s.b, (s.m || 0) / V.mpp) + s.plus) / f;
    x.setLineDash((s.d || []).map(n => n / f));
    for (const t of s.t) {
      if (!schneidet(t[0], B)) continue;
      const weg = (t[2] ??= new Path2D(t[1]));
      if (s.f) x.fill(weg, 'evenodd');
      if (s.s) x.stroke(weg);
    }
    x.setTransform(basis);
  }
  x.setLineDash([]);
}
export function alsSvg(k, V, was) {
  const B = ausschnitt(V),
    P = punktIn(V),
    [ox, oy] = P([k.g[0], k.g[3]]),
    f = 0.1 / V.mpp,
    z = n => +n.toFixed(2);
  let t = '';
  for (const s of schichten(k, was)) {
    const d = s.linien
        ? s.linien.map(l => 'M' + l.map(p => P(p).map(z).join(' ')).join('L')).join('')
        : s.t
            .filter(t => schneidet(t[0], B))
            .map(t => t[1])
            .join(''),
      m = s.linien ? 1 : f;
    if (!d) continue;
    t +=
      `<path${s.linien ? '' : ` transform="translate(${z(ox)} ${z(oy)}) scale(${f})"`} fill="${s.f || 'none'}" fill-rule="evenodd"` +
      (s.s
        ? ` stroke="${s.s}" stroke-width="${z((Math.max(s.b, (s.m || 0) / V.mpp) + s.plus) / m)}" stroke-linejoin="round"${s.d ? ` stroke-dasharray="${s.d.map(n => z(n / m)).join(' ')}"` : ''}`
        : '') +
      ` d="${d}"/>`;
  }
  return t;
}

/* ---------- Namen und Pfeile, immer als SVG ---------- */
export const sicher = t => String(t ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
export const pfeile = (k, V, gr = 1.15) => {
  const P = punktIn(V),
    B = ausschnitt(V);
  return k.pfeile
    .filter(([x, y]) => x > B[0] && x < B[2] && y > B[1] && y < B[3])
    .map(([x, y, w]) => {
      const [a, b] = P([x, y]);
      return `<path transform="translate(${a.toFixed(1)} ${b.toFixed(1)}) rotate(${-w}) scale(${gr})" d="M-9 -1.6H2V-5L9 0L2 5V1.6H-9Z" fill="#1c2f9c"/>`;
    })
    .join('');
};
/* Schreibt Namen gerade auf das passendste Stück ihrer Linie. belegt: Kästen, auf denen schon etwas steht */
export function namen(linien, V, { gr, farbe = '#16181d', weit = 420, hoch = 0, belegt = [] }) {
  const P = punktIn(V),
    da = [];
  let t = '';
  for (const { name, l } of linien) {
    const breit = name.length * gr * 0.52,
      q = l.map(P);
    let best = null;
    for (let i = 0; i < q.length; i++) {
      // Bis zum Punkt, der weit genug weg ist
      let j = i + 1,
        weg = 0;
      for (; j < q.length; j++) {
        weg += Math.hypot(q[j][0] - q[j - 1][0], q[j][1] - q[j - 1][1]);
        if (weg >= breit) break;
      }
      if (j >= q.length) break;
      const a = q[i],
        b = q[j],
        n = Math.hypot(b[0] - a[0], b[1] - a[1]),
        gerade = n / weg,
        m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      if (gerade < 0.94 || m[0] < breit / 2 || m[1] < gr || m[0] > V.w - breit / 2 || m[1] > V.h - gr) continue;
      if (!best || gerade > best.gerade)
        best = { gerade, m, w: (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI };
    }
    if (!best) continue;
    const [x, y] = best.m,
      w = best.w > 90 ? best.w - 180 : best.w < -90 ? best.w + 180 : best.w,
      c = Math.abs(Math.cos((w * Math.PI) / 180)),
      s = Math.abs(Math.sin((w * Math.PI) / 180)),
      k = [(breit * c + gr * s) / 2, (breit * s + gr * c) / 2],
      kasten = [x - k[0], y - k[1], x + k[0], y + k[1]];
    if (da.some(e => e.name === name && Math.hypot(e.x - x, e.y - y) < weit) || belegt.some(b => schneidet(b, kasten)))
      continue;
    belegt.push(kasten);
    da.push({ name, x, y });
    t += `<text transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${w.toFixed(1)})" y="${(gr * 0.34 - hoch).toFixed(1)}" text-anchor="middle" font-size="${gr}" class="hof" fill="${farbe}">${sicher(name)}</text>`;
  }
  return t;
}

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
