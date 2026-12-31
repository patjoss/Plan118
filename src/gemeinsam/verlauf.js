/* Rückgängig und Wiederholen. Die Schritte liegen in zustand.zurueck und zustand.vor, jeder ist ein ganzer Stand als Text. */
const SCHRITTE = 40, // so viele lassen sich zurücknehmen
  ZUSAMMEN = 1500; // derselbe Grund innert dieser Zeit gibt nur einen Schritt (Millisekunden)

// stand(): der jetzige Stand als Text. setzen(text): einen früheren herstellen. angefasst(): nach jeder Änderung.
export function verlauf({ zustand, stand, setzen, angefasst }) {
  let letzteZeit = 0;
  return {
    // Vor jeder Änderung aufrufen
    merke(grund = '') {
      const t = Date.now();
      if (!grund || grund !== zustand.letzter || t - letzteZeit > ZUSAMMEN) {
        zustand.zurueck.push(stand());
        if (zustand.zurueck.length > SCHRITTE) zustand.zurueck.shift();
      }
      zustand.letzter = grund;
      letzteZeit = t;
      zustand.vor = [];
      angefasst();
    },
    schritt(von, nach) {
      if (!von.length) return;
      nach.push(stand());
      setzen(von.pop());
    }
  };
}
