/* Kalender: Aufträge, befristete Hinweise und Prüfungen aus allen Werkzeugen. Die Termine stehen in den Plänen, hier wird nichts gespeichert. */
import { $, el, lauf } from './grund.js';
import { Huelle, WERKZEUGE } from './huelle.js';

export const Kalender = (() => {
  const ARTEN = {
    auftrag: ['Aufträge', 'Auftrag'],
    hinweis: ['Befristete Hinweise', 'Hinweis läuft ab'],
    pruefung: ['Prüfungen', 'Prüfung'],
    sperrung: ['Einsatzinformationen', 'Einsatzinformation']
  };
  const iso = d =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
    datum = t => new Date(t + 'T12:00'),
    lang = t =>
      datum(t).toLocaleDateString('de-CH', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
    kurz = t => datum(t).toLocaleDateString('de-CH', { day: 'numeric', month: 'short', year: 'numeric' });
  // Eine Sperrung gilt vom ersten bis zum letzten Tag, alles andere an einem Tag
  const amTag = (t, tag) => (t.bis ? t.datum <= tag && tag <= t.bis : t.datum === tag);
  // Was über mehrere Tage gilt, liegt in jeder Woche auf derselben Zeile. Liefert Balken mit Spalte, Länge und Zeile.
  function balken(l, woche) {
    const frei = []; // pro Zeile die erste freie Spalte
    return l
      .filter(t => t.bis && t.datum <= woche[6] && t.bis >= woche[0])
      .map(t => ({
        t,
        von: Math.max(
          0,
          woche.findIndex(x => x >= t.datum)
        ),
        zu: woche.findLastIndex(x => x <= t.bis),
        davor: t.datum < woche[0],
        danach: t.bis > woche[6]
      }))
      .sort((a, b) => a.von - b.von || b.zu - a.zu)
      .map(b => {
        const i = frei.findIndex(f => f <= b.von),
          zeile = i < 0 ? frei.length : i;
        frei[zeile] = b.zu + 1;
        return { ...b, zeile };
      });
  }
  const PLATZ = 3; // so viele Zeilen haben in einem Tag Platz
  const aus = new Set();
  let monat = null,
    tag = '';
  const alle = () =>
    WERKZEUGE.flatMap(([name]) => (Huelle.geladen[name]?.termine?.() || []).map(t => ({ ...t, werkzeug: name })))
      .filter(t => !aus.has(t.art))
      .sort((a, b) => a.datum.localeCompare(b.datum) || a.titel.localeCompare(b.titel, 'de', { numeric: true }));
  const oeffnen = t => lauf(() => Huelle.imWerkzeug(t.werkzeug, w => w.oeffneNr(t.nr)));
  function zeige() {
    const heute = iso(new Date());
    monat ??= heute.slice(0, 7);
    const l = alle(),
      spaet = l.filter(t => t.datum && !t.bis && t.datum < heute),
      offen = l.filter(t => !t.datum),
      [j, m] = monat.split('-').map(Number);
    const blaettern = n => () => {
      const d = new Date(j, m - 1 + n, 1);
      monat = iso(d).slice(0, 7);
      tag = '';
      zeige();
    };
    // Immer ganze Wochen, Montag zuerst
    const erster = new Date(j, m - 1, 1),
      start = new Date(j, m - 1, 1 - ((erster.getDay() + 6) % 7)),
      wochen = Math.ceil((((erster.getDay() + 6) % 7) + new Date(j, m, 0).getDate()) / 7),
      tage = Array.from({ length: wochen * 7 }, (_, i) =>
        iso(new Date(start.getFullYear(), start.getMonth(), start.getDate() + i))
      );
    const waehle = t => () => {
      tag = tag === t ? '' : t;
      zeige();
    };
    const jeWoche = Array.from({ length: wochen }, (_, i) => balken(l, tage.slice(i * 7, i * 7 + 7)));
    const feld = (t, i) => {
      const da = l.filter(x => amTag(x, t)),
        spalte = i % 7,
        heutige = jeWoche[(i - spalte) / 7].filter(b => b.von <= spalte && spalte <= b.zu),
        zeilen = Array.from({ length: Math.min(PLATZ, Math.max(0, ...heutige.map(b => b.zeile + 1))) }, (_, z) => {
          const b = heutige.find(b => b.zeile === z && b.von === spalte);
          if (!b) return el('span', { className: 'termin luecke' });
          return el(
            'span',
            {
              className: `termin spanne ${b.t.art}${b.davor ? ' davor' : ''}${b.danach ? ' danach' : ''}`,
              style: `--tage:${b.zu - b.von + 1}`
            },
            b.t.name
          );
        }),
        marken = Object.keys(ARTEN).flatMap(a => {
          const x = da.filter(q => q.art === a && !q.bis);
          return x.length > 2
            ? [el('span', { className: 'termin ' + a }, `${x.length} ${ARTEN[a][0]}`)]
            : x.map(q => el('span', { className: 'termin ' + a, title: `${q.titel} ${q.name}: ${q.text}` }, q.name));
        });
      const mehr = heutige.filter(b => b.zeile >= PLATZ).length + Math.max(0, marken.length - (PLATZ - zeilen.length));
      const b = el(
        'button',
        {
          type: 'button',
          className: 'tag' + (t.slice(0, 7) !== monat ? ' fremd' : '') + (t === heute ? ' heute' : ''),
          ariaPressed: String(t === tag),
          ariaLabel: `${lang(t)}, ${da.length === 1 ? '1 Termin' : da.length + ' Termine'}`,
          onclick: waehle(t)
        },
        el('b', {}, String(+t.slice(8))),
        ...zeilen,
        ...marken.slice(0, PLATZ - zeilen.length),
        mehr > 0 && el('small', {}, `+${mehr} weitere`)
      );
      return b;
    };
    const zeileT = t =>
      el(
        'li',
        {},
        el(
          'button',
          { type: 'button', onclick: oeffnen(t) },
          el('i', { className: 'termin ' + t.art, ariaHidden: 'true' }),
          el(
            'span',
            {},
            el('b', {}, t.text),
            el(
              'small',
              {},
              (t.bis
                ? [t.titel, t.wer]
                : [t.titel + ' ' + t.name, t.wer, t.datum && (t.art === 'hinweis' ? 'bis ' : '') + kurz(t.datum)]
              )
                .filter(Boolean)
                .join(' · ')
            )
          )
        )
      );
    const block = (titel, x, leer) =>
      x.length || leer
        ? el(
            'section',
            { className: 'einstkarte' },
            el('h2', {}, titel + (x.length ? ` (${x.length})` : '')),
            x.length
              ? el('ul', { className: 'liste' }, ...x.slice(0, 40).map(zeileT))
              : el('p', { className: 'klein' }, leer),
            x.length > 40 && el('p', { className: 'klein' }, `und ${x.length - 40} weitere`)
          )
        : null;
    const bis = new Date();
    bis.setDate(bis.getDate() + 30);
    $('kalender').replaceChildren(
      el(
        'header',
        { className: 'seitenkopf' },
        el(
          'div',
          {},
          el('h1', {}, 'Kalender'),
          el(
            'p',
            {},
            spaet.length
              ? `${spaet.length === 1 ? 'Ein Termin ist' : spaet.length + ' Termine sind'} überfällig.`
              : 'Nichts ist überfällig.'
          )
        )
      ),
      el(
        'div',
        { className: 'zeile eng filterzeile', role: 'group', ariaLabel: 'Anzeigen' },
        ...Object.entries(ARTEN).map(([a, [n]]) =>
          el(
            'button',
            {
              type: 'button',
              className: 'filter',
              ariaPressed: String(!aus.has(a)),
              onclick() {
                aus.has(a) ? aus.delete(a) : aus.add(a);
                zeige();
              }
            },
            el('i', { className: 'termin ' + a }),
            n
          )
        )
      ),
      el(
        'div',
        { className: 'kalenderteile' },
        el(
          'section',
          { className: 'einstkarte' },
          el(
            'div',
            { className: 'zeile monat' },
            el('h2', { ariaLive: 'polite' }, erster.toLocaleDateString('de-CH', { month: 'long', year: 'numeric' })),
            el('div', { className: 'sp' }),
            el('button', { type: 'button', ariaLabel: 'Voriger Monat', onclick: blaettern(-1) }, '‹'),
            el(
              'button',
              {
                type: 'button',
                onclick() {
                  monat = null;
                  tag = '';
                  zeige();
                }
              },
              'Heute'
            ),
            el('button', { type: 'button', ariaLabel: 'Nächster Monat', onclick: blaettern(1) }, '›')
          ),
          el(
            'div',
            { className: 'monatsblatt' },
            ...['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map(w =>
              el('div', { className: 'wochentag', ariaHidden: 'true' }, w)
            ),
            ...tage.map(feld)
          )
        ),
        el(
          'div',
          { className: 'stapel' },
          ...(tag
            ? [
                block(
                  lang(tag),
                  l.filter(t => amTag(t, tag)),
                  'Nichts eingetragen.'
                )
              ]
            : [
                block('Überfällig', spaet),
                block(
                  'Nächste 30 Tage',
                  l.filter(t => (t.bis || t.datum) >= heute && t.datum <= iso(bis)),
                  'Nichts eingetragen.'
                ),
                block('Aufträge ohne Datum', offen)
              ])
        )
      )
    );
  }
  return { zeige };
})();
