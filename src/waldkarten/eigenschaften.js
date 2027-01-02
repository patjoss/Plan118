/* ---------- Eigenschaften rechts ---------- */
import { ebenenFelder } from '../teile/ebenen/felder.js';
import { markeFelder } from '../teile/ortsmarke.js';
import { faltMass, ganz, hintergrundWechseln, merke, quelleText, setModus, titel } from './bearbeiten.js';
import { FORMATE, gefaltet } from './druck.js';
import { bors, laenge } from './geo.js';
import { $, datumCH, el, lauf, melde } from './grund.js';
import { BASIS } from './grundkarten.js';
import { katWahl } from './kategorien.js';
import { onlineWahl } from './werkzeug.js';
import { vorschauAn, vorschauZeigen } from './vorschau.js';
import { ART, einteilen, nachbarn, stempel, verbinden } from './wege.js';
import { loeschen, male } from './zeichenflaeche.js';
import { zName } from './zeichnen.js';
import { zustand } from './zustand.js';
import { ausw, eing, haken, knopf } from '../gemeinsam/felder.js';

export function eigenschaften() {
  if (zustand.k)
    $('eigen').replaceChildren(
      ...(zustand.wahl?.g ? wegFelder(zustand.wahl) : zustand.wahl ? zeichenFelder(zustand.wahl) : kartenFelder())
    );
}
function wegFelder(s) {
  const L = laenge(s.g);
  return [
    el('h3', {}, s.name || (s.eigen ? 'Eigener Weg' : 'Weg')),
    el(
      'p',
      { className: 'daten' },
      `${Math.round(L)} m`,
      ...(s.art != null && ART[s.art] ? [`, ${ART[s.art]}`] : []),
      ...(s.belag === 200 ? [', Naturbelag'] : s.belag === 100 ? [', Hartbelag'] : []),
      ...(s.sperre ? [el('br'), 'Allgemeine Verkehrsbeschränkung'] : [])
    ),
    ausw('Befahrbar für', [['', 'nicht beurteilt'], ...katWahl()], s.k || '', v => {
      merke();
      zustand.wahl = einteilen(s, v) || null;
      eigenschaften();
      male();
    }),
    ...(s.roh
      ? []
      : [
          el(
            'label',
            {},
            'Bemerkung, z. B. Breite, Gewicht, Schlüssel',
            el('textarea', {
              rows: 3,
              value: s.text || '',
              oninput(e) {
                merke(s.id + 'text');
                s.text = e.target.value;
                stempel(s);
              }
            })
          ),
          el('p', { className: 'klein' }, `Stand ${datumCH(s.t)}${s.von ? ' von ' + s.von : ''}`),
          el(
            'div',
            { className: 'knoepfe' },
            knopf('Heute geprüft', () => {
              merke();
              stempel(s);
              eigenschaften();
              melde('Als geprüft vermerkt.');
            }),
            ...nachbarn(s)
              .filter(o => o.k === s.k)
              .slice(0, 2)
              .map(o =>
                knopf('Verbinden mit ' + Math.round(laenge(o.g)) + ' m', () => {
                  merke();
                  zustand.wahl = verbinden(s, o);
                  eigenschaften();
                  male();
                })
              )
          )
        ]),
    el(
      'div',
      { className: 'knoepfe' },
      knopf('Hier teilen …', () => setModus('teilen')),
      ...(s.roh ? [] : [knopf(s.eigen ? 'Löschen' : 'Zurücksetzen', loeschen)])
    )
  ];
}
function zeichenFelder(z) {
  const a = (n, v) => {
    merke(z.id + n);
    z[n] = v;
    stempel(z);
    male();
  };
  return [
    el('h3', {}, zName(z.typ)),
    el('p', { className: 'daten' }, 'Feld ', el('b', {}, bors(z.p, 20))),
    z.typ === 'text'
      ? el(
          'label',
          {},
          'Text',
          el('textarea', {
            rows: 3,
            value: z.nr,
            oninput(e) {
              a('nr', e.target.value);
            }
          })
        )
      : eing(z.typ === 'zufahrt' || z.typ === 'hydrant' ? 'Nummer' : 'Beschriftung', z.nr, v => a('nr', v), {
          maxLength: 30
        }),
    ...(z.typ === 'zufahrt'
      ? [
          el(
            'label',
            {},
            'Richtung',
            el('input', {
              type: 'range',
              min: 0,
              max: 359,
              value: z.rot || 0,
              oninput(e) {
                a('rot', +e.target.value);
              }
            })
          )
        ]
      : []),
    ...(z.lp
      ? [
          knopf('Nummer wieder beim Pfeil', () => {
            merke();
            delete z.lp;
            stempel(z);
            eigenschaften();
            male();
          })
        ]
      : []),
    el(
      'label',
      {},
      'Grösse',
      el('input', {
        type: 'range',
        min: 0.2,
        max: 2.5,
        step: 0.05,
        value: z.gr || 1,
        oninput(e) {
          a('gr', +e.target.value);
        }
      })
    ),
    el('p', { className: 'klein' }, 'Gilt für alle Karten.'),
    el('div', { className: 'knoepfe' }, knopf('Löschen', loeschen))
  ];
}
function kartenFelder() {
  const a = (n, v) => {
      merke('k' + n);
      zustand.k[n] = v;
      male();
    },
    M = [1000, 2000, 2500, 3000, 4000, 5000, 6000, 7500, 8000, 10000, 12500, 15000, 20000, 25000];
  return [
    el('h3', {}, 'Karte'),
    eing('Name', zustand.k.name, v => {
      a('name', v);
      titel();
    }),
    eing('Titel', zustand.k.titel, v => a('titel', v), { placeholder: 'Waldbrandkarte oder Befahrbarkeitskarte' }),
    el(
      'div',
      { className: 'zwei' },
      ausw(
        'Massstab',
        [...new Set([...M, zustand.k.massstab])].sort((x, y) => x - y).map(m => [m, '1:' + m]),
        zustand.k.massstab,
        v => {
          a('massstab', +v);
          ganz();
        }
      ),
      ausw(
        'Format',
        Object.entries(FORMATE).map(([n, f]) => [n, f.name]),
        zustand.k.format,
        v => {
          a('format', v);
          delete zustand.k.falten;
          ganz();
          eigenschaften();
        }
      )
    ),
    el(
      'div',
      { className: 'knoepfe' },
      knopf(
        'Ausschnitt verschieben',
        lauf(async () => {
          if (vorschauAn) await vorschauZeigen(false);
          setModus('rahmen');
        })
      )
    ),
    ...(FORMATE[zustand.k.format].falt
      ? [
          haken(
            `Zum Falten einteilen (${FORMATE[zustand.k.format].falt.join(' × ')} Felder zu ${faltMass(zustand.k)} mm)`,
            gefaltet(zustand.k),
            v => {
              a('falten', v);
              vorschauAn ? 0 : ganz();
            }
          )
        ]
      : []),
    ausw(
      'Hintergrund',
      ['hell', 'basemap', 'osm', 'landes', 'luft'].map(n => [n, BASIS[n].name]),
      zustand.k.basis,
      v => {
        a('basis', v);
        hintergrundWechseln();
        eigenschaften();
      }
    ),
    ...(/^(hell|basemap)$/.test(zustand.k.basis)
      ? [
          haken('Orts- und Strassennamen', zustand.k.namen !== false, v => {
            a('namen', v);
            hintergrundWechseln();
          })
        ]
      : []),
    ...ebenenFelder(zustand.k.ebenen, v => {
      a('ebenen', v);
      quelleText();
      eigenschaften();
    }),
    el('h3', {}, 'BORS-Raster'),
    ausw(
      'Feldgrösse',
      [
        [0, 'kein Raster'],
        [20, '20 m'],
        [100, '100 m'],
        [1000, '1 km']
      ],
      zustand.k.raster || 0,
      v => a('raster', +v)
    ),
    ausw(
      'Beschriftung',
      [
        ['voll', 'Ganz (H2 W0 C5)'],
        ['kurz', 'Kurz (C5), Kilometerfeld gross']
      ],
      zustand.k.rasterText || 'voll',
      v => a('rasterText', v)
    ),
    ausw(
      'Lage der Beschriftung',
      [
        ['oben', 'Oben im Feld'],
        ['mitte', 'In der Mitte']
      ],
      zustand.k.rasterLage || 'oben',
      v => a('rasterLage', v)
    ),
    el('h3', {}, 'Anzeigen'),
    ...katWahl()
      .concat([
        ['zufahrt', 'Zufahrten'],
        ['hydrant', 'Hydranten']
      ])
      .map(([n, t]) =>
        haken(t, !(zustand.k.aus || []).includes(n), v =>
          a('aus', v ? (zustand.k.aus || []).filter(x => x !== n) : [...(zustand.k.aus || []), n])
        )
      ),
    ...(zustand.SKIZZE ? [haken('Eigenes Bild', zustand.k.skizze !== false, v => a('skizze', v))] : []),
    el(
      'label',
      {},
      'Grösse der Linien und Zeichen',
      el('input', {
        type: 'range',
        min: 0.5,
        max: 2,
        step: 0.05,
        value: zustand.k.gr || 1,
        oninput(e) {
          a('gr', +e.target.value);
        }
      })
    ),
    el(
      'label',
      {},
      'Notiz auf der Karte',
      el('textarea', {
        rows: 2,
        value: zustand.k.notiz || '',
        oninput(e) {
          a('notiz', e.target.value);
        }
      })
    ),
    el('h3', {}, 'Online-Seite'),
    haken('Auf der Online-Seite zeigen', zustand.k.online !== false, lauf(onlineWahl)),
    ...(zustand.k.online === false
      ? []
      : markeFelder({
          marke: zustand.k.marke,
          von: 'In der Mitte der Karte',
          start: () => zustand.k.mitte,
          zeichen: 'karte',
          geaendert(m) {
            a('marke', m);
            eigenschaften();
          }
        }))
  ];
}
