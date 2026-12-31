/* ---------- Übersicht ---------- */
import { einzeln } from '../gemeinsam/einzeln.js';
import { oeffne, selbst } from './bearbeiten.js';
import { ladeAlles } from './bestand.js';
import { inTagen, offeneRm } from './extras.js';
import { $, datumCH, el, frage, heute, lauf } from './grund.js';
import { stammNeu } from './stammwerte.js';
import { zustand } from './zustand.js';
import { ZUTEILUNG, zuText } from './zuteilung.js';
import { listenfilter } from '../gemeinsam/listenfilter.js';

export function stand(d) {
  if (!d.freigabe) return ['Entwurf', 'rot'];
  if (stammNeu(d).length) return ['Stammdaten geändert', 'gelb'];
  if (d.pruefen && d.pruefen < heute()) return ['Prüfung fällig', 'gelb'];
  if (d.pruefen && d.pruefen < inTagen(60)) return ['Prüfung bald fällig', 'gelb'];
  return ['Freigegeben', 'gruen'];
}
export function zeige(v) {
  for (const x of ['liste', 'edit', 'einst']) $('v-' + x).hidden = x !== v;
  $('kopf').hidden = v !== 'edit';
  if (parent.Huelle?.seite === 'einsatzkonzept') parent.Huelle.schmal(v === 'edit');
}
/* ---------- Filtern, sortieren, gruppieren ---------- */
const FARBEN = { gruen: 'Aktuell', gelb: 'Nicht aktuell', rot: 'Entwurf' },
  vergleich = new Intl.Collator('de-CH', { numeric: true, sensitivity: 'base' }).compare,
  offenes = d => {
    const w = [
      stand(d)[1] !== 'gruen' && stand(d)[0],
      offeneRm(d) && 'Rückmeldung offen',
      !d.pruefen && 'Ohne Prüfdatum'
    ].filter(Boolean);
    return w.length ? w : ['Nichts offen'];
  },
  FILTER = {
    stand: {
      name: 'Zu erledigen',
      werte: offenes,
      folge: ['Entwurf', 'Stammdaten geändert', 'Prüfung fällig', 'Prüfung bald fällig', 'Rückmeldung offen']
    },
    art: { name: 'Art', vorne: true, alle: 'Alle Arten', werte: d => [d.art || 'Ohne Art'] },
    gilt: { name: 'Gilt für', werte: d => [ZUTEILUNG[d.zuteilung?.art] || 'Nicht zugeteilt'] },
    pruefen: { name: 'Prüfen bis', werte: d => [d.pruefen ? d.pruefen.slice(0, 4) : 'Offen'] },
    von: { name: 'Gezeichnet von', werte: d => [d.gezeichnet || 'Ohne Angabe'] }
  },
  GRUPPEN = {
    keine: 'Keine Gruppen',
    art: 'Art',
    farbe: 'Stand',
    gilt: 'Gilt für',
    von: 'Gezeichnet von'
  },
  RANG = { rot: 0, gelb: 1, gruen: 2 },
  SPALTEN = {
    nr: ['Nummer', (a, b) => vergleich(a.nr, b.nr)],
    titel: ['Titel', (a, b) => vergleich(a.titel || '', b.titel || '')],
    art: ['Art', (a, b) => vergleich(a.art || '', b.art || '')],
    version: ['Version', (a, b) => vergleich(a.version || '', b.version || '')],
    stand: ['Stand', (a, b) => (a.stand || '').localeCompare(b.stand || '')],
    pruefen: ['Prüfen bis', (a, b) => (a.pruefen || '9').localeCompare(b.pruefen || '9')],
    status: ['Status', (a, b) => RANG[stand(a)[1]] - RANG[stand(b)[1]]]
  },
  sicht = { gruppe: 'keine', spalte: 'nr', ab: false };
export let filter;
export function listeStart() {
  try {
    const s = JSON.parse(localStorage.getItem('konzeptsicht')) || {};
    if (GRUPPEN[s.gruppe]) sicht.gruppe = s.gruppe;
    if (SPALTEN[s.spalte]) Object.assign(sicht, { spalte: s.spalte, ab: !!s.ab });
  } catch {}
  $('gruppe').append(...Object.entries(GRUPPEN).map(([value, t]) => el('option', { value }, t)));
  $('gruppe').value = sicht.gruppe;
  $('gruppe').onchange = e => sichtSetzen({ gruppe: e.target.value });
  filter = listenfilter({
    farben: FARBEN,
    farbe: d => stand(d)[1],
    text: d => JSON.stringify([d.nr, d.titel, d.untertitel, zuText(d), d.art, d.bausteine.map(b => b.titel)]),
    filter: FILTER,
    suche: 'suche',
    einzahl: 'Konzept',
    mehrzahl: 'Konzepte',
    geaendert: liste
  });
}
function sichtSetzen(x) {
  Object.assign(sicht, x);
  localStorage.setItem('konzeptsicht', JSON.stringify(sicht));
  liste();
}
function spaltenZeigen() {
  const fokus = document.activeElement?.dataset?.spalte;
  $('spalten').replaceChildren(
    ...Object.entries(SPALTEN).map(([k, [name]]) => {
      const an = sicht.spalte === k,
        b = el(
          'button',
          {
            type: 'button',
            title: 'Nach dieser Spalte sortieren',
            onclick: () => sichtSetzen({ spalte: k, ab: an && !sicht.ab })
          },
          name,
          el('i', {}, an ? (sicht.ab ? '▼' : '▲') : '')
        ),
        th = el('th', {}, b);
      b.dataset.spalte = k;
      th.setAttribute('aria-sort', an ? (sicht.ab ? 'descending' : 'ascending') : 'none');
      return th;
    })
  );
  if (fokus) $('spalten').querySelector(`[data-spalte=${fokus}]`)?.focus();
}
function gruppen(l) {
  if (sicht.gruppe === 'keine') return [[null, l]];
  const m = new Map();
  for (const d of l) {
    const k = sicht.gruppe === 'farbe' ? FARBEN[stand(d)[1]] : FILTER[sicht.gruppe].werte(d)[0];
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(d);
  }
  return [...m].sort(([a], [b]) => vergleich(a, b));
}
export function liste() {
  const l = filter
    .treffer(zustand.konzepte)
    .sort((a, b) => (sicht.ab ? -1 : 1) * SPALTEN[sicht.spalte][1](a, b) || vergleich(a.nr, b.nr));
  $('zeilen').replaceChildren(
    ...gruppen(l).flatMap(([name, g]) => [
      ...(name === null
        ? []
        : [
            el(
              'tr',
              { className: 'ort' },
              el('td', { colSpan: 7 }, name, el('span', {}, g.length === 1 ? '1 Konzept' : g.length + ' Konzepte'))
            )
          ]),
      ...g.map(zeile)
    ])
  );
  spaltenZeigen();
  filter.zeigen(zustand.konzepte);
  zustand.listeAkt = l;
  $('b-mappe').hidden = !l.length;
  $('leer').hidden = !!l.length;
  $('leer').textContent = zustand.konzepte.length
    ? 'Kein Konzept passt. Mit «Zurücksetzen» siehst du wieder alle.'
    : 'Noch keine Konzepte. Mit «Neues Einsatzkonzept» legst du das erste an.';
}
function zeile(d) {
  const [s, f] = stand(d),
    n = stammNeu(d);
  return el(
    'tr',
    { onclick: lauf(() => oeffne(d.nr)) },
    el('td', { className: 'nr' }, el('button', { type: 'button' }, d.nr)),
    el(
      'td',
      {},
      el('b', {}, d.titel || 'Ohne Titel'),
      el(
        'span',
        { className: 'unter' },
        [d.untertitel, zuText(d) !== d.untertitel && zuText(d)].filter(Boolean).join(' · ')
      )
    ),
    el('td', {}, d.art),
    el('td', {}, d.version),
    el('td', {}, datumCH(d.stand)),
    el('td', {}, datumCH(d.pruefen) || 'offen'),
    el(
      'td',
      {},
      el('span', { className: 'marke ' + f }, s),
      n.length ? el('span', { className: 'unter' }, n.join(', ')) : null,
      offeneRm(d)
        ? el(
            'span',
            { className: 'unter' },
            offeneRm(d) === 1 ? '1 Rückmeldung offen' : offeneRm(d) + ' Rückmeldungen offen'
          )
        : null
    )
  );
}
export const zurListe = einzeln(async () => {
  if (!zustand.doc) return true;
  if (
    !(await selbst.jetzt()) &&
    !(await frage(`${$('gespeichert').textContent}. Diese Änderungen verwerfen?`, 'Verwerfen'))
  )
    return false;
  selbst.stopp();
  zustand.offen = false;
  zustand.doc = null;
  $('f-form').replaceChildren();
  $('vorschau').replaceChildren();
  if (zustand.listeAlt) await ladeAlles();
  zeige('liste');
  liste();
  return true;
});
