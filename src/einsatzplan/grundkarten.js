/* Grundkarten im Einsatzplan, dazu die Masse des Kartenbilds */
import { BASIS as ALLE } from '../teile/grundkarten.js';

export { kartenStil, wmsBild } from '../teile/grundkarten.js';
export const BASIS = Object.fromEntries(['basemap', 'hell', 'av', 'avf', 'osm', 'luft'].map(k => [k, ALLE[k]]));
export const meterPx = k => (512 * 2 ** k.zoom) / (40075016.686 * Math.cos((k.lat * Math.PI) / 180));
export const KARTE_PX = 780,
  KARTE_PT = 522;
