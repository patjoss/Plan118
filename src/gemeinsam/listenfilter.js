/* ---------- Filter über einer Liste: die Farben, die wichtigsten Auswahlfelder und der Knopf «Filter» für die übrigen ----------
   Erwartet in der Seite: #filterzeile mit #uk-filter und #filter, dazu #filter-n und #b-filterweg. Das Suchfeld gibt der Aufrufer an. */
import { $, el } from './dom.js';
import { falte } from './suchtext.js';

export const ZEICHEN = { gruen: '✓', gelb: '!', rot: '–', grau: '•' };
const vergleich = new Intl.Collator('de-CH', { numeric: true, sensitivity: 'base' }).compare;
const WENIGE = 3; // so viele Auswahlfelder haben ohne Fenster Platz
const vornLesen = f => f.alle || f.name + ': alle';
// Ein Auswahlfeld mit der Anzahl Treffer pro Wert. zahl: Map(Wert → Anzahl), wert: was gilt, '' für alle
function auswahlfeld(k, f, { zahl, wert, folge, gewaehlt }, vorne) {
  const s = el(
    'select',
    { ariaLabel: f.name, className: wert ? 'an' : '', onchange: e => gewaehlt(e.target.value) },
    el('option', { value: '' }, vorne ? vornLesen(f) : 'alle'),
    ...[...zahl]
      .sort(([a], [b]) => folge(a, b))
      .map(([w, z]) =>
        el('option', { value: w, selected: w === wert }, `${vorne && !f.alle ? f.name + ': ' : ''}${w} (${z})`)
      )
  );
  s.dataset.filter = k;
  return s;
}
function schalter({ k, name, titel, zeichen, zahl, an, um }) {
  const b = el(
    'button',
    { type: 'button', className: 'standknopf', title: an ? 'Wieder ausblenden' : titel, onclick: um },
    el('span', { className: 'punkt ' + k }, zeichen),
    `${name} (${zahl})`
  );
  b.dataset.filter = k;
  b.ariaPressed = String(an);
  return b;
}
// Knopf, Fenster und Platz für die aktiven Filter. Nur einmal, damit das offene Fenster beim Neuzeichnen offen bleibt.
function teile() {
  let t = $('filter').teile;
  if (t) return t;
  const zahl = el('b', { className: 'filterzahl' }),
    knopf = el('button', { type: 'button', id: 'b-filter' }, 'Filter', zahl),
    fenster = el('div', { id: 'm-filter', className: 'aktionsmenu', popover: 'auto', ariaLabel: 'Filter' });
  knopf.popoverTargetElement = fenster;
  t = { vorne: el('span', { className: 'zeile' }), knopf, zahl, fenster, aktiv: el('span', { className: 'zeile' }) };
  $('filter').replaceChildren(t.vorne, knopf, fenster, t.aktiv);
  return ($('filter').teile = t);
}
/* Zeichnet die Leiste über einer Liste.
   farben: [{k, name, titel, zeichen, zahl}], ruhend: dasselbe mit an und um(), ein Schalter für sonst Ausgeblendetes, aus: Set der ausgeblendeten Farben, filter: siehe unten,
   wahl: {art: 'Wert'}, feld: (k, f) => {zahl, folge}, geaendert: danach neu zeichnen */
export function filterleiste({ farben, ruhend, aus, filter, wahl, feld, geaendert }) {
  const fokus = document.activeElement?.dataset?.filter,
    gewaehlt = aus.size ? farben.map(f => f.k).filter(k => !aus.has(k)) : [];
  $('uk-filter').replaceChildren(
    ...farben
      .filter(f => f.zahl || gewaehlt.includes(f.k))
      .map(f => {
        const an = gewaehlt.includes(f.k),
          b = el(
            'button',
            {
              type: 'button',
              className: 'standknopf' + (gewaehlt.length && !an ? ' leise' : ''),
              title: an ? 'Nicht mehr nur diese zeigen' : `${f.titel || f.name}. Klicken zeigt nur diese.`,
              onclick() {
                const neu = an ? gewaehlt.filter(k => k !== f.k) : [...gewaehlt, f.k];
                aus.clear();
                if (neu.length && neu.length < farben.length)
                  for (const x of farben) if (!neu.includes(x.k)) aus.add(x.k);
                geaendert();
              }
            },
            el('span', { className: 'punkt ' + f.k }, f.zeichen),
            `${f.name} (${f.zahl})`
          );
        b.dataset.filter = f.k;
        b.ariaPressed = String(an);
        return b;
      }),
    ...(ruhend && (ruhend.zahl || ruhend.an) ? [schalter(ruhend)] : [])
  );
  const t = teile(),
    alle = Object.entries(filter),
    istVorne = f => alle.length <= WENIGE || f.vorne,
    hinten = alle.filter(([, f]) => !istVorne(f)),
    aktiv = hinten.filter(([k]) => wahl[k]),
    setze = (k, w) => {
      wahl[k] = w;
      geaendert();
    },
    zeichne = (k, f) => {
      const { zahl, folge } = feld(k, f),
        wert = wahl[k] || '';
      if (wert && !zahl.has(wert)) zahl.set(wert, 0);
      return auswahlfeld(k, f, { zahl, wert, folge, gewaehlt: w => setze(k, w) }, istVorne(f));
    };
  t.vorne.replaceChildren(...alle.filter(([, f]) => istVorne(f)).map(([k, f]) => zeichne(k, f)));
  t.vorne.hidden = !t.vorne.firstChild;
  t.knopf.hidden = !hinten.length;
  t.zahl.textContent = aktiv.length || '';
  t.fenster.replaceChildren(...hinten.map(([k, f]) => el('label', {}, f.name, zeichne(k, f))));
  t.aktiv.hidden = !aktiv.length;
  t.aktiv.replaceChildren(
    ...aktiv.map(([k, f]) =>
      el(
        'button',
        {
          type: 'button',
          className: 'aktiv',
          title: 'Filter entfernen',
          ariaLabel: `Filter ${f.name}: ${wahl[k]} entfernen`,
          onclick: () => setze(k, '')
        },
        `${f.name}: ${wahl[k]}`,
        el('span', { ariaHidden: 'true' }, '×')
      )
    )
  );
  if (fokus) document.querySelector(`#filterzeile [data-filter=${fokus}]`)?.focus();
}
/* farben: {gruen: 'Aktuell', …}, farbe: d => 'gruen', text: d => durchsuchbarer Text,
   filter: {art: {name, alle?, vorne?, werte: d => [...], folge?: [...]}}, mehrzahl: 'Konzepte',
   ruhend: {k: 'grau', titel}: eine Farbe, die ausgeblendet ist, bis man sie dazunimmt */
export function listenfilter({ farben, farbe, text, filter = {}, ruhend, suche, mehrzahl, einzahl, geaendert }) {
  let dazu = false; // zeigt auch das Ruhende
  const aus = new Set(),
    wahl = {},
    woerter = () => falte($(suche).value).split(/\s+/).filter(Boolean),
    gesucht = l => {
      const w = woerter();
      return l.filter(d => {
        const t = falte(text(d));
        return w.every(x => t.includes(x));
      });
    },
    passt = (d, ausser) =>
      (ausser === 'farbe' || (farbe(d) === ruhend?.k ? dazu : !aus.has(farbe(d)))) &&
      Object.entries(wahl).every(([k, v]) => !v || k === ausser || filter[k].werte(d).includes(v)),
    folge = (f, x) => {
      const n = (f.folge || []).indexOf(x);
      return n < 0 ? 99 : n;
    };
  const leeren = () => {
    for (const k in wahl) delete wahl[k];
    aus.clear();
    dazu = false;
    $(suche).value = '';
  };
  $(suche).oninput = geaendert;
  $('b-filterweg').onclick = () => {
    leeren();
    geaendert();
    $(suche).focus();
  };
  return {
    treffer: l => gesucht(l).filter(d => passt(d)),
    // So viele passen, sind aber ausgeblendet
    verborgen: l => (dazu ? 0 : gesucht(l).filter(d => farbe(d) === ruhend?.k && passt(d, 'farbe')).length),
    // Zeichnet die Filter neu, mit der Anzahl hinter jedem Wert
    zeigen(alle) {
      const l = gesucht(alle),
        f = l.filter(d => passt(d, 'farbe')),
        knoepfe = Object.entries(farben).map(([k, name]) => ({
          k,
          name,
          zeichen: ZEICHEN[k],
          zahl: f.filter(d => farbe(d) === k).length
        }));
      filterleiste({
        farben: knoepfe.filter(x => x.k !== ruhend?.k),
        ruhend: ruhend && {
          ...knoepfe.find(x => x.k === ruhend.k),
          titel: ruhend.titel,
          an: dazu,
          um() {
            dazu = !dazu;
            geaendert();
          }
        },
        aus,
        filter,
        wahl,
        feld(k, x) {
          const zahl = new Map();
          for (const d of l) if (passt(d, k)) for (const w of x.werte(d)) zahl.set(w, (zahl.get(w) || 0) + 1);
          return { zahl, folge: (a, b) => folge(x, a) - folge(x, b) || vergleich(a, b) };
        },
        geaendert
      });
      const n = l.filter(d => passt(d)).length,
        an = !!(woerter().length || aus.size || dazu || Object.values(wahl).some(Boolean));
      $('filter-n').textContent = an ? `${n} von ${alle.length} ${mehrzahl}` : `${n} ${n === 1 ? einzahl : mehrzahl}`;
      $('b-filterweg').hidden = !an;
    },
    // Von der Startseite her: genau diese Auswahl zeigen
    nur({ text: t = '', farbe: f, werte = {} } = {}) {
      leeren();
      $(suche).value = t;
      if (farben[f]) for (const k in farben) if (k !== f && k !== ruhend?.k) aus.add(k);
      // Die Suche der Startseite findet auch Ruhendes
      dazu = !!t || (!!f && f === ruhend?.k);
      Object.assign(wahl, werte);
      geaendert();
    }
  };
}
