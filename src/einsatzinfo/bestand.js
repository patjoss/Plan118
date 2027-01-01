/* ---------- Dateien im Arbeitsordner ----------
   einsatzinfo/dokumente: dokumente.js
   einsatzinfo/EI_<id>.json: eine Einsatzinformation mit Zeitraum, Angaben und Formen */
import { EB } from '../teile/ebenen/anschluss.js';
import { Nummern } from '../gemeinsam/nummern.js';
import { listenfilter } from '../gemeinsam/listenfilter.js';
import { gebiet, orgAnwenden, zugaengeErgaenzen } from '../teile/organisation.js';
import { $, EINST_LEER, el, frage, ichBin, lauf, lies, melde, schreibe, schreibeBald } from './grund.js';
import { dokumenteAufraeumen } from './dokumente.js';
import { ARTEN, DURCHFAHRT } from './texte.js';
import { neueInfo, oeffne } from './werkzeug.js';
import { LAGEN, PHASEN, lage, neusteZuerst, phase, zeitraum } from './zeit.js';
import { zustand } from './zustand.js';

export const datei = d => `EI_${d.id}.json`;
export const ordner = () => zustand.wurzel.getDirectoryHandle('einsatzinfo', { create: true });
const nummern = () => zustand.wurzel.getDirectoryHandle('nummern', { create: true });
Object.assign(EB, {
  orte: () => zustand.einst.orte || [],
  lies: (n, frisch) => lies(zustand.wurzel, n, frisch),
  schreibe: (n, t) => schreibe(zustand.wurzel, n, t).then(() => parent.Huelle?.grundlagenGeaendert('einsatzinfo')),
  dienste: zugaengeErgaenzen,
  gebiet: () => gebiet(),
  geaendert() {},
  probe: () => null
});
export async function einstellungenLesen() {
  zustand.einst = {
    ...structuredClone(EINST_LEER),
    ...JSON.parse((await lies(zustand.wurzel, 'einstellungen.json')) || '{}')
  };
  await orgAnwenden();
}
// Für «Betroffene Einsatzpläne». Lädt das Werkzeug noch, bleibt die Liste vorerst leer.
export async function plaeneLesen() {
  try {
    zustand.plaene = (await parent.Huelle?.geladen.einsatzplan?.plaeneKurz()) || [];
  } catch (e) {
    console.warn(e);
  }
}
export async function listeLaden() {
  zustand.listeAlt = false;
  const l = [],
    defekt = [];
  for await (const [n, h] of (await ordner()).entries())
    if (h.kind === 'file' && /^EI_.*\.json$/.test(n))
      try {
        const d = JSON.parse(await (await h.getFile()).text());
        if (datei(d) === n && Array.isArray(d.formen)) l.push(d);
        else defekt.push(n);
      } catch {
        defekt.push(n);
      }
  zustand.infos = l;
  liste();
  if (defekt.length)
    melde('Diese Dateien im Ordner «einsatzinfo» bitte prüfen (Kopie oder defekt): ' + defekt.join(', '), true);
  parent.Huelle?.standNeu();
}
/* Nummer wie EI-2027-014. Sie wird reserviert, damit zwei Personen nie dieselbe bekommen. */
const FORM = '{ART}-{JAHR}-{NR:3}';
async function nummerGeben(d) {
  const kontext = { art: 'EI', jahr: new Date().getFullYear() },
    belegt = [];
  for await (const [n, h] of (await ordner()).entries())
    if (h.kind === 'file' && /^EI_.*\.json$/.test(n))
      try {
        belegt.push(JSON.parse(await (await h.getFile()).text()).nr || '');
      } catch {
        /* steht schon in der Meldung der Liste */
      }
  const dir = await nummern();
  for (let i = 0; i < 200; i++) {
    const nr = Nummern.bauen(FORM, kontext, Nummern.naechste(FORM, kontext, belegt));
    if ((await Nummern.reservieren(dir, 'EI', nr, d.id, ichBin())).gut) return nr;
    belegt.push(nr);
  }
  throw new Error('Keine freie Nummer gefunden.');
}
export const nummerFrei = async d => d.nr && Nummern.freigeben(await nummern(), 'EI', d.nr, d.id);
export async function speichern(d) {
  d.nr ||= await nummerGeben(d);
  d.t = new Date().toISOString();
  d.von = ichBin();
  d.revision = (d.revision || 0) + 1;
  await schreibeBald(await ordner(), datei(d), JSON.stringify(d));
}

/* ---------- Liste ---------- */
// «Aktuell» meint hier den Zeitraum, darum heisst der grüne Stand anders als bei den Plänen
export const STAND = {
  gruen: 'Veröffentlicht',
  gelb: 'Seither geändert',
  rot: 'Noch nicht veröffentlicht',
  grau: LAGEN.vorbei
};
// Ob das Veröffentlichte noch stimmt, unabhängig vom Zeitraum
export const pubStand = d =>
  !d.veroeffentlicht ? 'rot' : d.veroeffentlicht.revision === d.revision ? 'gruen' : 'gelb';
// Was vorbei ist, ist nicht mehr aktuell, auch wenn das Veröffentlichte stimmt
export const infoStand = d => (lage(d) === 'vorbei' ? 'grau' : pubStand(d));
export const sortiert = neusteZuerst;
const GRUPPEN = { phase: 'Zeitraum', art: 'Art', keine: 'Keine Gruppen' },
  sicht = { gruppe: 'phase' };
// [[Name, Einträge]], ohne Gruppen ist der Name null
export function gruppen(l) {
  if (sicht.gruppe === 'keine') return l.length ? [[null, l]] : [];
  const [namen, nach] = sicht.gruppe === 'art' ? [ARTEN, d => d.art] : [PHASEN, d => phase(d)];
  return Object.entries(namen)
    .map(([k, name]) => [name, l.filter(d => nach(d) === k)])
    .filter(([, g]) => g.length);
}
export let filter;
export function filterStart() {
  const alt = localStorage.getItem('infogruppe');
  if (GRUPPEN[alt]) sicht.gruppe = alt;
  $('gruppe').append(...Object.entries(GRUPPEN).map(([value, t]) => el('option', { value }, t)));
  $('gruppe').value = sicht.gruppe;
  $('gruppe').onchange = e => {
    localStorage.setItem('infogruppe', (sicht.gruppe = e.target.value));
    liste();
  };
  filter = listenfilter({
    farben: STAND,
    farbe: infoStand,
    ruhend: { k: 'grau', titel: 'Auch zeigen, was vorbei ist' },
    text: d =>
      [d.nr, d.titel, d.ort, d.grund, d.zufahrt, d.auskunft, ...(d.dokumente || []).map(x => x.name)].join(' '),
    filter: {
      // Für «Vorbei» gibt es den Knopf
      lage: { name: 'Zeitraum', werte: d => (lage(d) === 'vorbei' ? [] : [LAGEN[lage(d)]]) },
      art: { name: 'Art', werte: d => [ARTEN[d.art]] }
    },
    suche: 'l-suche',
    einzahl: 'Einsatzinformation',
    mehrzahl: 'Einsatzinformationen',
    geaendert: liste
  });
}
const dokText = ({ dokumente: l }) => l?.length && (l.length === 1 ? '1 Dokument' : `${l.length} Dokumente`);
export function liste() {
  const l = sortiert(filter.treffer(zustand.infos));
  filter.zeigen(zustand.infos);
  const still = f =>
    lauf(async e => {
      e.stopPropagation();
      await f();
    });
  $('tab').replaceChildren(
    ...gruppen(l).flatMap(([name, g]) => [
      ...(name === null
        ? []
        : [
            el(
              'tr',
              { className: 'gruppe' },
              el('th', { colSpan: 5, scope: 'rowgroup' }, name, el('span', {}, String(g.length)))
            )
          ]),
      ...g.map(d => {
        const s = infoStand(d),
          x = lage(d);
        return el(
          'tr',
          { onclick: () => oeffne(d) },
          el(
            'td',
            {},
            el('button', { type: 'button' }, d.titel || 'Ohne Titel'),
            el('small', {}, [d.nr, d.ort, dokText(d)].filter(Boolean).join(' · '))
          ),
          el('td', {}, zeitraum(d) || '', ' ', x === 'jetzt' && el('span', { className: 'lage jetzt' }, 'Gilt jetzt')),
          el('td', {}, DURCHFAHRT[d.durchfahrt].name),
          el('td', {}, el('span', { className: 'marke ' + s }, STAND[s])),
          el(
            'td',
            {},
            el(
              'button',
              {
                type: 'button',
                onclick: still(() => {
                  const {
                    id: _i,
                    nr: _n,
                    veroeffentlicht: _v,
                    revision: _r,
                    dokumente: _d,
                    ...rest
                  } = structuredClone(d);
                  return neueInfo({ ...rest, ab: '', bis: '' });
                })
              },
              'Kopieren'
            ),
            el(
              'button',
              {
                type: 'button',
                onclick: still(async () => {
                  if (
                    !(await frage(
                      `«${d.titel || 'Ohne Titel'}»${d.dokumente?.length ? ` mit ${dokText(d)}${d.dokumente.length > 1 ? 'n' : ''}` : ''} löschen? Ein veröffentlichtes PDF bleibt im Ordner.`,
                      'Löschen'
                    ))
                  )
                    return;
                  await (await ordner()).removeEntry(datei(d));
                  await dokumenteAufraeumen(d.dokumente || []);
                  await nummerFrei(d);
                  // Das PDF bleibt, auf der Online-Seite soll sie aber verschwinden
                  if (d.veroeffentlicht) parent.Huelle?.zielGeaendert();
                  await listeLaden();
                })
              },
              'Löschen'
            )
          )
        );
      })
    ])
  );
  $('leer').hidden = !!l.length;
  $('leer').textContent = zustand.infos.length
    ? filter.verborgen(zustand.infos)
      ? 'Hier ist nur etwas, das vorbei ist. Ein Klick auf «Vorbei» zeigt es.'
      : 'Nichts passt zur Suche.'
    : 'Noch keine Einsatzinformationen. Hier erfasst du Strassensperrungen, Baustellen und Anlässe mit Karte und Zeitraum.';
}
