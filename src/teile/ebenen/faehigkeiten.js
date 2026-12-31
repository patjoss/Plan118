import { ebHole, ebUrl } from './dienste.js';
import { EB_ARTEN } from './grund.js';

export const ebKachelUrl = e => /\{z\}.*\{[xy]\}/.test(e.url || '');
/* Was steckt hinter einer Adresse? Zuerst wird geprüft, was die Adresse selbst sagt, dann der Reihe nach die übrigen Arten.
   Setzt e.art und liefert die Ebenen des Dienstes, null bei Kacheln und GeoJSON. */
export async function ebErkennen(e) {
  const url = e.url.trim();
  if (ebKachelUrl(e)) {
    e.art = 'wmts';
    return null;
  }
  ebUrl(e, {}); // meldet eine ungültige Adresse
  if (/\.(geo)?json$/i.test(url.split(/[?#]/)[0])) {
    e.art = 'geojson';
    return null;
  }
  const arten = ['wfs', 'wmts', 'wms'],
    genannt = arten.filter(a => url.toLowerCase().includes(a)),
    // Steht mehreres in der Adresse, zählt das letzte: …/karten_wms/abwasser/WFSServer
    folge = [
      ...new Set([
        ...genannt.sort((a, b) => url.toLowerCase().lastIndexOf(b) - url.toLowerCase().lastIndexOf(a)),
        'wms',
        'wfs',
        'wmts'
      ])
    ];
  let erster = null;
  for (const art of folge)
    try {
      const l = await ebFaehigkeiten({ ...e, art });
      e.art = art;
      return l;
    } catch (x) {
      // Bei verlangter Anmeldung nicht weiter raten, sonst sperrt der Dienst das Konto nach mehreren Versuchen
      if (x.anmeldung) throw x;
      erster ||= x;
    }
  throw genannt.length
    ? erster
    : new Error('Unter dieser Adresse antwortet kein Kartendienst (WMS, WMTS oder WFS).', { cause: erster });
}
// Angaben aus dem Dienst in die Ebene übernehmen, damit die Fähigkeiten nicht jedes Mal geladen werden
export function ebUebernehmen(e, fund) {
  if (e.art === 'wfs') return;
  const l = (fund || []).filter(q => e.layer.includes(q.name));
  if (!l.length) return;
  e.legende = l.map(q => q.legende).filter(Boolean);
  if (e.art === 'wmts') e.wmts = l[0].wmts;
  else {
    e.version = l[0].version;
    e.crs = ['EPSG:2056', 'EPSG:21781', 'EPSG:3857'].find(c => l.every(q => q.crs.includes(c)));
    if (!e.crs) throw new Error('Der Dienst bietet kein passendes Koordinatensystem (LV95, LV03 oder Web Mercator).');
  }
}
async function ebFaehigkeiten(e) {
  const rest = /\.xml$/i.test(e.url.split('?')[0]),
    t = await (
      await ebHole(
        e,
        rest
          ? e.url.trim()
          : ebUrl(e, {
              SERVICE: e.art.toUpperCase(),
              REQUEST: 'GetCapabilities',
              ...(e.art === 'wms' ? { VERSION: '1.3.0' } : e.art === 'wfs' ? { VERSION: '2.0.0' } : {})
            })
      )
    ).text(),
    x = new DOMParser().parseFromString(t, 'text/xml'),
    kind = (k, n) => [...k.children].filter(c => c.localName === n),
    txt = (k, n) => kind(k, n)[0]?.textContent.trim() || '',
    href = k => k?.getAttributeNS('http://www.w3.org/1999/xlink', 'href') || '';
  if (x.querySelector('parsererror') || !/Capabilities$/.test(x.documentElement.localName))
    throw new Error('Unter dieser Adresse antwortet kein ' + EB_ARTEN[e.art] + '-Dienst.');
  const r = [];
  if (e.art === 'wfs')
    for (const k of x.getElementsByTagNameNS('*', 'FeatureType')) {
      const n = txt(k, 'Name');
      if (n) r.push({ name: n, titel: txt(k, 'Title') || n });
    }
  else if (e.art === 'wms') {
    const v = x.documentElement.getAttribute('version') || '1.3.0',
      gang = (k, crs) => {
        const c = [...crs, ...kind(k, 'CRS'), ...kind(k, 'SRS')].flatMap(q =>
            typeof q === 'string' ? [q] : q.textContent.trim().split(/\s+/)
          ),
          n = txt(k, 'Name'),
          u = kind(k, 'Style')
            .map(s => href(kind(kind(s, 'LegendURL')[0] || s, 'OnlineResource')[0]))
            .find(Boolean);
        if (n && !r.some(q => q.name === n))
          r.push({ name: n, titel: txt(k, 'Title') || n, crs: c, version: v, legende: u });
        kind(k, 'Layer').forEach(q => gang(q, c));
      };
    for (const c of kind(x.documentElement, 'Capability')) kind(c, 'Layer').forEach(k => gang(k, []));
  } else {
    const inhalt = kind(x.documentElement, 'Contents')[0],
      saetze = new Map();
    if (!inhalt) throw new Error('Der WMTS nennt keine Ebenen.');
    const epsg = s => s.match(/(\d+)$/)?.[1];
    for (const s of kind(inhalt, 'TileMatrixSet')) {
      let c = 'EPSG:' + epsg(txt(s, 'SupportedCRS'));
      if (c === 'EPSG:900913') c = 'EPSG:3857';
      if (!['EPSG:2056', 'EPSG:21781', 'EPSG:3857'].includes(c)) continue;
      saetze.set(txt(s, 'Identifier'), {
        crs: c,
        stufen: kind(s, 'TileMatrix').map(q => {
          const [a, b] = txt(q, 'TopLeftCorner').split(/\s+/).map(Number),
            z = n => +txt(q, n);
          return {
            id: txt(q, 'Identifier'),
            r: z('ScaleDenominator') * 0.00028,
            x0: a,
            y0: b,
            w: z('TileWidth'),
            h: z('TileHeight'),
            nx: z('MatrixWidth'),
            ny: z('MatrixHeight')
          };
        })
      });
    }
    for (const k of kind(inhalt, 'Layer')) {
      const satz = kind(k, 'TileMatrixSetLink')
        .map(q => txt(q, 'TileMatrixSet'))
        .filter(n => saetze.has(n))
        .sort(
          (a, b) =>
            ['EPSG:2056', 'EPSG:21781', 'EPSG:3857'].indexOf(saetze.get(a).crs) -
            ['EPSG:2056', 'EPSG:21781', 'EPSG:3857'].indexOf(saetze.get(b).crs)
        )[0];
      if (!satz) continue;
      const n = txt(k, 'Identifier'),
        st = kind(k, 'Style').find(s => s.getAttribute('isDefault') === 'true') || kind(k, 'Style')[0],
        stil = st ? txt(st, 'Identifier') : 'default',
        fm = kind(k, 'Format').map(q => q.textContent.trim()),
        format = fm.find(q => /png/.test(q)) || fm.find(q => /jpe?g|webp/.test(q));
      if (!format) continue;
      const u = kind(k, 'ResourceURL').find(
        q => q.getAttribute('resourceType') === 'tile' && q.getAttribute('format') === format
      );
      let vorlage =
        u?.getAttribute('template') ||
        ebUrl(e, {
          SERVICE: 'WMTS',
          REQUEST: 'GetTile',
          VERSION: '1.0.0',
          LAYER: n,
          STYLE: stil,
          FORMAT: format,
          TILEMATRIXSET: satz
        }) + '&TILEMATRIX={TileMatrix}&TILEROW={TileRow}&TILECOL={TileCol}';
      vorlage = vorlage.replace(/\{style\}/gi, stil).replace(/\{TileMatrixSet\}/gi, satz);
      for (const q of kind(k, 'Dimension'))
        vorlage = vorlage.replace(
          new RegExp(`\\{${txt(q, 'Identifier')}\\}`, 'gi'),
          txt(q, 'Default') || txt(q, 'Value')
        );
      r.push({
        name: n,
        titel: txt(k, 'Title') || n,
        wmts: { vorlage, ...saetze.get(satz) },
        legende: st && href(kind(st, 'LegendURL')[0])
      });
    }
  }
  if (!r.length) throw new Error('Der Dienst nennt keine Ebenen, die hier passen.');
  r.sort((a, b) => a.titel.localeCompare(b.titel, 'de'));
  r.dienst = txt(kind(x.documentElement, e.art === 'wms' ? 'Service' : 'ServiceIdentification')[0] || x, 'Title');
  return r;
}
