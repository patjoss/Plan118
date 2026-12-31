// Zum Suchen: klein geschrieben, ohne Akzente und Umlautpunkte
export const falte = s =>
  String(s)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ß/g, 'ss');
