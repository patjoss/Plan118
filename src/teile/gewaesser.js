/* ---------- Bäche und Flüsse aus swissTLM3D ----------
   Ein Klick findet die nächste Linie, die Gewässerlaufnummer danach den ganzen Lauf. Linien in LV95, für die ganze Schweiz. */
export const GEWAESSER = '#0070c0';
const DIENST = 'https://api3.geo.admin.ch/rest/services/api/MapServer/',
  EBENE = 'ch.swisstopo.swisstlm3d-gewaessernetz';
export const GEW_QUELLE = 'Gewässer: © swisstopo';
// Von einem langen Fluss genügt der Teil um die angeklickte Stelle
const UMKREIS = 15000;

async function hole(art, par, signal, was = 'Das Gewässernetz') {
  let r;
  try {
    r = await fetch(
      DIENST + art + '?' + new URLSearchParams({ sr: 2056, geometryFormat: 'geojson', lang: 'de', ...par }),
      {
        signal
      }
    );
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    throw new Error(`${was} von swisstopo ist nicht erreichbar. Besteht eine Internetverbindung?`, {
      cause: e
    });
  }
  if (!r.ok) throw new Error(`${was} von swisstopo antwortet nicht.`);
  return (await r.json()).results.filter(f => f.geometry);
}
const linien = ({ geometry: g }) =>
  (g.type === 'GeometryCollection' ? g.geometries : [g]).flatMap(t =>
    t.type === 'LineString' ? [t.coordinates] : t.type === 'MultiLineString' ? t.coordinates : []
  );
const gerundet = l => l.map(c => [Math.round(c[0] * 10) / 10, Math.round(c[1] * 10) / 10]);
// Abstand eines Punkts zu einem Linienzug
export function abstand(p, l) {
  let d = Infinity;
  for (let i = 1; i < l.length; i++) {
    const [a, b] = [l[i - 1], l[i]],
      dx = b[0] - a[0],
      dy = b[1] - a[1],
      t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
    d = Math.min(d, Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy));
  }
  return d;
}
// Ein einziger Zug, damit sich die Teile an den Enden nicht doppelt decken. P rechnet LV95 in Bildpunkte um.
export function gewaesserMalen(x, linien, P, breite, farbe) {
  x.save();
  x.lineJoin = x.lineCap = 'round';
  x.strokeStyle = farbe || GEWAESSER;
  x.globalAlpha = 0.6;
  x.lineWidth = breite;
  x.beginPath();
  for (const l of linien) l.forEach((p, i) => (i ? x.lineTo(...P(p)) : x.moveTo(...P(p))));
  x.stroke();
  x.restore();
}
// Punkte weglassen, die weniger als «tol» Meter von der Linie abweichen (Douglas-Peucker)
export function einfacher(l, tol = 1) {
  if (l.length < 3) return l;
  let weit = 0,
    n = 0;
  for (let i = 1; i < l.length - 1; i++) {
    const d = abstand(l[i], [l[0], l.at(-1)]);
    if (d > weit) [weit, n] = [d, i];
  }
  return weit <= tol
    ? [l[0], l.at(-1)]
    : [...einfacher(l.slice(0, n + 1), tol).slice(0, -1), ...einfacher(l.slice(n), tol)];
}
// p: Stelle in LV95, r: so viele Meter daneben zählt noch
async function naechste(ebene, p, r, signal, was) {
  const g = [p[0] - r, p[1] - r, p[0] + r, p[1] + r].join();
  return (
    await hole(
      'identify',
      {
        geometryType: 'esriGeometryEnvelope',
        geometry: g,
        mapExtent: g,
        imageDisplay: '100,100,96',
        tolerance: 0,
        layers: 'all:' + ebene
      },
      signal,
      was
    )
  )
    .map(f => ({ f, d: Math.min(...linien(f).map(l => abstand(p, l))) }))
    .filter(o => o.d <= r)
    .sort((a, b) => a.d - b.d)[0]?.f;
}
// Die nächste Strasse in ihrer ganzen Länge, sonst das Wegstück aus dem Landschaftsmodell. Liefert {name, linien} oder null
export async function strasseAn(p, r, signal) {
  const was = 'Das Strassennetz',
    f =
      (await naechste('ch.swisstopo.amtliches-strassenverzeichnis', p, r, signal, was)) ||
      (await naechste('ch.swisstopo.swisstlm3d-strassen', p, r, signal, was));
  return f
    ? {
        name: f.properties.stn_label || f.properties.strassenname || '',
        linien: linien(f).map(l => einfacher(gerundet(l)))
      }
    : null;
}
// Liefert {nr, name, linien} oder null
export async function gewaesserAn(p, r, signal) {
  const nah = await naechste(EBENE, p, r, signal);
  if (!nah) return null;
  const nr = nah.properties.gwl_nr || '';
  let alle = nr
    ? await hole(
        'find',
        { layer: EBENE, searchField: 'gwl_nr', searchText: nr, contains: false, returnGeometry: true },
        signal
      )
    : [];
  if (!alle.length) alle = [nah];
  return {
    nr: nr || String(nah.featureId ?? nah.id),
    name: nah.properties.name || alle.find(f => f.properties.name)?.properties.name || '',
    linien: alle
      .flatMap(linien)
      .filter(l => abstand(p, l) < UMKREIS)
      .map(l => einfacher(gerundet(l)))
  };
}
