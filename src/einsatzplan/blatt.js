/* ---------- PDF ---------- */
import { hinweisAuf } from '../gemeinsam/lizenz.js';
import { datumCH, jsPDF, ladeBild, zeilen } from './grund.js';
import { hatBaustein } from './bausteine.js';
import { dokListe } from './dokumente.js';
import { fotoBild } from './fotos.js';
import { pvBlatt } from './gwrvergleich.js';
import { karteBild, symCanvas } from './kartenbild.js';
import { alarmnetNoetig } from './plan.js';
import { adressen } from './planliste.js';
import { hinweisText } from './planpruefung.js';
import { SYM, SYMNAME } from '../teile/signaturen.js';
import { planOrt } from './uebersichtskarte.js';
import { zustand } from './zustand.js';
import { Nummern } from '../gemeinsam/nummern.js';
import { epNr, logoIn, nrForm, orgName, orgRgb, orgSchrift } from '../teile/organisation.js';
import { blattzeichen } from '../teile/blattzeichen.js';

export const X0 = 37.5,
  X1 = 559.5,
  ZH = 13.4,
  UNTEN = 804;
const mess = new jsPDF({ unit: 'pt', format: 'a4' });
function umbruch(t, b) {
  mess.setFont('helvetica', 'normal');
  mess.setFontSize(11);
  return mess.splitTextToSize(t, b);
}
function punkte(text, leer) {
  const z = zeilen(text);
  return (z.length ? z : leer ? [leer] : []).map(t => umbruch(t, 436));
}
const LEG = 14;
export function legende(p) {
  const t = [...new Set(p.karte.symbole.map(s => s.typ))].filter(t => SYMNAME[t]);
  if (p.karte.hydranten && zustand.hydranten.length && !t.includes('hydrant')) t.push('hydrant');
  mess.setFont('helvetica', 'normal');
  mess.setFontSize(8);
  const reihen = [[]];
  let b = 6;
  for (const typ of Object.keys(SYMNAME).filter(k => t.includes(k))) {
    const [a, b0] = [SYM[typ].w, SYM[typ].h],
      quer = SYM[typ].dreh && b0 > a * 1.5,
      k = Math.min(11.5 / (quer ? a : b0), 24 / (quer ? b0 : a)),
      w = k * (quer ? b0 : a),
      g = w + 4 + mess.getTextWidth(SYMNAME[typ]) + 12;
    if (b + g > 520) {
      reihen.push([]);
      b = 6;
    }
    reihen.at(-1).push({ typ, x: b, w, quer });
    b += g;
  }
  return t.length ? reihen : [];
}
const punktHoehe = p => Math.max(29, p.flat().length * ZH + 7);
const kontakteVon = p => p.kontakte.filter(c => c.funktion || c.name || c.telefon);
export function layout(p) {
  const sofort = punkte(p.sofort, 'keine'),
    hinw = punkte(hinweisText(p), 'keine');
  const leer1 = !zeilen(p.sofort).length,
    leer2 = !zeilen(hinweisText(p)).length,
    leerK = hatBaustein(p, 'kontakte') && !kontakteVon(p).length,
    kontakt = p.kontakte.find(k => k.telefon);
  const mitS = hatBaustein(p, 'sofort'),
    mitH = hatBaustein(p, 'hinweise'),
    y1 = 201,
    y2 = y1 + (!mitS ? 0 : leer1 ? 21 : 24 + punktHoehe(sofort)),
    yk = y2 + (!mitH ? 0 : leer2 ? 21 : 24 + punktHoehe(hinw)),
    y3 = yk + (kontakt ? 30 : leerK ? 21 : 0);
  const mitFoto = p.schluesselrohr === 'Ja' && p.fotos.some(Boolean),
    leg = legende(p),
    rest = UNTEN - y3 - 17 - leg.length * LEG;
  const fotoH = 165;
  let karteH = rest,
    fotoSeite = 0;
  // Vorgabe ist die grosse Karte: Die Fotos vom Schlüsselrohr stehen dann auf Seite 2
  if (mitFoto) {
    const k = rest - 7 - 17 - fotoH;
    if (zustand.einst.fotosVorne && k >= 190 && !(p.rohre || []).length) {
      karteH = k;
      fotoSeite = 1;
    } else fotoSeite = 2;
  }
  return {
    mitS,
    mitH,
    leer1,
    leer2,
    leerK,
    kontakt,
    yk,
    leg,
    sofort,
    hinw,
    y1,
    y2,
    y3,
    karteH: Math.max(120, karteH),
    fotoH,
    fotoSeite,
    zuLang: karteH < 120
  };
}
export function hydrantDistanz(p, hydranten = zustand.hydranten) {
  const o = p.karte.symbole.find(s => s.typ === 'objekt');
  if (!o) return [];
  const k = Math.cos((o.lat * Math.PI) / 180);
  const m = (a, b) => Math.hypot((a[0] - b[0]) * k, a[1] - b[1]) * 111195,
    nah = [];
  // Eingelesene zuerst: Ein von Hand gesetzter Hydrant am gleichen Ort (3 m) zählt nicht doppelt.
  for (const h of [...hydranten, ...p.karte.symbole.filter(s => s.typ === 'hydrant').map(s => [s.lon, s.lat])]) {
    const d = m(h, [o.lon, o.lat]);
    if (d < 500 && !nah.some(n => m(n.h, h) < 3)) nah.push({ h, d, nr: h[2] });
  }
  return nah
    .sort((a, b) => a.d - b.d)
    .slice(0, 2)
    .map(n => ({ nr: n.nr, m: Math.max(5, Math.round(n.d / 5) * 5) }));
}
// Kopf und Fuss jeder Seite
export function pdfKopf(d, p) {
  const schrift = (g, s) => {
    d.setFont('helvetica', g);
    d.setFontSize(s);
    d.setTextColor(0);
  };
  d.setDrawColor(0);
  logoIn(d, 37, 21, 49, 60.5);
  schrift('bold', 13.5);
  d.text(orgName(), 560, 57, { align: 'right' });
  schrift('normal', 12);
  d.text('Einsatzplanung', 560, 71, { align: 'right' });
  d.setLineWidth(0.75);
  d.line(35.5, 89, 561.5, 89);
  d.line(35.5, 810.5, 561.5, 810.5);
  schrift('normal', 9);
  d.text(
    'Stand ' +
      datumCH(p.datum) +
      (p.bearbeitetVon ? ', ' + p.bearbeitetVon : '') +
      (p.kartenstand && p.kartenstand !== p.datum ? ' | Karte ' + datumCH(p.kartenstand) : ''),
    X0,
    820.5
  );
  d.text(zustand.einst.mail, 560, 820.5, { align: 'right' });
  hinweisAuf(d, 298.5, 829.5);
}
export async function pdfErstellen(p) {
  const L = layout(p);
  if (L.zuLang)
    throw new Error(
      'Sofortmassnahmen und Hinweise sind zu lang für Seite 1. Bitte kürzen oder nach «Weitere Infos» verschieben.'
    );
  const d = new jsPDF({ unit: 'pt', format: 'a4', compress: true });
  d.setProperties({ title: `${epNr(p.nr)} ${p.name}`, author: orgName() });
  const schrift = (g, s, f = 0) => {
    d.setFont('helvetica', g);
    d.setFontSize(s);
    d.setTextColor(f);
  };
  const kopf = () => pdfKopf(d, p);
  const block = (titel, y, h, ic, rot) => {
    rot ? d.setFillColor(...orgRgb()) : d.setFillColor(0);
    d.rect(X0, y, X1 - X0, 17, 'F');
    schrift('bold', 11, rot ? orgSchrift() : 255);
    d.text(titel, X0 + 5, y + 12.2);
    d.setDrawColor(0);
    d.setLineWidth(0.75);
    d.rect(X0, y + 17, X1 - X0, h);
    if (ic) {
      d.line(X0 + 45, y + 17, X0 + 45, y + 17 + h);
      d.addImage(
        blattzeichen(ic, '#f00', 'Times New Roman,serif').toDataURL('image/png'),
        'PNG',
        X0 + 11,
        y + 17 + h / 2 - 11.5,
        23,
        23,
        ic
      );
    }
    schrift('normal', 11);
  };
  const aufz = (pkt, y, h) => {
    let z = y + 17 + (h - pkt.flat().length * ZH) / 2 + 10.3;
    for (const t of pkt) {
      d.setFillColor(0);
      d.circle(X0 + 53, z - 3.6, 1.6, 'F');
      for (const s of t) {
        d.text(s, X0 + 68, z);
        z += ZH;
      }
    }
  };
  const anruf = (t, x, y, b, h) => {
    const n = ((t || '').match(/\+?\d[\d\s'’./-]{5,}/) || [''])[0].replace(/[^\d+]/g, '');
    if (n.length >= 9 || /^1\d\d$/.test(n)) d.link(x, y, b, h, { url: 'tel:' + n });
  };
  kopf();
  // Objekt
  let gr = 14;
  schrift('bold', gr);
  while (gr > 9 && d.getTextWidth(p.name) > 272) d.setFontSize(--gr);
  d.text(p.name, 42, 113);
  schrift('normal', 11);
  const [a1, ...a2] = adressen(p);
  if (a2.length) {
    d.text(d.splitTextToSize(a1, 272).slice(0, 1), 42, 130);
    const t = a2.join('; ');
    let g = 11;
    while (g > 7 && d.setFontSize(g).getTextWidth(t) > 272) g -= 0.5;
    d.text(d.splitTextToSize(t, 272).slice(0, 1), 42, 144);
    d.setFontSize(11);
    d.text(p.ort, 42, 158);
  } else {
    d.text(d.splitTextToSize(a1, 272).slice(0, 1), 42, 138);
    d.text(p.ort, 42, 155);
  }
  const op = planOrt(p);
  if (op)
    d.link(42, 118, 272, 42, {
      url: `https://www.google.com/maps/dir/?api=1&destination=${op[1].toFixed(6)},${op[0].toFixed(6)}`
    });
  d.setFontSize(10);
  const kurz1 = t => d.splitTextToSize(t, 272)[0] || '';
  if (p.nutzung) d.text(kurz1('Nutzung: ' + p.nutzung), 42, 173);
  const pg = [
    p.personen && 'Personen: ' + p.personen,
    p.geschosse && 'Geschosse: ' + p.geschosse,
    p.wohnungen && 'Wohnungen: ' + p.wohnungen
  ]
    .filter(Boolean)
    .join('   ');
  if (pg) {
    let g = 10;
    while (g > 7 && d.setFontSize(g).getTextWidth(pg) > 272) g -= 0.5;
    d.text(kurz1(pg), 42, 187);
  }
  d.setFillColor(0);
  d.rect(321, 92, 97, 34, 'F');
  {
    let g = 13;
    schrift('bold', g, 255);
    while (g > 6 && d.getTextWidth(epNr(p.nr)) > 90) d.setFontSize((g -= 0.5));
    d.text(epNr(p.nr), 369.5, 113.5, { align: 'center' });
  }
  schrift('normal', 11);
  [
    ['BMA', p.bma],
    ['SPA', p.spa],
    ...(alarmnetNoetig(p) ? [['Alarmnet', p.alarmnet]] : []),
    ['PV-Anlage', pvBlatt(p)],
    ['Erdgas', p.erdgas],
    ['Schlüsselrohr', p.schluesselrohr]
  ].forEach(([a, b], i) => {
    const y = 104 + i * 17;
    const da = !/^(keine?|nein|-|)$/i.test((b || '').trim());
    schrift(da ? 'bold' : 'normal', 11, da ? 0 : 125);
    d.text(a, 424, y);
    const t = b || '-',
      w = Math.max(26, d.getTextWidth(t) + 10);
    if (da) {
      /^unbekannt$/i.test(t) ? d.setFillColor(255, 213, 0) : d.setFillColor(0);
      d.rect(558 - w, y - 11, w, 14.5, 'F');
      d.setTextColor(/^unbekannt$/i.test(t) ? 0 : 255);
      d.text(t, 558 - w / 2, y, { align: 'center' });
    } else d.text(t, 558 - w / 2, y, { align: 'center' });
  });
  schrift('normal', 11);
  d.line(X0, 194.5, 560, 194.5);
  const leer = (titel, y) => {
    d.setDrawColor(150);
    d.setLineWidth(0.75);
    d.rect(X0, y, X1 - X0, 17);
    schrift('bold', 11, 110);
    d.text(titel, X0 + 5, y + 12.2);
    schrift('normal', 11, 110);
    d.text('keine', X0 + 113, y + 12.2);
    d.setDrawColor(0);
    schrift('normal', 11);
  };
  if (L.mitS)
    if (L.leer1) leer('Sofortmassnahmen', L.y1);
    else {
      block('Sofortmassnahmen', L.y1, punktHoehe(L.sofort), 'uhr', true);
      aufz(L.sofort, L.y1, punktHoehe(L.sofort));
    }
  if (L.mitH)
    if (L.leer2) leer('Hinweise', L.y2);
    else {
      block('Hinweise', L.y2, punktHoehe(L.hinw), 'warn');
      aufz(L.hinw, L.y2, punktHoehe(L.hinw));
    }
  // Ohne Kontakte genügt eine Zeile, sonst entstünde nur dafür eine zweite Seite
  if (L.leerK) leer('Wichtige Kontakte', L.yk);
  if (L.kontakt) {
    const c = L.kontakt;
    d.setLineWidth(0.75);
    d.rect(X0, L.yk, 522, 23);
    d.addImage(
      blattzeichen('buch', '#f00', 'Times New Roman,serif').toDataURL('image/png'),
      'PNG',
      X0 + 15,
      L.yk + 3.5,
      16,
      16,
      'buch'
    );
    d.line(X0 + 45, L.yk, X0 + 45, L.yk + 23);
    d.text(d.splitTextToSize([c.funktion, c.name].filter(Boolean).join(', '), 300)[0] || '', X0 + 53, L.yk + 15.4);
    schrift('bold', 14);
    d.text(c.telefon, X1 - 8, L.yk + 16.4, { align: 'right' });
    anruf(c.telefon, X1 - 190, L.yk, 190, 23);
    schrift('normal', 11);
  }
  const k = await karteBild(p, L.karteH);
  d.addImage(k.bild, 'JPEG', X0, L.y3 + 17, 522, L.karteH);
  block('Situationsplan', L.y3, L.karteH);
  const ly = L.y3 + 17 + L.karteH;
  d.rect(X0, ly, X1 - X0, L.leg.length * LEG);
  schrift('normal', 8);
  L.leg.forEach((reihe, i) =>
    reihe.forEach(({ typ, x, w, quer }) => {
      const c = symCanvas({ typ, rot: quer ? 90 : 0 }),
        h = (w * c.height) / c.width;
      d.addImage(c.toDataURL('image/png'), 'PNG', X0 + x, ly + i * LEG + LEG / 2 - h / 2, w, h, 'sym-' + typ);
      d.text(SYMNAME[typ], X0 + x + w + 4, ly + i * LEG + 9.8);
    })
  );
  const fotos = async (y, bilder = p.fotos, name = p.rohrTitel) => {
    const v = 255 / L.fotoH,
      f = bilder.filter(Boolean),
      W = 255;
    block('Schlüsselrohr' + (name ? ' ' + name : ''), y, L.fotoH + 4);
    for (let i = 0; i < f.length; i++)
      d.addImage(
        await fotoBild(f[i], v),
        'JPEG',
        f.length === 1 ? X0 + 133.5 : X0 + 4 + i * (W + 4),
        y + 19,
        W,
        L.fotoH
      );
  };
  if (L.fotoSeite === 1) await fotos(L.y3 + 17 + L.karteH + L.leg.length * LEG + 3);
  // Seite 2 gibt es nur, wenn etwas darauf steht
  let y = Infinity;
  const hat = k => hatBaustein(p, k);
  const platz = h => {
    if (y + h > UNTEN) {
      d.addPage();
      kopf();
      y = 105;
    }
  };
  if (L.fotoSeite === 2) {
    platz(17 + L.fotoH + 4);
    await fotos(y);
    y += 17 + L.fotoH + 4 + 13;
  }
  if (p.schluesselrohr === 'Ja')
    for (const r of p.rohre || [])
      if (r.fotos.some(Boolean)) {
        platz(17 + L.fotoH + 4);
        await fotos(y, r.fotos, r.titel);
        y += 17 + L.fotoH + 4 + 13;
      }
  const ko = kontakteVon(p);
  if (hat('kontakte') && ko.length) {
    const kh = Math.max(29, ko.length * 19 + 6);
    platz(kh + 17);
    block('Wichtige Kontakte', y, kh, 'buch');
    ko.forEach((c, i) => {
      const z = y + 17 + 15 + i * 19;
      const kurz = (t, b) => d.splitTextToSize(t || '', b)[0] || '';
      d.text(kurz(c.funktion, c.name ? 148 : 235), X0 + 50, z);
      d.text(kurz(c.name, 132), X0 + 202, z);
      d.text(c.telefon || '', X0 + 340, z);
      anruf(c.telefon, X0 + 336, z - 13, 182, 18);
    });
    y += 17 + kh + 13;
  }
  const paare = (titel, ic, z) => {
    const zz = z.map(([a, b]) => [a, umbruch(b, 353)]),
      h = Math.max(
        29,
        zz.reduce((n, [, b]) => n + b.length * ZH + 5, 6)
      );
    platz(h + 17);
    block(titel, y, h, ic);
    let q = y + 17 + 14.5;
    for (const [a, b] of zz) {
      d.text(a, X0 + 50, q);
      for (const t of b) {
        d.text(t, X0 + 162, q);
        q += ZH;
      }
      q += 5;
    }
    y += 17 + h + 13;
  };
  const fk = zeilen(p.funk || '').map(t => {
    const m = t.match(/^([^:]{1,40}):\s*(.+)$/);
    return m ? [m[1], m[2]] : ['', t];
  });
  if (fk.length)
    paare(
      'Kommunikation',
      'info',
      fk.map(([a, b]) => [d.splitTextToSize(a, 108)[0] || '', b])
    );
  const ab = [
    ['Gas', p.abgas],
    ['Strom und PV', p.abstrom],
    ['Wasser', p.abwasser],
    ['Lüftung', p.ablueftung]
  ].filter(z => z[1].trim());
  if (ab.length) paare('Abschaltungen', 'warn', ab);
  const zu = [];
  if (p.zufahrt.trim()) zu.push(['Zufahrt', p.zufahrt.trim()]);
  const hd = hydrantDistanz(p);
  if (hd.length)
    zu.push([
      hd.length > 1 ? 'Nächste Hydranten' : 'Nächster Hydrant',
      `${hd.map(n => (n.nr ? `Nr. ${n.nr} ` : '') + `ca. ${n.m} m`).join(', ')} (Luftlinie, Schlauchweg länger)`
    ]);
  if (zu.length) paare('Zufahrt und Löschwasser', 'info', zu);
  if (hat('dokumente') || zeilen(dokListe(p)).length) {
    const dk = punkte(dokListe(p), 'keine'),
      dh = punktHoehe(dk);
    platz(dh + 17);
    block('Wichtige Dokumente', y, dh, 'dok');
    aufz(dk, y, dh);
    y += 17 + dh + 13;
  }
  const nurBilder = !(p.infos || '').trim() && (p.infobilder || []).some(b => b.foto || (b.text || '').trim());
  if (hat('infos') && !nurBilder) {
    const inf = (p.infos || '').trim() ? umbruch(p.infos.trim(), 462) : ['keine'],
      ih = Math.max(29, inf.length * ZH + 7);
    platz(ih + 17);
    block('Weitere Infos', y, ih, 'info');
    inf.forEach((t, i) => d.text(t, X0 + 50, y + 17 + (ih - inf.length * ZH) / 2 + 10.3 + i * ZH));
    y += 17 + ih + 13;
  }
  // Bilder zu den weiteren Infos: Bild links, Text rechts
  for (const b of p.infobilder || []) {
    if (!b.foto && !(b.text || '').trim()) continue;
    let w = 0,
      h = 0,
      bild;
    if (b.foto) {
      const i = await ladeBild(b.foto.src),
        v = i.width / i.height;
      w = Math.min(240, 165 * v);
      h = w / v;
      bild = await fotoBild(b.foto, v);
    }
    schrift('normal', 11);
    const x = X0 + (b.foto ? w + 14 : 8),
      t = (b.text || '').trim() ? umbruch(b.text.trim(), X1 - x - 8) : [],
      bh = Math.max(h + 8, t.length * ZH + 9);
    platz(bh + 17);
    block(b.titel || 'Weitere Infos', y, bh);
    if (bild) d.addImage(bild, 'JPEG', X0 + 4, y + 21, w, h);
    t.forEach((s, i) => d.text(s, x, y + 17 + 14.5 + i * ZH));
    y += 17 + bh + 13;
  }
  return { blob: d.output('blob'), fehler: k.fehler };
}
export function pruefen(p) {
  const f = [];
  if (!p.name.trim()) f.push('Name');
  if (!Nummern.brauchbar(p.nr)) f.push(`Nummer (Form ${Nummern.beispiel(nrForm())})`);
  if (!p.strasse.trim()) f.push('Strasse');
  if (!p.ort.trim()) f.push('PLZ und Ort');
  if (f.length) throw new Error('Bitte noch ausfüllen: ' + f.join(', '));
}
