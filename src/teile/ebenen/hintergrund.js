/* Daten einer Ebene, die nach dem Speichern noch geholt werden. Der Stand steht links im Menü und in der Liste der Ebenen. */
export const ebLaeuft = new Map(); // id → Text
export function ebFortschritt(id, text) {
  if (text) ebLaeuft.set(id, text);
  else ebLaeuft.delete(id);
  parent.Huelle?.hintergrund('ebene-' + id, text || '');
}
