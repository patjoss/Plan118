/* ---------- PDF: je Blatt eine Seite A3, gezeichnet im unsichtbaren Fenster des Programms (desktop/drucken.js) ---------- */
import { druckseite } from '../gemeinsam/druckblatt.js';
import { druckfein } from '../gemeinsam/druckfein.js';
import { mitBasis } from '../teile/ebenen/grund.js';
import { sichtbar } from './abschnitte.js';
import { zeichneBlatt } from './elemente.js';
import { auf, dicht, lv, sicht } from './geometrie.js';
import { el, melde } from './grund.js';
import { kartenStil } from './grundkarten.js';
import { ebAuf, ebBlatt } from './kartenebenen.js';
import { BH, BW } from './blattmass.js';
import { auftrag } from './planliste.js';
import { spalteCss, spalteHtml } from './spalte.js';
import { hoeheHolen } from './swisstopo.js';
import { zustand } from './zustand.js';
import { ebenenDruck, ebenenMalen } from '../teile/ebenen/bild.js';
import { fpNr, orgName } from '../teile/organisation.js';
import { PMM } from '../teile/plankopf.js';
import { karteBereit } from '../teile/kartebereit.js';

const { PDFDocument, PDFHexString, PDFName, PDFNumber } = window.PDFLib;

// Was auf der Karte eingezeichnet ist. Davor weichen die Strassennamen aus.
const hindernisse = b =>
  zustand.doc.elemente
    .filter(e => e.art !== 'text' && sichtbar(e, b) === 1)
    .map(e => {
      const s = sicht(e, b);
      return e.pts
        ? { p: dicht(e).map(lv), halb: 6, zu: false }
        : { p: [lv([s.lon, s.lat])], halb: /tlf|klf|adlf/.test(e.typ) ? 24 : 15 };
    });
async function karteBild(b) {
  const F = druckfein(3),
    div = el('div'),
    k = b.karte,
    [lon, lat] = auf([BW / 2, BH / 2], k),
    mitte = { ...k, lon, lat };
  div.style.cssText = `position:fixed;left:-9000px;top:0;width:${BW}px;height:${BH}px`;
  document.body.append(div);
  let m,
    fehler = 0;
  try {
    m = new maplibregl.Map({
      container: div,
      style: kartenStil(mitte, BW, BH, F),
      center: [lon, lat],
      zoom: k.zoom,
      minZoom: 11,
      maxZoom: 21,
      interactive: false,
      attributionControl: false,
      fadeDuration: 0,
      pixelRatio: F,
      canvasContextAttributes: { preserveDrawingBuffer: true }
    });
    await karteBereit(m, { frist: 60000, fehler: () => fehler++ });
    const c = el('canvas', { width: Math.round(BW * F), height: Math.round(BH * F) }),
      x = c.getContext('2d');
    x.fillStyle = '#fff';
    x.fillRect(0, 0, c.width, c.height);
    x.drawImage(m.getCanvas(), 0, 0, c.width, c.height);
    x.scale(F, F);
    ebenenMalen(x, await ebenenDruck(mitBasis(k, b.ebenen), ebBlatt(k), BW * F, F, hindernisse(b)), ebAuf(k));
    zeichneBlatt(x, b);
    return { bild: c.toDataURL('image/jpeg', 0.93), fehler };
  } finally {
    m?.remove();
    div.remove();
  }
}
// Lesezeichen mit den Titeln der Blätter
function lesezeichen(p, titel) {
  const c = p.context,
    wurzel = c.nextRef(),
    refs = titel.map(() => c.nextRef());
  titel.forEach((t, i) =>
    c.assign(
      refs[i],
      c.obj({
        Title: PDFHexString.fromText(t),
        Parent: wurzel,
        Dest: [p.getPage(i).ref, PDFName.of('Fit')],
        ...(i ? { Prev: refs[i - 1] } : {}),
        ...(i < refs.length - 1 ? { Next: refs[i + 1] } : {})
      })
    )
  );
  c.assign(wurzel, c.obj({ Type: 'Outlines', First: refs[0], Last: refs.at(-1), Count: PDFNumber.of(refs.length) }));
  p.catalog.set(PDFName.of('Outlines'), wurzel);
}
export async function pdfErstellen(blaetter = zustand.doc.blaetter) {
  const p = await PDFDocument.create(),
    zuLang = [];
  let fehler = 0;
  await document.fonts.load('bold 12px Barlow');
  for (const [i, b] of blaetter.entries()) {
    melde(`Blatt ${i + 1} von ${blaetter.length} wird gezeichnet …`);
    for (const e of zustand.doc.elemente) if (sichtbar(e, b) && e.hoeheZeigen) await hoeheHolen(e);
    const k = await karteBild(b),
      { html, passt } = await spalteHtml(b);
    fehler += k.fehler;
    if (!passt) zuLang.push(b.titel);
    const blatt = {
        b: 420,
        h: 297,
        html: `<div class="plan" style="width:${420 * PMM}px;height:${297 * PMM}px"><img class="grund" src="${k.bild}" alt="">${html}</div>`
      },
      seite = await druckseite(blatt, { org: zustand.einst.org, css: spalteCss }),
      q = await PDFDocument.load(new Uint8Array(await auftrag('drucken', seite)));
    for (const s of await p.copyPages(q, q.getPageIndices())) p.addPage(s);
  }
  lesezeichen(
    p,
    blaetter.map(b => b.titel)
  );
  p.setTitle(`${fpNr(zustand.doc.nr)} ${zustand.doc.name}`);
  p.setAuthor(orgName());
  p.setCreator('Plan118');
  p.setProducer('Plan118');
  if (zuLang.length)
    melde(
      `Auf «${zuLang.join('», «')}» hat nicht alles in der Spalte links Platz. Kürze Texte oder verteile die Zeichen auf mehrere Blätter.`,
      true
    );
  return { blob: new Blob([await p.save()], { type: 'application/pdf' }), fehler };
}
