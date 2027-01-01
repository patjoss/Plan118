/* Karte im Editor: ansehen, Punkte wählen, ziehen und setzen. Der Grund liegt auf einer Leinwand, alles Bewegliche darüber als SVG. */
import { ausschnitt, punktIn, rund, strecke, zurueckIn } from '../teile/kartenblatt.js';
import { schneidet } from './geo.js';
import {
  FARBE_ANTWORT,
  NR_GROESSE,
  auftragPunkte,
  blattSicht,
  schutzPunkte,
  vorschlagMarken,
  zeichenSvg,
  zeigerAlle
} from './blaetter.js';
import { eigenerPunkt } from './eigene.js';
import { mitgenommen } from './vorschlaege.js';
import { malen, namen, pfeile, sicher } from './karte.js';
import { neuerAuftrag, neuesSchutzgut, vorschlaegeVon } from './plan.js';
import { $, neueId } from './grund.js';
import { angefasst, gewaehlt, merke } from './stand.js';
import { waehle, zeigen } from './ansichten.js';
import { hintergrund } from './stufen.js';
import { zeichenAdresse } from './zeichen.js';
import { zustand } from './zustand.js';

export const V = { m: [0, 0], mpp: 4, w: 800, h: 600 };
export const imEdit = () => !!zustand.d && !$('v-edit').hidden;
const sichtbar = () => imEdit() && !$('mitte').hidden && V.w > 0;
export function groesseLesen() {
  const r = $('rahmen').getBoundingClientRect(),
    c = $('ebene'),
    f = devicePixelRatio || 1;
  V.w = r.width;
  V.h = r.height;
  c.width = Math.round(r.width * f);
  c.height = Math.round(r.height * f);
  $('punkte').setAttribute('viewBox', `0 0 ${Math.max(1, V.w)} ${Math.max(1, V.h)}`);
}
export function ganz() {
  const g = zustand.karte.g;
  V.m = [(g[0] + g[2]) / 2, (g[1] + g[3]) / 2];
  V.mpp = Math.max((g[2] - g[0]) / V.w, (g[3] - g[1]) / V.h);
  male();
}
export function hin(p, mpp = 0.6) {
  V.m = p.slice();
  V.mpp = Math.min(V.mpp, mpp);
  male();
}
let malNr = 0;
export function male() {
  malNr ||= requestAnimationFrame(() => {
    malNr = 0;
    zeichnen();
  });
}
let zug = null;
export const amZiehen = () => !!zug?.los;
function zeichnen() {
  if (!sichtbar() || !zustand.karte) return;
  const c = $('ebene'),
    x = c.getContext('2d'),
    f = c.width / V.w,
    { d, karte: k, reiter, wahl } = zustand;
  x.setTransform(f, 0, 0, f, 0, 0);
  x.fillStyle = '#fff';
  x.fillRect(0, 0, V.w, V.h);
  malen(x, k, V, { tiefe: hintergrund($('tiefe').value), routen: d.routen });
  const P = punktIn(V),
    B = ausschnitt(V, 100 * V.mpp),
    nah = l => l.filter(q => schneidet([...q.p, ...q.p], B)),
    klein = Math.max(0.62, Math.min(1, 1.6 / V.mpp)),
    eigen = (l, gr, lang) =>
      zeigerAlle(
        nah(l).map(q => ({ ...q, bild: { ...q.bild, id: q.id, an: wahl?.id === q.id } })),
        V,
        { l: lang * klein, r: gr * klein }
      );
  // Während des Schiebens ohne Namen: Das bleibt auch bei grossen Gemeinden flüssig
  let t = !d.fliesspfeile || (zug?.art === 'hand' && zug.los) ? '' : pfeile(k, V, V.mpp > 2 ? 0.6 : 1);
  if (!(zug?.art === 'hand' && zug.los)) {
    const belegt = [];
    t += namen(k.baeche, V, { gr: 14, farbe: '#123a55', hoch: 7, belegt });
    if (V.mpp < 1.1) t += namen(k.strassen, V, { gr: 12, belegt });
  }
  if (reiter === 'vorschlaege') t += vorschlagPunkte(nah(sichtbareVorschlaege()), P);
  else if (reiter === 'schutz') t += eigen(schutzPunkte(d), 21, 62);
  else t += eigen(auftragPunkte(d), NR_GROESSE * 0.85, 74);
  const w = gewaehlt();
  if (wahl?.art === 'auftrag' && w) t += zeichenSvg(P, w, zeichenAdresse);
  if (w?.p && wahl.art !== 'vorschlag') {
    const [a, b] = P(w.p);
    t += `<circle cx="${a}" cy="${b}" r="7" data-griff="ort" class="griff"/>`;
  }
  if (reiter === 'karte') {
    const S = blattSicht(d),
      g = ausschnitt(S),
      [a, b] = P([g[0], g[3]]);
    t += `<rect x="${a}" y="${b}" width="${(S.w * S.mpp) / V.mpp}" height="${(S.h * S.mpp) / V.mpp}" class="blatt"/><text x="${a + 4}" y="${b - 6}" font-size="13" class="hof">Blatt ${sicher(d.blatt.format)}, 1:${sicher(d.blatt.mst)}</text>`;
  }
  $('punkte').innerHTML = t;
}
export const sichtbareVorschlaege = () => {
  const f = $('vfilter')?.value || '';
  return vorschlaegeVon(zustand.d, zustand.karte).filter(v => !f || v.art === f);
};
function vorschlagPunkte(l, P) {
  // Am Bildschirm zählt die Nummer der Liste links
  const alle = new Map(vorschlaegeVon(zustand.d, zustand.karte).map((v, i) => [v.id, i + 1])),
    dabei = new Set(mitgenommen());
  return vorschlagMarken(l, P, {
    nr: v => alle.get(v.id),
    farbe: v => FARBE_ANTWORT[zustand.d.antworten[v.id] || ''],
    an: v => zustand.wahl?.id === v.id || dabei.has(v.id)
  });
}

/* ---------- Setzen ---------- */
const HILFE = {
  schutz: 'Klick auf die Karte setzt das Schutzgut',
  auftrag: 'Klick auf die Karte setzt den Auftrag',
  posten: 'Klick auf die Karte setzt den Posten',
  zeichen: 'Klick auf die Karte setzt das Zeichen',
  eigen: 'Klick auf die Stelle, die ihr aus Erfahrung kennt',
  route: 'Klick auf eine Strasse nimmt sie in die Notfallroute auf oder wieder heraus',
  blatt: 'Ziehen verschiebt das Blatt'
};
export function setzen(s) {
  zustand.setzen = s;
  $('hinweis').textContent = s
    ? HILFE[s.was] + '. Mit Esc beenden.'
    : 'Ziehen verschiebt die Karte, das Mausrad zoomt. Nummern lassen sich ziehen.';
  $('rahmen').classList.toggle('setzt', !!s);
}
function gesetzt(p) {
  const s = zustand.setzen,
    d = zustand.d;
  if (s.was === 'route') {
    let best = null,
      weit = 14 * V.mpp;
    for (const r of zustand.karte.strassen)
      for (let i = 1; i < r.l.length; i++) {
        const [a, b] = [r.l[i - 1], r.l[i]],
          n = strecke(a, b) || 1,
          t = Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / (n * n))),
          e = strecke(p, [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
        if (e < weit) [weit, best] = [e, r.name];
      }
    if (!best) return;
    merke();
    d.routen = d.routen.includes(best) ? d.routen.filter(n => n !== best) : [...d.routen, best];
    return zeigen();
  }
  if (s.was === 'blatt') return;
  merke();
  if (s.was === 'eigen') {
    const v = eigenerPunkt(p);
    d.eigene = [...(d.eigene || []), v];
    setzen(null);
    if ($('vfilter')) $('vfilter').value = '';
    return waehle('vorschlag', v.id, { hinsehen: false, schreiben: true });
  }
  if (s.was === 'schutz') {
    const n = neuesSchutzgut({ p, t: zustand.karte.tiefeAn(p), w: undefined });
    d.schutz.push(n);
    setzen(null);
    return waehle('schutz', n.id, { hinsehen: false, schreiben: true });
  }
  if (s.was === 'auftrag') {
    // Ein bestehender Auftrag ohne Ort bekommt ihn, sonst entsteht ein neuer
    const a = s.id && d.auftraege.find(x => x.id === s.id);
    if (a) a.p = p;
    else d.auftraege.push(neuerAuftrag({ p, w: undefined }));
    setzen(null);
    return waehle('auftrag', (a || d.auftraege.at(-1)).id, { hinsehen: false, schreiben: !a });
  }
  const a = gewaehlt();
  if (!a) return setzen(null);
  if (s.was === 'posten') a.posten.push({ id: neueId(), p, text: '', foto: '' });
  else a.zeichen.push({ id: neueId(), sym: s.sym, p });
  setzen(null);
  zeigen();
}

/* ---------- Maus ---------- */
const maus = e => {
  const r = $('rahmen').getBoundingClientRect();
  return [e.clientX - r.left, e.clientY - r.top];
};
export function unten(e) {
  const q = maus(e),
    id = e.target.closest?.('[data-id]')?.dataset.id;
  $('punkte').setPointerCapture(e.pointerId);
  zug = { art: 'hand', q, m: V.m.slice(), klick: !e.button };
  if (e.button) return;
  if (zustand.setzen?.was === 'blatt') {
    zug = { art: 'blatt', q, m: blattSicht(zustand.d).m.slice() };
    return;
  }
  if (zustand.setzen) return;
  if (e.target.dataset?.griff) zug = { art: 'ort', q };
  else if (id) zug = { art: 'punkt', q, id };
}
const teil = id => {
  const a = zustand.wahl?.art === 'auftrag' && gewaehlt();
  return a && [...a.zeichen, ...a.posten].find(x => x.id === id);
};
export function bewegen(e) {
  if (!zug) return;
  const q = maus(e),
    z = zug,
    p = rund(zurueckIn(V)(q));
  if (!z.los) {
    if (strecke(q, z.q) < 4 || (z.art === 'punkt' && zustand.reiter === 'vorschlaege')) return;
    z.los = true;
    if (z.art !== 'hand') merke();
  }
  if (z.art === 'hand') V.m = [z.m[0] - (q[0] - z.q[0]) * V.mpp, z.m[1] + (q[1] - z.q[1]) * V.mpp];
  else if (z.art === 'blatt')
    zustand.d.blatt.m = rund([z.m[0] + (q[0] - z.q[0]) * V.mpp, z.m[1] - (q[1] - z.q[1]) * V.mpp]);
  else if (z.art === 'ort') gewaehlt().p = p;
  else {
    const t = teil(z.id);
    if (t) t.p = p;
    else {
      // Die Nummer dreht sich um ihren Ort
      const x = [...zustand.d.auftraege, ...zustand.d.schutz].find(x => x.id === z.id);
      if (!x) return;
      const [a, b] = punktIn(V)(x.p);
      x.w = Math.round((Math.atan2(b - q[1], q[0] - a) * 180) / Math.PI);
    }
  }
  male();
}
export function oben() {
  const z = zug;
  zug = null;
  if (!z) return;
  male();
  if (z.los) {
    if (z.art === 'ort' && zustand.wahl.art === 'schutz') {
      const s = gewaehlt();
      s.t = zustand.karte.tiefeAn(s.p);
      zeigen();
    }
    if (z.art !== 'hand') angefasst();
    return;
  }
  if (z.art === 'punkt') {
    if (teil(z.id)) return;
    return waehle({ vorschlaege: 'vorschlag', schutz: 'schutz' }[zustand.reiter] || 'auftrag', z.id, {
      hinsehen: false
    });
  }
  if (!z.klick) return;
  if (zustand.setzen) return gesetzt(rund(zurueckIn(V)(z.q)));
  if (z.art === 'hand' && zustand.wahl) waehle(null);
}
export const abbrechen = () => (zug = null);
export function zoomen(f, q = [V.w / 2, V.h / 2]) {
  const p = zurueckIn(V)(q);
  V.mpp = Math.max(0.1, Math.min(12, V.mpp * f));
  const n = zurueckIn(V)(q);
  V.m = [V.m[0] + p[0] - n[0], V.m[1] + p[1] - n[1]];
  male();
}
export const rad = e => {
  e.preventDefault();
  zoomen(Math.exp(Math.max(-100, Math.min(100, e.deltaY)) * 0.0025), maus(e));
};
