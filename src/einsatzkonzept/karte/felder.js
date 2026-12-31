import { mitParzellen } from '../../teile/ebenen/grund.js';
import { borsBei, hydranten } from '../daten.js';
import { borsStufe, borsStufen, stufeName } from '../../teile/borsraster.js';
import { $, el } from '../grund.js';
import { GR, ausrichten, duplizieren, keMerke, keStapel, keWeg } from './befehle.js';
import { KE, keHolen, keMal, keWahl, keWahlen } from './editor.js';
import { BASEN, FARBEN, STRICHE, strichfarbe } from './grundkarten.js';
import { ebenenFelder } from '../../teile/ebenen/felder.js';
import { GEWAESSER } from '../../teile/gewaesser.js';
import { SYM } from '../../teile/signaturen.js';

const RICHTEN = [
  ['l', 'Links'],
  ['m', 'Mitte ↔', 'Mitten untereinander'],
  ['r', 'Rechts'],
  ['o', 'Oben'],
  ['z', 'Mitte ↕', 'Mitten nebeneinander'],
  ['u', 'Unten'],
  ['vx', 'Verteilen ↔', 'Waagrecht gleichmässig verteilen'],
  ['vy', 'Verteilen ↕', 'Senkrecht gleichmässig verteilen']
];
// Mehrere gewählt: was für alle zusammen geht
function mehrere(l) {
  const mitGr = l.filter(e => e.art !== 'gewaesser');
  return [
    el('h3', {}, `${l.length} Zeichen gewählt`),
    el(
      'div',
      { className: 'richten', role: 'group', ariaLabel: 'Ausrichten' },
      ...RICHTEN.filter(([w]) => w[0] !== 'v' || l.length > 2).map(([w, name, title]) =>
        el('button', { type: 'button', title: title || name + ' ausrichten', onclick: () => ausrichten(w) }, name)
      )
    ),
    el(
      'label',
      {},
      'Grösse für alle',
      el('input', {
        type: 'range',
        min: GR[0],
        max: GR[1],
        step: 0.05,
        value: mitGr[0]?.gr || 1,
        oninput(v) {
          keMerke('gr' + KE.gew);
          for (const e of mitGr) e.gr = +v.target.value;
          keMal();
        }
      })
    ),
    el(
      'div',
      { className: 'zeile' },
      el('button', { type: 'button', title: 'Ctrl+D', onclick: duplizieren }, 'Duplizieren'),
      el('button', { type: 'button', onclick: keWeg }, 'Löschen')
    )
  ];
}
export function keFeld() {
  const e = keWahl(),
    k = KE.k,
    f = [],
    set = (key, v) => {
      keMerke((e?.id || '') + key);
      e[key] = v;
      keMal();
    };
  if (KE.gew.length > 1) f.push(...mehrere(keWahlen()));
  else if (e) {
    const name =
      e.art === 'text'
        ? 'Beschriftung'
        : e.art === 'gewaesser'
          ? e.name || 'Gewässer'
          : e.art === 'sym'
            ? SYM[e.typ].name
            : STRICHE[e.typ][0];
    f.push(el('h3', {}, name));
    const feld = !k.eigen && e.art !== 'gewaesser' && borsBei(e.ziel || e.p || e.pts[0]);
    if (feld) f.push(el('p', { className: 'hilfe' }, 'Führungsraster: ', el('b', {}, feld)));
    if (e.art === 'text') {
      f.push(
        el(
          'label',
          {},
          'Text (erste Zeile fett)',
          el('textarea', {
            rows: 2,
            value: e.text,
            oninput(v) {
              set('text', v.target.value);
            }
          })
        ),
        el(
          'label',
          {},
          'Farbe',
          el(
            'select',
            {
              onchange(v) {
                set('stil', v.target.value);
              }
            },
            ...[
              ['rot', 'Rot'],
              ['gelb', 'Gelb'],
              ['weiss', 'Weiss'],
              ['schwarz', 'Schwarz']
            ].map(([a, b]) => el('option', { value: a, selected: a === e.stil }, b))
          )
        ),
        el(
          'label',
          { className: 'ck' },
          el('input', {
            type: 'checkbox',
            checked: !!e.ziel,
            onchange(v) {
              set('ziel', v.target.checked ? [e.p[0] - k.b * 0.06, e.p[1] - k.b * 0.05] : null);
            }
          }),
          'Linie zum Ort'
        ),
        e.ziel &&
          el(
            'label',
            { className: 'ck' },
            el('input', {
              type: 'checkbox',
              checked: e.punkt !== false,
              onchange(v) {
                set('punkt', v.target.checked);
              }
            }),
            'Punkt am Ort'
          )
      );
    } else {
      if (e.art === 'strich' || e.art === 'gewaesser')
        f.push(
          el(
            'label',
            {},
            'Farbe',
            el(
              'select',
              {
                onchange(v) {
                  set('farbe', v.target.value);
                }
              },
              ...FARBEN.map(([a, b]) => el('option', { value: a, selected: a === (strichfarbe(e) || GEWAESSER) }, b))
            )
          )
        );
      if (e.art === 'sym' && SYM[e.typ].text != null)
        f.push(
          el(
            'label',
            {},
            'Text im Zeichen',
            el('input', {
              value: e.text ?? '',
              placeholder: SYM[e.typ].text,
              maxLength: 12,
              oninput(v) {
                set('text', v.target.value);
              }
            })
          )
        );
      if (SYM[e.typ]?.dreh)
        f.push(
          el(
            'label',
            {},
            'Drehen',
            el('input', {
              type: 'range',
              min: 0,
              max: 359,
              value: e.rot || 0,
              oninput(v) {
                set('rot', +v.target.value);
              }
            })
          )
        );
      f.push(
        el(
          'label',
          {},
          'Bezeichnung in der Legende',
          el('input', {
            value: e.leg === '-' ? '' : e.leg || '',
            placeholder: name,
            disabled: e.leg === '-',
            oninput(v) {
              set('leg', v.target.value);
            }
          })
        ),
        el(
          'label',
          { className: 'ck' },
          el('input', {
            type: 'checkbox',
            checked: e.leg === '-',
            onchange(v) {
              set('leg', v.target.checked ? '-' : '');
              keFeld();
            }
          }),
          'Nicht in der Legende'
        )
      );
    }
    f.push(
      el(
        'label',
        {},
        e.art === 'gewaesser' ? 'Breite der Linie' : 'Grösse',
        el('input', {
          type: 'range',
          min: GR[0],
          max: GR[1],
          step: 0.05,
          value: e.gr || 1,
          oninput(v) {
            set('gr', +v.target.value);
          }
        })
      ),
      el(
        'div',
        { className: 'zeile' },
        e.art !== 'gewaesser' && el('button', { type: 'button', title: 'Ctrl+D', onclick: duplizieren }, 'Duplizieren'),
        el('button', { type: 'button', onclick: keWeg }, 'Löschen')
      )
    );
  } else {
    f.push(el('h3', {}, k.eigen ? 'Bild' : 'Karte'));
    if (!k.eigen)
      f.push(
        el(
          'label',
          {},
          'Hintergrund',
          el(
            'select',
            {
              onchange(v) {
                keMerke();
                k.basis = v.target.value;
                keFeld();
                keHolen();
              }
            },
            ...Object.entries(BASEN).map(([a, b]) => el('option', { value: a, selected: a === k.basis }, b[0]))
          )
        ),
        ...(k.basis === 'av'
          ? [
              el(
                'label',
                { className: 'ck' },
                el('input', {
                  type: 'checkbox',
                  checked: mitParzellen(k),
                  onchange(v) {
                    keMerke();
                    k.parzellen = v.target.checked;
                    keHolen();
                  }
                }),
                ' Parzellennummern'
              )
            ]
          : []),
        el(
          'label',
          {},
          'Breite des Ausschnitts',
          el(
            'select',
            {
              onchange(v) {
                keMerke();
                k.b = +v.target.value;
                keMal();
                keHolen();
              }
            },
            ...[...new Set([150, 200, 300, 500, 800, 1200, 2000, 3000, 5000, Math.round(k.b)])]
              .sort((a, b) => a - b)
              .map(n =>
                el('option', { value: n, selected: n === Math.round(k.b) }, n >= 1000 ? n / 1000 + ' km' : n + ' m')
              )
          )
        )
      );
    if (!k.eigen) {
      const st = borsStufe(k),
        da = borsStufen.filter(s => s.m < 26000 || s === st);
      f.push(
        el(
          'label',
          { className: 'ck' },
          el('input', {
            type: 'checkbox',
            checked: !!k.hyd,
            onchange(v) {
              keMerke();
              k.hyd = v.target.checked;
              keFeld();
              keMal();
            }
          }),
          'Hydranten zeigen'
        ),
        k.hyd &&
          !hydranten.length &&
          el(
            'p',
            { className: 'hilfe' },
            'Es sind noch keine Hydranten eingerichtet. Das geht unter «Einstellungen», «Hydranten».'
          ),
        el(
          'label',
          {},
          'BORS-Führungsraster',
          el(
            'select',
            {
              onchange(v) {
                keMerke();
                k.raster = v.target.value;
                keFeld();
                keMal();
              }
            },
            el('option', { value: '' }, 'Kein Raster'),
            ...da.map(s => el('option', { value: 'bors' + s.m, selected: s === st }, 'Stufe ' + stufeName(s.m)))
          )
        ),
        ...ebenenFelder(
          k.ebenen,
          v => {
            keMerke();
            k.ebenen = v;
            keFeld();
            keHolen();
          },
          ''
        )
      );
    }
    f.push(
      el(
        'p',
        { className: 'hilfe' },
        k.eigen
          ? 'Zeichen von links auf das Bild ziehen. Rahmen ziehen wählt mehrere aus.'
          : 'Zeichen von links auf die Karte ziehen. Rahmen ziehen wählt mehrere aus. Das Mausrad vergrössert nur die Ansicht. Was gedruckt wird, änderst du mit «Ausschnitt ändern».'
      )
    );
  }
  $('ke-eigen').replaceChildren(...f.filter(Boolean));
  keStapel();
}
