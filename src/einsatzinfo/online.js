/* Eintrag im Online-Paket: Hinweis, eigenes Blatt mit Karte und die betroffenen Bereiche für die Übersichtskarte */
import { kartenbildInfo } from './kartenbild.js';
import { ARTEN, legende, plaeneText, punkte } from './texte.js';
import { tagLang, uhr } from './zeit.js';
import { FARBE, betrifft, punkteVon } from './zeichnen.js';

// Pfeilspitze am Ende der Einbahn, damit die Übersichtskarte die Richtung zeigt (Meter)
function spitze(g) {
  const [[ax, ay], [ex, ey]] = g.slice(-2),
    l = Math.hypot(ex - ax, ey - ay) || 1,
    x = (ex - ax) / l,
    y = (ey - ay) / l;
  return [
    [ex + x * 16, ey + y * 16],
    [ex - y * 9, ey + x * 9],
    [ex + y * 9, ey - x * 9]
  ];
}
export function onlineEintrag(d, wgs, hole) {
  const p = d.formen.filter(betrifft).flatMap(punkteVon),
    alle = p.length ? p : d.formen.flatMap(punkteVon),
    mitte = [0, 1].map(i => alle.reduce((s, q) => s + q[i], 0) / alle.length);
  return {
    gruppe: 'Einsatzinformationen',
    nr: d.nr,
    name: d.titel,
    adresse: d.ort,
    ort: 'Einsatzinformationen',
    pos: wgs(mitte),
    ab: d.ab,
    bis: d.bis,
    kurz: punkte(d)
      .slice(0, 2)
      .map(([, , t]) => t)
      .join('. '),
    plaene: (d.plaene || []).map(x => x.titel),
    formen: d.formen
      .filter(f => f.g)
      .flatMap(f => {
        const farbe = FARBE[f.typ] || FARBE.rot,
          teil = (flaeche, g) => ({ flaeche, farbe, g: g.map(wgs) });
        return [teil(f.typ === 'flaeche', f.g), ...(f.typ === 'einbahn' ? [teil(true, spitze(f.g))] : [])];
      }),
    blatt: async () => ({
      nr: d.nr,
      titel: d.titel,
      unter: d.ort,
      stand: '',
      teile: [
        {
          a: 'werte',
          l: [
            ['Ab', `${tagLang(d.ab)}, ${uhr(d.ab)}`],
            ['Bis', `${tagLang(d.bis)}, ${uhr(d.bis)}`],
            ['Art', ARTEN[d.art]]
          ]
        },
        // Name und Telefon der Auskunft fehlen bei «Ohne Kontakte»
        ...punkte({ ...d, auskunft: '' }).flatMap(([, , t, u], i) => [
          { a: 'titel', t, rot: !i && d.durchfahrt === 'zu' },
          ...(u ? [{ a: 'absatz', t: u }] : [])
        ]),
        ...(d.auskunft?.trim() ? [{ a: 'absatz', t: 'Auskunft: ' + d.auskunft.trim(), privat: true }] : []),
        {
          a: 'bild',
          src: (await kartenbildInfo(d, 2)).toDataURL('image/jpeg', 0.86),
          alt: 'Karte: ' + d.ort,
          t: legende(d)
            .map(
              ([c, t]) => `${{ '#e30613': 'Rot', '#f07d00': 'Orange', '#1766c2': 'Blau', '#00803a': 'Grün' }[c]}: ${t}`
            )
            .join(', ')
        },
        ...(d.plaene?.length
          ? [
              { a: 'titel', t: 'Betroffene Einsatzpläne' },
              { a: 'liste', l: plaeneText(d).map(t => ({ t })) }
            ]
          : [])
      ]
    }),
    pdf: [{ name: 'Einsatzinformation', art: 'info', hole }],
    hinweis: ''
  };
}
