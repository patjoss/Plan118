/* Ohne Lizenz steht auf allem, was Plan118 ausgibt, ein kleiner Hinweis. Mehr ändert eine Lizenz nicht: Gesperrt wird nie etwas,
   denn im Einsatz muss jeder Plan aufgehen. */
import { heute } from './dom.js';

export const HINWEIS = 'Erstellt mit Plan118 · plan118.ch';
const ERINNERN = 30, // Tage vor dem Ablauf
  NACHFRIST = 60; // Tage nach dem Ablauf, bis der Hinweis zurückkommt

export const tage = (von, bis) => Math.round((Date.parse(bis) - Date.parse(von)) / 864e5);
export const plusTage = (tag, n) => new Date(Date.parse(tag) + n * 864e5).toISOString().slice(0, 10);
export const hinweisAb = l => plusTage(l.bis, NACHFRIST + 1);
/* Ein Schlüssel gilt nur für die Organisation, die darin steht. Verglichen wird mit dem Namen in den Einstellungen, der auf den
   Plänen steht: Wer einen fremden Schlüssel nimmt, druckt auch den fremden Namen. Schreibweise und Abstände sind egal. */
const kern = t =>
  String(t ?? '')
    .toLowerCase()
    .replace(/[äöü]/g, c => ({ ä: 'ae', ö: 'oe', ü: 'ue' })[c])
    .normalize('NFD')
    .replace(/[^\p{L}\p{N}]/gu, '');
export const giltFuer = (l, name) => !!kern(name) && kern(l.name) === kern(name);
// l: { nr, name, bis } aus einem geprüften Schlüssel oder nichts. fremd: ausgestellt für eine andere Organisation
export function lizenzStand(l, tag = heute()) {
  if (!l) return 'frei';
  if (l.fremd) return 'fremd';
  const rest = tage(tag, l.bis);
  if (rest < -NACHFRIST) return 'abgelaufen';
  return rest < 0 ? 'nachfrist' : rest <= ERINNERN ? 'bald' : 'gueltig';
}
export const ohneLizenz = l => ['frei', 'fremd', 'abgelaufen'].includes(lizenzStand(l));
// Die Hülle prüft den Schlüssel, die Werkzeuge laufen in Rahmen darin. Im Zweifel steht der Hinweis da.
export const hinweis = () => (ohneLizenz(globalThis.parent?.Huelle?.lizenz) ? HINWEIS : '');

// Klein und grau auf ein PDF. ausrichtung wie bei jsPDF
export function hinweisAuf(d, x, y, { pt = 7, align = 'center', schrift = 'helvetica' } = {}) {
  if (!hinweis()) return;
  d.setFont(schrift, 'normal');
  d.setFontSize(pt);
  d.setTextColor(90);
  d.text(HINWEIS, x, y, { align });
  d.setTextColor(0);
}
