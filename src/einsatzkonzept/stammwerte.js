/* ---------- Stammdaten in Texten ---------- */
import { einheitlich, ohneBilder } from './bestand.js';
import { kartenBild } from './karte/bild.js';
import { zustand } from './zustand.js';

export const TOKEN = /\{([A-Za-zÄÖÜäöü0-9-]{1,14})(:Nr)?\}/g; // {REGA:Nr} setzt nur die Nummer ein
export const wert = e => [e.a, e.b].filter(Boolean).join(e.art === 'kontakt' ? ', ' : ' ');
// Ein freigegebenes Konzept behält die Werte vom Tag der Freigabe
export const eintrag = (k, d = zustand.doc) => {
  const fest = d?.freigabe?.stamm?.[k];
  return fest ? einheitlich(fest) : zustand.stamm.eintraege.find(e => e.k === k);
};
export const abfrage = d => ({
  text: t =>
    String(t).replace(TOKEN, (g, k, nr) => {
      const e = eintrag(k, d);
      return e ? (nr ? e.b : e.art === 'funk' ? e.a : wert(e)) : g;
    }),
  funk: k => eintrag(k, d),
  kontakt: k => (k ? eintrag(k, d) : null),
  bild: kartenBild,
  mail: d.mail || zustand.einst.mail || ''
});
export function benutzt(d) {
  const s = new Set([...d.seite1.funk, d.seite1.kontakt].filter(Boolean)),
    { freigabe: _, vergleich: _v, rueckmeldungen: _r, zuteilung: _z, ...r } = ohneBilder(d);
  for (const m of JSON.stringify(r).matchAll(TOKEN)) s.add(m[1]);
  return s;
}
export const stammNeu = d =>
  d.freigabe?.stamm
    ? Object.entries(d.freigabe.stamm)
        .filter(([k, roh]) => {
          const v = einheitlich(roh);
          const e = zustand.stamm.eintraege.find(e => e.k === k);
          return !e || e.a !== v.a || e.b !== v.b;
        })
        .map(([k]) => k)
    : [];
