/* ---------- Bausteine: Teile des Einsatzplans, die man hinzufügt und entfernt ---------- */
import { vorschauZeigen } from './bedienung.js';
import { UNTEN, X0, X1, pdfKopf } from './blatt.js';
import { PDFDocument } from './dossier.js';
import { fotosZeigen } from './fotos.js';
import { fpDatei, fpStand } from './fplan.js';
import { $, el, frage, heute, jsPDF, lauf, melde } from './grund.js';
import { BASIS, KARTE_PT, KARTE_PX } from './grundkarten.js';
import { karteBild } from './kartenbild.js';
import { ebBlatt } from './kartenebenen.js';
import { kontakteZeigen } from './kontaktliste.js';
import { fpAufnehmen } from './konzepte.js';
import { dirty } from './plan.js';
import { adressen } from './planliste.js';
import { AUFTRAG_FELDER, befristetZeigen } from './planpruefung.js';
import { selbst } from './speichern.js';
import { UEB_FELDER } from './uebersicht.js';
import { planOrt } from './uebersichtskarte.js';
import { kartenHoehe } from './zeichenflaeche/ansicht.js';
import { zustand } from './zustand.js';
import { ebGeoHolen } from '../teile/ebenen/dateien.js';
import { ebBildHolen } from '../teile/ebenen/dienste.js';
import { ebenenFelder } from '../teile/ebenen/felder.js';
import { ebAktiv } from '../teile/ebenen/grund.js';
import { ABWASSER, WASSER, grundfarbe } from '../teile/ebenen/normfarben.js';
import { ebKoepfe } from '../teile/ebenenquellen.js';
import { epNr } from '../teile/organisation.js';

// Die Reihenfolge ist fest, damit jeder Einsatzplan gleich aussieht. doc.bausteine nennt nur, welche dabei sind.
const LEITUNGEN = {
  wasser: {
    titel: 'Leitungskataster Wasser',
    muster: WASSER
  },
  abwasser: { titel: 'Leitungskataster Abwasser', muster: ABWASSER }
};
export const BAUSTEINE = [
  {
    k: 'sofort',
    name: 'Sofortmassnahmen',
    ort: 'Seite 1',
    felder: ['sofort'],
    bild: '<circle cx="12" cy="13.5" r="7.5"/><path d="M12 9v4.5l3 2M9.5 2.5h5M12 2.5V6"/>'
  },
  {
    k: 'hinweise',
    name: 'Hinweise',
    ort: 'Seite 1',
    felder: ['hinweise'],
    listen: ['befristet'],
    bild: '<path d="M12 3.5 21.5 20h-19ZM12 10v4.5M12 17.2v.1"/>'
  },
  {
    k: 'kontakte',
    name: 'Wichtige Kontakte',
    ort: 'Seite 1 und 2',
    felder: [],
    listen: ['kontakte'],
    bild: '<path d="M5 3.5h3.5l2 5-2.4 1.6a12 12 0 0 0 5.8 5.8l1.6-2.4 5 2V19a1.8 1.8 0 0 1-2 1.8A17 17 0 0 1 3.2 5.5 1.8 1.8 0 0 1 5 3.5Z"/>'
  },
  {
    k: 'funk',
    name: 'Kommunikation',
    ort: 'Seite 2',
    felder: ['funk'],
    bild: '<path d="M8.5 9.5h7v11h-7ZM10 9.5V3M10.5 13h3M10.5 16h3M17.5 4a5 5 0 0 1 0 5M20 2.5a9 9 0 0 1 0 8"/>'
  },
  {
    k: 'abschaltungen',
    name: 'Abschaltungen',
    ort: 'Seite 2',
    felder: ['abgas', 'abstrom', 'abwasser', 'ablueftung'],
    bild: '<path d="M12 3v8.5M7.2 6.2a7.8 7.8 0 1 0 9.6 0"/>'
  },
  {
    k: 'zufahrt',
    name: 'Zufahrt und Aufstellung',
    ort: 'Seite 2',
    felder: ['zufahrt'],
    bild: '<path d="M2.5 6h11v10.5h-11ZM13.5 9.5h4.5l3.5 3.5v3.5h-8Z"/><circle cx="7" cy="17.5" r="2"/><circle cx="17" cy="17.5" r="2"/>'
  },
  {
    k: 'dokumente',
    name: 'Weitere Dokumente',
    ort: 'Seite 2',
    felder: ['dokumente'],
    bild: '<path d="M6 2.5h8l4.5 4.5v14.5H6ZM14 2.5V7h4.5M9 12h6.5M9 16h6.5"/>'
  },
  {
    k: 'infos',
    name: 'Weitere Infos',
    ort: 'Seite 2',
    felder: ['infos'],
    listen: ['infobilder'],
    bild: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.5v.1"/>'
  },
  {
    k: 'leitwasser',
    name: LEITUNGEN.wasser.titel,
    ort: 'Eigene Seite im Dossier',
    felder: [],
    leitung: 'wasser',
    bild: '<path d="M12 3c3.5 4.3 6 7.3 6 10.5a6 6 0 0 1-12 0C6 10.3 8.5 7.3 12 3ZM9 14a3 3 0 0 0 3 3"/>'
  },
  {
    k: 'leitabwasser',
    name: LEITUNGEN.abwasser.titel,
    ort: 'Eigene Seite im Dossier',
    felder: [],
    leitung: 'abwasser',
    bild: '<circle cx="12" cy="12" r="9"/><path d="M6 9.5c2-1.6 4 1.6 6 0s4 1.6 6 0M6 14c2-1.6 4 1.6 6 0s4 1.6 6 0"/>'
  }
];
export const BAU_NEU = ['sofort', 'hinweise', 'kontakte'],
  BAU_BISHER = ['sofort', 'hinweise', 'kontakte', 'dokumente', 'infos'];
export const bauGefuellt = (p, b) =>
  b.felder.some(f => (p[f] || '').trim()) ||
  (b.listen || []).some(l =>
    (p[l] || []).some(x => Object.entries(x).some(([k, v]) => k !== 'id' && (typeof v === 'string' ? v.trim() : v)))
  );
// Pläne von früher kennen keine Bausteine: Es gilt, was damals immer gedruckt wurde, und alles, was ausgefüllt ist
export const bausteineVon = p =>
  p.bausteine || BAUSTEINE.filter(b => BAU_BISHER.includes(b.k) || bauGefuellt(p, b)).map(b => b.k);
export const hatBaustein = (p, k) => bausteineVon(p).includes(k);
const bauBild = b => {
  const s = el('span', { className: 'bau-bild', ariaHidden: 'true' });
  s.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${b.bild}</svg>`;
  return s;
};

/* Feste Karten: gehören zu jedem Plan. Interne Karten sind zugeklappt, solange nichts darin steht. */
const KARTEN = {
  objekt: ['Objekt', 'Adresse und Kennzahlen', '<path d="M4 21V8l8-4.5 8 4.5v13M9 21v-5.5h6V21M9 11h.1M15 11h.1"/>'],
  technik: ['Technik', 'Anlagen und Gefahren', '<path d="M13 2.5 5 13.5h6l-1 8 8-11h-6Z"/>'],
  rohr: [
    'Schlüsselrohr',
    'Fotos mit rotem Kreis',
    '<circle cx="8" cy="15.5" r="4.5"/><path d="m11.3 12.2 8.2-8.2M16 7.5l3 3M13.5 10l2 2"/>'
  ],
  fplan: [
    'Feuerwehrplan',
    'Detailpläne im Format A3, gleiche Nummer',
    '<path d="M3 5h18v14H3ZM3 15h18M14 15v4M7 11l3-3 3 2.5 4-3.5"/>'
  ],
  anhaenge: [
    'Anhänge',
    'Kommen ins Dossier',
    '<path d="m20 11.5-8 8a5 5 0 0 1-7-7l8.5-8.5a3.3 3.3 0 0 1 4.7 4.7l-8.3 8.3a1.7 1.7 0 0 1-2.4-2.4l7.5-7.5"/>'
  ],
  auftrag: [
    'Auftrag',
    'Nur intern, nicht auf dem Plan',
    '<path d="M9 4.5H5.5V21h13V4.5H15M9 3h6v3.5H9ZM9 13.5l2.2 2.2 4-4.2"/>',
    p => AUFTRAG_FELDER.some(f => p[f])
  ],
  kontrolle: [
    'Kontrolle',
    'Nur für die Übersicht',
    '<path d="M4 6h10M4 12h7M4 18h7M14.5 16.5l2.5 2.5 4.5-5"/>',
    p => UEB_FELDER.some(f => p[f])
  ]
};
function karteAuf(k, auf) {
  const s = document.querySelector(`[data-karte=${k}]`);
  s.lastElementChild.hidden = !auf;
  s.classList.toggle('zu', !auf);
  s.querySelector('.bau-auf').ariaExpanded = String(auf);
}
// Jeder Feuerwehrplan gehört zum Einsatzplan mit derselben Nummer
export function fpZeigen() {
  const z = fpStand(zustand.doc.nr),
    drin = zustand.doc.anhaenge.some(a => a.datei === fpDatei(zustand.doc.nr));
  $('fp-stand').textContent = z
    ? `${z.blaetter === 1 ? '1 Blatt' : z.blaetter + ' Blätter'}, ${{ gruen: 'veröffentlicht', gelb: 'nicht aktuell', rot: 'nicht freigegeben' }[z.stand] || ''}`
    : 'Noch keiner';
  $('fp-dossier').hidden = !z?.veroeffentlicht;
  $('fp-dossier').textContent = drin
    ? 'Im Dossier, wird automatisch aktualisiert'
    : 'Fehlt im Dossier, kommt beim nächsten Veröffentlichen von selbst dazu';
  $('b-fp-dazu').hidden = !z?.veroeffentlicht || drin;
  $('b-fp').textContent = z ? 'Öffnen' : 'Feuerwehrplan erstellen';
}
export function kartenZeigen() {
  fpZeigen();
  for (const [k, x] of Object.entries(KARTEN)) if (x[3]) karteAuf(k, !!x[3](zustand.doc));
}
// Auswahl mit wenigen Möglichkeiten als Knöpfe. Das Feld selbst bleibt im Formular.
export function segBauen(s) {
  s.classList.add('seg-feld');
  if (s.nextSibling?.classList?.contains('seg')) s.nextSibling.remove();
  s.after(
    el(
      'span',
      { className: 'seg', ariaHidden: 'true' },
      ...[...s.options].map((o, i) =>
        el(
          'button',
          {
            type: 'button',
            tabIndex: -1,
            onclick() {
              s.selectedIndex = i;
              s.dispatchEvent(new Event('input', { bubbles: true }));
            }
          },
          o.text
        )
      )
    )
  );
}
export function segZeigen() {
  for (const s of document.querySelectorAll('select[data-seg]'))
    [...s.nextSibling.children].forEach((b, i) => (b.ariaPressed = String(i === s.selectedIndex)));
}

export function bausteineZeigen() {
  for (const b of BAUSTEINE) {
    const s = document.querySelector(`[data-bau="${b.k}"]`),
      da = zustand.doc.bausteine.includes(b.k);
    s.hidden = !da;
    if (!s.querySelector('header'))
      s.prepend(
        el(
          'header',
          {},
          bauBild(b),
          el('div', {}, el('h2', {}, b.name), el('small', {}, b.ort)),
          el(
            'button',
            {
              type: 'button',
              className: 'bau-weg',
              title: 'Baustein entfernen',
              ariaLabel: `${b.name} entfernen`,
              onclick: lauf(() => bausteinWeg(b))
            },
            '×'
          )
        )
      );
    if (b.leitung && da) leitungZeigen(b);
  }
  const frei = BAUSTEINE.filter(b => !zustand.doc.bausteine.includes(b.k));
  $('bau-dazu').hidden = !frei.length;
  $('bau-wahl').replaceChildren(
    ...frei.map(b =>
      el(
        'button',
        {
          type: 'button',
          onclick() {
            bausteinDazu(b);
          }
        },
        bauBild(b),
        el('span', {}, b.name, el('small', {}, b.ort))
      )
    )
  );
  segZeigen();
}
function bauGeaendert() {
  bausteineZeigen();
  dirty();
  kartenHoehe();
}
function bausteinDazu(b) {
  zustand.doc.bausteine = BAUSTEINE.map(x => x.k).filter(k => k === b.k || zustand.doc.bausteine.includes(k));
  if (b.leitung) (zustand.doc.leitungen ??= {})[b.leitung] = leitungStart(b.leitung);
  if (b.k === 'kontakte' && !zustand.doc.kontakte.length) {
    zustand.doc.kontakte.push({});
    kontakteZeigen();
  }
  bauGeaendert();
  const s = document.querySelector(`[data-bau="${b.k}"]`);
  s.querySelector('textarea,input,select')?.focus({ preventScroll: true });
  s.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}
async function bausteinWeg(b) {
  const p = zustand.doc;
  if (
    (bauGefuellt(p, b) && !(await frage(`«${b.name}» mit dem Inhalt aus diesem Plan entfernen?`, 'Entfernen'))) ||
    zustand.doc !== p
  )
    return;
  for (const f of b.felder) zustand.doc[f] = $('form').elements[f].value = '';
  for (const l of b.listen || []) zustand.doc[l] = [];
  if (b.leitung) delete zustand.doc.leitungen?.[b.leitung];
  zustand.doc.bausteine = zustand.doc.bausteine.filter(k => k !== b.k);
  kontakteZeigen();
  befristetZeigen();
  if (b.k === 'infos') fotosZeigen();
  bauGeaendert();
}

/* Leitungskataster: eine Seite im Dossier mit den gewählten Kartenebenen */
const LEITUNG_MASS = [250, 500, 1000, 2000];
// Vorschlag: wie im zuletzt geänderten Plan mit diesem Baustein, sonst die Ebenen, deren Name passt
function leitungStart(art) {
  const wie = zustand.plaene
    .filter(p => p.leitungen?.[art]?.ebenen?.length && ebAktiv(p.leitungen[art].ebenen).length)
    .sort((a, b) => (b.datum || '').localeCompare(a.datum || ''))[0];
  return wie
    ? structuredClone(wie.leitungen[art])
    : {
        ebenen: ebKoepfe()
          .filter(
            e => LEITUNGEN[art].muster.test(e.name) && !(art === 'wasser' && LEITUNGEN.abwasser.muster.test(e.name))
          )
          .map(e => e.id),
        massstab: 500
      };
}
const auswahl = (name, werte, jetzt, setzen) =>
  el(
    'label',
    {},
    name,
    el(
      'select',
      {
        onchange(e) {
          setzen(e.target.value);
          dirty();
        }
      },
      ...werte.map(([value, text]) => el('option', { value, selected: value === jetzt }, text))
    )
  );
function leitungZeigen(b) {
  const L = ((zustand.doc.leitungen ??= {})[b.leitung] ??= leitungStart(b.leitung)),
    box = document.querySelector(`[data-bau="${b.k}"] .bau-inhalt`);
  box.replaceChildren(
    ...(ebAktiv(L.ebenen).length
      ? []
      : [
          el(
            'p',
            { className: 'bau-fehlt' },
            'Wähle mindestens eine Kartenebene. Fehlt sie in der Liste, richte sie mit «Ebenen verwalten» ein, als WFS, WMS oder Datei.'
          )
        ]),
    ...ebenenFelder(L.ebenen, v => {
      L.ebenen = v;
      dirty();
      leitungZeigen(b);
    }).slice(1),
    el(
      'div',
      { className: 'bau-paar' },
      auswahl(
        'Grundkarte',
        Object.entries(BASIS).map(([k, b]) => [k, b.name]),
        L.basis || 'av',
        v => (L.basis = v)
      ),
      auswahl(
        'Massstab auf A4',
        LEITUNG_MASS.map(m => [m, `1:${m}`]),
        L.massstab,
        v => (L.massstab = +v)
      )
    ),
    el(
      'button',
      {
        type: 'button',
        className: 'bau-pdf',
        disabled: !ebAktiv(L.ebenen).length,
        onclick: lauf(e => leitungOeffnen(b.leitung, e.currentTarget))
      },
      'PDF öffnen'
    )
  );
}
// Farben und Bezeichnungen, die im Ausschnitt wirklich vorkommen. Dienste mit fertigen Bildern liefern ihre Legende als Bild.
export async function leitungLegende(ids, g) {
  const l = [];
  for (const e of ebAktiv(ids)) {
    if (e.art === 'wfs' || e.art === 'geojson') {
      const da = (await ebGeoHolen(e)).filter(
          o => o.b[0] <= g[2] && o.b[2] >= g[0] && o.b[1] <= g[3] && o.b[3] >= g[1]
        ),
        werte = new Set(da.map(o => String(o.w[e.farbfeld] ?? '').trim()));
      const f = Object.entries(e.farben || {}).filter(([t]) => werte.has(t));
      f.forEach(([text, farbe]) => l.push({ text, farbe }));
      if (da.length && [...werte].some(t => !e.farben?.[t]))
        l.push({ text: f.length ? 'übrige' : e.name, farbe: grundfarbe(e) });
      if (!da.length) l.push({ text: `${e.name}: im Ausschnitt nichts erfasst` });
    } else
      for (const u of e.legende || [])
        try {
          l.push({ bild: await ebBildHolen(e, u) });
        } catch (f) {
          console.warn(f);
          l.push({ text: `${e.name}: Legende nicht verfügbar` });
        }
  }
  return l;
}
// Kartenausschnitt der Seite: das Objekt in der Mitte, genau im gewählten Massstab
export function leitungKarte(p, art) {
  const L = p.leitungen[art],
    basis = BASIS[L.basis] ? L.basis : 'av',
    { lon, lat } = p.karte.symbole.find(s => s.typ === 'objekt') || p.karte,
    ppm = KARTE_PX / ((KARTE_PT / 72) * 0.0254 * L.massstab);
  return {
    lon,
    lat,
    zoom: Math.log2((ppm * 40075016.686 * Math.cos((lat * Math.PI) / 180)) / 512),
    basis,
    ebenen: L.ebenen,
    schlicht: basis !== 'avf', // nur die Leitungen, keine Tiefgaragen. «AV farbig» ist selbst eine Ebene.
    hydranten: art === 'wasser',
    hausnummern: true,
    symbole: p.karte.symbole.filter(s => s.typ === 'objekt')
  };
}
async function leitungSeite(p, art) {
  const L = p.leitungen?.[art],
    titel = LEITUNGEN[art].titel;
  if (!L || !ebAktiv(L.ebenen).length)
    throw new Error(`${titel}: Bitte im Baustein mindestens eine Kartenebene wählen oder den Baustein entfernen.`);
  const KY = 122,
    KH = 600,
    k = leitungKarte(p, art);
  const b = await karteBild({ karte: k }, KH),
    d = new jsPDF({ unit: 'pt', format: 'a4', compress: true });
  pdfKopf(d, p);
  d.setFillColor(0);
  d.rect(X0, 96, 522, 26, 'F');
  d.setFont('helvetica', 'bold').setFontSize(13).setTextColor(255);
  d.text(titel, X0 + 8, 113.5);
  d.setFontSize(11);
  d.text(`1:${L.massstab}`, X1 - 8, 113.5, { align: 'right' });
  const ort = [p.name, adressen(p)[0], p.ort].filter(Boolean).join(', ');
  d.setFont('helvetica', 'normal').setFontSize(10);
  d.text(d.splitTextToSize(ort, 265)[0], X1 - 58, 113.3, { align: 'right' });
  d.addImage(b.bild, 'JPEG', X0, KY, 522, KH);
  d.setDrawColor(0).setLineWidth(0.75);
  d.rect(X0, KY, 522, KH);
  let x = X0,
    y = KY + KH + 14,
    hoch = 12;
  d.setFontSize(8.5).setTextColor(0);
  const unten = UNTEN - 14;
  for (const e of await leitungLegende(L.ebenen, ebBlatt(k, Math.round((KARTE_PX * KH) / KARTE_PT)))) {
    if (e.bild) {
      const f = Math.min(0.5, (unten - y + 8) / e.bild.height, 250 / e.bild.width),
        w = e.bild.width * f,
        h = e.bild.height * f;
      if (x + w > X1) {
        x = X0;
        y += hoch;
        hoch = 12;
      }
      const c = el('canvas', { width: e.bild.width, height: e.bild.height }),
        q = c.getContext('2d');
      q.fillStyle = '#fff';
      q.fillRect(0, 0, c.width, c.height);
      q.drawImage(e.bild, 0, 0);
      if (h > 4) d.addImage(c.toDataURL('image/png'), 'PNG', x, y - 8, w, h);
      x += w + 14;
      hoch = Math.max(hoch, h + 4);
      continue;
    }
    const w = (e.farbe ? 22 : 0) + d.getTextWidth(e.text) + 14;
    if (x + w > X1) {
      x = X0;
      y += hoch;
      hoch = 12;
    }
    if (y > unten) break;
    if (e.farbe) {
      d.setDrawColor(e.farbe).setLineWidth(2.2);
      d.line(x, y - 2.8, x + 17, y - 2.8);
    }
    d.text(e.text, x + (e.farbe ? 22 : 0), y);
    x += w;
  }
  d.setFontSize(8.5).setTextColor(90);
  d.text(
    'Zur Orientierung im Einsatz. Lage und Vollständigkeit sind nicht verbindlich, vor Grabarbeiten beim Werk nachfragen.',
    X0,
    UNTEN
  );
  return { titel, datei: `Massstab 1:${L.massstab}`, bytes: d.output('arraybuffer'), fehler: b.fehler };
}
// Nur diese eine Seite, so wie der Plan jetzt ist, ohne das ganze Dossier zu erstellen
async function leitungOeffnen(art, knopf) {
  const p = { ...structuredClone(zustand.doc), datum: heute() },
    { titel } = LEITUNGEN[art];
  knopf.disabled = true;
  try {
    melde(`${titel} wird erstellt …`);
    const s = await leitungSeite(p, art);
    vorschauZeigen(
      new Blob([s.bytes], { type: 'application/pdf' }),
      `${titel}: ${epNr(p.nr)} ${p.name}`,
      false,
      s.fehler ? 'Ein Teil der Karte konnte nicht geladen werden.' : ''
    );
  } finally {
    knopf.disabled = false;
  }
}
// Titel der Seiten, die im Dossier stehen
export const leitungTitel = p =>
  BAUSTEINE.filter(b => b.leitung && hatBaustein(p, b.k)).map(b => LEITUNGEN[b.leitung].titel);
// Die Seiten folgen im Dossier direkt nach dem Einsatzplan
export async function leitungSeiten(p, aus) {
  const l = [];
  p.leitungFehlt = false;
  for (const b of BAUSTEINE.filter(b => b.leitung && hatBaustein(p, b.k))) {
    const s = await leitungSeite(p, b.leitung);
    if (s.fehler) p.leitungFehlt = true;
    l.push({ titel: s.titel, datei: s.datei, seiten: await aus.copyPages(await PDFDocument.load(s.bytes), [0]) });
  }
  return l;
}

export function einrichten() {
  for (const [k, [name, ort, bild, voll]] of Object.entries(KARTEN)) {
    const s = document.querySelector(`[data-karte=${k}]`),
      i = s.lastElementChild;
    s.prepend(
      el(
        'header',
        {},
        bauBild({ bild }),
        el('div', {}, el('h2', {}, name), el('small', {}, ort)),
        ...(voll
          ? [
              el(
                'button',
                {
                  type: 'button',
                  className: 'bau-auf',
                  ariaLabel: name + ' auf- und zuklappen',
                  onclick() {
                    karteAuf(k, i.hidden);
                  }
                },
                '⌄'
              )
            ]
          : [])
      )
    );
    if (voll)
      s.querySelector('header').onclick = e => {
        if (!e.target.closest('button')) karteAuf(k, i.hidden);
      };
  }

  $('b-fp-dazu').onclick = lauf(async () => {
    melde('Wird aufgenommen …');
    const stand = await fpAufnehmen(zustand.doc.nr);
    melde(
      stand === 'neu'
        ? 'Der Feuerwehrplan steht im Dossier, es ist neu veröffentlicht.'
        : 'Der Feuerwehrplan kommt ins Dossier, sobald du den Einsatzplan veröffentlichst.'
    );
  });
  $('b-fp').onclick = lauf(async () => {
    if (!zustand.doc.nr || !planOrt(zustand.doc))
      throw new Error('Bitte zuerst die Adresse wählen, damit der Plan eine Nummer und einen Ort hat.');
    if (!(await selbst.jetzt()))
      throw new Error('Der Einsatzplan ist noch nicht gespeichert: ' + $('sicher').textContent);
    const nr = zustand.doc.nr;
    await parent.Huelle.imWerkzeug('feuerwehrplan', w => w.zuEinsatzplan(nr));
  });

  for (const s of document.querySelectorAll('select[data-seg]')) segBauen(s);

  $('form').addEventListener('input', segZeigen);
}
