/* Alle Blätter des Plans als HTML: Interventionskarte, Schutzgüterkarte, Auftragsblätter, Ablauf, Mittel, Meldeweg, Verlauf.
   Karteninhalt nach der Vorlage «Einsatzplan Hochwasser» des AWEL Kanton Zürich. */
import css from './blatt.css?text';
import { a4, alsDaten, deckseite, druckseite, mit, trennseite } from '../gemeinsam/druckblatt.js';
import { punktIn } from '../teile/kartenblatt.js';
import { orgName } from '../teile/organisation.js';
import {
  PMM,
  legendeFeld as F,
  legendeHtml as legende,
  legendeLinie as L,
  plankopf,
  plankopfCss,
  wappen
} from '../teile/plankopf.js';
import { richtungen, zeiger } from '../teile/zeiger.js';
import { EINGEDOLT, GRENZE, WASSER, alsSvg, namen, pfeile, sicher, strichBei } from './karte.js';
import { BEWERTUNG, auftraegeZu, bedarf, erledigt, nummern, personalJePhase, vorschlaegeVon } from './plan.js';
import { aufbauzeit, zeitText } from './ausbildung.js';
import { QUELLE } from './quellen.js';
import { EHQ_FARBE, EREIGNISSE, HINTERGRUND, PHASEN, REGEN, STUFEN, stufe } from './stufen.js';
import { ZEICHEN, zeichenAdresse } from './zeichen.js';
import { datumCH, heute, zeilen } from './grund.js';
import { zustand } from './zustand.js';

export const FARBE_ANTWORT = { '': '#1766c2', ja: '#17803d', nein: '#6b7280', ort: '#b45309' };
// Quadrate mit Nummer, am Bildschirm und auf der Karte für den Workshop
export const vorschlagMarken = (l, P, { r = 11, farbe, nr = (v, i) => i + 1, an = () => false }) =>
  l
    .map((v, i) => {
      const [x, y] = P(v.p),
        da = an(v),
        q = da ? r + 4 : r;
      return `<g data-id="${sicher(v.id)}" class="vorschlag"><rect x="${x - q}" y="${y - q}" width="${2 * q}" height="${2 * q}" rx="5" fill="${farbe(v)}" stroke="${da ? '#16181d' : '#fff'}" stroke-width="${da ? 3 : 1.5}"/><text x="${x}" y="${y + r * 0.41}" text-anchor="middle" font-size="${r * 1.09}" font-weight="700" fill="#fff">${nr(v, i)}</text></g>`;
    })
    .join('');
export const FORMATE = { A3: [420, 297], A2: [594, 420], A1: [841, 594], A0: [1189, 841] };
export const MASSSTAEBE = [2500, 5000, 7500, 10000];
export const blattSicht = d => {
  const [b, h] = FORMATE[d.blatt.format];
  return { m: d.blatt.m || d.mitte, mpp: d.blatt.mst / 1000 / PMM, w: b * PMM, h: h * PMM };
};
// Kleinstes Blatt, auf das die ganze Gemeinde passt. Lieber ein kleinerer Massstab als ein Blatt grösser als A1.
export function blattFuer(g) {
  for (const mst of MASSSTAEBE.slice(1))
    for (const format of ['A3', 'A2', 'A1']) {
      const [b, h] = FORMATE[format].map(x => (x * mst) / 1000);
      // Die Karte hat ringsum 150 m Rand
      if (g[2] - g[0] - 250 <= b && g[3] - g[1] - 250 <= h) return { format, mst };
    }
  return { format: 'A0', mst: 10000 };
}
export const umbruch = t => zeilen(t).map(sicher).join('<br>');
export const phaseCss = p => `--p:${PHASEN[p].farbe};--s:${PHASEN[p].schrift}`;
export const phaseBg = p => `background:${PHASEN[p].farbe};color:${PHASEN[p].schrift}`;

/* ---------- Legende ---------- */
const punkt = f =>
  `<path d="M2 14L16 5L20 13Z" fill="${f}" stroke="#111"/><circle cx="24" cy="8" r="7" fill="${f}" stroke="#111"/>`;
// Beim Starkregen ist die unterste Stufe nicht geladen
export const tiefen = d => legende((d.tiefe === 'regen' ? REGEN.slice(2) : STUFEN.slice(1)).map(([t, f]) => [F(f), t])),
  // Beim Extremhochwasser heisst die blaue Fläche: nass, aber ohne Angabe der Tiefe
  ehq = d => (d.tiefe === 'regen' ? [] : [[F(EHQ_FARBE), d.tiefe === 1000 ? 'EHQ, Tiefe offen' : 'Überflutung EHQ']]),
  gewaesser = d =>
    legende([
      ...ehq(d),
      ...(d.fliesspfeile ? [['<path d="M4 7H22V2L34 9L22 16V11H4Z" fill="#1c2f9c"/>', 'Fliessweg']] : []),
      [L(WASSER, 4), 'Fliessgewässer offen'],
      [L(EINGEDOLT, 3.5, '7 4'), 'Fliessgewässer eingedolt']
    ]);
export const NORD =
  '<svg class="nord" width="40" height="58" viewBox="0 0 44 64"><path d="M22 0L42 60L22 48L2 60Z" fill="#16181d"/><path d="M22 8L22 44L8 54Z" fill="#fff"/></svg>';

/* ---------- Karten ---------- */
export const NR_GROESSE = 27;
const kopf = (d, art, nr) =>
  plankopf({
    ort: d.gemeinde.name,
    gross: 'Einsatzplanung<br>Hochwasser',
    art,
    unter: d.organe,
    ...d.blatt,
    davor: [['Plan-Nr.', nr]],
    angaben: [
      ['Gez.', d.gezeichnet],
      ['Kont.', d.kontrolliert]
    ]
  });
export function kartenblatt(d, k, art, nr, svg, unten) {
  const V = blattSicht(d);
  return {
    b: FORMATE[d.blatt.format][0],
    h: FORMATE[d.blatt.format][1],
    html: `<div class="plan" style="width:${V.w}px;height:${V.h}px"><svg width="${V.w}" height="${V.h}" viewBox="0 0 ${V.w} ${V.h}">${svg(V)}</svg>${kopf(d, art, nr)}${unten}<div class="quelle">${sicher(QUELLE)}, Stand der Daten ${datumCH(k.datum)}</div></div>`
  };
}
export const beschriftet = (k, V, belegt) =>
  namen(k.baeche, V, { gr: 17, farbe: '#123a55', hoch: 8, belegt }) +
  (V.mpp < 0.8 ? namen(k.strassen, V, { gr: 12, belegt }) : '');
// Zeiger für alle Punkte. Wer keine eigene Richtung hat, bekommt eine freie.
export function zeigerAlle(l, V, werte) {
  const P = punktIn(V),
    q = l.map(x => P(x.p)),
    frei = richtungen(q, werte.l);
  return l.map((x, i) => zeiger(q[i], { ...werte, ...x.bild, w: x.w ?? frei[i] })).join('');
}
export function auftragPunkte(d) {
  const n = nummern(d);
  return d.auftraege
    .filter(a => a.p && !a.zu)
    .map(a => ({
      id: a.id,
      p: a.p,
      w: a.w,
      bild: { nr: n[a.id], farbe: PHASEN[a.phase].farbe, schrift: PHASEN[a.phase].schrift }
    }));
}
export const schutzPunkte = d =>
  d.schutz
    .filter(s => s.p)
    .map((s, i) => ({ id: s.id, p: s.p, w: s.w, bild: { nr: String(i + 1), farbe: '#ffffff', dunkel: true } }));
const inZwei = (l, ab) =>
  l.length > ab ? [l.slice(0, Math.ceil(l.length / 2)), l.slice(Math.ceil(l.length / 2))] : [l];

function interventionskarte(d, k) {
  const n = nummern(d),
    zeile = a =>
      `<tr><td><span class="nr" style="${phaseBg(a.phase)};font-size:14px">${n[a.id]}</span></td><td>${PHASEN[a.phase].name}</td><td><b>${sicher(a.titel)}</b></td><td>${sicher(a.quelle)}</td></tr>`,
    // Aufträge des Kommandos stehen direkt unter dem, zu dem sie gehören
    l = d.auftraege.filter(a => !a.zu).flatMap(a => [a, ...d.auftraege.filter(b => b.zu === a.id)]),
    sp = inZwei(l, 30);
  return kartenblatt(
    d,
    k,
    'Interventionskarte',
    1,
    V =>
      alsSvg(k, V, { tiefe: d.tiefe, routen: d.routen, strich: strichBei(V.mpp) }) +
      (d.fliesspfeile ? pfeile(k, V) : '') +
      beschriftet(k, V, []) +
      zeigerAlle(auftragPunkte(d), V, { l: 90, r: NR_GROESSE }),
    `<div class="karte unten">${NORD}<div class="legende"><h3>Legende</h3><h4>Interventionen</h4>${legende([...Object.values(PHASEN).map(p => [punkt(p.farbe), 'Phase ' + p.name]), ...(d.routen.length ? [[L('#111', 3.5), 'Notfallroute']] : [])])}<h4>${HINTERGRUND[d.tiefe]}</h4>${tiefen(d)}<h4>Überflutung und Gewässer</h4>${gewaesser(d)}${legende([[L(GRENZE, 4), 'Gemeindegrenze']])}</div>${
      l.length
        ? `<div style="padding-right:50px"><h3>Interventionen</h3><div class="spalten">${sp.map(x => `<table class="tb" style="width:${sp.length > 1 ? 560 : 610}px"><tr><th>Auftrag</th><th>Phase</th><th>Beschrieb</th><th>Gefahrenquelle</th></tr>${x.map(zeile).join('')}</table>`).join('')}</div></div>`
        : ''
    }</div>`
  );
}
function schutzgueterkarte(d, k) {
  const l = d.schutz.filter(s => s.p),
    zeile = s =>
      `<tr><td><span class="nr" style="font-size:13px">${l.indexOf(s) + 1}</span></td><td><b>${sicher(s.name)}</b></td></tr>`;
  return kartenblatt(
    d,
    k,
    'Schutzgüterkarte',
    2,
    V =>
      alsSvg(k, V, { tiefe: 0, routen: d.routen, strich: strichBei(V.mpp) }) +
      beschriftet(k, V, []) +
      zeigerAlle(schutzPunkte(d), V, { l: 72, r: 21 }),
    `<div class="karte unten">${NORD}<div class="legende"><h3>Legende</h3>${legende([['<path d="M2 14L16 5L20 13Z"/><circle cx="25" cy="8" r="7" fill="#fff" stroke="#111"/>', 'Schutzgut'], ...(d.routen.length ? [[L('#111', 3.5), 'Notfallroute']] : []), [F(EHQ_FARBE), 'Überflutung EHQ'], [L(WASSER, 4), 'Fliessgewässer offen'], [L(EINGEDOLT, 3.5, '7 4'), 'Fliessgewässer eingedolt'], [L(GRENZE, 4), 'Gemeindegrenze']])}</div>${
      l.length
        ? `<div style="padding-right:50px"><h3>Schutzgüter</h3><div class="spalten">${inZwei(l, 16)
            .map(
              x =>
                `<table class="tb" style="width:370px"><tr><th>Nr.</th><th>Schutzgut</th></tr>${x.map(zeile).join('')}</table>`
            )
            .join('')}</div></div>`
        : ''
    }</div>`
  );
}

/* Schutzgüter über den Wassertiefen. Rot umrandet sind die Hotspots, blau, was schon geschützt ist. */
const RISIKO = [
  ['hotspot', 'Hotspot', '#c8102e', 7],
  ['', 'Noch nicht bewertet', '#16181d', 2.5],
  ['tragbar', 'Tragbar', '#2f8f46', 4]
];
const SCHUTZBLAU = '#1766c2';
function risikokarte(d, k) {
  const l = d.schutz.filter(s => s.p),
    n = nummern(d),
    rand = s => RISIKO.find(r => r[0] === (s.bewertung || '')) || RISIKO[1],
    kreis = (s, x, y, r) =>
      `${s.vorhanden ? `<circle cx="${x}" cy="${y}" r="${r + 7}" fill="none" stroke="${SCHUTZBLAU}" stroke-width="4"/>` : ''}<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" stroke="${rand(s)[2]}" stroke-width="${rand(s)[3]}"/>`,
    hot = l.filter(s => s.bewertung === 'hotspot'),
    was = s =>
      auftraegeZu(d, s)
        .map(a => `Auftrag ${n[a.id]}`)
        .join(', ') || (s.grund ? 'Keine Intervention' : 'Noch offen'),
    zeile = s =>
      `<tr><td><span class="nr" style="font-size:13px;box-shadow:0 0 0 2.5px ${RISIKO[0][2]}">${l.indexOf(s) + 1}</span></td><td><b>${sicher(s.name)}</b></td><td>${was(s)}</td></tr>`;
  return kartenblatt(
    d,
    k,
    'Risikokarte',
    3,
    V => {
      const P = punktIn(V);
      return (
        alsSvg(k, V, { tiefe: d.tiefe, routen: d.routen, strich: strichBei(V.mpp) }) +
        beschriftet(k, V, []) +
        // Hotspots zuletzt, damit sie obenauf liegen
        [...l]
          .sort((a, b) => (a.bewertung === 'hotspot') - (b.bewertung === 'hotspot'))
          .map(s => {
            const [x, y] = P(s.p).map(z => +z.toFixed(1));
            return `${kreis(s, x, y, 19)}<text x="${x}" y="${y + 7}" text-anchor="middle" font-size="19" font-weight="700" fill="#16181d">${l.indexOf(s) + 1}</text>`;
          })
          .join('')
      );
    },
    `<div class="karte unten">${NORD}<div class="legende"><h3>Schutzgüter</h3>${legende([
      ...RISIKO.map(([, t, f, b]) => [
        `<circle cx="19" cy="9" r="7" fill="#fff" stroke="${f}" stroke-width="${Math.min(b, 4)}"/>`,
        t
      ]),
      [`<circle cx="19" cy="9" r="7" fill="none" stroke="${SCHUTZBLAU}" stroke-width="2.5"/>`, 'Hat Gebäudeschutz'],
      ...(d.routen.length ? [[L('#111', 3.5), 'Notfallroute']] : [])
    ])}<h4>${HINTERGRUND[d.tiefe]}</h4>${tiefen(d)}<h4>Gewässer</h4>${gewaesser({ ...d, fliesspfeile: '' })}</div>${
      hot.length
        ? `<div style="padding-right:50px"><h3>Hotspots</h3><div class="spalten">${inZwei(hot, 16)
            .map(
              x =>
                `<table class="tb" style="width:430px"><tr><th>Nr.</th><th>Schutzgut</th><th>Massnahme</th></tr>${x.map(zeile).join('')}</table>`
            )
            .join('')}</div></div>`
        : ''
    }</div>`
  );
}

/* ---------- A4 ---------- */
const kopfA4 = (d, titel, unter) =>
  `<div class="rot bk">${wappen()}<div><b>Einsatzplanung Hochwasser</b><br>${sicher(orgName())}, ${sicher(d.gemeinde.name)}</div><div><b>${sicher(titel)}</b><br>${sicher(unter || '')}</div></div>`;
const fuss = () => `<div class="fu">${mit()}<span>Stand ${datumCH(heute())}</span></div>`;
export const seite = (d, titel, unter, innen, stil = '') =>
  `<div class="a4" style="${stil}">${kopfA4(d, titel, unter)}${innen}${fuss()}</div>`;

const ZEICHEN_GR = 24;
export function zeichenSvg(P, a, adresse) {
  const bild = (sym, p, id) => {
    const [x, y] = P(p),
      g = ZEICHEN_GR;
    return `<image href="${adresse(sym)}" x="${(x - g / 2).toFixed(1)}" y="${(y - g / 2).toFixed(1)}" width="${g}" height="${g}" data-id="${sicher(id)}"/>`;
  };
  return (
    a.zeichen.map(z => bild(z.sym, z.p, z.id)).join('') +
    a.posten
      .map((q, i) => {
        if (!q.p) return '';
        const [x, y] = P(q.p);
        return `${bild('beobachten', q.p, q.id)}<text x="${(x + 15).toFixed(1)}" y="${(y + 5).toFixed(1)}" font-size="13.5" font-weight="600" fill="#1c2f9c" class="hof">Posten ${i + 1}</text>`;
      })
      .join('')
  );
}
// Ausschnitt, der alles zeigt, was zum Auftrag gehört
export function auftragSicht(a, w, h) {
  const l = [a.p, ...a.zeichen.map(z => z.p), ...a.posten.map(p => p.p)].filter(Boolean);
  if (!l.length) return null;
  const x = l.map(p => p[0]),
    y = l.map(p => p[1]),
    b = Math.max(...x) - Math.min(...x),
    hoch = Math.max(...y) - Math.min(...y);
  return {
    m: [(Math.max(...x) + Math.min(...x)) / 2, (Math.max(...y) + Math.min(...y)) / 2],
    mpp: Math.max(300 / w, (b * 1.45) / w, (hoch * 1.45) / h),
    w,
    h
  };
}
const masse = a =>
  [+a.laenge > 0 && `Länge ${+a.laenge} m`, +a.hoehe > 0 && `Höhe ${+a.hoehe} m`].filter(Boolean).join(', ');
async function auftragsblatt(plan, k, a, foto) {
  const d = a.tiefe ? { ...plan, tiefe: a.tiefe } : plan,
    n = nummern(d)[a.id],
    p = PHASEN[a.phase],
    V = auftragSicht(a, 726, 400),
    mitBild = a.posten.length > 0,
    bilder = {},
    fotos = [
      ...a.posten.map((q, i) => ({ ...q, name: `Posten ${i + 1}` })),
      ...(a.bilder || []).map((q, i) => ({ ...q, name: `Bild ${i + 1}` }))
    ];
  for (const s of new Set([...a.zeichen.map(z => z.sym), ...(mitBild ? ['beobachten'] : [])]))
    bilder[s] = await alsDaten(zeichenAdresse(s));
  const titel = (t, x) =>
      `<div class="t"><span class="gn">${n}</span><div>${sicher(t)}</div><span class="ph">${x || 'Phase ' + p.name}</span></div>`,
    z = (t, i) => (i ? `<div class="z"><b>${t}</b><div>${i}</div></div>` : ''),
    u = (t, i) => (i ? `<div class="u"><b>${t}</b><span>${i}</span></div>` : ''),
    womit = [
      a.personal && `Personal: ${sicher(a.personal)} AdF`,
      a.wer && `Zuständig: ${sicher(a.wer)}`,
      a.material && 'Material: ' + zeilen(a.material).map(sicher).join(', '),
      masse(a),
      aufbauzeit(a) && `Aufbauzeit: ${zeitText(aufbauzeit(a), datumCH)}`
    ]
      .filter(Boolean)
      .join('<br>'),
    karte = V
      ? `<div class="km"><svg viewBox="0 0 ${V.w} ${V.h}">${alsSvg(k, V, { tiefe: d.tiefe, routen: d.routen, strich: strichBei(V.mpp) })}${namen(k.baeche, V, { gr: 12, farbe: '#123a55', hoch: 6 })}${namen(k.strassen, V, { gr: 12 })}${zeichenSvg(punktIn(V), a, s => bilder[s])}</svg></div>
<div class="lg"><div><b>Legende</b><br>${HINTERGRUND[d.tiefe]}</div><div class="legende wt">${tiefen(d)}</div><div class="legende">${legende(
          [...ehq(d), [L(WASSER, 4), 'Gewässer offen'], [L(EINGEDOLT, 3.5, '7 4'), 'Gewässer eingedolt']]
        )}</div>${
          Object.keys(bilder).length
            ? `<div class="legende">${Object.entries(bilder)
                .slice(0, 4)
                .map(([s, b]) => `<div><span class="sig"><img src="${b}" alt=""></span>${sicher(ZEICHEN[s])}</div>`)
                .join('')}</div>`
            : ''
        }</div>`
      : '',
    // Vier Fotos pro Seite
    seiten = [];
  for (let i = 0; i < fotos.length; i += 4) seiten.push(fotos.slice(i, i + 4));
  const blatt = `Auftragsblatt ${n}`,
    alle = seiten.length + 1;
  let html = seite(
    d,
    blatt,
    `Seite 1 von ${alle}`,
    `${titel(a.titel || 'Auftrag')}${karte}<div class="b">${z('Absicht', umbruch(a.absicht))}${z('Auftrag', u('Was', umbruch(a.was)) + u('Wo', umbruch(a.wo)) + u('Womit', womit))}${z('Besonderes', umbruch(a.besonderes))}${z('Sicherheit', umbruch(a.sicherheit))}${z('Standort Material', umbruch(a.standort))}</div>`,
    phaseCss(a.phase)
  );
  for (const [i, l] of seiten.entries()) {
    const daten = await Promise.all(l.map(q => (q.foto ? foto(q.foto) : '')));
    html += seite(
      d,
      blatt,
      `Seite ${i + 2} von ${alle}`,
      `${titel(mitBild ? (a.bilder?.length ? 'Posten und Bilder' : 'Posten') : 'Bilder vom Ort')}<div class="fs">${l
        .map(
          (q, j) =>
            `<div class="fk"><div class="fo">${daten[j] ? `<img src="${daten[j]}" alt="">` : 'Kein Foto'}</div><p><span class="pill" style="${phaseBg(a.phase)}">${q.name}</span><br>${umbruch(q.text)}</p></div>`
        )
        .join('')}</div>`,
      phaseCss(a.phase)
    );
  }
  return a4(html);
}
function ablauf(d) {
  const n = nummern(d),
    karte = a =>
      `<div class="ak"><span class="gn" style="${phaseBg(a.phase)}">${n[a.id]}</span><div><i>${a.zu ? 'KDO-Auftrag' : 'Auftrag'}</i>${sicher(a.titel)}</div></div>`,
    liste = l => `<ul>${l.map(t => `<li>${sicher(t)}</li>`).join('')}</ul>`,
    phase = p => {
      const l = d.auftraege.filter(a => a.phase === p),
        ohne = l.filter(a => !a.meldung && !a.von),
        gruppen = new Map();
      for (const a of l.filter(a => !ohne.includes(a))) {
        const g = `${a.von}|${a.meldung}`;
        gruppen.set(g, [...(gruppen.get(g) || []), a]);
      }
      return `<section class="phase" style="${phaseCss(p)}"><header>Phase ${PHASEN[p].name}</header><div class="in"><div class="ob"><div><h4>Auslöser</h4>${liste(d.phasen[p].ausloeser)}</div><svg width="20" height="32"><path d="M4 4L16 16L4 28" fill="none" stroke="${PHASEN[p].farbe}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg><div><h4>Kommandogespräch und Entscheid</h4>${liste(d.phasen[p].entscheid)}</div></div>${
        ohne.length ? `<h4>Interventionen</h4><div class="ra">${ohne.map(karte).join('')}</div>` : ''
      }${
        gruppen.size
          ? `<h4${ohne.length ? ' style="margin-top:10px"' : ''}>Meldung löst Intervention aus</h4>${[
              ...gruppen.values()
            ]
              .map(
                g =>
                  `<div class="zw"><div class="me"><b>Meldung${n[g[0].von] ? ' Auftrag ' + n[g[0].von] : ''}</b>${g[0].meldung ? '<br>' + sicher(g[0].meldung) : ''}</div><div class="li"></div><div class="al${g.length > 1 ? ' mehr' : ''}">${g.map(a => `<div>${karte(a)}</div>`).join('')}</div></div>`
              )
              .join('')}`
          : ''
      }</div></section>`;
    };
  return a4(
    `<div class="a4 ablauf">${kopfA4(d, 'Ablauf', 'Phasen und Auslöser')}<div class="gr"><b>Normalzustand</b> Beobachtung der allgemeinen Wetterlage</div>${phase('gelb')}<div class="auf">Aufgebot Feuerwehr</div>${phase('orange')}${phase('rot')}${fuss()}</div>`
  );
}
// Lange Tabellen auf mehrere Seiten verteilen
export function tabellen(d, titel, unter, kopfzeile, l, { je = 26, davor = '', danach = '', art = '' } = {}) {
  let html = '';
  for (let i = 0; i === 0 || i < l.length; i += je)
    html += seite(
      d,
      titel,
      unter,
      `<div class="inhalt ${art}">${i ? '' : davor}<table class="tb"><tr>${kopfzeile.map(t => `<th>${t}</th>`).join('')}</tr>${l
        .slice(i, i + je)
        .join('')}</table>${i + je >= l.length ? danach : ''}</div>`
    );
  return a4(html);
}
const mittelblatt = d => {
  const p = personalJePhase(d);
  return tabellen(
    d,
    'Mittel und Personal',
    'Bedarf aus allen Aufträgen',
    ['Mittel', 'Bedarf', 'Bestand', ''],
    bedarf(d).map(
      m =>
        `<tr><td>${sicher(m.name)}</td><td>${m.n}</td><td>${m.da ?? ''}</td><td>${m.da != null && m.da < m.n ? `<span class="knapp">${m.n - m.da} fehlen</span>` : ''}</td></tr>`
    ),
    {
      davor: `<h3>Personal</h3><table class="tb"><tr>${Object.keys(PHASEN)
        .map(q => `<td><span class="pill" style="${phaseBg(q)}">Phase ${PHASEN[q].name}</span> <b>${p[q]} AdF</b></td>`)
        .join(
          ''
        )}${d.personal ? `<td>Verfügbar: <b>${sicher(d.personal)} AdF</b></td>` : ''}</tr></table><h3>Material</h3>`
    }
  );
};
// Nach der Vorlage des Kantons: je Auftrag Material, Masse, Standort, wer und wie lange
const mitteltabelle = d => {
  const n = nummern(d);
  return tabellen(
    d,
    'Mitteltabelle',
    'Mittel und Zeit je Auftrag',
    ['Nr.', 'Auftrag', 'Material', 'Länge', 'Höhe', 'Standort', 'Wer', 'Minuten'],
    d.auftraege.map(a => {
      const z = aufbauzeit(a);
      return `<tr><td><span class="nr" style="${phaseBg(a.phase)};font-size:12px">${n[a.id]}</span></td><td><b>${sicher(a.titel)}</b></td><td>${zeilen(a.material).map(sicher).join('<br>')}</td><td>${+a.laenge > 0 ? +a.laenge + ' m' : ''}</td><td>${+a.hoehe > 0 ? +a.hoehe + ' m' : ''}</td><td>${sicher(a.standort)}</td><td>${sicher(a.wer || 'Feuerwehr')}${a.personal ? `<br>${sicher(a.personal)} AdF` : ''}</td><td>${z ? z.min + (z.am ? ' ✓' : '') : ''}</td></tr>`;
    }),
    {
      je: 11,
      art: 'mitteltabelle',
      danach: '<p class="klein">✓ heisst: in einer Übung gemessen. Ohne Zeichen ist die Zeit geschätzt.</p>'
    }
  );
};
const meldeweg = d =>
  tabellen(
    d,
    'Meldeweg',
    'Wer macht was',
    ['Stelle', 'Aufgabe'],
    d.meldeweg.filter(z => z[0]).map(z => `<tr><td><b>${sicher(z[0])}</b></td><td>${sicher(z[1])}</td></tr>`),
    {
      danach:
        '<p style="margin-top:22px;color:#59616c">Telefonnummern stehen nur in der zentralen Kontaktliste. So gibt es keine veralteten Nummern in diesem Plan.</p>'
    }
  );
const schutzliste = d => {
  const zelle = ([text, farbe]) =>
    `<td><span class="pill" style="background:${farbe};font-size:11px;padding:2px 7px;white-space:nowrap">${text}</span></td>`;
  return tabellen(
    d,
    'Schutzgüter',
    'Wassertiefe und Bewertung',
    ['Nr.', 'Schutzgut', ...Object.values(EREIGNISSE), 'Bewertung'],
    d.schutz.map(
      (s, i) =>
        `<tr><td>${i + 1}</td><td><b>${sicher(s.name)}</b><br>${[s.passieren, s.nicht, s.tun, s.vorhanden && 'Gebäudeschutz: ' + s.vorhanden, s.grund && 'Keine Intervention: ' + s.grund].filter(Boolean).map(sicher).join('<br>')}</td>${Object.keys(
          EREIGNISSE
        )
          .map(q => zelle(stufe(s.t, q)))
          .join('')}<td style="white-space:nowrap">${BEWERTUNG[s.bewertung]}</td></tr>`
    ),
    { je: 9 }
  );
};
const formular = d =>
  tabellen(
    d,
    'Verlauf',
    'Zum Ausfüllen',
    ['Zeit', 'Meldung oder Entscheid', 'Wer'],
    Array(22).fill('<tr class="linie"><td style="width:80px"></td><td></td><td style="width:130px"></td></tr>')
  );
export const verlauf = d =>
  tabellen(
    d,
    'Verlauf',
    `Einsatz ab ${zeit(d.einsatz.start)}`,
    ['Zeit', 'Meldung oder Entscheid', 'Wer'],
    d.einsatz.log.map(
      z =>
        `<tr><td style="white-space:nowrap">${zeit(z.t)}</td><td>${sicher(z.text)}</td><td>${sicher(z.von)}</td></tr>`
    ),
    { je: 24 }
  );
export const zeit = t =>
  new Date(t).toLocaleString('de-CH', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const deckblatt = d =>
  a4(
    deckseite({
      wappen: wappen(),
      titel: 'Einsatzplanung<br>Hochwasser',
      unter: sicher(d.gemeinde.name),
      klein: `${sicher(orgName())}<br>Stand ${datumCH(heute())}`
    })
  );
const register = (d, nr, titel) => a4(trennseite(nr, sicher(titel), fuss()));

/* Alle Blätter in der Reihenfolge des Ordners. foto: Kennung → Bild als Daten */
export function blaetter(d, k, foto) {
  const n = nummern(d),
    von = p =>
      d.auftraege
        .filter(a => a.phase === p)
        .map(a => ({
          id: a.id,
          name: `Auftragsblatt ${n[a.id]}, ${a.titel || 'ohne Titel'}`,
          datei: `Aufträge/Auftrag ${n[a.id]} ${a.titel}`,
          machen: () => auftragsblatt(d, k, a, foto)
        }));
  return [
    { reg: 'Übersicht und Phasen', l: [{ id: 'ablauf', name: 'Ablauf', datei: 'Ablauf', machen: () => ablauf(d) }] },
    {
      reg: 'Meldeweg und Kontakte',
      l: [{ id: 'meldeweg', name: 'Meldeweg', datei: 'Meldeweg', machen: () => meldeweg(d) }]
    },
    {
      reg: 'Karten und Schutzgüter',
      l: [
        {
          id: 'karte',
          name: 'Interventionskarte',
          datei: 'Interventionskarte',
          machen: () => interventionskarte(d, k)
        },
        {
          id: 'schutzkarte',
          name: 'Schutzgüterkarte',
          datei: 'Schutzgüterkarte',
          machen: () => schutzgueterkarte(d, k)
        },
        ...(d.schutz.length
          ? [
              { id: 'risiko', name: 'Risikokarte', datei: 'Risikokarte', machen: () => risikokarte(d, k) },
              { id: 'schutz', name: 'Liste der Schutzgüter', datei: 'Schutzgüter', machen: () => schutzliste(d) }
            ]
          : [])
      ]
    },
    ...Object.entries(PHASEN).map(([p, x]) => ({ reg: `Aufträge Phase ${x.name}`, l: von(p) })),
    {
      reg: 'Mittel und Personal',
      l: [
        { id: 'mittel', name: 'Mittel und Personal', datei: 'Mittel und Personal', machen: () => mittelblatt(d) },
        ...(d.auftraege.length
          ? [{ id: 'mitteltabelle', name: 'Mitteltabelle', datei: 'Mitteltabelle', machen: () => mitteltabelle(d) }]
          : [])
      ]
    },
    {
      reg: 'Verlauf und Formulare',
      l: [{ id: 'formular', name: 'Verlauf, leeres Formular', datei: 'Verlauf Formular', machen: () => formular(d) }]
    }
  ].map((g, i) => ({ ...g, nr: i + 1 }));
}
/* Für die Besprechung: Karte und Liste mit allen Vorschlägen. Sie gehören nie zum Dossier. */
export function workshop(d, k) {
  const l = vorschlaegeVon(d, k),
    ANTWORT = ['ja', 'nein', 'ort'],
    zelle = s =>
      `<td class="st" style="background:${STUFEN[s || 0][1]}">${s ? STUFEN[s][0].replace(' bis ', '–').replace(/ m$/, '') : '–'}</td>`,
    zeile = (v, i) =>
      `<tr><td><span class="qu">${i + 1}</span></td><td><b>${sicher(v.name)}</b><br>${sicher(v.text)}</td>${[30, 100, 300].map(q => zelle(v.t?.[q])).join('')}${v.t?.[1000] || !v.t?.ohne ? zelle(v.t?.[1000]) : `<td class="st" style="background:${EHQ_FARBE}">nass</td>`}${ANTWORT.map(a => `<td class="ka"><i>${d.antworten[v.id] === a ? '×' : ''}</i></td>`).join('')}<td class="no">${sicher(
        d.auftraege
          .filter(a => erledigt(a, v.id))
          .map(a => a.titel)
          .join(', ')
      )}</td></tr>`;
  return {
    reg: 'Workshop, nicht im Dossier',
    l: [
      {
        id: 'ws-karte',
        name: 'Workshop, Karte mit allen Vorschlägen',
        machen: () =>
          kartenblatt(
            d,
            k,
            'Workshop',
            'W',
            V =>
              alsSvg(k, V, { tiefe: d.tiefe, routen: d.routen, strich: strichBei(V.mpp) }) +
              beschriftet(k, V, []) +
              vorschlagMarken(l, punktIn(V), { r: 13, farbe: v => FARBE_ANTWORT[d.antworten[v.id] || ''] }),
            `<div class="karte unten">${NORD}<div class="legende"><h3>Vorschläge</h3>${legende(
              [
                ['', 'Offen'],
                ['ja', 'Ja, Problem'],
                ['nein', 'Nein'],
                ['ort', 'Vor Ort prüfen']
              ].map(([a, t]) => [`<rect x="10" y="0" width="18" height="18" rx="4" fill="${FARBE_ANTWORT[a]}"/>`, t])
            )}</div><div class="legende"><h3>${HINTERGRUND[d.tiefe]}</h3>${tiefen(d)}</div><div class="legende"><h3>Gewässer</h3>${gewaesser(d)}</div></div>`
          )
      },
      {
        id: 'ws-liste',
        name: 'Workshop, Liste zum Ausfüllen',
        machen: () =>
          tabellen(
            d,
            'Workshop',
            'Wo sind Probleme zu erwarten?',
            ['Nr.', 'Stelle', 'HQ30', 'HQ100', 'HQ300', 'EHQ', 'Ja', 'Nein', 'Ort', 'Massnahme, Bemerkung'],
            l.map(zeile),
            {
              je: 12,
              art: 'workshop',
              davor:
                '<p class="klein">Die Nummern stehen auch auf der Karte. Wassertiefen in Metern. «Ort» heisst: vor Ort prüfen.</p>'
            }
          )
      }
    ]
  };
}
export const deckblaetter = { deckblatt, register };

export const dokument = blatt => druckseite(blatt, { org: zustand.einst.org, css: plankopfCss + css });
