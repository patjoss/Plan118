/* ---------- Karte ---------- */
import { sichtbar } from '../abschnitte.js';
import { blattReiter, paletteStand } from '../blaetter.js';
import { eigenschaften } from '../eigenschaften.js';
import { BASIS, kartenStil, wmsBild } from '../../teile/grundkarten.js';
import { mx, my, sicht } from '../geometrie.js';
import { $ } from '../grund.js';
import { BH, BW, merke, undoKnoepfe } from '../plan.js';
import { FB, FH, ansichtSetzen, ganzesBlatt, groesse, kamera, passS } from './ansicht.js';
import { male } from './schirm.js';
import { zustand } from '../zustand.js';

export function blattOeffnen(b, still) {
  zustand.blatt = b;
  if (!still) ((zustand.gewaehlt = []), (zustand.wahl = null));
  zustand.setzen = null;
  blattReiter();
  if (still && zustand.karte && zustand.gezeigt === b.id + b.karte.basis) {
    if (!zustand.gesperrt) sperren(true);
    ansichtSetzen(zustand.S, zustand.VX, zustand.VY);
  } else {
    zustand.gesperrt = true;
    karteStarten();
  }
  eigenschaften();
  paletteStand();
  undoKnoepfe();
  hinweis();
}
let nachladen;
const wmsFein = () => Math.min(1.5, 4000 / (FB * 1.3));
export function karteStarten() {
  zustand.karte?.remove();
  groesse();
  zustand.S = passS();
  zustand.VX = (FB - BW * zustand.S) / 2;
  zustand.VY = (FH - BH * zustand.S) / 2;
  $('z-wert').textContent = '100 %';
  zustand.gezeigt = zustand.blatt.id + zustand.blatt.karte.basis;
  const k = { ...kamera(), basis: zustand.blatt.karte.basis };
  zustand.karte = new maplibregl.Map({
    container: 'karte',
    style: kartenStil(k, FB * 1.3, FH * 1.3, wmsFein()),
    center: [k.lon, k.lat],
    zoom: k.zoom,
    minZoom: 7,
    maxZoom: 24,
    dragRotate: false,
    pitchWithRotate: false,
    touchPitch: false,
    attributionControl: false
  });
  zustand.karte.touchZoomRotate.disableRotation();
  zustand.karte.keyboard.disableRotation();
  zustand.karte.on('error', e => console.warn(e.error?.message));
  zustand.karte.on('move', () => {
    if (zustand.gesperrt) return;
    const c = zustand.karte.unproject([zustand.VX + (BW / 2) * zustand.S, zustand.VY + (BH / 2) * zustand.S]);
    Object.assign(zustand.blatt.karte, {
      lon: c.lng,
      lat: c.lat,
      zoom: zustand.karte.getZoom() - Math.log2(zustand.S)
    });
    male();
  });
  zustand.karte.on('moveend', () => {
    const w = BASIS[zustand.blatt.karte.basis].wms;
    if (w) {
      clearTimeout(nachladen);
      nachladen = setTimeout(() => {
        if (zustand.karte)
          zustand.karte.getSource('r')?.updateImage?.(wmsBild(w, kamera(), FB * 1.3, FH * 1.3, wmsFein()));
      }, 200);
    }
    if (!zustand.gesperrt) eigenschaften();
  });
  sperren(zustand.gesperrt);
  male();
}
export function kartePosition(k) {
  merke('ausschnitt');
  Object.assign(zustand.blatt.karte, k);
  ansichtSetzen(zustand.S, zustand.VX, zustand.VY);
  eigenschaften();
}
export function sperren(zu) {
  if (!zu && zustand.gesperrt) {
    merke();
    ganzesBlatt();
  }
  zustand.gesperrt = zu;
  $('rahmen').classList.toggle('frei', !zu);
  $('b-sperre').textContent = zu ? 'Kartenausschnitt ändern' : 'Ausschnitt übernehmen';
  $('b-sperre').classList.toggle('haupt', !zu);
  hinweis();
}
export function hinweis() {
  $('hinweis').textContent = !zustand.gesperrt
    ? 'Karte ziehen und mit dem Mausrad zoomen. Der helle Bereich wird gedruckt.'
    : zustand.zug?.art === 'zeichnen'
      ? `Punkte klicken. Doppelklick oder Enter schliesst ab, Rücktaste nimmt den letzten Punkt zurück, Shift zeichnet gerade.`
      : zustand.setzen
        ? zustand.setzen.art === 'hydrant'
          ? 'Hydrant anklicken, der beschriftet werden soll.'
          : zustand.setzen.art === 'linie'
            ? 'Ersten Punkt klicken, oder für eine einfache Linie ziehen.'
            : zustand.setzen.art === 'flaeche'
              ? 'Ersten Punkt klicken.'
              : zustand.setzen.dauer
                ? 'Klicken setzt weitere Zeichen. Esc beendet.'
                : 'Auf die gewünschte Stelle klicken. Mit Shift mehrere setzen.'
        : zustand.hand
          ? 'Ziehen verschiebt die Ansicht.'
          : zustand.gewaehlt.length > 1
            ? `${zustand.gewaehlt.length} Elemente gewählt.`
            : zustand.wahl?.pts
              ? 'Punkte ziehen, kleine Punkte fügen einen neuen ein.'
              : zustand.wahl
                ? 'Ziehen verschiebt, Ecken ändern die Grösse. Doppelklick bearbeitet den Text.'
                : 'Zeichen auf den Plan ziehen oder anklicken. Mausrad zoomt.';
}
export function einpassen(b = zustand.blatt) {
  const p = [];
  for (let e of zustand.doc.elemente)
    if (sichtbar(e, b) === 1) {
      e = sicht(e, b);
      if (e.pts) p.push(...e.pts);
      else p.push([e.lon, e.lat]);
      if (e.lp) p.push(e.lp);
      if (e.ziel) p.push(e.ziel);
    }
  if (!p.length) return null;
  const X = p.map(q => mx(q[0])),
    Y = p.map(q => my(q[1])),
    a = Math.min(...X),
    c = Math.max(...X),
    o = Math.min(...Y),
    u = Math.max(...Y),
    z = Math.min(
      Math.log2((BW - 120) / Math.max(c - a, 1e-9) / 512),
      Math.log2((BH - 120) / Math.max(u - o, 1e-9) / 512),
      19.2
    );
  const lat = (Math.atan(Math.sinh(Math.PI * (1 - (o + u)))) * 180) / Math.PI;
  return { lon: ((a + c) / 2) * 360 - 180, lat, zoom: Math.max(12, z) };
}
