/* ---------- Karteneditor ---------- */
import { mitParzellen } from '../../teile/ebenen/grund.js';
import { $, el, frage, klon, lauf } from '../grund.js';
import { keGroesse, keMm, keSeite, keSicht } from './ansicht.js';
import { keMerke, textFertig } from './befehle.js';
import { bgPasst, ebListe, grundkarte, malElement, malKarte } from './bild.js';
import { keFeld } from './felder.js';
import { ausschnittModus, leisteBauen } from './leiste.js';
import { menuZu } from './menu.js';
import { paletteBauen } from './palette.js';
import { keGriffe, keRahmen, umriss, vereint } from './rahmen.js';
import { tastaturVerbinden } from './tastatur.js';
import { zeigerVerbinden } from './zeiger.js';

// gew: ausgewählte Zeichen, geist: Vorschau unter der Maus, weiter: mehrere nacheinander setzen
const LEER = {
  gew: [],
  werkzeug: null,
  weiter: false,
  geist: null,
  hand: false,
  raum: false,
  ausschnitt: false, // Ziehen und Mausrad ändern, was gedruckt wird
  ansicht: null,
  zug: null,
  anzeige: null,
  hilfslinien: [],
  zurueck: [],
  vor: []
};
export const KE = { k: null, v: 0.6, mm: 160, karte: 0, abbruch: null, fertig: null, ...LEER };
export function karteBearbeiten(k, v, titel, mm = 160) {
  return new Promise(r => {
    Object.assign(KE, structuredClone(LEER), { k: klon(k), v, mm, karte: KE.karte + 1, fertig: r });
    $('ke-ausschnitt').hidden = !!k.eigen;
    $('ke-modus').hidden = true;
    $('ke-titel').textContent = titel;
    $('ke-suche').hidden = !!k.eigen;
    $('ke-hinweis').textContent = '';
    $('d-karte').showModal();
    keGroesse();
    paletteBauen();
    keFeld();
    $('ke-c').focus({ preventScroll: true });
    if (!bgPasst(KE.k, v)) keHolen();
    else keMal();
  });
}
export function keMal() {
  if (!KE.k) return;
  const c = $('ke-c'),
    x = c.getContext('2d'),
    d = devicePixelRatio;
  const s = keSeite(),
    mm = keMm();
  x.fillStyle = getComputedStyle(c).backgroundColor;
  x.fillRect(0, 0, c.width, c.height);
  // Was neben der Karte liegt, wird nicht gedruckt und ist darum blass
  x.globalAlpha = 0.35;
  for (const e of KE.k.el) if (e.art !== 'gewaesser') malElement(x, e, keSicht(), mm);
  x.globalAlpha = 1;
  x.save();
  x.shadowColor = '#0006';
  x.shadowBlur = 14 * d;
  x.shadowOffsetY = 3 * d;
  x.fillStyle = '#fff';
  x.fillRect(s.x, s.y, s.w, s.h);
  x.restore();
  x.save();
  x.beginPath();
  x.rect(s.x, s.y, s.w, s.h);
  x.clip();
  x.translate(s.x, s.y);
  malKarte(x, KE.k, s.w, s.h, mm);
  x.restore();
  if (KE.ausschnitt) {
    x.strokeStyle = BLAU;
    x.lineWidth = 3 * d;
    x.strokeRect(s.x, s.y, s.w, s.h);
  }
  if (KE.geist) {
    x.globalAlpha = 0.55;
    malElement(x, KE.geist, keSicht(), mm);
    x.globalAlpha = 1;
  }
  malAuswahl(x, d);
  x.lineWidth = d;
  if (KE.hilfslinien.length) {
    x.strokeStyle = '#e0007a';
    x.beginPath();
    for (const [a, b] of KE.hilfslinien) {
      x.moveTo(...a);
      x.lineTo(...b);
    }
    x.stroke();
  }
  const z = KE.zug;
  if (z?.art === 'rahmen' && z.bis) {
    const r = [z.von[0], z.von[1], z.bis[0] - z.von[0], z.bis[1] - z.von[1]];
    x.fillStyle = '#2f6fd022';
    x.strokeStyle = BLAU;
    x.fillRect(...r);
    x.strokeRect(...r);
  }
  if (KE.anzeige) {
    const { p, text } = KE.anzeige;
    x.font = `bold ${14 * d}px EK`;
    x.textAlign = 'left';
    x.textBaseline = 'middle';
    const w = x.measureText(text).width + 14 * d,
      X = Math.min(p[0] + 14 * d, c.width - w),
      Y = Math.max(p[1] - 14 * d, 13 * d);
    x.fillStyle = '#111';
    x.fillRect(X, Y - 12 * d, w, 24 * d);
    x.fillStyle = '#fff';
    x.fillText(text, X + 7 * d, Y);
  }
}
const BLAU = '#2f6fd0';
function malAuswahl(x, d) {
  const l = keWahlen().filter(e => e.art !== 'gewaesser');
  if (!l.length) return;
  x.strokeStyle = BLAU;
  x.lineWidth = 1.5 * d;
  const rahmen = (h, r) => x.strokeRect(h.l - r, h.o - r, h.r - h.l + 2 * r, h.u - h.o + 2 * r),
    alle = l.map(e => keRahmen(e));
  if (l.length > 1) for (const h of alle) rahmen(h, 2 * d);
  x.setLineDash([5 * d, 4 * d]);
  if (l.length > 1) rahmen(vereint(alle), 5 * d);
  else if (l[0].art !== 'strich') {
    x.beginPath();
    for (const p of umriss(l[0], 5 * d)) x.lineTo(...p);
    x.closePath();
    x.stroke();
  }
  x.setLineDash([]);
  for (const g of keGriffe()) {
    const [X, Y] = g.p;
    x.beginPath();
    if (g.art === 'gr') x.rect(X - 5 * d, Y - 5 * d, 10 * d, 10 * d);
    else x.arc(X, Y, (g.art === 'knick' ? 4 : 6) * d, 0, 7);
    x.fillStyle = g.art === 'dreh' ? BLAU : '#fff';
    x.globalAlpha = g.art === 'knick' ? 0.75 : 1;
    x.fill();
    x.stroke();
    x.globalAlpha = 1;
  }
}
let bald = 0;
export function keMalBald() {
  bald ||= requestAnimationFrame(() => {
    bald = 0;
    keMal();
  });
}
export const keWahlen = () => KE.k?.el.filter(e => KE.gew.includes(e.id)) || [];
export const keWahl = () => (KE.gew.length === 1 ? keWahlen()[0] : undefined);
export function keHinweis(t) {
  if (KE.k) $('ke-hinweis').textContent = t;
}
export function keNeu() {
  keFeld();
  keMal();
}
let keTimer;
export const keNachladen = () => {
  if (KE.k.eigen) return;
  clearTimeout(keTimer);
  keTimer = setTimeout(keHolen, 350);
};
export async function keHolen() {
  const k = KE.k;
  if (!k || k.eigen || bgPasst(k, KE.v)) return;
  KE.abbruch?.abort();
  const a = (KE.abbruch = new AbortController());
  $('ke-hinweis').textContent = 'Karte wird geladen …';
  try {
    const bg = await grundkarte(k, KE.v, a.signal);
    if (
      KE.k &&
      bg.e === KE.k.e &&
      bg.b === KE.k.b &&
      bg.n === KE.k.n &&
      bg.basis === KE.k.basis &&
      bg.parzellen === mitParzellen(KE.k) &&
      ebListe(bg) === ebListe(KE.k)
    ) {
      KE.k.bg = bg;
      $('ke-hinweis').textContent = '';
      keMal();
    }
  } catch (e) {
    if (e.name !== 'AbortError') $('ke-hinweis').textContent = e.message;
  }
}
export function keStart() {
  leisteBauen();
  zeigerVerbinden();
  tastaturVerbinden();
  $('d-karte').addEventListener('cancel', ev => {
    ev.preventDefault();
    lauf(keAbbruch)();
  });
  $('ke-weg').onclick = lauf(keAbbruch);
  $('ke-ok').onclick = lauf(async () => {
    clearTimeout(keTimer);
    if (!bgPasst(KE.k, KE.v)) {
      $('ke-ok').disabled = true;
      try {
        await keHolen();
      } finally {
        $('ke-ok').disabled = false;
      }
      if (!bgPasst(KE.k, KE.v) && !KE.k.bg) throw new Error('Ohne Hintergrund lässt sich die Karte nicht übernehmen.');
    }
    textFertig();
    const k = KE.k;
    keZu();
    KE.fertig(k);
  });
  $('ke-suche').addEventListener(
    'submit',
    lauf(async ev => {
      ev.preventDefault();
      const t = $('ke-ort').value.trim();
      if (!t) return;
      const m = t.match(/^(2\d{6})[^\d]+(1\d{6})$/);
      let e, n;
      if (m) [e, n] = [+m[1], +m[2]];
      else {
        const a = await fetch(
          'https://api3.geo.admin.ch/rest/services/api/SearchServer?' +
            new URLSearchParams({ searchText: t, type: 'locations', sr: 2056, limit: 6, lang: 'de' })
        );
        if (!a.ok) throw new Error('Die Ortssuche antwortet nicht.');
        const l = (await a.json()).results;
        if (!l?.length) throw new Error('Kein Ort gefunden. Versuche es mit Strasse und Ortschaft.');
        $('ke-treffer').replaceChildren(
          ...l.map(r =>
            el(
              'button',
              {
                type: 'button',
                onclick() {
                  keHin(r.attrs.y, r.attrs.x);
                }
              },
              r.attrs.label.replace(/<[^>]+>/g, '')
            )
          )
        );
        if (l.length > 1) return;
        e = l[0].attrs.y;
        n = l[0].attrs.x;
      }
      keHin(e, n);
    })
  );
  // Die Arbeitsfläche ist gezeichnet und wechselt darum nicht von selbst zwischen hell und dunkel
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => $('d-karte').open && keMal());
  addEventListener('resize', () => {
    if ($('d-karte').open) {
      keGroesse();
      keMal();
    }
  });
}
function keHin(e, n) {
  keMerke();
  KE.k.e = e;
  KE.k.n = n;
  $('ke-treffer').replaceChildren();
  keMal();
  keHolen();
}
function keZu() {
  KE.abbruch?.abort();
  clearTimeout(keTimer);
  textFertig();
  ausschnittModus(false);
  menuZu();
  KE.k = null;
  $('ke-treffer').replaceChildren();
  $('ke-ort').value = '';
  $('d-karte').close();
}
async function keAbbruch() {
  if (KE.zurueck.length && !(await frage('Die Änderungen an der Karte verwerfen?', 'Verwerfen'))) return;
  keZu();
  KE.fertig(null);
}
