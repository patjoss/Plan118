import { abfragenFertig } from './adresse.js';
import { anhaengeZeigen } from './anhangnamen.js';
import { planZu } from './bedienung.js';
import { pdfErstellen, pruefen } from './blatt.js';
import { anhaengeSichern, anhangOrdner, veroeffentlichen } from './dossier.js';
import { fpDatei } from './fplan.js';
import { $, datumCH, frage, heute, ichBin, melde } from './grund.js';
import { imAusschnitt } from './kartenbild.js';
import { kontakteFrisch, kontakteZeigen } from './kontaktliste.js';
import { nrStand, nummerEindeutig, nummerFreigeben, nummerSichern, uidVon } from './nummern.js';
import { ortVon } from './ortsordner.js';
import { geaendertMerken, oeffne, standZeigen, uebernahmeZeigen } from './plan.js';
import {
  dateiname,
  lies,
  listeLaden,
  schreibe,
  schreibeBald,
  unter,
  unveraendert,
  zeige,
  zielBereit
} from './planliste.js';
import { positionZurueck } from './plansuche.js';
import { quittungenLoeschen } from './quittungen.js';
import { ab } from './zeichenflaeche/ansicht.js';
import { zustand } from './zustand.js';
import { Autospeichern } from '../gemeinsam/autospeichern.js';
import { Nummern } from '../gemeinsam/nummern.js';
import { epNr, nrForm } from '../teile/organisation.js';
import { pubLaeuft } from '../gemeinsam/pubknopf.js';

// still: von selbst gespeichert. Entfernte Anhänge bleiben dann noch liegen, damit sich alles verwerfen lässt.
export async function speichern(mitPdf, still = false) {
  if (mitPdf) await abfragenFertig();
  if (zustand.istNeu) await nummerSichern();
  if (mitPdf) await zielBereit(zustand.doc.ort.trim() && zustand.doc.strasse.trim() ? [ortVon(zustand.doc)] : []);
  if (mitPdf || zustand.doc.anhaenge.length) pruefen(zustand.doc);
  else if (!Nummern.brauchbar(zustand.doc.nr))
    throw new Error(`Zum Speichern braucht es mindestens die Nummer (Form ${Nummern.beispiel(nrForm())}).`);
  if (zustand.istNeu || mitPdf) await nummerEindeutig(zustand.doc);
  const knopf = $('b-speichern'),
    neue = new Map(zustand.neueDateien),
    weg = [...zustand.wegDateien];
  let fertig = false;
  const warDruck = zustand.druckNeu,
    nurIntern = zustand.geaendert && !zustand.druckNeu && !mitPdf && !zustand.istNeu;
  // Speichert es von selbst, bleibt der Knopf offen: Ein Klick darauf wartet, statt verloren zu gehen
  if (!still) {
    pubLaeuft(knopf, true);
    $('b-zurueck').disabled = true;
  }
  zustand.geaendert = zustand.druckNeu = false;
  try {
    if (mitPdf) {
      melde('Wird veröffentlicht …');
      await kontakteFrisch(zustand.doc);
      kontakteZeigen();
    }
    const neu = {
      ...structuredClone(zustand.doc),
      datum: (nurIntern && zustand.doc.datum) || heute(),
      ...(mitPdf ? { kartenstand: heute() } : {}),
      pdfOffen: !mitPdf && (warDruck || !unveraendert(zustand.doc)),
      bearbeitetVon: ichBin()
    };
    if (mitPdf) delete neu.uebernahme;
    if (warDruck) geaendertMerken(neu);
    const { blob, fehler } = mitPdf ? await pdfErstellen(neu) : { blob: null, fehler: 0 };
    if (
      fehler &&
      !(await frage(
        'Ein Teil der Karte konnte nicht geladen werden. Trotzdem veröffentlichen?',
        'Trotzdem veröffentlichen'
      ))
    )
      return false;
    const daten = await unter('daten'),
      alt = await lies(daten, dateiname(zustand.doc.nr));
    if (alt) {
      const a = JSON.parse(alt);
      if (zustand.istNeu || uidVon(a) !== zustand.doc.uid)
        throw new Error(`${epNr(zustand.doc.nr)} gibt es schon (${a.name}). Bitte eine andere Nummer wählen.`);
      if (a.revision !== zustand.doc.revision && still && parent.Huelle?.seite !== 'einsatzplan') return false; // niemand sieht die Frage, sie kommt beim Zurückkehren
      if (
        a.revision !== zustand.doc.revision &&
        !(await frage(
          `${a.bearbeitetVon || 'Jemand'} hat diesen Plan inzwischen geändert (Stand ${datumCH(a.datum)}). Mit deiner Version überschreiben?`,
          'Überschreiben'
        ))
      )
        return false;
      neu.revision = Math.max(a.revision, zustand.doc.revision);
    }
    neu.revision++;
    await anhaengeSichern(neu, neue);
    const hinweis = mitPdf ? await veroeffentlichen(neu, blob) : '';
    if (!zustand.istNeu) await schreibeBald(daten, dateiname(neu.nr), JSON.stringify(neu));
    else if (!(await daten.neu(dateiname(neu.nr), JSON.stringify(neu))))
      throw new Error(`${epNr(neu.nr)} wurde soeben von jemand anderem angelegt. Bitte eine andere Nummer wählen.`);
    else await nummerFreigeben().catch(e => console.warn(e));
    if (!still) await entfernteLoeschen(neu.nr, weg);
    for (const k of [
      'geaendert',
      'pdfOffen',
      'datum',
      'kartenstand',
      'bearbeitetVon',
      'revision',
      'ordner',
      'veroeffentlicht'
    ])
      zustand.doc[k] = neu[k];
    // Beim Veröffentlichen kommt der Feuerwehrplan von selbst dazu
    for (const a of neu.anhaenge)
      if (a.datei === fpDatei(neu.nr) && !zustand.doc.anhaenge.some(x => x.datei === a.datei))
        zustand.doc.anhaenge.push({ ...a });
    if (mitPdf) {
      delete zustand.doc.uebernahme;
      uebernahmeZeigen();
    }
    neue.forEach((_, n) => zustand.neueDateien.delete(n));
    if (!still) zustand.wegDateien = zustand.wegDateien.filter(n => !weg.includes(n));
    if (!still || (neue.size && !$('anhaenge').contains(document.activeElement))) anhaengeZeigen();
    fertig = true;
    zustand.istNeu = false;
    zustand.listeAlt = true;
    if (mitPdf) {
      zustand.nrFrei = false;
      $('form').elements.nr.readOnly = true;
      zustand.anfang = structuredClone(zustand.doc);
      zustand.seitAnfang = false;
    }
    nrStand('');
    if (mitPdf) sicherStand(`Gespeichert um ${uhrzeit()}`);
    if (mitPdf)
      melde(
        `Veröffentlicht in ${neu.veroeffentlicht.ordner.join(' / ')}` +
          (neu.veroeffentlicht.ort ? ` und zusätzlich in «${neu.veroeffentlicht.ort.ziel}»` : '') +
          hinweis +
          (neu.karte.hydranten &&
          !zustand.hydranten.some(h => imAusschnitt(ab(h, neu.karte))) &&
          !neu.karte.symbole.some(x => x.typ === 'hydrant')
            ? '. Achtung: Im Kartenausschnitt ist kein Hydrant eingezeichnet.'
            : '')
      );
    return true;
  } finally {
    pubLaeuft(knopf, false);
    $('b-zurueck').disabled = false;
    if (!fertig) {
      zustand.geaendert = true;
      zustand.druckNeu = zustand.druckNeu || warDruck;
    }
    standZeigen();
  }
}
/* ---------- Automatisch speichern (gemeinsam/autospeichern.js) ---------- */
const uhrzeit = () => new Date().toLocaleTimeString('de-CH', { hour: '2-digit', minute: '2-digit' });
export function sicherStand(t, fehler) {
  $('sicher').textContent = t;
  $('sicher').classList.toggle('fehler', !!fehler);
}
function nochFehlt() {
  if ($('form').elements.nr.value.trim() !== (zustand.doc.nr || '')) return 'Nummer wird noch geprüft';
  const f = [];
  if (!zustand.doc.nr) f.push('Nummer');
  if (zustand.istNeu || zustand.doc.anhaenge.length) {
    if (!zustand.doc.name.trim()) f.push('Name');
    if (!zustand.doc.strasse.trim()) f.push('Strasse');
    if (!zustand.doc.ort.trim()) f.push('PLZ und Ort');
  }
  return f.length ? `Noch nicht gespeichert, es fehlt: ${f.join(', ')}` : '';
}
export const selbst = Autospeichern({
  offen: () => !!zustand.doc && zustand.geaendert,
  fehlt: nochFehlt,
  mitten: () => !!zustand.zug || !!zustand.schreibt,
  sichern: () => speichern(false, true),
  zeigen(art, text) {
    sicherStand(
      {
        offen: 'Wird gleich gespeichert …',
        speichert: 'Wird gespeichert …',
        gut: `Gespeichert um ${uhrzeit()}`,
        wartet: text,
        halt: 'Nicht gespeichert, weil jemand anderes den Plan geändert hat',
        fehler: 'Nicht gespeichert, neuer Versuch folgt: ' + text
      }[art],
      ['halt', 'fehler'].includes(art)
    );
  }
});
// Speichert, was noch offen ist. Geht das nicht, entscheidet die Person.
export async function allesGesichert() {
  return (await selbst.jetzt()) || frage(`${$('sicher').textContent}. Diese Änderungen verwerfen?`, 'Verwerfen');
}
export async function entfernteLoeschen(nr, namen) {
  for (const n of namen) {
    await (await anhangOrdner(nr, true)).removeEntry(n).catch(() => {});
    if (n.includes(nr)) await (await unter('anhaenge')).removeEntry(n).catch(() => {});
  }
}
// Zurück zum Stand beim Öffnen. Ein neuer Plan verschwindet ganz.
export async function aenderungenVerwerfen() {
  if (
    !(await frage(
      zustand.anfang
        ? 'Alle Änderungen seit dem Öffnen oder seit dem letzten Veröffentlichen verwerfen?'
        : 'Den neuen Plan mit allen Angaben löschen?',
      'Verwerfen'
    ))
  )
    return;
  await selbst.exklusiv(async () => {
    const daten = await unter('daten'),
      t = zustand.istNeu ? null : await lies(daten, dateiname(zustand.doc.nr)),
      da = t && JSON.parse(t),
      dazu = zustand.doc.anhaenge
        .map(a => a.datei)
        .filter(n => !zustand.anfang?.anhaenge.some(a => a.datei === n) && !zustand.neueDateien.has(n)),
      quittungen = zustand.doc.quittungen.filter(q => !zustand.anfang?.quittungen.some(x => x.id === q.id));
    if (da && da.revision !== zustand.doc.revision)
      throw new Error(
        `${da.bearbeitetVon || 'Jemand'} hat diesen Plan inzwischen geändert. Bitte zuerst zurück zur Liste.`
      );
    if (zustand.anfang) {
      const p = { ...structuredClone(zustand.anfang), revision: zustand.doc.revision };
      if (da && da.revision !== zustand.anfang.revision) {
        p.revision++;
        await schreibe(daten, dateiname(p.nr), JSON.stringify(p));
      }
      await entfernteLoeschen(p.nr, dazu);
      await quittungenLoeschen(quittungen);
      zustand.geaendert = zustand.druckNeu = false;
      zustand.listeAlt = true;
      oeffne(p, false);
      melde('Die Änderungen sind verworfen.');
      return;
    }
    if (da) await daten.removeEntry(dateiname(zustand.doc.nr));
    else await nummerFreigeben().catch(e => console.warn(e));
    await entfernteLoeschen(zustand.doc.nr, dazu);
    await quittungenLoeschen(quittungen);
    zustand.geaendert = zustand.druckNeu = false;
    planZu();
    await listeLaden();
    zeige('liste');
    positionZurueck();
    melde('Der neue Plan ist gelöscht.');
  });
}
