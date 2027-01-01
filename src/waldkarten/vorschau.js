/* ---------- Vorschau: das ganze Blatt wie im PDF, Änderungen rechts erscheinen sofort ---------- */
import { ansicht, hinweis, setModus } from './bearbeiten.js';
import {
  FORMATE,
  druckFeld,
  druckSicht,
  faltmarken,
  groesse,
  hintergrund,
  spalteBereit,
  spalteZeigen
} from './druck.js';
import { $, lauf } from './grund.js';
import { canvasStift, zeichneInhalt } from './zeichnen.js';
import { zustand } from './zustand.js';

export let vorschauAn = false,
  vsGross = false,
  vsNr = 0,
  vsTimer;
let spalteB = 1; // Breite des Blatts in Punkten der Spalte
const VSF = 1.5; // Bildpunkte pro Punkt auf Papier
const vsSchluessel = () =>
  JSON.stringify([
    zustand.k.mitte,
    zustand.k.massstab,
    zustand.k.format,
    zustand.k.falten,
    zustand.k.basis,
    zustand.k.namen !== false,
    zustand.k.ebenen || []
  ]);
function blattZeichnen() {
  const f = FORMATE[zustand.k.format],
    F = druckFeld(zustand.k),
    B = druckSicht(zustand.k),
    c = $('blatt'),
    W = Math.round(f.w * VSF),
    H = Math.round(f.h * VSF);
  if (c.width !== W || c.height !== H) {
    c.width = W;
    c.height = H;
  }
  const x = c.getContext('2d');
  x.setTransform(VSF, 0, 0, VSF, 0, 0);
  x.fillStyle = '#fff';
  x.fillRect(0, 0, f.w, f.h);
  x.save();
  x.translate(F.x, F.y);
  x.beginPath();
  x.rect(0, 0, F.w, F.h);
  x.clip();
  if (zustand.vsGrund?.k === vsSchluessel()) x.drawImage(zustand.vsGrund.c, 0, 0, F.w, F.h);
  else {
    x.fillStyle = '#eeeeee';
    x.fillRect(0, 0, F.w, F.h);
  }
  const S = canvasStift(x);
  zeichneInhalt(S, B, zustand.k, groesse(zustand.k));
  x.restore();
  faltmarken(canvasStift(x), zustand.k);
  spalteB = spalteZeigen(zustand.k);
  blattGroesse();
}
export function blattGroesse() {
  const f = FORMATE[zustand.k.format],
    r = $('vorschau'),
    c = $('blatt').style,
    m = vsGross ? 96 / 72 : Math.min((r.clientWidth - 24) / f.w, (r.clientHeight - 24) / f.h);
  c.width = f.w * m + 'px';
  c.height = f.h * m + 'px';
  $('spalte').style.transform = `scale(${(f.w * m) / spalteB})`;
  c.cursor = vsGross ? 'zoom-out' : 'zoom-in';
  $('b-vsgross').textContent = vsGross ? 'Ganzes Blatt' : 'Druckgrösse';
}
async function vorschauNeu() {
  if (!vorschauAn) return;
  const nr = ++vsNr;
  blattZeichnen();
  const s = vsSchluessel();
  if (zustand.vsGrund?.k === s) {
    $('hinweis').textContent = VSTEXT;
    return;
  }
  $('hinweis').textContent = 'Hintergrund wird geladen …';
  try {
    const c = await hintergrund(zustand.k, druckSicht(zustand.k), VSF);
    if (nr !== vsNr || !vorschauAn) return;
    zustand.vsGrund = { k: s, c };
    blattZeichnen();
    $('hinweis').textContent = VSTEXT;
  } catch (e) {
    if (nr === vsNr && vorschauAn) {
      $('hinweis').textContent = 'Hintergrund fehlt';
      throw e;
    }
  }
}
const VSTEXT = 'So wird die Karte gedruckt. Änderungen rechts erscheinen sofort.';
export function vorschauSpaeter() {
  clearTimeout(vsTimer);
  vsTimer = setTimeout(lauf(vorschauNeu), 120);
}
export async function vorschauZeigen(an) {
  vorschauAn = an;
  vsNr++;
  $('b-vorschau').setAttribute('aria-pressed', String(an));
  $('b-vorschau').textContent = an ? 'Bearbeiten' : 'Vorschau';
  $('vorschau').hidden = !an;
  $('rahmen').style.visibility = an ? 'hidden' : '';
  $('werkzeug').inert = an;
  $('suche').disabled = an;
  $('b-ganz').hidden = an;
  $('b-vsgross').hidden = !an;
  $('fuss').hidden = an;
  $('treffer').hidden = true;
  if (!an) {
    vsGross = false;
    hinweis();
    return ansicht();
  }
  setModus('wahl');
  await spalteBereit($('spalte'));
  await vorschauNeu();
}
export function vsUmschalten(e) {
  const r = $('vorschau'),
    b = $('blatt').getBoundingClientRect(),
    X = e?.clientX != null ? (e.clientX - b.left) / b.width : 0.5,
    Y = e?.clientY != null ? (e.clientY - b.top) / b.height : 0.5;
  vsGross = !vsGross;
  blattGroesse();
  if (vsGross) {
    r.scrollLeft = X * $('blatt').offsetWidth - r.clientWidth / 2;
    r.scrollTop = Y * $('blatt').offsetHeight - r.clientHeight / 2;
  }
}
