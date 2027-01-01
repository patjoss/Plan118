/* Offene Daten des Kantons Zürich und das Gebäuderegister des Bundes */
const DIENST = 'https://maps.zh.ch/wfs/OGDZHWFS',
  REGISTER = 'https://api3.geo.admin.ch/rest/services/ech/MapServer/identify';
export const QUELLE =
  'Daten: Kanton Zürich (AWEL, amtliche Vermessung), Bundesamt für Statistik (GWR), Bundesamt für Umwelt, Bundesamt für Bevölkerungsschutz (Kulturgüter), swisstopo';

const warten = ms => new Promise(r => setTimeout(r, ms));
// Die Dienste sind manchmal überlastet oder brechen die Verbindung ab. Dann nochmals fragen.
async function holen(adresse, lesen, versuche = 5) {
  for (let i = 1; ; i++) {
    let grund;
    try {
      const r = await fetch(adresse, { credentials: 'omit' });
      if (r.ok) return await lesen(r);
      grund = `Fehler ${r.status}`;
      if (r.status < 500 && r.status !== 429) i = versuche;
    } catch (e) {
      grund = e.message;
    }
    if (i >= versuche)
      throw new Error(`Der Dienst ${new URL(adresse).host} antwortet nicht (${grund}). Bitte später nochmals laden.`);
    await warten(800 * 2 ** i);
  }
}
const json = adresse => holen(adresse, r => r.json());
// Basiskarte des Bundes als Vektorkachel
export const kachel = (z, x, y) =>
  holen(`https://vectortiles.geo.admin.ch/tiles/ch.swisstopo.base.vt/v1.0.0/${z}/${x}/${y}.pbf`, r => r.arrayBuffer());
// Gefährdungskarte Oberflächenabfluss: 1 bis 10 cm, 2 bis 25 cm, 3 darüber. Den Wert gibt es nur als Farbe.
const ABFLUSS = { ffbdff: 1, df73ff: 2, '8400a8': 3 };
export async function abfluss([x0, y0, x1, y1], zelle) {
  const w = Math.ceil((x1 - x0) / zelle),
    h = Math.ceil((y1 - y0) / zelle),
    b = await holen(
      'https://wms.geo.admin.ch/?' +
        new URLSearchParams({
          SERVICE: 'WMS',
          VERSION: '1.3.0',
          REQUEST: 'GetMap',
          LAYERS: 'ch.bafu.gefaehrdungskarte-oberflaechenabfluss',
          STYLES: '',
          CRS: 'EPSG:2056',
          BBOX: [x0, y1 - h * zelle, x0 + w * zelle, y1].join(),
          WIDTH: w,
          HEIGHT: h,
          FORMAT: 'image/png',
          TRANSPARENT: true
        }),
      async r => createImageBitmap(await r.blob())
    ),
    x = new OffscreenCanvas(w, h).getContext('2d');
  x.drawImage(b, 0, 0);
  const p = x.getImageData(0, 0, w, h).data,
    aus = new Uint8Array(w * h);
  for (let i = 0; i < aus.length; i++)
    aus[i] = ABFLUSS[((p[4 * i] << 16) | (p[4 * i + 1] << 8) | p[4 * i + 2]).toString(16).padStart(6, '0')] || 0;
  return { w, h, werte: aus };
}
// Kulturgüter von nationaler und regionaler Bedeutung, auch jenseits der Kantonsgrenze
export const kulturgueter = g =>
  json(
    'https://api3.geo.admin.ch/rest/services/all/MapServer/identify?' +
      new URLSearchParams({
        geometry: g.join(),
        geometryType: 'esriGeometryEnvelope',
        layers: 'all:ch.babs.kulturgueter',
        tolerance: 0,
        sr: 2056,
        returnGeometry: false,
        imageDisplay: '1,1,1',
        mapExtent: '0,0,1,1',
        limit: 200
      })
  ).then(a => (a.results || []).map(r => r.attributes || r.properties));
const wfs = (ebene, werte) =>
  json(
    DIENST +
      '?' +
      new URLSearchParams({
        SERVICE: 'WFS',
        VERSION: '2.0.0',
        REQUEST: 'GetFeature',
        TYPENAMES: 'ms:ogd-' + ebene,
        SRSNAME: 'EPSG:2056',
        OUTPUTFORMAT: 'application/json; subtype=geojson',
        ...werte
      })
  ).then(a => a.features.filter(f => f.geometry));
export const ebene = (name, g) => wfs(name, { BBOX: `${g.join()},urn:ogc:def:crs:EPSG::2056` });
/* Fliesstiefen bei Starkregen (Kanton, 2025). Die Flächen bis 10 cm machen fast die ganze Datenmenge aus und fehlen darum. */
export const fliesstiefen = g =>
  wfs('0035_awel_wb_ofa_fliesstiefen_p100_f', {
    FILTER: `<Filter xmlns="http://www.opengis.net/fes/2.0" xmlns:gml="http://www.opengis.net/gml/3.2"><And><PropertyIsBetween><ValueReference>waterlevel_code</ValueReference><LowerBoundary><Literal>2</Literal></LowerBoundary><UpperBoundary><Literal>6</Literal></UpperBoundary></PropertyIsBetween><BBOX><ValueReference>geometry</ValueReference><gml:Envelope srsName="urn:ogc:def:crs:EPSG::2056"><gml:lowerCorner>${g[0]} ${g[1]}</gml:lowerCorner><gml:upperCorner>${g[2]} ${g[3]}</gml:upperCorner></gml:Envelope></BBOX></And></Filter>`
  });
const xml = t => t.replace(/[<>&"']/g, c => `&#${c.charCodeAt(0)};`);
// Die Gemeinde mit genau diesem Namen, sonst null. Einige führt der Kanton mit Zusatz: «Musterwil (ZH)».
const ZUSATZ = / \(ZH\)$/;
export async function gemeindeSuchen(eingabe) {
  const name = eingabe.trim().replace(ZUSATZ, ''),
    gleich = n =>
      `<PropertyIsEqualTo matchCase="false"><ValueReference>name</ValueReference><Literal>${xml(n)}</Literal></PropertyIsEqualTo>`;
  const l = await wfs('0405_arv_basis_avzh_gemeinden_f', {
    FILTER: `<Filter xmlns="http://www.opengis.net/fes/2.0"><Or>${gleich(name)}${gleich(name + ' (ZH)')}</Or></Filter>`
  });
  if (!l.length) return null;
  return {
    name: l[0].properties.name.replace(ZUSATZ, ''),
    bfsnr: l[0].properties.bfsnr,
    flaechen: l.flatMap(f => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates))
  };
}
// Gebäude aus dem Register in einem Feld bis 300 × 300 m, der Dienst liefert höchstens 200 auf einmal
export async function register(g) {
  const l = [];
  for (let o = 0; o < 2000; o += 200) {
    const { results = [] } = await json(
      REGISTER +
        '?' +
        new URLSearchParams({
          geometry: g.join(),
          geometryType: 'esriGeometryEnvelope',
          layers: 'all:ch.bfs.gebaeude_wohnungs_register',
          tolerance: 0,
          sr: 2056,
          returnGeometry: false,
          imageDisplay: '1,1,1',
          mapExtent: '0,0,1,1',
          limit: 200,
          offset: o
        })
    );
    l.push(...results.map(r => r.attributes || r.properties));
    if (results.length < 200) break;
  }
  return l;
}
// Höchstens n Aufträge gleichzeitig
export async function nebeneinander(l, n, f) {
  const rest = [...l.entries()],
    aus = [];
  await Promise.all(
    Array.from({ length: n }, async () => {
      for (let a; (a = rest.shift());) aus[a[0]] = await f(a[1]);
    })
  );
  return aus;
}
