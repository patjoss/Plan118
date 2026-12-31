/* ---------- Einsetzen ---------- */
import { $ } from '../grund.js';
import { SYM } from '../../teile/signaturen.js';
import { ab, auf, aufSchirm, symbole, zeigen } from './ansicht.js';
import { hinweis, symZeigen } from './karte.js';
import { gebaeudeWahl } from './objekt.js';
import { paletteStand, zuletztMerken } from './palette.js';
import { male } from './schirm.js';
import { merke } from './verlauf.js';
import { zustand } from '../zustand.js';

export const vorlage = (typ, lon, lat) => ({
  typ,
  lon,
  lat,
  rot: 0,
  ...(typ === 'text' ? { text: 'Text' } : SYM[typ].masse ? { l: 11, b: 6 } : {})
});
export function setzeHin(p, weiter) {
  merke();
  const s = vorlage(zustand.setzen.typ, ...auf(p, zustand.doc.karte));
  zuletztMerken(s.typ);
  if (s.typ === 'objekt') {
    zustand.doc.karte.symbole = symbole().filter(x => x.typ !== 'objekt');
    weiter = false;
  }
  symbole().push(s);
  zustand.zug = null;
  if (!weiter) zustand.setzen = zustand.geist = null;
  zustand.gew = [s];
  symZeigen();
  paletteStand();
  if (s.typ === 'text' && !weiter) setTimeout(() => textBearbeiten(s, true));
}
export function abbrechen() {
  if (zustand.gebaeudeWahl) gebaeudeWahl(false);
  zustand.setzen = null;
  zustand.geist = null;
  paletteStand();
  hinweis();
  male();
}
/* ---------- Text direkt auf der Karte bearbeiten ---------- */
export function textBearbeiten(s, neu) {
  if (s?.typ !== 'text') return;
  textFertig();
  const p = ab([s.lon, s.lat], zustand.doc.karte),
    f = $('schreiben');
  zeigen(p);
  const [x, y] = aufSchirm(p);
  zustand.schreibt = { s, neu, gemerkt: !!neu };
  f.value = s.text || '';
  f.style.cssText = `left:${x}px;top:${y}px;font-size:${Math.max(14, 15 * (s.gr || 1) * zustand.S)}px`;
  f.hidden = false;
  f.focus();
  f.select();
  male();
}
export function textFertig() {
  if (!zustand.schreibt) return;
  const { s, neu } = zustand.schreibt;
  zustand.schreibt = null;
  $('schreiben').hidden = true;
  if (!(s.text || '').trim()) {
    if (!neu) merke();
    zustand.doc.karte.symbole = symbole().filter(x => x !== s);
    symZeigen();
  } else male();
}
