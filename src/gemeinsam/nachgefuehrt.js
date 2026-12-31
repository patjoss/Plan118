/* Eine Liste, die beim Lesen inzwischen geändert wurde: Was unterdessen gespeichert, dazugekommen oder gelöscht wurde,
   ist neuer als das Gelesene. vorher: Kopie der Liste vor dem Lesen, jetzt: die Liste danach. */
export function nachgefuehrt(gelesen, vorher, jetzt) {
  const neu = new Map(jetzt.filter(x => !vorher.includes(x)).map(x => [x.nr, x])),
    da = new Set(jetzt.map(x => x.nr)),
    weg = new Set(vorher.map(x => x.nr).filter(nr => !da.has(nr)));
  return [...gelesen.filter(x => !neu.has(x.nr) && !weg.has(x.nr)), ...neu.values()];
}
