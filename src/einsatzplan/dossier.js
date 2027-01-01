/* ---------- Objektordner, Anhänge und Dossier ---------- */
import { hinweisAuf } from '../gemeinsam/lizenz.js';
import { zielMarke } from '../gemeinsam/ziel.js';
import { pfad } from '../gemeinsam/dateiname.js';
import { leitungSeiten } from './bausteine.js';
import { X0, X1 } from './blatt.js';
import { anhangTitel } from './dokumente.js';
import { $, datumCH, el, heute, jsPDF } from './grund.js';
import { karteBild } from './kartenbild.js';
import { fpDatei, fpDazu } from './fplan.js';
import { kontakteText } from './kontaktliste.js';
import { altesWeg, inOrtsordner, ortVon } from './ortsordner.js';
import { jetzt } from './plan.js';
import { adressen, hier, legeAb, schreibe, unterordner, zielBereit } from './planliste.js';
import { zustand } from './zustand.js';
import { Nummern } from '../gemeinsam/nummern.js';
import { epNr, logoIn, orgName, orgRgb, orgSchrift } from '../teile/organisation.js';

export const { PDFDocument, PDFName } = PDFLib;
export const ANHANG = {
  FP: ['Feuerwehrplan', /^FP|feuerwehrpl/i],
  PV: ['Photovoltaik-Anlage', /^PV|photovolt|solar/i],
  BMA: ['BMA-Orientierungsplan', /BMA|brandmelde/i],
  BS: ['Brandschutzplan', /^BS[_-]|brandschutz/i],
  GR: ['Grundriss', /^GR[_-]|grundriss|geschoss|(?<![a-zäöü])(?:EG|[1-9]?\.?\s?[UO]G|DG)(?![a-zäöü])/i],
  UP: ['Übersichtsplan', /^UP[_-]|(ü|ue|u\u0308)bersicht/i],
  ZS: ['Zufahrt und Stellflächen', /^ZS[_-]|zufahrt|stellfl/i],
  EX: ['Einsatzplan (fremder)', /^EX[_-]|einsatzpl/i],
  FD: ['Fotodokumentation', /^FD[_-]|foto|\.jpe?g$/i],
  EK: ['Einsatzkonzept', /^EK[_-]\d|einsatzkonzept/i],
  WL: ['Werkleitungsplan', /^WL[_-]|werkleitung|leitungen|leitungsplan/i],
  SBB: ['SBB-Plan', /\bSBB/i],
  ASTRA: ['ASTRA-Plan', /ASTRA(?![a-z])/i],
  DOK: ['Diverses', /./]
};
export async function ordnerHandle(teile, create, d = zustand.wurzel) {
  for (const t of teile) d = await d.getDirectoryHandle(t, { create });
  return d;
}
export async function holeDatei(dir, name) {
  try {
    return await (await dir.getFileHandle(name)).getFile();
  } catch (e) {
    if (e.name === 'NotFoundError') return null;
    throw e;
  }
}
export const epDatei = nr => `EP_${nr}_Einsatzplan.pdf`,
  dossierDatei = nr => `${nr}_Dossier.pdf`;
export function pruefeNr() {
  if (!Nummern.brauchbar(zustand.doc.nr))
    throw new Error('Bitte zuerst die Nummer eintragen, denn die Anhänge werden danach benannt.');
  $('form').elements.nr.readOnly = true;
}
// Schreibt Einsatzplan, Anhänge und Dossier in den Objektordner. Bei neuer Adresse zieht alles um.
export const anhangOrdner = (nr, create, w = zustand.wurzel) => ordnerHandle(['anhaenge', nr], create, w);
export async function holeAnhang(p, name, w = zustand.wurzel) {
  const aus = async teile => {
    try {
      return await holeDatei(await ordnerHandle(teile, false, w), name);
    } catch (e) {
      if (e.name === 'NotFoundError') return null;
      throw e;
    }
  };
  return (await aus(['anhaenge', p.nr])) || (await aus(['anhaenge'])) || (p.ordner ? await aus(p.ordner) : null); // p.ordner: Ablage vor der Trennung der beiden Ordner
}
export async function anhaengeSichern(p, neue) {
  if (p.anhaenge.length) {
    const dir = await anhangOrdner(p.nr, true);
    let fehlt = false;
    for (const a of p.anhaenge) {
      const f = neue.get(a.datei) || (p.ordner ? await holeAnhang(p, a.datei) : null);
      if (f) await schreibe(dir, a.datei, f);
      else if (p.ordner) fehlt = true;
    }
    if (fehlt) return;
  }
  delete p.ordner;
}
// Fertige PDF und Anhänge nach Ortschaft / Strasse / Nummer schreiben. Entfernt wird nur, was das Tool für diesen Plan selbst abgelegt hat.
export async function veroeffentlichen(p, epBlob) {
  await zielBereit([ortVon(p)]);
  const fpDa = await fpDazu(p);
  const teile = pfad(p),
    inhalt = new Map(),
    d = await dossier(p, epBlob, n => holeAnhang(p, n)),
    dateien = [epDatei(p.nr), dossierDatei(p.nr)],
    fehlt = [];
  const dir = unterordner(zustand.ziel, ...teile);
  await Promise.all([legeAb(dir, dateien[0], epBlob), legeAb(dir, dateien[1], d.blob)]);
  inhalt.set(dateien[0], epBlob).set(dateien[1], d.blob);
  for (const a of p.anhaenge) {
    const f = await holeAnhang(p, a.datei);
    if (f) {
      await legeAb(dir, a.datei, f);
      dateien.push(a.datei);
      inhalt.set(a.datei, f);
    } else fehlt.push(a.datei);
  }
  const vorher = p.veroeffentlicht,
    alt = hier(p) ? vorher : null;
  if (alt) await altesWeg(zustand.ziel, alt, teile, dateien);
  p.veroeffentlicht = {
    ziel: zielMarke(zustand),
    ordner: teile,
    dateien,
    datum: heute(),
    zeit: jetzt(),
    fassung: crypto.randomUUID().slice(0, 8), // «zeit» ist nur auf die Minute genau
    kontakte: kontakteText(p)
  };
  await inOrtsordner(p, inhalt, vorher?.ort);
  const luft = p.luftbildFehlt,
    leitung = p.leitungFehlt,
    separat = d.separat.filter(n => !fehlt.includes(n)),
    ohne = fpDa ? fehlt : fehlt.filter(n => n !== fpDatei(p.nr));
  delete p.luftbildFehlt;
  delete p.leitungFehlt;
  return (
    (luft ? '. Achtung: Das Luftbild auf dem Deckblatt ist unvollständig, bitte nochmals veröffentlichen' : '') +
    (leitung ? '. Achtung: Die Karte im Leitungskataster ist unvollständig, bitte nochmals veröffentlichen' : '') +
    (separat.length ? '. Nicht im Dossier enthalten, nur im Ordner: ' + separat.join(', ') : '') +
    (ohne.length ? '. Achtung, diese Anhänge fehlen im Arbeitsordner: ' + ohne.join(', ') : '') +
    (fpDa ? '' : '. Achtung: Das PDF des Feuerwehrplans fehlt, bitte den Feuerwehrplan nochmals veröffentlichen')
  );
}
async function anhangSeiten(ziel, datei, f) {
  // gibt die Seiten zurück oder null, wenn das Format nicht geht
  const b = new Uint8Array(await f.arrayBuffer());
  try {
    if (/\.pdf$/i.test(datei)) {
      const q = await PDFDocument.load(b);
      return await ziel.copyPages(q, q.getPageIndices());
    }
    if (/\.(jpe?g|png)$/i.test(datei)) {
      const bild = await createImageBitmap(f, { imageOrientation: 'from-image' }),
        s = Math.min(1, 3000 / Math.max(bild.width, bild.height)),
        c = el('canvas', { width: Math.round(bild.width * s), height: Math.round(bild.height * s) }),
        x = c.getContext('2d');
      x.fillStyle = '#fff';
      x.fillRect(0, 0, c.width, c.height);
      x.drawImage(bild, 0, 0, c.width, c.height);
      const t = await PDFDocument.create(),
        img = await t.embedJpg(c.toDataURL('image/jpeg', 0.88)),
        quer = c.width > c.height,
        W = quer ? 842 : 595,
        H = quer ? 595 : 842,
        k = Math.min((W - 40) / c.width, (H - 40) / c.height),
        s2 = t.addPage([W, H]);
      s2.drawImage(img, {
        x: (W - c.width * k) / 2,
        y: (H - c.height * k) / 2,
        width: c.width * k,
        height: c.height * k
      });
      return await ziel.copyPages(await PDFDocument.load(await t.save()), [0]);
    }
  } catch (e) {
    console.warn(datei, e);
  }
  return null;
}
export async function dossier(p, epBlob, hole) {
  const aus = await PDFDocument.create(),
    teile = [],
    separat = [];
  const ep = await PDFDocument.load(await epBlob.arrayBuffer());
  teile.push({ titel: 'Einsatzplan', datei: epDatei(p.nr), seiten: await aus.copyPages(ep, ep.getPageIndices()) });
  teile.push(...(await leitungSeiten(p, aus)));
  for (const a of p.anhaenge) {
    const f = await hole(a.datei),
      s = f && (await anhangSeiten(aus, a.datei, f));
    if (!s) separat.push(a.datei);
    teile.push({
      ...anhangTitel(a, p),
      datei: a.datei,
      seiten: s || null
    });
  }
  return deckblatt(p, aus, teile, separat);
}
async function zusammen(p, aus, teile, separat, d, felder) {
  const deck = await PDFDocument.load(d.output('arraybuffer'));
  (await aus.copyPages(deck, deck.getPageIndices())).forEach(s => aus.addPage(s));
  for (const t of teile) t.seiten?.forEach(s => aus.addPage(s));
  for (const f of felder) {
    const seite = aus.getPage(f.k),
      H = seite.getHeight();
    seite.node.addAnnot(
      aus.context.register(
        aus.context.obj({
          Type: 'Annot',
          Subtype: 'Link',
          Rect: [X0, H - f.y - f.h, X1, H - f.y],
          Border: [0, 0, 0],
          Dest: [aus.getPage(f.nr - 1).ref, PDFName.of('Fit')]
        })
      )
    );
  }
  aus.setTitle(`Dossier ${epNr(p.nr)} ${p.name}`);
  return { blob: new Blob([await aus.save()], { type: 'application/pdf' }), separat };
}

// Deckblatt mit Luftbild, Kennzahlen, Kontakten und verlinktem Inhalt
async function deckblatt(p, aus, teile, separat) {
  const d = new jsPDF({ unit: 'pt', format: 'a4', compress: true }),
    felder = [],
    T = (t, x, y, g, s, f = 0, o) => {
      d.setFont('helvetica', g);
      d.setFontSize(s);
      d.setTextColor(f);
      d.text(t, x, y, o);
    };
  let nr = 2;
  for (const t of teile)
    if (t.seiten) {
      t.nr = nr;
      nr += t.seiten.length;
    }
  logoIn(d, 37, 21, 49, 60.5);
  T(orgName(), 560, 57, 'bold', 13.5, 0, { align: 'right' });
  T('Einsatzdossier', 560, 71, 'normal', 12, 0, { align: 'right' });
  d.setFillColor(0);
  d.rect(X0, 96, 522, 66, 'F');
  let g = 25;
  d.setFont('helvetica', 'bold');
  d.setFontSize(g);
  while (g > 12 && d.getTextWidth(p.name) > 375) d.setFontSize(--g);
  T(p.name, X0 + 12, 126, 'bold', g, 255);
  {
    const t = [...adressen(p), p.ort].join(', ');
    let g = 13;
    while (g > 8 && d.setFont('helvetica', 'normal').setFontSize(g).getTextWidth(t) > 390) g -= 0.5;
    T(d.splitTextToSize(t, 390)[0], X0 + 12, 149, 'normal', g, 255);
  }
  d.setFillColor(...orgRgb());
  d.rect(X1 - 112, 96, 112, 66, 'F');
  T('EP', X1 - 56, 117, 'bold', 12, orgSchrift(), { align: 'center' });
  {
    let g = 19;
    d.setFont('helvetica', 'bold');
    while (g > 7 && d.setFontSize(g).getTextWidth(p.nr) > 104) g -= 0.5;
    T(p.nr, X1 - 56, 142, 'bold', g, orgSchrift(), { align: 'center' });
  }
  const luft = {
      ...p,
      karte: {
        ...p.karte,
        basis: 'luft',
        ebenen: [],
        zoom: p.karte.zoom - 0.35,
        hydranten: false,
        symbole: p.karte.symbole.filter(s => s.typ === 'objekt')
      }
    },
    bh = teile.length > 10 ? 150 : 250,
    b = await karteBild(luft, bh).catch(e => {
      console.warn(e);
      return { fehler: 1 };
    });
  if (b.bild) d.addImage(b.bild, 'JPEG', X0, 162, 522, bh);
  else {
    d.setFillColor(236);
    d.rect(X0, 162, 522, bh, 'F');
  }
  p.luftbildFehlt = b.fehler > 0;
  // Kennzahlen
  const kz = [
    ['Nutzung', p.nutzung],
    ['Personen', p.personen],
    ['Geschosse', p.geschosse],
    ['Wohnungen', p.wohnungen],
    ['Baujahr', p.baujahr]
  ].filter(z => z[1]);
  let y = 162 + bh;
  if (kz.length) {
    const w = 522 / kz.length;
    d.setDrawColor(0);
    d.setLineWidth(0.75);
    kz.forEach(([a, t], i) => {
      d.rect(X0 + i * w, y, w, 38);
      T(a, X0 + i * w + 8, y + 13, 'normal', 8.5, 100);
      d.setFont('helvetica', 'bold').setFontSize(11);
      if (d.getTextWidth(t) <= w - 12) T(t, X0 + i * w + 8, y + 28, 'bold', 11);
      else
        T(
          d
            .setFontSize(8)
            .splitTextToSize(t, w - 12)
            .slice(0, 2),
          X0 + i * w + 8,
          y + 23,
          'bold',
          8
        );
    });
    y += 38;
  }
  const tech = [
      ['BMA', p.bma],
      ['SPA', p.spa],
      ['PV-Anlage', p.pv],
      ['Erdgas', p.erdgas],
      ['Schlüsselrohr', p.schluesselrohr]
    ],
    tw = 522 / tech.length;
  tech.forEach(([a, t], i) => {
    const da = !/^(keine?|nein|-|)$/i.test((t || '').trim());
    da ? d.setFillColor(0) : d.setFillColor(236);
    d.setDrawColor(255);
    d.rect(X0 + i * tw, y + 7, tw, 22, 'FD');
    T(
      a + (da ? (/^ja$/i.test(t) ? '' : ': ' + t) : ': ' + (t || '-').toLowerCase()),
      X0 + i * tw + tw / 2,
      y + 21.5,
      da ? 'bold' : 'normal',
      10,
      da ? 255 : 110,
      { align: 'center' }
    );
  });
  y += 42;
  d.setDrawColor(0);
  const titel = (t, r) => {
    d.setFillColor(0);
    d.rect(X0, y, 522, 17, 'F');
    T(t, X0 + 5, y + 12.2, 'bold', 11, 255);
    if (r) T(r, X1 - 5, y + 12.2, 'bold', 11, 255, { align: 'right' });
    y += 17;
  };
  const ko = p.kontakte.filter(k => k.telefon).slice(0, 4);
  if (ko.length) {
    titel('Wichtige Kontakte');
    for (const k of ko) {
      d.setDrawColor(200);
      d.line(X0, y + 21, X1, y + 21);
      T([k.funktion, k.name].filter(Boolean).join(', '), X0 + 5, y + 14.5, 'normal', 11);
      T(k.telefon, X1 - 5, y + 14.5, 'bold', 12, 0, { align: 'right' });
      y += 21;
    }
    y += 11;
  }
  titel('Inhalt', 'Seite');
  const h = Math.min(24, (798 - y) / teile.length),
    fs = Math.min(12, h * 0.75),
    // Zusätze stehen untereinander in einer eigenen Spalte
    breite = (t, g, s) => d.setFont('helvetica', g).setFontSize(s).getTextWidth(t),
    spalte = X0 + 5 + Math.max(0, ...teile.filter(t => t.zusatz).map(t => breite(t.titel, 'bold', fs))) + 14,
    kurz = (t, g, s, b) => {
      if (breite(t, g, s) <= b) return t;
      while (t && breite(t + '…', g, s) > b) t = t.slice(0, -1);
      return t.trimEnd() + '…';
    };
  for (const t of teile) {
    d.setDrawColor(200);
    d.line(X0, y + h, X1, y + h);
    const m = y + h / 2 + fs / 3;
    // Was nicht im Dossier steckt, findet man nur über den Dateinamen
    const rechts = t.nr ? X1 - 40 : X1 - 80,
      zusatz = t.zusatz || (t.nr ? '' : t.datei),
      x = t.zusatz ? spalte : X0 + 5 + breite(t.titel, t.nr ? 'bold' : 'normal', fs) + 14;
    if (zusatz && rechts - x > 30)
      T(kurz(zusatz, 'normal', fs - 1, rechts - x), x, m, 'normal', fs - 1, t.zusatz ? 40 : 110);
    if (t.nr) {
      const titel = kurz(t.titel, 'bold', fs, rechts - X0 - 5);
      d.setTextColor(20, 70, 160);
      d.text(titel, X0 + 5, m);
      d.text(String(t.nr), X1 - 5, m, { align: 'right' });
      felder.push({ k: 0, y, nr: t.nr, h });
    } else {
      T(kurz(t.titel, 'normal', fs, rechts - X0 - 5), X0 + 5, m, 'normal', fs);
      T('nur im Ordner', X1 - 5, m, 'normal', 9, 90, { align: 'right' });
    }
    y += h;
  }
  d.setDrawColor(0);
  d.line(35.5, 810.5, 561.5, 810.5);
  T('Stand ' + datumCH(p.datum) + (p.bearbeitetVon ? ', ' + p.bearbeitetVon : ''), X0, 820.5, 'normal', 9);
  T(zustand.einst.mail, 560, 820.5, 'normal', 9, 0, { align: 'right' });
  hinweisAuf(d, 298.5, 829.5);
  return zusammen(p, aus, teile, separat, d, felder);
}
