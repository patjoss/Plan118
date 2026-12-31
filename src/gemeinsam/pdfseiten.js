/* Seiten aus einem PDF in ein anderes übernehmen (pdf-lib) */
// Die Links auf dem Deckblatt eines Dossiers zeigen nach dem Kopieren ins Leere. Hier bekommen sie wieder die richtige Seite.
// Jedes Ziel zeigt die ganze Seite. welche: die übernommenen Seiten, wenn es nicht alle sind. Liefert die erste Seite von Einsatzplan und Anhängen, so wie sie auf dem Deckblatt stehen.
export function seitenLinks(quelle, seiten, welche = quelle.getPageIndices()) {
  const { PDFArray, PDFName } = window.PDFLib,
    alle = quelle.getPages(),
    nr = new Map(welche.map((n, i) => [alle[n].ref.toString(), i])),
    ziele = new Set();
  welche.forEach((n, i) => {
    const a = alle[n].node.Annots(),
      b = seiten[i].node.Annots();
    if (!a || !b) return;
    for (let k = 0; k < a.size(); k++) {
      const von = a.lookup(k)?.lookup?.(PDFName.of('Dest')),
        nach = b.lookup(k)?.lookup?.(PDFName.of('Dest'));
      if (!(von instanceof PDFArray) || !(nach instanceof PDFArray)) continue;
      const z = nr.get(von.get(0).toString());
      if (z === undefined) continue;
      b.lookup(k).set(PDFName.of('Dest'), seiten[z].doc.context.obj([seiten[z].ref, PDFName.of('Fit')]));
      if (!i) ziele.add(z);
    }
  });
  return [...ziele].sort((a, b) => a - b);
}

// Links auf Seiten, die nicht mitkommen, zuerst entfernen. Sonst kopiert pdf-lib diese Seiten unsichtbar mit.
export function linksKuerzen(quelle, welche) {
  const { PDFArray, PDFName } = window.PDFLib,
    alle = quelle.getPages(),
    da = new Set(welche.map(n => alle[n].ref.toString()));
  for (const n of welche) {
    const a = alle[n].node.Annots();
    for (let k = (a?.size() || 0) - 1; k >= 0; k--) {
      const z = a.lookup(k)?.lookup?.(PDFName.of('Dest'));
      if (z instanceof PDFArray && !da.has(z.get(0).toString())) a.remove(k);
    }
  }
}

// Prüfzahl (cyrb53)
function zahl(b) {
  let a = 0xdeadbeef,
    c = 0x41c6ce57;
  for (let i = 0; i < b.length; i++) {
    a = Math.imul(a ^ b[i], 2654435761);
    c = Math.imul(c ^ b[i], 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(c ^ (c >>> 13), 3266489909);
  c = Math.imul(c ^ (c >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & c) + (a >>> 0)).toString(36);
}
// Fusszeile, wie jsPDF sie schreibt: Text in den untersten 14 mm. Dort stehen Datum, Version und Seitenzahl.
const FUSS = /BT\n\/F\d+ [\d.]+ Tf\n[^()<>]*?\n[\d.]+ (\d+(?:\.\d*)?|\.\d+) Td\n[^\n]*Tj\nET/g;
/* Eine Prüfzahl pro Seite. Sie ändert sich nur, wenn sich der Inhalt der Seite ändert: Fusszeile, Links und die Namen,
   unter denen Bilder im PDF liegen, zählen nicht. */
export function seitenMarken(quelle) {
  const { PDFArray, PDFDict, PDFName, PDFRef, PDFRawStream, PDFStream, decodePDFRawStream } = window.PDFLib,
    AUS = new Set(['/Parent', '/Font', '/Length', '/Metadata', '/Annots', '/StructParents', '/Name']),
    text = t => zahl(new TextEncoder().encode(t)),
    bekannt = new Map();
  function marke(o) {
    if (o instanceof PDFRef) {
      const k = o.toString();
      if (!bekannt.has(k)) {
        bekannt.set(k, '');
        bekannt.set(k, marke(quelle.context.lookup(o)));
      }
      return bekannt.get(k);
    }
    if (o instanceof PDFStream) return text(marke(o.dict) + zahl(o.getContents()));
    if (o instanceof PDFDict)
      return text(
        o
          .entries()
          .map(([k, w]) => [k.toString(), w])
          .filter(([k]) => !AUS.has(k))
          .sort((a, b) => (a[0] < b[0] ? -1 : 1))
          .map(([k, w]) => k + marke(w))
          .join()
      );
    if (o instanceof PDFArray) return text(o.asArray().map(marke).join());
    return String(o);
  }
  return quelle.getPages().map(s => {
    const n = s.node,
      c = n.Contents(),
      bilder = n.Resources()?.lookup(PDFName.of('XObject')),
      inhalt = (c instanceof PDFArray ? c.asArray().map((_, i) => c.lookup(i)) : c ? [c] : [])
        .map(x =>
          new TextDecoder('latin1').decode(x instanceof PDFRawStream ? decodePDFRawStream(x).decode() : x.getContents())
        )
        .join('\n')
        .replace(FUSS, (t, y) => (+y < 39.7 ? '' : t))
        .replace(/\/([^\s/<>()[\]]+)\s+Do\b/g, (t, k) => {
          const b = bilder?.get(PDFName.of(k));
          return b ? marke(b) : t;
        });
    return text([marke(n.MediaBox()), n.Rotate()?.toString(), inhalt].join('|'));
  });
}
