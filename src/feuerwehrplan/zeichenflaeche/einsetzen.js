/* ---------- Einsetzen ---------- */
import { paletteStand } from '../blaetter.js';
import { schriftOrt } from '../elemente.js';
import { ab, auf, sicht } from '../geometrie.js';
import { $, neueId } from '../grund.js';
import { merke } from '../plan.js';
import { aufSchirm, zeigen } from './ansicht.js';
import { waehle } from './auswahl.js';
import { hinweis } from './karte.js';
import { zuletztMerken } from './palette.js';
import { male } from './schirm.js';
import { zustand } from '../zustand.js';
import { SYM } from '../../teile/signaturen.js';

export function neuesElement(e) {
  const id = zustand.blatt.abschnitte?.length === 1 ? zustand.blatt.abschnitte[0] : '';
  return { id: neueId(), abschnitt: id, ...e };
}
const TEXTVORGABE = { weiss: 'Text', rot: 'Warteraum\nAdresse', gelb: 'Hinweis', blau: 'Text' };
export const vorlage = (s, lon, lat, p) =>
  s.art === 'sym'
    ? { art: 'sym', typ: s.typ, lon, lat, rot: 0 }
    : {
        art: 'text',
        stil: s.typ,
        text: TEXTVORGABE[s.typ],
        lon,
        lat,
        ...(s.typ === 'gelb' ? { ziel: auf([p[0] - 70, p[1] - 30], zustand.blatt.karte) } : {})
      };
export function einfuegen(e, weiter) {
  merke();
  zustand.doc.elemente.push(e);
  zustand.zug = null;
  if (!weiter) {
    zustand.setzen = null;
    zustand.geist = null;
  }
  waehle(e);
  paletteStand();
  hinweis();
}
export function setzeHin(p, weiter) {
  const ll = auf(p, zustand.blatt.karte),
    e = neuesElement(vorlage(zustand.setzen, ...ll, p));
  zuletztMerken(zustand.setzen);
  einfuegen(e, weiter);
  if (e.art === 'text' && !weiter) setTimeout(() => textBearbeiten(e, true));
  return e;
}

/* ---------- Text direkt auf dem Plan bearbeiten ---------- */
export const beschriftbar = e => e && (e.art !== 'sym' || !!SYM[e.typ].text);
export let schreibt = null;
export function textBearbeiten(e, neu) {
  if (!beschriftbar(e)) return;
  textFertig();
  const s = sicht(e, zustand.blatt),
    mehr = e.art === 'text',
    feld = $('schreiben'),
    p = e.pts ? schriftOrt(s, zustand.blatt.karte) : ab([s.lon, s.lat], zustand.blatt.karte);
  zeigen(p);
  const [x, y] = aufSchirm(p);
  schreibt = { e, neu, alt: e.text, gemerkt: !!neu };
  feld.value = e.text ?? (e.art === 'sym' ? SYM[e.typ].text : '');
  feld.maxLength = e.art === 'sym' ? SYM[e.typ].max || 8 : 400;
  feld.placeholder = e.typ === 'abschnitt' ? 'leer: Name des Abschnitts' : 'Beschriftung';
  feld.style.cssText = `left:${x}px;top:${y}px;font-size:${Math.max(14, 11 * zustand.blatt.gr * (e.gr || 1) * zustand.S)}px`;
  feld.dataset.mehr = mehr ? '1' : '';
  feld.hidden = false;
  feld.focus();
  feld.select();
  male();
}
export function textFertig() {
  if (!schreibt) return;
  const { e, neu } = schreibt;
  schreibt = null;
  $('schreiben').hidden = true;
  if (e.art === 'text' && !e.text.trim()) {
    if (!neu) merke();
    zustand.doc.elemente = zustand.doc.elemente.filter(x => x !== e);
    waehle(null);
  } else male();
}
