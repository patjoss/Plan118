/* ---------- Bildschirm zeichnen ---------- */
import { $ } from '../grund.js';
import { meterPx } from '../grundkarten.js';
import { beiwerk, hausnrOrte, hausnrZeichnen, mitHausnr, zeichneSymbol } from '../kartenbild.js';
import { ebAuf, ebBlatt } from '../kartenebenen.js';
import { Z } from '../../teile/signaturen.js';
import { BW, FB, FH, ab, aufSchirm } from './ansicht.js';
import { griffe, zKasten } from './auswahl.js';
import { vorlage } from './einsetzen.js';
import { hausnrListe, hydText } from './karte.js';
import { werkzeugleiste } from './leiste.js';
import { zustand } from '../zustand.js';
import { ebenenMalen, ebenenSchirm } from '../../teile/ebenen/bild.js';
import { mitBasis } from '../../teile/ebenen/grund.js';
import { gewaesserMalen } from '../../teile/gewaesser.js';
import { objektMalen } from '../../teile/vermessung.js';

let malt = 0;
export function male() {
  if (malt) return;
  malt = requestAnimationFrame(() => {
    malt = 0;
    if (!zustand.doc || !zustand.karte || $('v-edit').hidden) return;
    const k = zustand.doc.karte,
      ppm = meterPx(k),
      c = $('ebene'),
      x = c.getContext('2d'),
      f = c.width / FB;
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.clearRect(0, 0, c.width, c.height);
    x.setTransform(f * zustand.S, 0, 0, f * zustand.S, zustand.VX * f, zustand.VY * f);
    const an = (p, g) => {
        x.save();
        x.translate(p[0], p[1]);
        g();
        x.restore();
      },
      drin = p => {
        const [a, b] = aufSchirm(p);
        return a > -60 && b > -60 && a < FB + 60 && b < FH + 60;
      },
      ring = (r, farbe) => Z.kreis(x, 0, 0, r, null, farbe, 3);
    ebenenMalen(x, ebenenSchirm(mitBasis(k, k.ebenen), ebBlatt(k, zustand.BH), 1800, 1800 / BW, male), ebAuf(k));
    for (const g of k.gewaesser || []) gewaesserMalen(x, g.linien, ebAuf(k), 7);
    objektMalen(x, k.gebaeude, ebAuf(k));
    if (mitHausnr(k))
      for (const h of hausnrOrte(hausnrListe, k, ll => {
        const [a, b] = ab(ll, k);
        return { x: a, y: b };
      })) {
        const p = ab(h.ll, k);
        if (drin(p)) an([p[0] + h.ab[0], p[1] + h.ab[1]], () => hausnrZeichnen(x, h, k.zoom));
      }
    // Farbige Ringe zeigen die Herkunft der Hydranten, nur am Bildschirm
    if (k.hydranten)
      for (const h of zustand.hydranten) {
        const p = ab(h, k);
        if (drin(p))
          an(p, () => {
            zeichneSymbol(x, { typ: 'hydrant' }, ppm);
            if (zustand.hydrHerkunft.get(h).art === 'datei') ring(11, '#e08a00');
          });
      }
    for (const s of k.symbole)
      if (zustand.schreibt?.s !== s)
        an(ab([s.lon, s.lat], k), () => {
          zeichneSymbol(x, s, ppm);
          if (s.typ === 'hydrant') ring(11 * (s.gr || 1), '#1f8a3b');
        });
    beiwerk(x, k, zustand.BH, hydText);
    // Ausserhalb des Ausschnitts abgedunkelt: Das wird nicht gedruckt
    x.save();
    x.beginPath();
    x.rect(-zustand.VX / zustand.S - 2, -zustand.VY / zustand.S - 2, FB / zustand.S + 4, FH / zustand.S + 4);
    x.rect(0, 0, BW, zustand.BH);
    x.fillStyle = '#d9d9d5cc';
    x.fill('evenodd');
    x.strokeStyle = '#111';
    x.lineWidth = 1 / zustand.S;
    x.strokeRect(0, 0, BW, zustand.BH);
    x.restore();
    if (zustand.gesperrt) {
      if (zustand.ueber && !zustand.zug && !zustand.setzen && !zustand.gew.includes(zustand.ueber))
        umrande(x, zustand.ueber, 1.2, '#2f6fd099');
      for (const s of zustand.gew) umrande(x, s, 1.8, '#2f6fd0');
      if (zustand.einz && !zustand.schreibt) zeichneGriffe(x);
    }
    if (zustand.geist && zustand.setzen) {
      x.globalAlpha = 0.6;
      an(zustand.geist, () => zeichneSymbol(x, vorlage(zustand.setzen.typ, 0, 0), ppm));
      x.globalAlpha = 1;
    }
    x.lineWidth = 1 / zustand.S;
    x.strokeStyle = '#e0007a';
    for (const [a, b] of zustand.hilfslinien) {
      x.beginPath();
      x.moveTo(...a);
      x.lineTo(...b);
      x.stroke();
    }
    if (zustand.zug?.art === 'rahmen' && zustand.zug.bis) {
      const [a, b] = [zustand.zug.von, zustand.zug.bis];
      x.fillStyle = '#2f6fd022';
      x.strokeStyle = '#2f6fd0';
      x.fillRect(a[0], a[1], b[0] - a[0], b[1] - a[1]);
      x.strokeRect(a[0], a[1], b[0] - a[0], b[1] - a[1]);
    }
    if (zustand.zug?.text) schild(x, zustand.zug.text, zustand.zug.maus);
    werkzeugleiste();
  });
}
function schild(x, t, p) {
  const h = 20 / zustand.S,
    px = 12.5 / zustand.S;
  x.font = `bold ${px}px Arial`;
  const w = x.measureText(t).width + 12 / zustand.S,
    X = p[0] + 14 / zustand.S,
    Y = p[1] + 16 / zustand.S;
  x.fillStyle = '#111';
  x.fillRect(X, Y, w, h);
  x.fillStyle = '#fff';
  x.textAlign = 'left';
  x.textBaseline = 'middle';
  x.fillText(t, X + 6 / zustand.S, Y + h / 2);
}
function umrande(x, s, lw, farbe) {
  const b = zKasten(s);
  x.save();
  x.strokeStyle = farbe;
  x.lineWidth = lw / zustand.S;
  x.translate(b.X, b.Y);
  x.rotate(b.rot);
  x.strokeRect(-b.w / 2 - 3 / zustand.S, -b.h / 2 - 3 / zustand.S, b.w + 6 / zustand.S, b.h + 6 / zustand.S);
  x.restore();
}
function zeichneGriffe(x) {
  for (const g of griffe(zustand.einz)) {
    if (g.art === 'ecke') {
      const a = 7 / zustand.S;
      x.fillStyle = '#fff';
      x.strokeStyle = '#2f6fd0';
      x.lineWidth = 1.6 / zustand.S;
      x.fillRect(g.p[0] - a / 2, g.p[1] - a / 2, a, a);
      x.strokeRect(g.p[0] - a / 2, g.p[1] - a / 2, a, a);
    } else Z.kreis(x, ...g.p, 5.5 / zustand.S, '#2f6fd0', '#2f6fd0', 1.8 / zustand.S);
  }
}
