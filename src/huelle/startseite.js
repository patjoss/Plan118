/* Startseite: Begrüssung und Suche, eine Karte pro Werkzeug, zuletzt Bearbeitetes und was zu erledigen ist */
import { datumCH } from '../gemeinsam/dom.js';
import { Lader } from '../gemeinsam/lader.js';
import { hinweisAb, lizenzStand, ohneLizenz } from '../gemeinsam/lizenz.js';
import { Einstellungen } from './einstellungen.js';
import { $, bild, el, lauf } from './grund.js';
import { Huelle, WERKZEUGE } from './huelle.js';

let suchtext = '';
const FARBEN = ['gruen', 'gelb', 'rot'];
const auf = (name, f) => lauf(() => Huelle.imWerkzeug(name, f));
const symbol = name => bild(WERKZEUGE.find(w => w[0] === name)[1]);

function gruss(jetzt = new Date()) {
  const h = jetzt.getHours(),
    name = (localStorage.getItem('name') || '').trim().split(/\s+/)[0];
  return (h < 5 ? 'Hallo' : h < 11 ? 'Guten Morgen' : h < 18 ? 'Guten Tag' : 'Guten Abend') + (name && `, ${name}`);
}
const datum = () =>
  new Date().toLocaleDateString('de-CH', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

// Eine Planart: Anzahl, Anteil pro Stand und nur die Stände, die es gibt. Ein Klick daneben öffnet die Liste.
function karte({ name, titel, s }) {
  const liste = auf(name, w => w.farbe('alle')),
    da = s ? FARBEN.filter(f => s.farben[f]) : [],
    text = { gruen: 'aktuell', gelb: 'nicht aktuell', rot: s?.rot };
  return el(
    'section',
    { className: 'werkzeugzeile', onclick: e => s && !e.target.closest('button') && liste() },
    el(
      'h2',
      { ariaLabel: titel },
      el(
        'button',
        { type: 'button', disabled: !s, ariaLabel: titel + ', Liste öffnen', onclick: liste },
        symbol(name),
        el('span', {}, titel),
        s && el('b', { className: 'anzahl' }, String(s.anzahl))
      )
    ),
    el(
      'button',
      {
        type: 'button',
        className: 'neu',
        disabled: !s,
        title: s?.neu || 'Neu',
        ariaLabel: s?.neu || 'Neu',
        onclick: auf(name, w => w.neu())
      },
      bild('neu')
    ),
    s
      ? el(
          'div',
          { className: 'balken', ariaHidden: 'true' },
          ...da.map(f => el('i', { className: f, style: `flex-grow:${s.farben[f]}` }))
        )
      : el('p', { className: 'laedt' }, Lader.bild(40), 'Wird geladen …'),
    s &&
      el(
        'div',
        { className: 'zahlen' },
        ...(da.length
          ? da.map(f =>
              el(
                'button',
                { type: 'button', className: f, onclick: auf(name, w => w.farbe(f)) },
                el('i'),
                el('b', {}, String(s.farben[f])),
                ' ' + text[f]
              )
            )
          : [el('span', {}, 'Noch keine')])
      )
  );
}

const eintrag = (name, p) =>
  el(
    'li',
    {},
    el(
      'button',
      { type: 'button', onclick: auf(name, w => w.oeffneNr(p.nr)) },
      symbol(name),
      el('span', { className: 'nr' }, p.titel),
      el(
        'span',
        { className: 'was' },
        el('b', {}, p.name),
        el('small', {}, [p.adresse, p.zeit, p.von].filter(Boolean).join(' · '))
      ),
      p.stand && el('i', { className: 'punkt ' + p.stand, title: p.standName, role: 'img', ariaLabel: p.standName })
    )
  );

function zuletzt(fertig) {
  const l = fertig
    .flatMap(d => d.s.zuletzt.map(p => [d.name, p]))
    .sort((a, b) => b[1].am.localeCompare(a[1].am))
    .slice(0, 8);
  return el(
    'section',
    { className: 'feld' },
    el('h2', {}, 'Zuletzt bearbeitet'),
    l.length
      ? el('ul', { className: 'liste' }, ...l.map(x => eintrag(...x)))
      : el(
          'div',
          { className: 'nochleer' },
          el('img', { src: 'logo.svg', alt: '' }),
          el('p', {}, 'Noch keine Pläne. Mit «Neuer Einsatzplan» legst du den ersten an.')
        )
  );
}

function erledigen(fertig) {
  const offen = fertig.filter(d => d.s.offen.length);
  const gruppe = d =>
    el(
      'div',
      { className: 'gruppe' },
      el('h3', {}, d.titel),
      el(
        'ul',
        { className: 'liste' },
        ...d.s.offen.map(o =>
          el(
            'li',
            {},
            el(
              'button',
              { type: 'button', onclick: auf(d.name, w => w.filter(o.text)) },
              o.text,
              el('span', { className: 'n' }, String(o.n))
            )
          )
        )
      )
    );
  const hydranten = lauf(() => Einstellungen.springe('hydranten'));
  return el(
    'section',
    { className: 'feld' },
    el(
      'div',
      { className: 'zeile' },
      el('h2', {}, 'Zu erledigen'),
      el('div', { className: 'sp' }),
      el(
        'button',
        { type: 'button', className: 'link', onclick: lauf(() => Huelle.zeige('offen')) },
        'Alle offenen Punkte'
      )
    ),
    ...(offen.length ? offen.map(gruppe) : [el('p', { className: 'nichts' }, 'Nichts offen.')]),
    fertig[0] &&
      !fertig[0].s.dienste &&
      el(
        'p',
        { className: 'nichts' },
        'Es sind noch keine Hydranten eingerichtet. ',
        el('button', { type: 'button', className: 'link', onclick: hydranten }, 'Hydranten einrichten')
      )
  );
}

const zurLizenz = () => lauf(() => Einstellungen.springe('lizenz'));
// Rechtzeitig vor dem Ablauf und in der Nachfrist, damit niemand vom Hinweis auf den Plänen überrascht wird
function lizenzAblauf(l) {
  const text = {
    fremd: () => [
      'Die Lizenz gilt für eine andere Organisation.',
      `Sie ist ausgestellt für «${l.name}». Auf den Ausdrucken steht darum der Hinweis auf Plan118.`
    ],
    bald: () => ['Die Lizenz läuft bald ab.', `Sie gilt noch bis ${datumCH(l.bis)}.`],
    nachfrist: () => [
      'Die Lizenz ist abgelaufen.',
      `Ab ${datumCH(hinweisAb(l))} steht auf den Ausdrucken wieder der Hinweis auf Plan118.`
    ]
  }[lizenzStand(l)]?.();
  return (
    text &&
    el(
      'div',
      { className: 'warnung zeile' },
      el('b', {}, text[0]),
      el('span', {}, text[1]),
      el('div', { className: 'sp' }),
      el('button', { type: 'button', onclick: zurLizenz() }, 'Ansehen')
    )
  );
}
const lizenzZeile = l =>
  el(
    'p',
    { className: 'lizenzzeile' },
    ohneLizenz(l) ? 'Freie Version von Plan118. ' : `Lizenziert für ${l.name}. `,
    el('button', { type: 'button', className: 'link', onclick: zurLizenz() }, 'Lizenz')
  );

function treffer(fertig, t) {
  const l = fertig.map(d => [d, d.w.finde(t)]).filter(x => x[1].length);
  if (!l.length) return [el('section', { className: 'feld' }, el('p', { className: 'nichts' }, 'Nichts gefunden.'))];
  return l.map(([d, ps]) =>
    el(
      'section',
      { className: 'feld' },
      el('h2', {}, `${d.titel} (${ps.length})`),
      el('ul', { className: 'liste' }, ...ps.slice(0, 30).map(p => eintrag(d.name, p))),
      ps.length > 30 && el('button', { type: 'button', onclick: auf(d.name, w => w.suche(t)) }, 'Alle zeigen')
    )
  );
}

// «frisch»: gerade geöffnet, eine frühere Suche soll die Übersicht nicht verdecken
export function startseite(frisch = false) {
  if (frisch) suchtext = '';
  const da = WERKZEUGE.map(([name, , titel]) => ({
      name,
      titel,
      w: Huelle.geladen[name],
      s: Huelle.geladen[name]?.stand()
    })),
    fertig = da.filter(d => d.s),
    doppelt = fertig[0]?.s.doppelt || 0;
  const uebersicht = el(
    'div',
    { className: 'stapel' },
    doppelt > 0 &&
      el(
        'div',
        { className: 'warnung zeile' },
        el('b', {}, doppelt === 1 ? 'Eine Nummer gibt es doppelt.' : `${doppelt} Nummern gibt es doppelt.`),
        el('div', { className: 'sp' }),
        el('button', { type: 'button', onclick: auf('einsatzplan', w => w.suche('')) }, 'Ansehen')
      ),
    lizenzAblauf(Huelle.lizenz),
    el('div', { className: 'karten' }, ...da.map(karte)),
    el('div', { className: 'spalten' }, erledigen(fertig), zuletzt(fertig)),
    lizenzZeile(Huelle.lizenz)
  );
  // Sucht beim Tippen in allen Werkzeugen
  const gefunden = el('div', { className: 'stapel' }),
    suche = el('input', {
      id: 's-suche',
      type: 'search',
      value: suchtext,
      placeholder: 'Adresse, Objekt oder Nummer suchen',
      ariaLabel: 'In allen Plänen suchen'
    });
  const suchen = () => {
    suchtext = suche.value;
    const an = !!suchtext.trim();
    uebersicht.hidden = an;
    gefunden.hidden = !an;
    if (an) gefunden.replaceChildren(...treffer(fertig, suchtext));
  };
  suche.oninput = suchen;
  const fokus = document.activeElement?.id === 's-suche';
  $('start').replaceChildren(
    el(
      'header',
      { className: 'begruessung' },
      el('div', {}, el('h1', {}, gruss()), el('p', {}, datum())),
      el('div', { className: 'suche' }, suche)
    ),
    el('div', { className: 'stapel' }, uebersicht, gefunden)
  );
  suchen();
  if (fokus) suche.focus();
}
