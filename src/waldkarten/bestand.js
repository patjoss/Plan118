/* ---------- Dateien im Arbeitsordner ----------
   waldkarten/gelaende.json: Einteilung der Wege und Zeichen, gilt für alle Karten
   waldkarten/WK_<id>.json: Ausschnitt, Massstab und Darstellung einer Karte
   waldkarten/bild.jpg: eigenes Bild neben der Karte, freiwillig */
import { EB } from '../teile/ebenen/anschluss.js';
import { listenfilter } from '../gemeinsam/listenfilter.js';
import { gebiet, orgAnwenden, zugaengeErgaenzen } from '../teile/organisation.js';
import { imEdit, oeffne, quelleText } from './bearbeiten.js';
import { FORMATE, blattSicht } from './druck.js';
import { eigenschaften } from './eigenschaften.js';
import { dist, lv } from './geo.js';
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
import { kategorienSetzen } from './kategorien.js';
import { da, jetzt, schneidet, wegeGeaendert } from './wege.js';
import { male } from './zeichenflaeche.js';
import { ausschnitt } from './zeichnen.js';
import { zustand } from './zustand.js';

const GELAENDE = 'gelaende.json';
export const BILD = 'bild.jpg',
  kDatei = k => `WK_${k.id}.json`;
export const wkOrdner = () => zustand.wurzel.getDirectoryHandle('waldkarten', { create: true });
Object.assign(EB, {
  orte: () => zustand.einst.orte || [],
  lies: (n, frisch) => lies(zustand.wurzel, n, frisch),
  schreibe: (n, t) => schreibe(zustand.wurzel, n, t).then(() => parent.Huelle?.grundlagenGeaendert('waldkarten')),
  dienste: zugaengeErgaenzen,
  gebiet: () => gebiet(),
  geaendert() {
    zustand.vsGrund = null;
    if (imEdit()) {
      quelleText();
      eigenschaften();
      male();
    }
  },
  probe: () => (imEdit() ? ausschnitt(blattSicht(zustand.k)) : null)
});
export async function einstellungenLesen() {
  zustand.einst = {
    ...structuredClone(EINST_LEER),
    ...JSON.parse((await lies(zustand.wurzel, 'einstellungen.json')) || '{}')
  };
  kategorienSetzen();
  await orgAnwenden();
}
export async function hydrantenLesen() {
  const h = JSON.parse((await lies(zustand.wurzel, 'hydranten.json')) || '{}');
  zustand.hydrQuellen = h.quellen || [];
  zustand.hydranten = [];
  // Derselbe Hydrant aus zwei Quellen erscheint einmal, der WFS geht vor
  for (const q of [...zustand.hydrQuellen].sort((a, b) => (a.art !== 'wfs') - (b.art !== 'wfs'))) {
    const bisher = zustand.hydranten.slice();
    for (const p of q.punkte) {
      const m = lv(p);
      if (!bisher.some(b => dist(b.p, m) < 8))
        zustand.hydranten.push({ p: m, nr: p[2] != null ? String(p[2]) : '', q });
    }
  }
}
async function gelLesen() {
  const t = await lies(await wkOrdner(), GELAENDE);
  if (!t) return { abschnitte: [], zeichen: [] };
  try {
    return JSON.parse(t);
  } catch {
    throw new Error('Die Datei waldkarten/gelaende.json ist beschädigt. Bitte eine frühere Fassung wiederherstellen.');
  }
}
export async function gelLaden() {
  zustand.gel = await gelLesen();
  fremd.clear();
  wegeGeaendert();
}
// Einträge, die beim Speichern von anderen dazugekommen sind. Rückgängig und Verwerfen lassen sie in Ruhe.
export const fremd = new Map();
// Mehrere Personen können gleichzeitig arbeiten: Pro Eintrag gilt der neuere Stand
function mischen(dort, hier) {
  const m = new Map(dort.map(o => [o.id, o])),
    eigen = new Set(hier);
  for (const o of hier) {
    const v = m.get(o.id);
    if (!v || (o.t || '') >= (v.t || '')) m.set(o.id, o);
  }
  const l = [...m.values()];
  let neu = 0;
  for (const o of l)
    if (!eigen.has(o)) {
      fremd.set(o.id, o);
      neu++;
    }
  return [l, neu];
}
export async function gelSpeichern() {
  const dort = await gelLesen(),
    [abschnitte, a] = mischen(dort.abschnitte, zustand.gel.abschnitte),
    [zeichen, z] = mischen(dort.zeichen, zustand.gel.zeichen);
  zustand.gel = { abschnitte, zeichen };
  if (a + z) {
    wegeGeaendert();
    if (zustand.wahl && !zustand.wahl.roh)
      zustand.wahl =
        [...da(zustand.gel.abschnitte), ...da(zustand.gel.zeichen)].find(o => o.id === zustand.wahl.id) || null;
    if (zustand.k) male();
  }
  const t = JSON.stringify(zustand.gel);
  if (t !== JSON.stringify(dort)) await schreibe(await wkOrdner(), GELAENDE, t);
}
export async function listeLaden() {
  zustand.listeAlt = false;
  const l = [],
    defekt = [];
  for await (const [n, h] of (await wkOrdner()).entries())
    if (h.kind === 'file' && /^WK_.*\.json$/.test(n))
      try {
        const k = JSON.parse(await (await h.getFile()).text());
        if (kDatei(k) === n && FORMATE[k.format]) l.push(k);
        else defekt.push(n);
      } catch {
        defekt.push(n);
      }
  zustand.karten = l.sort((a, b) => a.name.localeCompare(b.name, 'de', { numeric: true }));
  liste();
  if (defekt.length)
    melde('Diese Dateien im Ordner «waldkarten» bitte prüfen (Kopie oder defekt): ' + defekt.join(', '), true);
  parent.Huelle?.standNeu();
}
export async function karteSpeichern(k) {
  k.t = jetzt();
  k.von = ichBin();
  k.revision = (k.revision || 0) + 1;
  await schreibeBald(await wkOrdner(), kDatei(k), JSON.stringify(k));
}

// Gilt sofort und ohne neues PDF: Eine veröffentlichte Karte bleibt veröffentlicht, das Hochladen lässt sie nur aus.
export async function onlineSetzen(id, an) {
  const t = await lies(await wkOrdner(), kDatei({ id }));
  if (!t) throw new Error('Diese Karte gibt es nicht mehr. Jemand hat sie gelöscht.');
  const k = JSON.parse(t),
    v = k.veroeffentlicht;
  if (an) delete k.online;
  else k.online = false;
  if (v && v.revision === k.revision) v.revision = (k.revision || 0) + 1;
  await karteSpeichern(k);
  const i = zustand.karten.findIndex(o => o.id === id);
  if (i >= 0) zustand.karten[i] = structuredClone(k);
  if (v) parent.Huelle?.zielGeaendert();
  return k;
}

/* ---------- Stand: rot nie veröffentlicht, gelb seither geändert, grün aktuell ---------- */
export const letzteAenderung = k => {
  const b = ausschnitt(blattSicht(k)),
    drin = o => (o.g ? schneidet(o.g, b) : o.p[0] > b[0] && o.p[0] < b[2] && o.p[1] > b[1] && o.p[1] < b[3]);
  let t = '';
  for (const o of [...zustand.gel.abschnitte, ...zustand.gel.zeichen]) if ((o.t || '') > t && drin(o)) t = o.t;
  return t;
};
export function planStand(k) {
  const v = k.veroeffentlicht;
  return !v
    ? 'rot'
    : v.revision !== k.revision || letzteAenderung(k) > v.zeit || (zustand.einst.befahrbarkeit?.t || '') > v.zeit
      ? 'gelb'
      : 'gruen';
}
export const STAND = { gruen: 'Aktuell', gelb: 'Seither geändert', rot: 'Noch nicht veröffentlicht' };
export let filter;
export function filterStart() {
  filter = listenfilter({
    farben: STAND,
    farbe: planStand,
    text: k => k.name + ' ' + (k.titel || ''),
    filter: {
      massstab: { name: 'Massstab', werte: k => ['1:' + k.massstab] },
      format: { name: 'Format', werte: k => [FORMATE[k.format].name] },
      von: { name: 'Geändert von', werte: k => [k.von || 'Ohne Angabe'] }
    },
    suche: 'l-suche',
    einzahl: 'Karte',
    mehrzahl: 'Karten',
    geaendert: liste
  });
}
export function liste() {
  const l = filter.treffer(zustand.karten);
  filter.zeigen(zustand.karten);
  $('tab').replaceChildren(
    ...l.map(k => {
      const s = planStand(k);
      return el(
        'tr',
        {
          onclick() {
            oeffne(k);
          }
        },
        el('td', {}, el('button', { type: 'button' }, k.name)),
        el('td', {}, '1:' + k.massstab),
        el('td', {}, FORMATE[k.format].name),
        el('td', {}, datumCH(k.t) + (k.von ? ' von ' + k.von : '')),
        el('td', {}, el('span', { className: 'marke ' + s }, STAND[s])),
        el(
          'td',
          { className: 'online', onclick: e => e.stopPropagation() },
          el('input', {
            type: 'checkbox',
            checked: k.online !== false,
            title: 'Auf der Online-Seite zeigen',
            ariaLabel: `${k.name} auf der Online-Seite zeigen`,
            onchange: lauf(async e => {
              e.target.disabled = true;
              try {
                await onlineSetzen(k.id, e.target.checked);
              } finally {
                liste();
              }
            })
          })
        ),
        el(
          'td',
          {},
          el(
            'button',
            {
              type: 'button',
              onclick: lauf(async e => {
                e.stopPropagation();
                const { veroeffentlicht: _, revision: _r, ...n } = structuredClone(k);
                await karteSpeichern({ ...n, id: neueId(), name: freierName(k.name + ' Kopie') });
                await listeLaden();
              })
            },
            'Kopieren'
          ),
          el(
            'button',
            {
              type: 'button',
              onclick: lauf(async e => {
                e.stopPropagation();
                if (
                  !(await frage(
                    `Karte «${k.name}» löschen? Wege, Zufahrten und Zeichen bleiben für die anderen Karten erhalten. Ein veröffentlichtes PDF bleibt im Ordner.`,
                    'Löschen'
                  ))
                )
                  return;
                await (await wkOrdner()).removeEntry(kDatei(k));
                if (k.veroeffentlicht) parent.Huelle?.zielGeaendert(); // auch auf der Online-Seite entfernen
                await listeLaden();
              })
            },
            'Löschen'
          )
        )
      );
    })
  );
  $('leer').hidden = !!l.length;
  $('leer').textContent = zustand.karten.length
    ? 'Keine Karte passt zur Suche.'
    : 'Noch keine Karten. Mit «Neue Waldbrandkarte» legst du die erste an.';
}
export const freierName = n => {
  let i = 1,
    r = n;
  while (zustand.karten.some(k => k.name === r)) r = `${n} ${++i}`;
  return r;
};

/* ---------- Eigenes Bild neben der Karte, zum Beispiel die Schadenplatzorganisation ---------- */
async function bildAuf(url, quer, breite) {
  const b = new Image();
  b.src = url;
  await b.decode();
  const f = Math.min(1, breite / Math.max(b.naturalWidth, b.naturalHeight)),
    w = Math.round(b.naturalWidth * f),
    h = Math.round(b.naturalHeight * f),
    c = el('canvas', { width: quer ? h : w, height: quer ? w : h }),
    x = c.getContext('2d');
  x.fillStyle = '#fff';
  x.fillRect(0, 0, c.width, c.height);
  if (quer) {
    x.translate(0, w);
    x.rotate(-Math.PI / 2);
  }
  x.drawImage(b, 0, 0, w, h);
  return c.toDataURL('image/jpeg', 0.88);
}
export async function skizzeLaden() {
  zustand.SKIZZE = null;
  let f;
  try {
    f = await (await (await wkOrdner()).getFileHandle(BILD)).getFile();
  } catch (e) {
    if (e.name === 'NotFoundError') return;
    throw e;
  }
  const u = URL.createObjectURL(f);
  try {
    zustand.SKIZZE = { bild: await bildAuf(u, false, 1600), quer: await bildAuf(u, true, 1600) };
  } catch (e) {
    console.warn(e);
    melde('Das eigene Bild (waldkarten/bild.jpg) lässt sich nicht lesen.', true);
  } finally {
    URL.revokeObjectURL(u);
  }
}
export function skizzeZeigen() {
  $('e-bild').hidden = !zustand.SKIZZE;
  if (zustand.SKIZZE) $('e-bild').src = zustand.SKIZZE.bild;
  $('b-bildweg').hidden = !zustand.SKIZZE;
  $('b-bild').textContent = zustand.SKIZZE ? 'Anderes Bild wählen' : 'Bild wählen';
}
export function skizzeWaehlen() {
  const i = el('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp' });
  i.onchange = lauf(async () => {
    const u = URL.createObjectURL(i.files[0]);
    let d;
    try {
      d = await bildAuf(u, false, 1600);
    } catch {
      throw new Error('Dieses Bild lässt sich nicht lesen. Bitte PNG oder JPG wählen.');
    } finally {
      URL.revokeObjectURL(u);
    }
    await schreibe(await wkOrdner(), BILD, await (await fetch(d)).blob());
    await skizzeLaden();
    skizzeZeigen();
    melde('Gespeichert.');
  });
  i.click();
}
export async function skizzeEntfernen() {
  if (!(await frage('Das Bild entfernen? Es fehlt danach auf allen Karten, die du neu veröffentlichst.', 'Entfernen')))
    return;
  await (await wkOrdner()).removeEntry(BILD);
  zustand.SKIZZE = null;
  skizzeZeigen();
}
