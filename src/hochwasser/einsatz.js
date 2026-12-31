/* Reiter «Einsatz»: Phase auslösen, Aufträge verfolgen, Verlauf schreiben */
import { el, frage, herunterladen, ichBin, lauf, melde, legeAb, unterordner } from './grund.js';
import { verlauf, zeit } from './blaetter.js';
import { blattPdf } from './druck.js';
import { kreis } from './auftraege.js';
import { knopf } from './felder.js';
import { angefasst } from './stand.js';
import { nummern } from './plan.js';
import { hin } from './sicht.js';
import { zeigen } from './ansichten.js';
import { zielOrdner } from './werkzeug.js';
import { PHASEN } from './stufen.js';
import { zustand } from './zustand.js';

const ALLE = { gruen: { name: 'Grün', farbe: '#1c8a42', schrift: '#ffffff' }, ...PHASEN };
const SCHRITT = {
  '': ['Auslösen', 'laeuft', 'ausgelöst'],
  laeuft: ['Erledigt', 'erledigt', 'erledigt'],
  erledigt: ['Wieder öffnen', '', 'wieder offen']
};
const NAME = { '': 'Bereit', laeuft: 'Läuft', erledigt: 'Erledigt' };
// Der Einsatz wird nie rückgängig gemacht: Was geschrieben ist, bleibt im Verlauf
function notiere(text) {
  zustand.d.einsatz.log.push({ t: new Date().toISOString(), text, von: ichBin() });
  angefasst(false);
  zeigen();
}
const beginnen = art => {
  zustand.d.einsatz = { start: new Date().toISOString(), art, phase: 'gruen', stand: {}, log: [] };
  notiere(`${art} begonnen`);
};
const verlaufPdf = async d => new Blob([await blattPdf(verlauf(d))], { type: 'application/pdf' });
const verlaufName = d =>
  `Verlauf ${d.einsatz.art} ${d.einsatz.start.slice(0, 16).replace('T', ' ').replace(':', '')}.pdf`;
async function beenden() {
  const art = zustand.d.einsatz.art;
  if (
    !(await frage(
      `${art} beenden? Der Verlauf wird als PDF abgelegt, danach sind alle Aufträge wieder bereit.`,
      'Beenden'
    ))
  )
    return;
  notiere(`${art} beendet`);
  const d = zustand.d,
    b = await verlaufPdf(d),
    name = verlaufName(d);
  if (zustand.ziel) {
    await legeAb(unterordner(zielOrdner(d), 'Verlauf'), name, b);
  } else herunterladen(b, name);
  d.einsatz = null;
  angefasst(false);
  zeigen();
  melde(zustand.ziel ? `Verlauf abgelegt: ${name}` : `Verlauf heruntergeladen: ${name}`);
}
function auftrag(a, n) {
  const e = zustand.d.einsatz,
    s = e.stand[a.id] || '',
    [text, neu, wort] = SCHRITT[s];
  return el(
    'div',
    { className: 'eintrag lauf ' + s },
    kreis(n[a.id], a.phase),
    el(
      'button',
      { type: 'button', className: 'was', onclick: () => a.p && hin(a.p, 0.5) },
      el('b', {}, a.titel || 'Ohne Titel'),
      el('small', {}, `${NAME[s]}, ${a.personal || 0} AdF`)
    ),
    knopf(
      'Blatt',
      lauf(() => blattZeigen(a.id)),
      { ariaLabel: `Auftragsblatt ${n[a.id]} ansehen` }
    ),
    knopf(
      text,
      () => {
        e.stand[a.id] = neu;
        notiere(`Auftrag ${n[a.id]} ${wort}: ${a.titel}`);
      },
      { className: s ? '' : 'haupt' }
    )
  );
}
let blattZeigen = () => {};
export const blattZeiger = f => (blattZeigen = f);
export function einsatz() {
  const d = zustand.d,
    e = d.einsatz,
    n = nummern(d);
  if (!e)
    return [
      el('h2', {}, 'Einsatz'),
      el(
        'p',
        {},
        'Im Einsatz löst du hier Phasen und Aufträge aus. Plan118 schreibt jeden Schritt mit Uhrzeit in den Verlauf.'
      ),
      el('p', { className: 'klein' }, 'Bitte an einem Gerät führen. Der Plan selbst bleibt dabei unverändert.'),
      el(
        'div',
        { className: 'zeile' },
        knopf('Einsatz beginnen', () => beginnen('Einsatz'), { className: 'haupt' }),
        knopf('Übung beginnen', () => beginnen('Übung'))
      )
    ];
  const l = d.auftraege.filter(a => a.phase === e.phase),
    andere = d.auftraege.filter(a => a.phase !== e.phase && e.stand[a.id] === 'laeuft'),
    text = el('input', { placeholder: 'Meldung oder Entscheid', ariaLabel: 'Meldung oder Entscheid', maxLength: 300 }),
    eintragen = () => {
      const t = text.value.trim();
      if (!t) return;
      notiere(t);
      document.querySelector('.meldung-neu input')?.focus();
    };
  text.onkeydown = x => x.key === 'Enter' && eintragen();
  return [
    el('div', { className: 'zeile' }, el('h2', {}, e.art), el('span', { className: 'klein' }, 'seit ' + zeit(e.start))),
    el(
      'div',
      { className: 'phasenwahl' },
      ...Object.entries(ALLE).map(([p, x]) =>
        knopf(
          x.name,
          () => {
            if (e.phase === p) return;
            e.phase = p;
            notiere(`Phase ${x.name} ausgelöst`);
          },
          { style: `--p:${x.farbe};--s:${x.schrift}`, ariaPressed: String(e.phase === p) }
        )
      )
    ),
    PHASEN[e.phase] && [
      el('h3', {}, 'Kommandogespräch und Entscheid'),
      el('ul', { className: 'entscheid' }, ...d.phasen[e.phase].entscheid.map(t => el('li', {}, t)))
    ],
    el(
      'h3',
      {},
      l.length
        ? `Aufträge Phase ${ALLE[e.phase].name}`
        : e.phase === 'gruen'
          ? 'Normalzustand, Wetterlage beobachten'
          : 'Keine Aufträge in dieser Phase'
    ),
    el('div', { className: 'karten' }, ...l.map(a => auftrag(a, n))),
    andere.length > 0 && [
      el('h3', {}, 'Läuft aus anderen Phasen'),
      el('div', { className: 'karten' }, ...andere.map(a => auftrag(a, n)))
    ],
    el('h3', {}, 'Verlauf'),
    el('div', { className: 'zeile meldung-neu' }, text, knopf('Eintragen', eintragen)),
    el(
      'ol',
      { className: 'verlauf' },
      ...[...e.log]
        .reverse()
        .map(z => el('li', {}, el('time', {}, zeit(z.t)), el('span', {}, z.text, z.von && el('small', {}, z.von))))
    ),
    el(
      'div',
      { className: 'zeile' },
      knopf(
        'Verlauf als PDF',
        lauf(async () => herunterladen(await verlaufPdf(zustand.d), verlaufName(zustand.d)))
      ),
      el('span', { className: 'sp' }),
      knopf(`${e.art} beenden`, lauf(beenden))
    )
  ];
}
