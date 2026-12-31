/* ---------- Einsatzinformation aus einer ausgefüllten Vorlage (gemeinsam/einlesen.js) ---------- */
import { importFenster, zahlwort } from '../gemeinsam/importfenster.js';
import { SYM } from '../teile/signaturen.js';
import { angefasst } from './editor.js';
import { eingabe } from './eingabe.js';
import { neueId } from './grund.js';
import { ARTEN, DURCHFAHRT } from './texte.js';
import { neueInfo } from './werkzeug.js';
import { zeitFehler, zeitraum } from './zeit.js';
import { FORMEN, SIGNALE } from './zeichnen.js';

const vorlageInhalt = () => ({
  anleitung: [
    'Eine Einsatzinformation meldet der Feuerwehr eine Strassensperrung, eine Baustelle oder einen Anlass. Betrifft das Dokument mehrere, nimm die Sperrung, die für die Zufahrt am wichtigsten ist, und nenne die anderen in deiner Antwort.',
    '«ab» und «bis» sind Schweizer Ortszeit, zum Beispiel 2027-01-11T07:00. Steht keine Uhrzeit im Dokument, gilt der ganze Tag: 00:00 bis 23:59.',
    '«durchfahrt» meint die Durchfahrt für Feuerwehrfahrzeuge, nicht für den übrigen Verkehr. Ist das im Dokument unklar, wähle «zu».',
    '«zufahrt» sagt, wie die Feuerwehr trotzdem hinkommt.'
  ],
  auswahl: {
    art: ARTEN,
    durchfahrt: Object.fromEntries(Object.entries(DURCHFAHRT).map(([k, x]) => [k, x.name])),
    formen: Object.fromEntries(Object.entries(FORMEN).map(([k, x]) => [k, x.name])),
    zeichen: Object.fromEntries(SIGNALE.map(k => [k, SYM[k].name]))
  },
  beispiele: {
    formen: [
      {
        typ: 'strecke',
        punkte: [
          [2672000, 1251000],
          [2672080, 1251020]
        ]
      }
    ],
    zeichen: [{ typ: 'vfahrverbot', ort: [2672000, 1251000], drehung: 0 }],
    texte: [{ text: 'Baustelle', ort: [2672040, 1251030] }]
  },
  plan: {
    art: 'sperrung',
    titel: '',
    ab: '',
    bis: '',
    ort: '',
    durchfahrt: 'zu',
    zufahrt: '',
    grund: '',
    auskunft: '',
    formen: [],
    zeichen: [],
    texte: []
  }
});

function lesen(p, L) {
  const inhalt = vorlageInhalt();
  L.nur(p, Object.keys(inhalt.plan), 'Einsatzinformation');
  const formen = [];
  for (const f of L.liste(p.formen, 'Formen', 100)) {
    const o = L.objekt(f, 'Formen'),
      typ = L.wahl(o.typ, 'Formen', Object.keys(FORMEN), ''),
      g = typ && L.orte(o.punkte, FORMEN[typ].name, FORMEN[typ].punkte);
    if (g) formen.push({ id: neueId(), typ, g });
  }
  for (const z of L.liste(p.zeichen, 'Zeichen', 100)) {
    const o = L.objekt(z, 'Zeichen'),
      sym = L.wahl(o.typ, 'Zeichen', SIGNALE, ''),
      ort = L.ort(o.ort, 'Zeichen'),
      rot = L.zahl(o.drehung, 'Drehung', 0, 360, 0);
    if (sym && ort) formen.push({ id: neueId(), typ: 'zeichen', sym, p: ort, ...(rot ? { rot } : {}) });
  }
  for (const z of L.liste(p.texte, 'Texte', 100)) {
    const o = L.objekt(z, 'Texte'),
      text = L.text(o.text, 'Texte', 200),
      ort = L.ort(o.ort, 'Texte');
    if (text && ort) formen.push({ id: neueId(), typ: 'text', p: ort, text });
  }
  const d = {
    art: L.wahl(p.art, 'Art', Object.keys(ARTEN), 'sperrung'),
    titel: L.zeile(p.titel, 'Titel', 80),
    ab: L.zeit(p.ab, 'Von'),
    bis: L.zeit(p.bis, 'Bis'),
    ort: L.zeile(p.ort, 'Ort'),
    durchfahrt: L.wahl(p.durchfahrt, 'Durchfahrt', Object.keys(DURCHFAHRT), 'zu'),
    zufahrt: L.text(p.zufahrt, 'Zufahrt', 1000),
    grund: L.zeile(p.grund, 'Grund', 300),
    auskunft: L.zeile(p.auskunft, 'Auskunft', 300),
    formen
  };
  if (!p.durchfahrt) L.hinweis('Durchfahrt: steht nicht im Dokument, eingesetzt ist «Gesperrt»');
  // Was aus dem Dokument kommt, überschreibt kein Vorschlag
  d.selbst = { titel: !!d.titel, ort: !!d.ort, durchfahrt: true };
  const f = zeitFehler(d);
  if (f) L.hinweis(f);
  return {
    titel: d.titel,
    punkte: [
      zeitraum(d) || 'Noch ohne Zeitraum',
      d.ort,
      `Durchfahrt: ${DURCHFAHRT[d.durchfahrt].name}`,
      zahlwort(formen.length, 'Form auf der Karte', 'Formen auf der Karte') || 'Auf der Karte noch nichts eingezeichnet'
    ],
    async anlegen() {
      neueInfo(d);
      angefasst();
      if (!d.ort && formen.length) await eingabe.ort();
    }
  };
}
export const importieren = () =>
  importFenster({ art: 'einsatzinfo', was: 'ein Entwurf mit Zeitraum und Angaben', inhalt: vorlageInhalt, lesen });
