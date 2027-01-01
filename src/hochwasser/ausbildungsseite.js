/* Reiter «Ausbildung»: Informations- und Ausbildungskonzept, Übungen je Auftrag */
import { ausbildung, aufbauzeit, letzteUebung, neueUebung, zeitText } from './ausbildung.js';
import { datumCH, el, heute, lauf } from './grund.js';
import { feld, finde, knopf, listenfeld } from './felder.js';
import { merke } from './stand.js';
import { nummern } from './plan.js';
import { kreis } from './auftraege.js';
import { zeigen } from './ansichten.js';
import { pdfZeigen } from './werkzeug.js';
import { beilageLaden } from './seiten.js';
import { zustand } from './zustand.js';

let offen = '';
const zahl = (name, k) =>
  feld(name, () => ausbildung(zustand.d), k, {
    type: 'number',
    min: 0,
    max: 20,
    lesen: x => Math.max(0, Math.round(+x) || 0)
  });
function uebung(a, u) {
  const hier = () => finde('auftraege', a.id)()?.uebungen?.find(x => x.id === u.id);
  return el(
    'div',
    { className: 'uebung' },
    el(
      'div',
      { className: 'drei' },
      feld('Datum', hier, 'datum', { type: 'date' }),
      feld('Aufbauzeit in Minuten', hier, 'dauer', { type: 'number', min: 0, max: 999 }),
      feld('Beteiligt, Anzahl AdF', hier, 'adf', { type: 'number', min: 0, max: 200 })
    ),
    feld('Was hat gefehlt, was ändern wir?', hier, 'lehren', { zeilen: 2 }),
    knopf('Übung entfernen', () => {
      merke();
      const x = finde('auftraege', a.id)();
      x.uebungen = x.uebungen.filter(y => y.id !== u.id);
      zeigen();
    })
  );
}
function zeile(a, n) {
  const l = letzteUebung(a),
    an = offen === a.id;
  return el(
    'div',
    { className: 'eintrag' + (an ? ' an' : '') },
    el(
      'button',
      {
        type: 'button',
        className: 'zeilenknopf',
        ariaExpanded: String(an),
        onclick() {
          offen = an ? '' : a.id;
          zeigen();
        }
      },
      kreis(n[a.id], a.phase),
      el(
        'span',
        { className: 'was' },
        el('b', {}, a.titel || 'Ohne Titel'),
        el('small', {}, zeitText(aufbauzeit(a), datumCH) || 'Aufbauzeit unbekannt')
      ),
      el(
        'span',
        { className: 'antwortstand', style: `--f:${l ? '#17803d' : '#b45309'}` },
        l ? `Geübt ${datumCH(l.datum)}` : 'Noch nie geübt'
      )
    ),
    an &&
      el(
        'div',
        { className: 'genauer' },
        ...(a.uebungen || []).map(u => uebung(a, u)),
        el(
          'div',
          { className: 'zeile' },
          knopf('Übung eintragen', () => {
            merke();
            const x = finde('auftraege', a.id)();
            x.uebungen = [neueUebung(heute()), ...(x.uebungen || [])];
            zeigen();
          }),
          knopf(
            'Übungsblatt ansehen',
            lauf(() => pdfZeigen('ueb-' + a.id))
          )
        )
      )
  );
}
export function ausbildungsseite() {
  const d = zustand.d,
    x = () => ausbildung(zustand.d),
    n = nummern(d),
    l = d.auftraege.filter(a => !a.zu);
  return [
    el('h2', {}, 'Übungen'),
    el(
      'p',
      { className: 'klein' },
      'Jeder Auftrag ist auch eine Übung. Die gemessene Aufbauzeit erscheint danach auf dem Auftragsblatt und in der Mitteltabelle.'
    ),
    l.length
      ? el('div', { className: 'karten' }, ...l.map(a => zeile(a, n)))
      : el('p', {}, 'Noch keine Aufträge. Sie entstehen aus den Vorschlägen.'),
    l.length > 0 &&
      knopf(
        'Alle Übungsblätter als PDF',
        lauf(() => beilageLaden('uebungsblaetter'))
      ),
    el(
      'section',
      { className: 'phase' },
      el('h2', {}, 'Turnus'),
      el(
        'p',
        { className: 'klein' },
        'Daraus entsteht der Übungsplan für die nächsten vier Jahre. Die Abstände sind ein Vorschlag, der Kanton gibt keine vor.'
      ),
      el(
        'div',
        { className: 'zwei' },
        zahl('Aufträge üben, Anzahl pro Jahr', 'proJahr'),
        zahl('Planübung mit dem Führungsorgan, alle … Jahre', 'stabAlle'),
        zahl('Übung mit allen Partnern, alle … Jahre', 'verbundAlle'),
        zahl('Plan überprüfen, alle … Jahre', 'pruefungAlle')
      ),
      feld('Plan zuletzt überprüft am', x, 'geprueft', { type: 'date' }),
      listenfeld('Zusätzlich überprüfen', x, 'anlaesse', 4)
    ),
    el(
      'section',
      { className: 'phase' },
      el('h2', {}, 'Verantwortlich'),
      el(
        'div',
        { className: 'drei' },
        feld('Information', () => x().wer, 'information'),
        feld('Überprüfung und Nachführung', () => x().wer, 'pruefung'),
        feld('Ausbildung und Übung', () => x().wer, 'ausbildung')
      )
    ),
    el(
      'section',
      { className: 'phase' },
      el('h2', {}, 'Inhalt'),
      el(
        'div',
        { className: 'zwei' },
        listenfeld('Wen informieren wir worüber?', x, 'information', 5),
        listenfeld('Was muss jede und jeder können?', x, 'inhalt', 5)
      ),
      knopf(
        'Konzept ansehen',
        lauf(() => pdfZeigen('konzept'))
      )
    )
  ];
}
