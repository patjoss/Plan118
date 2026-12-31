'use strict';
/* Macht aus jeder festen Farbe im CSS ein Paar für hell und dunkel: #fff wird zu light-dark(#fff,#1c2025).
   So gibt es nur ein Stylesheet pro Werkzeug, und neue Regeln sind von selbst dabei. Welche Hälfte gilt, bestimmt color-scheme (gemeinsam/modus.js).
   Eine Regel mit dem Kommentar «nur hell» am Anfang des Blocks bleibt, wie sie ist. */
const hex = h => {
  h = h.slice(1);
  if (h.length < 6) h = [...h].map(c => c + c).join('');
  return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
};
function hsl([r, g, b]) {
  const a = Math.max(r, g, b),
    i = Math.min(r, g, b),
    l = (a + i) / 2,
    d = a - i;
  if (!d) return [0, 0, l];
  return [
    (a === r ? (g - b) / d + (g < b ? 6 : 0) : a === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60,
    d / (1 - Math.abs(2 * l - 1)),
    l
  ];
}
const css = (h, s, l) => {
  const f = n => {
    const k = (n + h / 30) % 12;
    return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))))
      .toString(16)
      .padStart(2, '0');
  };
  return '#' + f(0) + f(8) + f(4);
};
// Stützwerte: Helligkeit hell → Helligkeit dunkel, dazwischen linear
const kurve = (x, p) => {
  for (let i = 1; i < p.length; i++)
    if (x <= p[i][0]) {
      const [a, b] = p[i - 1],
        [c, d] = p[i];
      return b + ((d - b) * (x - a)) / (c - a);
    }
  return p.at(-1)[1];
};
const FLAECHE = [
    [0, 0.24],
    [0.1, 0.24],
    [0.17, 0.05],
    [0.3, 0.2],
    [0.6, 0.3],
    [0.8, 0.27],
    [0.88, 0.24],
    [0.935, 0.175],
    [0.943, 0.075],
    [0.975, 0.1],
    [1, 0.13]
  ],
  SCHRIFT = [
    [0, 0.93],
    [0.12, 0.92],
    [0.35, 0.73],
    [0.45, 0.66],
    [0.6, 0.6],
    [1, 1]
  ],
  RAND = [
    [0, 0.5],
    [0.2, 0.48],
    [0.55, 0.42],
    [0.75, 0.3],
    [0.9, 0.21],
    [1, 0.16]
  ];
function dunkel(farbe, art) {
  if (![4, 7].includes(farbe.length)) return null; // mit Durchsicht: Schatten und Schleier passen für beide
  const [h, s, l] = hsl(hex(farbe)),
    grau = s < 0.16 || l > 0.985 || l < 0.02 || (s < 0.3 && (l < 0.4 || l > 0.6));
  if (art === 'schrift')
    return grau ? (l > 0.97 ? null : css(214, 0.1, kurve(l, SCHRIFT))) : css(h, Math.min(s, 0.85), Math.max(0.72, l));
  if (art === 'rand')
    return grau ? (l > 0.985 ? null : css(214, 0.1, kurve(l, RAND))) : l > 0.7 ? css(h, s * 0.5, 0.36) : null;
  if (grau) return css(214, 0.1, kurve(l, FLAECHE));
  if (l > 0.8) return css(h, Math.min(s, 0.45), 0.19); // zarte Tönung
  return h > 35 && h < 70 ? css(h, 0.9, 0.24) : null; // Gelb trägt dunkle Schrift, kräftiges Rot und Grün weisse
}
const ART = p =>
  /^(color|--text|--leise)$/.test(p)
    ? 'schrift'
    : /^(border|outline|box-shadow|stroke|--rand|--linie)/.test(p)
      ? 'rand'
      : /^(background|--flaeche|--grund)/.test(p)
        ? 'flaeche'
        : null;
module.exports = text =>
  text.replace(/\{([^{}]*)\}/g, (g, block) =>
    block.trimStart().startsWith('/* nur hell */')
      ? g
      : '{' +
        block.replace(/(^|;)(\s*)([\w-]+)(\s*:)([^;]*)/g, (g, a, b, p, c, w) => {
          const art = ART(p);
          return !art || /url\(/.test(w)
            ? g
            : a +
                b +
                p +
                c +
                w.replace(/#[0-9a-fA-F]{3,8}\b/g, f => {
                  const d = dunkel(f, art);
                  return d ? `light-dark(${f},${d})` : f;
                });
        }) +
        '}'
  );
module.exports.dunkel = dunkel;
