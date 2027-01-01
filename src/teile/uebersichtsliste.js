/* ---------- Übersicht als PDF und Excel, für alle Planarten im gleichen Aussehen ----------
   liste(): { titel, einzahl, mehrzahl, spalten: [{ name, breite, art }], gruppen: [{ name, zeilen }], zahlen: [[Anzahl, Text]] }
   breite ist die Breite in Excel, im PDF gilt sie im Verhältnis. art: 'nr', 'mitte' oder nichts.
   Eine Zelle ist Text, eine Zahl oder ein Stand { t, farbe: 'gruen' | 'gelb' | 'rot' | 'grau' }. */
import { hinweis } from '../gemeinsam/lizenz.js';
import { zustand } from '#werkzeug';
import { Ablage } from '../gemeinsam/ablage.js';
import { sauber } from '../gemeinsam/dateiname.js';
import { $, datumCH, herunterladen, heute, lauf, melde } from '../gemeinsam/dom.js';
import { druckseite, sicher } from '../gemeinsam/druckblatt.js';
import { Organisation } from '../gemeinsam/organisation.js';
import { xlsx } from '../gemeinsam/xlsx.js';
import { LOGO, orgName } from './organisation.js';
import css from './uebersichtsliste.css?text';

const anzahl = l => l.gruppen.reduce((n, g) => n + g.zeilen.length, 0),
  menge = (n, l) => `${n} ${n === 1 ? l.einzahl : l.mehrzahl}`;

function html(l) {
  const n = l.spalten.length,
    zahlen = l.zahlen.filter(([z]) => z),
    summe = l.spalten.reduce((s, c) => s + c.breite, 0),
    // A4 quer ist 1122 Pixel breit, links und rechts bleiben 34 frei
    breite = (c, i) => Math.round((c.breite / summe) * 1054) + (i && i < n - 1 ? 0 : 34),
    zelle = (w, c) =>
      `<td class="${c.art || ''}">${w?.farbe ? `<i class="${w.farbe}">${sicher(w.t)}</i>` : sicher(w)}</td>`;
  return `<table class="ul"><colgroup>${l.spalten.map((c, i) => `<col style="width:${breite(c, i)}px">`).join('')}</colgroup>
<thead><tr class="kopf"><th colspan="${n}"><div class="rot bk"><span><img src="${LOGO.png}" alt=""></span><div><b>${sicher(l.titel)}</b><br>${sicher(orgName())}</div><div>${sicher(menge(anzahl(l), l))}<br>Stand ${datumCH(heute())}</div></div></th></tr>
<tr class="spalten">${l.spalten.map(c => `<th class="${c.art === 'mitte' ? 'mitte' : ''}">${sicher(c.name)}</th>`).join('')}</tr></thead>
<tbody>${zahlen.length ? `<tr class="zahlen"><td colspan="${n}">${zahlen.map(([z, t]) => `<span><b>${z}</b>${sicher(t)}</span>`).join('')}</td></tr>` : ''}
${l.gruppen
  .map(
    g =>
      `<tr class="gruppe"><td colspan="${n}">${sicher(g.name)}<small>${g.zeilen.length}</small></td></tr>${g.zeilen
        .map(r => `<tr>${r.map((w, i) => zelle(w, l.spalten[i])).join('')}</tr>`)
        .join('')}`
  )
  .join('')}</tbody></table>`;
}
async function alsPdf(l) {
  const seite = await druckseite(
    { b: 297, h: 210, html: html(l) },
    { org: zustand.einst.org, css: css.replace('HINWEIS', hinweis()) }
  );
  return new Blob([await Ablage.auftrag('drucken', seite)], { type: 'application/pdf' });
}
function alsExcel(l) {
  const org = zustand.einst.org;
  return xlsx({
    ...l,
    org: orgName(),
    stand: datumCH(heute()),
    farbe: Organisation.farbe(org).slice(1).toUpperCase(),
    auf: Organisation.schrift(org) ? 'FFFFFF' : '16181D',
    logo: { ...LOGO, png: Uint8Array.from(atob(LOGO.png.split(',')[1]), c => c.charCodeAt(0)) }
  });
}

/* Verbindet die beiden Einträge im Menü «Mehr». zeige(blob, titel, dateiname) öffnet die Vorschau des Werkzeugs. */
export function uebersichtEinrichten(liste, zeige) {
  const erstellen = async (art, machen) => {
    const l = liste();
    if (!anzahl(l)) return melde('Die Liste ist leer. Bitte Suche oder Filter anpassen.', true);
    melde('Übersicht wird erstellt …');
    const text = menge(anzahl(l), l),
      name = `Uebersicht_${sauber(l.mehrzahl)}_${heute()}.${art}`,
      datei = await machen(l);
    if (art === 'pdf') {
      melde('');
      return zeige(datei, `Übersicht, ${text}`, name);
    }
    herunterladen(datei, name);
    melde(`Übersicht als Excel heruntergeladen: ${text}.`);
  };
  $('b-updf').onclick = lauf(() => erstellen('pdf', alsPdf));
  $('b-uxls').onclick = lauf(() => erstellen('xlsx', alsExcel));
}
/* Gruppen in der Reihenfolge, in der sie zum ersten Mal vorkommen */
export function gruppieren(l, nach, zeile) {
  const m = new Map();
  for (const o of l) {
    const k = nach(o);
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(zeile(o));
  }
  return [...m].map(([name, zeilen]) => ({ name, zeilen }));
}
