/* Kartenblatt mit Plankopf oben links und Zeichen für die Legende. Alles als HTML und SVG, für Bildschirm und Druck. */
import plankopfCss from './plankopf.css?text';
import { datumCH, heute } from '../gemeinsam/dom.js';
import { mit, sicher } from '../gemeinsam/druckblatt.js';
import { LOGO, orgName } from './organisation.js';

export { plankopfCss };
export const PMM = 5; // Punkte pro Millimeter auf der Karte
export const wappen = () => `<span>${LOGO ? `<img src="${LOGO.png}" alt="">` : ''}</span>`;
export const mstText = mst => '1:' + sicher(mst).replace(/(\d)(?=\d{3}$)/, '$1’');

/* ---------- Legende ---------- */
export const legendeLinie = (f, b = 3, d = '') =>
    `<path d="M0 9H38" stroke="${f}" stroke-width="${b}" stroke-dasharray="${d}"/>`,
  legendeFeld = f => `<rect x="4" y="1" width="30" height="16" rx="4" fill="${f}"/>`,
  legendeHtml = z => z.map(([s, t]) => `<div><svg width="38" height="18">${s}</svg>${sicher(t)}</div>`).join('');

/* gross und art sind HTML, unter: Zeilen zwischen Titel und Massstab, angaben: weitere Spalten [Kopf, Wert] neben Grösse und Datum */
export const nordpfeil =
  '<svg class="nordpfeil" viewBox="0 0 44 64"><path d="M22 0L42 60L22 48L2 60Z" fill="#16181d"/><path d="M22 8L22 44L8 54Z" fill="#fff"/></svg>';
export function plankopf({
  ort = '',
  gross,
  art,
  unter = [],
  marke = '', // HTML unter den Zeilen
  nord = '',
  format,
  mst,
  pmm = PMM,
  davor = [],
  angaben = [],
  spalten = [...davor, ['Grösse', format], ['Datum', datumCH(heute())], ...angaben] // [Kopf, Wert, Klasse]
}) {
  const strecke = [...(mst < 2000 ? [5, 10, 20, 50] : []), 100, 200, 500, 1000, 2000, 5000, 10000].find(
      m => (m * 1000 * pmm) / mst > 90
    ),
    lang = (strecke * 1000 * pmm) / mst;
  return `<div class="karte kopf"><div class="rot"><div class="org">${wappen()}<div>${sicher(orgName())}${ort && '<br>' + sicher(ort)}</div></div><div class="gross">${gross}</div><div class="art">${art}</div></div>
<div class="innen">${unter.map(sicher).join('<br>')}${marke}<div class="mst"><b>${mstText(mst)}</b><svg width="${lang + 2}" height="22"><path d="M1 6V14H${lang + 1}V6M${lang / 2 + 1} 6V14" fill="none" stroke="#16181d" stroke-width="2"/></svg><span>${strecke} m</span>${nord}</div>
<table class="tb"><tr>${spalten.map(s => `<th>${sicher(s[0])}</th>`).join('')}</tr><tr>${spalten.map(s => `<td${s[2] ? ` class="${s[2]}"` : ''}>${sicher(s[1])}</td>`).join('')}</tr></table>${mit()}</div></div>`;
}
