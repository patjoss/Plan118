/* ---------- Angaben der Organisation auf Bildschirm und PDF ---------- */
import { zustand } from '#werkzeug';
import { Ablage } from '../gemeinsam/ablage.js';
import { Nummern } from '../gemeinsam/nummern.js';
import { Organisation } from '../gemeinsam/organisation.js';

export let LOGO = null; // {png, w, h}
export const orgName = () => Organisation.name(zustand.einst.org),
  orgRgb = () => Organisation.rgb(zustand.einst.org),
  orgSchrift = () => Organisation.schrift(zustand.einst.org);
export async function orgAnwenden() {
  const s = document.documentElement.style;
  s.setProperty('--farbe', Organisation.farbe(zustand.einst.org));
  s.setProperty('--auf-farbe', orgSchrift() ? '#fff' : '#16181d');
  LOGO = await Organisation.alsPng(Organisation.logo(zustand.einst.org));
}
// Setzt das Logo links oben in das Feld, ohne es zu verzerren
export function logoIn(d, x, y, b, h) {
  const f = Math.min((b * 1.6) / LOGO.w, h / LOGO.h);
  d.addImage(LOGO.png, 'PNG', x, y, LOGO.w * f, LOGO.h * f, 'logo');
}

export const SCHWEIZ = [2485000, 1075000, 2834000, 1296000];
export function gebiet() {
  if (!zustand.einst.gebiet)
    throw new Error('Bitte zuerst unter «Einstellungen», «Ortschaften und Nummern» die Ortschaften eintragen.');
  return zustand.einst.gebiet;
}
// Mitte der Ortschaften. Ohne Ortschaften die ganze Schweiz.
export function startKarte() {
  const g = zustand.einst.gebiet || SCHWEIZ,
    [lon, lat] = proj4('EPSG:2056', 'EPSG:4326', [(g[0] + g[2]) / 2, (g[1] + g[3]) / 2]);
  return { lon, lat, zoom: zustand.einst.gebiet ? 15 : 12 };
}

// Zugänge, deren Passwort nur auf diesem Gerät liegt, ergänzen
export async function zugaengeErgaenzen(l) {
  return Promise.all(
    l.map(async d => (d.nurGeraet ? { ...d, user: '', pass: '', ...(await Ablage.auftrag('geheimLesen', d.id)) } : d))
  );
}

/* Plannummern (Regeln in gemeinsam/nummern.js). Ein Feuerwehrplan trägt dieselbe Nummer wie der Einsatzplan desselben Objekts. */
export const nrForm = () =>
  Nummern.formFehler(zustand.einst.nummernform || '') ? Nummern.STANDARD : zustand.einst.nummernform;
export const epNr = nr => (/^EP(?![\p{L}])/u.test(nr) ? nr : 'EP-' + nr);
// Für die Karte der Einsatzmappe: nur die laufende Nummer, höchstens so lang wie nötig
export const kurzNr = nr => String((nr.match(/\d+(?=\D*$)/) || [nr])[0]).replace(/^0+(?=\d{3})/, '');
export const nrGleich = (a, b) => Nummern.schluessel(a) === Nummern.schluessel(b);
export const fpNr = nr => 'FP-' + nr.replace(/^(EP|FP)-?(?=\d)/, '');
