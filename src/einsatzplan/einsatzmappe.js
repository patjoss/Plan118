/* ---------- Einsatzmappe: ein PDF pro Ortschaft mit Karte, Adressliste und allen Dossiers ---------- */
import { hinweisAuf } from '../gemeinsam/lizenz.js';
import { X0, X1 } from './blatt.js';
import { anhangZeile } from './dokumente.js';
import { PDFDocument, PDFName, dossierDatei, holeDatei, ordnerHandle } from './dossier.js';
import { seitenLinks } from '../gemeinsam/pdfseiten.js';
import { sauber } from '../gemeinsam/dateiname.js';
import { $, datumCH, frage, heute, jsPDF, lauf, melde } from './grund.js';
import { KARTE_PT, KARTE_PX } from './grundkarten.js';
import { karteBild } from './kartenbild.js';
import { ortVon } from './ortsordner.js';
import { adressen, hier, natuerlich, unveraendert, zielBereit, legeAb } from './planliste.js';
import { adrVgl } from './plansuche.js';
import { planOrt } from './uebersichtskarte.js';
import { WELT, mx, my } from './zeichenflaeche/ansicht.js';
import { zustand } from './zustand.js';
import { epNr, kurzNr, logoIn, orgName, orgRgb, orgSchrift } from '../teile/organisation.js';

const mappeDatei = ort => `Einsatzmappe_${ort}.pdf`;
// Mitte und Zoom, damit alle Punkte auf ein Bild von KARTE_PX x h Pixel passen
function mappeKarte(orte, h) {
  const x = orte.map(o => mx(o[0])),
    y = orte.map(o => my(o[1])),
    x0 = Math.min(...x),
    x1 = Math.max(...x),
    y0 = Math.min(...y),
    y1 = Math.max(...y),
    rand = 70;
  const zoom = Math.min(
      17.5,
      Math.log2(Math.min((KARTE_PX - rand) / Math.max(x1 - x0, 1e-9), (h - rand) / Math.max(y1 - y0, 1e-9)) / 512)
    ),
    [lon] = [((x0 + x1) / 2) * 360 - 180],
    lat = (Math.atan(Math.sinh(Math.PI * (1 - (y0 + y1)))) * 180) / Math.PI;
  return { lon, lat, zoom, basis: 'hell', hydranten: false, hausnummern: false, symbole: [] };
}
// Rückt Nummern auseinander, die sich auf der Karte überdecken. Ein Strich zeigt auf den richtigen Ort.
function mappeVerteilen(l, b, h) {
  const p = l.map(q => ({ ...q, ax: q.x, ay: q.y }));
  for (let r = 0; r < 300; r++) {
    let ruhig = true;
    for (let i = 0; i < p.length; i++)
      for (let j = i + 1; j < p.length; j++) {
        const a = p[i],
          c = p[j],
          dx = c.x - a.x,
          dy = c.y - a.y,
          ox = 19 - Math.abs(dx),
          oy = 11 - Math.abs(dy);
        if (ox <= 0 || oy <= 0) continue;
        ruhig = false;
        if (oy <= ox) {
          const s = (dy || (i % 2 ? 1 : -1)) > 0 ? oy / 2 : -oy / 2;
          a.y -= s;
          c.y += s;
        } else {
          const s = (dx || 1) > 0 ? ox / 2 : -ox / 2;
          a.x -= s;
          c.x += s;
        }
      }
    for (const a of p) {
      a.x = Math.max(10, Math.min(b - 10, a.x));
      a.y = Math.max(7, Math.min(h - 20, a.y));
    }
    if (ruhig) break;
  }
  return p;
}
// Kern: alles bis zum 2,5-fachen des mittleren Abstands vom Ortskern. Der Rest gilt als abgelegen.
function mappeTeilen(l) {
  if (l.length < 8) return l.length ? [l] : [];
  const mitte = a => [...a].sort((x, y) => x - y)[a.length >> 1],
    X = l.map(e => mx(planOrt(e.p)[0])),
    Y = l.map(e => my(planOrt(e.p)[1])),
    x = mitte(X),
    y = mitte(Y),
    r = l.map((_, i) => Math.hypot(X[i] - x, Y[i] - y)),
    g = mitte(r) * 2.5;
  const fern = l.filter((_, i) => r[i] > g);
  return fern.length ? [l.filter((_, i) => r[i] <= g), fern] : [l];
}
const { PDFString, PDFHexString, PDFArray, PDFNumber } = PDFLib;
// Name des Anhangs: Adresse zuerst, damit man ihn auch in der Anhangsliste der App findet
const mappeAnhang = p => sauber(`${p.strasse.trim()} (${p.nr})`) + '.pdf';
// Bringt eine Seite auf A4 hoch: vollständig eingepasst, nichts wird abgeschnitten, Anmerkungen bleiben.
// Verschoben wird der Seitenrahmen statt des Inhalts, darum stimmen auch gedrehte Seiten und Anmerkungen.
function mappeA4(s) {
  const M = s.getMediaBox(),
    K = s.getCropBox(),
    x = Math.max(M.x, K.x),
    y = Math.max(M.y, K.y),
    w = Math.min(M.x + M.width, K.x + K.width) - x,
    h = Math.min(M.y + M.height, K.y + K.height) - y,
    dreh = ((s.getRotation().angle % 360) + 360) % 360,
    quer = dreh % 180 !== 0;
  const B = 595.28,
    H = 841.89,
    oben = 56,
    f = Math.min((B - 40) / (quer ? h : w), (H - oben - 14) / (quer ? w : h)),
    L = (B - (quer ? h : w) * f) / 2,
    pw = quer ? H : B,
    ph = quer ? B : H;
  const ox = dreh === 0 ? L : dreh === 90 ? oben : dreh === 180 ? B - L - w * f : H - oben - w * f,
    oy = dreh === 0 ? H - oben - h * f : dreh === 90 ? L : dreh === 180 ? oben : B - L - h * f,
    mx = x * f - ox,
    my = y * f - oy;
  const c = s.doc.context,
    alt = s.node.Contents(),
    teile = alt instanceof PDFArray ? alt.asArray() : alt ? [s.node.get(PDFName.of('Contents'))] : [],
    strom = o => c.register(c.contentStream(o)),
    { pushGraphicsState, popGraphicsState, rectangle, clip, endPath, concatTransformationMatrix } = PDFLib;
  s.node.set(
    PDFName.of('Contents'),
    c.obj([
      strom([
        pushGraphicsState(),
        rectangle(x * f, y * f, w * f, h * f),
        clip(),
        endPath(),
        concatTransformationMatrix(f, 0, 0, f, 0, 0)
      ]),
      ...teile,
      strom([popGraphicsState()])
    ])
  );
  s.scaleAnnotations(f, f);
  for (const k of ['BleedBox', 'TrimBox', 'ArtBox', 'UserUnit']) s.node.delete(PDFName.of(k));
  s.setMediaBox(mx, my, pw, ph);
  s.setCropBox(mx, my, pw, ph);
  // Rechnet eine Stelle auf der sichtbaren Seite (von links, von oben) in die Koordinaten der Seite um
  const v = (a, b) =>
    dreh === 0
      ? [mx + a, my + H - b]
      : dreh === 90
        ? [mx + b, my + a]
        : dreh === 180
          ? [mx + B - a, my + b]
          : [mx + H - b, my + B - a];
  return {
    feld: (a, b, w, h) => {
      const [p, q] = [v(a, b), v(a + w, b + h)];
      return {
        x: Math.min(p[0], q[0]),
        y: Math.min(p[1], q[1]),
        width: Math.abs(p[0] - q[0]),
        height: Math.abs(p[1] - q[1])
      };
    },
    text: (t, a, b, o) => {
      const [x, y] = v(a, b);
      s.drawText(t, { x, y, rotate: PDFLib.degrees(dreh), ...o });
    }
  };
}

// art: 'anhang' hängt die Dossiers als Dateien an, 'seiten' fügt ihre Seiten hinten an
async function mappeBauen(ort, liste, art, schritt) {
  const aus = await PDFDocument.create(),
    da = [],
    fehlt = [];
  for (const [i, p] of liste.entries()) {
    if (zustand.abbruch) return null;
    schritt(i, p);
    try {
      const v = p.veroeffentlicht,
        f =
          v && hier(p) ? await holeDatei(await ordnerHandle(v.ordner, false, zustand.ziel), dossierDatei(p.nr)) : null;
      if (!f || !f.size) {
        fehlt.push(p);
        continue;
      }
      const bytes = new Uint8Array(await f.arrayBuffer());
      if (art === 'anhang') {
        da.push({ p, bytes });
        continue;
      }
      const q = await PDFDocument.load(bytes),
        seiten = await aus.copyPages(q, q.getPageIndices());
      da.push({ p, seiten, ziele: seitenLinks(q, seiten) });
    } catch (e) {
      if (e.name !== 'NotFoundError') throw e;
      fehlt.push(p);
    }
  }
  if (!da.length) return { n: 0, fehlt };
  const d = new jsPDF({ unit: 'pt', format: 'a4', compress: true }),
    felder = [],
    T = (t, x, y, g = 'normal', s = 10, f = 0, o) => {
      d.setFont('helvetica', g);
      d.setFontSize(s);
      d.setTextColor(f);
      d.text(t, x, y, o);
    },
    kurz = (t, b) => d.splitTextToSize(t || '', b)[0] || '';
  let seite = -1;
  const neueSeite = () => {
    if (++seite) d.addPage();
    logoIn(d, 37, 21, 49, 60.5);
    T(orgName(), 560, 57, 'bold', 13.5, 0, { align: 'right' });
    T('Einsatzmappe', 560, 71, 'normal', 12, 0, { align: 'right' });
    hinweisAuf(d, 298.5, 829.5);
    d.setFillColor(0);
    d.rect(X0, 96, 522, 30, 'F');
    T(ort, X0 + 10, 117, 'bold', 17, 255);
    T(`${da.length} Objekte, erstellt am ${datumCH(heute())}`, X1 - 10, 116, 'normal', 11, 255, { align: 'right' });
  };
  const KH = 640,
    h = Math.round((KARTE_PX * KH) / KARTE_PT),
    karten = mappeTeilen(da.filter(x => planOrt(x.p)));
  const karte = async (teil, hinweis) => {
    neueSeite();
    const k = mappeKarte(
        teil.map(x => planOrt(x.p)),
        h
      ),
      b = await karteBild({ karte: k }, KH),
      f = KARTE_PT / KARTE_PX;
    if (b.fehler) throw new Error('Die Karte konnte nicht vollständig geladen werden. Bitte nochmals versuchen.');
    d.addImage(b.bild, 'JPEG', X0, 136, 522, KH);
    d.setDrawColor(0);
    d.setLineWidth(0.75);
    d.rect(X0, 136, 522, KH);
    const l = mappeVerteilen(
      teil.map(e => {
        const o = planOrt(e.p);
        return {
          e,
          x: ((mx(o[0]) - mx(k.lon)) * WELT(k.zoom) + KARTE_PX / 2) * f,
          y: ((my(o[1]) - my(k.lat)) * WELT(k.zoom) + h / 2) * f
        };
      }),
      522,
      KH
    );
    d.setDrawColor(...orgRgb());
    d.setFillColor(...orgRgb());
    for (const q of l) {
      d.setLineWidth(0.6);
      d.line(X0 + q.ax, 136 + q.ay, X0 + q.x, 136 + q.y);
      d.circle(X0 + q.ax, 136 + q.ay, 1.3, 'F');
    }
    for (const q of l) {
      d.setFillColor(...orgRgb());
      d.setDrawColor(255);
      d.setLineWidth(0.5);
      d.roundedRect(X0 + q.x - 8.5, 136 + q.y - 4.8, 17, 9.6, 2, 2, 'FD');
      T(kurzNr(q.e.p.nr), X0 + q.x, 136 + q.y + 2.6, 'bold', 7.5, orgSchrift(), { align: 'center' });
      felder.push({ k: seite, x: X0 + q.x - 9.5, y: 136 + q.y - 5.5, b: 19, h: 11, e: q.e });
    }
    T(hinweis, X0, 792, 'normal', 9, 60);
  };
  // Seite 1: Karte. Ab Seite 2: Liste nach Adresse. Abgelegene Objekte stehen auf einer Karte am Schluss, damit das Dorf gross genug bleibt.
  if (karten.length)
    await karte(
      karten[0],
      'Nummer antippen, um das Dossier zu öffnen.' + (karten[1] ? ' Abgelegene Objekte: Karte nach der Liste.' : '')
    );
  const z = da.flatMap(e => adressen(e.p).map(a => ({ a, e }))).sort((a, b) => natuerlich(a.a, b.a)),
    reihen = [],
    erste = seite + 1;
  let y = 999;
  for (const r of z) {
    if (y > 785) {
      neueSeite();
      y = 146;
      T('Adresse', X0 + 6, y, 'bold', 9.5);
      T('Objekt', X0 + 196, y, 'bold', 9.5);
      T(
        'Nummer',
        art === 'anhang' ? X1 - 6 : X0 + 412,
        y,
        'bold',
        9.5,
        0,
        art === 'anhang' ? { align: 'right' } : undefined
      );
      if (art !== 'anhang') T('Seite', X1 - 6, y, 'bold', 9.5, 0, { align: 'right' });
      d.setDrawColor(0);
      d.setLineWidth(0.75);
      d.line(X0, y + 5, X1, y + 5);
      y += 20;
    }
    reihen.push({ r, seite, y });
    felder.push({ k: seite, x: X0, y: y - 12, b: 522, h: 18, e: r.e });
    y += 18;
  }
  if (karten[1]) await karte(karten[1], 'Abgelegene Objekte. Nummer antippen, um das Dossier zu öffnen.');
  let nr = seite + 2;
  if (art !== 'anhang')
    for (const x of da) {
      x.nr = nr;
      nr += x.seiten.length;
    }
  for (const { r, seite, y } of reihen) {
    d.setPage(seite + 1);
    T(kurz(r.a, 184), X0 + 6, y, 'bold', 10.5);
    T(kurz(r.e.p.name, 208), X0 + 196, y, 'normal', 10.5);
    if (art === 'anhang') T(epNr(r.e.p.nr), X1 - 6, y, 'normal', 10.5, 0, { align: 'right' });
    else {
      T(epNr(r.e.p.nr), X0 + 412, y, 'normal', 10.5);
      T(String(r.e.nr), X1 - 6, y, 'normal', 10.5, 0, { align: 'right' });
    }
    d.setDrawColor(210);
    d.setLineWidth(0.5);
    d.line(X0, y + 5.5, X1, y + 5.5);
  }
  const vorn = await PDFDocument.load(d.output('arraybuffer'));
  (await aus.copyPages(vorn, vorn.getPageIndices())).forEach(s => aus.addPage(s));
  const c = aus.context,
    link = (s, x, y, b, h, mehr) => {
      const H = s.getHeight();
      s.node.addAnnot(
        c.register(
          c.obj({ Type: 'Annot', Subtype: 'Link', Rect: [x, H - y - h, x + b, H - y], Border: [0, 0, 0], ...mehr })
        )
      );
    },
    zu = s => ({ Dest: [s.ref, PDFName.of('Fit')] });
  if (art === 'anhang') {
    const namen = [];
    for (const x of [...da].map(x => ({ ...x, name: mappeAnhang(x.p) })).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const strom = c.register(
          c.stream(x.bytes, { Type: 'EmbeddedFile', Subtype: 'application/pdf', Params: { Size: x.bytes.length } })
        ),
        name = PDFHexString.fromText(x.name);
      namen.push(
        name,
        c.register(
          c.obj({
            Type: 'Filespec',
            F: PDFString.of(x.name.replace(/[^\x20-\x7e]|[()\\]/g, '_')),
            UF: name,
            Desc: PDFHexString.fromText(x.p.name || x.name),
            EF: { F: strom, UF: strom }
          })
        )
      );
    }
    aus.catalog.set(PDFName.of('Names'), c.obj({ EmbeddedFiles: { Names: namen } }));
    // Als Portfolio gekennzeichnet, weil Acrobat auf dem iPad Anhänge nur dann anbietet. «H» zeigt trotzdem zuerst die Karte.
    aus.catalog.set(PDFName.of('Collection'), c.obj({ Type: 'Collection', View: 'H' }));
    for (const f of felder)
      link(aus.getPage(f.k), f.x, f.y, f.b, f.h, {
        A: {
          Type: 'Action',
          S: 'GoToE',
          NewWindow: true,
          D: [PDFNumber.of(0), PDFName.of('Fit')],
          T: { R: 'C', N: PDFHexString.fromText(mappeAnhang(f.e.p)) }
        }
      });
  } else {
    const fett = await aus.embedFont('Helvetica-Bold'),
      normal = await aus.embedFont('Helvetica'),
      grau = PDFLib.rgb(0.35, 0.35, 0.35),
      knopf = { borderWidth: 0.75, color: PDFLib.rgb(1, 1, 1), borderColor: PDFLib.rgb(0, 0, 0) };
    const passt = (t, font, g, b) => {
      t = [...t]
        .filter(z => {
          try {
            font.encodeText(z);
            return true;
          } catch {
            return false;
          }
        })
        .join('');
      while (t && font.widthOfTextAtSize(t, g) > b) t = t.slice(0, -1);
      return t;
    };
    for (const x of da) {
      const { p, seiten, ziele } = x,
        eigene = ziele[1] ?? seiten.length;
      // Der Name des Anhangs ist nur sicher, wenn alle Anhänge im Dossier sind und der Plan seither gleich blieb
      const namen =
        unveraendert(p) && ziele.length - 1 === p.anhaenge.length ? p.anhaenge.map(a => anhangZeile(a, p)) : [];
      for (const [i, s] of seiten.entries()) {
        aus.addPage(s);
        const F = i < eigene ? null : mappeA4(s),
          box = (t, a, b, w, h, ziel) => {
            const H = s.getHeight(),
              r = F ? F.feld(a, b, w, h) : { x: a, y: H - b - h, width: w, height: h },
              o = { size: 10.5, font: fett };
            s.drawRectangle({ ...r, ...knopf });
            F ? F.text(t, a + 9, b + h / 2 + 4, o) : s.drawText(t, { x: a + 9, y: H - b - h / 2 - 4, ...o });
            s.node.addAnnot(
              c.register(
                c.obj({
                  Type: 'Annot',
                  Subtype: 'Link',
                  Rect: [r.x - 4, r.y - 4, r.x + r.width + 4, r.y + r.height + 4],
                  Border: [0, 0, 0],
                  ...zu(ziel)
                })
              )
            );
          };
        if (!F) {
          box('Verzeichnis', 100, 38, 78, 24, aus.getPage(erste));
          continue;
        }
        box('Verzeichnis', 20, 16, 78, 26, aus.getPage(erste));
        box('Dossier', 106, 16, 58, 26, seiten[0]);
        F.text(passt(p.strasse.trim() + (p.name ? ', ' + p.name : ''), fett, 12, 390), 176, 27, {
          size: 12,
          font: fett
        });
        let k = 0;
        while (k + 1 < ziele.length && ziele[k + 1] <= i) k++;
        const n = (ziele[k + 1] ?? seiten.length) - ziele[k];
        F.text(
          passt(
            [epNr(p.nr), namen[k - 1], n > 1 ? `Blatt ${i - ziele[k] + 1} von ${n}` : ''].filter(Boolean).join(', '),
            normal,
            9.5,
            390
          ),
          176,
          40,
          { size: 9.5, font: normal, color: grau }
        );
      }
    }
    for (const f of felder) link(aus.getPage(f.k), f.x, f.y, f.b, f.h, zu(aus.getPage(f.e.nr - 1)));
  }
  aus.catalog.set(PDFName.of('PageLayout'), PDFName.of('SinglePage'));
  aus.setTitle(`Einsatzmappe ${ort}`);
  return { n: da.length, fehlt, blob: new Blob([await aus.save()], { type: 'application/pdf' }) };
}
const mappeFragen = () =>
  new Promise(r => {
    const w = $('d-mappe'),
      alt = localStorage.getItem('mappeArt') === 'anhang' ? 'anhang' : 'seiten';
    w.querySelector(`[value=${alt}]`).checked = true;
    $('m-text').textContent =
      `Pro Ortschaft entsteht ein PDF: zuerst die Karte, dann die Liste nach Adresse, dazu alle veröffentlichten Dossiers. Es kommt in den Ordner «${zustand.ziel.name}» und ersetzt die bisherige Einsatzmappe.`;
    w.returnValue = '';
    w.onclose = () => {
      const a = w.returnValue === 'ja' ? w.querySelector('[name=mappe]:checked').value : null;
      if (a) localStorage.setItem('mappeArt', a);
      r(a);
    };
    w.showModal();
  });
async function einsatzmappe() {
  await zielBereit();
  const orte = new Map();
  for (const p of [...zustand.plaene].sort(adrVgl)) {
    if (!p.ort.trim()) continue;
    const o = ortVon(p);
    if (!orte.has(o)) orte.set(o, []);
    orte.get(o).push(p);
  }
  if (!orte.size) throw new Error('Es gibt noch keine Einsatzpläne.');
  const art = await mappeFragen();
  if (!art) return;
  const fertig = [],
    offen = [];
  zustand.abbruch = false;
  $('p-abbruch').disabled = false;
  $('p-text').textContent = 'Einsatzmappe wird erstellt …';
  $('d-lauf').showModal();
  try {
    for (const [o, l] of orte) {
      const m = await mappeBauen(o, l, art, (i, p) => {
        $('p-text').textContent = `Einsatzmappe ${o}: ${i + 1} von ${l.length}, ${epNr(p.nr)} ${p.name}`;
        $('p-balken').max = l.length;
        $('p-balken').value = i;
      });
      if (!m) break;
      offen.push(...m.fehlt.map(p => p.nr));
      if (m.blob) {
        $('p-text').textContent = `Einsatzmappe ${o} wird gespeichert …`;
        await legeAb(zustand.ziel, mappeDatei(o), m.blob);
        fertig.push(`${mappeDatei(o)} (${m.n} Dossiers, ${Math.max(1, Math.round(m.blob.size / 1e6))} MB)`);
      }
    }
  } finally {
    $('d-lauf').close();
  }
  const text =
    (zustand.abbruch ? 'Abgebrochen. ' : '') +
    (fertig.length ? `Gespeichert in «${zustand.ziel.name}»: ${fertig.join(', ')}.` : 'Keine Einsatzmappe erstellt.');
  if (offen.length)
    frage(`${text} Nicht enthalten, weil noch nicht veröffentlicht: ${offen.join(', ')}.`, 'Verstanden');
  else melde(text);
}

export function einrichten() {
  $('m-ja').onclick = () => $('d-mappe').close('ja');

  $('m-nein').onclick = () => $('d-mappe').close('');

  $('b-mappe').onclick = lauf(einsatzmappe);
}
