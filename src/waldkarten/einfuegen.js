/* Eine Karte als Bild für ein Einsatzkonzept: Karte, auf Wunsch mit Plankopf und Legende. Schriften in Punkt auf dem Papier,
   damit sie im Konzept lesbar sind. Ein verkleinertes Blatt wäre das nicht. */
import { ebenenQuellen } from '../teile/ebenen/grund.js';
import { LOGO, orgName } from '../teile/organisation.js';
import { letzteAenderung } from './bestand.js';
import { blattSicht, groesse, hintergrund, legendenInhalt, massbalken } from './druck.js';
import { datumCH, el } from './grund.js';
import { BASIS } from './grundkarten.js';
import { KLASSEN } from './kategorien.js';
import { RASTERFARBE, HYDRANT, canvasStift, strichweise, zName, zeichneInhalt, zufahrtMalen } from './zeichnen.js';
import { zustand } from './zustand.js';

const SCHRIFT = 'Arial,Helvetica,sans-serif',
  KOPF = 30,
  ZEILE = 14,
  PROBE = 24;
let grund = null; // letzter Hintergrund, damit Plankopf, Legende und Raster sofort wechseln

function eintraege(k, V, g) {
  const { zeichen, hydranten, wege } = legendenInhalt(k, V),
    l = wege.map(n => [
      KLASSEN[n].name,
      (S, x, y) =>
        S.linie(
          [
            [x + 2, y],
            [x + PROBE - 4, y]
          ],
          KLASSEN[n].f,
          KLASSEN[n].w * Math.min(g, 1),
          strichweise(KLASSEN[n], Math.min(g, 1))
        )
    ]);
  for (const z of zeichen)
    l.push([
      zName(z),
      (S, x, y) => (z === 'zufahrt' ? zufahrtMalen(S, [x + 18, y], 90, 12, 4.5) : S.bild(z, x + 9, y, 0.42))
    ]);
  if (hydranten) l.push(['Hydrant', (S, x, y) => S.kreis(x + 9, y, 3, HYDRANT, '#ffffff', 0.6)]);
  if (k.raster)
    l.push([
      `BORS-Raster ${k.raster >= 1000 ? k.raster / 1000 + ' km' : k.raster + ' m'}`,
      (S, x, y) =>
        S.flaeche(
          [
            [x + 3, y - 4],
            [x + 16, y - 4],
            [x + 16, y + 4],
            [x + 3, y + 4]
          ],
          null,
          RASTERFARBE,
          0.8
        )
    ]);
  return l;
}
/* id: Karte, o: {kopf, legende, raster, mitte, mpp}, w und h in Punkt auf dem Papier, px: Bildbreite.
   Ohne mitte und mpp zeigt das Bild den Ausschnitt der Karte. */
export async function kartenbild(id, o, w, h, px) {
  const q = zustand.karten.find(k => k.id === id);
  if (!q) return null;
  const k = { ...q, format: 'A4', raster: +o.raster || 0 },
    f = px / w,
    c = el('canvas', { width: Math.round(px), height: Math.round(h * f) }),
    x = c.getContext('2d'),
    S = canvasStift(x),
    g = groesse(k),
    oben = o.kopf ? KOPF : 0,
    ganz = blattSicht(q),
    sicht = unten => ({
      m: o.mitte || q.mitte,
      mpp: o.mpp || Math.max((ganz.w * ganz.mpp) / w, (ganz.h * ganz.mpp) / (h - oben - unten)),
      w,
      h: h - oben - unten
    }),
    schrift = (px, fett) => (x.font = `${fett ? 'bold ' : ''}${px}px ${SCHRIFT}`);
  // Legende auf Zeilen verteilen
  const zeilen = [];
  if (o.legende) {
    schrift(8);
    let b = Infinity;
    for (const [name, mal] of eintraege(k, sicht(0), g)) {
      const n = PROBE + x.measureText(name).width + 12;
      if (b + n > w) {
        zeilen.push([]);
        b = 0;
      }
      zeilen.at(-1).push([b, name, mal]);
      b += n;
    }
  }
  const unten = zeilen.length ? zeilen.length * ZEILE + 6 : 0,
    V = sicht(unten),
    schluessel = JSON.stringify([V, f, k.basis, k.namen, k.ebenen, k.gr]);
  if (grund?.schluessel !== schluessel) grund = { schluessel, bild: await hintergrund(k, V, f) };
  x.setTransform(f, 0, 0, f, 0, 0);
  x.fillStyle = '#fff';
  x.fillRect(0, 0, w, h);
  x.save();
  x.translate(0, oben);
  x.beginPath();
  x.rect(0, 0, V.w, V.h);
  x.clip();
  x.drawImage(grund.bild, 0, 0, V.w, V.h);
  zeichneInhalt(S, V, k, g);
  massbalken(S, V, 0.7);
  const quelle = [BASIS[k.basis].quelle, ...ebenenQuellen(k.ebenen)].join(', ');
  schrift(5.5);
  x.textAlign = 'left';
  x.textBaseline = 'alphabetic';
  x.fillStyle = '#ffffffd8';
  x.fillRect(0, V.h - 8, x.measureText(quelle).width + 6, 8);
  x.fillStyle = '#333';
  x.fillText(quelle, 3, V.h - 2.2);
  x.restore();
  const rahmen = (y, h) =>
    S.flaeche(
      [
        [0.4, y],
        [w - 0.4, y],
        [w - 0.4, y + h],
        [0.4, y + h]
      ],
      null,
      '#111111',
      0.8
    );
  const am = letzteAenderung(q);
  if (o.kopf) {
    const b = new Image();
    b.src = LOGO.png;
    await b.decode();
    const lb = Math.min(60, (22 * b.naturalWidth) / b.naturalHeight);
    x.drawImage(b, 5, 4, lb, (lb * b.naturalHeight) / b.naturalWidth);
    x.fillStyle = '#111';
    x.textAlign = 'right';
    schrift(8);
    x.fillText(orgName(), w - 6, 13);
    x.fillText(`1:${Math.round(V.mpp / (0.0254 / 72) / 100) * 100}${am ? ', Stand ' + datumCH(am) : ''}`, w - 6, 24);
    const rechts = w - 14 - Math.max(x.measureText(orgName()).width, 90);
    x.textAlign = 'left';
    schrift(11, true);
    x.fillText(q.titel || 'Waldbrandkarte', lb + 12, 13, rechts - lb - 12);
    schrift(9);
    x.fillText(q.name, lb + 12, 25, rechts - lb - 12);
    rahmen(0.4, oben - 0.4);
  }
  x.textBaseline = 'middle';
  zeilen.forEach((z, i) => {
    const y = h - unten + 3 + (i + 0.5) * ZEILE;
    for (const [a, name, mal] of z) {
      mal(S, a + 5, y);
      schrift(8);
      x.fillStyle = '#111';
      x.textAlign = 'left';
      x.fillText(name, a + 5 + PROBE, y + 0.5);
    }
  });
  rahmen(oben || 0.4, V.h - (oben ? 0 : 0.4));
  if (unten) rahmen(h - unten, unten - 0.4);
  return { bild: c, mitte: V.m, mpp: V.mpp, stand: kartenstand(id), feld: V.h / h };
}
// Ändert sich, sobald die Karte im Konzept anders aussehen würde
export function kartenstand(id) {
  const k = zustand.karten.find(k => k.id === id);
  return (
    k &&
    JSON.stringify([
      k.titel,
      k.name,
      k.basis,
      k.namen,
      k.ebenen,
      k.rasterText,
      k.rasterLage,
      k.aus,
      k.gr,
      zustand.einst.befahrbarkeit?.t,
      letzteAenderung(k)
    ])
  );
}
