/* Alarme des Kantons Zürich an den grossen Gewässern. Feuerwehren können sie abonnieren.
   Schwellen laut zh.ch, «Hochwasseralarmierung abonnieren», Stand Dezember 2026. Welche Phase sie auslösen, ist unser Vorschlag. */
export const ABONNIEREN =
  'https://www.zh.ch/de/umwelt-tiere/wasser-gewaesser/hochwasserschutz/warnung-alarmierungen/hochwasseralarmierung-abonnieren.html';
const ALARME = {
  Limmat: ['Limmattalalarm', { gelb: 350, orange: 450 }],
  Sihl: ['Alarm Sihl', { gelb: 100, orange: 200, rot: 300 }],
  Töss: ['Alarm Töss, Rämismühle', { gelb: 85, orange: 120 }],
  Thur: ['Alarm Thur, Halden', { gelb: 430, orange: 630 }],
  Reuss: ['Alarm Reuss, Mühlau', { gelb: 470, orange: 600 }]
};
/* baeche: [{name}] der Gemeinde. Ergebnis: [{fluss, name, phasen: {gelb: Text}}] */
export const alarmeFuer = baeche =>
  Object.entries(ALARME)
    .filter(([fluss]) => baeche.some(b => b.name === fluss))
    .map(([fluss, [name, werte]]) => ({
      fluss,
      name,
      phasen: Object.fromEntries(Object.entries(werte).map(([p, w]) => [p, `${name}, ${w} m³/s`]))
    }));
// Setzt die Auslöser zuoberst in die Phasen. Was schon dort steht, bleibt.
export function eintragen(d, alarm) {
  for (const [p, text] of Object.entries(alarm.phasen))
    if (!d.phasen[p].ausloeser.includes(text)) d.phasen[p].ausloeser.unshift(text);
}
export const eingetragen = (d, alarm) =>
  Object.entries(alarm.phasen).every(([p, text]) => d.phasen[p].ausloeser.includes(text));
