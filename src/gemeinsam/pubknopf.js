/* Der Knopf «Veröffentlichen» ist nur offen, wenn es etwas zu veröffentlichen gibt und nicht schon veröffentlicht wird.
   Gleich in allen Werkzeugen. */
const stand = new WeakMap();
function setzen(k, neu) {
  const s = { aktuell: false, laeuft: false, ...stand.get(k), ...neu };
  stand.set(k, s);
  k.disabled = s.laeuft || s.aktuell;
  k.title = s.aktuell && !s.laeuft ? 'Schon veröffentlicht, seither ist nichts geändert' : '';
}
export const pubAktuell = (k, aktuell) => setzen(k, { aktuell: !!aktuell });
export const pubLaeuft = (k, laeuft) => setzen(k, { laeuft });
