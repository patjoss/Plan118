/* Alle Hausnummern einer Adresse, jede mit ihrem Ort und ihrer Strasse (die gleiche Adresse gibt es in vielen Orten): «Schulstrasse 7, 9a + 11, Dorfbach 2» wird
   schulstrasse 7, schulstrasse 9a, schulstrasse 11, dorfbach 2. Eine Nummer ohne Strasse davor gehört zur letzten Strasse. */
const NUMMER = /^(\d+)\s?([a-z]?)(?:\s?[-–]\s?(\d+)\s?[a-z]?)?$/;
export function hausnummern(ort, adresse) {
  const l = new Set();
  let strasse = '';
  for (const t of adresse
    .toLowerCase()
    .split(/[,;+&/]|\sund\s/)
    .map(t => t.trim().replace(/\s+/g, ' '))) {
    // Die Nummer steht am Schluss, davor die Strasse
    const m = t.match(/^(.*?)\s?(\d+\s?[a-z]?(?:\s?[-–]\s?\d+\s?[a-z]?)?)$/);
    if (!m) {
      if (t) strasse = t;
      continue;
    }
    if (m[1]) strasse = m[1];
    if (!strasse) continue;
    const [, von, zusatz, bis] = m[2].match(NUMMER);
    l.add(`${strasse} ${von}${zusatz}`);
    // «7-19» sind die Nummern einer Strassenseite, «7-10» alle
    const schritt = (bis - von) % 2 ? 1 : 2;
    if (bis && bis - von < 200) for (let n = +von + schritt; n <= bis; n += schritt) l.add(`${strasse} ${n}`);
  }
  return [...l].map(t => `${ort.trim().toLowerCase()}|${t}`);
}
