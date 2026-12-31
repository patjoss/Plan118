/* ---------- Dokumente im PDF: lesbare Titel statt Dateinamen ---------- */
import { zusatzAus } from './anhangnamen.js';
import { ANHANG } from './dossier.js';
import { zeilen } from './grund.js';

// Dateinamen kommen oft ohne Umlaute. Nur eindeutige Wortteile, damit «neue» oder «Israel» bleiben.
const UMLAUTE = [
  [/ae(?=ude|sser)/g, 'ä'], // Gebäude, Entwässerung, Gewässer
  [/(?<=pl|fl)ae(?=ne|che)/gi, 'ä'], // Pläne, Flächen
  [/(?<=r)ae(?=um)/gi, 'ä'], // Räume
  [/(?<=ger)ae(?=t)/gi, 'ä'], // Geräte
  [/Oe(?=kolog|l)/g, 'Ö'],
  [/oe(?=kolog)/g, 'ö'],
  [/(?<=l)oe(?=sch)/gi, 'ö'], // Löschwasser
  [/Ue(?=bersicht|berflut)/g, 'Ü'],
  [/ue(?=bersicht|berflut)/g, 'ü'],
  [/(?<=schl)ue(?=ssel)/gi, 'ü']
];
export const lesbar = t =>
  UMLAUTE.reduce((x, [r, z]) => x.replace(r, z), t.normalize('NFC').replace(/_/g, ' ').replace(/\s+/g, ' ').trim());
const stamm = datei => datei.replace(/\.\w+$/, '');

// Ein Anhang als Art und Zusatz, zum Beispiel «Grundriss» und «1. OG»
export function anhangTitel(a, p) {
  if (a.ek) return { titel: ANHANG.EK[0], zusatz: lesbar(stamm(a.datei)) };
  const titel = ANHANG[a.typ]?.[0] || 'Dokument',
    zusatz = lesbar(a.zusatz ?? zusatzAus(a.datei, a.typ, p));
  return a.typ === 'DOK' && zusatz ? { titel: zusatz, zusatz: '' } : { titel, zusatz };
}
export const anhangZeile = (a, p) => {
  const { titel, zusatz } = anhangTitel(a, p);
  return titel + (zusatz ? ': ' + zusatz : '');
};

// Von Hand notierte Dokumente stehen in älteren Plänen oft auch als Dateiname da
function notiz(t, p) {
  const m = t.match(/^([A-Z]{2,5})_\d{4}-\d{3,7}_/);
  return m && ANHANG[m[1]] ? anhangZeile({ typ: m[1], datei: t }, p) : t;
}
export function dokListe(p) {
  const namen = new Set(p.anhaenge.map(a => stamm(a.datei)));
  return [
    ...new Set([
      ...p.anhaenge.map(a => anhangZeile(a, p)),
      ...zeilen(p.dokumente)
        .filter(t => !namen.has(stamm(t)))
        .map(t => notiz(t, p))
    ])
  ].join('\n');
}
