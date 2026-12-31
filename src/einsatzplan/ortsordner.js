/* ---------- Zusätzliche Veröffentlichung pro Ortschaft ---------- */
import { holeDatei, ordnerHandle } from './dossier.js';
import { pfad, sauber } from '../gemeinsam/dateiname.js';
import { el, frage, lauf } from './grund.js';
import {
  dateiname,
  einstellungenAendern,
  hatPlaene,
  hier,
  lies,
  listeLaden,
  natuerlich,
  schreibe,
  unter,
  zielBereit,
  legeAb,
  unterordner
} from './planliste.js';
import { bericht, reihe } from './serie.js';
import { zustand } from './zustand.js';
import { Ablage } from '../gemeinsam/ablage.js';

const planZahl = n => (n === 1 ? '1 Einsatzplan' : n + ' Einsatzpläne');
export const ortVon = p => pfad(p)[0],
  ortsZiel = o => (zustand.einst.ortsziele || {})[o];
const ortsListe = () =>
  [
    ...new Set([
      ...zustand.einst.orte.map(o => sauber(o.replace(/^\d{4}\s*/, ''))),
      ...zustand.plaene.filter(p => (p.ort || '').trim()).map(ortVon),
      ...Object.keys(zustand.einst.ortsziele || {})
    ])
  ].sort(natuerlich);
const ortBereit = o => !!zustand.ortsOrdner[o] && zustand.ortsOrdner[o].name === ortsZiel(o);
// Veröffentlichte Pläne, deren letzter Stand noch nicht im Ordner der Ortschaft liegt
const ortStand = v => v.zeit || v.datum;
const ortFehlt = o =>
  zustand.plaene.filter(
    p =>
      zustand.ziel &&
      p.veroeffentlicht &&
      hier(p) &&
      ortVon(p) === o &&
      !(p.veroeffentlicht.ort?.ziel === ortsZiel(o) && p.veroeffentlicht.ort.stand === ortStand(p.veroeffentlicht))
  );
export async function rechtHolen(h, was) {
  let r;
  try {
    r = await h.requestPermission({ mode: 'readwrite' });
  } catch (e) {
    if (e.name !== 'SecurityError') throw e;
    throw new Error(`Der Browser braucht noch die Erlaubnis für ${was}. Bitte nochmals klicken.`, { cause: e });
  }
  if (r !== 'granted') throw new Error(`Ohne Schreibrecht auf ${was} geht es nicht.`);
}
export async function ortsBereit(orte) {
  for (const o of new Set(orte)) {
    if (!ortsZiel(o)) continue;
    if (!ortBereit(o))
      throw new Error(
        `Pläne aus ${o} kommen zusätzlich in den Ordner «${ortsZiel(o)}». Bitte wähle ihn auf diesem Computer einmal unter «Einstellungen», «Ordner pro Ortschaft».`
      );
    await rechtHolen(zustand.ortsOrdner[o], `den Ordner «${ortsZiel(o)}»`);
  }
}
// Entfernt nur Dateien, die das Tool selbst abgelegt hat, und danach leere Ordner
export async function altesWeg(wurzelZiel, alt, teile, dateien) {
  const umzug = alt.ordner.join('/') !== teile.join('/');
  if (!umzug && alt.dateien.every(n => dateien.includes(n))) return;
  try {
    const ad = await ordnerHandle(alt.ordner, false, wurzelZiel);
    for (const n of alt.dateien) if (umzug || !dateien.includes(n)) await ad.removeEntry(n).catch(() => {});
    if (umzug)
      for (let i = alt.ordner.length; i > 0; i--)
        await (await ordnerHandle(alt.ordner.slice(0, i - 1), false, wurzelZiel)).removeEntry(alt.ordner[i - 1]);
  } catch (e) {
    if (!['NotFoundError', 'InvalidModificationError'].includes(e.name)) throw e;
  }
}
// inhalt: Map Dateiname → Blob. alt: früherer Eintrag veroeffentlicht.ort
export async function inOrtsordner(p, inhalt, alt) {
  const o = ortVon(p),
    name = ortsZiel(o);
  let neu = null;
  if (name) {
    const teile = pfad(p).slice(1),
      dir = unterordner(zustand.ortsOrdner[o], ...teile);
    for (const [n, b] of inhalt) await legeAb(dir, n, b);
    neu = { name: o, ziel: name, ordner: teile, dateien: [...inhalt.keys()], stand: ortStand(p.veroeffentlicht) };
  }
  if (
    alt &&
    alt.ziel === ortsZiel(alt.name) &&
    ortBereit(alt.name) &&
    (await zustand.ortsOrdner[alt.name].queryPermission({ mode: 'readwrite' })) === 'granted'
  )
    await altesWeg(
      zustand.ortsOrdner[alt.name],
      alt,
      alt.name === o ? neu.ordner : [],
      alt.name === o ? neu.dateien : []
    );
  if (neu) p.veroeffentlicht.ort = neu;
  else delete p.veroeffentlicht.ort;
}
async function ortszieleSichern(aendern) {
  const e = await einstellungenAendern(zustand.wurzel, e => {
    e.ortsziele = { ...e.ortsziele };
    aendern(e.ortsziele);
  });
  zustand.einst.ortsziele = e.ortsziele;
}
async function ortWaehlen(o, fertig) {
  const w = await parent.Huelle.ordnerWaehlen(`Ordner für ${o}`);
  if (!w) return;
  const h = Ablage.wurzel(w.id, w.name),
    soll = ortsZiel(o);
  if ((await zustand.wurzel.isSameEntry(h)) || (await zustand.wurzel.resolve?.(h)) || (await hatPlaene(h)))
    throw new Error(
      'Das ist der Arbeitsordner oder ein Teil davon. Bitte einen eigenen Ordner für die fertigen Pläne wählen.'
    );
  if (zustand.ziel && ((await zustand.ziel.isSameEntry(h)) || (await zustand.ziel.resolve?.(h))))
    throw new Error(
      `«${h.name}» gehört schon zum gemeinsamen Veröffentlichungsordner. Bitte für ${o} einen Ordner ausserhalb davon wählen.`
    );
  for (const [a, x] of Object.entries(zustand.ortsOrdner))
    if (a !== o && ortsZiel(a) && (await x.isSameEntry(h)))
      throw new Error(`«${h.name}» ist schon der Ordner für ${a}. Bitte pro Ortschaft einen eigenen wählen.`);
  if (
    soll &&
    soll !== h.name &&
    !(await frage(
      `Für ${o} ist bisher «${soll}» festgelegt, du hast «${h.name}» gewählt. Für alle auf «${h.name}» wechseln? Die Dateien im bisherigen Ordner bleiben liegen.`,
      'Wechseln'
    ))
  )
    return;
  await Ablage.auftrag('festlegen', 'ort:' + o, h.ort);
  zustand.ortsOrdner[o] = Ablage.wurzel('ort:' + o, h.name);
  await ortszieleSichern(z => {
    z[o] = h.name;
  });
  fertig();
  if (ortFehlt(o).length) await ortNachholen(o);
  fertig();
}
async function ortEntfernen(o, fertig) {
  if (
    !(await frage(
      `Pläne aus ${o} nur noch im gemeinsamen Ordner veröffentlichen? Das gilt für alle. Die Dateien in «${ortsZiel(o)}» bleiben liegen, werden aber nicht mehr erneuert.`,
      'Nicht mehr verwenden'
    ))
  )
    return;
  delete zustand.ortsOrdner[o];
  await Ablage.auftrag('festlegen', 'ort:' + o, null);
  await ortszieleSichern(z => {
    delete z[o];
  });
  fertig();
}
// Bringt bereits veröffentlichte Pläne unverändert aus dem gemeinsamen Ordner in den Ordner der Ortschaft
async function ortNachholen(o) {
  const l = ortFehlt(o),
    z = planZahl(l.length);
  await zielBereit([o]);
  if (
    !(await frage(
      `${l.length === 1 ? '1 veröffentlichter Einsatzplan aus ' + o + ' fehlt' : l.length + ' veröffentlichte Einsatzpläne aus ' + o + ' fehlen'} noch in «${ortsZiel(o)}». Jetzt aus dem gemeinsamen Ordner hineinkopieren? Die Pläne selbst bleiben unverändert.`,
      'Kopieren'
    ))
  )
    return;
  const daten = await unter('daten');
  const f = await reihe('Kopieren', l, async q => {
    const p = JSON.parse(await lies(daten, dateiname(q.nr))),
      v = p.veroeffentlicht;
    if (!v || !hier(p)) throw new Error('nicht mehr veröffentlicht');
    const von = await ordnerHandle(v.ordner, false, zustand.ziel),
      inhalt = new Map();
    for (const n of v.dateien) {
      const d = await holeDatei(von, n);
      if (!d) throw new Error(`${n} fehlt im gemeinsamen Ordner`);
      inhalt.set(n, d);
    }
    await inOrtsordner(p, inhalt, v.ort);
    p.revision = (p.revision || 0) + 1;
    await schreibe(daten, dateiname(p.nr), JSON.stringify(p));
  });
  await listeLaden();
  bericht(
    f,
    zustand.abbruch
      ? 'Abgebrochen. Den Rest kannst du später unter «Einstellungen» kopieren.'
      : `${l.length - f.length} von ${z} in «${ortsZiel(o)}» kopiert.`
  );
}
export function ortszeilen(ziel0, nurNoetige = false) {
  const neu = () => ortszeilen(ziel0, nurNoetige);
  ziel0.replaceChildren(
    ...ortsListe()
      .filter(o => !nurNoetige || ortsZiel(o))
      .map(o => {
        const name = ortsZiel(o),
          da = ortBereit(o),
          n = da ? ortFehlt(o).length : 0;
        return el(
          'div',
          { className: 'zeile ortsziel' },
          el(
            'span',
            {},
            o + ': ',
            el('b', {}, name || 'kein eigener Ordner'),
            ...(name && !da ? [el('span', { className: 'faellig' }, 'auf diesem Computer noch wählen')] : []),
            ...(n
              ? [el('span', { className: 'faellig' }, (n === 1 ? '1 Plan fehlt' : n + ' Pläne fehlen') + ' darin')]
              : [])
          ),
          el('div', { className: 'sp' }),
          ...(n
            ? [
                el(
                  'button',
                  {
                    type: 'button',
                    onclick: lauf(async () => {
                      await ortNachholen(o);
                      neu();
                    })
                  },
                  'Fehlende kopieren'
                )
              ]
            : []),
          el(
            'button',
            { type: 'button', ariaLabel: 'Ordner für ' + o + ' wählen', onclick: lauf(() => ortWaehlen(o, neu)) },
            'Ordner wählen'
          ),
          ...(name && !nurNoetige
            ? [
                el(
                  'button',
                  {
                    type: 'button',
                    ariaLabel: 'Eigenen Ordner für ' + o + ' nicht mehr verwenden',
                    onclick: lauf(() => ortEntfernen(o, neu))
                  },
                  'Nicht mehr verwenden'
                )
              ]
            : [])
        );
      })
  );
}
