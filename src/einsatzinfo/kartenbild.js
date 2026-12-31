/* Fertiges Kartenbild für Mail, PDF und Online: voreingestellt ruhig grau ohne Parzellennummern, darauf die Formen */
import { ebenenDruck } from '../teile/ebenen/bild.js';
import { BASIS as ALLE } from '../teile/grundkarten.js';
import { ausschnitt, hintergrundBild } from '../teile/kartenblatt.js';
import { imKanton } from '../teile/vermessung.js';
import { el } from './grund.js';
import { feldVon, formenMalen, hindernisse } from './zeichnen.js';

export const BASIS = {
  av: { name: 'AV hell', style: ALLE.hell.style, quelle: '© Kanton Zürich, swisstopo' },
  // Bis die Vermessung da ist und für sehr weite Ausschnitte liegt die helle Basiskarte darunter
  avf: { ...ALLE.avf, style: ALLE.hell.style },
  hell: ALLE.hell,
  basemap: ALLE.basemap,
  luft: ALLE.luft
};
export const quelle = (d, V) =>
  d.basis !== 'av' ? BASIS[d.basis].quelle : imKanton(ausschnitt(V)) ? '© Kanton Zürich, swisstopo' : '© swisstopo';
// Quadratmeter. Darüber dauert das Laden aller Häuser zu lange, dann bleibt die helle Basiskarte.
const FARBIG_BIS = 2e6;
// Was die Vermessung über die Grundkarte legt. Die farbige deckt auch jenseits der Kantonsgrenze.
export const vermessung = (basis, V) =>
  basis === 'av' && imKanton(ausschnitt(V))
    ? ['fest:ohneparzellen']
    : basis === 'avf' && V.w * V.h * V.mpp ** 2 < FARBIG_BIS
      ? ['fest:avfarbig']
      : null;
// Alles heller als hellgrau wird weiss, der Rest gleichmässig grau. So tritt die Karte hinter die Sperrung zurück.
function beruhigen(c) {
  const x = c.getContext('2d'),
    d = x.getImageData(0, 0, c.width, c.height),
    p = d.data;
  for (let i = 0; i < p.length; i += 4) {
    const v = p[i] * 0.299 + p[i + 1] * 0.587 + p[i + 2] * 0.114;
    p[i] = p[i + 1] = p[i + 2] = v >= 222 ? 255 : 120 + (v * 122) / 222;
  }
  x.putImageData(d, 0, 0);
}
function leinwand(V, f) {
  const c = el('canvas', { width: Math.round(V.w * f), height: Math.round(V.h * f) }),
    x = c.getContext('2d');
  x.fillStyle = '#fff';
  x.fillRect(0, 0, c.width, c.height);
  return c;
}
// Jenseits der Kantonsgrenze ist das Bild des Kantons durchsichtig. Dort kommt die Karte des Bundes darunter.
function durchsichtig(c) {
  const k = el('canvas', { width: 64, height: 64 }),
    x = k.getContext('2d');
  x.drawImage(c, 0, 0, 64, 64);
  return x.getImageData(0, 0, 64, 64).data.some((v, i) => i % 4 === 3 && v < 250);
}
let lager = { key: '', c: null };
async function grund(basis, V, f, formen) {
  const h = hindernisse(formen),
    key = JSON.stringify([basis, V, f, h]);
  if (lager.key === key) return lager.c;
  const ebenen = vermessung(basis, V),
    oben = ebenen && (await ebenenDruck(ebenen, ausschnitt(V), V.w * f, f, h)).c;
  let c;
  if (oben && !durchsichtig(oben)) c = leinwand(V, f);
  else c = await hintergrundBild(BASIS[basis].style, V, f);
  if (oben) c.getContext('2d').drawImage(oben, 0, 0, c.width, c.height);
  if (basis === 'av') beruhigen(c);
  lager = { key, c };
  return c;
}
// f = Bildpunkte pro Punkt: 2 fürs Mail, 4 fürs PDF
export async function kartenbildInfo(d, f = 2) {
  const V = feldVon(d);
  if (!V) throw new Error('Bitte zuerst auf der Karte einzeichnen, was gesperrt ist.');
  const g = await grund(d.basis, V, f, d.formen),
    c = el('canvas', { width: g.width, height: g.height }),
    x = c.getContext('2d');
  x.drawImage(g, 0, 0);
  x.scale(f, f);
  formenMalen(x, V, d.formen, 1);
  return c;
}
