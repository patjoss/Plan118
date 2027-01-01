/* Druckblätter als HTML. Gezeichnet werden sie in einem unsichtbaren Fenster (desktop/drucken.js). */
import css from './druckblatt.css?text';
import { hinweis } from './lizenz.js';
import { Organisation } from './organisation.js';

export const sicher = t => String(t ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const daten = new Map();
// Für den Druck: Das Druckfenster darf nichts nachladen, darum steckt jedes Bild im Blatt
export const alsDaten = adresse => {
  if (!daten.has(adresse))
    daten.set(
      adresse,
      (async () => {
        const b = await (await fetch(adresse)).blob();
        return new Promise((r, x) => {
          const l = new FileReader();
          l.onload = () => r(l.result);
          l.onerror = () => x(l.error);
          l.readAsDataURL(b);
        });
      })()
    );
  return daten.get(adresse);
};
// Mit Lizenz bleibt die Stelle leer, damit der Rest der Fusszeile nicht verrutscht
export const mit = (bild = 'FLAMME') =>
  `<span class="mit">${hinweis() && `<img src="${bild}" alt="">${hinweis()}`}</span>`;
export const a4 = html => ({ b: 210, h: 297, html });
export const deckseite = ({ wappen, titel, unter, klein }) =>
  `<div class="a4"><div class="rot deck">${wappen}<h1>${titel}</h1><p>${unter}</p><p style="margin-top:30px;font-size:18px">${klein}</p>${mit('SCHATTEN')}</div></div>`;
export const trennseite = (nr, titel, fuss) =>
  `<div class="a4"><div class="register"><b>${nr}</b><span>${titel}</span></div>${fuss}</div>`;

/* Das Zeichen von Plan118 als Pixelbild. Halb durchsichtige Formen und Masken zeigen manche PDF-Betrachter als Rechteck.
   Mit farbe nur der Umriss in dieser Farbe. */
async function flamme(wurzel, farbe, deckung = 1) {
  const b = new Image(),
    c = document.createElement('canvas'),
    x = c.getContext('2d');
  c.width = c.height = 600;
  b.src = await alsDaten(wurzel + 'logo.svg');
  await b.decode();
  x.globalAlpha = deckung;
  x.drawImage(b, 0, 0, 600, 600);
  if (farbe) {
    x.globalAlpha = 1;
    x.globalCompositeOperation = 'source-in';
    x.fillStyle = farbe;
    x.fillRect(0, 0, 600, 600);
  }
  return c.toDataURL();
}
// Farben der Organisation und das Zeichen von Plan118, fertig zum Einsetzen
async function aussehen(org, wurzel) {
  const auf = Organisation.schrift(org) ? '#ffffff' : '#16181d',
    [bunt, voll, zart] = await Promise.all([flamme(wurzel), flamme(wurzel, auf), flamme(wurzel, auf, 0.13)]);
  return {
    farben: `{--farbe:${Organisation.farbe(org)};--auf:${auf};--flamme:url(${zart})}`,
    fuellen: html => html.replaceAll('FLAMME', bunt).replaceAll('SCHATTEN', voll)
  };
}
// Fertige Seite für das Druckfenster. Schrift, Logo und Bilder stecken darin, nachgeladen wird nichts.
export async function druckseite({ b, h, html }, { org, css: eigen = '', wurzel = '../' }) {
  const { farben, fuellen } = await aussehen(org, wurzel),
    schrift = await Promise.all(
      [400, 500, 600, 700].map(
        async g =>
          `@font-face{font-family:Barlow;font-weight:${g};src:url(${await alsDaten(`${wurzel}fremd/barlow-${g}.woff2`)})}`
      )
    );
  return `<!doctype html><html lang="de-CH"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none';img-src data:;font-src data:;style-src 'unsafe-inline'"><style>@page{size:${b}mm ${h}mm;margin:0}${schrift.join('')}${css}${eigen}:root${farben}</style></head><body>${fuellen(html)}</body></html>`;
}
/* Dasselbe Blatt am Bildschirm, abgeschirmt vom Aussehen des Programms. Die Schrift kommt aus der Seite.
   Liefert eine Funktion, die HTML für das Blatt fertig macht. */
export async function schirmblatt(wirt, { org, css: eigen = '', wurzel = '../' }) {
  const { farben, fuellen } = await aussehen(org, wurzel),
    stil = new CSSStyleSheet();
  stil.replaceSync(
    `${css}${eigen}:host${farben}:host{font-family:Barlow,Arial,sans-serif;color:#16181d}.plan{zoom:1!important}`
  );
  (wirt.shadowRoot || wirt.attachShadow({ mode: 'open' })).adoptedStyleSheets = [stil];
  return fuellen;
}
