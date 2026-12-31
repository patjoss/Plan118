/* Ausschnitt der Ortschaften in LV95, für die Abfrage von Hydranten und Leitungen und für die erste Kartenansicht */
export async function gebietVon(orte) {
  const alle = [];
  for (const o of orte) {
    const plz = o.match(/^\d{4}/)?.[0];
    if (!plz) throw new Error(`«${o}» braucht vorne die Postleitzahl, zum Beispiel «8953 Dietikon».`);
    let r;
    try {
      r = await fetch(
        'https://api3.geo.admin.ch/rest/services/api/SearchServer?' +
          new URLSearchParams({ searchText: plz, type: 'locations', origins: 'zipcode', sr: '2056', limit: '10' })
      );
    } catch {
      throw new Error('Die Ortssuche von swisstopo ist nicht erreichbar. Bitte die Internetverbindung prüfen.');
    }
    if (!r.ok) throw new Error('Die Ortssuche von swisstopo antwortet nicht.');
    const boxen = (await r.json()).results
      .map(x => x.attrs)
      .filter(a => a.label.includes(plz))
      .map(a => a.geom_st_box2d.match(/[\d.]+/g).map(Number))
      .filter(b => b.length === 4);
    if (!boxen.length) throw new Error(`Die Postleitzahl ${plz} wurde nicht gefunden.`);
    alle.push(...boxen);
  }
  if (!alle.length) return null;
  const R = 1000;
  return [
    Math.min(...alle.map(b => b[0])) - R,
    Math.min(...alle.map(b => b[1])) - R,
    Math.max(...alle.map(b => b[2])) + R,
    Math.max(...alle.map(b => b[3])) + R
  ].map(Math.round);
}
