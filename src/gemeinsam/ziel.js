/* Gehört ein veröffentlichter Plan zum jetzigen Veröffentlichungsordner?
   Jeder Plan merkt sich den Namen des Ordners, in dem sein PDF liegt. In einstellungen.json steht dazu:
   ziel: Name des gemeinsamen Ordners
   zielAuch: Namen früherer Ordner, deren Inhalt mitgekommen ist
   zielMarke: ersetzt den Namen, wenn jemand in einem gleichnamigen Ordner neu beginnt
   zielVorher: Namen, die beim letzten Neubeginn galten
   Alles gilt nur, wenn dieser Computer denselben Ordner benutzt wie die anderen. */
const gilt = ({ einst, ziel }) => einst?.ziel === ziel.name;
export const zielMarke = z => (gilt(z) && z.einst.zielMarke) || z.ziel.name;
const zielNamen = z => [zielMarke(z), ...((gilt(z) && z.einst.zielAuch) || [])];
export const imZiel = (v, z) => !!v && !!z.ziel && zielNamen(z).includes(v.ziel);

// Trägt den neuen Ordner in die Einstellungen e ein. alt: Ordner bisher oder null, neu: ohne den Inhalt von dort
export function zielEintragen(e, name, alt, neu) {
  const bisher = alt ? zielNamen({ einst: e, ziel: alt }) : [];
  delete e.zielMarke;
  e.ziel = name;
  if (neu) {
    if (bisher.includes(name)) e.zielMarke = `${name} ${crypto.randomUUID().slice(0, 8)}`;
    e.zielVorher = bisher;
    e.zielAuch = [];
  } else e.zielAuch = bisher.filter(n => n !== name);
}
// Der Inhalt eines früheren Ordners ist nachträglich dazugekommen
export function zielErgaenzen(e, name) {
  e.zielAuch = [...new Set([...(e.zielAuch || []), ...(e.zielVorher || []), name])];
  delete e.zielVorher;
}
