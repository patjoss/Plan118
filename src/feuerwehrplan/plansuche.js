/* ---------- Übersicht: Suche, Filter, Gruppierung, Sortierung. Gleiche Bedienung wie bei den Einsatzplänen. ---------- */
import { filterleiste } from '../gemeinsam/listenfilter.js';
import { falte } from '../gemeinsam/suchtext.js';
import { abschnitteVonPlan } from './abschnitte.js';
import { pruefe } from './extras.js';
import { $, datumCH, el } from './grund.js';
import { oeffne } from './plan.js';
import { faellig, plaene, pruefenBis } from './planliste.js';
import { STAND, mitKarte, planGruende, planStand, ukAus, ukEinpassen, ukHervor, ukZeigen } from './uebersichtskarte.js';
import { fpNr } from '../teile/organisation.js';
import { SYM } from '../teile/signaturen.js';
import { FLAECHEN, LINIEN } from '../teile/zeichen.js';

export { falte };
export const natuerlich = new Intl.Collator('de-CH', { numeric: true, sensitivity: 'base' }).compare;
// Diese Angaben stehen in der Liste selbst. Treffer in allen übrigen Feldern werden mit «Gefunden in» gezeigt.
const suchKopf = p => [fpNr(p.nr), p.name, p.strasse, p.ort, ...p.blaetter.map(b => b.titel)].filter(Boolean).join(' ');
export const elementName = e =>
  e.art === 'sym'
    ? SYM[e.typ]?.name
    : e.art === 'linie'
      ? LINIEN[e.typ]?.name
      : e.art === 'flaeche'
        ? FLAECHEN[e.typ]?.name
        : '';
const SUCHFELDER = {
  'Text auf dem Plan': p => p.elemente.map(e => e.text || '').join(' '),
  Zeichen: p => [...new Set(p.elemente.map(elementName))].filter(Boolean).join(' '),
  Funk: p => p.funk.map(f => f.name + ' ' + f.kanal).join(' '),
  'Bearbeitet von': p => [p.bearbeitetVon, p.gezeichnet].filter(Boolean).join(' ')
};
const suchWoerter = () => falte($('suche').value).split(/\s+/).filter(Boolean);
const suchtext = new WeakMap();
export function suchIndex(p) {
  let x = suchtext.get(p);
  if (!x) {
    x = { kopf: falte(suchKopf(p)), teile: Object.entries(SUCHFELDER).map(([k, f]) => [k, falte(f(p))]) };
    x.alles = [x.kopf, ...x.teile.map(t => t[1])].join('\n');
    suchtext.set(p, x);
  }
  return x;
}
function fundstellen(p) {
  const x = suchIndex(p),
    w = suchWoerter().filter(w => !x.kopf.includes(w));
  return x.teile.filter(t => w.some(v => t[1].includes(v))).map(t => t[0]);
}

// Jeder Filter liefert die Werte eines Plans. Ein Plan kann mehrere haben, z. B. mehrere Blätter.
const einmal = l => [...new Set(l)],
  abschnitteVon = p =>
    einmal(p.elemente.map(e => abschnitteVonPlan(p).find(f => f.id === e.abschnitt)?.name).filter(Boolean));
export const FILTER = {
  ort: { name: 'Ortschaft', vorne: true, alle: 'Alle Ortschaften', werte: p => [p.ort.trim() || 'Ohne Ortschaft'] },
  offen: {
    name: 'Zu erledigen',
    werte: p => {
      const w = [!p.freigabe && 'Freigabe fehlt', ...planGruende(p).map(g => g[0].toUpperCase() + g.slice(1))].filter(
        Boolean
      );
      return w.length ? w : ['Nichts offen'];
    },
    folge: [
      'Freigabe fehlt',
      'Prüfung fällig',
      'Änderungen nicht veröffentlicht',
      'Noch nicht veröffentlicht',
      'Nichts offen'
    ]
  },
  blatt: { name: 'Blatt', werte: p => einmal(p.blaetter.map(b => b.titel)) },
  abschnitt: {
    name: 'Abschnitt',
    werte: p => {
      const w = abschnitteVon(p);
      return w.length ? w : ['Ohne Abschnitte'];
    }
  },
  pruefung: { name: 'Prüfung', werte: p => [pruefHinweise(p).length ? 'Hinweise vorhanden' : 'Ohne Hinweise'] },
  zeichen: { name: 'Enthält', werte: p => einmal(p.elemente.map(elementName).filter(Boolean)) },
  von: { name: 'Bearbeitet von', werte: p => [p.bearbeitetVon || 'Ohne Angabe'] }
};
const pruefCache = new WeakMap();
export const pruefHinweise = p => {
  if (!pruefCache.has(p)) pruefCache.set(p, pruefe(p));
  return pruefCache.get(p);
};
export const filterWahl = {}; // gilt, bis das Tool geschlossen wird, damit morgen niemand Pläne vermisst
const gesucht = () => {
  const w = suchWoerter();
  return plaene.filter(p => {
    const s = suchIndex(p).alles;
    return w.every(x => s.includes(x));
  });
};
const passt = (p, ausser) =>
  (ausser === 'stand' || !ukAus.has(planStand(p))) &&
  Object.entries(filterWahl).every(([k, v]) => !v || k === ausser || FILTER[k].werte(p).includes(v));
export const gefiltert = () => gesucht().filter(p => passt(p));
const nachFolge = f => (a, b) => {
  const i = x => {
    const n = (f.folge || []).indexOf(x);
    return n < 0 ? (/^Ohne /.test(x) ? 999 : 99) : n;
  };
  return i(a) - i(b) || natuerlich(a, b);
};
function filterZeigen() {
  const t = gesucht(),
    farben = t.filter(p => passt(p, 'stand'));
  // Die drei Farben sind Legende und Filter zugleich und gelten für Liste und Karte
  filterleiste({
    farben: Object.entries(STAND).map(([k, s]) => ({
      k,
      ...s,
      zahl: farben.filter(p => planStand(p) === k).length
    })),
    aus: ukAus,
    filter: FILTER,
    wahl: filterWahl,
    feld(k, f) {
      const zahl = new Map();
      for (const p of t) if (passt(p, k)) for (const w of f.werte(p)) zahl.set(w, (zahl.get(w) || 0) + 1);
      return { zahl, folge: nachFolge(f) };
    },
    geaendert: listeGeaendert
  });
  const g = t.filter(p => passt(p)).length,
    an = suchWoerter().length || ukAus.size || Object.values(filterWahl).some(Boolean);
  $('filter-n').textContent = an ? `${g} von ${plaene.length} Plänen` : g === 1 ? '1 Plan' : `${g} Pläne`;
  $('b-filterweg').hidden = !an;
}
// Nach Suche oder Filter: Liste neu, Karte auf die Treffer
export function listeGeaendert() {
  liste();
  if (mitKarte()) ukEinpassen();
}
export function filterWeg() {
  for (const k in filterWahl) delete filterWahl[k];
  ukAus.clear();
  $('suche').value = '';
  listeGeaendert();
  $('suche').focus();
}

const STANDFOLGE = ['rot', 'gelb', 'gruen'],
  standVgl = (a, b) => STANDFOLGE.indexOf(planStand(a)) - STANDFOLGE.indexOf(planStand(b));
export const text = f => (a, b) => natuerlich(f(a) || '', f(b) || '');
const SPALTEN = [
  ['nr', 'Nummer', text(p => p.nr)],
  ['objekt', 'Objekt', text(p => p.name)],
  [
    'adresse',
    'Adresse',
    (a, b) =>
      natuerlich(a.ort.replace(/^\d{4}\s*/, ''), b.ort.replace(/^\d{4}\s*/, '')) || natuerlich(a.strasse, b.strasse)
  ],
  ['blaetter', 'Blätter', (a, b) => a.blaetter.length - b.blaetter.length],
  ['status', 'Status', standVgl],
  ['datum', 'Stand', text(p => p.datum)],
  ['pruefen', 'Prüfen bis', (a, b) => pruefenBis(a) - pruefenBis(b)],
  ['freigabe', 'Freigabe', text(p => p.freigabe?.datum)],
  ['ver', 'Veröffentlicht', text(p => p.veroeffentlicht?.datum)],
  ['von', 'Bearbeitet von', text(p => p.bearbeitetVon)]
];
export const LISTENGRUPPEN = {
  keine: 'Keine Gruppen',
  ort: 'Ortschaft',
  status: 'Status',
  pruefjahr: 'Jahr der Prüfung',
  von: 'Bearbeitet von'
};
const sichtwahl = { gruppe: 'keine', spalte: 'nr', ab: false };
try {
  const s = JSON.parse(localStorage.getItem('fp-listensicht')) || {};
  if (LISTENGRUPPEN[s.gruppe]) sichtwahl.gruppe = s.gruppe;
  if (SPALTEN.some(x => x[0] === s.spalte)) {
    sichtwahl.spalte = s.spalte;
    sichtwahl.ab = !!s.ab;
  }
} catch {}
export function sichtSetzen(x) {
  Object.assign(sichtwahl, x);
  localStorage.setItem('fp-listensicht', JSON.stringify(sichtwahl));
  liste();
}
function gruppen(t) {
  const f = SPALTEN.find(s => s[0] === sichtwahl.spalte)[2];
  t.sort((a, b) => (sichtwahl.ab ? -1 : 1) * f(a, b) || natuerlich(a.nr, b.nr));
  const g = sichtwahl.gruppe;
  if (g === 'keine') return [{ name: null, plaene: t }];
  const wert = p =>
      g === 'ort'
        ? FILTER.ort.werte(p)[0]
        : g === 'status'
          ? STAND[planStand(p)].name
          : g === 'pruefjahr'
            ? faellig(p)
              ? 'Prüfung fällig'
              : 'Prüfen bis ' + pruefenBis(p).getFullYear()
            : FILTER.von.werte(p)[0],
    o = new Map();
  for (const p of t) {
    const k = wert(p);
    if (!o.has(k)) o.set(k, []);
    o.get(k).push(p);
  }
  return [...o]
    .sort((a, b) =>
      nachFolge({ folge: g === 'status' ? STANDFOLGE.map(k => STAND[k].name) : ['Prüfung fällig'] })(a[0], b[0])
    )
    .map(([name, plaene]) => ({ name, plaene }));
}
export const zu = new Set(JSON.parse(localStorage.getItem('fp-zu') || '[]')),
  zuMerken = () => localStorage.setItem('fp-zu', JSON.stringify([...zu]));
function kopfZeigen() {
  const fokus = document.activeElement?.dataset?.spalte;
  $('kopf').replaceChildren(
    ...SPALTEN.map(([k, name]) => {
      const an = sichtwahl.spalte === k,
        b = el(
          'button',
          {
            type: 'button',
            title: 'Nach dieser Spalte sortieren',
            onclick: () => sichtSetzen({ spalte: k, ab: an && !sichtwahl.ab })
          },
          name,
          el('i', {}, an ? (sichtwahl.ab ? '▼' : '▲') : '')
        );
      b.dataset.spalte = k;
      const th = el('th', { className: 's-' + k }, b);
      th.setAttribute('aria-sort', an ? (sichtwahl.ab ? 'descending' : 'ascending') : 'none');
      return th;
    })
  );
  if (fokus) $('kopf').querySelector(`[data-spalte=${fokus}]`)?.focus();
}
function planZeile(p) {
  const s = planStand(p),
    marke = t => el('span', { className: 'marke' }, t),
    fund = fundstellen(p),
    bis = pruefenBis(p),
    ver = p.veroeffentlicht;
  const z = el(
    'tr',
    {
      className: 'plan',
      onclick() {
        if (!String(getSelection())) oeffne(structuredClone(p), false);
      },
      onmouseenter: () => ukHervor(p.nr, true),
      onmouseleave: () => ukHervor(p.nr, false)
    },
    el('td', { className: 'nr' }, fpNr(p.nr)),
    el(
      'td',
      {},
      el(
        'button',
        {
          type: 'button',
          onclick(e) {
            e.stopPropagation();
            oeffne(structuredClone(p), false);
          }
        },
        p.name
      ),
      ...(fund.length ? [el('small', {}, 'Gefunden in: ' + fund.join(', '))] : []),
      ...(pruefHinweise(p).length
        ? [
            el(
              'small',
              {
                title: pruefHinweise(p)
                  .map(h => h.text)
                  .join('\n')
              },
              pruefHinweise(p).length === 1
                ? '1 Hinweis aus der Prüfung'
                : pruefHinweise(p).length + ' Hinweise aus der Prüfung'
            )
          ]
        : [])
    ),
    el('td', {}, `${p.strasse}, ${p.ort}`),
    el('td', { className: 's-blaetter' }, p.blaetter.map(b => b.titel).join(', ')),
    el(
      'td',
      { className: 's-status', title: [STAND[s].titel, ...planGruende(p)].join(', ') },
      el('i', { className: 'punkt ' + s }, STAND[s].zeichen),
      ' ' + STAND[s].name
    ),
    el('td', { className: 's-datum' }, datumCH(p.datum)),
    el(
      'td',
      { className: 's-pruefen' },
      faellig(p) ? marke('Prüfung fällig') : `${String(bis.getMonth() + 1).padStart(2, '0')}.${bis.getFullYear()}`
    ),
    el(
      'td',
      { className: 's-freigabe' },
      p.freigabe ? `${datumCH(p.freigabe.datum)}, ${p.freigabe.von}` : marke('offen')
    ),
    el(
      'td',
      { className: 's-ver' },
      ver ? datumCH(ver.datum) + ' ' : '',
      ver && ver.revision === p.revision ? '' : marke(ver ? 'Änderungen offen' : 'noch nicht')
    ),
    el('td', { className: 's-von' }, p.bearbeitetVon || '')
  );
  z.dataset.nr = p.nr;
  return z;
}
export function liste() {
  const t = gefiltert(),
    sucht = !!suchWoerter().length,
    gs = gruppen(t),
    z = [];
  for (const { name, plaene: ps } of gs) {
    if (name === null) {
      z.push(...ps.map(planZeile));
      continue;
    }
    const s = sichtwahl.gruppe + ':' + name,
      offen = sucht || !zu.has(s),
      um = () => {
        zu.has(s) ? zu.delete(s) : zu.add(s);
        zuMerken();
        liste();
        [...document.querySelectorAll('#tab .gruppe button')].find(b => b.dataset.g === name)?.focus();
      };
    const b = el(
      'button',
      {
        type: 'button',
        ariaExpanded: String(offen),
        disabled: sucht,
        onclick(e) {
          e.stopPropagation();
          um();
        }
      },
      (offen ? '▾ ' : '▸ ') + name
    );
    b.dataset.g = name;
    z.push(
      el(
        'tr',
        {
          className: 'gruppe',
          onclick() {
            if (!sucht) um();
          }
        },
        el('td', { colSpan: SPALTEN.length }, b, el('span', {}, ps.length === 1 ? '1 Plan' : ps.length + ' Pläne'))
      )
    );
    if (offen) z.push(...ps.map(planZeile));
  }
  $('tab').replaceChildren(...z);
  kopfZeigen();
  filterZeigen();
  $('gruppe').value = sichtwahl.gruppe;
  const namen = gs.filter(g => g.name !== null).map(g => sichtwahl.gruppe + ':' + g.name),
    alleZu = namen.length > 0 && namen.every(k => zu.has(k));
  $('b-klappen').hidden = sucht || !namen.length;
  $('b-klappen').textContent = alleZu ? 'Aufklappen' : 'Zuklappen';
  $('b-klappen').onclick = () => {
    for (const k of namen) alleZu ? zu.delete(k) : zu.add(k);
    zuMerken();
    liste();
  };
  $('leer').hidden = t.length > 0;
  $('leer').textContent = plaene.length
    ? 'Keine Feuerwehrpläne gefunden. Mit «Zurücksetzen» siehst du wieder alle.'
    : 'Noch keine Feuerwehrpläne. Lege mit «Neuer Feuerwehrplan» den ersten an.';
  ukZeigen();
}

/* Der geöffnete Plan steht nach der Rückkehr wieder an derselben Stelle */
let ruecksprung = null;
export const zeileVon = nr => document.querySelector(`#tab tr[data-nr="${CSS.escape(nr)}"]`);
export function positionMerken(p) {
  if (!$('v-liste').hidden) ruecksprung = { nr: p.nr, y: scrollY };
}
export function positionZurueck() {
  const r = ruecksprung;
  ruecksprung = null;
  if (!r) return;
  scrollTo(0, r.y);
  const z = zeileVon(r.nr);
  if (!z || $('plantab').hidden) return;
  const k = z.getBoundingClientRect();
  if (k.top < 60 || k.bottom > innerHeight) z.scrollIntoView({ block: 'center' });
  z.classList.add('zuletzt');
  z.querySelector('button').focus({ preventScroll: true });
}
