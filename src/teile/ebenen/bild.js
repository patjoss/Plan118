/* Zusammensetzen */
import { el } from '#werkzeug';
import { ebGeoMalen } from './dateien.js';
import { ebEinpassen, ebWms, ebWmts } from './dienste.js';
import { EB } from './anschluss.js';
import { ebAktiv } from './grund.js';
import { ebZuschneiden } from '../ebenenquellen.js';
import { ohneParzellenMalen } from '../avhell.js';
import { avGrauMalen, avKarteMalen } from '../avkarte.js';
import { planGebaeudeMalen } from '../planobjekte.js';
import { unterirdischMalen } from '../vermessung.js';

const AV_MALEN = {
  avfarbig: avKarteMalen,
  avgrau: avGrauMalen,
  ohneparzellen: ohneParzellenMalen,
  unterirdisch: unterirdischMalen,
  mitplan: (x, g, P, m, s) => planGebaeudeMalen(x, P, s)
};
export const ebLager = new Map();
// Liefert {c,g,fehler:[Text]}. px = Breite des Bilds, s = Strichgrösse in Bildpunkten.
// hindernisse: was später darüber gezeichnet wird, davor weichen Strassennamen aus (kreise in avkarte.js)
export async function ebenenBild(ids, g, px, s = px / 1150, signal, hindernisse) {
  const l = ebAktiv(ids);
  if (!l.length) return null;
  const m = px / (g[2] - g[0]),
    W = Math.round(px),
    H = Math.round((g[3] - g[1]) * m),
    key = JSON.stringify([l.map(e => e.id), g.map(v => Math.round(v * 10)), W, s, hindernisse]);
  if (ebLager.has(key)) return ebLager.get(key);
  const P = ([e, n]) => [(e - g[0]) * m, (g[3] - n) * m],
    fehler = [],
    teile = await Promise.all(
      l.map(async d => {
        const c = el('canvas', { width: W, height: H }),
          x = c.getContext('2d');
        try {
          if (d.art === 'geojson' || d.art === 'wfs') await ebGeoMalen(d, x, g, P, s, signal);
          else if (d.art === 'av') await AV_MALEN[d.id](x, g, P, m, s, signal, hindernisse);
          else await (d.art === 'wms' ? ebWms : ebWmts)(d, x, g, m, P, signal);
          if (d.grenze) ebZuschneiden(x, d.grenze, P, m);
          return c;
        } catch (e) {
          if (e.name === 'AbortError') throw e;
          console.warn(d.name, e);
          fehler.push(`Kartenebene «${d.name}»: ${e.message}`);
          return null;
        }
      })
    );
  const c = el('canvas', { width: W, height: H }),
    x = c.getContext('2d');
  teile.forEach((t, i) => {
    if (t) {
      x.globalAlpha = l[i].deckkraft ?? 0.6;
      x.drawImage(t, 0, 0);
    }
  });
  const r = { c, g, ids: [...ids], fehler };
  if (!fehler.length) {
    ebLager.set(key, r);
    if (ebLager.size > 4) ebLager.delete(ebLager.keys().next().value);
  }
  return r;
}
// Für den Druck: lieber abbrechen, als eine Karte ohne die gewählte Ebene ausgeben
export async function ebenenDruck(ids, g, px, s, hindernisse) {
  const b = await ebenenBild(ids, g, px, s, undefined, hindernisse);
  if (b?.fehler.length)
    throw new Error(
      b.fehler.join(' ') +
        ' Bitte später nochmals versuchen oder die Ebene ausschalten und wenn nötig eine andere Karte wählen.'
    );
  return b;
}
// Quellenangaben auf Zeilen verteilen, die in die Breite passen
export function ebZeilen(x, teile, breite) {
  const r = [];
  let z = '';
  for (const t of teile) {
    const n = z ? z + ' | ' + t : t;
    if (z && x.measureText(n).width > breite) {
      r.push(z);
      z = t;
    } else z = n;
  }
  if (z) r.push(z);
  return r;
}
// In eine Zeichenfläche legen. P rechnet LV95 in deren Punkte um.
export function ebenenMalen(x, b, P) {
  if (b) ebEinpassen(x, b.c, 'EPSG:2056', b.g, P);
}
// Rahmen in LV95 um die Eckpunkte eines Kartenfelds
export const ebUm = (ecken, rand = 0) => {
  const X = ecken.map(p => p[0]),
    Y = ecken.map(p => p[1]);
  return [Math.min(...X) - rand, Math.min(...Y) - rand, Math.max(...X) + rand, Math.max(...Y) + rand];
};
/* Bildschirm: letztes Bild bleibt stehen, bis das neue da ist */
const EBS = { bild: null, key: '', timer: 0, abbruch: null, fehler: [], laedt: false };
export function ebenenSchirm(ids, g, px, s, neu, hindernisse) {
  if (!ebAktiv(ids).length) {
    if (EBS.key) {
      clearTimeout(EBS.timer);
      EBS.abbruch?.abort();
      Object.assign(EBS, { bild: null, key: '', fehler: [], laedt: false });
      ebStand();
    }
    return null;
  }
  const id = JSON.stringify(ids),
    key = id + g.map(v => Math.round(v * 2)).join() + Math.round(px) + JSON.stringify(hindernisse || 0);
  if (key !== EBS.key) {
    if (EBS.bild && JSON.stringify(EBS.bild.ids) !== id) EBS.bild = null;
    EBS.key = key;
    EBS.laedt = true;
    clearTimeout(EBS.timer);
    EBS.abbruch?.abort();
    const a = (EBS.abbruch = new AbortController());
    ebStand();
    EBS.timer = setTimeout(async () => {
      try {
        const b = await ebenenBild(ids, g, px, s, a.signal, hindernisse);
        if (EBS.key !== key) return;
        EBS.bild = b;
        EBS.fehler = b?.fehler || [];
        EBS.laedt = false;
        ebStand();
        neu();
      } catch (e) {
        if (e.name !== 'AbortError') {
          console.error(e);
          if (EBS.key === key) {
            EBS.fehler = [e.message];
            EBS.laedt = false;
            ebStand();
          }
        }
      }
    }, 250);
  }
  return EBS.bild;
}
export function ebStand() {
  for (const p of document.querySelectorAll('.eb-stand')) {
    p.textContent = EBS.laedt ? 'Ebenen werden geladen …' : EBS.fehler.join(' ');
    p.classList.toggle('eb-fehler', !!EBS.fehler.length && !EBS.laedt);
  }
}
export const ebNeu = () => {
  EBS.key = '';
  EBS.bild = null;
  ebLager.clear();
  EB.geaendert();
};
