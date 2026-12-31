/* Abgelegte Dateien: was Plan118 selbst zeigt und wie gross sie sind */
// Alles andere, auch Webseiten und SVG, lässt sich nur herunterladen
const ANSEHEN = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif'
};
export const HOECHSTENS = 50e6;
export const dateiArt = name => ANSEHEN[name.split('.').pop().toLowerCase()];
export const dateiGroesse = n => (n < 1e6 ? `${Math.max(1, Math.round(n / 1e3))} KB` : `${(n / 1e6).toFixed(1)} MB`);
