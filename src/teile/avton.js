// Vermessung aufhellen: Gebäude, Strassen und Linien grau, damit die Piktogramme hervortreten. Wald bleibt grün, Gewässer blau.
export function hellen(x) {
  const d = x.getImageData(0, 0, x.canvas.width, x.canvas.height),
    p = d.data;
  for (let i = 0; i < p.length; i += 4) {
    const R = p[i],
      G = p[i + 1],
      B = p[i + 2];
    if (G > R + 12 && G > B + 12) {
      p[i] = R + (255 - R) * 0.35;
      p[i + 1] = G + (255 - G) * 0.35;
      p[i + 2] = B + (255 - B) * 0.35;
    } else if (B > R + 12 && B >= G) {
      p[i] = R + (255 - R) * 0.3;
      p[i + 1] = G + (255 - G) * 0.3;
      p[i + 2] = B + (255 - B) * 0.3;
    } else {
      const rosa = R > G + 12,
        l = 0.3 * R + 0.59 * G + 0.11 * B,
        v = rosa ? 232 - (214 - l) * 0.75 : l >= 200 ? Math.min(255, l + (255 - l) * 0.3) : 85 + l * 0.75;
      p[i] = p[i + 1] = p[i + 2] = Math.max(85, Math.min(255, v));
    }
  }
  x.putImageData(d, 0, 0);
}

// Farben auf der Karte des Bundes
const VON = { haus: [255, 200, 200], wasser: [150, 200, 255], wald: [160, 240, 160] };
const rgb = f => [1, 3, 5].map(i => parseInt(f.slice(i, i + 2), 16));

// Färbt Bildpunkte (RGBA) um. farben: haus, wasser, wald, strasse als #rrggbb. Weiss und Schwarz bleiben.
export function umfaerben(p, farben) {
  const arten = Object.entries(VON).map(([art, v]) => {
      const max = Math.max(...v);
      return { max, voll: 1 - Math.min(...v) / max, haupt: v.indexOf(max), zu: rgb(farben[art]) };
    }),
    [haus, wasser, wald] = arten,
    strasse = rgb(farben.strasse);
  for (let i = 0; i < p.length; i += 4) {
    const f = [p[i], p[i + 1], p[i + 2]],
      max = Math.max(...f),
      kraft = max ? 1 - Math.min(...f) / max : 0;
    if (kraft < 0.04) {
      // Grau: Strassen und Plätze, dunkler sind es Linien und Schrift
      if (max > 208 && max < 232) for (let j = 0; j < 3; j++) p[i + j] = strasse[j];
      continue;
    }
    const a = f[1] === max && f[2] < max ? wald : f[2] === max ? wasser : haus,
      // so stark ist die Farbe gegenüber Weiss, und so hell gegenüber den schwarzen Linien
      anteil = Math.min(1, kraft / a.voll),
      hell = Math.min(1, max / a.max);
    for (let j = 0; j < 3; j++) p[i + j] = Math.round((255 + (a.zu[j] - 255) * anteil) * hell);
  }
}

// MapLibre holt Bilder mit der Adresse avhell://… hierüber. Das Einsatzkonzept zeichnet ohne MapLibre.
globalThis.maplibregl?.addProtocol('avhell', async ({ url }, abbruchC) => {
  const a = await fetch(url.replace('avhell:', 'https:'), { signal: abbruchC.signal });
  if (!a.ok || !/image/.test(a.headers.get('content-type')))
    throw new Error('Die amtliche Vermessung antwortet nicht.');
  const b = await createImageBitmap(await a.blob()),
    c = Object.assign(document.createElement('canvas'), { width: b.width, height: b.height }),
    x = c.getContext('2d', { willReadFrequently: true });
  x.fillStyle = '#fff';
  x.fillRect(0, 0, c.width, c.height);
  x.drawImage(b, 0, 0);
  hellen(x);
  const blob = await new Promise(r => c.toBlob(r, 'image/png'));
  return { data: await blob.arrayBuffer() };
});
