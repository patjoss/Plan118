/* ---------- PDF: Hintergrund als Bild, alles andere als Vektoren, mit Koordinaten (GeoPDF) ---------- */
import { ebenenDruck, ebenenMalen } from '../teile/ebenen/bild.js';
import { ebenenQuellen } from '../teile/ebenen/grund.js';
import { druckseite, sicher } from '../gemeinsam/druckblatt.js';
import { orgName } from '../teile/organisation.js';
import { PMM, nordpfeil, plankopf } from '../teile/plankopf.js';
import { Spalte } from '../teile/spalte.js';
import css from './blatt.css?text';
import { hintergrundBild } from '../teile/kartenblatt.js';
import { PT, stilHolen, wgs } from './geo.js';
import { $, auftrag, datumCH, heute, jsPDF } from './grund.js';
import { BASIS } from './grundkarten.js';
import { KLASSEN, KL_IDS } from './kategorien.js';
import { da, schneidet } from './wege.js';
import {
  HYDRANT,
  RASTERFARBE,
  ZEICHEN,
  alleHydranten,
  ausschnitt,
  kartenZeichen,
  pdfStift,
  punktIn,
  symBild,
  zName,
  zeichneInhalt
} from './zeichnen.js';
import { zustand } from './zustand.js';

/* falt: Anzahl Felder quer und hoch. Die erste Spalte trägt Titel, Legende und Schadenplatz, je auf einer eigenen Faltfläche.
   pmm: Punkte der Spalte pro Millimeter. Auf A4 ist sie kleiner, damit neben ihr genug Karte bleibt. */
export const FORMATE = {
  gross: { name: '780 × 570 mm', w: 2211, h: 1616, falt: [7, 3] },
  A4: { name: 'A4 quer', w: 841.89, h: 595.28, pmm: 7 },
  A3: { name: 'A3 quer', w: 1190.55, h: 841.89, falt: [4, 2] },
  A2: { name: 'A2 quer', w: 1683.78, h: 1190.55, falt: [5, 2] },
  A1: { name: 'A1 quer', w: 2383.94, h: 1683.78, falt: [7, 3] },
  A0: { name: 'A0 quer', w: 3370.39, h: 2383.94, pmm: 4, falt: [11, 4] }
};
export const MM = 72 / 25.4,
  gefaltet = k => !!FORMATE[k.format].falt && (k.falten ?? k.format !== 'A3');
const pmm = k => (!gefaltet(k) && FORMATE[k.format].pmm) || PMM;
// Freier Teil der Karte, neben der Spalte. Gefaltet beginnt er beim ersten Falz, sonst am rechten Rand des Plankopfs.
export const feld = k => {
  const f = FORMATE[k.format],
    x = gefaltet(k) ? f.w / f.falt[0] + 0.8 * MM : ((28 + 490) / pmm(k)) * MM;
  return { x, y: 0, w: f.w - x, h: f.h };
};
export const blattSicht = k => {
  const f = feld(k);
  return { m: k.mitte, mpp: k.massstab * PT, w: f.w, h: f.h };
};
// Gedruckter Teil: Ungefaltet geht die Karte unter der Spalte weiter bis zum Blattrand
export const druckFeld = k => {
  const f = FORMATE[k.format];
  return gefaltet(k) ? feld(k) : { x: 0, y: 0, w: f.w, h: f.h };
};
export const druckSicht = k => {
  const V = blattSicht(k);
  return gefaltet(k) ? V : { ...V, w: FORMATE[k.format].w, m: [V.m[0] - (feld(k).x / 2) * V.mpp, V.m[1]] };
};
export const groesse = k => (k.gr || 1) * ({ A4: 0.62, A3: 0.75, A2: 0.9 }[k.format] || 1);
export async function hintergrund(k, V, f) {
  const c = await hintergrundBild(await stilHolen(k), V, f),
    p = c.width / V.w,
    s = Math.min(p, 1.4 * p * groesse(k)),
    P = punktIn(V);
  ebenenMalen(c.getContext('2d'), await ebenenDruck(k.ebenen, ausschnitt(V), c.width, s), z => P(z).map(v => v * p));
  return c;
}
// Lage für Karten-Apps: Rahmen des Kartenfelds und seine vier Ecken in WGS84
function geoAngaben(k, F, V) {
  const b = ausschnitt(V),
    n = v => v.toFixed(8),
    e = [
      [b[0], b[1]],
      [b[0], b[3]],
      [b[2], b[3]],
      [b[2], b[1]]
    ]
      .map(wgs)
      .map(l => n(l[1]) + ' ' + n(l[0]))
      .join(' '),
    H = FORMATE[k.format].h;
  return `/VP [<</Type /Viewport /Name (Karte) /BBox [${F.x} ${(H - F.y - F.h).toFixed(3)} ${(F.x + F.w).toFixed(3)} ${(H - F.y).toFixed(3)}] /Measure <</Type /Measure /Subtype /GEO /Bounds [0 0 0 1 1 1 1 0] /LPTS [0 0 0 1 1 1 1 0] /GPTS [${e}] /GCS <</Type /GEOGCS /EPSG 4326 /WKT (GEOGCS["WGS 84",DATUM["WGS_1984",SPHEROID["WGS 84",6378137,298.257223563]],PRIMEM["Greenwich",0],UNIT["degree",0.0174532925199433]])>> /PDU [/M /SQM /DEG]>>>>]`;
}
function quellen(k, V) {
  const q = [`Karte: ${BASIS[k.basis].quelle}`, 'Wege: © swisstopo (swissTLM3D)', ...ebenenQuellen(k.ebenen)],
    b = ausschnitt(V),
    h = new Set(
      alleHydranten()
        .filter(z => z.q && z.p[0] > b[0] && z.p[0] < b[2] && z.p[1] > b[1] && z.p[1] < b[3])
        .map(z => z.q)
    );
  if (h.size) q.push('Hydranten: ' + [...h].map(h => `${h.name} ${datumCH(h.stand)}`).join(', '));
  if (da(zustand.gel.abschnitte).some(s => s.osm && s.k && schneidet(s.g, b)))
    q.push('Einzelne Wege: © OpenStreetMap-Mitwirkende');
  if (k.raster) q.push('BORS-Führungsraster nach Stadt Zürich');
  return q;
}
// Was in der Legende steht: nur, was im Ausschnitt vorkommt und nicht ausgeblendet ist
export function legendenInhalt(k, V) {
  const b = ausschnitt(V),
    drin = z => z.p[0] > b[0] && z.p[0] < b[2] && z.p[1] > b[1] && z.p[1] < b[3],
    aus = k.aus || [],
    typen = new Set(
      kartenZeichen(k)
        .filter(drin)
        .map(z => z.typ)
    ),
    kl = new Set(
      da(zustand.gel.abschnitte)
        .filter(s => schneidet(s.g, b))
        .map(s => s.k)
    );
  return {
    zeichen: ZEICHEN.filter(t => t !== 'text' && t !== 'hydrant' && typen.has(t)),
    hydranten: !aus.includes('hydrant') && alleHydranten().some(drin),
    wege: KL_IDS.filter(n => kl.has(n) && !aus.includes(n))
  };
}
/* Marken zum Falten, am Blattrand und in der weissen Spalte */
export function faltmarken(S, k) {
  if (!gefaltet(k)) return;
  const f = FORMATE[k.format],
    [n, m] = f.falt,
    b = f.w / n,
    h = f.h / m,
    strich = (...p) => {
      S.linie(p, '#ffffff', 3.4);
      S.linie(p, '#16181d', 1.1);
    };
  S.linie(
    [
      [feld(k).x, 0],
      [feld(k).x, f.h]
    ],
    '#c9ced5',
    1
  );
  for (let i = 1; i < n; i++)
    for (const [von, bis] of [
      [1.5, 13],
      [f.h - 13, f.h - 1.5]
    ])
      strich([i * b, von], [i * b, bis]);
  for (let j = 1; j < m; j++) {
    strich([1.5, j * h], [9, j * h]);
    strich([b - 7, j * h], [b, j * h]);
    strich([f.w - 13, j * h], [f.w - 1.5, j * h]);
  }
}

/* ---------- Plankopf, Legende und Schadenplatz als HTML ---------- */
const spalte = Spalte(css);
export const spalteBereit = wirt => spalte.vorbereiten(wirt, zustand.einst.org);
const zeile = (svg, t) => `<div><svg width="44" height="24" viewBox="0 0 44 24">${svg}</svg>${sicher(t)}</div>`,
  linie = c =>
    `<path d="M3 12H41" stroke="${c.f}" stroke-width="${Math.min(8, c.w * 1.3)}" stroke-linecap="round"${c.d ? ` stroke-dasharray="${c.d.map(v => v * 1.5).join(' ')}"` : ''}/>`,
  rasterName = k => (k.raster >= 1000 ? k.raster / 1000 + ' km' : `${k.raster} × ${k.raster} m`);
function legende(k) {
  const { zeichen, hydranten, wege } = legendenInhalt(k, blattSicht(k)),
    l = zeichen.map(z =>
      z === 'zufahrt'
        ? zeile(
            '<path d="M42 12L16 7.5V16.5Z" fill="#e30613" stroke="#111"/><circle cx="12" cy="12" r="10" fill="#e30613" stroke="#111"/>',
            'Zufahrt, Spitze zeigt die Fahrtrichtung'
          )
        : zeile(`<image href="${symBild(z).url}" x="10" y="0" width="24" height="24"/>`, zName(z))
    );
  if (hydranten) l.push(zeile(`<circle cx="22" cy="12" r="7" fill="${HYDRANT}"/>`, 'Hydrant'));
  if (k.raster)
    l.push(
      zeile(
        `<rect x="8" y="3" width="28" height="18" fill="none" stroke="${RASTERFARBE}" stroke-width="1.5"/>`,
        'BORS-Raster ' + rasterName(k)
      )
    );
  return `${l.length ? `<h3>Legende</h3><div class="liste">${l.join('')}</div>` : ''}${
    wege.length
      ? `<h3 class="wege">Wege, befahrbar für</h3><div class="liste">${wege.map(n => zeile(linie(KLASSEN[n]), KLASSEN[n].name)).join('')}</div>`
      : ''
  }<p class="ohne">Wege ohne Farbe sind nicht beurteilt.</p>`;
}
const skizze = k => zustand.SKIZZE && k.skizze !== false && zustand.SKIZZE,
  bild = (titel, b) => `<h3>${titel}</h3><div class="skizze" style="background-image:url(${b})"></div>`;
// Ungefaltet: schmale Spalte wie auf dem Feuerwehrplan
function schmal(k, eng, mitBild) {
  const q = mitBild && skizze(k);
  return `<div class="spalte wald${eng}">${plankopf({
    ort: 'Einsatzplanung',
    gross: sicher(k.name),
    art: sicher(k.titel || 'Waldbrandkarte'),
    unter: k.notiz ? k.notiz.split('\n') : [],
    nord: nordpfeil,
    mst: k.massstab,
    pmm: pmm(k),
    spalten: [['Grösse', k.format], ['Stand', datumCH(heute())], ...(k.raster ? [['BORS-Raster', rasterName(k)]] : [])]
  })}<div class="karte fach">${legende(k)}</div>${q ? `<div class="karte fach">${bild('Schadenplatzorganisation', q.bild)}</div>` : ''}</div><div class="quelle">${quellen(k, druckSicht(k)).map(sicher).join(' | ')}</div>`;
}
/* Gefaltet: Jedes Teil füllt seine eigene Faltfläche, mit 5 mm Luft zum Falz. 1 Titelseite, 2 Legende, 3 Schadenplatz */
function faltseiten(k, eng, mitBild) {
  const f = FORMATE[k.format],
    [n, m] = f.falt,
    b = (f.w / MM / n) * PMM,
    h = (f.h / MM / m) * PMM,
    teil = (i, klasse, html) =>
      `<div class="karte ${klasse}" style="left:26px;width:${b - 52}px;top:${i * h + 26}px;height:${h - 52}px">${html}</div>`,
    q = skizze(k);
  return `<div class="falt wald${eng}">${teil(
    0,
    'titel',
    plankopf({
      ort: 'Einsatzplanung',
      gross: sicher(k.name),
      art: sicher(k.titel || 'Waldbrandkarte'),
      unter: k.notiz ? k.notiz.split('\n') : [],
      nord: nordpfeil,
      mst: k.massstab,
      spalten: [
        ['Grösse', k.format === 'gross' ? f.name : k.format],
        ['Stand', datumCH(heute())],
        ...(k.raster ? [['BORS-Raster', rasterName(k)]] : [])
      ]
    })
  )}${teil(
    1,
    'fach legendenseite',
    `<div class="oben">${legende(k)}</div>${m === 2 && mitBild ? bild('Schadenplatzorganisation', q.bild) : ''}<p class="quellen">${quellen(k, blattSicht(k)).map(sicher).join('<br>')}</p>`
  )}${m > 2 && q ? teil(2, 'fach', bild('Schadenplatzorganisation', q.quer)) : ''}</div>`;
}
// {html, b, h, pmm}: Spalte und Masse des Blatts in Punkten
export function spalteHtml(k) {
  const f = FORMATE[k.format],
    p = pmm(k),
    [b, h] = [f.w, f.h].map(v => (v / MM) * p);
  if (gefaltet(k)) {
    // 1 Punkt Spielraum: scrollHeight ist gerundet
    const fertig = mitBild =>
        spalte.messen(
          eng => faltseiten(k, eng, mitBild),
          b,
          h,
          h / f.falt[1] - 51,
          w => w.querySelector('.legendenseite').scrollHeight
        ),
      mit = f.falt[1] === 2 && skizze(k) && fertig(true);
    return { ...(mit?.passt ? mit : fertig(false)), b, h, pmm: p };
  }
  // Der Schadenplatz kommt nur dazu, wenn unter der Legende noch Platz ist
  const mit = skizze(k) && spalte.messen(eng => schmal(k, eng, true), b, h, h - 56);
  return { ...(mit?.passt ? mit : spalte.messen(eng => schmal(k, eng), b, h, h - 56)), b, h, pmm: p };
}
export function spalteZeigen(k) {
  const { html, b, h } = spalteHtml(k);
  spalte.zeigen(html, b, h);
  return b;
}
export function massbalken(S, V, u) {
  const mpp = V.mpp,
    L = [100, 200, 250, 500, 1000, 2000].filter(n => n / mpp < 220 * u).pop() || 50,
    w = L / mpp,
    X = V.w - w - 16,
    Y = V.h - 14;
  S.flaeche(
    [
      [X - 10, Y - 22],
      [V.w, Y - 22],
      [V.w, V.h],
      [X - 10, V.h]
    ],
    '#ffffff'
  );
  S.linie(
    [
      [X, Y - 6],
      [X, Y],
      [X + w, Y],
      [X + w, Y - 6]
    ],
    '#111111',
    1.6
  );
  S.text(L + ' m', X + w / 2, Y - 10, 10, '#111111', { ohne: 1 });
}
export async function pdfErstellen(k, aufloesung = 3) {
  const f = FORMATE[k.format],
    F = druckFeld(k),
    V = druckSicht(k),
    c = await hintergrund(k, V, aufloesung),
    d = new jsPDF({ unit: 'pt', format: [f.w, f.h], orientation: 'landscape', compress: true });
  d.internal.events.subscribe('putPage', () => d.internal.write(geoAngaben(k, F, V)));
  const S0 = pdfStift(d);
  d.saveGraphicsState();
  d.rect(F.x, F.y, F.w, F.h, null);
  d.clip();
  d.discardPath();
  d.addImage(c.toDataURL('image/jpeg', 0.88), 'JPEG', F.x, F.y, F.w, F.h, 'karte', 'NONE');
  // Kartenfeld verschieben: alle Punkte um F.x/F.y
  const v = p => [p[0] + F.x, p[1] + F.y],
    S = {
      linie: (p, ...r) => S0.linie(p.map(v), ...r),
      flaeche: (p, ...r) => S0.flaeche(p.map(v), ...r),
      kreis: (a, b, ...r) => S0.kreis(a + F.x, b + F.y, ...r),
      text: (t, a, b, ...r) => S0.text(t, a + F.x, b + F.y, ...r),
      bild: (t, a, b, ...r) => S0.bild(t, a + F.x, b + F.y, ...r)
    };
  zeichneInhalt(S, V, k, groesse(k));
  d.restoreGraphicsState();
  faltmarken(S0, k);
  return new Blob([await mitSpalte(d.output('arraybuffer'), k)], { type: 'application/pdf' });
}
// Legt die Spalte über die Karte. Gedruckt wird sie im unsichtbaren Fenster des Programms, mit durchsichtigem Grund.
async function mitSpalte(karte, k) {
  if (!spalte.bereit) await spalteBereit($('spalte'));
  const { PDFDocument } = window.PDFLib,
    f = FORMATE[k.format],
    { html, b, h, pmm } = spalteHtml(k),
    seite = await druckseite(
      {
        b: (f.w / MM).toFixed(2),
        h: (f.h / MM).toFixed(2),
        // Ein Haar kleiner als das Papier, sonst entsteht durch Runden eine zweite Seite
        html: `<div class="plan" style="width:${b - 1}px;height:${h - 2}px;zoom:${96 / 25.4 / pmm}">${html}</div>`
      },
      { org: zustand.einst.org, css: spalte.css + 'body{background:none}' }
    ),
    p = await PDFDocument.load(karte),
    [e] = await p.embedPdf(new Uint8Array(await auftrag('drucken', seite))),
    s = p.getPage(0);
  s.drawPage(e, { x: 0, y: s.getHeight() - e.height });
  p.setTitle(`${k.titel || 'Waldbrandkarte'} ${k.name}`);
  p.setAuthor(orgName());
  p.setCreator('Plan118');
  p.setProducer('Plan118');
  // Ohne Objektströme, damit auch einfache Karten-Apps die Lage finden
  return p.save({ useObjectStreams: false });
}
export const pdfName = k => `${k.titel || 'Waldbrandkarte'}_${k.name}`.replace(/[^\p{L}\p{N}_-]+/gu, '_') + '.pdf';
