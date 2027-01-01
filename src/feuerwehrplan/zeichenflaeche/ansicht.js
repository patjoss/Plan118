/* ---------- Ansicht: Kartenfeld einpassen, hineinzoomen, verschieben. Ändert nie den gedruckten Ausschnitt. ---------- */
import { auf } from '../geometrie.js';
import { $ } from '../grund.js';
import { BH, BW } from '../blattmass.js';
import { male } from './schirm.js';
import { zustand } from '../zustand.js';

export let FB = 0,
  FH = 0;
export const passS = () => Math.min((FB - 2) / BW, (FH - 2) / BH),
  aufSchirm = p => [p[0] * zustand.S + zustand.VX, p[1] * zustand.S + zustand.VY];
export function groesse() {
  const r = $('rahmen'),
    platz = innerHeight - r.getBoundingClientRect().top - scrollY - 14;
  r.style.height = Math.max(380, Math.min(platz, Math.round((r.clientWidth * BH) / BW) + 2)) + 'px';
  FB = r.clientWidth;
  FH = r.clientHeight;
  const c = $('ebene'),
    f = Math.max(1, devicePixelRatio);
  c.width = Math.round(FB * f);
  c.height = Math.round(FH * f);
}
export function kamera() {
  const k = zustand.blatt.karte,
    [lon, lat] = auf([(FB / 2 - zustand.VX) / zustand.S, (FH / 2 - zustand.VY) / zustand.S], k);
  return { lon, lat, zoom: k.zoom + Math.log2(zustand.S) };
}
export function ansichtSetzen(s, x, y) {
  zustand.S = s;
  zustand.VX = x;
  zustand.VY = y;
  const k = kamera();
  zustand.karte?.jumpTo({ center: [k.lon, k.lat], zoom: k.zoom });
  $('z-wert').textContent = Math.round((zustand.S / passS()) * 100) + ' %';
  male();
}
export function ganzesBlatt() {
  const s = passS();
  ansichtSetzen(s, (FB - BW * s) / 2, (FH - BH * s) / 2);
}
export function zoomen(f, x = FB / 2, y = FH / 2) {
  const s = Math.max(passS() * 0.6, Math.min(passS() * 16, 2 ** (23 - zustand.blatt.karte.zoom), zustand.S * f)),
    q = s / zustand.S;
  ansichtSetzen(s, x - (x - zustand.VX) * q, y - (y - zustand.VY) * q);
}
export function zeigen(p) {
  // Punkt oder Element in die Ansicht holen
  const [x, y] = aufSchirm(p);
  if (x < 30 || y < 30 || x > FB - 30 || y > FH - 30)
    ansichtSetzen(zustand.S, FB / 2 - p[0] * zustand.S, FH / 2 - p[1] * zustand.S);
}
