/* Fenster «Pläne wählen» für ein Dossier: alle Register in einer Liste, mit Suche und Filtern.
   Ändert erst mit «Übernehmen» etwas an d.wahl. gehoert(d, art, x) sagt, ob x zum Dossier gehört und warum. */
import { falte } from '../gemeinsam/suchtext.js';
import { dialog, el, haken } from './grund.js';
import { gleicherOrt, wahlSchluessel } from './mappenwahl.js';

const vergleich = new Intl.Collator('de-CH', { numeric: true, sensitivity: 'base' }).compare;
// Jeder Plan einmal. Gewähltes, das (noch) nicht veröffentlicht ist, steht ohne x dabei.
export function planListe(d, arten, vorrat) {
  const l = new Map();
  for (const art of arten)
    for (const x of vorrat[art].l) {
      const id = wahlSchluessel(art, x);
      if (!l.has(id)) l.set(id, { id, art, x });
    }
  for (const [id, an] of Object.entries(d.wahl || {})) {
    const [art, nr] = id.split(/:(.*)/s);
    if (!an || !arten.includes(art) || l.has(id)) continue;
    const da = vorrat.nummer(art, nr); // leer: Diesen Plan gibt es nicht mehr
    if (da) l.set(id, { id, art, nr: da });
  }
  return [...l.values()].sort(
    (a, b) =>
      arten.indexOf(a.art) - arten.indexOf(b.art) ||
      vergleich(a.x?.nr || a.nr || '', b.x?.nr || b.nr || '') ||
      vergleich(a.x?.name || '', b.x?.name || '')
  );
}
export async function plaeneWaehlen(d, arten, vorrat, gehoert, nameVon) {
  const e = { ...d, wahl: { ...d.wahl } },
    stand = p =>
      p.x ? gehoert(e, p.art, p.x) : { dabei: !!e.wahl[p.id], orte: [], grund: 'Noch nicht veröffentlicht' },
    suche = el('input', { type: 'search', placeholder: 'Nummer, Name oder Adresse', ariaLabel: 'Pläne suchen' }),
    auswahlfeld = (name, werte) =>
      el('select', { ariaLabel: name }, ...werte.map(([value, t]) => el('option', { value }, t))),
    register = auswahlfeld('Register', [['', 'Alle Register'], ...arten.map(a => [a, nameVon(a)])]),
    ort = auswahlfeld('Ortschaft', [
      ['', 'Alle Ortschaften'],
      ...vorrat.orte.map(o => [o, o]),
      ['-', 'Ohne Ortschaft']
    ]),
    zeigen = auswahlfeld('Anzeigen', [
      ['', 'Gewählte und andere'],
      ['an', 'Nur gewählte'],
      ['aus', 'Nur nicht gewählte']
    ]),
    zahl = el('b', { role: 'status' }),
    leer = el('p', {}, 'Kein Plan passt zu Suche und Filter.'),
    zeilen = planListe(e, arten, vorrat).map(p => {
      const { x, nr } = p,
        grund = el('small', {}),
        zeile = haken(
          el(
            'span',
            {},
            x ? (p.art === 'hochwasser' ? x.ort : [x.nr, x.name || x.adresse].filter(Boolean).join(' ')) : nr,
            grund
          ),
          false,
          an => {
            setze(p, an);
            nachfuehren();
          },
          `wahl-${p.id}`
        );
      return {
        ...p,
        zeile,
        grund,
        feld: zeile.querySelector('input'),
        text: falte([x?.nr, x?.name, x?.adresse, x?.ort, nr].filter(Boolean).join(' '))
      };
    }),
    titel = new Map(arten.map(a => [a, el('h3', {}, nameVon(a))]));
  function setze(p, an) {
    const z = stand(p);
    // Was der Vorgabe entspricht, folgt weiterhin der Ortschaft
    if (p.x ? an === z.vorgabe && !z.unklar : !an) delete e.wahl[p.id];
    else e.wahl[p.id] = an;
  }
  // Ein Einsatzplan kann Konzepte und Feuerwehrpläne mitbringen, darum ändern sich auch andere Zeilen
  function nachfuehren() {
    for (const p of zeilen) {
      const z = stand(p);
      p.feld.checked = z.dabei;
      p.grund.textContent = [p.x?.adresse && p.x.name && p.x.adresse, z.grund].filter(Boolean).join(' · ');
    }
    zahl.textContent = `${zeilen.filter(p => p.feld.checked).length} von ${zeilen.length} gewählt`;
  }
  const sichtbar = () => zeilen.filter(p => !p.zeile.hidden);
  function filtern() {
    const w = falte(suche.value).split(/\s+/).filter(Boolean);
    for (const p of zeilen) {
      const { orte, alle } = stand(p);
      p.zeile.hidden = !(
        w.every(t => p.text.includes(t)) &&
        (!register.value || register.value === p.art) &&
        (!ort.value ||
          (ort.value === '-' ? !alle && !orte.length : alle || orte.some(o => gleicherOrt(o, ort.value)))) &&
        (!zeigen.value || (zeigen.value === 'an') === p.feld.checked)
      );
    }
    const da = sichtbar();
    for (const [a, t] of titel) t.hidden = !da.some(p => p.art === a);
    leer.hidden = !!da.length;
    alleAn.disabled = alleAus.disabled = !da.length;
  }
  const alleSetzen = an => () => {
      for (const p of sichtbar()) {
        // Was ein Einsatzplan schon mitbringt, nicht nochmals separat
        if (an && p.x && stand(p).beimPlan) continue;
        setze(p, an);
      }
      nachfuehren();
    },
    alleAn = el('button', { type: 'button', onclick: alleSetzen(true) }, 'Alle angezeigten wählen'),
    alleAus = el('button', { type: 'button', onclick: alleSetzen(false) }, 'Alle angezeigten weglassen');
  suche.oninput = register.onchange = ort.onchange = zeigen.onchange = filtern;
  nachfuehren();
  filtern();
  const ok = await dialog(
    'planwahl',
    el('h2', {}, 'Pläne wählen'),
    el('div', { className: 'planfilter' }, suche, arten.length > 1 && register, ort, zeigen),
    el('div', { className: 'zeile' }, zahl, el('div', { className: 'sp' }), alleAn, alleAus),
    el(
      'div',
      { className: 'planliste' },
      ...arten.flatMap(a => [titel.get(a), ...zeilen.filter(p => p.art === a).map(p => p.zeile)]),
      leer
    ),
    zu =>
      el(
        'div',
        { className: 'zeile' },
        el('div', { className: 'sp' }),
        el('button', { type: 'button', onclick: () => zu(false) }, 'Abbrechen'),
        el('button', { type: 'button', className: 'haupt', onclick: () => zu(true) }, 'Übernehmen')
      )
  );
  if (ok) d.wahl = e.wahl;
}
