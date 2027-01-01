/* Die Reiter ohne Karte: Phasen, Mittel, Pakete */
import { el, frage, herunterladen, lauf, melde } from './grund.js';
import { feld, knopf, listenfeld } from './felder.js';
import { angefasst, merke } from './stand.js';
import { bedarf, fehlt, nummern, personalJePhase } from './plan.js';
import { beilagePdf, einzelne, drucken, ordnerPdf, zipBauen } from './druck.js';
import { kreis } from './auftraege.js';
import { reiter, waehle, zeigen } from './ansichten.js';
import { PHASEN } from './stufen.js';
import { ABONNIEREN, alarmeFuer, eingetragen, eintragen } from './alarme.js';
import { zustand } from './zustand.js';

const farben = p => `--p:${PHASEN[p].farbe};--s:${PHASEN[p].schrift}`;
export function phasen() {
  const d = zustand.d,
    n = nummern(d);
  return [
    el(
      'p',
      { className: 'klein' },
      'Je Zeile ein Eintrag. Die Phasen und Auslöser stammen aus dem Leitfaden des Kantons und lassen sich anpassen.'
    ),
    ...alarmeFuer(zustand.karte.baeche)
      .filter(a => !eingetragen(d, a))
      .map(a =>
        el(
          'section',
          { className: 'phase' },
          el('h2', {}, `${a.name} als Auslöser`),
          el(
            'p',
            { className: 'klein' },
            `Der Kanton alarmiert Feuerwehren automatisch. Vorschlag: ${Object.entries(a.phasen)
              .map(([p, t]) => `Phase ${PHASEN[p].name} bei ${t.split(', ').at(-1)}`)
              .join(', ')}. Den Alarm musst du beim Kanton `,
            el('a', { href: ABONNIEREN, target: '_blank', rel: 'noopener' }, 'abonnieren'),
            '.'
          ),
          knopf('Als Auslöser eintragen', () => {
            merke();
            eintragen(zustand.d, a);
            zeigen();
          })
        )
      ),
    ...Object.entries(PHASEN).map(([p, x]) =>
      el(
        'section',
        { className: 'phase', style: farben(p) },
        el('h2', {}, 'Phase ' + x.name),
        el(
          'div',
          { className: 'zwei' },
          listenfeld('Auslöser', () => zustand.d.phasen[p], 'ausloeser', 4),
          listenfeld('Kommandogespräch und Entscheid', () => zustand.d.phasen[p], 'entscheid', 4)
        ),
        el(
          'div',
          { className: 'zeile' },
          ...d.auftraege
            .filter(a => a.phase === p)
            .map(a =>
              el(
                'button',
                {
                  type: 'button',
                  className: 'mini',
                  onclick() {
                    reiter('auftraege');
                    waehle('auftrag', a.id);
                  }
                },
                kreis(n[a.id], p),
                a.titel || 'Ohne Titel'
              )
            )
        )
      )
    ),
    el(
      'section',
      { className: 'phase' },
      el('h2', {}, 'Meldeweg'),
      el(
        'p',
        { className: 'klein' },
        'Telefonnummern stehen nur in der zentralen Kontaktliste, damit hier nichts veraltet.'
      ),
      ...d.meldeweg.map((_, i) =>
        el(
          'div',
          { className: 'weg' },
          feld(`Stelle ${i + 1}`, () => zustand.d.meldeweg[i], 0),
          feld('Aufgabe', () => zustand.d.meldeweg[i], 1),
          knopf(
            '×',
            () => {
              merke();
              zustand.d.meldeweg.splice(i, 1);
              zeigen();
            },
            { ariaLabel: `Stelle ${i + 1} entfernen` }
          )
        )
      ),
      knopf('+ Stelle', () => {
        merke();
        zustand.d.meldeweg.push(['', '']);
        zeigen();
      })
    )
  ];
}

export function mittel() {
  const d = zustand.d,
    p = personalJePhase(d),
    l = bedarf(d),
    knapp = () => bedarf(zustand.d).filter(m => m.da != null && m.da < m.n).length,
    zahl = x => (x === '' ? undefined : Math.max(0, Math.round(+x) || 0)),
    rest = m => (m.da == null ? '' : m.da < m.n ? `${m.n - m.da} fehlen` : 'Reicht');
  return [
    el('h2', {}, 'Personal'),
    el(
      'div',
      { className: 'kacheln' },
      ...Object.entries(PHASEN).map(([k, x]) =>
        el(
          'div',
          { className: 'phasenkachel', style: farben(k) },
          el('small', {}, 'Phase ' + x.name),
          el('b', {}, `${p[k]} AdF`)
        )
      )
    ),
    feld('Verfügbar, Anzahl AdF', () => zustand.d, 'personal', { type: 'number', min: 0, max: 999 }),
    el('h2', {}, 'Material'),
    el(
      'p',
      { className: 'klein' },
      'Der Bedarf ergibt sich aus allen Aufträgen. Trage ein, was vorhanden ist, dann zeigt Plan118, was fehlt.'
    ),
    l.length
      ? el(
          'table',
          { className: 'mittel' },
          el('thead', {}, el('tr', {}, ...['Mittel', 'Bedarf', 'Bestand', ''].map(t => el('th', {}, t)))),
          el(
            'tbody',
            {},
            ...l.map(m => {
              const s = el('td', { className: m.da < m.n ? 'knapp' : '' }, rest(m)),
                e = el('input', { type: 'number', min: 0, value: m.da ?? '', ariaLabel: 'Bestand ' + m.name });
              e.oninput = () => {
                merke('bestand' + m.name);
                const da = zahl(e.value);
                if (da == null) delete zustand.d.bestand[m.name];
                else zustand.d.bestand[m.name] = da;
                s.textContent = rest({ ...m, da });
                s.className = da < m.n ? 'knapp' : '';
              };
              return el('tr', {}, el('td', {}, m.name), el('td', {}, String(m.n)), el('td', {}, e), s);
            })
          )
        )
      : el('p', {}, 'Noch kein Material. Es steht bei den Aufträgen, je Zeile mit Anzahl.'),
    knapp() > 0 &&
      el(
        'p',
        { className: 'knapp' },
        'Zu wenig Material: Bestand ergänzen, bei Nachbarn anfragen oder Aufträge staffeln.'
      )
  ];
}

const paket = f =>
  lauf(async () => {
    const l = fehlt(zustand.d);
    if (l.length && !(await frage(`Noch offen: ${l.join('. ')}. Trotzdem erstellen?`, 'Erstellen'))) return;
    const { d, karte } = zustand,
      name = `Einsatzplanung Hochwasser ${d.gemeinde.name}`;
    zustand.druckt = true;
    zeigen();
    try {
      const gedruckt = await drucken(d, karte, t => melde(t + ' …'));
      await f(d, gedruckt, name);
      melde('Fertig');
    } finally {
      zustand.druckt = false;
      if (zustand.d) zeigen();
    }
  });
export async function beilageLaden(art) {
  zustand.druckt = true;
  zeigen();
  try {
    const { name, pdf } = await beilagePdf(zustand.d, zustand.karte, art, t => melde(t + ' …'));
    await herunterladen(new Blob([pdf], { type: 'application/pdf' }), name);
    melde('Fertig');
  } finally {
    zustand.druckt = false;
    if (zustand.d) zeigen();
  }
}
export function pakete() {
  const d = zustand.d,
    l = fehlt(d),
    ck = el('input', { type: 'checkbox', checked: d.online });
  ck.onchange = () => {
    zustand.d.online = ck.checked;
    angefasst(false);
  };
  const karte = (titel, text, ...rest) =>
    el('section', { className: 'paket' }, el('h2', {}, titel), el('p', {}, text), ...rest);
  return [
    l.length > 0 &&
      el('div', { className: 'achtung' }, el('b', {}, 'Noch offen'), el('ul', {}, ...l.map(t => el('li', {}, t)))),
    el(
      'div',
      { className: 'pakete' },
      karte(
        'Gesamtpaket',
        'Alle Blätter als einzelne PDF in einem ZIP, nach Ordnern sortiert. Dazu das ganze Dossier in einem PDF.',
        knopf(
          'ZIP erstellen',
          paket(async (d, g, name) =>
            herunterladen(
              await zipBauen([{ name: name + '.pdf', pdf: await ordnerPdf(d, g) }, ...einzelne(g)]),
              name + '.zip'
            )
          ),
          { className: 'haupt', disabled: !!zustand.druckt }
        )
      ),
      karte(
        'Für den Ordner',
        'Ein PDF zum Ausdrucken: Deckblatt, neun Register mit Trennblättern und alle Blätter in der richtigen Reihenfolge.',
        knopf(
          'PDF mit Register erstellen',
          paket(async (d, g, name) =>
            herunterladen(new Blob([await ordnerPdf(d, g)], { type: 'application/pdf' }), name + '.pdf')
          ),
          { className: 'haupt', disabled: !!zustand.druckt }
        )
      ),
      karte(
        'Online',
        'Kommt mit den Einsatzplänen in dasselbe Online-Paket, mit Kennwort und auch offline am Handy. Dafür zuerst oben rechts veröffentlichen.',
        el('label', { className: 'ck' }, ck, 'Ins Online-Paket aufnehmen')
      ),
      karte(
        'Gefährdungsdossier',
        'Arbeitspapier für Workshop und Begehung: Schwachstellen, Früherkennung und je eine Karte für HQ30, HQ100, HQ300, Extremhochwasser und Starkregen.',
        knopf(
          'Gefährdungsdossier erstellen',
          lauf(() => beilageLaden('gefaehrdung')),
          { className: 'haupt', disabled: !!zustand.druckt }
        )
      )
    )
  ];
}
