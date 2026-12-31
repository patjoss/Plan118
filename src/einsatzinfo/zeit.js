/* Zeitraum einer Einsatzinformation. Zeiten sind Ortszeit ohne Zone, zum Beispiel 2027-01-11T07:00. */
const zwei = n => String(n).padStart(2, '0');
const jetztLokal = (d = new Date()) =>
  `${d.getFullYear()}-${zwei(d.getMonth() + 1)}-${zwei(d.getDate())}T${zwei(d.getHours())}:${zwei(d.getMinutes())}`;
const alsDatum = t => new Date(t.slice(0, 10) + 'T12:00');
export const tagLang = t =>
  `${alsDatum(t).toLocaleDateString('de-CH', { weekday: 'short' }).replace('.', '')}, ${alsDatum(t).toLocaleDateString('de-CH', { day: 'numeric', month: 'long', year: 'numeric' })}`;
export const uhr = t => t.slice(11, 16).replace(':', '.') + ' Uhr';
export const LAGEN = { jetzt: 'Gilt jetzt', geplant: 'Geplant', vorbei: 'Vorbei', offen: 'Zeitraum fehlt' };
export function lage(d, jetzt = jetztLokal()) {
  if (!d.ab || !d.bis) return 'offen';
  return jetzt < d.ab ? 'geplant' : jetzt > d.bis ? 'vorbei' : 'jetzt';
}
export function zeitFehler(d) {
  if (!d.ab || !d.bis) return 'Bitte den Zeitraum eintragen.';
  return d.bis <= d.ab ? 'Das Ende liegt vor dem Anfang.' : '';
}
export const zeitraum = d => {
  if (!d.ab || !d.bis) return '';
  const kurz = t => `${t.slice(8, 10)}.${t.slice(5, 7)}.${t.slice(0, 4)}, ${t.slice(11, 16).replace(':', '.')}`;
  return `${kurz(d.ab)} bis ${kurz(d.bis)}`;
};
