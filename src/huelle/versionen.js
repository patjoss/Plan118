/* Alle Computer einer Feuerwehr arbeiten mit denselben Dateien. Damit eine alte Version nichts verliert, was sie nicht kennt,
   steht in einstellungen.json, welche Form die Daten haben und welche Version zuletzt am weitesten war. */
import { Ablage } from '../gemeinsam/ablage.js';
import { Einstellungen } from './einstellungen.js';
import { $, el, lauf } from './grund.js';
import { Huelle } from './huelle.js';
import { Online } from './online.js';
import { auftrag } from './speicherort.js';
import { Zugang } from './zugang.js';

/* Nur erhöhen, wenn ältere Versionen neue Angaben beim Speichern verlieren oder falsch lesen würden.
   Ab dann speichern sie nichts mehr, bis sie aktualisiert sind. */
export const DATENSTAND = 1;
const PAUSE = 5 * 60e3; // so lange gilt eine Prüfung, wenn jemand zum Fenster zurückkehrt
let zuletzt = 0;

// > 0, wenn a neuer ist als b
export function neuer(a, b) {
  const [x, y] = [a, b].map(v => (v || '0').split('-')[0].split('.').map(Number));
  return x[0] - y[0] || (x[1] || 0) - (y[1] || 0) || (x[2] || 0) - (y[2] || 0);
}
function hinweis(art, titel, text, knopf) {
  document.body.classList.toggle('mit-hinweis', !!art);
  const h = $('n-veraltet');
  h.hidden = !art;
  h.className = art || '';
  h.replaceChildren(...(art ? [el('b', {}, titel), el('span', {}, text), ...(knopf ? [knopf] : [])] : []));
}
export const Versionen = {
  async pruefen(e) {
    zuletzt = Date.now();
    const { nr = 0, version = '' } = e.datenstand || {},
      { version: eigene, art } = await auftrag('updateStand'),
      gesperrt = nr > DATENSTAND;
    await auftrag('sperren', gesperrt ? version : null);
    if (gesperrt || neuer(version, eigene) > 0) {
      const it = art === 'it';
      return hinweis(
        gesperrt ? 'gesperrt' : 'aelter',
        gesperrt ? 'Dein Plan118 ist zu alt.' : 'Es gibt eine neuere Version.',
        (gesperrt
          ? `Ansehen und Drucken geht, speichern erst wieder ab Version ${version}.`
          : `Andere arbeiten schon mit ${version}, du mit ${eigene}.`) +
          (it ? ' Neue Versionen verteilt eure IT.' : ''),
        !it && el('button', { type: 'button', onclick: lauf(() => Einstellungen.springe('version')) }, 'Aktualisieren')
      );
    }
    hinweis();
    if (art === 'dev') return; // Eine Testversion soll andere nicht zum Aktualisieren auffordern
    if (nr !== DATENSTAND || version !== eigene)
      await Ablage.einstellungenAendern(Ablage.wurzel('arbeit', ''), d => {
        // Unterdessen kann eine noch neuere Version da gewesen sein
        if ((d.datenstand?.nr || 0) <= DATENSTAND && neuer(d.datenstand?.version, eigene) <= 0)
          d.datenstand = { nr: DATENSTAND, version: eigene };
      }).catch(x => console.warn('datenstand', x.message)); // zum Beispiel ohne Schreibrecht
  },
  async nochmals() {
    if ($('programm').hidden || Date.now() - zuletzt < PAUSE) return;
    zuletzt = Date.now();
    const t = await Ablage.lies(Ablage.wurzel('arbeit', ''), 'einstellungen.json', true);
    if (!t) return;
    const e = JSON.parse(t);
    await Huelle.lizenzLesen(e);
    await this.pruefen(e);
    // Hat jemand das Kennwort der Organisation geändert, braucht es dieser Computer fürs Hochladen. Die Arbeit geht auch ohne weiter.
    if (!(await Zugang.bekannt(e)) && !document.querySelector('dialog[open]') && (await Zugang.pruefen(e, 'Später')))
      await Online.beginnen();
  }
};
