/* ---------- Grundkarten, gleich in allen Werkzeugen ---------- */
import './avton.js'; // liefert avhell: für die Karte

const WMTS = (l, f, z = 20, t = 256, paint = {}) => ({
  version: 8,
  sources: {
    r: {
      type: 'raster',
      tileSize: t,
      maxzoom: z,
      tiles: [`https://wmts.geo.admin.ch/1.0.0/${l}/default/current/3857/{z}/{x}/{y}.${f}`]
    }
  },
  layers: [
    { id: 'w', type: 'background', paint: { 'background-color': '#fff' } },
    { id: 'r', type: 'raster', source: 'r', paint }
  ]
});
const VT = l => `https://vectortiles.geo.admin.ch/styles/${l}/style.json`;
// Swiss OSM: Kacheln der Swiss OpenStreetMap Association (sosm.ch), Karteninhalt unter ODbL. tileSize 181 statt 256: im Druck schärfer, Hausnummern bleiben lesbar
export const OSM_URL = 'https://tile.osm.ch/osm-swiss-style/{z}/{x}/{y}.png',
  OSM_MAX = 20,
  OSM_QUELLE = '© OpenStreetMap-Mitwirkende (ODbL), Kacheln: Swiss OpenStreetMap Association';
export const BASIS = {
  basemap: { name: 'Basiskarte', style: VT('ch.swisstopo.basemap.vt'), quelle: '© swisstopo' },
  hell: { name: 'Basiskarte hell', style: VT('ch.swisstopo.lightbasemap.vt'), quelle: '© swisstopo' },
  av: {
    name: 'AV hell',
    wms: 'ch.kantone.cadastralwebmap-farbe',
    quelle: 'Amtliche Vermessung: © Kantone, swisstopo'
  },
  avf: {
    name: 'AV farbig',
    wms: 'ch.kantone.cadastralwebmap-farbe',
    quelle: 'Amtliche Vermessung: © Kanton Zürich, Kantone, swisstopo'
  },
  landes: {
    name: 'Landeskarte',
    style: WMTS('ch.swisstopo.pixelkarte-farbe', 'jpeg', 18, 128, {
      'raster-opacity': 0.65,
      'raster-saturation': -0.25
    }),
    quelle: '© swisstopo'
  },
  osm: {
    name: 'Swiss OSM',
    style: {
      version: 8,
      sources: { r: { type: 'raster', tileSize: 181, maxzoom: OSM_MAX, tiles: [OSM_URL] } },
      layers: [
        { id: 'w', type: 'background', paint: { 'background-color': '#fff' } },
        { id: 'r', type: 'raster', source: 'r', paint: { 'raster-fade-duration': 0 } }
      ]
    },
    quelle: OSM_QUELLE
  },
  luft: { name: 'Luftbild', style: WMTS('ch.swisstopo.swissimage', 'jpeg'), quelle: '© swisstopo' }
};
// WMS als ein einziges Bild statt Kacheln, sonst brechen Linien und Parzellennummern an den Kachelrändern
export function wmsBild(layer, k, w, h, f) {
  const U = 6378137,
    m = (2 * Math.PI * U) / (512 * 2 ** k.zoom),
    x = (U * k.lon * Math.PI) / 180,
    y = U * Math.asinh(Math.tan((k.lat * Math.PI) / 180)),
    b = [x - (w / 2) * m, y - (h / 2) * m, x + (w / 2) * m, y + (h / 2) * m];
  const L = v => ((v / U) * 180) / Math.PI,
    B = v => (Math.atan(Math.sinh(v / U)) * 180) / Math.PI,
    dpi = Math.round(96 * f);
  return {
    url:
      'avhell://wms.geo.admin.ch/?' +
      new URLSearchParams({
        SERVICE: 'WMS',
        VERSION: '1.3.0',
        REQUEST: 'GetMap',
        LAYERS: layer,
        STYLES: '',
        CRS: 'EPSG:3857',
        BBOX: b.join(','),
        WIDTH: Math.round(w * f),
        HEIGHT: Math.round(h * f),
        FORMAT: 'image/png',
        DPI: dpi,
        MAP_RESOLUTION: dpi
      }),
    coordinates: [
      [L(b[0]), B(b[3])],
      [L(b[2]), B(b[3])],
      [L(b[2]), B(b[1])],
      [L(b[0]), B(b[1])]
    ]
  };
}
export function kartenStil(k, w, h, f) {
  const b = BASIS[k.basis];
  if (!b.wms) return b.style;
  return {
    version: 8,
    sources: { r: { type: 'image', ...wmsBild(b.wms, k, w, h, f) } },
    layers: [
      { id: 'w', type: 'background', paint: { 'background-color': '#fff' } },
      { id: 'r', type: 'raster', source: 'r', paint: { 'raster-fade-duration': 0 } }
    ]
  };
}
