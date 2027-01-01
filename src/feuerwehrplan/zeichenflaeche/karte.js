/* ---------- Karte ---------- */
import { sichtbar } from '../abschnitte.js';
import { blattReiter, paletteStand } from '../blaetter.js';
import { eigenschaften } from '../eigenschaften.js';
import { BASIS, basisSetzen, basisVon, kartenStil } from '../grundkarten.js';
import { wmsBild } from '../../teile/grundkarten.js';
import { WELT, ab, alsNummer, aufBlatt, imAltenFeld, masstab, mx, my, sicht, zoomFuer } from '../geometrie.js';
import { $ } from '../grund.js';
import { BH, BW, LINKS } from '../blattmass.js';
import { merke, undoKnoepfe } from '../plan.js';
import { FB, FH, ansichtSetzen, ganzesBlatt, groesse, kamera, passS } from './ansicht.js';
import { male } from './schirm.js';
import { textMasse } from '../elemente.js';
import { hydranten } from '../planliste.js';
import { zustand } from '../zustand.js';

export function blattOeffnen(b, still) {
  zustand.blatt = b;
  if (!still) ((zustand.gewaehlt = []), (zustand.wahl = null));
  zustand.setzen = null;
  blattReiter();
  if (still && zustand.karte && zustand.gezeigt === b.id + basisVon(b.karte)) {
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
  zustand.gezeigt = zustand.blatt.id + basisVon(zustand.blatt.karte);
  const { basis, grau } = zustand.blatt.karte,
    k = { ...kamera(), basis, grau };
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
    const c = zustand.karte.unproject([zustand.VX + ((LINKS + BW) / 2) * zustand.S, zustand.VY + (BH / 2) * zustand.S]);
    Object.assign(zustand.blatt.karte, {
      lon: c.lng,
      lat: c.lat,
      zoom: zustand.karte.getZoom() - Math.log2(zustand.S)
    });
    male();
  });
  zustand.karte.on('moveend', () => {
    const w = BASIS[basisVon(zustand.blatt.karte)].wms;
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
// Mitte und Zoom, bei denen alles rechts der Spalte Platz hat. Zeichen und Schrift bleiben gleich gross, darum zählen sie in Punkten.
export function einpassen(b = zustand.blatt, zaehlt = () => true) {
  const p = []; // [x, y, halbe Breite, halbe Höhe]
  for (let e of zustand.doc.elemente)
    if (sichtbar(e, b) === 1) {
      e = sicht(e, b);
      const nr = alsNummer(e),
        l = [];
      if (e.pts) l.push(...e.pts.map(q => [q, 5, 5]));
      else if (!nr || !e.ziel) {
        const { w, h } = nr ? { w: 30, h: 30 } : e.art === 'text' ? textMasse(e, b.gr) : { w: 34, h: 30 };
        l.push([[e.lon, e.lat], w / 2, h / 2]);
      }
      if (e.lp) l.push([e.lp, 40, 10]);
      // Ein Ziel weit weg, zum Beispiel ein Warteraum, verkleinert die Karte nicht. Seine Nummer zeigt am Rand dorthin.
      if (e.ziel && (!nr || aufBlatt(e.ziel, b.karte))) l.push([e.ziel, nr ? 35 : 5, nr ? 35 : 5]);
      for (const [q, w, h] of l) if (zaehlt(q)) p.push([mx(q[0]), my(q[1]), w, h]);
    }
  if (!p.length) return null;
  // von: linke oder obere Kante aller Teile beim Zoom z, bis: die andere
  const kanten = (z, i) => [
      Math.min(...p.map(q => q[i] * WELT(z) - q[i + 2])),
      Math.max(...p.map(q => q[i] * WELT(z) + q[i + 2]))
    ],
    passt = z =>
      [BW - LINKS - 36, BH - 36].every((platz, i) => {
        const [a, c] = kanten(z, i);
        return c - a <= platz;
      });
  let zoom = 19.2;
  while (zoom > 12 && !passt(zoom)) zoom -= 0.01;
  const [x, y] = [0, 1].map(i => {
    const [a, c] = kanten(zoom, i);
    return (a + c) / 2 / WELT(zoom);
  });
  return { lon: x * 360 - 180, lat: (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI, zoom };
}
export const MASSSTAEBE = [250, 500, 750, 1000, 1250, 1500, 1750, 2000, 2500, 3000, 4000, 5000, 6000, 7500, 10000];
// Texte wie «Hydrant 32» standen als Kasten neben ihrem Hydranten. Als Nummer brauchen sie ihn als Ziel.
function hydrantenZiel(b) {
  const da = [
    ...hydranten.map(h => h.p),
    ...zustand.doc.elemente.filter(e => e.typ === 'hydrant').map(e => [e.lon, e.lat])
  ].map(ll => ({ ll, p: ab(ll, b.karte) }));
  for (const e of zustand.doc.elemente) {
    if (e.art !== 'text' || e.ziel || e.nummer != null || !/^hydrant/i.test(e.text || '') || !sichtbar(e, b)) continue;
    const s = sicht(e, b),
      o = ab([s.lon, s.lat], b.karte),
      weit = h => Math.hypot(h.p[0] - o[0], h.p[1] - o[1]),
      h = da.sort((a, c) => weit(a) - weit(c))[0];
    if (h && weit(h) < 110) e.ziel = [...h.ll];
  }
}
// Für Blätter aus der Zeit vor dem neuen Plankopf: ruhige Karte, und alles rechts der Spalte. Der Massstab bleibt, wenn er reicht.
export function anpassen(b) {
  merke();
  hydrantenZiel(b);
  const alt = masstab(b.karte),
    // Was schon bisher neben dem Blatt lag, zum Beispiel das Ende einer Anfahrt, bleibt dort
    k = einpassen(b, ll => imAltenFeld(ab(ll, b.karte)));
  if (k) {
    const noetig = masstab({ ...b.karte, ...k }),
      m = noetig <= alt ? alt : MASSSTAEBE.find(n => n >= noetig) || noetig;
    Object.assign(b.karte, k, { zoom: zoomFuer(m, k.lat) });
  }
  // Von weitem sind die einzelnen Häuser der Vermessung zu klein
  basisSetzen(b.karte, masstab(b.karte) > 4000 ? 'hell' : 'grau');
  karteStarten();
  eigenschaften();
}
