/* ---------- PDF ---------- */
import { hinweisAuf } from '../gemeinsam/lizenz.js';
import { druckfein } from '../gemeinsam/druckfein.js';
import { mitBasis } from '../teile/ebenen/grund.js';
import { sichtbar } from './abschnitte.js';
import { REIHE, beiwerk, geordnet, linienFarbe, pfeilLinie, umriss, zeichneBlatt } from './elemente.js';
import { kartenStil } from '../teile/grundkarten.js';
import { ab, masstab, sicht } from './geometrie.js';
import { datumCH, el, ichBin, jsPDF, melde } from './grund.js';
import { ebAuf, ebBlatt } from './kartenebenen.js';
import { BH, BW } from './plan.js';
import { faellig, hydranten, pruefenBis } from './planliste.js';
import { hoeheHolen } from './swisstopo.js';
import { zustand } from './zustand.js';
import { ebenenDruck, ebenenMalen } from '../teile/ebenen/bild.js';
import { fpNr, logoIn, orgName, orgRgb, orgSchrift } from '../teile/organisation.js';
import { SYM, Z } from '../teile/signaturen.js';
import { FLAECHEN, LINIEN } from '../teile/zeichen.js';
import { karteBereit } from '../teile/kartebereit.js';

async function karteBild(b) {
  const F = druckfein(3),
    div = el('div'),
    k = b.karte;
  div.style.cssText = `position:fixed;left:-9000px;top:0;width:${BW}px;height:${BH}px`;
  document.body.append(div);
  let m,
    fehler = 0;
  try {
    m = new maplibregl.Map({
      container: div,
      style: kartenStil(k, BW, BH, F),
      center: [k.lon, k.lat],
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
    ebenenMalen(x, await ebenenDruck(mitBasis(k, b.ebenen), ebBlatt(k), BW * F, F), ebAuf(k));
    zeichneBlatt(x, b);
    beiwerk(x, b);
    return { bild: c.toDataURL('image/jpeg', 0.93), fehler };
  } finally {
    m?.remove();
    div.remove();
  }
}
export function legende(b) {
  const r = new Map(),
    k = b.karte,
    drin = p => {
      const [X, Y] = ab(p, k);
      return X > -5 && Y > -5 && X < BW + 5 && Y < BH + 5;
    };
  for (const e of geordnet().reverse()) {
    if (
      sichtbar(e, b) !== 1 ||
      e.art === 'text' ||
      !(e.pts ? e.pts.some(drin) : drin([sicht(e, b).lon, sicht(e, b).lat]))
    )
      continue;
    const d = e.art === 'sym' ? SYM[e.typ] : e.art === 'linie' ? LINIEN[e.typ] : FLAECHEN[e.typ],
      s = e.art + e.typ + (e.farbe || '') + (e.typ === 'fzg' ? e.text : '');
    if (!r.has(s))
      r.set(s, {
        e,
        name:
          e.typ === 'fzg' && e.text
            ? `Fahrzeug ${e.text}`
            : e.pts && e.text && e.typ !== 'abschnitt' && !LINIEN[e.typ]?.mass
              ? e.text
              : d.name
      });
  }
  if ((b.hydranten && hydranten.some(h => drin(h.p))) || r.has('symhydrant'))
    r.set('symhydrant', { e: { art: 'sym', typ: 'hydrant' }, name: 'Hydrant' });
  const o = [...Object.keys(SYM)];
  return [...r.values()].sort((a, c) => REIHE[c.e.art] - REIHE[a.e.art] || o.indexOf(a.e.typ) - o.indexOf(c.e.typ));
}
function legendenBild(e) {
  const c = el('canvas', { width: 240, height: 144 }),
    x = c.getContext('2d');
  x.scale(4, 4);
  const farbe = linienFarbe0(e);
  if (e.art === 'sym') {
    const d = SYM[e.typ],
      f = Math.min(1, 33 / d.h, 56 / d.w);
    x.translate(30, 18);
    x.scale(f, f);
    d.masse ? Z.stell(x, 32, 18) : d.z(x, { text: e.text ?? d.text });
  } else if (e.art === 'linie') {
    const d = LINIEN[e.typ];
    pfeilLinie(
      x,
      [
        [4, 18],
        [56, 18]
      ],
      farbe,
      d.lw * 1.5,
      d.spitze,
      1.1
    );
    if (d.zeichen) umriss(x, d.zeichen, 19, farbe, 26, 18);
  } else {
    const d = FLAECHEN[e.typ];
    x.setLineDash(d.strich || []);
    Z.poly(
      x,
      [
        [4, 10],
        [30, 3],
        [56, 12],
        [50, 33],
        [10, 31]
      ],
      d.fuell || null,
      farbe,
      d.lw * 1.5
    );
  }
  return c.toDataURL('image/png');
}
const linienFarbe0 = e => (e.pts ? linienFarbe(e) : null);
function plankopf(d, b, nr) {
  const X0 = 17,
    X1 = 1173.55,
    Y = 735,
    H = 90,
    T = (t, x, y, g, s, f = 0, o) => {
      d.setFont('helvetica', g);
      d.setFontSize(s);
      Array.isArray(f) ? d.setTextColor(...f) : d.setTextColor(f);
      d.text(String(t), x, y, o);
    },
    passt = (t, g, s, w, min = 6) => {
      d.setFont('helvetica', g);
      d.setFontSize(s);
      while (s > min && d.getTextWidth(t) > w) d.setFontSize((s -= 0.5));
      return s;
    };
  // Funkleiste: auf einem Abschnittsblatt sind die eigenen Kanäle schwarz hervorgehoben
  const funk = zustand.doc.funk.filter(z => z.name && z.kanal).map(z => ({ ...z })),
    fy = 17,
    fh = 26;
  d.setFillColor(0);
  d.rect(X0, fy, 54, fh, 'F');
  T('FUNK', X0 + 27, fy + 17, 'bold', 12, 255, { align: 'center' });
  if (funk.length) {
    let gr = 11.5,
      br;
    const mess = () =>
      funk.map(z => {
        d.setFont('helvetica', 'normal');
        d.setFontSize(gr);
        const a = d.getTextWidth(z.name + ' ');
        d.setFont('helvetica', 'bold');
        return [a, d.getTextWidth('Kanal ' + z.kanal)];
      });
    const platz = X1 - X0 - 54;
    while ((br = mess()).reduce((n, [a, c]) => n + a + c + 16, 0) > platz && gr > 6) gr -= 0.25;
    const rest = (platz - br.reduce((n, [a, c]) => n + a + c, 0)) / funk.length;
    let x = X0 + 54;
    funk.forEach((z, i) => {
      const w = br[i][0] + br[i][1] + rest,
        eigen = b.abschnitte?.some(i => zustand.doc.abschnitte.find(a => a.id === i)?.funk === z.id);
      eigen ? d.setFillColor(0) : d.setFillColor(228);
      d.setDrawColor(eigen ? 255 : 0);
      d.rect(x, fy, w, fh, 'F');
      T(z.name, x + rest / 2, fy + 17, 'normal', gr, eigen ? 255 : 0);
      T('Kanal ' + z.kanal, x + rest / 2 + br[i][0], fy + 17, 'bold', gr, eigen ? 255 : 0);
      x += w;
      z.x = x;
    });
    d.setDrawColor(255);
    d.setLineWidth(1);
    funk.slice(0, -1).forEach(z => d.line(z.x, fy, z.x, fy + fh));
  }
  // Objekt, Blatt
  d.setDrawColor(0);
  d.setLineWidth(0.75);
  logoIn(d, X0 + 8, Y + 6, 63.5, 78);
  const ox = X0 + 80,
    ow = 424,
    rw = 104;
  d.setFillColor(0);
  d.rect(ox, Y, ow, 46, 'F');
  d.setFillColor(...orgRgb());
  d.rect(ox + ow - rw, Y, rw, 46, 'F');
  T(zustand.doc.name, ox + 10, Y + 22, 'bold', passt(zustand.doc.name, 'bold', 19, ow - rw - 20), 255);
  const adr = `${zustand.doc.strasse}, ${zustand.doc.ort}`;
  T(adr, ox + 10, Y + 38, 'normal', passt(adr, 'normal', 11, ow - rw - 20), 255);
  T('FEUERWEHRPLAN', ox + ow - rw / 2, Y + 14, 'bold', 8.5, orgSchrift(), { align: 'center' });
  T(
    fpNr(zustand.doc.nr).slice(3),
    ox + ow - rw / 2,
    Y + 35,
    'bold',
    passt(fpNr(zustand.doc.nr).slice(3), 'bold', 19, rw - 10),
    orgSchrift(),
    { align: 'center' }
  );
  T(b.titel, ox + 10, Y + 75, 'bold', passt(b.titel, 'bold', 20, ow - 100), 0);
  T(`Blatt ${nr} von ${zustand.doc.blaetter.length}`, ox + ow - 10, Y + 75, 'normal', 11, 0, { align: 'right' });
  // Legende, zeichnet sich aus den Zeichen dieses Blatts
  const lx = ox + ow,
    iw = 218,
    lw = X1 - iw - lx,
    l = legende(b);
  d.line(lx, Y, lx, Y + H);
  T('Legende', lx + 8, Y + 12, 'bold', 8.5);
  hinweisAuf(d, X1 - iw - 6, Y + 12, { align: 'right' });
  let sp = 3,
    ze = 4;
  if (l.length > 12) {
    sp = 4;
    ze = 5;
  }
  if (l.length > 20) {
    sp = 5;
    ze = 6;
  }
  const zh = (H - 19) / ze,
    zw = (lw - 10) / sp,
    ih = Math.min(16, zh - 1.5),
    ib = (ih * 60) / 36;
  l.slice(0, sp * ze).forEach((q, i) => {
    const x = lx + 8 + Math.floor(i / ze) * zw,
      y = Y + 17 + (i % ze) * zh;
    d.addImage(legendenBild(q.e), 'PNG', x, y + (zh - ih) / 2, ib, ih);
    T(q.name, x + ib + 4, y + zh / 2 + 2.8, 'normal', passt(q.name, 'normal', 8.5, zw - ib - 8, 5));
  });
  if (l.length > sp * ze) melde('Auf «' + b.titel + '» haben nicht alle Zeichen in der Legende Platz.', true);
  // Angaben zum Plan
  const ix = X1 - iw,
    zeilen = [
      ['Stand', datumCH(zustand.doc.datum) + (zustand.doc.bearbeitetVon ? ', ' + zustand.doc.bearbeitetVon : '')],
      ['Gezeichnet', zustand.doc.gezeichnet || ichBin() || '-'],
      [
        'Freigabe',
        zustand.doc.freigabe
          ? `${datumCH(zustand.doc.freigabe.datum)}, ${zustand.doc.freigabe.von}`
          : 'Entwurf, nicht freigegeben'
      ],
      [
        'Prüfen bis',
        (() => {
          const t = pruefenBis(zustand.doc);
          return `${String(t.getMonth() + 1).padStart(2, '0')}.${t.getFullYear()}`;
        })()
      ],
      ['Massstab', `1:${Math.round(masstab(b.karte) / 10) * 10} auf A3`]
    ],
    rh = H / zeilen.length;
  if (!zustand.doc.freigabe) {
    d.setFillColor(255, 230, 0);
    d.rect(ix + 62, Y + 2 * rh, iw - 62, rh, 'F');
  }
  if (faellig(zustand.doc)) {
    d.setFillColor(255, 230, 0);
    d.rect(ix + 62, Y + 3 * rh, iw - 62, rh, 'F');
  }
  zeilen.forEach(([a, t], i) => {
    const y = Y + i * rh;
    if (i) d.line(ix, y, X1, y);
    T(a, ix + 6, y + 12.3, 'normal', 8.5, 90);
    T(t, ix + 67, y + 12.3, 'bold', passt(t, 'bold', 9, iw - 72));
  });
  d.line(ix, Y, ix, Y + H);
  d.line(ix + 62, Y, ix + 62, Y + H);
  d.rect(X0, 17, X1 - X0, Y + H - 17);
  d.line(X0, Y, X1, Y);
  d.line(X0, 43, X1, 43);
}
export async function pdfErstellen(blaetter = zustand.doc.blaetter) {
  const d = new jsPDF({ unit: 'pt', format: 'a3', orientation: 'landscape', compress: true });
  d.setProperties({ title: `${fpNr(zustand.doc.nr)} ${zustand.doc.name}`, author: orgName() });
  let fehler = 0;
  for (const [i, b] of blaetter.entries()) {
    if (i) d.addPage('a3', 'landscape');
    melde(`Blatt ${i + 1} von ${blaetter.length} wird gezeichnet …`);
    for (const e of zustand.doc.elemente) if (sichtbar(e, b) && e.hoeheZeigen) await hoeheHolen(e);
    const k = await karteBild(b);
    fehler += k.fehler;
    d.addImage(k.bild, 'JPEG', 17, 43, BW, BH);
    plankopf(d, b, zustand.doc.blaetter.indexOf(b) + 1);
    d.outline.add(null, b.titel, { pageNumber: i + 1 });
  }
  return { blob: d.output('blob'), fehler };
}
