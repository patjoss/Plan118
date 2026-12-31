/* Heller oder dunkler Modus: «hell», «dunkel» oder leer für «wie das System». Gilt für diesen Computer.
   Karten und Pläne bleiben hell, damit sie aussehen wie auf Papier. */
export const Modus = {
  jetzt: () => localStorage.getItem('modus') || '',
  anwenden() {
    document.documentElement.style.colorScheme = { hell: 'light', dunkel: 'dark' }[Modus.jetzt()] || 'light dark';
  },
  setzen(m) {
    localStorage.setItem('modus', m);
    Modus.anwenden();
  }
};
Modus.anwenden();
// Die Werkzeuge laufen in eigenen Rahmen und erfahren die Änderung so
addEventListener('storage', e => {
  if (e.key === 'modus') Modus.anwenden();
});
