/* ---------- Höhe und Adresse von swisstopo ---------- */
import { eigenschaften } from './eigenschaften.js';
import { ab, auf, dicht, lv, spur } from './geometrie.js';
import { melde } from './grund.js';
import { einfuegen, neuesElement } from './zeichenflaeche/einsetzen.js';
import { male } from './zeichenflaeche/schirm.js';
import { zustand } from './zustand.js';
import { LINIEN } from '../teile/zeichen.js';

export async function hoeheHolen(e) {
  if (e.art !== 'linie' || !LINIEN[e.typ].mass) return;
  const s = spur(e);
  if (e.hoehe?.spur === s) return;
  try {
    const d = dicht(e),
      n = Math.max(1, Math.ceil(d.length / 50)),
      c = d.filter((_, i) => i % n === 0 || i === d.length - 1).map(p => lv(p).map(v => Math.round(v * 10) / 10));
    const r = await fetch(
      'https://api3.geo.admin.ch/rest/services/profile.json?' +
        new URLSearchParams({ geom: JSON.stringify({ type: 'LineString', coordinates: c }), sr: 2056, nb_points: 60 })
    );
    if (!r.ok) throw new Error('Höhenprofil ' + r.status);
    const h = (await r.json()).map(p => p.alts.COMB);
    if (spur(e) !== s || h.length < 2) return;
    e.hoehe = { spur: s, diff: Math.round(h.at(-1) - h[0]), max: Math.round(Math.max(...h) - h[0]) };
    if (zustand.wahl === e) eigenschaften();
    male();
  } catch (f) {
    console.warn(f);
    if (zustand.wahl === e) {
      e.hoehe = null;
      eigenschaften('Die Höhe konnte nicht geholt werden.');
    }
  }
}
async function adresseBei(ll) {
  const p = lv(ll),
    r = await fetch(
      'https://api3.geo.admin.ch/rest/services/all/MapServer/identify?' +
        new URLSearchParams({
          geometry: p.join(','),
          geometryType: 'esriGeometryPoint',
          layers: 'all:ch.bfs.gebaeude_wohnungs_register',
          tolerance: 60,
          mapExtent: '0,0,100,100',
          imageDisplay: '100,100,100',
          sr: 2056,
          returnGeometry: true,
          geometryFormat: 'geojson',
          lang: 'de',
          limit: 50
        })
    );
  if (!r.ok) return '';
  const d = g => Math.hypot(g.geometry.coordinates[0] - p[0], g.geometry.coordinates[1] - p[1]);
  return (
    (await r.json()).results.filter(g => /\d/.test(g.properties.strname_deinr || '')).sort((a, b) => d(a) - d(b))[0]
      ?.properties.strname_deinr || ''
  );
}
export async function hydrantBeschriften(h) {
  const p = ab(h.p, zustand.blatt.karte),
    ll = auf([p[0], p[1] + 34 * zustand.blatt.gr], zustand.blatt.karte),
    e = neuesElement({
      art: 'text',
      stil: 'weiss',
      text: 'Hydrant ' + (h.nr || '?'),
      lon: ll[0],
      lat: ll[1],
      ziel: [...h.p]
    });
  einfuegen(e);
  const a = await adresseBei(h.p).catch(() => '');
  if (a) {
    e.text += '\n' + a;
    if (zustand.wahl === e) eigenschaften();
    male();
  }
  if (!h.nr) melde('Die Nummer dieses Hydranten fehlt in den Daten, bitte eintragen.');
}
