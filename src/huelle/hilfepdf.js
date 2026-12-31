/* Die ganze Anleitung als PDF, mit Deckblatt, Inhaltsverzeichnis und Seitenzahlen */
import { Ablage } from '../gemeinsam/ablage.js';
import { herunterladen } from '../gemeinsam/dom.js';
import { alsDaten, deckseite, druckseite } from '../gemeinsam/druckblatt.js';
import { Organisation } from '../gemeinsam/organisation.js';
import css from './hilfepdf.css?text';
import { auftrag } from './speicherort.js';
import { melde } from './grund.js';
import { pdfLib } from './pdflib.js';

// Als JPEG steckt ein Bild unverändert im PDF, sonst wird die Datei mehrmals so gross
async function alsJpeg(adresse) {
  const b = new Image(),
    c = document.createElement('canvas');
  b.src = adresse;
  await b.decode();
  c.width = b.naturalWidth;
  c.height = b.naturalHeight;
  c.getContext('2d').drawImage(b, 0, 0);
  return c.toDataURL('image/jpeg', 0.85);
}
async function mitBildern(html) {
  const adressen = [...new Set([...html.matchAll(/src="(anleitung\/[^"]+)"/g)].map(m => m[1]))],
    daten = await Promise.all(adressen.map(alsJpeg));
  return adressen.reduce((h, a, i) => h.replaceAll(`"${a}"`, `"${daten[i]}"`), html.replaceAll(' loading="lazy"', ''));
}
// Auf welcher Seite jedes Thema beginnt, steht erst im fertigen PDF
async function seitenzahlen(pdf) {
  const { PDFDocument, PDFName } = await pdfLib(),
    d = await PDFDocument.load(pdf),
    ziele = d.catalog.lookup(PDFName.of('Dests')),
    seiten = d.getPages().map(s => s.ref);
  return Object.fromEntries(
    ziele.entries().map(([name, z]) => [name.decodeText(), seiten.indexOf(d.context.lookup(z).get(0)) + 1])
  );
}
export async function anleitungPdf(gruppen) {
  melde('Die Anleitung wird als PDF zusammengestellt …');
  const { org = {} } = JSON.parse((await Ablage.lies(Ablage.wurzel('arbeit', ''), 'einstellungen.json')) || '{}'),
    { version } = await auftrag('updateStand'),
    logo = await alsDaten(Organisation.logo(org)),
    texte = await Promise.all(gruppen.flatMap(g => g.themen).map(async t => [t.k, await mitBildern(t.html)])),
    text = Object.fromEntries(texte),
    blatt = zahl =>
      `${deckseite({ wappen: `<span><img src="${logo}" alt=""></span>`, titel: 'Anleitung', unter: 'Plan118, Einsatzplanung für Schweizer Feuerwehren', klein: `Version ${version}` })}
<div class="verzeichnis"><h1>Inhalt</h1>${gruppen.map(g => `<h2>${g.name}</h2>${g.themen.map(t => `<a href="#${t.k}"><span>${t.titel}</span><i></i><b>${zahl[t.k] ?? ''}</b></a>`).join('')}`).join('')}</div>
${gruppen.map(g => g.themen.map(t => `<article id="${t.k}"><h1>${t.titel}</h1>${text[t.k]}</article>`).join('')).join('')}`,
    drucken = async zahl =>
      auftrag('drucken', await druckseite({ b: 210, h: 297, html: blatt(zahl) }, { org, css, wurzel: '' }));
  const pdf = await drucken(await seitenzahlen(await drucken({})));
  herunterladen(new Blob([pdf], { type: 'application/pdf' }), `Plan118_Anleitung_${version}.pdf`);
  melde('Die Anleitung ist heruntergeladen.');
}
