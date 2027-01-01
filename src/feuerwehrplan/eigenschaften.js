import { mitParzellen } from '../teile/ebenen/grund.js';
import { blattSichtFelder, sichtFelder } from './abschnitte.js';
import { blattReiter } from './blaetter.js';
import { borsBei, rasterFelder } from './bors.js';
import { schriftOrt, schriftzug } from './elemente.js';
import { pruefZeigen, pruefe, wasserFelder } from './extras.js';
import { BASIS, basisSetzen, basisVon } from './grundkarten.js';
import {
  ab,
  alsNummer,
  anzahlText,
  auf,
  laenge,
  masstab,
  schlaeuche,
  schlauchLaenge,
  setzeOrt,
  sicht,
  spur,
  vorz,
  zoomFuer
} from './geometrie.js';
import { $, datumCH, el, frage, heute, ichBin, lauf, melde } from './grund.js';
import { merke } from './plan.js';
import { hydrantBeschriften } from './swisstopo.js';
import { dirty } from './werkzeug.js';
import { duplizieren, loeschen } from './zeichenflaeche/befehle.js';
import { MASSSTAEBE, anpassen, blattOeffnen, kartePosition, karteStarten } from './zeichenflaeche/karte.js';
import { mehrereFelder } from './zeichenflaeche/mehrere.js';
import { male } from './zeichenflaeche/schirm.js';
import { verdeckte } from './spalte.js';
import { zustand } from './zustand.js';
import { ebenenFelder } from '../teile/ebenen/felder.js';
import { SYM } from '../teile/signaturen.js';
import { FLAECHEN, LINIEN } from '../teile/zeichen.js';
import { ausw, eing, haken, knopf } from '../gemeinsam/felder.js';

export function regler(name, wert, f, min = 0.5, max = 2) {
  return el(
    'label',
    {},
    name,
    el('input', {
      type: 'range',
      min,
      max,
      step: 0.05,
      value: wert,
      oninput(e) {
        f(+e.target.value);
      }
    })
  );
}
export function eigenschaften(fehler) {
  $('eigen').replaceChildren(
    ...(zustand.wahl ? elementFelder(zustand.wahl, fehler) : zustand.gewaehlt.length ? mehrereFelder() : blattFelder())
  );
}
function elementFelder(e, fehler) {
  const aendern = (k, v, neu) => {
      merke(e.id + k);
      e[k] = v;
      male();
      if (neu) eigenschaften();
    },
    d = e.art === 'sym' ? SYM[e.typ] : e.art === 'linie' ? LINIEN[e.typ] : e.art === 'flaeche' ? FLAECHEN[e.typ] : null,
    r = [el('h3', {}, d ? d.name : 'Text'), sichtFelder([e])];
  if (e.art === 'text') {
    r.push(
      el(
        'label',
        {},
        'Text, erste Zeile wird fett',
        el('textarea', {
          rows: 3,
          value: e.text,
          oninput(v) {
            aendern('text', v.target.value);
          }
        })
      ),
      ausw(
        'Aussehen',
        [
          ['weiss', 'Weiss mit Rahmen'],
          ['rot', 'Rot, z. B. Warteraum'],
          ['gelb', 'Gelb, z. B. Hinweis'],
          ['blau', 'Blau ohne Rahmen']
        ],
        e.stil,
        v => aendern('stil', v)
      ),
      haken('Zeiger auf den Plan', !!e.ziel, v => {
        const w = sicht(e, zustand.blatt),
          q = ab([w.lon, w.lat], zustand.blatt.karte);
        aendern('ziel', v ? auf([q[0] - 70, q[1] - 30], zustand.blatt.karte) : null, true);
      }),
      haken('Als Nummer, der Text steht links in der Liste', alsNummer(e), v => aendern('nummer', v, true))
    );
  }
  if (d?.text) r.push(eing('Beschriftung', e.text ?? d.text, v => aendern('text', v), { maxLength: d.max || 8 }));
  if (d?.dreh)
    r.push(
      el(
        'label',
        {},
        'Drehen',
        el('input', {
          type: 'range',
          min: 0,
          max: 359,
          value: sicht(e, zustand.blatt).rot || 0,
          oninput(v) {
            merke(e.id + 'rot');
            setzeOrt(e, { rot: +v.target.value });
            male();
          }
        })
      )
    );
  if (!e.pts) {
    const w = sicht(e, zustand.blatt),
      t = borsBei([w.lon, w.lat]);
    if (t) r.push(el('p', { className: 'klein' }, 'Führungsraster: ', el('b', {}, t)));
  }
  if (d?.kreis)
    r.push(
      eing('Radius in Metern', e.r || 50, v => +v > 0 && aendern('r', +v), {
        type: 'number',
        min: 5,
        max: 2000,
        step: 5
      }),
      el('div', { className: 'knoepfe' }, ...[25, 50, 100, 300].map(m => knopf(m + ' m', () => aendern('r', m, true)))),
      eing('Beschriftung', e.text || '', v => aendern('text', v), { maxLength: 30 })
    );
  if (d?.masse)
    r.push(
      el(
        'div',
        { className: 'zwei' },
        eing('Länge m', e.l || 11, v => +v > 0 && aendern('l', +v), { type: 'number', min: 1, max: 80 }),
        eing('Breite m', e.b || 6, v => +v > 0 && aendern('b', +v), { type: 'number', min: 1, max: 80 })
      )
    );
  if (e.art === 'linie' && d.mass) {
    const m = laenge(e),
      h = e.hoehe?.spur === spur(e) ? e.hoehe : null,
      s = schlauchLaenge();
    r.push(
      el(
        'p',
        { className: 'daten' },
        el('b', {}, `${Math.round(m)} Meter`),
        `${anzahlText(schlaeuche(m, s))} zu ${s} m, mit 10 % Reserve`,
        el('br'),
        h
          ? `Höhe am Ende ${vorz(h.diff)} m, höchster Punkt ${vorz(h.max)} m. Das sind rund ${(h.max / 10).toFixed(1)} bar nur für die Höhe.`
          : fehler || 'Höhe wird geholt …'
      ),
      haken('Länge und Schläuche auf den Plan', e.mass, v => aendern('mass', v)),
      haken('Höhe auf den Plan', !!e.hoeheZeigen, v => aendern('hoeheZeigen', v))
    );
  }
  if (e.art === 'linie' && d.mass) r.push(...wasserFelder(e, aendern));
  if (e.art === 'linie') r.push(haken('Geschwungen', !!e.kurve, v => aendern('kurve', v)));
  if (e.pts) {
    r.push(
      eing('Beschriftung', e.text, v => aendern('text', v), {
        placeholder: e.typ === 'abschnitt' ? 'leer: Name des Abschnitts' : ''
      }),
      ausw(
        'Farbe',
        [
          ['', 'Standard'],
          ['#0070c0', 'Blau'],
          ['#e30613', 'Rot'],
          ['#00943d', 'Grün'],
          ['#ee7f00', 'Orange'],
          ['#111111', 'Schwarz']
        ],
        e.farbe || '',
        v => aendern('farbe', v)
      )
    );
  }
  r.push(
    regler(e.pts ? 'Schriftgrösse' : 'Grösse', e.gr || 1, v => aendern('gr', v), 0.2, 3),
    ...(zustand.doc.blaetter.length > 1 && !e.nurBlatt && (!e.pts || schriftzug(e).length)
      ? [
          haken(
            e.pts ? 'Schrift hier an eigener Stelle' : 'Auf diesem Blatt eigene Lage',
            !!e.orte?.[zustand.blatt.id],
            v => {
              merke();
              e.orte ??= {};
              if (v)
                e.orte[zustand.blatt.id] = e.pts
                  ? { lp: auf(schriftOrt(e, zustand.blatt.karte), zustand.blatt.karte) }
                  : { lon: e.lon, lat: e.lat, rot: e.rot || 0 };
              else delete e.orte[zustand.blatt.id];
              male();
              eigenschaften();
            }
          )
        ]
      : [])
  );
  r.push(
    el(
      'div',
      { className: 'knoepfe' },
      ...(d?.name && e.typ === 'hydrant'
        ? [knopf('Beschriften', () => lauf(hydrantBeschriften)({ p: [e.lon, e.lat], nr: '' }))]
        : []),
      knopf('Duplizieren', duplizieren),
      knopf('Löschen', loeschen)
    )
  );
  return r;
}
function blattFelder() {
  const b = zustand.blatt,
    k = b.karte,
    aendern = (key, v) => {
      merke(b.id + key);
      b[key] = v;
      male();
    },
    m = masstab(k),
    unten = verdeckte(b).length,
    nah = MASSSTAEBE.find(n => Math.abs(n - m) / n < 0.004);
  const i = zustand.doc.blaetter.indexOf(b);
  return [
    el('h3', {}, 'Blatt'),
    eing('Titel', b.titel, v => {
      aendern('titel', v);
      blattReiter();
    }),
    ...(unten || !/^(grau|hell)$/.test(basisVon(k))
      ? [
          el(
            'div',
            { className: 'hinweiskasten' },
            el(
              'p',
              {},
              unten
                ? `${unten === 1 ? '1 Element liegt' : unten + ' Elemente liegen'} unter der Spalte links oder neben dem Blatt.`
                : 'Auf der grauen Karte treten die Zeichen besser hervor.'
            ),
            knopf('Blatt anpassen', () => anpassen(b)),
            el('p', { className: 'klein' }, 'Setzt die ruhige Karte und rückt alles in den freien Teil.')
          )
        ]
      : []),
    ausw(
      'Massstab auf A3',
      [...(nah ? [] : [['', `1:${Math.round(m)}`]]), ...MASSSTAEBE.map(n => [String(n), '1:' + n])],
      nah ? String(nah) : '',
      v => v && kartePosition({ zoom: zoomFuer(+v, k.lat) })
    ),
    ausw(
      'Karte',
      Object.entries(BASIS).map(([v, d]) => [v, d.name]),
      basisVon(k),
      v => {
        merke();
        basisSetzen(k, v);
        karteStarten();
        eigenschaften();
      }
    ),
    ...(k.basis === 'av'
      ? [
          haken('Parzellennummern', mitParzellen(k), v => {
            merke();
            k.parzellen = v;
            male();
          })
        ]
      : []),
    haken('Alle Hydranten zeigen', b.hydranten, v => aendern('hydranten', v)),
    ...rasterFelder(b),
    ...ebenenFelder(b.ebenen, v => {
      merke();
      b.ebenen = v;
      eigenschaften();
      male();
    }),
    regler('Grösse der Zeichen', b.gr, v => aendern('gr', v), 0.5, 1.8),
    ...blattSichtFelder(b),
    el(
      'div',
      { className: 'knoepfe' },
      ...(i > 0
        ? [
            knopf('Nach links', () => {
              merke();
              zustand.doc.blaetter.splice(i, 1);
              zustand.doc.blaetter.splice(i - 1, 0, b);
              blattReiter();
              eigenschaften();
            })
          ]
        : []),
      ...(zustand.doc.blaetter.length > 1
        ? [
            knopf(
              'Blatt löschen',
              lauf(async () => {
                if (
                  !(await frage(
                    `Blatt «${b.titel}» löschen? Die Zeichen der Abschnitte bleiben auf den anderen Blättern.`,
                    'Löschen'
                  ))
                )
                  return;
                merke();
                zustand.doc.blaetter = zustand.doc.blaetter.filter(x => x !== b);
                zustand.doc.elemente = zustand.doc.elemente.filter(e => e.nurBlatt !== b.id);
                blattOeffnen(zustand.doc.blaetter[Math.max(0, i - 1)]);
              })
            )
          ]
        : [])
    ),
    el('h3', {}, 'Freigabe'),
    el(
      'p',
      { className: 'daten' },
      zustand.doc.freigabe
        ? `Freigegeben am ${datumCH(zustand.doc.freigabe.datum)} von ${zustand.doc.freigabe.von}`
        : 'Noch nicht freigegeben. Das steht so im Plankopf.'
    ),
    el('div', { className: 'knoepfe' }, knopf('Plan prüfen', pruefZeigen)),
    ...(zustand.doc.freigabe
      ? []
      : [
          knopf(
            'Plan freigeben',
            lauf(async () => {
              if (!ichBin()) throw new Error('Bitte zuerst unter «Einstellungen», «Mein Name» deinen Namen eintragen.');
              const n = pruefe(zustand.doc).length;
              if (
                n &&
                !(await frage(
                  `Die Prüfung hat ${n === 1 ? '1 Hinweis' : n + ' Hinweise'}. Du siehst sie unter «Plan prüfen». Trotzdem freigeben?`,
                  'Trotzdem freigeben'
                ))
              )
                return;
              zustand.doc.freigabe = { von: ichBin(), datum: heute() };
              dirty();
              eigenschaften();
              melde('Freigegeben. Der Plan kann jetzt veröffentlicht werden.');
            })
          )
        ])
  ];
}
