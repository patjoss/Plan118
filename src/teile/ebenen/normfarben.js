/* ---------- Farben für Wasser und Abwasser nach den Schweizer Vorgaben ----------
   Ganze Netze: SIA-Merkblatt 2015 zu SIA 405, Wasser 0/0/245 und Abwasser 245/0/255 (RGB).
   Kanäle nach Nutzungsart, wie sie die Kantone Aargau und Solothurn und das VSA-Modell im Abwasserkataster zeigen:
   Schmutz- und Industrieabwasser rot, Mischabwasser violett, Regen-, Rein- und Bachwasser blau, entlastetes Mischabwasser grün. */
export const WASSER = /(^|[^a-zäöü])(trink|lösch)?wasser(leitung|versorgung|netz|kataster|$|[^a-zäöü])/i,
  ABWASSER = /abwasser|kanalis|schmutzwasser|mischwasser|entwässerung/i;
const ART = [
    [/entlast/i, '#00ff00'],
    [/misch/i, '#660066'],
    [/schmutz|fäkal|industrie/i, '#ff0000'],
    [/regen|meteor|sauber|rein(ab)?wasser|fremdwasser|bach/i, '#0000ff']
  ],
  UEBRIGE = '#616161',
  EIGENE = '#7b1fa2';
// Farbe einer Nutzungsart, leer wenn der Text keine nennt
export const nutzungsfarbe = text => ART.find(([muster]) => muster.test(text))?.[1] || '';
// Farbe für alles, was keine eigene hat
export const grundfarbe = e =>
  e.farbe || (ABWASSER.test(e.name) ? '#f500ff' : WASSER.test(e.name) ? '#0000f5' : EIGENE);
export const uebrigeFarbe = UEBRIGE;

// Vorschläge bis 0.13.0. Wer sie nie geändert hat, bekommt die Farben nach Norm, eigene Farben bleiben.
const frueher = text =>
  /misch/i.test(text)
    ? '#7b1fa2'
    : /schmutz|fäkal/i.test(text)
      ? '#d32f2f'
      : /regen|meteor|sauber|rein(ab)?wasser|bach/i.test(text)
        ? '#1565c0'
        : UEBRIGE;
export const mitNormfarben = e => {
  if (!e.farben || !Object.keys(e.farben).some(nutzungsfarbe)) return e;
  const farben = Object.fromEntries(
    Object.entries(e.farben).map(([text, f]) => [text, (f === frueher(text) && nutzungsfarbe(text)) || f])
  );
  return { ...e, farben };
};
// Alle Farben auf die Norm setzen, für den Knopf im Dialog. Gibt es keine Vorgabe, bleibt die Farbe.
export function normfarbenSetzen(e) {
  if (ABWASSER.test(e.name) || WASSER.test(e.name)) delete e.farbe;
  for (const text of Object.keys(e.farben || {})) e.farben[text] = nutzungsfarbe(text) || e.farben[text];
}
export const hatNorm = e =>
  ABWASSER.test(e.name) || WASSER.test(e.name) || Object.keys(e.farben || {}).some(nutzungsfarbe);
