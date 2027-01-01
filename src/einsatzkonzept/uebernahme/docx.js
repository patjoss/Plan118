/* ---------- Word-Datei lesen ----------
   Liefert den Inhalt als Liste in der Reihenfolge des Dokuments. Absatz: text, fett, gross, ebene, liste, bilder.
   Tabelle: zeilen mit Zellen, jede wieder eine solche Liste. */
const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
  A = 'http://schemas.openxmlformats.org/drawingml/2006/main',
  R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
  WP = 'http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing',
  WPS = 'http://schemas.microsoft.com/office/word/2010/wordprocessingShape',
  WPG = 'http://schemas.microsoft.com/office/word/2010/wordprocessingGroup',
  MC = 'http://schemas.openxmlformats.org/markup-compatibility/2006',
  VML = 'urn:schemas-microsoft-com:vml';
const BILDARTEN = {
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    gif: 'image/gif',
    bmp: 'image/bmp',
    webp: 'image/webp',
    svg: 'image/svg+xml'
  },
  // Word schreibt Masse in EMU, 635 davon sind ein Zwanzigstelpunkt
  TWIP = 635,
  ZELLRAND = 216;

const kinder = (e, n) => [...(e?.children || [])].filter(k => k.namespaceURI === W && k.localName === n),
  kind = (e, n) => kinder(e, n)[0],
  attr = (e, n) => e?.getAttributeNS(W, n) ?? undefined,
  wert = (e, n) => attr(kind(e, n), 'val'),
  tief = (e, ns, n) => e?.getElementsByTagNameNS(ns, n)[0],
  zahlen = (e, ...n) => n.map(x => +(e?.getAttribute(x) || 0)),
  // «b» ohne Wert heisst fett, «b» mit 0 heisst ausdrücklich nicht fett
  schalter = e => e && !['0', 'false', 'none'].includes(attr(e, 'val'));

// Alles in einem Absatz, aber ohne den Ersatz für alte Programme, Gelöschtes und den Inhalt von Textfeldern
function* inhalt(e) {
  for (const k of e.children) {
    if (k.namespaceURI === MC && k.localName === 'AlternateContent') {
      yield* inhalt([...k.children].find(c => c.localName === 'Choice') || k);
      continue;
    }
    if (k.namespaceURI === W && ['del', 'moveFrom', 'pPr', 'rPr'].includes(k.localName)) continue;
    yield k;
    if (!(k.namespaceURI === W && k.localName === 'txbxContent')) yield* inhalt(k);
  }
}
const absatztext = p =>
  [...inhalt(p)]
    .filter(k => k.namespaceURI === W && k.localName === 't')
    .map(k => k.textContent)
    .join('');

function stile(xml) {
  const je = Object.fromEntries([...(xml?.getElementsByTagNameNS(W, 'style') || [])].map(s => [attr(s, 'styleId'), s])),
    // Was ein Stil nicht selbst sagt, erbt er
    suche = (id, f) => {
      for (let s = je[id], i = 0; s && i < 12; s = je[wert(s, 'basedOn')], i++) {
        const v = f(s);
        if (v !== undefined) return v;
      }
      return undefined;
    },
    standard = Object.keys(je).find(k => attr(je[k], 'default') === '1' && attr(je[k], 'type') === 'paragraph');
  return {
    name: id => wert(je[id], 'name') || '',
    suche: (id, f) => suche(id || standard, f),
    grad: +wert(kind(kind(kind(xml?.documentElement, 'docDefaults'), 'rPrDefault'), 'rPr'), 'sz') || 20
  };
}
function listen(xml) {
  const formate = {};
  for (const n of xml?.getElementsByTagNameNS(W, 'num') || []) {
    const ab = [...xml.getElementsByTagNameNS(W, 'abstractNum')].find(
      x => attr(x, 'abstractNumId') === wert(n, 'abstractNumId')
    );
    formate[attr(n, 'numId')] = Object.fromEntries(
      kinder(ab, 'lvl').map(l => [+attr(l, 'ilvl'), [wert(l, 'numFmt'), wert(l, 'lvlText') || '']])
    );
  }
  return (id, tiefe) => formate[id]?.[tiefe];
}

/* ---------- Zeichnungen über einem Bild ---------- */
// Word dreht und spiegelt um die Mitte und merkt sich das ungedrehte Rechteck
function drehen(x, b, h) {
  const w = ((+(x?.getAttribute('rot') || 0) / 60000) * Math.PI) / 180,
    fh = x?.getAttribute('flipH') === '1',
    fv = x?.getAttribute('flipV') === '1';
  return (px, py) => {
    const dx = (fh ? b - px : px) - b / 2,
      dy = (fv ? h - py : py) - h / 2;
    return [b / 2 + dx * Math.cos(w) - dy * Math.sin(w), h / 2 + dx * Math.sin(w) + dy * Math.cos(w)];
  };
}
function form(w, b, h, lage) {
  const art = tief(w, A, 'prstGeom')?.getAttribute('prst') || '',
    d = drehen(tief(tief(w, WPS, 'spPr') || w, A, 'xfrm'), b, h),
    pt = (x, y) => lage(...d(x, y)),
    ln = tief(w, A, 'ln'),
    farbe = tief(
      [...(ln?.children || [])].find(c => c.localName === 'solidFill'),
      A,
      'srgbClr'
    )?.getAttribute('val'),
    text = [...w.getElementsByTagNameNS(W, 'p')]
      .map(p => absatztext(p).trim())
      .filter(Boolean)
      .join('\n'),
    f = { text, farbe: farbe ? '#' + farbe.toLowerCase() : '' };
  if (/^(line|(straight|bent|curved)Connector\d)$/.test(art)) {
    const spitze = n => !['', 'none'].includes(tief(ln, A, n)?.getAttribute('type') || '');
    f.linien = [[pt(0, 0), pt(b, h)]];
    f.pfeil = spitze('tailEnd') || spitze('headEnd');
    if (spitze('headEnd') && !spitze('tailEnd')) f.linien[0].reverse();
  } else if (/^(down|up|left|right)Arrow$/.test(art) && !text) {
    const m = { down: [0.5, 0, 0.5, 1], up: [0.5, 1, 0.5, 0], right: [0, 0.5, 1, 0.5], left: [1, 0.5, 0, 0.5] }[
      art.replace('Arrow', '')
    ];
    f.linien = [[pt(b * m[0], h * m[1]), pt(b * m[2], h * m[3])]];
    f.pfeil = true;
  } else if (art === 'mathMultiply') {
    f.linien = [
      [pt(b * 0.2, h * 0.2), pt(b * 0.8, h * 0.8)],
      [pt(b * 0.8, h * 0.2), pt(b * 0.2, h * 0.8)]
    ];
  } else if (text) {
    f.mitte = pt(b / 2, h / 2);
    if (/Callout/.test(art)) {
      const g = Object.fromEntries(
        [...w.getElementsByTagNameNS(A, 'gd')].map(x => [
          x.getAttribute('name'),
          +(x.getAttribute('fmla') || '').slice(4) / 1e5
        ])
      );
      f.ziel = /^(borderC|c|accentC)allout/i.test(art)
        ? pt(b * (g.adj4 ?? -0.38333), h * (g.adj3 ?? 1.125))
        : pt(b * (0.5 + (g.adj1 ?? -0.20833)), h * (0.5 + (g.adj2 ?? 0.625)));
    }
  }
  return f;
}
// Liefert die Formen eines Ankers. null heisst: Die Lage lässt sich nicht auf den Absatz beziehen.
function formen(k) {
  const ort = n => {
      const o = tief(k, WP, n),
        p = tief(o, WP, 'posOffset');
      return [o?.getAttribute('relativeFrom'), p && +p.textContent];
    },
    [hv, x0] = ort('positionH'),
    [vv, y0] = ort('positionV'),
    [b, h] = zahlen(tief(k, WP, 'extent'), 'cx', 'cy'),
    frei = !['column', 'margin'].includes(hv) || vv !== 'paragraph' || x0 == null || y0 == null,
    gruppe = tief(k, WPG, 'wgp'),
    gx = tief(tief(gruppe, WPG, 'grpSpPr'), A, 'xfrm'),
    [cx, cy] = zahlen(tief(gx, A, 'chOff'), 'x', 'y'),
    [cb, ch] = zahlen(tief(gx, A, 'chExt'), 'cx', 'cy');
  return [...k.getElementsByTagNameNS(WPS, 'wsp')].map(w => {
    // Eine Gruppe in einer Gruppe hat noch einmal eigene Masse, das ist selten
    const tiefer = gruppe && w.parentElement !== gruppe;
    let f;
    if (gruppe) {
      const x = tief(tief(w, WPS, 'spPr') || w, A, 'xfrm'),
        [ox, oy] = zahlen(tief(x, A, 'off'), 'x', 'y'),
        [eb, eh] = zahlen(tief(x, A, 'ext'), 'cx', 'cy');
      f = form(w, eb, eh, (px, py) => [x0 + ((ox + px - cx) * b) / (cb || 1), y0 + ((oy + py - cy) * h) / (ch || 1)]);
    } else f = form(w, b, h, (px, py) => [x0 + px, y0 + py]);
    return frei || tiefer ? { text: f.text } : f;
  });
}

export function docxLesen(bytes) {
  let z;
  try {
    z = fflate.unzipSync(bytes, {
      filter: f =>
        /^word\/((document|styles|numbering)\.xml|_rels\/document\.xml\.rels|media\/)/.test(f.name) &&
        f.originalSize < 100e6
    });
  } catch {
    throw new Error('Diese Datei lässt sich nicht lesen. Ist sie beschädigt oder mit einem Kennwort geschützt?');
  }
  const xml = n => {
      if (!z[n]) return null;
      const d = new DOMParser().parseFromString(new TextDecoder().decode(z[n]), 'application/xml');
      return d.getElementsByTagName('parsererror').length ? null : d;
    },
    dok = xml('word/document.xml'),
    koerper = tief(dok, W, 'body');
  if (!koerper) throw new Error('Diese Datei ist kein Word-Dokument.');
  const ziele = Object.fromEntries(
      [...(xml('word/_rels/document.xml.rels')?.documentElement.children || [])].map(r => [
        r.getAttribute('Id'),
        r.getAttribute('Target')
      ])
    ),
    stil = stile(xml('word/styles.xml')),
    liste = listen(xml('word/numbering.xml')),
    abschnitte = [...dok.getElementsByTagNameNS(W, 'sectPr')].map(x => {
      const [g, m] = [kind(x, 'pgSz'), kind(x, 'pgMar')],
        v = (e, n) => +(attr(e, n) || 0);
      return [x, (v(g, 'w') - v(m, 'left') - v(m, 'right')) * TWIP];
    }),
    // Breite des Textes auf der Seite, auf der der Absatz steht
    seitenbreite = e =>
      abschnitte.find(([x]) => e.contains(x) || e.compareDocumentPosition(x) & Node.DOCUMENT_POSITION_FOLLOWING)?.[1] ||
      5760720;

  const bilddatei = id => {
    const n = 'word/' + (ziele[id] || '').replace(/^\/?(word\/)?/, ''),
      endung = n.split('.').pop().toLowerCase();
    return z[n] && BILDARTEN[endung]
      ? { datei: new Blob([z[n]], { type: BILDARTEN[endung] }) }
      : { fehlt: z[n] ? `im Format «${endung}»` : 'das nur verknüpft ist' };
  };
  const bilderVon = (p, platz) => {
    const bilder = [],
      alle = [];
    for (const k of inhalt(p)) {
      if (k.namespaceURI === VML && k.localName === 'imagedata') bilder.push(bilddatei(k.getAttributeNS(R, 'id')));
      if (k.namespaceURI !== WP || !['inline', 'anchor'].includes(k.localName)) continue;
      for (const blip of k.getElementsByTagNameNS(A, 'blip')) {
        let [b, h] = zahlen(tief(k, WP, 'extent'), 'cx', 'cy');
        const x = tief(k, A, 'xfrm'),
          dreh = Math.round(+(x?.getAttribute('rot') || 0) / 5400000) % 4,
          ab = n => +(tief(tief(k, WP, n), WP, 'posOffset')?.textContent || 0);
        if (dreh % 2) [b, h] = [h, b];
        bilder.push({
          ...bilddatei(blip.getAttributeNS(R, 'embed')),
          b,
          h,
          dreh,
          spiegel: ['flipH', 'flipV'].map(n => (x?.getAttribute(n) === '1' ? -1 : 1)),
          schnitt: zahlen(tief(blip.parentElement, A, 'srcRect'), 'l', 't', 'r', 'b').map(v => Math.max(0, v / 1e5)),
          ort: k.localName === 'anchor' ? [ab('positionH'), ab('positionV')] : null,
          formen: []
        });
      }
      if (k.localName === 'anchor') alle.push(...formen(k));
    }
    // Zeichnungen gehören auf das erste Bild im gleichen Absatz
    const b = bilder.find(x => x.datei && x.b && x.h),
      e = kind(p, 'pPr'),
      jc = wert(e, 'jc') || stil.suche(wert(e, 'pStyle'), s => wert(kind(s, 'pPr'), 'jc')),
      offen = alle.filter(f => {
        const punkte = f.linien?.flat() || (f.mitte ? [f.mitte] : []);
        if (!b || !punkte.length) return true;
        const x0 = b.ort ? b.ort[0] : jc === 'center' ? (platz - b.b) / 2 : /^(right|end)$/.test(jc) ? platz - b.b : 0,
          an = ([x, y]) => [(x - x0) / b.b, (y - (b.ort?.[1] || 0)) / b.h];
        if (!punkte.map(an).every(q => q.every(v => v > -0.15 && v < 1.15))) return true;
        b.formen.push({
          ...f,
          linien: f.linien?.map(l => l.map(an)),
          mitte: f.mitte && an(f.mitte),
          ziel: f.ziel && an(f.ziel)
        });
        return false;
      });
    return { bilder, formen: offen.filter(f => !f.text).length, felder: offen.map(f => f.text).filter(Boolean) };
  };

  const absatz = (p, platz, rahmen) => {
    const e = kind(p, 'pPr'),
      id = wert(e, 'pStyle'),
      nr = kind(e, 'numPr') || stil.suche(id, s => kind(kind(s, 'pPr'), 'numPr')),
      fettStil = !!stil.suche(id, s => schalter(kind(kind(s, 'rPr'), 'b'))),
      gradStil = +stil.suche(id, s => wert(kind(s, 'rPr'), 'sz')) || stil.grad,
      laeufe = [];
    for (const r of inhalt(p)) {
      if (r.namespaceURI !== W || r.localName !== 'r') continue;
      const e = kind(r, 'rPr'),
        t = [...r.children]
          .map(
            c =>
              ({ t: c.textContent, tab: '\t', br: '\n', cr: '\n', noBreakHyphen: '-', sym: '☐' })[
                c.namespaceURI === W ? c.localName : ''
              ] || ''
          )
          .join('');
      if (t && !schalter(kind(e, 'vanish')))
        laeufe.push([t, schalter(kind(e, 'b')) ?? fettStil, +wert(e, 'sz') || gradStil]);
    }
    const voll = laeufe.filter(([t]) => t.trim()),
      fett = !!voll.length && voll.every(l => l[1]),
      tiefe = +(wert(nr, 'ilvl') || 0),
      [fmt, zeichen] = liste(wert(nr, 'numId'), tiefe) || [],
      name = stil.name(id),
      ebene = /^(title|titel)$/i.test(name)
        ? 0
        : ((+/^(?:heading|überschrift) (\d)$/i.exec(name)?.[1] ||
            stil.suche(id, s => {
              const m = /^(?:heading|überschrift) (\d)$/i.exec(wert(s, 'name') || '');
              return m ? +m[1] : undefined;
            })) ??
          null);
    return {
      text: laeufe
        .map(([t, f]) => (f && !fett && t.trim() ? t.replace(/^(\s*)([\s\S]*?)(\s*)$/, '$1**$2**$3') : t))
        .join('')
        .replaceAll('****', '')
        .replace(/[\u0000-\u0008\u000b-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '')
        .replace(/\u00a0/g, ' ')
        .trim(),
      fett,
      gross: Math.max(0, ...voll.map(l => l[2])),
      ebene,
      hinweis: /^hinweis$/i.test(name),
      verzeichnis: /^(toc|verzeichnis) \d/i.test(name),
      liste: fmt && fmt !== 'none' ? (fmt === 'bullet' ? 'punkt' : 'nummer') : '',
      // Kästchen sind Listenzeichen aus Wingdings, meist im Bereich für eigene Zeichen
      kasten: fmt === 'bullet' && /[\uf06f\uf071\uf072\uf0a8❑☐□q]/.test(zeichen),
      tiefe,
      rahmen,
      ...bilderVon(p, platz)
    };
  };
  const tabelle = (t, tiefer) => {
    const oben = [],
      zeilen = kinder(t, 'tr').map(r => {
        let j = 0;
        return kinder(r, 'tc').flatMap(c => {
          const e = kind(c, 'tcPr'),
            n = +(wert(e, 'gridSpan') || 1),
            m = kind(e, 'vMerge'),
            breit = +(attr(kind(e, 'tcW'), 'w') || 0);
          // Senkrecht verbundene Zellen: Der Inhalt gilt für jede Zeile, Bilder kommen nur einmal
          const v =
            m && attr(m, 'val') !== 'restart'
              ? texte(oben[j] || []).map(x => ({ ...x, bilder: [], formen: 0, felder: [] }))
              : lesen(c, Math.max(0, breit - ZELLRAND) * TWIP, true);
          oben[j] = v;
          j += n;
          return [Object.assign(v, { ueber: n }), ...Array.from({ length: n - 1 }, () => [])];
        });
      });
    return {
      tabelle: true,
      tiefer,
      zeilen,
      kopf: schalter(kind(kind(kinder(t, 'tr')[0], 'trPr'), 'tblHeader')) === true,
      breiten: kinder(kind(t, 'tblGrid'), 'gridCol').map(g => +attr(g, 'w') || 1)
    };
  };
  const lesen = (e, platz, rahmen = false) =>
    [...e.children].flatMap(k => {
      if (k.namespaceURI !== W) return [];
      if (k.localName === 'p') return [absatz(k, platz ?? seitenbreite(k), rahmen)];
      if (k.localName === 'tbl') return [tabelle(k, rahmen)];
      if (k.localName === 'sdt') {
        const verzeichnis = /Table of Contents/i.test(attr(tief(k, W, 'docPartGallery'), 'val') || '');
        return verzeichnis ? [] : lesen(kind(k, 'sdtContent') || k, platz, rahmen);
      }
      return ['ins', 'smartTag', 'customXml'].includes(k.localName) ? lesen(k, platz, rahmen) : [];
    });
  return lesen(koerper).filter(t => !t.hinweis && !t.verzeichnis);
}
// Alle Absätze, auch die in Tabellen
export const texte = l => l.flatMap(t => (t.tabelle ? texte(t.zeilen.flat(2)) : [t]));
