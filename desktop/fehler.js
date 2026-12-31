'use strict';
// Fehler tragen einen Namen wie im Browser (z. B. NotFoundError), damit die Oberfläche sie unterscheiden kann.
class AblageFehler extends Error {
  constructor(name, text) {
    super(text);
    this.name = name;
  }
}
// Diese Dateien gehören dem Betriebssystem oder einem Abgleichprogramm
const VERSTECKT = /^(\..*|desktop\.ini|thumbs\.db)$/i;
const nichtGefunden = name => new AblageFehler('NotFoundError', `Nicht gefunden: ${name}`);

// Namen kommen aus der Oberfläche. Kein Teil darf aus dem gewählten Ordner hinausführen.
function pruefeTeile(teile) {
  if (!Array.isArray(teile)) throw new AblageFehler('TypeError', 'Ungültiger Pfad.');
  for (const t of teile) {
    if (typeof t !== 'string' || !t || t === '.' || t === '..' || /[\\/\u0000]/.test(t))
      throw new AblageFehler('TypeError', `Ungültiger Name: ${t}`);
  }
  return teile;
}
module.exports = { AblageFehler, VERSTECKT, nichtGefunden, pruefeTeile };
