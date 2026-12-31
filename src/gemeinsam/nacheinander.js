/* Läuft f schon, wartet der nächste Aufruf, bis es fertig ist. Sonst mischen sich zwei Durchgänge, die denselben Zustand füllen. */
export function nacheinander(f) {
  let letzter = Promise.resolve();
  return (...a) => {
    const lauf = letzter.then(() => f(...a));
    letzter = lauf.catch(() => {});
    return lauf;
  };
}
