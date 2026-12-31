import { neueId } from './grund.js';
/* ---------- Strassen aus QGIS einlesen: GeoPackage oder GeoJSON mit einem Feld für die Befahrbarkeit ---------- */
import { laenge, lv, rund, stueck } from './geo.js';
import { KLASSEN, KL_IDS } from './kategorien.js';
import { da, gedeckt, gitterBauen, stempel, wegeGeaendert } from './wege.js';
import { zustand } from './zustand.js';
import { sqlLaden } from '../teile/sql.js';

function wkbLinien(v, o) {
  const r = [],
    les = o => {
      const le = v.getUint8(o) === 1;
      let t = v.getUint32(o + 1, le);
      o += 5;
      if (t & 0x20000000) {
        t &= ~0x20000000;
        o += 4;
      }
      const z =
          (t & 0x80000000 || (t >= 1000 && t < 2000) || t >= 3000 ? 1 : 0) + (t & 0x40000000 || t >= 2000 ? 1 : 0),
        a = (t & 0xfffffff) % 1000,
        n = v.getUint32(o, le);
      o += 4;
      if (a === 2) {
        const g = [];
        for (let i = 0; i < n; i++) {
          g.push([v.getFloat64(o, le), v.getFloat64(o + 8, le)]);
          o += 8 * (2 + z);
        }
        r.push(g);
      } else if (a === 5 || a === 7) for (let i = 0; i < n; i++) o = les(o);
      else throw new Error('Die Ebene enthält keine Linien.');
      return o;
    };
  les(o);
  return r;
}
const umrechnen = srs =>
  srs === 2056 ? p => p : srs === 4326 ? lv : srs === 21781 ? p => proj4('EPSG:21781', 'EPSG:2056', p) : null;
export async function qgisLesen(datei) {
  const n = datei.name.toLowerCase();
  if (/\.(qgz|qgs)$/.test(n))
    throw new Error(
      'Das QGIS-Projekt enthält nur Verweise. Bitte die Datei mit den Strassen wählen (.gpkg) oder die Ebene in QGIS als GeoPackage exportieren.'
    );
  if (/\.(shp|dbf|zip)$/.test(n))
    throw new Error('Shapefile bitte in QGIS als GeoPackage exportieren: Ebene, Export, Objekte speichern als.');
  let l = [];
  if (/json$/.test(n)) {
    const j = JSON.parse(await datei.text()),
      code = +(j.crs?.properties?.name?.match(/(\d+)$/)?.[1] || 4326),
      u = umrechnen(code === 84 ? 4326 : code);
    if (!u) throw new Error('Bitte in LV95 (EPSG:2056) exportieren.');
    l = [
      {
        name: datei.name,
        zeilen: (j.features || [])
          .filter(f => /LineString/.test(f.geometry?.type))
          .map(f => ({
            w: f.properties,
            g: (f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.coordinates).map(g =>
              g.map(p => u([p[0], p[1]]))
            )
          }))
      }
    ];
  } else {
    const db = new (await sqlLaden()).Database(new Uint8Array(await datei.arrayBuffer())),
      q = n => '"' + n.replaceAll('"', '""') + '"';
    try {
      let t;
      try {
        t = db.exec('SELECT table_name,column_name,srs_id FROM gpkg_geometry_columns')[0]?.values || [];
      } catch {
        throw new Error('Diese Datei ist kein lesbares GeoPackage.');
      }
      for (const [tab, geom, srs] of t) {
        const u = umrechnen(+srs);
        if (!u) continue;
        const s = db.prepare(`SELECT * FROM ${q(tab)}`),
          zeilen = [];
        try {
          while (s.step()) {
            const w = s.getAsObject(),
              b = w[geom];
            delete w[geom];
            if (!b || b[0] !== 0x47) continue;
            const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
            zeilen.push({ w, g: wkbLinien(v, 8 + [0, 32, 48, 48, 64][(b[3] >> 1) & 7]).map(g => g.map(u)) });
          }
        } catch (e) {
          if (!/keine Linien/.test(e.message)) throw e;
          zeilen.length = 0;
        } finally {
          s.free();
        }
        if (zeilen.length) l.push({ name: tab, zeilen });
      }
    } finally {
      db.close();
    }
  }
  l = l.filter(e => e.zeilen.length);
  if (!l.length) throw new Error('In dieser Datei sind keine Linien in LV95 oder WGS84.');
  return l;
}
export const feldRaten = e => {
  const k = Object.keys(e.zeilen[0].w);
  return k.find(n => /befahr/i.test(n)) || k.find(n => /klasse|fahrzeug|zufahrt/i.test(n)) || '';
};
export const klasseRaten = t => {
  const s = String(t ?? '')
      .trim()
      .toLowerCase(),
    z = { 0: 'nicht', 1: 'gel', 2: 'klf', 3: 'tlf', 4: 'alle' }[s];
  const gleich = KL_IDS.find(id => KLASSEN[id].name.toLowerCase() === s);
  if (gleich) return gleich;
  const id = z
    ? z
    : /nicht|kein|^no/.test(s)
      ? 'nicht'
      : /gel[aä]nde|4x4|pick/.test(s)
        ? 'gel'
        : /klein|klf/.test(s)
          ? 'klf'
          : /tank|tlf/.test(s)
            ? 'tlf'
            : /^alle/.test(s)
              ? 'alle'
              : '';
  return KLASSEN[id] ? id : '';
};
// Neue Einteilung geht vor: bisherige Abschnitte, die zu mehr als 60 % darunter liegen, fallen weg
export function qgisUebernehmen(e, f, plan) {
  const neu = [];
  for (const z of e.zeilen) {
    const k = plan[String(z.w[f] ?? '')];
    if (!k) continue;
    for (const g of z.g)
      if (g.length > 1)
        neu.push(
          stempel({
            id: neueId(),
            k,
            g: g.map(rund),
            name: String(z.w.strassenname || z.w.name || z.w.NAME || ''),
            art: +z.w.objektart || undefined,
            eigen: 1,
            ...(z.w.osm_id ? { osm: 1 } : {})
          })
        );
  }
  const bisher = zustand.gel.abschnitte,
    alt = da(bisher);
  zustand.gel.abschnitte = [...neu];
  gitterBauen();
  const weg = alt.filter(s => {
    const L = laenge(s.g),
      n = Math.max(3, Math.ceil(L / 6));
    let c = 0;
    for (let i = 0; i < n; i++) {
      const q = stueck(s.g, ((i + 0.5) * L) / n - 0.05, ((i + 0.5) * L) / n + 0.05)[0];
      if (q && gedeckt(q)) c++;
    }
    return c / n > 0.6;
  });
  for (const s of weg) Object.assign(stempel(s), { weg: 1 });
  zustand.gel.abschnitte = [...bisher, ...neu];
  wegeGeaendert();
  return { neu, weg };
}
