/* Grundkarten der Waldbrandkarte. «AV farbig» zeigt Wege im Wald kaum und fehlt darum. */
import { BASIS as ALLE } from '../teile/grundkarten.js';

const { avf, ...rest } = ALLE;
export const BASIS = rest;
