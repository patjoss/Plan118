/* ---------- Gebäude aus der amtlichen Vermessung ----------
   Umrisse in LV95, oberirdisch aus der Bodenbedeckung, unterirdisch aus den Einzelobjekten.
   Offen und ohne Anmeldung liefert sie bisher nur der Kanton Zürich. */
const DIENST = 'https://maps.zh.ch/wfs/OGDZHWFS',
  UNTER = 'unterirdisches Gebäude';
// Diese Grundkarten zeigen die amtliche Vermessung
export const istAv = basis => basis === 'av' || basis === 'avf';
// Rahmen um den Kanton Zürich. Ausserhalb liefert der Dienst nichts und wird darum nicht gefragt.
const KANTON = [2669000, 1223000, 2717000, 1284000];
export const imKanton = g => g[2] > KANTON[0] && g[0] < KANTON[2] && g[3] > KANTON[1] && g[1] < KANTON[3];
export const EINZEL = 'ms:ogd-0402_arv_basis_avzh_einzelobjekte_f',
  BODEN = 'ms:ogd-0401_arv_basis_avzh_bodenbedeckung_f',
  AV_QUELLE = '© Kanton Zürich, amtliche Vermessung',
  UNTER_FARBE = '#7b3fa0';
const MAX_KM2 = 30,
  MAX_KM2_ALLES = 6;

// Ohne «art» kommen alle Flächen der Ebene
export async function avHole(ebene, g, art, signal) {
  if (!imKanton(g)) return [];
  const rand = `<lowerCorner>${g[0]} ${g[1]}</lowerCorner><upperCorner>${g[2]} ${g[3]}</upperCorner>`,
    rahmen = `<BBOX><ValueReference>geom</ValueReference><Envelope xmlns="http://www.opengis.net/gml/3.2" srsName="urn:ogc:def:crs:EPSG::2056">${rand}</Envelope></BBOX>`,
    filter = `<Filter xmlns="http://www.opengis.net/fes/2.0">${
      art
        ? `<And><PropertyIsEqualTo><ValueReference>art</ValueReference><Literal>${art}</Literal></PropertyIsEqualTo>${rahmen}</And>`
        : rahmen
    }</Filter>`;
  const adresse =
    DIENST +
    '?' +
    new URLSearchParams({
      SERVICE: 'WFS',
      VERSION: '2.0.0',
      REQUEST: 'GetFeature',
      TYPENAMES: ebene,
      SRSNAME: 'EPSG:2056',
      OUTPUTFORMAT: 'application/json; subtype=geojson',
      FILTER: filter
    });
  let r;
  try {
    // Der Dienst ist manchmal kurz überlastet (502). Dann hilft es, nochmals zu fragen.
    for (let versuch = 1; ; versuch++) {
      r = await fetch(adresse, { signal, credentials: 'omit' });
      if (r.status < 500 || versuch === 3) break;
      await new Promise(w => setTimeout(w, 700 * versuch));
    }
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    throw new Error('Die amtliche Vermessung ist nicht erreichbar. Internetverbindung prüfen.', { cause: e });
  }
  if (!r.ok) throw new Error(`Die amtliche Vermessung antwortet mit Fehler ${r.status}.`);
  return (await r.json()).features.filter(f => f.geometry);
}
const hole = async (ebene, g, art, signal) =>
  (await avHole(ebene, g, art, signal)).map(f => avGebaeude(f, art === UNTER));
const runde = v => Math.round(v * 100) / 100;
export function avGebaeude({ geometry: g, properties: p }, unter) {
  return {
    id: (unter ? 'u' : 'o') + p.objid,
    name: p.artzh || p.art,
    ...(unter ? { unter: true } : {}),
    // je Fläche der Rand und danach die Löcher
    flaechen: (g.type === 'Polygon' ? [g.coordinates] : g.coordinates).map(f =>
      f.map(r => r.map(([e, n]) => [runde(e), runde(n)]))
    )
  };
}

const inRing = ([x, y], r) => {
  let drin = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [a, b] = r[i],
      [c, d] = r[j];
    if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a) drin = !drin;
  }
  return drin;
};
export const imGebaeude = (p, g) =>
  g.flaechen.some(([rand, ...loch]) => inRing(p, rand) && !loch.some(l => inRing(p, l)));

// Alle Gebäude an einer Stelle, das oberirdische zuerst
export async function gebaeudeAn(p) {
  const g = [p[0] - 0.5, p[1] - 0.5, p[0] + 0.5, p[1] + 0.5];
  return (await Promise.all([hole(BODEN, g, 'Gebäude'), hole(EINZEL, g, UNTER)])).flat().filter(b => imGebaeude(p, b));
}

// Der letzte Ausschnitt bleibt je Art mit etwas Rand gemerkt, damit kleines Verschieben keine neue Abfrage braucht
const lager = new Map();
export async function gemerkt(art, g, laden) {
  if ((g[2] - g[0]) * (g[3] - g[1]) > (art === 'unter' ? MAX_KM2 : MAX_KM2_ALLES) * 1e6)
    throw new Error('Der Ausschnitt ist zu gross. Bitte näher heranzoomen.');
  const z = lager.get(art)?.g;
  if (z && z[0] <= g[0] && z[1] <= g[1] && z[2] >= g[2] && z[3] >= g[3]) return lager.get(art).daten;
  const b = (g[2] - g[0]) * 0.15,
    h = (g[3] - g[1]) * 0.15,
    weit = [g[0] - b, g[1] - h, g[2] + b, g[3] + h].map(Math.round),
    daten = await laden(weit);
  lager.set(art, { g: weit, daten });
  return daten;
}
export const unterirdische = (g, signal) => gemerkt('unter', g, weit => hole(EINZEL, weit, UNTER, signal));

export function weg(x, g, P) {
  x.beginPath();
  for (const f of g.flaechen)
    for (const r of f) {
      r.forEach((p, i) => (i ? x.lineTo(...P(p)) : x.moveTo(...P(p))));
      x.closePath();
    }
}
function schraffur(x, s) {
  const a = 7 * s,
    c = document.createElement('canvas');
  c.width = c.height = Math.max(4, Math.round(a));
  const y = c.getContext('2d'),
    w = c.width;
  y.strokeStyle = UNTER_FARBE;
  y.lineWidth = Math.max(0.6, s);
  y.beginPath();
  for (const d of [-w, 0, w]) {
    y.moveTo(d - 1, w + 1);
    y.lineTo(d + w + 1, -1);
  }
  y.stroke();
  return x.createPattern(c, 'repeat');
}
// Kartenebene «Unterirdische Gebäude»: schraffiert mit gestricheltem Rand. s = Strichgrösse in Bildpunkten
export async function unterirdischMalen(x, g, P, m, s, signal) {
  if (m / s < 0.2) return; // von so weit weg wäre es nur ein Fleck
  const l = await unterirdische(g, signal),
    muster = schraffur(x, s);
  x.save();
  x.strokeStyle = UNTER_FARBE;
  x.lineWidth = 1.6 * s;
  x.setLineDash([6 * s, 3 * s]);
  for (const b of l) {
    weg(x, b, P);
    x.fillStyle = muster;
    x.fill('evenodd');
    x.stroke();
  }
  x.restore();
}
// Das Objekt des Plans: rot umrandet, unterirdische Teile gestrichelt
export function objektMalen(x, liste, P) {
  x.save();
  x.lineJoin = 'round';
  x.strokeStyle = '#d9001b';
  x.fillStyle = '#d9001b2e';
  x.lineWidth = 3;
  for (const b of liste || []) {
    weg(x, b, P);
    x.setLineDash(b.unter ? [8, 5] : []);
    x.fill('evenodd');
    x.stroke();
  }
  x.restore();
}
