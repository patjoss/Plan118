// Läuft f schon, wartet ein zweiter Aufruf auf dasselbe Ergebnis. Beim Verlassen eines Plans nötig: Sonst öffnet sich bei
// trägem Speicher schon der nächste, und das erste Verlassen zeigt danach trotzdem noch die Liste.
export const einzeln = f => {
  let laeuft = null;
  return () => (laeuft ??= f().finally(() => (laeuft = null)));
};
