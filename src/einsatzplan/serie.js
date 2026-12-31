/* ---------- Mehrere Pläne ---------- */
import { vorschauZeigen } from './bedienung.js';
import { pdfErstellen, pruefen } from './blatt.js';
import {
  PDFDocument,
  anhaengeSichern,
  dossier,
  dossierDatei,
  epDatei,
  holeAnhang,
  holeDatei,
  ordnerHandle,
  veroeffentlichen
} from './dossier.js';
import { $, frage, heute, melde } from './grund.js';
import { BASIS } from './grundkarten.js';
import { gwrEintragen, gwrPlan } from './gwr.js';
import { kontakteFrisch } from './kontaktliste.js';
import { nummerEindeutig } from './nummern.js';
import { ortVon } from './ortsordner.js';
import { geaendertMerken, leererPlan } from './plan.js';
import {
  aktuell,
  auswahl,
  dateiname,
  lies,
  listeLaden,
  planErsetzen,
  schreibe,
  unter,
  zielBereit
} from './planliste.js';
import { uebAlt } from './uebersicht.js';
import { zustand } from './zustand.js';
import { epNr } from '../teile/organisation.js';

// zugleich: so viele Pläne nebeneinander. Das lohnt sich, wo vor allem auf die Ablage gewartet wird.
export async function reihe(titel, liste, f, zugleich = 1) {
  if (lauft) throw new Error('Es wird noch veröffentlicht. Bitte warten oder anhalten.');
  const fehler = [];
  zustand.abbruch = false;
  $('p-abbruch').disabled = false;
  $('d-lauf').showModal();
  try {
    let i = 0,
      fertig = 0;
    $('p-balken').max = liste.length;
    $('p-balken').value = 0;
    const arbeiten = async () => {
      while (i < liste.length && !zustand.abbruch) {
        const p = liste[i++];
        $('p-text').textContent = `${titel}: ${i} von ${liste.length}, ${epNr(p.nr)} ${p.name}`;
        try {
          await f(p);
        } catch (e) {
          console.warn(e);
          fehler.push(`${epNr(p.nr)}: ${e.message}`);
        }
        $('p-balken').value = ++fertig;
      }
    };
    await Promise.all(Array.from({ length: zugleich }, arbeiten));
  } finally {
    $('d-lauf').close();
  }
  return fehler;
}
/* ---------- Im Hintergrund veröffentlichen ----------
   Mehrere Pläne gleichzeitig, denn die meiste Zeit vergeht mit Warten auf Karten und Ablage.
   Ein geöffneter Plan kommt zuletzt dran, damit niemand unter der Hand einen anderen Stand erhält. */
const GLEICHZEITIG = 3;
let lauft = null;
export const hintergrundLaeuft = () => !!lauft;
const offenerPlan = nr => !!zustand.doc && !zustand.istNeu && zustand.doc.nr === nr;
function hintergrundZeigen(text, stand) {
  $('hintergrund').hidden = !text;
  $('hg-text').textContent = text;
  $('hg-balken').hidden = !stand;
  document.querySelector('#hintergrund .lader').hidden = !stand;
  if (stand) [$('hg-balken').value, $('hg-balken').max] = stand;
  $('hg-knopf').textContent = stand ? 'Anhalten' : 'Schliessen';
  $('hg-knopf').onclick = stand
    ? () => {
        lauft.abbruch = true;
        $('hg-knopf').disabled = true;
      }
    : () => hintergrundZeigen('');
  $('hg-knopf').disabled = !!lauft?.abbruch;
  parent.Huelle?.hintergrund('einsatzplan', stand ? `Veröffentlichen: ${stand[0]} von ${stand[1]}` : '');
}
async function imHintergrund(liste, f) {
  lauft = { abbruch: false };
  const rest = [...liste],
    spaeter = [],
    fehler = [];
  let fertig = 0;
  const zeigen = () =>
      hintergrundZeigen(
        lauft.abbruch
          ? 'Wird angehalten. Angefangene Pläne werden noch fertig.'
          : `${fertig} von ${liste.length} Einsatzplänen veröffentlicht. Du kannst weiterarbeiten.`,
        [fertig + fehler.length, liste.length]
      ),
    eines = async nr => {
      zustand.inArbeit.add(nr);
      try {
        await f(nr);
        fertig++;
      } catch (e) {
        console.warn(e);
        fehler.push(`${epNr(nr)}: ${e.message}`);
      } finally {
        zustand.inArbeit.delete(nr);
      }
      zeigen();
    };
  try {
    zeigen();
    await Promise.all(
      Array.from({ length: GLEICHZEITIG }, async () => {
        for (let p; !lauft.abbruch && (p = rest.shift());) {
          if (offenerPlan(p.nr)) spaeter.push(p);
          else await eines(p.nr);
        }
      })
    );
    for (const p of lauft.abbruch ? [] : spaeter)
      if (offenerPlan(p.nr)) fehler.push(`${epNr(p.nr)}: ist noch geöffnet, bitte dort veröffentlichen`);
      else await eines(p.nr);
  } finally {
    const angehalten = lauft.abbruch;
    lauft = null;
    hintergrundZeigen(
      `${angehalten ? 'Angehalten. ' : ''}${fertig} von ${liste.length} Einsatzplänen veröffentlicht.` +
        (fehler.length ? '\n\nNicht geklappt:\n' + fehler.join('\n') : '')
    );
  }
}
// Der gespeicherte Stand eines Plans, unabhängig von dem, was die Liste zeigt
const gespeichert = async nr => JSON.parse(await lies(await unter('daten'), dateiname(nr)));
// Karte und PDF neu, der Prüfstand des Plans bleibt unverändert
export async function planAktualisieren(nr, versuch = 1) {
  const q = await gespeichert(nr),
    p = { ...leererPlan(), ...uebAlt[nr], ...q, kartenstand: heute(), pdfOffen: false };
  if (p.uebernahme && !p.karte.gewaehlt) p.karte.basis = zustand.einst.basis;
  pruefen(p);
  await nummerEindeutig(p);
  await kontakteFrisch(p);
  const { blob, fehler } = await pdfErstellen(p);
  if (fehler) throw new Error('Karte unvollständig, Plan nicht geändert');
  // Hat jemand den Plan inzwischen geändert, gehört diese Änderung ins PDF
  if ((await gespeichert(nr)).revision !== q.revision) {
    if (versuch === 3) throw new Error('wird gerade von jemand anderem bearbeitet');
    return planAktualisieren(nr, versuch + 1);
  }
  p.revision++;
  await anhaengeSichern(p, new Map());
  await veroeffentlichen(p, blob);
  // Änderungen während des Hochladens bleiben erhalten, das PDF gilt dann als nicht aktuell
  const jetzt = await gespeichert(nr),
    neu =
      jetzt.revision === q.revision
        ? p
        : { ...jetzt, veroeffentlicht: p.veroeffentlicht, pdfOffen: true, revision: jetzt.revision + 1 };
  await schreibe(await unter('daten'), dateiname(nr), JSON.stringify(neu));
  planErsetzen(neu);
}
export async function serieAktualisieren() {
  const l = auswahl(),
    u = l.filter(p => p.uebernahme).length;
  if (lauft) return melde('Es wird schon veröffentlicht. Bitte warten oder anhalten.');
  await zielBereit(l.map(ortVon));
  if (
    !(await frage(
      `${l.length} Einsatzpläne mit aktueller Karte und aktuellen Hydranten neu veröffentlichen? Das läuft im Hintergrund, du kannst weiterarbeiten. Plan118 muss offen bleiben.` +
        (u ? ` Achtung: ${u} davon sind aus alten Plänen übernommen und noch nicht geprüft.` : ''),
      'Veröffentlichen'
    ))
  )
    return;
  // Nicht warten: Die Bedienung bleibt frei
  imHintergrund(l, nr => planAktualisieren(nr)).catch(e => melde(e.message, true));
}
// Ergänzt nur leere Felder und frühere GWR-Werte. Der Hinweis «aus dem alten Plan übernommen» bleibt stehen.
export async function serieGwr() {
  const l = auswahl(),
    daten = await unter('daten');
  if (
    !(await frage(
      `Bei ${l.length} Einsatzplänen Geschosse, Wohnungen, Baujahr, Heizung und Nutzung aus dem Gebäuderegister ergänzen? Von Hand Eingetragenes bleibt.`,
      'Ergänzen'
    ))
  )
    return;
  let neu = 0;
  const f = await reihe(
    'Gebäuderegister',
    l,
    async q => {
      const g = await gwrPlan(q);
      if (!g.haeuser.length) throw new Error('Adresse nicht gefunden');
      const p = JSON.parse(await lies(daten, dateiname(q.nr)));
      if (gwrEintragen(p, g).n) {
        p.revision++;
        p.pdfOffen = true;
        geaendertMerken(p);
        neu++;
      }
      await schreibe(daten, dateiname(p.nr), JSON.stringify(p));
    },
    3
  );
  await listeLaden();
  bericht(f, `${neu} von ${l.length} Einsatzplänen ergänzt.`);
}
// Stellt nur die Grundkarte um. Ausschnitt und Zeichen bleiben, veröffentlicht wird erst danach.
export async function serieKarte() {
  const basis = $('serie-basis').value,
    name = BASIS[basis].name,
    l = auswahl().filter(p => p.karte.basis !== basis);
  if (!l.length) return melde(`Die gewählten Einsatzpläne haben schon die Karte «${name}».`);
  const daten = await unter('daten');
  if (
    !(await frage(
      `Bei ${l.length} Einsatzplänen auf die Karte «${name}» umstellen? Ausschnitt und Zeichen bleiben. Die veröffentlichten PDF ändern sich erst, wenn du neu veröffentlichst.`,
      'Umstellen'
    ))
  )
    return;
  let neu = 0;
  const f = await reihe(
    'Karte umstellen',
    l,
    async q => {
      const p = JSON.parse(await lies(daten, dateiname(q.nr)));
      // «gewaehlt»: Bei noch nicht geprüften Plänen gilt sonst die Standardkarte
      p.karte = { ...p.karte, basis, gewaehlt: true };
      p.revision++;
      p.pdfOffen = true;
      geaendertMerken(p);
      await schreibe(daten, dateiname(p.nr), JSON.stringify(p));
      neu++;
    },
    5
  );
  await listeLaden();
  bericht(f, `${neu} von ${l.length} Einsatzplänen haben jetzt die Karte «${name}». Noch nicht veröffentlicht.`);
}
export function bericht(f, text) {
  if (f.length) frage(text + ' Nicht geklappt: ' + f.join('; '), 'Verstanden');
  else melde(text);
}
export async function seriendruck() {
  if (zustand.ziel) await zielBereit();
  const l = auswahl(),
    dos = $('druck-art').value === 'dossier',
    aus = await PDFDocument.create();
  let n = 0;
  const f = await reihe('Seriendruck', l, async p => {
    const name = dos ? dossierDatei(p.nr) : epDatei(p.nr);
    let datei = null;
    // Veröffentlichte Fassung drucken, sonst nur für den Druck erstellen, ohne zu veröffentlichen
    if (zustand.ziel && aktuell(p))
      try {
        datei = await holeDatei(await ordnerHandle(p.veroeffentlicht.ordner, false, zustand.ziel), name);
      } catch (e) {
        if (e.name !== 'NotFoundError') throw e;
      }
    if (!datei) {
      const q = { ...leererPlan(), ...structuredClone(p) };
      pruefen(q);
      const { blob, fehler } = await pdfErstellen(q);
      if (fehler) throw new Error('Karte unvollständig');
      datei = dos ? (await dossier(q, blob, n => holeAnhang(q, n))).blob : blob;
    }
    const q = await PDFDocument.load(await datei.arrayBuffer()),
      s = await aus.copyPages(q, q.getPageIndices());
    s.forEach(x => aus.addPage(x));
    if ($('druck-duplex').checked && s.length % 2) aus.addPage([595.28, 841.89]);
    n++;
  });
  if (!zustand.abbruch && n) {
    const b = new Blob([await aus.save()], { type: 'application/pdf' });
    vorschauZeigen(b, `Seriendruck, ${n} ${dos ? 'Dossiers' : 'Einsatzpläne'}`);
  }
  if (f.length) bericht(f, `${n} von ${l.length} im Druck-PDF.`);
}
