/* ---------- Eigene Kartenebenen: WMS, WMTS (auch {z}/{x}/{y}-Kacheln), WFS und Dateien (GeoPackage, GeoJSON, GML) ----------
   Die Liste steht in einstellungen.json unter «ebenen» und gilt für alle.
   Jede Karte merkt sich nur, welche Ebenen eingeschaltet sind: karte.ebenen=[id, …].
   Alles wird in LV95 zu einem einzigen Bild zusammengesetzt, darum sehen Bildschirm und Druck gleich aus.
   WFS und Dateien werden einmal geholt und als kartenebene_<id>.json im Arbeitsordner abgelegt. So gehen sie auch, wenn der Dienst ausfällt.
   Das Tool liefert EB aus anschluss.js */
import { EB } from './anschluss.js';
import { ebDatum } from './bearbeiten.js';
import { ebLager } from './bild.js';
import { ebGeo } from './dateien.js';
import { mitNormfarben } from './normfarben.js';
import { anmeldeKopf } from '../anmeldung.js';
import { ebQuellen } from '../ebenenquellen.js';
import { geteilt } from '../zustand.js';
import { AV_FARBEN, PLAN_FARBEN } from '../avkarte.js';
import { AV_QUELLE, UNTER_FARBE } from '../vermessung.js';

// Selbst gezeichnet aus der amtlichen Vermessung. Die farbige Karte und die ohne Parzellennummern gibt es nur als Grundkarte.
const EB_AV = [
  {
    id: 'avfarbig',
    kanton: 'ZH',
    name: 'AV farbig',
    art: 'av',
    deckkraft: 1,
    quelle: AV_QUELLE,
    farben: AV_FARBEN
  },
  { id: 'avgrau', kanton: 'ZH', name: 'AV grau', art: 'av', deckkraft: 1, quelle: AV_QUELLE, farben: {} },
  {
    id: 'unterirdisch',
    kanton: 'ZH',
    name: 'Unterirdische Gebäude (Kanton Zürich)',
    art: 'av',
    deckkraft: 0.9,
    quelle: AV_QUELLE,
    farben: { 'Unterirdisches Gebäude': UNTER_FARBE }
  },
  {
    id: 'ohneparzellen',
    kanton: 'ZH',
    name: 'AV ohne Parzellennummern',
    art: 'av',
    deckkraft: 1,
    quelle: AV_QUELLE,
    farben: {}
  },
  {
    id: 'mitplan',
    kanton: 'ZH',
    name: 'Gebäude mit Einsatzplan',
    art: 'av',
    deckkraft: 1,
    quelle: AV_QUELLE,
    farben: PLAN_FARBEN
  }
];
export const EB_VORLAGEN = [
  ...EB_AV.filter(v => !['avfarbig', 'avgrau', 'ohneparzellen'].includes(v.id)),
  {
    id: 'hochwasser',
    kanton: 'ZH',
    name: 'Gefahrenkarte Hochwasser (Kanton Zürich)',
    art: 'wms',
    url: 'https://wms.zh.ch/AwelGKHWsynoptischWMS',
    version: '1.3.0',
    crs: 'EPSG:2056',
    layer: ['teilgefahrenkarte-hochwasser'],
    deckkraft: 0.6,
    quelle: '© Kanton Zürich, AWEL',
    legende: [
      'https://wms.zh.ch/AwelGKHWsynoptischWMS?version=1.3.0&service=WMS&request=GetLegendGraphic&sld_version=1.1.0&layer=teilgefahrenkarte-hochwasser&format=image/png&STYLE=default'
    ]
  },
  {
    id: 'wassertiefe100',
    kanton: 'ZH',
    name: 'Wassertiefen Hochwasser HQ100 (Kanton Zürich)',
    art: 'wms',
    url: 'https://wms.zh.ch/AwelGKHWwassertiefen1WMS',
    version: '1.3.0',
    crs: 'EPSG:2056',
    layer: ['wassertiefe-hq100'],
    deckkraft: 0.6,
    quelle: '© Kanton Zürich, AWEL',
    legende: [
      'https://wms.zh.ch/AwelGKHWwassertiefen1WMS?version=1.3.0&service=WMS&request=GetLegendGraphic&sld_version=1.1.0&layer=wassertiefe-hq100&format=image/png&STYLE=default'
    ]
  },
  {
    id: 'oberflaechenabfluss',
    name: 'Oberflächenabfluss bei Starkregen',
    art: 'wms',
    url: 'https://wms.geo.admin.ch/',
    version: '1.3.0',
    crs: 'EPSG:2056',
    layer: ['ch.bafu.gefaehrdungskarte-oberflaechenabfluss'],
    deckkraft: 0.55,
    quelle: '© BAFU, grobe Übersicht, nicht genauer als 1:12 500 auswerten',
    legende: ['https://api3.geo.admin.ch/static/images/legends/ch.bafu.gefaehrdungskarte-oberflaechenabfluss_de.png']
  },
  {
    id: 'grundwasserschutz',
    kanton: 'ZH',
    name: 'Grundwasserschutzzonen (Kanton Zürich)',
    art: 'wms',
    url: 'https://wms.zh.ch/AWELWWgwsZHWMS',
    version: '1.3.0',
    crs: 'EPSG:2056',
    layer: ['grundwasserschutzareale', 'grundwasserschutzzonen'],
    deckkraft: 0.6,
    quelle: '© Kanton Zürich, AWEL',
    legende: ['grundwasserschutzareale', 'grundwasserschutzzonen'].map(
      l =>
        'https://wms.zh.ch/AWELWWgwsZHWMS?version=1.3.0&service=WMS&request=GetLegendGraphic&sld_version=1.1.0&layer=' +
        l +
        '&format=image/png&STYLE=default'
    )
  },
  {
    id: 'rohrleitungen',
    name: 'Gas- und Ölhochdruckleitungen (Konsultationsbereich)',
    art: 'wms',
    url: 'https://wms.geo.admin.ch/',
    version: '1.3.0',
    crs: 'EPSG:2056',
    layer: ['ch.bfe.rohrleitungen-konsultationsbereiche'],
    deckkraft: 0.55,
    quelle: '© BFE',
    legende: ['https://api3.geo.admin.ch/static/images/legends/ch.bfe.rohrleitungen-konsultationsbereiche_de.png']
  },
  {
    id: 'strom36',
    name: 'Stromleitungen und Anlagen über 36 kV',
    art: 'wms',
    url: 'https://wms.geo.admin.ch/',
    version: '1.3.0',
    crs: 'EPSG:2056',
    layer: ['ch.bfe.elektrische-anlagen_ueber_36'],
    deckkraft: 0.8,
    quelle: '© BFE',
    legende: ['https://api3.geo.admin.ch/static/images/legends/ch.bfe.elektrische-anlagen_ueber_36_de.png']
  },
  {
    id: 'stromproduktion',
    name: 'Photovoltaik und andere Stromproduktion',
    art: 'wms',
    url: 'https://wms.geo.admin.ch/',
    version: '1.3.0',
    crs: 'EPSG:2056',
    layer: ['ch.bfe.elektrizitaetsproduktionsanlagen'],
    deckkraft: 0.8,
    quelle: '© BFE, nicht vollständig',
    legende: ['https://api3.geo.admin.ch/static/images/legends/ch.bfe.elektrizitaetsproduktionsanlagen_de.png']
  },
  {
    id: 'notfalltreffpunkte',
    name: 'Notfalltreffpunkte',
    art: 'wms',
    url: 'https://wms.geo.admin.ch/',
    version: '1.3.0',
    crs: 'EPSG:2056',
    layer: ['ch.babs.notfalltreffpunkte'],
    deckkraft: 1,
    quelle: '© BABS',
    legende: ['https://api3.geo.admin.ch/static/images/legends/ch.babs.notfalltreffpunkte_de.png']
  },
  {
    id: 'hindernisse',
    name: 'Luftfahrthindernisse',
    art: 'wms',
    url: 'https://wms.geo.admin.ch/',
    version: '1.3.0',
    crs: 'EPSG:2056',
    layer: ['ch.bazl.luftfahrthindernis'],
    deckkraft: 0.8,
    quelle: '© BAZL',
    legende: ['https://api3.geo.admin.ch/static/images/legends/ch.bazl.luftfahrthindernis_de.png']
  },
  {
    id: 'spitallandeplaetze',
    name: 'Spitallandeplätze',
    art: 'wms',
    url: 'https://wms.geo.admin.ch/',
    version: '1.3.0',
    crs: 'EPSG:2056',
    layer: ['ch.bazl.spitallandeplaetze'],
    deckkraft: 1,
    quelle: '© BAZL',
    legende: ['https://api3.geo.admin.ch/static/images/legends/ch.bazl.spitallandeplaetze_de.png']
  },
  {
    id: 'stoerfallbahn',
    name: 'Bahnstrecken nach Störfallverordnung',
    art: 'wms',
    url: 'https://wms.geo.admin.ch/',
    version: '1.3.0',
    crs: 'EPSG:2056',
    layer: ['ch.bav.lage-stoerfallverordnung_eisenbahnanlagen'],
    deckkraft: 0.8,
    quelle: '© BAV',
    legende: ['https://api3.geo.admin.ch/static/images/legends/ch.bav.lage-stoerfallverordnung_eisenbahnanlagen_de.png']
  },
  {
    id: 'waldbrandgefahr',
    name: 'Waldbrandgefahr, aktuelle Stufe',
    art: 'wms',
    url: 'https://wms.geo.admin.ch/',
    version: '1.3.0',
    crs: 'EPSG:2056',
    layer: ['ch.bafu.gefahren-waldbrand_warnung'],
    deckkraft: 0.4,
    quelle: '© BAFU',
    legende: ['https://api3.geo.admin.ch/static/images/legends/ch.bafu.gefahren-waldbrand_warnung_de.png']
  }
];
export const EB_ARTEN = { wms: 'WMS', wmts: 'WMTS', wfs: 'WFS', geojson: 'Datei', av: 'Amtliche Vermessung' },
  ebDatei = e => `kartenebene_${e.dateiId || e.id}.json`;
// Am Anfang sind nur wenige dabei, damit die Liste kurz bleibt. Die übrigen lassen sich einzeln dazunehmen.
const ebStart = () =>
    structuredClone(EB_VORLAGEN.filter(v => v.art === 'av' || ['oberflaechenabfluss', 'rohrleitungen'].includes(v.id))),
  // Die Ebenen der Vermessung kamen später dazu. Bestehende Listen erhalten sie, ausgeschaltet bleiben sie mit dem Merkmal aus.
  ebListe = l => {
    if (!Array.isArray(l)) return ebStart();
    return [
      ...structuredClone(EB_VORLAGEN.filter(v => v.art === 'av' && !l.some(e => e.id === v.id))),
      ...l.map(mitNormfarben)
    ];
  };
export let ebenen = ebStart();
export const ebLv = (crs, p) => (crs === 'EPSG:2056' ? p : proj4(crs, 'EPSG:2056', p)),
  ebVon = (crs, p) => (crs === 'EPSG:2056' ? p : proj4('EPSG:2056', crs, p));
// Was fest zu einer Grundkarte gehört, unabhängig von der Liste in den Einstellungen.
// Markierungen aus Einsatzplänen gehören nicht dazu: Fremde Objekte erscheinen nur, wenn jemand «Gebäude mit Einsatzplan» einschaltet.
const BASIS_EBENEN = { av: ['unterirdisch'], avf: ['avfarbig'] },
  FEST = 'fest:';
// Alte Karten ohne Angabe behalten ihre Parzellennummern
export const mitParzellen = k => k.parzellen !== false;
// «AV grau» steht im Plan als «AV farbig» mit einem Zusatz. So öffnen ihn auch ältere Fassungen von Plan118.
export const istGrau = k => k.basis === 'avf' && !!k.grau;
export function mitBasis(k, ids) {
  const fest = [
    ...(k.basis === 'av' && !mitParzellen(k) ? ['ohneparzellen'] : []),
    ...(istGrau(k) ? ['avgrau'] : BASIS_EBENEN[k.basis] || [])
  ];
  // Die farbige Karte zeichnet die unterirdischen Gebäude selbst
  const drin = k.basis === 'avf' ? [...fest, 'unterirdisch'] : fest;
  return [...fest.map(id => FEST + id), ...(ids || []).filter(id => !drin.includes(id))];
}
const ebVonId = id =>
  id.startsWith(FEST) ? EB_AV.find(v => v.id === id.slice(FEST.length)) : ebenen.find(e => e.id === id);
export const ebAktiv = ids =>
  (ids || [])
    .map(ebVonId)
    .filter(e => e && !e.aus)
    .flatMap(ebQuellen);
export const ebenenQuellen = ids =>
  ebAktiv(ids).map(e => e.name + (e.quelle ? ': ' + e.quelle : '') + (e.stand ? `, Stand ${ebDatum(e.stand)}` : ''));
export async function ebenenLaden() {
  let e = {};
  try {
    e = JSON.parse((await EB.lies('einstellungen.json')) || '{}');
  } catch (f) {
    console.warn('einstellungen.json', f);
  }
  ebenen = ebListe(e.ebenen);
  geteilt.ebDienste = await EB.dienste((e.dienste || []).filter(d => d.url));
  ebLager.clear();
  ebGeo.clear();
}
// Vor dem Schreiben neu lesen, damit Änderungen aus den anderen Tools erhalten bleiben
export const ebenenSpeichern = aendern =>
  navigator.locks.request('einstellungen', async () => {
    const t = await EB.lies('einstellungen.json', true),
      e = t ? JSON.parse(t) : {};
    const l = ebListe(e.ebenen);
    e.ebenen = aendern(l) || l;
    await EB.schreibe('einstellungen.json', JSON.stringify(e, null, 2));
    ebenen = e.ebenen;
    ebLager.clear();
    ebGeo.clear();
  });

/* Abruf */
// zugang: Kennung eines Hydranten-Dienstes, dessen Passwort nur auf dem Gerät liegt
export const ebKopf = e => anmeldeKopf((!e.user && geteilt.ebDienste.find(q => q.id === e.zugang)) || e);
