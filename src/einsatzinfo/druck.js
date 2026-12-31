/* PDF, eine Seite A4 im Look der Mail */
import { hinweis } from '../gemeinsam/lizenz.js';
import { LOGO, orgName } from '../teile/organisation.js';
import { sauber } from '../gemeinsam/dateiname.js';
import { datumCH, heute, jsPDF } from './grund.js';
import { kartenbildInfo, quelle } from './kartenbild.js';
import { betroffene } from './orte.js';
import { ARTEN, legende, plaeneText, punkte } from './texte.js';
import { tagLang, uhr } from './zeit.js';
import { KARTE, feldVon } from './zeichnen.js';

export const dateiName = d => sauber(`${d.nr} ${d.titel}`).slice(0, 90);
const RAND = 42,
  B = 595.28 - 2 * RAND;
export async function pdfErstellen(info) {
  const d = { ...info, plaene: betroffene(info) },
    p = new jsPDF({ unit: 'pt', format: 'a4', compress: true }),
    karte = await kartenbildInfo(d, 4),
    schrift = (g, dick, farbe) => {
      p.setFont('helvetica', dick ? 'bold' : 'normal');
      p.setFontSize(g);
      p.setTextColor(farbe || '#111827');
    },
    // Schreibt umbrochen und gibt die Höhe zurück
    text = (t, x, y, g, dick, farbe, breite = B, max = 9) => {
      schrift(g, dick, farbe);
      const z = p.splitTextToSize(String(t), breite);
      if (z.length > max) z.splice(max, Infinity, '…');
      p.text(z, x, y, { lineHeightFactor: 1.2 });
      return z.length * g * 1.2;
    };
  p.setProperties({ title: `${d.nr} ${d.titel}`, author: orgName(), creator: 'Plan118' });
  let y = 32,
    x = RAND;
  if (LOGO) {
    const f = Math.min(40 / LOGO.w, 34 / LOGO.h);
    p.addImage(LOGO.png, 'PNG', x, y, LOGO.w * f, LOGO.h * f);
    x += LOGO.w * f + 10;
  }
  text(orgName(), x, y + 21, 12, true);
  schrift(10, false, '#6b7280');
  p.text('Einsatzplanung', RAND + B, y + 21, { align: 'right' });
  y += 46;
  // Gelbes Feld: Höhe richtet sich nach dem Titel
  schrift(24, true);
  const titel = p.splitTextToSize(d.titel, B - 36).slice(0, 3),
    ort = [d.ort, !['sperrung', 'andere'].includes(d.art) && ARTEN[d.art]].filter(Boolean).join(' · '),
    h = 52 + titel.length * 28 + (ort ? 20 : 4);
  p.setFillColor('#ffd500');
  p.roundedRect(RAND, y, B, h, 11, 11, 'F');
  p.setFillColor('#111827');
  p.roundedRect(RAND + 18, y + 16, 122, 18, 9, 9, 'F');
  schrift(8.5, true, '#ffffff');
  p.text('EINSATZINFORMATION', RAND + 79, y + 28, { align: 'center' });
  schrift(24, true);
  p.text(titel, RAND + 18, y + 60, { lineHeightFactor: 1.17 });
  if (ort) text(ort, RAND + 18, y + 40 + titel.length * 28 + 8, 12, false, '#111827', B - 36, 1);
  y += h + 10;
  for (const [i, [a, t]] of [
    ['AB', d.ab],
    ['BIS', d.bis]
  ].entries()) {
    const kx = RAND + i * (B / 2 + 5);
    p.setFillColor('#f4f5f7');
    p.roundedRect(kx, y, B / 2 - 5, 58, 9, 9, 'F');
    text(a, kx + 14, y + 17, 8.5, true, '#6b7280');
    text(tagLang(t), kx + 14, y + 34, 14.5, true);
    text(uhr(t), kx + 14, y + 49, 11.5, false, '#374151');
  }
  y += 74;
  for (const [farbe, z, t, u] of punkte(d)) {
    const cx = RAND + 12,
      cy = y + 9;
    p.setFillColor(farbe);
    p.circle(cx, cy, 11.5, 'F');
    p.setDrawColor('#ffffff');
    p.setLineWidth(1.9);
    p.setLineCap('round');
    const strich = (...l) => l.forEach(([a, b, c, e]) => p.line(cx + a, cy + b, cx + c, cy + e));
    if (z === 'x') strich([-4, -4, 4, 4], [-4, 4, 4, -4]);
    else if (z === 'ok') strich([-5, 0, -1.5, 4], [-1.5, 4, 5, -4]);
    else if (z === 'pfeil') strich([-5.5, 0, 5, 0], [1, -4, 5, 0], [1, 4, 5, 0]);
    else {
      schrift(13, true, '#ffffff');
      p.text(z, cx, cy + 4.6, { align: 'center' });
    }
    let hoch = text(t, RAND + 36, y + 8, 13, true, '#111827', B - 36, 2);
    if (u) hoch += text(u, RAND + 36, y + 8 + hoch - 1, 11, false, '#4b5563', B - 36, 4);
    y += Math.max(30, hoch + 6);
    p.setDrawColor('#eceef1');
    p.setLineWidth(0.7);
    p.line(RAND + 36, y - 3, RAND + B, y - 3);
    y += 7;
  }
  // Die Karte nimmt, was übrig bleibt
  const l = plaeneText(d).slice(0, 8),
    unten = 841.89 - 46 - (l.length ? 34 + l.length * 13 : 0) - 24,
    kb = Math.min(B, ((unten - y) * KARTE.w) / KARTE.h),
    kh = (kb * KARTE.h) / KARTE.w,
    kx = RAND + (B - kb) / 2;
  p.saveGraphicsState();
  p.roundedRect(kx, y, kb, kh, 10, 10, null);
  p.clip();
  p.discardPath();
  p.addImage(karte.toDataURL('image/jpeg', 0.9), 'JPEG', kx, y, kb, kh);
  p.restoreGraphicsState();
  p.setDrawColor('#d5d9de');
  p.setLineWidth(0.7);
  p.roundedRect(kx, y, kb, kh, 10, 10, 'S');
  y += kh + 15;
  let lx = kx;
  for (const [c, t] of legende(d)) {
    p.setFillColor(c);
    p.roundedRect(lx, y - 8, 9, 9, 2, 2, 'F');
    text(t, lx + 14, y, 10, false, '#4b5563');
    lx += 14 + p.getTextWidth(t) + 18;
  }
  y += 12;
  if (l.length) {
    p.setDrawColor('#e5e7eb');
    p.roundedRect(RAND, y, B, 24 + l.length * 13, 8, 8, 'S');
    text(
      l.length > 1 ? 'Betroffene Einsatzpläne' : 'Betroffener Einsatzplan',
      RAND + 12,
      y + 14,
      9.5,
      false,
      '#6b7280'
    );
    l.forEach((t, i) => text(t, RAND + 12, y + 28 + i * 13, 11, true, '#111827', B - 24, 1));
  }
  schrift(8.5, false, '#6b7280');
  p.text(
    [d.nr, `Stand ${datumCH(heute())}`, `Karte: ${quelle(d, feldVon(d))}`, hinweis()].filter(Boolean).join(' · '),
    RAND,
    841.89 - 28
  );
  return p.output('blob');
}
