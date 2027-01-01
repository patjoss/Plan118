/* ---------- Spalte links auf dem Blatt: Plankopf, Funk, Stellen und Legende. Bildschirm und PDF zeigen dasselbe. ---------- */
import { sicher } from '../gemeinsam/druckblatt.js';
import { BORSQUELLE, borsStufe } from '../teile/borsraster.js';
import { ebenenQuellen } from '../teile/ebenen/grund.js';
import { fpNr } from '../teile/organisation.js';
import { PMM, nordpfeil, plankopf } from '../teile/plankopf.js';
import { Spalte } from '../teile/spalte.js';
import { nummernFarbe } from './elemente.js';
import { ab, aufBlatt, aufsBlatt, dicht, imAltenFeld, masstab, sicht } from './geometrie.js';
import { $, datumCH, ichBin } from './grund.js';
import { BASIS, basisVon } from './grundkarten.js';
import { legende, legendenBild } from './legende.js';
import { sichtbar } from './abschnitte.js';
import { faellig, hydranten, pruefenBis } from './planliste.js';
import { stellen } from './stellen.js';
import { zustand } from './zustand.js';

const spalte = Spalte(),
  B = 420 * PMM,
  H = 297 * PMM,
  PX = 72 / 25.4 / PMM; // Punkte des Plans pro Punkt der Spalte
export const spalteCss = spalte.css;

const mst = k => {
  const m = masstab(k);
  return Math.round(m / 10) * 10;
};
function kopf(b) {
  const p = zustand.doc,
    bis = pruefenBis(p);
  return plankopf({
    ort: 'Feuerwehrplan ' + fpNr(p.nr).slice(3),
    gross: sicher(p.name),
    art: sicher(b.titel),
    unter: [[p.strasse, p.ort].filter(Boolean).join(', ')],
    marke: p.freigabe
      ? `<div class="frei">Freigegeben am ${datumCH(p.freigabe.datum)} von ${sicher(p.freigabe.von)}</div>`
      : '<div><span class="pille">Entwurf, nicht freigegeben</span></div>',
    nord: nordpfeil,
    mst: mst(b.karte),
    spalten: [
      ['Blatt', `${p.blaetter.indexOf(b) + 1} von ${p.blaetter.length}`],
      ['Stand', datumCH(p.datum)],
      ['Gez.', p.gezeichnet || ichBin() || '–'],
      ['Prüfen bis', `${String(bis.getMonth() + 1).padStart(2, '0')}.${bis.getFullYear()}`, faellig(p) ? 'faellig' : '']
    ]
  });
}
const karte = (titel, inhalt) => (inhalt ? `<div class="karte fach"><h3>${titel}</h3>${inhalt}</div>` : '');
// Auf einem Abschnittsblatt sind die eigenen Kanäle schwarz hervorgehoben
function funk(b) {
  const l = zustand.doc.funk.filter(z => z.name && z.kanal),
    eigen = z => b.abschnitte?.some(i => zustand.doc.abschnitte.find(a => a.id === i)?.funk === z.id);
  return (
    l.length &&
    `<div class="funk">${l.map(z => `<div${eigen(z) ? ' class="eigen"' : ''}><span>${sicher(z.name)}</span><b>Kanal ${sicher(z.kanal)}</b></div>`).join('')}</div>`
  );
}
function liste(b) {
  const l = stellen(b);
  return (
    l.length &&
    `<div class="stellen">${l
      .map(({ e, nr, ausserhalb }) => {
        const [farbe, schrift] = nummernFarbe(e),
          [erste, ...rest] = (e.text || '').split('\n');
        if (ausserhalb) rest.push('ausserhalb der Karte');
        return `<div><span class="nr" style="background:${farbe};color:${schrift}">${nr}</span><span><b>${sicher(erste)}</b>${rest.map(sicher).join('<br>')}</span></div>`;
      })
      .join('')}</div>`
  );
}
function zeichen(b) {
  const l = legende(b);
  return (
    l.length &&
    `<div class="zeichen">${l.map(q => `<div><img src="${legendenBild(q.e)}" alt="">${sicher(q.name)}</div>`).join('')}</div>`
  );
}
function quelle(b) {
  const k = b.karte,
    da = new Set(b.hydranten ? hydranten.filter(h => aufBlatt(h.p, k)).map(h => h.q) : []),
    q = [BASIS[basisVon(k)].quelle];
  if (da.size) q.push('Hydranten: ' + [...da].map(h => `${h.name} ${datumCH(h.stand)}`).join(', '));
  if (borsStufe(b)) q.push(BORSQUELLE);
  return [...q, ...ebenenQuellen(b.ebenen)].map(sicher).join(' | ');
}
const alles = (b, eng = '') =>
  `<div class="spalte${eng}">${kopf(b)}${karte('Funk', funk(b))}${karte('Stellen', liste(b))}${karte('Legende', zeichen(b))}</div><div class="quelle">${quelle(b)}</div>`;

export async function spalteBereit() {
  await spalte.vorbereiten($('spalte'), zustand.einst.org);
  gezeigt = '';
}
const gemessen = b => spalte.messen(eng => alles(b, eng), B, H, H - 56);
export async function spalteHtml(b) {
  if (!spalte.bereit) await spalteBereit();
  return gemessen(b);
}

let gezeigt = '',
  zuletzt = null;
// Bei jedem Zeichnen: Inhalt nur neu setzen, wenn er sich geändert hat
export function spalteZeigen() {
  const wirt = $('spalte');
  if (!spalte.bereit) return;
  const b = zustand.blatt,
    roh = alles(b),
    f = zustand.S * PX;
  if (roh !== gezeigt) {
    gezeigt = roh;
    zuletzt = { ...gemessen(b), blatt: b.id };
    spalte.zeigen(zuletzt.html, B, H);
  }
  wirt.style.transform = `translate(${zustand.VX}px,${zustand.VY}px) scale(${f})`;
  // Liegt das Gewählte unter der Spalte, wird sie durchsichtig, damit man es wegziehen kann
  wirt.classList.toggle(
    'zart',
    (!!zustand.zug && zustand.zug.art !== 'ansicht') ||
      !!zustand.setzen ||
      !zustand.gesperrt ||
      zustand.gewaehlt.some(e => verdeckt(e, b))
  );
}
/* Was unter der Spalte liegt oder neben dem Blatt, sieht auf dem Ausdruck niemand */
const unter = ([x, y], h) => x > 28 * PX - 4 && x < (28 + 490) * PX + 4 && y < (28 + h) * PX + 4 && y > 0;
export function verdeckt(e, b, h = zuletzt?.blatt === b.id ? zuletzt.hoehe : H) {
  const s = sicht(e, b),
    k = b.karte;
  return (e.pts ? dicht(s) : [[s.lon, s.lat]]).some(p => unter(ab(p, k), h));
}
// Was schon vor dem neuen Plankopf neben dem Blatt lag, ist Absicht und zählt nicht.
export const verdeckte = b => {
  const h = spalte.bereit ? gemessen(b).hoehe : H;
  return zustand.doc.elemente.filter(
    e =>
      sichtbar(e, b) === 1 &&
      (e.pts ? dicht(e) : [[sicht(e, b).lon, sicht(e, b).lat]])
        .map(p => ab(p, b.karte))
        .some(p => imAltenFeld(p) && (unter(p, h) || (!e.pts && !aufsBlatt(p))))
  );
};
