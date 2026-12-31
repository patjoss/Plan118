/* ---------- Dateien im Arbeitsordner ----------
   hochwasser/HW_<BFS-Nummer>.json: Plan einer Gemeinde
   hochwasser/HW_<BFS-Nummer>.karte: ihre Karte aus offenen Daten (laden.js), gepackt
   hochwasser/fotos/<id>.jpg: Bilder der Posten und Aufträge */
import { listenfilter } from '../gemeinsam/listenfilter.js';
import { orgAnwenden } from '../teile/organisation.js';
import {
  $,
  EINST_LEER,
  datumCH,
  el,
  frage,
  ichBin,
  lauf,
  lies,
  melde,
  neueId,
  schreibe,
  schreibeBald
} from './grund.js';
import { oeffne } from './werkzeug.js';
import { zustand } from './zustand.js';

export const datei = d => `HW_${d.id}.json`;
const kartei = id => `HW_${id}.karte`;
export const ordner = () => zustand.wurzel.getDirectoryHandle('hochwasser', { create: true });
const fotoOrdner = async () => (await ordner()).getDirectoryHandle('fotos', { create: true });
const weg = (o, name) =>
  o.removeEntry(name).catch(e => {
    if (e.name !== 'NotFoundError') throw e;
  });

export async function einstellungenLesen() {
  zustand.einst = {
    ...structuredClone(EINST_LEER),
    ...JSON.parse((await lies(zustand.wurzel, 'einstellungen.json')) || '{}')
  };
  await orgAnwenden();
}
export async function listeLaden() {
  zustand.listeAlt = false;
  const l = [],
    defekt = [];
  for await (const [n, h] of (await ordner()).entries())
    if (h.kind === 'file' && /^HW_.*\.json$/.test(n))
      try {
        const d = JSON.parse(await (await h.getFile()).text());
        if (datei(d) === n && Array.isArray(d.auftraege)) l.push(d);
        else defekt.push(n);
      } catch {
        defekt.push(n);
      }
  zustand.plaene = l.sort((a, b) => a.gemeinde.name.localeCompare(b.gemeinde.name, 'de-CH'));
  liste();
  if (defekt.length)
    melde('Diese Dateien im Ordner «hochwasser» bitte prüfen (Kopie oder defekt): ' + defekt.join(', '), true);
  parent.Huelle?.standNeu();
}
export async function speichern(d) {
  d.t = new Date().toISOString();
  d.von = ichBin();
  d.revision = (d.revision || 0) + 1;
  await schreibeBald(await ordner(), datei(d), JSON.stringify(d));
}
export const karteLesen = async id => (await (await ordner()).getFileHandle(kartei(id))).getFile();
export const karteSchreiben = async (id, blob) => schreibe(await ordner(), kartei(id), blob);

/* ---------- Fotos ---------- */
const fotos = new Map();
export async function fotoSpeichern(datei) {
  const b = await createImageBitmap(datei).catch(() => {
      throw new Error('Dieses Bild lässt sich nicht lesen. Bitte ein JPG oder PNG nehmen.');
    }),
    f = Math.min(1, 1400 / Math.max(b.width, b.height)),
    c = new OffscreenCanvas(Math.round(b.width * f), Math.round(b.height * f)),
    x = c.getContext('2d'),
    id = neueId();
  x.fillStyle = '#fff';
  x.fillRect(0, 0, c.width, c.height);
  x.drawImage(b, 0, 0, c.width, c.height);
  b.close();
  await schreibe(await fotoOrdner(), id + '.jpg', await c.convertToBlob({ type: 'image/jpeg', quality: 0.85 }));
  zustand.fotos.add(id);
  return id;
}
// Bild als Daten, damit es auch im Druck steckt. Fehlt die Datei, bleibt der Platz leer.
export function fotoLesen(id) {
  if (!/^[\w-]+$/.test(id)) return Promise.resolve('');
  if (!fotos.has(id))
    fotos.set(
      id,
      (async () => {
        const f = await (await (await fotoOrdner()).getFileHandle(id + '.jpg')).getFile(),
          l = new FileReader();
        await new Promise((r, x) => {
          l.onload = r;
          l.onerror = () => x(l.error);
          l.readAsDataURL(f);
        });
        return l.result;
      })().catch(e => {
        fotos.delete(id);
        if (e.name !== 'NotFoundError') throw e;
        return '';
      })
    );
  return fotos.get(id);
}
export const fotosVon = d =>
  new Set(d.auftraege.flatMap(a => [...a.posten, ...(a.bilder || [])].map(p => p.foto)).filter(Boolean));
export async function fotosAufraeumen(alle, gebraucht) {
  fotos.clear();
  const unnoetig = [...alle].filter(id => !gebraucht.has(id));
  if (!unnoetig.length) return;
  const o = await fotoOrdner();
  for (const id of unnoetig) await weg(o, id + '.jpg');
}

/* ---------- Liste ---------- */
export const STAND = { gruen: 'Aktuell', gelb: 'Seither geändert', rot: 'Noch nicht veröffentlicht' };
export const planStand = d =>
  !d.veroeffentlicht ? 'rot' : d.veroeffentlicht.fassung === (d.fassung || 0) ? 'gruen' : 'gelb';
export let filter;
export function filterStart() {
  filter = listenfilter({
    farben: STAND,
    farbe: planStand,
    text: d => [d.gemeinde.name, ...d.schutz.map(s => s.name), ...d.auftraege.map(a => a.titel)].join(' '),
    filter: {},
    suche: 'l-suche',
    einzahl: 'Gemeinde',
    mehrzahl: 'Gemeinden',
    geaendert: liste
  });
}
async function loeschen(d) {
  if (
    !(await frage(
      `Hochwasserplan «${d.gemeinde.name}» mit ${d.auftraege.length} Aufträgen und allen Fotos löschen? Veröffentlichte PDF bleiben im Ordner.`,
      'Löschen'
    ))
  )
    return;
  const o = await ordner();
  await weg(o, datei(d));
  await weg(o, kartei(d.id));
  await fotosAufraeumen(fotosVon(d), new Set());
  if (d.veroeffentlicht) parent.Huelle?.zielGeaendert(); // auch auf der Online-Seite entfernen
  await listeLaden();
}
export function liste() {
  const l = filter.treffer(zustand.plaene);
  filter.zeigen(zustand.plaene);
  $('tab').replaceChildren(
    ...l.map(d =>
      el(
        'tr',
        { onclick: lauf(() => oeffne(d)) },
        el(
          'td',
          {},
          el('button', { type: 'button' }, d.gemeinde.name),
          el('small', {}, d.einsatz ? `Einsatz seit ${datumCH(d.einsatz.start)}` : '')
        ),
        el('td', {}, String(d.schutz.length)),
        el('td', {}, String(d.auftraege.length)),
        el('td', {}, d.offen == null ? '' : d.offen ? `${d.offen} offen` : 'Alle geprüft'),
        el('td', {}, el('span', { className: 'marke ' + planStand(d) }, STAND[planStand(d)])),
        el(
          'td',
          {},
          el(
            'button',
            {
              type: 'button',
              onclick: lauf(async e => {
                e.stopPropagation();
                await loeschen(d);
              })
            },
            'Löschen'
          )
        )
      )
    )
  );
  $('leer').hidden = !!l.length;
  $('leer').textContent = zustand.plaene.length
    ? 'Nichts passt zur Suche.'
    : 'Noch kein Hochwasserplan. Pro Gemeinde gibt es einen. Karte, Wassertiefen und Vorschläge kommen aus offenen Daten des Kantons Zürich.';
}
