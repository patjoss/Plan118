/* GeoJSON: beim ersten Gebrauch nach LV95 rechnen und behalten */
import { grundfarbe } from './normfarben.js';
import { sqlLaden } from '../sql.js';
import { EB_WELT, ebHole } from './dienste.js';
import { EB } from './anschluss.js';
import { ebDatei } from './grund.js';

export const ebGeo = new Map();
function ebPunkt([a, b]) {
  if (a > 2e6 && b > 1e6 && b < 2e6) return [a, b];
  if (b > 2e6 && a > 1e6 && a < 2e6) return [b, a];
  if (a > 48e4 && a < 84e4 && b > 7e4 && b < 3e5) return proj4('EPSG:21781', 'EPSG:2056', [a, b]);
  if (Math.abs(a) <= 180 && Math.abs(b) <= 90)
    return proj4('EPSG:4326', 'EPSG:2056', a > 40 && b < 12 ? [b, a] : [a, b]);
  if (Math.abs(a) <= EB_WELT && Math.abs(b) <= EB_WELT) return proj4('EPSG:3857', 'EPSG:2056', [a, b]);
  throw new Error('Die Koordinaten in der GeoJSON-Datei sind nicht lesbar.');
}
export function ebGeoLesen(text) {
  let j;
  try {
    j = JSON.parse(text);
  } catch {
    throw new Error('Das ist keine lesbare GeoJSON-Datei.');
  }
  const l = [],
    tief = (c, n) => (n ? c.map(k => tief(k, n - 1)) : ebPunkt(c));
  const geo = (g, w) => {
    if (!g) return;
    if (g.type === 'GeometryCollection') return g.geometries.forEach(q => geo(q, w));
    const a = {
      Point: ['p', c => [c], 1],
      MultiPoint: ['p', c => c, 1],
      LineString: ['l', c => [c], 2],
      MultiLineString: ['l', c => c, 2],
      Polygon: ['f', c => [c], 3],
      MultiPolygon: ['f', c => c, 3]
    }[g.type];
    if (!a) return;
    for (const t of a[1](g.coordinates)) {
      if (!t.length) continue;
      const c = tief(t, a[2] - 1),
        p = a[0] === 'p' ? [c] : a[0] === 'l' ? c : c.flat();
      let b = [Infinity, Infinity, -Infinity, -Infinity];
      for (const q of p) b = [Math.min(b[0], q[0]), Math.min(b[1], q[1]), Math.max(b[2], q[0]), Math.max(b[3], q[1])];
      l.push({ t: a[0], c, b, w: w || {} });
    }
  };
  for (const f of j.type === 'FeatureCollection' ? j.features || [] : [j])
    f.type === 'Feature' ? geo(f.geometry, f.properties) : geo(f, {});
  if (!l.length) throw new Error('In der GeoJSON-Datei sind keine Punkte, Linien oder Flächen.');
  return l;
}
export async function ebGeoHolen(d, signal) {
  if (!ebGeo.has(d.id)) {
    const t = d.datei || d.art === 'wfs' ? await EB.lies(ebDatei(d)) : await (await ebHole(d, d.url, signal)).text();
    if (t == null) throw new Error(`Die Datei ${ebDatei(d)} fehlt im Arbeitsordner.`);
    ebGeo.set(d.id, ebGeoLesen(t));
  }
  return ebGeo.get(d.id);
}
// s: Strichgrösse, damit Linien im Druck und am Bildschirm gleich wirken
export async function ebGeoMalen(d, x, g, P, s, signal) {
  const l = (await ebGeoHolen(d, signal)).filter(
      o => o.b[0] <= g[2] && o.b[2] >= g[0] && o.b[1] <= g[3] && o.b[3] >= g[1]
    ),
    grund = grundfarbe(d),
    f = o => d.farben?.[String(o.w[d.farbfeld] ?? '').trim()] || grund,
    gr = d.groesse || 1,
    pfad = c => c.forEach((p, i) => (i ? x.lineTo(...P(p)) : x.moveTo(...P(p))));
  x.save();
  x.lineJoin = x.lineCap = 'round';
  x.lineWidth = 2.2 * s * gr;
  for (const o of l.filter(o => o.t === 'f')) {
    x.fillStyle = x.strokeStyle = f(o);
    x.beginPath();
    for (const r of o.c) {
      pfad(r);
      x.closePath();
    }
    x.globalAlpha = 0.3;
    x.fill('evenodd');
    x.globalAlpha = 1;
    x.stroke();
  }
  for (const o of l.filter(o => o.t === 'l')) {
    x.strokeStyle = f(o);
    x.beginPath();
    pfad(o.c);
    x.stroke();
  }
  x.lineWidth = 1 * s * gr;
  x.strokeStyle = '#fff';
  for (const o of l.filter(o => o.t === 'p')) {
    x.fillStyle = f(o);
    x.beginPath();
    x.arc(...P(o.c), 3.6 * s * gr, 0, 7);
    x.fill();
    x.stroke();
  }
  // Beschriftung: Punkte zuerst, was sich überdecken würde, fällt weg
  if (d.textfeld) {
    const px = 9 * s * Math.max(0.8, Math.min(1.5, gr)),
      da = [];
    x.font = `bold ${px}px Arial,Helvetica,sans-serif`;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.lineWidth = 2.6 * s;
    x.strokeStyle = '#fff';
    for (const o of [...l].sort((a, b) => 'plf'.indexOf(a.t) - 'plf'.indexOf(b.t))) {
      const t = String(o.w[d.textfeld] ?? '').trim();
      if (!t) continue;
      let p;
      if (o.t === 'p') {
        p = P(o.c);
        p = [p[0], p[1] - 3.6 * s * gr - px * 0.7];
      } else if (o.t === 'l') {
        const i = Math.max(1, o.c.length >> 1),
          a = P(o.c[i - 1]),
          b = P(o.c[i]);
        p = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      } else p = P([(o.b[0] + o.b[2]) / 2, (o.b[1] + o.b[3]) / 2]);
      const w = x.measureText(t).width / 2,
        k = [p[0] - w, p[1] - px / 2, p[0] + w, p[1] + px / 2];
      if (da.some(q => q[0] < k[2] && q[2] > k[0] && q[1] < k[3] && q[3] > k[1])) continue;
      da.push(k);
      x.strokeText(t, ...p);
      x.fillStyle = f(o);
      x.fillText(t, ...p);
    }
  }
  x.restore();
}

/* WFS, GeoPackage und GML nach GeoJSON */
export const ebGebiet = () => {
  const g = EB.gebiet();
  if (!g) throw new Error('Bitte zuerst in den Einstellungen die Ortschaften eintragen.');
  return g;
};
// Kreisbogen durch drei Punkte als Linienzug. Kanalisationsdaten enthalten oft Bögen.
function ebBogen(a, b, c) {
  const q = p => (p[0] - a[0]) ** 2 + (p[1] - a[1]) ** 2;
  if (Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) < 1e-9 * (q(c) || 1)) return [a, b, c];
  const B = q(b),
    C = q(c),
    u = b[0] - a[0],
    v = b[1] - a[1],
    w = c[0] - a[0],
    z = c[1] - a[1],
    D = 2 * (u * z - v * w),
    X = a[0] + (z * B - v * C) / D,
    Y = a[1] + (u * C - w * B) / D,
    R = Math.hypot(a[0] - X, a[1] - Y),
    t = p => Math.atan2(p[1] - Y, p[0] - X),
    V = 2 * Math.PI,
    m = k => ((k % V) + V) % V,
    s = t(a);
  let e = m(t(c) - s);
  if (m(t(b) - s) > e) e -= V;
  const n = Math.max(2, Math.ceil(Math.abs(e) / 0.17));
  return [
    a,
    ...Array.from({ length: n - 1 }, (_, i) => [
      X + R * Math.cos(s + (e * (i + 1)) / n),
      Y + R * Math.sin(s + (e * (i + 1)) / n)
    ]),
    c
  ];
}
const ebBoegen = g => {
  const r = [g[0]];
  for (let i = 0; i + 2 < g.length; i += 2) r.push(...ebBogen(g[i], g[i + 1], g[i + 2]).slice(1));
  return r;
};
function ebWkb(v, o) {
  const lies = () => {
    const le = v.getUint8(o) === 1;
    const t = v.getUint32(o + 1, le);
    o += 5;
    if (t & 0x20000000) o += 4;
    const z =
        (t & 0x80000000 || (t % 0x10000000 >= 1000 && t % 0x10000000 < 2000) || t % 0x10000000 >= 3000 ? 1 : 0) +
        (t & 0x40000000 || t % 0x10000000 >= 2000 ? 1 : 0),
      a = (t & 0xfffffff) % 1000,
      zahl = () => {
        const n = v.getUint32(o, le);
        o += 4;
        return n;
      },
      pt = () => {
        const p = [v.getFloat64(o, le), v.getFloat64(o + 8, le)];
        o += 8 * (2 + z);
        return p;
      },
      pts = () => Array.from({ length: zahl() }, pt),
      teile = () => Array.from({ length: zahl() }, lies);
    if (a === 1) {
      const p = pt();
      return isNaN(p[0]) ? null : { type: 'Point', coordinates: p };
    }
    if (a === 2) return { type: 'LineString', coordinates: pts() };
    if (a === 8) return { type: 'LineString', coordinates: ebBoegen(pts()) };
    if (a === 3 || a === 17) return { type: 'Polygon', coordinates: Array.from({ length: zahl() }, pts) };
    if (a === 9)
      return {
        type: 'LineString',
        coordinates: teile().flatMap((g, i) => (i ? g.coordinates.slice(1) : g.coordinates))
      };
    if (a === 10) return { type: 'Polygon', coordinates: teile().map(g => g.coordinates) };
    if ([4, 5, 6, 7, 11, 12, 15, 16].includes(a))
      return { type: 'GeometryCollection', geometries: teile().filter(Boolean) };
    throw new Error('Diese Datei enthält eine Geometrieart, die das Tool nicht lesen kann.');
  };
  return lies();
}
async function ebGpkg(bytes) {
  const db = new (await sqlLaden()).Database(bytes),
    q = n => '"' + n.replaceAll('"', '""') + '"',
    r = [],
    fremd = [];
  try {
    let t;
    try {
      t =
        db.exec(
          'SELECT g.table_name,g.column_name,s.organization_coordsys_id FROM gpkg_geometry_columns g LEFT JOIN gpkg_spatial_ref_sys s ON s.srs_id=g.srs_id'
        )[0]?.values || [];
    } catch {
      throw new Error('Diese Datei ist kein lesbares GeoPackage.');
    }
    for (const [tab, geom, srs] of t) {
      if (srs > 0 && ![2056, 21781, 4326, 3857].includes(+srs)) {
        fremd.push(`${tab} (EPSG:${srs})`);
        continue;
      }
      const s = db.prepare(`SELECT * FROM ${q(tab)}`),
        l = [];
      try {
        while (s.step()) {
          const w = s.getAsObject(),
            b = w[geom];
          delete w[geom];
          if (!b || b[0] !== 0x47 || b[3] & 16) continue;
          const g = ebWkb(
            new DataView(b.buffer, b.byteOffset, b.byteLength),
            8 + ([0, 32, 48, 48, 64][(b[3] >> 1) & 7] || 0)
          );
          if (g) l.push({ type: 'Feature', properties: w, geometry: g });
        }
      } finally {
        s.free();
      }
      if (l.length) r.push({ name: tab, features: l });
    }
  } finally {
    db.close();
  }
  if (!r.length)
    throw new Error(
      fremd.length
        ? `Bitte in LV95 (EPSG:2056) exportieren: ${fremd.join(', ')}.`
        : 'In diesem GeoPackage sind keine Punkte, Linien oder Flächen.'
    );
  if (fremd.length) r.fremd = fremd;
  return r;
}
function ebGml(text) {
  const x = new DOMParser().parseFromString(text, 'text/xml'),
    alle = (k, n) => [...k.getElementsByTagNameNS('*', n)],
    in_ = (k, bis, ...n) => {
      for (let p = k.parentNode; p && p !== bis; p = p.parentNode) if (n.includes(p.localName)) return true;
      return false;
    };
  if (x.querySelector('parsererror')) throw new Error('Diese Antwort oder Datei ist nicht lesbar.');
  const f = alle(x, 'ExceptionText')[0] || alle(x, 'ServiceException')[0];
  if (f) throw new Error('Der Dienst meldet: ' + f.textContent.trim().slice(0, 160));
  const zahlen = k => {
    const z = [];
    for (const e of k.getElementsByTagName('*')) {
      if (e.localName === 'pos' || e.localName === 'posList') {
        const n = e.textContent.trim().split(/\s+/).map(Number);
        let d = e.localName === 'pos' ? n.length : 0;
        for (let p = e; !d && p?.getAttribute; p = p.parentNode) d = +p.getAttribute('srsDimension') || 0;
        d ||= 2;
        for (let i = 0; i + 1 < n.length; i += d) z.push([n[i], n[i + 1]]);
      } else if (e.localName === 'coordinates')
        for (const p of e.textContent.trim().split(/\s+/)) {
          const n = p.split(',').map(Number);
          z.push([n[0], n[1]]);
        }
    }
    return z;
  };
  const zug = k => {
    const t = [...k.getElementsByTagName('*')].filter(e =>
      /^(LineStringSegment|ArcString|Arc|LineString)$/.test(e.localName)
    );
    if (!t.length) return zahlen(k);
    return t.flatMap((e, i) => {
      const z = zahlen(e),
        b = /^Arc/.test(e.localName) ? ebBoegen(z) : z;
      return i ? b.slice(1) : b;
    });
  };
  const l = [];
  for (const m of [...alle(x, 'member'), ...alle(x, 'featureMember'), ...alle(x, 'featureMembers')])
    for (const o of m.children) {
      const w = {},
        g = [];
      for (const k of o.children) if (!k.children.length && k.textContent.trim()) w[k.localName] = k.textContent.trim();
      for (const k of [...alle(o, 'Polygon'), ...alle(o, 'PolygonPatch')])
        g.push({
          type: 'Polygon',
          coordinates: [...k.children]
            .filter(r => /^(exterior|interior|outerBoundaryIs|innerBoundaryIs)$/.test(r.localName))
            .map(zug)
        });
      const fl = ['Polygon', 'PolygonPatch', 'boundedBy'];
      for (const k of [...alle(o, 'LineString'), ...alle(o, 'Curve')])
        if (!in_(k, o, ...fl, 'Curve'))
          g.push({ type: 'LineString', coordinates: k.localName === 'Curve' ? zug(k) : zahlen(k) });
      for (const k of alle(o, 'Point')) if (!in_(k, o, ...fl)) g.push({ type: 'Point', coordinates: zahlen(k)[0] });
      if (g.length)
        l.push({
          type: 'Feature',
          properties: w,
          geometry: g.length > 1 ? { type: 'GeometryCollection', geometries: g } : g[0]
        });
    }
  return l;
}
export const ebFeatures = t => {
  if (!/^\s*[{[]/.test(t)) return ebGml(t);
  let j;
  try {
    j = JSON.parse(t);
  } catch {
    throw new Error('Diese Antwort oder Datei ist nicht lesbar.');
  }
  return j.type === 'FeatureCollection'
    ? j.features || []
    : [j.type === 'Feature' ? j : { type: 'Feature', properties: {}, geometry: j }];
};
export async function ebDateiLesen(datei) {
  const b = new Uint8Array(await datei.arrayBuffer());
  if (b[0] === 0x50 && b[1] === 0x4b)
    throw new Error('Diese ZIP-Datei bitte zuerst entpacken und die Datei darin wählen.');
  if (new TextDecoder().decode(b.subarray(0, 13)) === 'SQLite format') return ebGpkg(b);
  return [{ name: datei.name, features: ebFeatures(new TextDecoder().decode(b)) }];
}
// Ablage: LV95 auf den Zentimeter, nur kurze Merkmale
export function ebAblage(tabellen) {
  const tief = c => (typeof c[0] === 'number' ? ebPunkt(c).map(v => Math.round(v * 100) / 100) : c.map(tief)),
    geo = g =>
      g.type === 'GeometryCollection'
        ? { type: g.type, geometries: g.geometries.map(geo) }
        : { type: g.type, coordinates: tief(g.coordinates) };
  const l = tabellen.flatMap(t =>
    t.features
      .filter(f => f.geometry)
      .map(f => ({
        type: 'Feature',
        properties: {
          ...(tabellen.length > 1 ? { Ebene: t.name } : {}),
          ...Object.fromEntries(
            Object.entries(f.properties || {}).filter(
              ([, v]) => v != null && v !== '' && typeof v !== 'object' && String(v).length <= 60
            )
          )
        },
        geometry: geo(f.geometry)
      }))
  );
  if (!l.length) throw new Error('Keine Punkte, Linien oder Flächen gefunden.');
  return JSON.stringify({
    type: 'FeatureCollection',
    crs: { type: 'name', properties: { name: 'urn:ogc:def:crs:EPSG::2056' } },
    features: l
  });
}
