/* Reiter «Schutzgüter»: Wassertiefe je Ereignis, Bewertung und die drei Fragen aus der Begehung */
import { el, frage, lauf } from './grund.js';
import { auswahl, feld, finde, knopf, titelZeigen } from './felder.js';
import { gewaehlt, merke } from './stand.js';
import { BEWERTUNG, auftraegeZu, neuerAuftrag, nummern } from './plan.js';
import { setzen } from './sicht.js';
import { reiter, waehle, zeigen } from './ansichten.js';
import { stufen } from './vorschlaege.js';
import { zustand } from './zustand.js';

function genauer(s) {
  const wo = finde('schutz', s.id),
    n = nummern(zustand.d),
    l = auftraegeZu(zustand.d, s);
  return el(
    'div',
    { className: 'genauer' },
    stufen(s.t),
    feld('Name', wo, 'name', { className: 'erstes', maxLength: 80, danach: titelZeigen }),
    el(
      'div',
      { className: 'zwei' },
      feld('Art', wo, 'art', { maxLength: 60 }),
      auswahl('Bewertung', wo, 'bewertung', BEWERTUNG, zeigen)
    ),
    feld('Was kann passieren?', wo, 'passieren', { zeilen: 2 }),
    feld('Was darf nicht passieren?', wo, 'nicht', { zeilen: 2 }),
    feld('Was können wir tun?', wo, 'tun', { zeilen: 2 }),
    feld('Vorhandener Gebäudeschutz', wo, 'vorhanden', { placeholder: 'zum Beispiel: Klappschott bei der Einfahrt' }),
    s.bewertung === 'hotspot' &&
      !l.length &&
      feld('Warum keinen Auftrag? (Phase Weiss)', wo, 'grund', {
        zeilen: 2,
        placeholder: 'zum Beispiel: Die Eigentümerschaft schützt sich selbst'
      }),
    feld('Begehung am', wo, 'begehung', { type: 'date' }),
    el(
      'div',
      { className: 'zeile' },
      ...l.map(a =>
        knopf(`Auftrag ${n[a.id]}`, () => {
          reiter('auftraege');
          waehle('auftrag', a.id);
        })
      ),
      !l.length &&
        knopf('Auftrag dazu', () => {
          merke();
          const a = neuerAuftrag({ titel: 'Objektschutz ' + s.name, wo: s.name, p: s.p, w: undefined, schutz: s.id });
          zustand.d.auftraege.push(a);
          reiter('auftraege');
          waehle('auftrag', a.id);
        }),
      el('span', { className: 'sp' }),
      knopf(
        'Löschen',
        lauf(async () => {
          if (!(await frage(`Schutzgut «${s.name || 'ohne Namen'}» löschen?`, 'Löschen'))) return;
          merke();
          zustand.d.schutz = zustand.d.schutz.filter(x => x.id !== s.id);
          waehle(null);
        })
      )
    )
  );
}
export function schutzgueter() {
  const l = zustand.d.schutz,
    w = gewaehlt();
  return [
    el(
      'div',
      { className: 'zeile' },
      el('h2', {}, 'Schutzgüter'),
      el('span', { className: 'sp' }),
      knopf('+ Schutzgut', () => setzen({ was: 'schutz' }), { className: 'haupt' })
    ),
    el(
      'p',
      { className: 'klein' },
      'Hotspot heisst: Der Schaden wäre gross und nicht tragbar. Dann braucht es einen Auftrag.'
    ),
    !l.length && el('p', {}, 'Noch keine Schutzgüter. Sie entstehen aus den Vorschlägen oder mit «+ Schutzgut».'),
    el(
      'div',
      { className: 'karten' },
      ...l.map((s, i) => {
        const an = w?.id === s.id;
        return el(
          'div',
          { className: 'eintrag' + (an ? ' an' : '') },
          el(
            'button',
            {
              type: 'button',
              className: 'zeilenknopf',
              ariaExpanded: String(an),
              onclick: () => waehle(an ? null : 'schutz', s.id)
            },
            el('span', { className: 'rund' }, String(i + 1)),
            el('span', { className: 'was' }, el('b', {}, s.name || 'Ohne Namen'), el('small', {}, s.art)),
            el('span', { className: 'bewertung ' + (s.bewertung || 'offen') }, BEWERTUNG[s.bewertung])
          ),
          an && genauer(s)
        );
      })
    )
  ];
}
