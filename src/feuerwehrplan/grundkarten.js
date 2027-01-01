/* ---------- Grundkarten für den Feuerwehrplan: dazu «AV grau», worauf die Zeichen am besten hervortreten ---------- */
import { istGrau } from '../teile/ebenen/grund.js';
import { BASIS as ALLE, kartenStil as stil } from '../teile/grundkarten.js';

export const GRAU = { basis: 'avf', grau: true };
export const BASIS = { grau: { ...ALLE.avf, name: 'AV grau', wms: null }, ...ALLE };
export const basisVon = k => (istGrau(k) ? 'grau' : k.basis);
export const basisSetzen = (k, v) => Object.assign(k, v === 'grau' ? GRAU : { basis: v, grau: false });
// Unter «AV grau» liegt die helle Basiskarte, bis die Vermessung da ist
export const kartenStil = (k, ...rest) => stil(istGrau(k) ? { ...k, basis: 'hell' } : k, ...rest);
