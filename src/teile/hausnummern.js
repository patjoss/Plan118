/* ---------- Hausnummern ----------
   Aus dem amtlichen Gebäudeadressverzeichnis (swisstopo), weil sie im Bild der Vermessung fehlen.
   Nummern mit Punkt (12.1) sind Nebengebäude und stehen kleiner und heller. */
import { avNummern } from './avkarte.js';

const hausnrFelder = new Map();
function hausnrFeld(i, j) {
  const id = i + '/' + j;
  if (!hausnrFelder.has(id)) {
    const b = [i * 0.004, j * 0.003, (i + 1) * 0.004, (j + 1) * 0.003].map(v => v.toFixed(6)).join(','),
      lade = async () => {
        const alle = [];
        for (let offset = 0; ; offset += 200) {
          const r = await fetch(
            'https://api3.geo.admin.ch/rest/services/ech/MapServer/identify?' +
              new URLSearchParams({
                geometryType: 'esriGeometryEnvelope',
                geometry: b,
                mapExtent: b,
                imageDisplay: '1000,1000,96',
                tolerance: 0,
                layers: 'all:ch.swisstopo.amtliches-gebaeudeadressverzeichnis',
                sr: 4326,
                returnGeometry: true,
                geometryFormat: 'geojson',
                limit: 200,
                offset
              })
          );
          if (!r.ok) throw new Error('Das Adressverzeichnis antwortet nicht.');
          const l = (await r.json()).results;
          alle.push(...l);
          if (l.length < 200) break;
        }
        return alle
          .filter(f => f.properties.adr_number)
          .map(f => ({
            id: f.id,
            ll: f.geometry.coordinates,
            nr: f.properties.adr_number,
            zuerich: f.properties.com_fosnr < 300 // Gemeindenummern des Kantons Zürich
          }));
      };
    const p = lade();
    hausnrFelder.set(id, p);
    p.catch(() => hausnrFelder.delete(id));
  }
  return hausnrFelder.get(id);
}
export async function hausnrHolen(b, basis) {
  if (basis === 'avf') {
    // Auf der farbigen Karte stehen die Nummern wie in der Vermessung im Haus. Ausserhalb des Kantons Zürich kommen sie aus dem Verzeichnis.
    const ecken = [b.getSouthWest(), b.getNorthEast(), b.getNorthWest(), b.getSouthEast()].map(e =>
        proj4('EPSG:4326', 'EPSG:2056', [e.lng, e.lat])
      ),
      [e, n] = [0, 1].map(i => ecken.map(p => p[i])),
      [l, verzeichnis] = await Promise.all([
        avNummern([Math.min(...e), Math.min(...n), Math.max(...e), Math.max(...n)]),
        ausVerzeichnis(b)
      ]);
    if (l.length)
      return [
        ...l
          .map(t => ({ id: t.id, nr: t.text, ll: proj4('EPSG:2056', 'EPSG:4326', t.p), av: t }))
          .filter(h => b.contains(h.ll)),
        ...verzeichnis.filter(h => !h.zuerich)
      ];
    return verzeichnis;
  }
  return ausVerzeichnis(b);
}
async function ausVerzeichnis(b) {
  const felder = [];
  for (let i = Math.floor(b.getWest() / 0.004); i <= Math.floor(b.getEast() / 0.004); i++)
    for (let j = Math.floor(b.getSouth() / 0.003); j <= Math.floor(b.getNorth() / 0.003); j++)
      felder.push(hausnrFeld(i, j));
  return [
    ...new Map(
      (await Promise.all(felder))
        .flat()
        .filter(h => b.contains(h.ll))
        .map(h => [h.id, h])
    ).values()
  ];
}
