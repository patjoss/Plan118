/* ---------- PDF übernehmen ----------
   Aus einem PDF lassen sich Listen, Tabellen und Zeichnungen nicht verlässlich zurückholen. Die Seiten kommen darum unverändert ins Konzept,
   Plan118 setzt Seite 1 davor. Hat das PDF Text, füllt er Seite 1 und steht als zweite Fassung zum Bearbeiten bereit. */
import { neueId } from '../grund.js';
import { baustein } from '../vorlagen.js';
import { gliedern, istAbsender } from './gliedern.js';
import { absaetze, seiteLesen } from './pdftext.js';

const HOECHSTENS = 60;
let laden = null;
const pdfjs = () =>
  (laden ??= (async () => {
    const basis = new URL('../fremd/pdf/', location.href).href,
      m = await import(basis + 'pdf.js');
    m.GlobalWorkerOptions.workerSrc = basis + 'pdf.worker.js';
    return [m, basis];
  })().catch(e => {
    laden = null;
    throw e;
  }));

export async function pdfLesen(datei, fortschritt) {
  const [m, basis] = await pdfjs(),
    lauf = m.getDocument({
      data: new Uint8Array(await datei.arrayBuffer()),
      standardFontDataUrl: basis,
      wasmUrl: basis,
      isEvalSupported: false,
      enableXfa: false
    }),
    fehlt = [],
    bausteine = [],
    seiten = [];
  let titel = '';
  try {
    let pdf;
    try {
      pdf = await lauf.promise;
    } catch (e) {
      throw new Error(
        e.name === 'PasswordException'
          ? 'Dieses PDF ist mit einem Kennwort geschützt.'
          : 'Dieses PDF lässt sich nicht lesen.',
        { cause: e }
      );
    }
    const n = Math.min(pdf.numPages, HOECHSTENS);
    if (pdf.numPages > n) fehlt.push(`Nur die ersten ${n} von ${pdf.numPages} Seiten kommen mit`);
    for (let i = 1; i <= n; i++) {
      fortschritt?.(i, n);
      const s = await pdf.getPage(i),
        g = s.getViewport({ scale: 1 }),
        v = s.getViewport({ scale: 2000 / Math.max(g.width, g.height) }),
        c = document.createElement('canvas');
      const gross = await groessteZeile(s);
      if (i === 1) titel = gross;
      c.width = Math.round(v.width);
      c.height = Math.round(v.height);
      await s.render({ canvas: c, viewport: v, intent: 'print' }).promise;
      const bild = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.9));
      seiten.push(await seiteLesen(s, m.OPS, c));
      c.width = 0;
      s.cleanup();
      bausteine.push(
        baustein('karte', {
          // Sonst stünde im Inhaltsverzeichnis nur «Originalseite 1, 2, 3»
          titel: gross && (i === 1 || gross !== titel) ? gross : `Originalseite ${i}`,
          format: g.width <= g.height ? 'a4h' : g.width > 1000 ? 'a3q' : 'a4q',
          rohKarte: { datei: bild, zeichen: [] }
        })
      );
    }
  } finally {
    lauf.destroy();
  }
  const originale = bausteine.filter((_, i) => seiten[i].scan || seiten[i].plan),
    t = seiten.some(x => x.zeilen.length) ? gliedern(absaetze(seiten), '') : null,
    scan = seiten.some(x => x.scan);
  return {
    titel:
      t?.titel ||
      titel ||
      datei.name
        .replace(/\.\w+$/, '')
        .replace(/_+/g, ' ')
        .trim(),
    untertitel: t?.untertitel || '',
    seite1: t?.seite1 || { ausloeser: [], auftrag: [], sofort: [], sicher: [] },
    bausteine,
    fehlt,
    // Auf einem Scan sind Bilder und Text eins, und einen gezeichneten Plan gibt es nicht als Text: Diese Seiten kommen zusätzlich als Bild mit
    text: t && {
      bausteine: [...t.bausteine, ...originale.map(b => ({ ...b, id: neueId() }))],
      fehlt: [...fehlt, ...t.fehlt],
      scan
    }
  };
}
// Der Titel ist auf einer Seite fast immer das Grösste. Ist alles gleich gross, gibt es keinen.
async function groessteZeile(s) {
  const t = (await s.getTextContent()).items.filter(x => x.str?.trim()),
    h = x => Math.round(Math.hypot(x.transform[2], x.transform[3])),
    max = Math.max(0, ...t.map(h)),
    erste = t.find(x => h(x) === max);
  if (!erste || (t.length > 3 && t.every(x => h(x) === max))) return '';
  const zeile = t
    .filter(x => h(x) === max && Math.abs(x.transform[5] - erste.transform[5]) < 2)
    .map(x => x.str)
    .join('')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 90);
  return /\p{L}{3}/u.test(zeile) && !istAbsender(zeile) ? zeile : '';
}
