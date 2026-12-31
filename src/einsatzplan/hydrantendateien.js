import { el, lauf, melde } from './grund.js';
import { layerAus, quelleSpeichern } from './hydranten.js';
import { gebiet } from '../teile/organisation.js';
import { sqlLaden } from '../teile/sql.js';

function nachWgs(a, b) {
  // erkennt LV95 und WGS84 in beiden Achsenfolgen, LV03 als Ost/Nord
  if (a > 48e4 && a < 84e4 && b > 7e4 && b < 3e5) return proj4('EPSG:21781', 'WGS84', [a, b]);
  if (a > 2e6 && b > 1e6 && b < 2e6) return proj4('EPSG:2056', 'WGS84', [a, b]);
  if (b > 2e6 && a > 1e6 && a < 2e6) return proj4('EPSG:2056', 'WGS84', [b, a]);
  if (a > 5 && a < 11 && b > 45 && b < 48) return [a, b];
  if (b > 5 && b < 11 && a > 45 && a < 48) return [b, a];
  return null;
}
// Ein Hydrant ist [Länge, Breite] oder mit Nummer [Länge, Breite, "32"]
const NUMMER = /^(hydrant(en)?[_ -]?)?(nummer|nr)$/i;
// Weitere Schreibweisen wie HYDRANTNR, Hyd_Nr, Objektnummer, Bezeichnung. Nummern der Lage gehören nicht dazu.
const NUMMER_WEIT =
    /hyd.*(nr|num|bez|name)|(nr|num|nummer).*hyd|nummer|(^|[_ -])nr|nr$|bezeichnung|^name$|label|beschriftung/i,
  KEINE_NUMMER = /gemeinde|bfs|strasse|haus|parz|plz|leitung|druckzone|gis|guid|uuid/i;
export const spaltenAus = roh =>
  [...new Set(roh.flatMap(x => Object.keys(x[2] || {})))].filter(k => roh.some(x => String(x[2]?.[k] ?? '').trim()));
function nummerSpalte(roh) {
  const sp = spaltenAus(roh),
    gut = k => {
      const w = roh.map(x => String(x[2]?.[k] ?? '').trim()).filter(Boolean);
      return w.length >= roh.length / 2 && w.every(v => v.length <= 12) && new Set(w).size >= w.length * 0.8;
    };
  return sp.find(k => NUMMER.test(k)) || sp.find(k => NUMMER_WEIT.test(k) && !KEINE_NUMMER.test(k) && gut(k)) || '';
}
// Aus [x, y, Merkmale] werden Hydranten. d.nrSpalte: undefined = selbst erkennen, '' = ohne Nummer
export const rohDaten = new Map();
export function hydPunkte(roh, d) {
  roh = roh.filter(x => nachWgs(x[0], x[1]));
  let sp = d?.nrSpalte;
  if (sp === undefined || (sp && !spaltenAus(roh).includes(sp))) sp = nummerSpalte(roh);
  if (d) rohDaten.set(d.id, { roh, sp });
  return roh.map(([a, b, m]) => {
    const nr = String(m?.[sp] ?? '').trim();
    return nr ? [...nachWgs(a, b), nr] : nachWgs(a, b);
  });
}
export function punkteAus(text, d) {
  const roh = [];
  if (text.trim().startsWith('{')) {
    const j = JSON.parse(text);
    for (const f of j.features || []) {
      const g = f.geometry,
        m = Object.fromEntries(Object.entries(f.properties || {}).filter(([, v]) => typeof v !== 'object'));
      for (const c of g?.type === 'Point' ? [g.coordinates] : g?.type === 'MultiPoint' ? g.coordinates : [])
        roh.push([c[0], c[1], m]);
    }
  } else {
    const x = new DOMParser().parseFromString(text, 'text/xml');
    const ex =
      x.getElementsByTagNameNS('*', 'ExceptionText')[0] || x.getElementsByTagNameNS('*', 'ServiceException')[0];
    if (ex) throw new Error('Meldung des WFS: ' + ex.textContent.trim().slice(0, 200));
    for (const p of x.getElementsByTagNameNS('*', 'Point')) {
      const n = p.getElementsByTagNameNS('*', 'pos')[0] || p.getElementsByTagNameNS('*', 'coordinates')[0];
      if (!n) continue;
      // Das Objekt ist das Element, dessen Geometriefeld den Punkt enthält, seine Merkmale stehen als Nachbarfelder daneben
      const m = {};
      let o = p.parentElement;
      for (let i = 0; i < 4 && o && !Object.keys(m).length; i++, o = o.parentElement)
        for (const c of o.children)
          if (!c.children.length && !/^(pos|coordinates)$/.test(c.localName)) m[c.localName] = c.textContent;
      const [a, b] = n.textContent
        .trim()
        .split(/[\s,]+/)
        .map(Number);
      roh.push([a, b, m]);
    }
  }
  return hydPunkte(roh, d);
}
export const hydAbfrage = d => ({
  REQUEST: 'GetFeature',
  TYPENAMES: d.layer,
  SRSNAME: 'urn:ogc:def:crs:EPSG::2056',
  BBOX: gebiet().join(',') + ',urn:ogc:def:crs:EPSG::2056'
});
// Umweg für Dienste ohne Zugriff aus dem Tool: Der Browser fragt selbst nach dem Login, die gespeicherte Antwort wird eingelesen.
export async function hydDatei(d, f) {
  if (!d.name?.trim()) throw new Error('Bitte zuerst die Ortschaft oder einen Namen eintragen.');
  if (new TextDecoder().decode(await f.slice(0, 15).arrayBuffer()) === 'SQLite format 3') {
    const p = await geopackage(d, f);
    if (p) {
      await quelleSpeichern(d, 'datei', `«${f.name}»`, p);
      melde(`${p.length} Hydranten eingelesen.`);
    }
    return;
  }
  const t = await f.text();
  if (/<(\w+:)?FeatureTypeList/.test(t)) return layerAus(d, t);
  const p = punkteAus(t, d);
  await quelleSpeichern(d, 'datei', `«${f.name}»`, p);
  melde(`${p.length} Hydranten eingelesen.`);
}
async function geopackage(d, f) {
  const db = new (await sqlLaden()).Database(new Uint8Array(await f.arrayBuffer())),
    q = n => '"' + n.replaceAll('"', '""') + '"';
  try {
    let t;
    try {
      t = db.exec('SELECT table_name,column_name FROM gpkg_geometry_columns')[0]?.values || [];
    } catch {
      throw new Error('Diese Datei ist kein lesbares GeoPackage.');
    }
    const ebenen = t
      .map(([name, spalte]) => {
        const [e] = db.exec(`SELECT * FROM ${q(name)}`);
        if (!e) return { name, punkte: [] };
        const g = e.columns.indexOf(spalte);
        return {
          name,
          punkte: e.values
            .flatMap(z =>
              z[g]
                ? gpkgPunkte(z[g]).map(([a, b]) => [
                    a,
                    b,
                    Object.fromEntries(
                      e.columns
                        .map((c, i) => [c, z[i]])
                        .filter(([c, v]) => c !== spalte && c !== 'fid' && !(v instanceof Uint8Array))
                    )
                  ])
                : []
            )
            .filter(x => nachWgs(x[0], x[1]))
        };
      })
      .filter(e => e.punkte.length);
    if (!ebenen.length) throw new Error('Im GeoPackage wurden keine Punkte in der Schweiz gefunden.');
    const passend = ebenen.filter(e => /hydrant/i.test(e.name)),
      e =
        ebenen.length === 1
          ? ebenen[0]
          : ebenen.find(e => e.name === d.dateiEbene) ||
            (passend.length === 1 ? passend[0] : await ebeneFragen(ebenen));
    if (!e) return;
    d.dateiEbene = e.name;
    return hydPunkte(e.punkte, d);
  } finally {
    db.close();
  }
}
function gpkgPunkte(u) {
  // Kopf nach GeoPackage-Norm, danach WKB mit Point oder MultiPoint, auch mit Höhe
  const v = new DataView(u.buffer, u.byteOffset, u.byteLength);
  if (u[0] !== 0x47 || u[1] !== 0x50 || u[3] & 16) return [];
  let o = 8 + [0, 32, 48, 48, 64][(u[3] >> 1) & 7];
  const raus = [];
  const lesen = () => {
    const le = v.getUint8(o) === 1,
      roh = v.getUint32(o + 1, le),
      art = (roh & 0x0fffffff) % 1000,
      dim = Math.floor((roh & 0x0fffffff) / 1000);
    o += 5;
    if (art === 1) {
      const n = 2 + (dim === 3 ? 2 : dim || roh & 0x80000000 ? 1 : 0) + (roh >>> 30 === 3 ? 1 : 0);
      raus.push([v.getFloat64(o, le), v.getFloat64(o + 8, le)]);
      o += 8 * n;
    } else if (art === 4) {
      const n = v.getUint32(o, le);
      o += 4;
      for (let i = 0; i < n; i++) lesen();
    }
  };
  lesen();
  return raus;
}
function ebeneFragen(ebenen) {
  return new Promise(r => {
    let wahl;
    const d = el(
      'dialog',
      {},
      el('p', {}, 'Welche Ebene enthält die Hydranten?'),
      ...ebenen.map(e =>
        el(
          'div',
          { className: 'zeile' },
          el(
            'button',
            {
              type: 'button',
              onclick() {
                wahl = e;
                d.close();
              }
            },
            `${e.name} (${e.punkte.length} Punkte)`
          )
        )
      ),
      el(
        'div',
        { className: 'zeile' },
        el(
          'button',
          {
            type: 'button',
            onclick() {
              d.close();
            }
          },
          'Abbrechen'
        )
      )
    );
    d.onclose = () => {
      d.remove();
      r(wahl);
    };
    document.body.append(d);
    d.showModal();
  });
}
export function dateiWaehlen(accept, f) {
  const i = el('input', { type: 'file', accept });
  i.onchange = lauf(() => i.files[0] && f(i.files[0]));
  i.click();
}
