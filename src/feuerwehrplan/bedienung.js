/* ---------- Bedienung ---------- */
import { abschnittListe, entwurf, epZeigen, funkZeigen, neuDialog, neuFertig } from './abschnitte.js';
import { $, el, lauf, melde, neueId } from './grund.js';
import { importieren } from './importieren.js';
import { pdfName } from './planliste.js';
import { uebersicht } from './uebersicht.js';
import { pdfErstellen } from './pdf.js';
import { schritt, vor, zurueck } from './plan.js';
import { LISTENGRUPPEN, filterWeg, listeGeaendert, sichtSetzen } from './plansuche.js';
import { veroeffentlichen } from './speichern.js';
import { ANSICHT, ansicht } from './uebersichtskarte.js';
import { aenderungenVerwerfen, planVerlassen, selbst } from './werkzeug.js';
import { paletteBauen } from './zeichenflaeche/palette.js';
import { flaecheVerbinden } from './zeichenflaeche/tastatur.js';
import { zustand } from './zustand.js';
import { fpNr } from '../teile/organisation.js';
import { pdfVorschau } from '../gemeinsam/pdfvorschau.js';
import { uebersichtEinrichten } from '../teile/uebersichtsliste.js';

async function vorschau() {
  const k = $('b-vorschau');
  k.disabled = true;
  try {
    const { blob, fehler } = await pdfErstellen();
    pdfVorschau(blob, `${fpNr(zustand.doc.nr)} ${zustand.doc.name}`, pdfName(zustand.doc.nr));
    melde(fehler ? 'Ein Teil der Karte konnte nicht geladen werden.' : '', !!fehler);
  } finally {
    k.disabled = false;
  }
}

export function einrichten() {
  paletteBauen();

  $('suche').oninput = listeGeaendert;

  $('b-filterweg').onclick = filterWeg;

  $('gruppe').replaceChildren(...Object.entries(LISTENGRUPPEN).map(([v, t]) => el('option', { value: v }, t)));

  $('gruppe').onchange = e => sichtSetzen({ gruppe: e.target.value });

  for (const k of ANSICHT) $('b-als' + k).onclick = () => ansicht(k);

  $('b-neu').onclick = lauf(() => neuDialog(false));
  $('b-import').onclick = importieren;
  uebersichtEinrichten(uebersicht, pdfVorschau);

  $('b-objekt').onclick = lauf(() => neuDialog(true));

  $('b-funk').onclick = () => {
    entwurf.funk.push({ id: neueId(), name: '', kanal: '' });
    funkZeigen();
    $('funk').lastChild.querySelector('input').focus();
  };

  $('b-abschnitt').onclick = () => {
    entwurf.abschnitte.push({ id: neueId(), name: '', funk: '' });
    abschnittListe();
    $('abschnitte').lastChild.querySelector('input').focus();
  };

  $('b-neuep').onclick = lauf(async () => {
    $('d-neu').close();
    await parent.Huelle.imWerkzeug('einsatzplan', w => w.neu());
  });

  $('n-ab').onclick = () => $('d-neu').close();

  $('n-ok').onclick = lauf(neuFertig);

  $('f-neu').onsubmit = e => e.preventDefault();

  $('n-ep').oninput = epZeigen;

  $('b-zurueck').onclick = lauf(planVerlassen);

  $('b-undo').onclick = () => schritt(zurueck, vor);

  $('b-redo').onclick = () => schritt(vor, zurueck);

  $('b-verwerfen').onclick = lauf(aenderungenVerwerfen);

  $('b-pub').onclick = lauf(() => selbst.exklusiv(veroeffentlichen));

  $('b-vorschau').onclick = lauf(vorschau);

  $('b-pzu').onclick = () => $('d-pruef').close();

  $('b-vzu').onclick = () => $('d-vor').close();

  flaecheVerbinden();
}
