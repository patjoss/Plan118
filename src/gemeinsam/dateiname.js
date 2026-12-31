/* Namen von Ordnern und Dateien im Veröffentlichungsordner */
export const sauber = s =>
  s
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\.+|[. ]+$/g, '') || '-';
// Ortschaft, Strasse, Hausnummer
export function pfad(p) {
  const m = p.strasse.trim().match(/^(.*?)\s+(\d.*)$/);
  return [p.ort.replace(/^\d{4}\s*/, ''), m ? m[1] : p.strasse, m ? m[2] : 'ohne Nummer'].map(sauber);
}
