/* Eintrag im Online-Paket: Phasen, Aufträge mit Karte und Fotos, dazu die veröffentlichten PDF */
import { punktIn } from '../teile/kartenblatt.js';
import { auftragSicht, auftragPunkte, zeichenSvg, zeigerAlle } from './blaetter.js';
import { fotoLesen } from './bestand.js';
import { datumCH, zeilen } from './grund.js';
import { malen, namen } from './karte.js';
import { nummern } from './plan.js';
import { QUELLE } from './quellen.js';
import { aufbauzeit, zeitText } from './ausbildung.js';
import { HINTERGRUND, PHASEN } from './stufen.js';
import { alsDaten } from '../gemeinsam/druckblatt.js';
import { zeichenAdresse } from './zeichen.js';
import { MARKEN } from '../teile/ortsmarke.js';

async function bild(k, V, was, drueber) {
  const c = new OffscreenCanvas(V.w, V.h),
    x = c.getContext('2d'),
    svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${V.w}" height="${V.h}" font-family="sans-serif"><style>.hof{paint-order:stroke;stroke:#fff;stroke-width:3px;stroke-linejoin:round}</style>${drueber}</svg>`,
    b = new Image();
  x.fillStyle = '#fff';
  x.fillRect(0, 0, V.w, V.h);
  malen(x, k, V, was);
  b.src = 'data:image/svg+xml,' + encodeURIComponent(svg);
  await b.decode();
  x.drawImage(b, 0, 0);
  const l = new FileReader(),
    datei = await c.convertToBlob({ type: 'image/jpeg', quality: 0.82 });
  return new Promise((r, f) => {
    l.onload = () => r(l.result);
    l.onerror = () => f(l.error);
    l.readAsDataURL(datei);
  });
}
async function uebersicht(d, k) {
  const l = auftragPunkte(d);
  if (!l.length) return [];
  const V = auftragSicht({ p: null, zeichen: l, posten: [] }, 1600, 1200),
    src = await bild(
      k,
      V,
      { tiefe: d.tiefe, routen: d.routen },
      namen(k.baeche, V, { gr: 20, farbe: '#123a55', hoch: 9 }) + zeigerAlle(l, V, { l: 80, r: 27 })
    );
  return [{ a: 'bild', src, alt: 'Übersichtskarte mit allen Aufträgen', t: `${HINTERGRUND[d.tiefe]}. ${QUELLE}` }];
}
async function auftragTeile(d, k, a, n) {
  const V = auftragSicht(a, 1000, 640),
    bilder = {},
    t = [{ a: 'zwischentitel', t: `Auftrag ${n[a.id]}: ${a.titel}`, kapitel: 2 }];
  t.push({
    a: 'werte',
    l: [
      ['Absicht', a.absicht],
      ['Was', a.was],
      ['Wo', a.wo],
      ['Personal', a.personal && `${a.personal} AdF`],
      ['Zuständig', a.wer],
      ['Material', zeilen(a.material).join(', ')],
      ['Aufbauzeit', zeitText(aufbauzeit(a), datumCH)],
      ['Standort Material', a.standort],
      ['Besonderes', a.besonderes],
      ['Sicherheit', a.sicherheit, true],
      ['Auslöser', [n[a.von] && `Meldung Auftrag ${n[a.von]}`, a.meldung].filter(Boolean).join(': ')]
    ].filter(z => z[1])
  });
  if (V) {
    for (const s of new Set(['beobachten', ...a.zeichen.map(z => z.sym)]))
      bilder[s] = await alsDaten(zeichenAdresse(s));
    t.push({
      a: 'bild',
      src: await bild(
        k,
        V,
        { tiefe: a.tiefe || d.tiefe, routen: d.routen },
        namen(k.strassen, V, { gr: 15 }) + zeichenSvg(punktIn(V), a, s => bilder[s])
      ),
      alt: `Karte zu Auftrag ${n[a.id]}`,
      t: ''
    });
  }
  for (const [i, p] of a.posten.entries()) {
    const src = p.foto && (await fotoLesen(p.foto));
    if (src) t.push({ a: 'bild', src, alt: `Foto Posten ${i + 1}`, t: `Posten ${i + 1}: ${p.text}` });
    else if (p.text) t.push({ a: 'absatz', t: `Posten ${i + 1}: ${p.text}` });
  }
  for (const p of a.bilder || []) {
    const src = await fotoLesen(p.foto);
    if (src) t.push({ a: 'bild', src, alt: p.text || 'Bild vom Ort', t: p.text });
  }
  return t;
}
export function onlineEintrag(d, pos, karte, aktuell, pdf) {
  const n = nummern(d);
  return {
    gruppe: 'Einsatzpläne Hochwasser',
    nr: 'Hochwasser',
    name: d.gemeinde.name,
    adresse: `${d.auftraege.length} Aufträge, ${d.schutz.length} Schutzgüter`,
    ort: 'Einsatzpläne Hochwasser',
    pos,
    zeichen: MARKEN.wasser.d,
    // Wird der Plan gerade geändert, gelten die veröffentlichten PDF
    blatt: async () => {
      if (!aktuell) return null;
      const k = await karte(),
        teile = await uebersicht(d, k);
      for (const [p, x] of Object.entries(PHASEN)) {
        teile.push(
          { a: 'titel', t: 'Phase ' + x.name, kapitel: 1 },
          { a: 'zwischentitel', t: 'Auslöser' },
          { a: 'liste', l: d.phasen[p].ausloeser.map(t => ({ t })) },
          { a: 'zwischentitel', t: 'Kommandogespräch und Entscheid' },
          { a: 'liste', haken: true, l: d.phasen[p].entscheid.map(t => ({ t })) }
        );
        for (const a of d.auftraege.filter(a => a.phase === p)) teile.push(...(await auftragTeile(d, k, a, n)));
      }
      return {
        nr: 'Hochwasser',
        titel: d.gemeinde.name,
        unter: 'Einsatzplanung Hochwasser',
        stand: datumCH(d.veroeffentlicht.datum),
        teile
      };
    },
    pdf,
    hinweis: aktuell ? '' : 'Dieser Plan wird überarbeitet. Es gelten die PDF.'
  };
}
