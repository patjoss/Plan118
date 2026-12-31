/* Kalenderdatei (.ics, RFC 5545) zu einer Einsatzinformation, auf Wunsch mit eingebettetem PDF */
const flucht = t => t.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n');
// Höchstens 75 Bytes pro Zeile. Ein Zeichen mit mehreren Bytes darf dabei nicht zerschnitten werden.
function falten(zeile) {
  const r = [],
    k = new TextEncoder();
  let z = '',
    n = 0;
  for (const c of zeile) {
    const b = k.encode(c).length;
    if (n + b > 75) {
      r.push(z);
      z = ' ';
      n = 1;
    }
    z += c;
    n += b;
  }
  return [...r, z].join('\r\n');
}
// Ortszeit in UTC: Damit stimmt der Termin in jedem Kalender, ohne Beschreibung der Zeitzone
const utc = t =>
  new Date(t)
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d+Z/, 'Z');
export function icsBauen({ d, titel, text, org, pdf, name, jetzt = new Date() }) {
  const l = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Plan118//Einsatzinformation//DE',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    // Dieselbe Kennung: Eine neue Fassung ersetzt den Termin, statt einen zweiten anzulegen
    `UID:${d.id}@plan118`,
    `SEQUENCE:${d.revision || 0}`,
    `DTSTAMP:${utc(jetzt)}`,
    `DTSTART:${utc(d.ab)}`,
    `DTEND:${utc(d.bis)}`,
    `SUMMARY:${flucht(titel)}`,
    `LOCATION:${flucht(d.ort || '')}`,
    `DESCRIPTION:${flucht(text)}`,
    `CATEGORIES:${flucht(org || 'Einsatzinformation')}`,
    // Der Termin belegt die Zeit der Person nicht
    'TRANSP:TRANSPARENT'
  ];
  if (pdf) l.push(`ATTACH;FMTTYPE=application/pdf;ENCODING=BASE64;VALUE=BINARY;X-FILENAME="${name}":${pdf}`);
  l.push('END:VEVENT', 'END:VCALENDAR');
  return l.map(falten).join('\r\n') + '\r\n';
}
