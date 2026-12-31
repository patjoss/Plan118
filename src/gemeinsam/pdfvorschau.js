/* Zeigt ein PDF oder Bild im Fenster #d-vor, mit Knopf zum Herunterladen */
import { $, herunterladen } from './dom.js';

let adresse;
export function pdfVorschau(blob, titel, name) {
  URL.revokeObjectURL(adresse);
  $('vor').src = adresse = URL.createObjectURL(blob);
  $('vor-titel').textContent = titel;
  $('b-laden').onclick = () => herunterladen(blob, name);
  if (!$('d-vor').open) $('d-vor').showModal();
}
