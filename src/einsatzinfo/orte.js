/* Was rund um die Sperrung liegt: Strasse mit Hausnummern aus dem Gebäuderegister und betroffene Einsatzpläne */
import { nachLv95 } from '../teile/kartenblatt.js';
import { betrifft, punkteVon, zurSperrung } from './zeichnen.js';
import { zustand } from './zustand.js';

export const NAH = 40, // bis hier gilt ein Einsatzplan als betroffen
  WEIT = 150; // bis hier wird er zur Auswahl angeboten
function ortAus(haeuser) {
  const nach = new Map();
  for (const h of haeuser) {
    if (!h.strasse) continue;
    const k = `${h.strasse}|${h.plz} ${h.ort}`;
    nach.set(k, [...(nach.get(k) || []), h.nr]);
  }
  const [k, nr] = [...nach].sort((a, b) => b[1].length - a[1].length)[0] || [];
  if (!k) return '';
  const [strasse, ort] = k.split('|'),
    n = [...new Set(nr.filter(Boolean))].sort((a, b) => a.localeCompare(b, 'de', { numeric: true }));
  return `${strasse}${n.length > 1 ? ` ${n[0]} bis ${n.at(-1)}` : n.length ? ' ' + n[0] : ''}, ${ort}`;
}
// Vorschlag für den Ort, '' wenn nichts gefunden
export async function ortVorschlagen(formen) {
  const p = formen.filter(betrifft).flatMap(punkteVon);
  if (!p.length) return '';
  const x = p.map(q => q[0]),
    y = p.map(q => q[1]),
    r = await fetch(
      'https://api3.geo.admin.ch/rest/services/api/MapServer/identify?' +
        new URLSearchParams({
          geometry: [Math.min(...x) - 30, Math.min(...y) - 30, Math.max(...x) + 30, Math.max(...y) + 30].join(),
          geometryType: 'esriGeometryEnvelope',
          layers: 'all:ch.bfs.gebaeude_wohnungs_register',
          mapExtent: '0,0,1,1',
          imageDisplay: '1,1,1',
          tolerance: 0,
          returnGeometry: true,
          geometryFormat: 'geojson',
          sr: 2056,
          limit: 200,
          lang: 'de'
        })
    );
  if (!r.ok) return '';
  return ortAus(
    ((await r.json()).results || [])
      .filter(h => h.geometry?.type === 'Point' && zurSperrung(formen, h.geometry.coordinates) <= 30)
      .map(({ properties: h }) => ({
        strasse: [h.strname].flat()[0] || '',
        nr: String(h.deinr || ''),
        plz: h.dplz4,
        ort: h.dplzname
      }))
  );
}
// Einsatzpläne in der Nähe, die nächsten zuerst. an: gehört zu dieser Meldung
export function plaeneNahe(d) {
  if (!d.formen.some(betrifft)) return [];
  const wahl = d.betroffen || {};
  return zustand.plaene
    .filter(p => p.lon != null)
    .map(p => ({ p, m: Math.round(zurSperrung(d.formen, nachLv95([p.lon, p.lat]))) }))
    .filter(x => x.m <= WEIT || wahl[x.p.nr])
    .sort((a, b) => a.m - b.m)
    .map(x => ({ ...x, an: wahl[x.p.nr] ?? x.m <= NAH }));
}
export const betroffene = d =>
  plaeneNahe(d)
    .filter(x => x.an)
    .map(({ p }) => ({ nr: p.nr, titel: p.titel, name: p.name }));
