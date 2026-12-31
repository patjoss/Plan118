/* ---------- Kategorien der Befahrbarkeit ----------
   Jede Feuerwehr legt sie selbst fest. Sie stehen in einstellungen.json unter «befahrbarkeit»: {liste, t}.
   Die ids bleiben gleich, darum lässt sich eine Kategorie umbenennen, ohne die Wege neu einzuteilen. */
import { Ablage } from '../gemeinsam/ablage.js';
import { TASTEN, werkzeug } from './bearbeiten.js';
import { liste } from './bestand.js';
import { eigenschaften } from './eigenschaften.js';
import { $, el, frage, lauf, melde } from './grund.js';
import { da, jetzt } from './wege.js';
import { male } from './zeichenflaeche.js';
import { canvasStift } from './zeichnen.js';
import { zustand } from './zustand.js';

const LINIENART = {
  voll: ['durchgezogen', null],
  strich: ['gestrichelt', [1.9, 5.6]],
  punkt: ['gepunktet', [0.01, 4.6]]
};
export const KAT_VORGABE = [
  { id: 'tlf', name: 'Tanklöschfahrzeug', f: '#33a02c', art: 'voll', w: 2.83 },
  { id: 'klf', name: 'Kleinlöschfahrzeug', f: '#1f78b4', art: 'voll', w: 2.83 },
  { id: 'gel', name: 'Geländewagen', f: '#ff9f00', art: 'strich', w: 2.83 },
  { id: 'nicht', name: 'nicht befahrbar', f: '#e31a1c', art: 'strich', w: 2.83, gesperrt: true },
  { id: 'alle', name: 'alle', f: '#111111', art: 'voll', w: 1.2 }
];
export let KLASSEN = {},
  KL_IDS = []; // Kategorien nach id und in der festgelegten Reihenfolge
export function kategorienSetzen() {
  const l = zustand.einst.befahrbarkeit?.liste?.length ? zustand.einst.befahrbarkeit.liste : KAT_VORGABE;
  KLASSEN = Object.fromEntries(l.map(q => [q.id, { ...q, d: LINIENART[q.art]?.[1] || undefined }]));
  KL_IDS = l.map(q => q.id);
  for (const t of '123456789') delete TASTEN[t];
  KL_IDS.slice(0, 9).forEach((id, i) => {
    TASTEN[i + 1] = id;
  });
  if (!KLASSEN[zustand.modus] && !Object.values(TASTEN).includes(zustand.modus) && zustand.modus !== 'wahl')
    zustand.modus = 'wahl';
  if ($('werkzeug').children.length) werkzeug();
}
export const katWahl = () => KL_IDS.map(id => [id, KLASSEN[id].name]);

/* Einstellungen */
export let katListe = [];
const katBenutzt = id => da(zustand.gel.abschnitte).filter(s => s.k === id).length;
export function katZeigen() {
  katListe = structuredClone(
    zustand.einst.befahrbarkeit?.liste?.length ? zustand.einst.befahrbarkeit.liste : KAT_VORGABE
  );
  katMalen();
}
function katProbe(q) {
  const c = el('canvas', { width: 120, height: 40, className: 'kat-probe' }),
    x = c.getContext('2d');
  x.scale(2, 2);
  canvasStift(x).linie(
    [
      [6, 10],
      [54, 10]
    ],
    q.f,
    q.w * 1.4,
    LINIENART[q.art]?.[1]?.map(v => v * 1.4)
  );
  return c;
}
export function katMalen() {
  $('kat').replaceChildren(
    ...katListe.map((q, i) => {
      const z = el('div', { className: 'kat' }),
        neu = () => z.querySelector('.kat-probe').replaceWith(katProbe(q)),
        schieb = (t, n, ab) =>
          el(
            'button',
            {
              type: 'button',
              className: 'still',
              title: t,
              ariaLabel: `${q.name || 'Kategorie'}: ${t}`,
              disabled: ab,
              onclick() {
                [katListe[i], katListe[i + n]] = [katListe[i + n], katListe[i]];
                katMalen();
              }
            },
            n < 0 ? '↑' : '↓'
          );
      z.append(
        katProbe(q),
        el('input', {
          value: q.name,
          placeholder: 'z. B. Drehleiter',
          ariaLabel: 'Name',
          oninput(e) {
            q.name = e.target.value;
          }
        }),
        el('input', {
          type: 'color',
          value: q.f,
          ariaLabel: 'Farbe',
          oninput(e) {
            q.f = e.target.value;
            neu();
          }
        }),
        el(
          'select',
          {
            ariaLabel: 'Linienart',
            onchange(e) {
              q.art = e.target.value;
              neu();
            }
          },
          ...Object.entries(LINIENART).map(([v, [t]]) => el('option', { value: v, selected: v === q.art }, t))
        ),
        el(
          'select',
          {
            ariaLabel: 'Dicke',
            onchange(e) {
              q.w = +e.target.value;
              neu();
            }
          },
          ...[
            [1.2, 'dünn'],
            [2.83, 'normal'],
            [4.2, 'dick']
          ].map(([v, t]) => el('option', { value: v, selected: v === q.w }, t))
        ),
        el(
          'label',
          { className: 'ck' },
          el('input', {
            type: 'checkbox',
            checked: !!q.gesperrt,
            onchange(e) {
              q.gesperrt = e.target.checked;
            }
          }),
          'gesperrt'
        ),
        schieb('nach oben', -1, !i),
        schieb('nach unten', 1, i === katListe.length - 1),
        el(
          'button',
          {
            type: 'button',
            className: 'still',
            title: 'Entfernen',
            ariaLabel: `${q.name || 'Kategorie'}: Entfernen`,
            disabled: katListe.length < 2,
            onclick: lauf(async () => {
              const n = katBenutzt(q.id);
              if (
                n &&
                !(await frage(
                  `${n} Wegabschnitte gehören zu «${q.name}». Ohne diese Kategorie gelten sie als nicht beurteilt. Trotzdem entfernen?`,
                  'Entfernen'
                ))
              )
                return;
              katListe.splice(i, 1);
              katMalen();
            })
          },
          '×'
        )
      );
      return z;
    })
  );
}
export async function katSichern(neu) {
  if (neu.length) {
    if (neu.some(q => !q.name.trim())) throw new Error('Jede Kategorie braucht einen Namen.');
    for (const q of neu) q.name = q.name.trim();
    if (new Set(neu.map(q => q.name.toLowerCase())).size < neu.length)
      throw new Error('Zwei Kategorien heissen gleich.');
  }
  zustand.einst.befahrbarkeit = (
    await Ablage.einstellungenAendern(zustand.wurzel, e => {
      e.befahrbarkeit = { liste: neu, t: jetzt() };
    })
  ).befahrbarkeit;
  kategorienSetzen();
  katZeigen();
  if (zustand.k) {
    eigenschaften();
    male();
  } else liste();
  parent.Huelle?.standNeu();
  melde('Gespeichert. Veröffentlichte Karten zeigen die Änderung erst nach dem nächsten Veröffentlichen.');
}
