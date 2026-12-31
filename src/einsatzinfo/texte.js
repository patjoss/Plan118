/* Wortlaut einer Einsatzinformation, gleich in Mail, PDF, Kalender und online */
import { FARBE } from './zeichnen.js';
import { tagLang, uhr } from './zeit.js';

export const ARTEN = { sperrung: 'Sperrung', baustelle: 'Baustelle', anlass: 'Anlass', andere: 'Andere' };
export const DURCHFAHRT = {
  zu: { name: 'Gesperrt', titel: 'Keine Durchfahrt', text: 'Auch nicht für Feuerwehrfahrzeuge', farbe: '#d9001b' },
  eng: {
    name: 'Eingeschränkt',
    titel: 'Durchfahrt eingeschränkt',
    text: 'Mit Verzögerung oder schmaler Durchfahrt rechnen',
    farbe: '#b45309'
  },
  einbahn: {
    name: 'Einbahn',
    titel: 'Nur in eine Richtung befahrbar',
    text: 'In Pfeilrichtung offen, Gegenrichtung gesperrt',
    farbe: '#00803a'
  },
  frei: { name: 'Möglich', titel: 'Durchfahrt möglich', text: 'Für Feuerwehrfahrzeuge offen', farbe: '#00803a' }
};
export function titelVorschlag(d) {
  const s = (d.ort || '')
    .split(',')[0]
    .replace(/\s\d.*$/, '')
    .trim();
  return (
    s &&
    s +
      {
        zu: ' gesperrt',
        eng: ' nur eingeschränkt befahrbar',
        einbahn: ' nur in eine Richtung befahrbar',
        frei: `: ${ARTEN[d.art]}`
      }[d.durchfahrt]
  );
}
// Die drei Zeilen unter dem Zeitraum: [Farbe, Zeichen, Titel, Text]
export function punkte(d) {
  const f = DURCHFAHRT[d.durchfahrt],
    [zufahrt, ...mehr] = (d.zufahrt || '').trim().split('\n'),
    auskunft = d.auskunft?.trim() ? 'Auskunft: ' + d.auskunft.trim() : '';
  return [
    [f.farbe, { zu: 'x', eng: '!', einbahn: 'pfeil', frei: 'ok' }[d.durchfahrt], f.titel, f.text],
    zufahrt && ['#f07d00', 'pfeil', /^zufahrt/i.test(zufahrt) ? zufahrt : 'Zufahrt: ' + zufahrt, mehr.join(' ')],
    (d.grund?.trim() || auskunft) && ['#374151', 'i', d.grund?.trim() || auskunft, d.grund?.trim() ? auskunft : '']
  ].filter(Boolean);
}
export const legende = d =>
  [
    d.formen.some(f => f.typ === 'strecke' || f.typ === 'flaeche') && [
      '#e30613',
      ['zu', 'einbahn'].includes(d.durchfahrt) ? 'Gesperrt' : 'Betroffener Bereich'
    ],
    d.formen.some(f => f.typ === 'einbahn') && [FARBE.einbahn, 'Nur in Pfeilrichtung befahrbar'],
    d.formen.some(f => f.typ === 'zufahrt') && ['#f07d00', 'Zufahrt Feuerwehr'],
    d.formen.some(f => f.typ === 'umleitung') && ['#1766c2', 'Umleitung']
  ].filter(Boolean);
export const plaeneText = d => (d.plaene || []).map(p => `${p.titel} ${p.name}`.trim());
export const betreff = d => `Einsatzinformation: ${d.titel}, ${tagLang(d.ab)} bis ${tagLang(d.bis)}`;
// Nur Text, für Mailprogramme ohne Gestaltung und für den Kalendereintrag
export const nurText = d =>
  [
    d.titel,
    d.ort,
    '',
    `Ab: ${tagLang(d.ab)}, ${uhr(d.ab)}`,
    `Bis: ${tagLang(d.bis)}, ${uhr(d.bis)}`,
    '',
    ...punkte(d).map(([, , t, u]) => [t, u].filter(Boolean).join('. ')),
    ...(d.plaene?.length ? ['', 'Betroffene Einsatzpläne:', ...plaeneText(d)] : []),
    '',
    d.nr
  ].join('\n');
