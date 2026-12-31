/* Reiter «Vorschläge»: Stellen aus den offenen Daten, die Feuerwehr entscheidet */
import { artenVon, auftragAus, bausteine, ersterBaustein } from './bausteine.js';
import { FARBE_ANTWORT } from './blaetter.js';
import { untersuchen } from './eigene.js';
import { el, frage, lauf } from './grund.js';
import { feld, knopf } from './felder.js';
import { gewaehlt, merke } from './stand.js';
import { erledigt, mitSchutzgut, schutzgutAus, vorschlaegeVon } from './plan.js';
import { bausteinWahl, massnahmen, ortVon } from './massnahmen.js';
import { male, setzen, sichtbareVorschlaege } from './sicht.js';
import { strecke } from '../teile/kartenblatt.js';
import { waehle, zeigen } from './ansichten.js';
import { pdfZeigen } from './werkzeug.js';
import { EREIGNISSE, STUFEN } from './stufen.js';
import { zustand } from './zustand.js';

const ARTEN = {
  eigen: 'Eigene Punkte',
  bach: 'Bäche und Brücken',
  strasse: 'Strassen',
  unterfuehrung: 'Unterführungen',
  garage: 'Tiefgaragen',
  haus: 'Schulen, Heime, Hallen',
  wohnen: 'Wohnhäuser',
  strom: 'Strom',
  wasser: 'Trinkwasser',
  halt: 'Haltestellen',
  denkmal: 'Denkmäler',
  regen: 'Nur bei Starkregen'
};
const ANTWORT = { '': 'Offen', ja: 'Ja', nein: 'Nein', ort: 'Vor Ort prüfen' };
export const stufen = t =>
  el(
    'div',
    { className: 'stufen' },
    ...Object.entries(EREIGNISSE).map(([q, n]) =>
      el(
        'span',
        { className: 'stufe', style: `background:${STUFEN[t?.[q] || 0][1]}` },
        el('small', {}, n),
        STUFEN[t?.[q] || 0][0]
      )
    )
  );
const auftragFuer = id => zustand.d.auftraege.find(a => erledigt(a, id));
const erster = v => ersterBaustein(bausteine(zustand.einst), v);
function beantworten(v, a) {
  merke();
  const d = zustand.d,
    war = d.antworten[v.id];
  if (a) d.antworten[v.id] = a;
  else delete d.antworten[v.id];
  if (a !== 'ja') for (const x of d.auftraege) if (x.deckt) x.deckt = x.deckt.filter(id => id !== v.id);
  if (a === 'ja' && war !== 'ja') {
    if (mitSchutzgut(v) && !d.schutz.some(s => s.aus === v.id)) d.schutz.push(schutzgutAus(v));
    if (!auftragFuer(v.id)) d.auftraege.push(auftragAus(erster(v), ortVon(v), { aus: v.id }));
  }
}
// Der nächste offene, damit man zügig durchkommt
const naechster = v => {
  const l = sichtbareVorschlaege(),
    i = l.indexOf(v);
  return [...l.slice(i + 1), ...l.slice(0, i)].find(x => !zustand.d.antworten[x.id]);
};

/* ---------- Mehrere Vorschläge mit einer Massnahme ---------- */
const NAH = 150;
let haken = { id: '', an: new Set() };
// Die Strasse steht im Namen: «Dorfbach, Schulstrasse», «Unterführung Schulstrasse», «Schulstrasse 6»
const amWeg = v =>
  zustand.karte.strassen
    .map(s => s.name)
    .filter(n => v.name.includes(n))
    .sort((a, b) => b.length - a.length)[0];
function nachbarn(v) {
  const weg = amWeg(v);
  return vorschlaegeVon(zustand.d, zustand.karte)
    .filter(x => x.id !== v.id)
    .map(x => ({ v: x, m: strecke(x.p, v.p), weg: !!weg && amWeg(x) === weg }))
    .filter(x => x.m < NAH || (x.weg && x.m < 3 * NAH))
    .sort((a, b) => a.m - b.m)
    .slice(0, 10);
}
export function mitgenommen() {
  return zustand.reiter === 'vorschlaege' && zustand.wahl?.id === haken.id ? [...haken.an] : [];
}
async function zusammen(v, baustein) {
  const d = zustand.d,
    ids = [...haken.an],
    da = d.auftraege.find(a => a.aus === v.id) || auftragFuer(v.id),
    // Eigene Aufträge der Nachbarn werden überflüssig
    unnoetig = d.auftraege.filter(a => a !== da && ids.includes(a.aus));
  if (
    unnoetig.length &&
    !(await frage(
      `Bereits angelegt und danach überflüssig: ${unnoetig.map(a => `«${a.titel}»`).join(', ')}. Durch die gemeinsame Massnahme ersetzen?`,
      'Ersetzen'
    ))
  )
    return;
  merke();
  const weg = new Set(unnoetig.map(a => a.id));
  d.auftraege = d.auftraege
    .filter(a => !weg.has(a.id))
    .map(a => ({ ...a, zu: weg.has(a.zu) ? '' : a.zu, von: weg.has(a.von) ? '' : a.von }));
  let a = da && d.auftraege.find(x => x.id === da.id);
  if (!a) d.auftraege.push((a = auftragAus(baustein, ortVon(v), { aus: v.id })));
  for (const x of nachbarn(v)) {
    const id = x.v.id;
    if (ids.includes(id)) {
      d.antworten[id] = 'ja';
      for (const b of d.auftraege) if (b !== a && b.deckt) b.deckt = b.deckt.filter(y => y !== id);
      if (!erledigt(a, id)) a.deckt = [...(a.deckt || []), id];
    } else if (a.deckt?.includes(id)) {
      a.deckt = a.deckt.filter(y => y !== id);
      delete d.antworten[id];
    }
  }
  d.antworten[v.id] = 'ja';
  haken = { id: '', an: new Set() };
  zeigen();
}
function gemeinsam(v) {
  const l = nachbarn(v),
    auftrag = auftragFuer(v.id);
  if (!l.length) return null;
  if (haken.id !== v.id)
    haken = { id: v.id, an: new Set(l.filter(x => auftrag && erledigt(auftrag, x.v.id)).map(x => x.v.id)) };
  const alle = bausteine(zustand.einst),
    wahl = bausteinWahl('Gemeinsame Massnahme', alle, artenVon([v]), erster(v), false),
    ok = knopf(
      '',
      lauf(() =>
        zusammen(
          v,
          alle.find(b => b.id === wahl.value)
        )
      ),
      { className: 'haupt' }
    ),
    knopfText = () => {
      const n = haken.an.size,
        war = l.filter(x => auftrag && erledigt(auftrag, x.v.id)).map(x => x.v.id);
      ok.textContent = n
        ? `${n + 1} Vorschläge mit einer Massnahme erledigen`
        : war.length
          ? 'Nicht mehr zusammennehmen'
          : 'Mit einer Massnahme erledigen';
      // Schon so gespeichert, dann gibt es nichts zu tun
      ok.disabled = n === war.length && war.every(id => haken.an.has(id));
    };
  knopfText();
  return el(
    'details',
    { className: 'gemeinsam', open: haken.an.size > 0 || l.some(x => x.weg) },
    el('summary', {}, `Am gleichen Ort: ${l.length} weitere`),
    el('p', { className: 'klein' }, 'Ankreuzen, was dieselbe Massnahme auch erledigt, zum Beispiel eine Sperrung.'),
    ...l.map(({ v: x, m }) => {
      const k = el('input', { type: 'checkbox', checked: haken.an.has(x.id) });
      k.onchange = () => {
        k.checked ? haken.an.add(x.id) : haken.an.delete(x.id);
        knopfText();
        male();
      };
      return el(
        'label',
        { className: 'haken' },
        k,
        el('span', {}, x.name, el('small', {}, `${x.text}, ${Math.round(m)} m`))
      );
    }),
    !auftrag && el('label', {}, 'Massnahme', wahl),
    auftrag && el('p', { className: 'klein' }, `Massnahme: «${auftrag.titel}»`),
    ok
  );
}
/* ---------- Eigene Punkte ---------- */
function eigenes(v) {
  const wo = () => zustand.d.eigene?.find(x => x.id === v.id);
  return [
    feld('Name', wo, 'name', {
      className: 'erstes',
      maxLength: 80,
      danach: t => (document.querySelector('#links .eintrag.an .was b').textContent = t || 'Eigener Punkt')
    }),
    feld('Was ist hier schon passiert?', wo, 'text', {
      zeilen: 2,
      maxLength: 200,
      danach: t => (document.querySelector('#links .eintrag.an .was small').textContent = t)
    }),
    el('b', {}, 'Das könnte dahinterstecken'),
    el('ul', { className: 'gruende' }, ...v.gruende.map(t => el('li', {}, t))),
    el(
      'div',
      { className: 'zeile punktknoepfe' },
      knopf('Nochmals prüfen', () => {
        merke();
        const { t, gruende, arten } = untersuchen(v.p);
        Object.assign(wo(), { t, gruende, arten });
        zeigen();
      }),
      el('span', { className: 'sp' }),
      knopf(
        'Punkt löschen',
        lauf(async () => {
          if (!(await frage(`Den Punkt «${v.name}» löschen? Aufträge daraus bleiben.`, 'Löschen'))) return;
          merke();
          const d = zustand.d;
          d.eigene = d.eigene.filter(x => x.id !== v.id);
          delete d.antworten[v.id];
          waehle(null);
        })
      )
    )
  ];
}
function genauer(v) {
  const a = zustand.d.antworten[v.id] || '',
    auftrag = auftragFuer(v.id),
    kn = (w, t) =>
      knopf(
        t,
        () => {
          beantworten(v, a === w ? '' : w);
          const n = a !== w && w !== 'ja' && naechster(v);
          n ? waehle('vorschlag', n.id) : zeigen();
        },
        { className: 'antwort ' + w, ariaPressed: String(a === w) }
      );
  return el(
    'div',
    { className: 'genauer' },
    v.art === 'eigen' && eigenes(v),
    v.art !== 'bach' && stufen(v.t), // Punkte im Bach liegen neben der überfluteten Fläche
    el('b', {}, 'Gibt es hier ein Problem?'),
    el('div', { className: 'antworten' }, kn('ja', 'Ja'), kn('nein', 'Nein'), kn('ort', 'Vor Ort prüfen')),
    a === 'ja' && auftrag
      ? massnahmen(auftrag)
      : el(
          'p',
          { className: 'klein' },
          `Bei «Ja» entsteht ${mitSchutzgut(v) ? 'ein Schutzgut und ' : ''}der Entwurf «${auftragAus(erster(v), ortVon(v)).titel}».`
        ),
    gemeinsam(v)
  );
}
let filter = '';
export function vorschlaege() {
  const alle = vorschlaegeVon(zustand.d, zustand.karte),
    offen = alle.filter(v => !zustand.d.antworten[v.id]).length,
    n = {};
  for (const v of alle) n[v.art] = (n[v.art] || 0) + 1;
  const wahl = el(
    'select',
    { id: 'vfilter', ariaLabel: 'Art der Vorschläge' },
    el('option', { value: '' }, `Alle (${alle.length})`),
    ...Object.entries(ARTEN)
      .filter(([k]) => n[k])
      .map(([k, t]) => el('option', { value: k, selected: k === filter }, `${t} (${n[k]})`))
  );
  wahl.onchange = () => {
    filter = wahl.value;
    zustand.wahl = null;
    zeigen();
    male();
  };
  const l = alle.filter(v => !filter || v.art === filter),
    e = zustand.karte.einwohner,
    w = gewaehlt();
  return [
    el('h2', {}, 'Wo sind Probleme zu erwarten?'),
    el(
      'div',
      { className: 'zeile' },
      knopf('+ Eigener Punkt', () => setzen({ was: 'eigen' }), { className: 'haupt' }),
      knopf(
        'Für Workshop drucken',
        lauf(() => pdfZeigen('ws-karte'))
      )
    ),
    el(
      'p',
      { className: 'klein' },
      `Aus offenen Daten von Kanton und Bund. ${alle.length - offen} von ${alle.length} beurteilt.`
    ),
    el(
      'div',
      { className: 'kacheln' },
      ...[30, 100, 300].map(q =>
        el(
          'div',
          {},
          el('small', {}, EREIGNISSE[q]),
          el('b', {}, e[q].toLocaleString('de-CH')),
          el('small', {}, 'Einwohner')
        )
      )
    ),
    wahl,
    el(
      'div',
      { className: 'karten' },
      ...l.map(v => {
        const a = zustand.d.antworten[v.id] || '',
          mit = a === 'ja' && zustand.d.auftraege.find(x => x.deckt?.includes(v.id)),
          an = w?.id === v.id;
        return el(
          'div',
          { className: 'eintrag' + (an ? ' an' : '') },
          el(
            'button',
            {
              type: 'button',
              className: 'zeilenknopf',
              ariaExpanded: String(an),
              onclick: () => waehle(an ? null : 'vorschlag', v.id)
            },
            el('span', { className: 'quadrat', style: `background:${FARBE_ANTWORT[a]}` }, String(alle.indexOf(v) + 1)),
            el(
              'span',
              { className: 'was' },
              el('b', {}, v.name),
              el('small', {}, mit ? `Erledigt mit «${mit.titel}»` : v.text)
            ),
            el('span', { className: 'antwortstand', style: `--f:${FARBE_ANTWORT[a]}` }, ANTWORT[a])
          ),
          an && genauer(v)
        );
      })
    )
  ];
}
