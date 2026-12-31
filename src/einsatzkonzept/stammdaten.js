/* ---------- Stammdaten ---------- */
import { alles } from './aufbau.js';
import { einheitlich, stammLesen, stammSpeichern } from './bestand.js';
import { $, el, klon, knopf, melde } from './grund.js';
import { benutzt } from './stammwerte.js';
import { liste } from './uebersicht.js';
import { zustand } from './zustand.js';

const ARTEN = [
  ['funk', 'Funkkanäle', 'Kanal', 'Name'],
  ['kontakt', 'Kontakte', 'Name, Funktion', 'Telefon'],
  ['text', 'Fahrzeuge, Orte und Texte', 'Text', '']
];
let stammArbeit = null;
export async function stammLaden() {
  const s = await zustand.ablage.lies('stammdaten.json');
  if (s) zustand.stamm = stammLesen(s);
  stammArbeit = klon(zustand.stamm.eintraege);
  stammArbeit.forEach(e => (e.alt = e.k));
  stammZeichnen();
}
// Derselbe Inhalt erscheint als Fenster und in den Einstellungen
export async function stammDialog() {
  $('d-stamm').append($('stamm-teil'));
  $('st-weg').hidden = false;
  await stammLaden();
  $('d-stamm').showModal();
}
function stammZeichnen() {
  const alle = zustand.konzepte.map(d => (zustand.doc && d.nr === zustand.doc.nr ? zustand.doc : d));
  $('st-inhalt').replaceChildren(
    ...ARTEN.map(([art, titel, n1, n2]) =>
      el(
        'section',
        {},
        el('h3', {}, titel),
        ...stammArbeit
          .filter(e => e.art === art)
          .map(e => {
            const wo = e.alt ? alle.filter(d => benutzt(d).has(e.alt)).map(d => d.nr) : [];
            return el(
              'div',
              { className: 'zeile stz' },
              el(
                'label',
                { className: 'schmal' },
                'Kürzel',
                el('input', {
                  value: e.k,
                  disabled: !!wo.length,
                  title: wo.length ? 'Das Kürzel wird benutzt und bleibt darum gleich.' : '',
                  oninput(v) {
                    e.k = v.target.value;
                  }
                })
              ),
              el(
                'label',
                { className: 'breit' },
                n1,
                el('input', {
                  value: e.a,
                  oninput(v) {
                    e.a = v.target.value;
                  }
                })
              ),
              n2 &&
                el(
                  'label',
                  { className: 'mittel' },
                  n2,
                  el('input', {
                    value: e.b,
                    oninput(v) {
                      e.b = v.target.value;
                    },
                    onchange(v) {
                      v.target.value = e.b = einheitlich(e).b;
                    }
                  })
                ),
              el('span', { className: 'wo' }, wo.length ? 'in ' + wo.join(', ') : 'nicht benutzt'),
              knopf(
                '×',
                () => {
                  stammArbeit.splice(stammArbeit.indexOf(e), 1);
                  stammZeichnen();
                },
                { className: 'klein', disabled: !!wo.length, ariaLabel: 'Eintrag löschen' }
              )
            );
          }),
        knopf('+ Eintrag', () => {
          stammArbeit.push({ k: '', art, a: '', b: '' });
          stammZeichnen();
        })
      )
    )
  );
}
export async function stammOk() {
  const s = new Set();
  for (const e of stammArbeit) {
    e.k = e.k.trim();
    e.a = e.a.trim();
    e.b = (einheitlich(e).b || '').trim();
    if (!/^[A-Za-zÄÖÜäöü0-9-]{1,14}$/.test(e.k))
      throw new Error(`Das Kürzel «${e.k}» geht nicht. Erlaubt sind bis 14 Buchstaben, Ziffern und Bindestriche.`);
    if (s.has(e.k)) throw new Error(`Das Kürzel «${e.k}» kommt zweimal vor.`);
    s.add(e.k);
    if (!e.a) throw new Error(`Bei «${e.k}» fehlt der Inhalt.`);
  }
  const alt = zustand.stamm.eintraege,
    neu = stammArbeit.map(({ alt: _, ...e }) => e),
    anders = neu
      .filter(e => {
        const a = alt.find(a => a.k === e.k);
        return a && (a.a !== e.a || a.b !== e.b);
      })
      .map(e => e.k),
    wo = zustand.konzepte.filter(d => anders.some(k => benutzt(d).has(k)));
  zustand.stamm.eintraege = neu;
  try {
    await stammSpeichern();
  } catch (e) {
    zustand.stamm.eintraege = alt;
    throw e;
  }
  $('d-stamm').close();
  if (zustand.doc) alles();
  else liste();
  if (!$('v-einst').hidden) await stammLaden();
  parent.Huelle?.standNeu();
  melde(
    wo.length
      ? `Gespeichert. Betroffen: ${wo.map(d => d.nr + (d.freigabe ? ' (neue Freigabe nötig)' : '')).join(', ')}.`
      : 'Gespeichert.'
  );
}
