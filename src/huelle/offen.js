/* Offene Punkte: alle Pläne aus allen Werkzeugen, bei denen etwas fehlt oder fällig ist. Die Werkzeuge prüfen selbst, hier wird nichts gespeichert. */
import { einreihen, rundgang } from '../gemeinsam/rundgang.js';
import { falte } from '../gemeinsam/suchtext.js';
import { $, el, lauf } from './grund.js';
import { Huelle, WERKZEUGE } from './huelle.js';

export const Offen = (() => {
  const ARTEN = { stand: 'Veröffentlichen und prüfen', auftrag: 'Aufträge', angabe: 'Angaben' },
    SEITE = 60;
  const aus = new Set();
  let punkt = '',
    bereich = '',
    text = '',
    mehr = SEITE;
  const alle = () =>
    WERKZEUGE.flatMap(([name]) => (Huelle.geladen[name]?.offenePunkte?.() || []).map(p => ({ ...p, werkzeug: name })));
  const oeffnen = p => lauf(() => Huelle.imWerkzeug(p.werkzeug, w => w.oeffneNr(p.nr)));
  /* Nach Ortschaft und darin wie auf einem Rundgang, damit die Karte von Plan zu Plan nicht springt.
     Die Reihenfolge bleibt, auch wenn Erledigtes wegfällt. Was keine Lage hat, kommt am Schluss. */
  const reihen = new Map(),
    kennung = p => p.werkzeug + ' ' + p.nr;
  function gruppen(l) {
    const orte = Map.groupBy(l, p => (p.lage ? p.ort || 'Ohne Ortschaft' : ''));
    return [...orte]
      .sort(([a], [b]) => !a - !b || a.localeCompare(b, 'de', { numeric: true }))
      .map(([ort, da]) => {
        if (!ort) return [ort, da];
        const alt = reihen.get(ort) || [],
          bekannt = new Set(alt.map(x => x.id)),
          // Grad in Meter, für die Schweiz genau genug
          neu = da
            .filter(p => !bekannt.has(kennung(p)))
            .map(p => ({ id: kennung(p), p: [p.lage[0] * 75800, p.lage[1] * 111200] })),
          reihe = neu.length > alt.length ? rundgang([...alt, ...neu]) : einreihen(alt, neu),
          platz = new Map(reihe.map((x, i) => [x.id, i]));
        reihen.set(ort, reihe);
        return [ort, da.sort((a, b) => platz.get(kennung(a)) - platz.get(kennung(b)))];
      });
  }
  const zeileP = p =>
    el(
      'li',
      {},
      el(
        'button',
        { type: 'button', onclick: oeffnen(p) },
        el('span', { className: 'nr' }, p.titel),
        el(
          'span',
          {},
          el('b', {}, p.name),
          p.adresse && el('small', {}, p.adresse),
          el(
            'span',
            { className: 'punkte' },
            ...p.punkte.map(q =>
              el(
                'span',
                {
                  className: 'marke ' + q.art + (q.spaet ? ' spaet' : '') + (punkt === q.kurz ? ' gewaehlt' : ''),
                  title: q.text || q.kurz
                },
                q.marke || q.kurz
              )
            )
          )
        )
      )
    );
  function zeige() {
    const plaene = alle(),
      anzahl = Object.values(Huelle.geladen).reduce((n, w) => n + w.stand().anzahl, 0),
      w = falte(text).split(/\s+/).filter(Boolean);
    gruppen(plaene); // Reihenfolge über alle, unabhängig von der Auswahl
    // Zuerst Bereich, Suche und Art, danach der einzelne Punkt. So zeigt die Auswahl rechts, wie viele es von jedem gibt.
    const l = plaene
      .filter(p => !bereich || p.werkzeug === bereich)
      .filter(p => {
        const s = falte([p.titel, p.name, p.adresse].join(' '));
        return w.every(x => s.includes(x));
      })
      .map(p => ({ ...p, punkte: p.punkte.filter(q => !aus.has(q.art)) }))
      .filter(p => p.punkte.length);
    const zahl = new Map();
    for (const p of l)
      for (const q of p.punkte) {
        const z = zahl.get(q.kurz) || { art: q.art, n: 0 };
        z.n++;
        zahl.set(q.kurz, z);
      }
    if (punkt && !zahl.has(punkt)) punkt = '';
    const gewaehlt = gruppen(l.filter(p => !punkt || p.punkte.some(q => q.kurz === punkt))).flatMap(([ort, da]) =>
        da.map(p => ({ ...p, gruppe: ort || 'Weitere' }))
      ),
      gezeigt = [...Map.groupBy(gewaehlt.slice(0, mehr), p => p.gruppe)],
      setze = f => () => {
        f();
        mehr = SEITE;
        zeige();
      };
    const fokus = document.activeElement?.id,
      stelle = fokus === 'o-suche' ? document.activeElement.selectionStart : 0;
    const suche = el('input', {
      id: 'o-suche',
      type: 'search',
      value: text,
      placeholder: 'Adresse, Objekt oder Nummer',
      ariaLabel: 'In den offenen Punkten suchen',
      oninput(e) {
        text = e.target.value;
        mehr = SEITE;
        zeige();
      }
    });
    const wahl = el(
      'select',
      {
        id: 'o-bereich',
        ariaLabel: 'Bereich',
        onchange(e) {
          bereich = e.target.value;
          mehr = SEITE;
          zeige();
        }
      },
      el('option', { value: '' }, 'Alle Bereiche'),
      ...WERKZEUGE.map(([n, , t]) => el('option', { value: n, selected: n === bereich }, t))
    );
    $('offen').replaceChildren(
      el(
        'header',
        { className: 'seitenkopf' },
        el(
          'div',
          {},
          el('h1', {}, 'Offene Punkte'),
          el(
            'p',
            { role: 'status' },
            !anzahl
              ? 'Noch keine Pläne.'
              : plaene.length
                ? `Bei ${plaene.length} von ${anzahl} ist etwas offen.`
                : `Alle ${anzahl} sind vollständig und aktuell.`
          )
        ),
        el('div', { className: 'sp' }),
        suche
      ),
      el(
        'div',
        { className: 'zeile eng filterzeile' },
        wahl,
        ...Object.entries(ARTEN).map(([a, n]) =>
          el(
            'button',
            {
              type: 'button',
              className: 'filter',
              ariaPressed: String(!aus.has(a)),
              onclick: setze(() => (aus.has(a) ? aus.delete(a) : aus.add(a)))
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
          { className: 'einstkarte o-plaene' },
          el(
            'div',
            { className: 'zeile' },
            el('h2', {}, (punkt || 'Pläne') + ` (${gewaehlt.length})`),
            el('div', { className: 'sp' }),
            punkt &&
              el(
                'button',
                {
                  type: 'button',
                  onclick: setze(() => {
                    punkt = '';
                  })
                },
                'Alle Punkte zeigen'
              )
          ),
          ...gezeigt.flatMap(([ort, da]) => [
            gezeigt.length > 1 && el('h3', {}, ort),
            el('ul', { className: 'liste' }, ...da.map(zeileP))
          ]),
          !gewaehlt.length &&
            el('p', { className: 'klein' }, plaene.length ? 'Mit dieser Auswahl ist nichts offen.' : 'Nichts offen.'),
          gewaehlt.length > mehr &&
            el(
              'button',
              {
                type: 'button',
                onclick() {
                  mehr += SEITE;
                  zeige();
                }
              },
              `Weitere zeigen (${gewaehlt.length - mehr})`
            )
        ),
        el(
          'div',
          { className: 'stapel' },
          ...Object.entries(ARTEN).map(([a, n]) => {
            const x = [...zahl]
              .filter(([, z]) => z.art === a)
              .sort((p, q) => q[1].n - p[1].n || p[0].localeCompare(q[0], 'de'));
            return x.length
              ? el(
                  'section',
                  { className: 'einstkarte' },
                  el('h2', {}, n),
                  el(
                    'ul',
                    { className: 'liste' },
                    ...x.map(([k, z]) =>
                      el(
                        'li',
                        {},
                        el(
                          'button',
                          {
                            type: 'button',
                            ariaPressed: String(k === punkt),
                            onclick: setze(() => {
                              punkt = k === punkt ? '' : k;
                            })
                          },
                          k,
                          el('span', { className: 'n' }, String(z.n))
                        )
                      )
                    )
                  )
                )
              : null;
          })
        )
      )
    );
    if (fokus === 'o-suche') {
      suche.focus();
      suche.setSelectionRange(stelle, stelle);
    } else if (fokus === 'o-bereich') wahl.focus();
  }
  const ueberfaellig = () => alle().filter(p => p.punkte.some(q => q.spaet)).length;
  return { zeige, ueberfaellig };
})();
