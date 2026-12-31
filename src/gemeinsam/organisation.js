/* Name, Logo und Farbe der Organisation, gleich in allen Werkzeugen */
export const Organisation = (() => {
  const FARBE = '#c8102e',
    FARBEN = [
      ['#c8102e', 'Rot'],
      ['#0b5cab', 'Blau'],
      ['#1f6b3a', 'Grün'],
      ['#5b2a86', 'Violett']
    ];
  const farbe = o => (/^#[0-9a-f]{6}$/i.test(o?.farbe || '') ? o.farbe : FARBE),
    rgb = o => [1, 3, 5].map(i => parseInt(farbe(o).slice(i, i + 2), 16));
  // Schwarz oder Weiss, je nachdem was auf der Farbe besser lesbar ist
  const schrift = o => {
    const [r, g, b] = rgb(o).map(v => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)),
      l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    return 1.05 / (l + 0.05) >= (l + 0.05) / 0.05 ? 255 : 0;
  };
  // Neutrales Zeichen, solange noch kein eigenes Logo gewählt ist
  const zeichen = f =>
    'data:image/svg+xml,' +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="376" viewBox="0 0 40 47"><path d="M2 2h36v24c0 10-8 16-18 20C10 42 2 36 2 26z" fill="${f}" stroke="#fff" stroke-width="1.500"/><path d="M20 9c1 6 8 9 8 17a8 8 0 01-16 0c0-4 2-6 4-8 0 3 1 4 2 4 2-3 0-8 2-13z" fill="#fff"/></svg>`
    );
  const logo = o => (/^data:image\/png;base64,/.test(o?.logo || '') ? o.logo : zeichen(farbe(o)));
  const bild = src =>
    new Promise((r, x) => {
      const i = new Image();
      i.onload = () => r(i);
      i.onerror = () => x(new Error('Das Bild konnte nicht gelesen werden. Bitte PNG, JPG oder SVG verwenden.'));
      i.src = src;
    });
  // Als PNG mit höchstens 500 Pixeln, damit die Einstellungen klein bleiben und jedes PDF das Logo aufnehmen kann
  async function alsPng(src, max = 500) {
    const i = await bild(src),
      w = i.naturalWidth || 300,
      h = i.naturalHeight || 300,
      f = Math.min(1, max / Math.max(w, h)),
      c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * f));
    c.height = Math.max(1, Math.round(h * f));
    c.getContext('2d').drawImage(i, 0, 0, c.width, c.height);
    return { png: c.toDataURL('image/png'), w: c.width, h: c.height };
  }
  return { FARBE, FARBEN, farbe, rgb, schrift, logo, alsPng, name: o => (o?.name || '').trim() || 'Feuerwehr' };
})();
