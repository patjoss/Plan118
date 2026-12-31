/* ---------- Karte und Zeichenfläche. Gleiche Bedienung wie im Feuerwehrplan-Tool. ----------
   Unten liegt die Karte, darüber eine Zeichenfläche mit denselben Zeichenfunktionen wie im Druck.
   Gedruckt wird immer doc.karte (Mitte und Zoom) auf BW x BH Pixel. S, VX und VY sind nur die Ansicht am Bildschirm. */
import { KARTE_PT, KARTE_PX } from '../grundkarten.js';
import { layout } from '../blatt.js';
import { $ } from '../grund.js';
import { hydZeigen } from './karte.js';
import { male } from './schirm.js';
import { zustand } from '../zustand.js';

export const BW = KARTE_PX;
export let FB = 0,
  FH = 0;
export const WELT = z => 512 * 2 ** z,
  mx = l => (l + 180) / 360,
  my = b => 0.5 - Math.asinh(Math.tan((b * Math.PI) / 180)) / (2 * Math.PI);
export const ab = (ll, k) => [
  (mx(ll[0]) - mx(k.lon)) * WELT(k.zoom) + BW / 2,
  (my(ll[1]) - my(k.lat)) * WELT(k.zoom) + zustand.BH / 2
]; // Koordinaten nach Druckpixeln
export const auf = (p, k) => [
  ((p[0] - BW / 2) / WELT(k.zoom) + mx(k.lon)) * 360 - 180,
  (Math.atan(Math.sinh(Math.PI * (1 - 2 * ((p[1] - zustand.BH / 2) / WELT(k.zoom) + my(k.lat))))) * 180) / Math.PI
];
export function grenzen(k, w = BW, h = zustand.BH) {
  const a = auf([BW / 2 - w / 2, zustand.BH / 2 + h / 2], k),
    b = auf([BW / 2 + w / 2, zustand.BH / 2 - h / 2], k);
  return new maplibregl.LngLatBounds(a, b);
}
export const symbole = () => zustand.doc.karte.symbole;

/* ---------- Ansicht: ändert nie den gedruckten Ausschnitt ---------- */
export const passS = () => Math.min((FB - 2) / BW, (FH - 2) / zustand.BH),
  aufSchirm = p => [p[0] * zustand.S + zustand.VX, p[1] * zustand.S + zustand.VY];
// Höhe von allem über der Karte und der Leiste darunter, damit beides ohne Scrollen sichtbar ist. Gelbe Hinweise zählen nicht mit.
export function groesse() {
  const r = $('rahmen'),
    oben =
      16 +
      document.querySelector('.leiste').offsetHeight +
      r.getBoundingClientRect().top -
      $('rechts').getBoundingClientRect().top;
  r.style.height =
    Math.max(380, Math.min(innerHeight - oben - 84, Math.round((r.clientWidth * zustand.BH) / BW) + 2)) + 'px';
  FB = r.clientWidth;
  FH = r.clientHeight;
  $('palette').style.maxHeight = FH + 92 + 'px';
  $('rechts').style.setProperty('--kb', Math.min(FB + 2, 900) + 'px');
  const c = $('ebene'),
    f = Math.max(1, devicePixelRatio);
  c.width = Math.round(FB * f);
  c.height = Math.round(FH * f);
}
export function kamera() {
  const k = zustand.doc.karte,
    [lon, lat] = auf([(FB / 2 - zustand.VX) / zustand.S, (FH / 2 - zustand.VY) / zustand.S], k);
  return { lon, lat, zoom: k.zoom + Math.log2(zustand.S) };
}
export function ansichtSetzen(s, x, y) {
  zustand.S = s;
  zustand.VX = x;
  zustand.VY = y;
  const k = kamera();
  zustand.stumm = true;
  zustand.karte?.jumpTo({ center: [k.lon, k.lat], zoom: k.zoom });
  zustand.stumm = false;
  $('z-wert').textContent = Math.round((zustand.S / passS()) * 100) + ' %';
  male();
}
export function ganzerPlan() {
  const s = passS();
  ansichtSetzen(s, (FB - BW * s) / 2, (FH - zustand.BH * s) / 2);
}
export function zoomen(f, x = FB / 2, y = FH / 2) {
  const s = Math.max(passS() * 0.6, Math.min(passS() * 16, 2 ** (23 - zustand.doc.karte.zoom), zustand.S * f)),
    q = s / zustand.S;
  ansichtSetzen(s, x - (x - zustand.VX) * q, y - (y - zustand.VY) * q);
}
export function zeigen(p) {
  const [x, y] = aufSchirm(p);
  if (x < 30 || y < 30 || x > FB - 30 || y > FH - 30)
    ansichtSetzen(zustand.S, FB / 2 - p[0] * zustand.S, FH / 2 - p[1] * zustand.S);
}
// Der Text im Plan und die Legende bestimmen die Höhe der gedruckten Karte. Wächst die Legende, bleibt die Ansicht stehen.
export function kartenHoehe(neu) {
  const h = Math.round((KARTE_PX * layout(zustand.doc).karteH) / KARTE_PT);
  if (h === zustand.BH && !neu) return;
  const ganz = Math.abs(zustand.S - passS()) < 1e-6;
  zustand.VY += ((zustand.BH - h) / 2) * zustand.S;
  zustand.BH = h;
  if (!zustand.karte) return;
  if (neu) {
    groesse();
    zustand.stumm = true;
    zustand.karte.resize();
    zustand.stumm = false;
    ganz ? ganzerPlan() : ansichtSetzen(zustand.S, zustand.VX, zustand.VY);
  }
  hydZeigen();
}
export const kartenHoeheNeu = () => kartenHoehe(true);
export function teilAnwenden() {
  const da = !$('v-edit').hidden;
  for (const t of ['angaben', 'karte']) document.body.classList.toggle('nur-' + t, da && zustand.teil === t);
  parent.Huelle?.schmal(da && zustand.teil === 'karte');
  for (const b of $('teile').children) b.ariaPressed = String(b.dataset.teil === zustand.teil);
}
export function teilWaehlen(t) {
  zustand.teil = t;
  localStorage.setItem('planTeil', t);
  teilAnwenden();
  if (t !== 'angaben') scrollTo(0, 0);
  kartenHoeheNeu();
  ganzerPlan();
}

export function einrichten() {
  // Die Kopfleiste ändert ihre Höhe mit dem Text zum Stand, die Zeichnung bleibt darunter stehen
  new ResizeObserver(([e]) => $('rechts').style.setProperty('--leiste', e.target.offsetHeight + 6 + 'px')).observe(
    document.querySelector('#v-edit .leiste')
  );
}
