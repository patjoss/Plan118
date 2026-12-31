/* ---------- Wofür das Konzept gilt und in welchen Einsatzplänen es steckt ----------
   doc.zuteilung={art,text,e,n}. Welche Pläne verknüpft sind, steht nur in den Einsatzplänen selbst, damit es keine zwei Wahrheiten gibt.
   Beides steht nicht auf dem PDF und beginnt darum keine neue Version. */
import { selbst } from './bearbeiten.js';
import { kartenStart } from './bedienung.js';
import { fk, formular, zeile } from './formular.js';
import { $, el, knopf, lauf, melde } from './grund.js';
import { zustand } from './zustand.js';
import { markeFelder } from '../teile/ortsmarke.js';
import { epAdresse, epName, planWerkzeug } from '../gemeinsam/epwartet.js';

export const ZUTEILUNG = {
  objekt: 'Objekt',
  strasse: 'Strasse',
  ortschaft: 'Ortschaft',
  gebiet: 'Ganzes Einsatzgebiet',
  fluss: 'Fluss oder Bach',
  punkt: 'Punkt'
};
const NAHE = 500; // Meter, so weit reicht ein Vorschlag nach Ort
let epPlaene = [],
  epLaeuft = '';
export const verknuepft = nr => epPlaene.filter(p => p.konzepte.includes(nr));
export async function epLaden() {
  epPlaene = (await planWerkzeug()?.plaeneKurz()) || [];
}
export const zuText = d => {
  const z = d.zuteilung;
  return !z?.art
    ? ''
    : z.art === 'gebiet'
      ? ZUTEILUNG.gebiet
      : z.art === 'punkt'
        ? (z.text || '') + (z.e ? ` ${z.text ? '(' : ''}${swiss(z.e)} / ${swiss(z.n)}${z.text ? ')' : ''}` : '')
        : z.text || '';
};
const swiss = v => String(Math.round(v)).replace(/\B(?=(\d{3})+$)/g, "'");
const glatt = s =>
  String(s || '')
    .toLowerCase()
    .replace(/\bstr\.?(?=\s|,|$)|str\.(?=\s|,|$)/g, 'strasse')
    .replace(/[^\p{L}\d]+/gu, ' ')
    .trim();
const ohneNr = s => glatt(s).replace(/\s\d+\s?[a-z]?$/, '');
const planLv = p => (p.lon ? proj4('EPSG:4326', 'EPSG:2056', [p.lon, p.lat]) : null);
// Ein Bach oder ein Punkt schlägt vor, was in der Nähe liegt: beim Punkt um die Koordinate, beim Bach um die Karte auf Seite 1
export function naheVon(d) {
  const z = d.zuteilung;
  if (z?.art === 'punkt' && z.e) return [z.e, z.n];
  if (z?.art === 'fluss' && d.seite1.karte?.e) return [d.seite1.karte.e, d.seite1.karte.n];
  return null;
}
function vorschlaege(d, l = epPlaene) {
  const z = d.zuteilung;
  if (!z?.art || z.art === 'gebiet') return [];
  const t = glatt(z.text),
    rest = l.filter(p => !p.konzepte.includes(d.nr)),
    m = naheVon(d);
  if (m)
    return rest
      .map(p => {
        const q = planLv(p);
        return { p, m: q ? Math.hypot(q[0] - m[0], q[1] - m[1]) : Infinity };
      })
      .filter(x => x.m <= NAHE)
      .sort((a, b) => a.m - b.m)
      .map(x => ({ ...x.p, grund: `${Math.round(x.m / 10) * 10} m entfernt` }));
  if (t.length < 3) return [];
  if (z.art === 'objekt')
    return rest.filter(p => {
      const n = glatt(p.name),
        a = glatt(p.strasse),
        nr = glatt(p.titel);
      return (
        (n && (t.includes(n) || n.includes(t))) ||
        (a && /\d/.test(a) && (' ' + t + ' ').includes(' ' + a + ' ')) ||
        (' ' + t + ' ').includes(' ' + nr + ' ')
      );
    });
  // Strassen heissen in mehreren Ortschaften gleich: Steht der Ort dabei, muss er stimmen
  if (z.art === 'strasse') {
    const [s, ...o] = z.text.split(','),
      ort = glatt(o.join(' ')).replace(/^\d{4} /, '');
    return rest.filter(p => ohneNr(p.strasse) === ohneNr(s) && (!ort || glatt(p.ort).includes(ort)));
  }
  if (z.art === 'ortschaft') {
    const o = t.replace(/^\d{4} /, '');
    return rest.filter(p => glatt(p.ort).replace(/^\d{4} /, '') === o);
  }
  return [];
}
/* Das zuletzt veröffentlichte PDF, so wie es im Veröffentlichungsordner liegt */
async function fassungVon(d) {
  if (!d.veroeffentlicht || !zustand.ziel) return null;
  try {
    const o = await zustand.ziel.getDirectoryHandle('Einsatzkonzepte');
    return { datei: d.veroeffentlicht.datei, blob: await (await o.getFileHandle(d.veroeffentlicht.datei)).getFile() };
  } catch (e) {
    if (e.name === 'NotFoundError') return null;
    throw e;
  }
}
async function epArbeit(text, f) {
  if (epLaeuft) return;
  epLaeuft = text;
  epMalen();
  try {
    await f();
  } finally {
    epLaeuft = '';
    await epLaden();
    epMalen();
  }
}
export async function verknuepfen(d, nr) {
  return planWerkzeug().konzeptSetzen(nr, d.nr, await fassungVon(d));
}
// Nach dem Veröffentlichen: Jeder verknüpfte Einsatzplan bekommt die neue Fassung
export async function epErneuern(d) {
  await epLaden();
  const l = verknuepft(d.nr);
  if (!l.length) return { text: '', wartet: [] };
  const f = await fassungVon(d),
    wartet = [],
    schlecht = [];
  let neu = 0;
  for (const [i, p] of l.entries()) {
    melde(`Dossier ${i + 1} von ${l.length} wird erneuert …`);
    try {
      if ((await planWerkzeug().konzeptSetzen(p.nr, d.nr, f)) === 'wartet') wartet.push(p);
      else neu++;
    } catch (e) {
      console.warn(e);
      schlecht.push(`${p.titel}: ${e.message}`);
    }
  }
  await epLaden();
  if (schlecht.length)
    throw new Error(
      'Das Konzept ist veröffentlicht. Diese Einsatzpläne konnten aber nicht erneuert werden: ' + schlecht.join(' · ')
    );
  return { text: neu ? ` ${neu === 1 ? '1 Dossier' : neu + ' Dossiers'} erneuert.` : '', wartet };
}
export async function epLoesenAlle(nr) {
  await epLaden();
  for (const p of verknuepft(nr)) await planWerkzeug().konzeptLoesen(p.nr, nr);
}
export async function epNummer(alt, neu) {
  await epLaden();
  for (const p of verknuepft(alt)) await planWerkzeug().konzeptNummer(p.nr, alt, neu);
  await epLaden();
}

/* ---------- Karte im Formular ---------- */
function zuAendern(f) {
  zustand.doc.zuteilung = { art: '', text: '', ...zustand.doc.zuteilung };
  f(zustand.doc.zuteilung);
  zustand.offen = true;
  selbst.angestossen();
  epMalen();
}
export function zuteilungFeld() {
  const z = zustand.doc.zuteilung || {},
    art = z.art || '',
    liste = el('datalist', { id: 'zu-werte' }),
    text = (name, platz, werte) => {
      liste.replaceChildren(
        ...[...new Set(werte)]
          .sort((a, b) => a.localeCompare(b, 'de', { numeric: true }))
          .map(v => el('option', { value: v }))
      );
      const e = el('input', {
        value: z.text || '',
        placeholder: platz,
        oninput() {
          zuAendern(z => (z.text = e.value));
        }
      });
      e.setAttribute('list', 'zu-werte');
      return el('label', { className: 'breit' }, name, e, liste);
    };
  const wo = {
    objekt: () =>
      text(
        'Objekt',
        'Name oder Adresse',
        epPlaene.map(p => [p.name, epAdresse(p)].filter(Boolean).join(', '))
      ),
    strasse: () =>
      text(
        'Strasse',
        'Schulstrasse, Musterwil',
        epPlaene.filter(p => p.strasse).map(p => epAdresse({ ...p, strasse: p.strasse.replace(/\s+\d.*$/, '') }))
      ),
    ortschaft: () =>
      text(
        'Ortschaft',
        'Musterwil',
        zustand.einst.orte.length ? zustand.einst.orte : epPlaene.map(p => p.ort).filter(Boolean)
      ),
    fluss: () =>
      text(
        'Name des Gewässers',
        'Dorfbach',
        zustand.konzepte
          .filter(k => k.zuteilung?.art === 'fluss')
          .map(k => k.zuteilung.text)
          .filter(Boolean)
      ),
    punkt: () => text('Bezeichnung (freiwillig)', 'z. B. Brücke Dorfbach', [])
  }[art]?.();
  const xy = el('input', {
    value: z.e ? `${swiss(z.e)} / ${swiss(z.n)}` : '',
    placeholder: "2'672'500 / 1'251'000",
    onchange: lauf(() => {
      const m = xy.value.replace(/['’\s]/g, '').match(/^(2\d{6})(?:\.\d+)?[/,;](1\d{6})(?:\.\d+)?$/);
      if (xy.value.trim() && !m)
        throw new Error("Bitte Schweizer Koordinaten eintragen, zum Beispiel 2'672'500 / 1'251'000.");
      zuAendern(z => {
        z.e = m ? +m[1] : 0;
        z.n = m ? +m[2] : 0;
      });
    })
  });
  const k = zustand.doc.seite1.karte;
  return fk(
    'zuteilung',
    {
      titel: () => 'Gilt für',
      kurz: () => {
        const n = verknuepft(zustand.doc.nr).length;
        return [
          zuText(zustand.doc) || 'Noch nicht zugeteilt',
          n && (n === 1 ? 'in 1 Einsatzplan' : `in ${n} Einsatzplänen`)
        ]
          .filter(Boolean)
          .join(' · ');
      },
      bild: 'ort'
    },
    zeile(
      el(
        'label',
        {},
        'Zuteilung',
        el(
          'select',
          {
            onchange(e) {
              zuAendern(z => Object.assign(z, { art: e.target.value, text: '', e: 0, n: 0 }));
              formular();
            }
          },
          el('option', { value: '' }, 'Nicht zugeteilt'),
          ...Object.entries(ZUTEILUNG).map(([v, t]) => el('option', { value: v, selected: v === art }, t))
        )
      ),
      wo
    ),
    art === 'punkt' &&
      zeile(
        el('label', { className: 'breit' }, 'Koordinaten', xy),
        k?.e &&
          knopf('Mitte der Karte nehmen', () => {
            zuAendern(z => {
              z.e = Math.round(k.e);
              z.n = Math.round(k.n);
            });
            formular();
          })
      ),
    el('h4', {}, 'Online-Seite'),
    zeile(
      ...markeFelder({
        marke: z.marke,
        von: naheVon(zustand.doc) || k?.e ? 'Von selbst, wo das Konzept gilt' : 'Von selbst, noch ohne Stelle',
        start() {
          const s = kartenStart(k?.e ? k : null);
          return naheVon(zustand.doc) || [s.e, s.n];
        },
        zeichen: 'dok',
        geaendert(m) {
          zuAendern(z => (z.marke = m));
          // Die Stelle braucht keine neue Version, online soll sie trotzdem ankommen
          if (zustand.doc.veroeffentlicht) parent.Huelle?.zielGeaendert();
          formular();
        }
      })
    ),
    el('div', { id: 'ep-teil' })
  );
}
export function epMalen() {
  const box = $('ep-teil');
  if (!box || !zustand.doc) return;
  const da = verknuepft(zustand.doc.nr),
    fertig = !!zustand.doc.veroeffentlicht;
  box.closest('.fk')._kopf();
  const zeileEp = (p, grund, tat) =>
    el(
      'li',
      {},
      el('span', {}, el('b', {}, epName(p)), el('small', {}, [epAdresse(p), grund].filter(Boolean).join(' · '))),
      tat
    );
  const dazuKnopf = p =>
    knopf(
      'Verknüpfen',
      lauf(() => epArbeit(`${p.titel} wird verknüpft …`, () => verknuepfen(zustand.doc, p.nr))),
      { ariaLabel: `Mit ${epName(p)} verknüpfen`, disabled: !!epLaeuft }
    );
  const w = glatt(zustand.epSuche).split(' ').filter(Boolean),
    v = vorschlaege(zustand.doc),
    treffer = w.length
      ? epPlaene
          .filter(
            p =>
              !p.konzepte.includes(zustand.doc.nr) &&
              w.every(x => glatt([p.titel, p.name, p.strasse, p.ort].join(' ')).includes(x))
          )
          .slice(0, 8)
      : v.slice(0, 8);
  const suche = el('input', {
      id: 'ep-suche',
      type: 'search',
      value: zustand.epSuche,
      placeholder: 'Einsatzplan suchen: Adresse, Name oder Nummer',
      ariaLabel: 'Einsatzplan suchen',
      oninput() {
        zustand.epSuche = suche.value;
        epMalen();
      }
    }),
    fokus = document.activeElement?.id === 'ep-suche' ? document.activeElement.selectionStart : -1;
  const alle =
    !w.length &&
    v.length > 1 &&
    v.length <= 30 &&
    knopf(
      `Alle ${v.length} verknüpfen`,
      lauf(() =>
        epArbeit('Wird verknüpft …', async () => {
          const d = zustand.doc;
          for (const p of v) await verknuepfen(d, p.nr);
        })
      ),
      { disabled: !!epLaeuft }
    );
  box.replaceChildren(
    el('h4', {}, 'Einsatzpläne'),
    el(
      'p',
      { className: 'hilfe' },
      'Freiwillig. ',
      fertig
        ? 'Das Konzept steht im Dossier jedes verknüpften Einsatzplans. Veröffentlichst du es neu, werden die Dossiers erneuert.'
        : 'Sobald du das Konzept veröffentlichst, kommt es ins Dossier jedes verknüpften Einsatzplans.'
    ),
    ...(epLaeuft ? [el('p', { className: 'hilfe', role: 'status' }, epLaeuft)] : []),
    ...(da.length
      ? [
          el(
            'ul',
            { className: 'eps da' },
            ...da.map(p =>
              zeileEp(
                p,
                '',
                knopf(
                  '×',
                  lauf(() =>
                    epArbeit(`${p.titel} wird gelöst …`, () => planWerkzeug().konzeptLoesen(p.nr, zustand.doc.nr))
                  ),
                  {
                    ariaLabel: epName(p) + ' nicht mehr verknüpfen',
                    title: 'Nicht mehr verknüpfen',
                    disabled: !!epLaeuft
                  }
                )
              )
            )
          )
        ]
      : []),
    ...(epPlaene.length > da.length ? [suche] : []),
    ...(treffer.length
      ? [
          el('h4', { className: 'leise' }, w.length ? 'Gefunden' : 'Passt zur Zuteilung'),
          el('ul', { className: 'eps' }, ...treffer.map(p => zeileEp(p, p.grund, dazuKnopf(p)))),
          ...(alle ? [alle] : [])
        ]
      : w.length
        ? [el('p', { className: 'hilfe' }, 'Kein Einsatzplan gefunden.')]
        : [])
  );
  if (fokus >= 0) {
    suche.focus();
    suche.setSelectionRange(fokus, fokus);
  }
}
