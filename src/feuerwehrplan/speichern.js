/* ---------- Speichern und Veröffentlichen ---------- */
import { imZiel, zielMarke } from '../gemeinsam/ziel.js';
import { eigenschaften } from './eigenschaften.js';
import { $, datumCH, frage, heute, ichBin, melde } from './grund.js';
import { pdfErstellen } from './pdf.js';
import { dateiname, lies, legeAb, ordnerHandle, pdfName, planOrdner, schreibeBald, unterordner } from './planliste.js';
import { sicherStand, standZeigen, uhrzeit } from './werkzeug.js';
import { pfad } from '../gemeinsam/dateiname.js';
import { zustand } from './zustand.js';
import { epWartet, planWerkzeug } from '../gemeinsam/epwartet.js';
import { epNr, fpNr } from '../teile/organisation.js';
import { pubLaeuft } from '../gemeinsam/pubknopf.js';

async function sichern(still) {
  // schreibt den Plan, fragt nach, wenn ihn inzwischen jemand anders geändert hat
  const dir = await planOrdner(),
    alt = JSON.parse((await lies(dir, dateiname(zustand.doc.nr))) || 'null');
  if (alt) {
    if (zustand.istNeu || (alt.uid || zustand.doc.uid) !== zustand.doc.uid)
      throw new Error(`${fpNr(zustand.doc.nr)} gibt es schon (${alt.name}).`);
    if (alt.revision !== zustand.doc.revision && still && parent.Huelle?.seite !== 'feuerwehrplan') return false;
    if (
      alt.revision !== zustand.doc.revision &&
      !(await frage(
        `${alt.bearbeitetVon || 'Jemand'} hat diesen Plan inzwischen geändert (Stand ${datumCH(alt.datum)}). Mit deiner Version überschreiben?`,
        'Überschreiben'
      ))
    )
      return false;
  }
  const neu = { ...zustand.doc, revision: Math.max(alt?.revision || 0, zustand.doc.revision) + 1 };
  if (zustand.istNeu) {
    if (!(await dir.neu(dateiname(zustand.doc.nr), JSON.stringify(neu))))
      throw new Error(`${fpNr(zustand.doc.nr)} wurde soeben von jemand anderem angelegt.`);
  } else await schreibeBald(dir, dateiname(zustand.doc.nr), JSON.stringify(neu));
  zustand.doc.revision = neu.revision;
  zustand.istNeu = false;
  zustand.listeAlt = true;
  return true;
}
function standSetzen() {
  if (zustand.geaendert) {
    zustand.doc.datum = heute();
    zustand.doc.bearbeitetVon = ichBin();
    zustand.doc.gezeichnet ||= ichBin();
  }
}
export async function speichern() {
  standSetzen();
  zustand.geaendert = false;
  let gut = false;
  try {
    return (gut = await sichern(true));
  } finally {
    if (!gut) zustand.geaendert = true;
  }
}
export async function veroeffentlichen() {
  if (!zustand.ziel)
    throw new Error('Bitte zuerst unter «Einstellungen», «Speicherort» den Veröffentlichungsordner wählen.');
  if (
    !zustand.doc.freigabe &&
    !(await frage(
      'Der Plan ist noch nicht freigegeben. Als Entwurf veröffentlichen? Das steht dann gelb im Plankopf.',
      'Als Entwurf veröffentlichen'
    ))
  )
    return;
  const k = $('b-pub');
  pubLaeuft(k, true);
  let fertig = false;
  try {
    standSetzen();
    zustand.geaendert = false;
    const { blob, fehler } = await pdfErstellen();
    if (
      fehler &&
      !(await frage(
        'Ein Teil der Karte konnte nicht geladen werden. Trotzdem veröffentlichen?',
        'Trotzdem veröffentlichen'
      ))
    )
      return;
    const alt = zustand.doc.veroeffentlicht;
    if (!(await sichern())) return;
    // Der Einsatzplan gibt den Ordner vor, damit alles zum Objekt am selben Ort liegt
    const ed = await zustand.wurzel.getDirectoryHandle('daten', { create: true }),
      en = `EP_${zustand.doc.nr}.json`,
      et = await lies(ed, en),
      ep = et ? JSON.parse(et) : null,
      teile = pfad(ep || zustand.doc),
      name = pdfName(zustand.doc.nr);
    await legeAb(unterordner(zustand.ziel, ...teile), name, blob);
    if (imZiel(alt, zustand) && alt.ordner.join('/') !== teile.join('/'))
      try {
        await (await ordnerHandle(alt.ordner, false, zustand.ziel)).removeEntry(alt.datei);
      } catch (e) {
        if (e.name !== 'NotFoundError') throw e;
      }
    zustand.doc.veroeffentlicht = {
      ziel: zielMarke(zustand),
      ordner: teile,
      datei: name,
      datum: heute(),
      revision: zustand.doc.revision + 1
    };
    await sichern();
    zustand.doc.veroeffentlicht.revision = zustand.doc.revision;
    fertig = true;
    zustand.pdfFehlt = false;
    zustand.anfang = structuredClone(zustand.doc);
    zustand.seitAnfang = zustand.geaendert;
    sicherStand(`Gespeichert um ${uhrzeit()}`);
    standZeigen();
    eigenschaften();
    const wo = `Veröffentlicht in ${teile.join(' / ')}.`;
    melde(wo);
    if (ep) await epNachfuehren(zustand.doc.nr, name, blob, wo);
  } finally {
    if (!fertig) zustand.geaendert = true;
    pubLaeuft(k, false);
    standZeigen();
  }
}
// Der Feuerwehrplan hängt am Einsatzplan mit derselben Nummer und steht in dessen Dossier
async function epNachfuehren(nr, name, blob, wo) {
  let stand;
  try {
    stand = await planWerkzeug().fpSetzen(nr, name, blob);
  } catch (e) {
    throw new Error(`${wo} Am Einsatzplan ${epNr(nr)} fehlt er aber noch: ${e.message}`, { cause: e });
  }
  if (stand === 'neu') return melde(`${wo} Das Dossier des Einsatzplans ist erneuert.`);
  const p = (await planWerkzeug().plaeneKurz()).find(p => p.nr === nr);
  if (p) epWartet(fpNr(nr), [p]);
}
