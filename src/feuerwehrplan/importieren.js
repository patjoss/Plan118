/* ---------- Feuerwehrplan aus einer ausgefüllten Vorlage (gemeinsam/einlesen.js) ----------
   Ein Feuerwehrplan gehört immer zu einem Einsatzplan. Nach dem Lesen folgt darum das gewohnte Fenster zum Anlegen. */
import { importFenster, zahlwort } from '../gemeinsam/importfenster.js';
import { nachWgs84 } from '../teile/kartenblatt.js';
import { SYM } from '../teile/signaturen.js';
import { FLAECHEN, LINIEN, TEXTE } from '../teile/zeichen.js';
import { funkVorlage, neuDialog } from './abschnitte.js';
import { neueId } from './grund.js';

const zeichen = () => Object.entries(SYM).filter(([k, s]) => k !== 'objekt' && s.z && !k.startsWith('v')),
  namen = o => Object.fromEntries(Object.entries(o).map(([k, x]) => [k, x.name]));

const vorlageInhalt = () => ({
  anleitung: [
    'Ein Feuerwehrplan zeigt auf einem oder mehreren Blättern A3, wie der Einsatz an einem Objekt organisiert ist: Fahrzeuge, Leitungen, Plätze und Sperren. Er gehört zu einem Einsatzplan. Steht dessen Nummer im Dokument, kommt sie zu «einsatzplan», zum Beispiel 8000-0001.',
    '«abschnitte» sind die Einsatzabschnitte. Ihr «funk» ist der Name eines Eintrags aus «funk». Alles Gezeichnete kann mit «abschnitt» zu einem davon gehören, sonst bleibt das Feld leer.',
    'Jedes Blatt zeigt alles oder nur die genannten Abschnitte.',
    'Aus einem PDF ohne Koordinaten lassen sich Lagen nicht sicher ablesen. Dann füllst du nur Funk, Abschnitte und Blätter aus und zählst in deiner Antwort auf, was noch zu zeichnen ist.'
  ],
  auswahl: {
    zeichen: Object.fromEntries(zeichen().map(([k, s]) => [k, s.name])),
    linien: namen(LINIEN),
    flaechen: namen(FLAECHEN),
    texte: Object.keys(TEXTE)
  },
  beispiele: {
    abschnitte: [{ name: 'Abschnitt Nord', funk: 'Feuerwehr' }],
    blaetter: [{ titel: 'Schadenplatzorganisation', abschnitte: [] }],
    zeichen: [{ typ: 'tlf', ort: [2672010, 1251020], drehung: 90, text: 'TLF', abschnitt: 'Abschnitt Nord' }],
    linien: [
      {
        typ: 'schlauch',
        punkte: [
          [2672010, 1251020],
          [2672060, 1251040]
        ],
        text: '',
        abschnitt: ''
      }
    ],
    flaechen: [
      {
        typ: 'gefahr',
        punkte: [
          [2672000, 1251000],
          [2672040, 1251000],
          [2672040, 1251030]
        ],
        text: '',
        abschnitt: ''
      }
    ],
    texte: [{ typ: 'weiss', ort: [2672010, 1251060], text: 'Warteraum', abschnitt: '' }]
  },
  plan: {
    einsatzplan: '',
    funk: funkVorlage().map(([name, kanal]) => ({ name, kanal })),
    abschnitte: [],
    blaetter: [{ titel: 'Schadenplatzorganisation', abschnitte: [] }],
    zeichen: [],
    linien: [],
    flaechen: [],
    texte: []
  }
});

function lesen(p, L) {
  const FORMEN = ['zeichen', 'linien', 'flaechen', 'texte'];
  L.nur(p, ['einsatzplan', 'funk', 'abschnitte', 'blaetter', ...FORMEN], 'Feuerwehrplan');
  const funk = L.liste(p.funk, 'Funk', 40)
      .map(f => L.objekt(f, 'Funk'))
      .map(f => ({ id: neueId(), name: L.zeile(f.name, 'Funk', 80), kanal: L.zeile(f.kanal, 'Funk', 40) }))
      .filter(f => f.name || f.kanal),
    finde = (l, v, name) => {
      const n = L.zeile(v, name),
        x = n && l.find(y => y.name.toLowerCase() === n.toLowerCase());
      if (n && !x) L.hinweis(`${name}: «${n}» ist nicht aufgeführt, weggelassen`);
      return x ? x.id : '';
    },
    abschnitte = L.liste(p.abschnitte, 'Abschnitte', 40)
      .map(a => L.objekt(a, 'Abschnitte'))
      .map(a => ({
        id: neueId(),
        name: L.zeile(a.name, 'Abschnitte', 80),
        funk: finde(funk, a.funk, 'Funk der Abschnitte')
      }))
      .filter(a => a.name),
    zuAbschnitt = v => finde(abschnitte, v, 'Abschnitt'),
    blaetter = L.liste(p.blaetter, 'Blätter', 30)
      .map(b => L.objekt(b, 'Blätter'))
      .map(b => ({
        titel: L.zeile(b.titel, 'Blätter', 80) || 'Blatt',
        abschnitte: L.liste(b.abschnitte, 'Blätter').map(zuAbschnitt).filter(Boolean)
      })),
    elemente = [],
    dazu = (o, x) =>
      elemente.push({
        id: neueId(),
        abschnitt: zuAbschnitt(o.abschnitt),
        ...x,
        ...(x.text === '' ? { text: undefined } : {})
      });
  for (const z of L.liste(p.zeichen, 'Zeichen', 500)) {
    const o = L.objekt(z, 'Zeichen'),
      typ = L.wahl(
        o.typ,
        'Zeichen',
        zeichen().map(([k]) => k),
        ''
      ),
      ort = L.ort(o.ort, 'Zeichen');
    if (!typ || !ort) continue;
    const [lon, lat] = nachWgs84(ort);
    dazu(o, {
      art: 'sym',
      typ,
      lon,
      lat,
      rot: L.zahl(o.drehung, 'Drehung', -360, 360, 0),
      text: SYM[typ].text ? L.zeile(o.text, 'Zeichen', 20) : ''
    });
  }
  for (const [feld, name, art, arten, n] of [
    ['linien', 'Linien', 'linie', LINIEN, 2],
    ['flaechen', 'Flächen', 'flaeche', FLAECHEN, 3]
  ])
    for (const z of L.liste(p[feld], name, 300)) {
      const o = L.objekt(z, name),
        typ = L.wahl(o.typ, name, Object.keys(arten), ''),
        pts = L.orte(o.punkte, name, n)?.map(nachWgs84);
      if (!typ || !pts) continue;
      const d = arten[typ];
      dazu(o, {
        art,
        typ,
        pts,
        text: L.zeile(o.text, name, 120),
        ...(art === 'linie' ? { kurve: !!d.kurve, mass: !!d.mass, hoeheZeigen: false } : {})
      });
    }
  for (const z of L.liste(p.texte, 'Texte', 300)) {
    const o = L.objekt(z, 'Texte'),
      ort = L.ort(o.ort, 'Texte'),
      text = L.text(o.text, 'Texte', 400);
    if (!ort || !text) continue;
    const [lon, lat] = nachWgs84(ort);
    dazu(o, { art: 'text', stil: L.wahl(o.typ, 'Texte', Object.keys(TEXTE), 'weiss'), text, lon, lat });
  }
  const nr = L.zeile(p.einsatzplan, 'Einsatzplan', 40).replace(/^(EP|FP)[-_ ]/i, '');
  return {
    titel: 'Feuerwehrplan' + (nr ? ' zu ' + nr : ''),
    punkte: [
      zahlwort(funk.length, 'Funkkanal', 'Funkkanäle'),
      zahlwort(abschnitte.length, 'Abschnitt', 'Abschnitte'),
      zahlwort(blaetter.length, 'Blatt', 'Blätter'),
      elemente.length ? zahlwort(elemente.length, 'Element', 'Elemente') + ' gezeichnet' : 'Noch nichts gezeichnet',
      'Den Einsatzplan dazu wählst du im nächsten Schritt'
    ],
    anlegen: () => neuDialog(false, { nr, funk, abschnitte, mehr: { elemente, blaetter } })
  };
}
export const importieren = () =>
  importFenster({
    art: 'feuerwehrplan',
    was: 'ein Entwurf mit Funk, Abschnitten und Blättern',
    inhalt: vorlageInhalt,
    lesen
  });
