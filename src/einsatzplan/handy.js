/* ---------- Blatt fürs Handy ----------
   Derselbe Inhalt wie auf dem PDF, aber als Text und Bilder (online/blatt.js). Teile mit privat:true enthalten Kontakte. */
import { hatBaustein, leitungTitel } from './bausteine.js';
import { hydrantDistanz, legende } from './blatt.js';
import { anhangTitel, anhangZeile, dokListe } from './dokumente.js';
import { dossierDatei, epDatei, holeDatei, ordnerHandle } from './dossier.js';
import { fotoBild } from './fotos.js';
import { fpDatei } from './fplan.js';
import { datumCH, el, ladeBild, zeilen } from './grund.js';
import { KARTE_PT } from './grundkarten.js';
import { pvBlatt } from './gwrvergleich.js';
import { karteBild, symCanvas } from './kartenbild.js';
import { kontakteFrisch, kontakteText } from './kontaktliste.js';
import { alarmnetNoetig } from './plan.js';
import { adressen, hier, lies, listeLaden, unter, unveraendert, legeAb, unterordner } from './planliste.js';
import { hinweisText } from './planpruefung.js';
import { SYMNAME } from '../teile/signaturen.js';
import { planOrt } from './uebersichtskarte.js';
import { zustand } from './zustand.js';
import { Nummern } from '../gemeinsam/nummern.js';
import { epNr, orgName } from '../teile/organisation.js';

const verkleinert = async (src, breite) => {
  const i = await ladeBild(src),
    f = Math.min(1, breite / i.width),
    c = el('canvas', { width: Math.round(i.width * f), height: Math.round(i.height * f) });
  c.getContext('2d').drawImage(i, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.82);
};
async function handyBlatt(p) {
  const T = [],
    titel = (t, rot) => T.push({ a: 'titel', t, ...(rot ? { rot } : {}) }),
    liste = (t, text, rot) => {
      const z = zeilen(text || '');
      if (z.length) {
        titel(t, rot);
        T.push({ a: 'liste', l: z.map(t => ({ t })) });
      }
    },
    hat = k => hatBaustein(p, k),
    op = planOrt(p);
  const da = v => !!v && !/^(keine?|nein|-)$/i.test(v.trim());
  T.push({
    a: 'werte',
    l: [
      ['BMA', p.bma],
      ['SPA', p.spa],
      ...(alarmnetNoetig(p) ? [['Alarmnet', p.alarmnet]] : []),
      ['PV-Anlage', pvBlatt(p)],
      ['Erdgas', p.erdgas],
      ['Schlüsselrohr', p.schluesselrohr]
    ].map(([a, b]) => [a, b || '-', da(b)])
  });
  if (hat('sofort')) liste('Sofortmassnahmen', p.sofort, true);
  if (hat('hinweise')) liste('Hinweise', hinweisText(p));
  const ko = p.kontakte
    .filter(c => c.telefon || (hat('kontakte') && (c.funktion || c.name)))
    .slice(0, hat('kontakte') ? undefined : 1);
  if (ko.length)
    T.push(
      { a: 'titel', t: 'Kontakte', privat: true },
      { a: 'kontakte', privat: true, l: ko.map(({ funktion, name, telefon }) => ({ funktion, name, telefon })) }
    );
  const k = await karteBild(p, KARTE_PT * 0.9);
  titel('Situationsplan');
  T.push({ a: 'bild', src: await verkleinert(k.bild, 1800), alt: 'Situationsplan' });
  const leg = legende(p).flat();
  if (leg.length)
    T.push({
      a: 'legende',
      l: leg.map(({ typ, quer }) => ({
        src: symCanvas({ typ, rot: quer ? 90 : 0 }).toDataURL('image/png'),
        t: SYMNAME[typ]
      }))
    });
  const zu = [],
    hd = hydrantDistanz(p);
  if ((p.zufahrt || '').trim()) zu.push(['Zufahrt', p.zufahrt.trim()]);
  if (hd.length)
    zu.push([
      hd.length > 1 ? 'Nächste Hydranten' : 'Nächster Hydrant',
      hd.map(n => (n.nr ? `Nr. ${n.nr} ` : '') + `ca. ${n.m} m Luftlinie`).join(', ')
    ]);
  if (zu.length) {
    titel('Zufahrt und Löschwasser');
    T.push({ a: 'werte', l: zu });
  }
  if (p.schluesselrohr === 'Ja')
    for (const r of [{ titel: p.rohrTitel, fotos: p.fotos }, ...(p.rohre || [])]) {
      const f = r.fotos.filter(Boolean);
      if (f.length) titel('Schlüsselrohr' + (r.titel ? ' ' + r.titel : ''));
      for (const x of f) T.push({ a: 'bild', src: await fotoBild(x, 1.5), alt: 'Schlüsselrohr' });
    }
  const fk = zeilen(p.funk || '').map(t => {
    const m = t.match(/^([^:]{1,40}):\s*(.+)$/);
    return m ? [m[1], m[2]] : ['Funk', t];
  });
  if (fk.length) {
    titel('Kommunikation');
    T.push({ a: 'werte', l: fk });
  }
  const ab = [
    ['Gas', p.abgas],
    ['Strom und PV', p.abstrom],
    ['Wasser', p.abwasser],
    ['Lüftung', p.ablueftung]
  ].filter(z => (z[1] || '').trim());
  if (ab.length) {
    titel('Abschaltungen');
    T.push({ a: 'werte', l: ab });
  }
  if ((p.infos || '').trim()) {
    titel('Weitere Infos');
    T.push({ a: 'absatz', t: p.infos.trim() });
  }
  for (const b of p.infobilder || []) {
    if (!b.foto && !(b.text || '').trim()) continue;
    titel(b.titel || 'Weitere Infos');
    if (b.foto) {
      const i = await ladeBild(b.foto.src);
      T.push({ a: 'bild', src: await fotoBild(b.foto, i.width / i.height), alt: b.titel || 'Bild' });
    }
    if ((b.text || '').trim()) T.push({ a: 'absatz', t: b.text.trim() });
  }
  liste('Wichtige Dokumente', dokListe(p));
  const g = [
    p.nutzung && ['Nutzung', p.nutzung],
    p.personen && ['Personen', p.personen],
    p.geschosse && ['Geschosse', p.geschosse],
    p.wohnungen && ['Wohnungen', p.wohnungen]
  ]
    .filter(Boolean)
    .map(([a, b]) => [a, String(b)]);
  if (g.length) {
    titel('Gebäude');
    T.push({ a: 'werte', l: g });
  }
  return {
    fehler: k.fehler,
    blatt: {
      nr: epNr(p.nr),
      titel: p.name,
      unter: [...adressen(p), p.ort].filter(Boolean).join(', '),
      weg: op ? `https://www.google.com/maps/dir/?api=1&destination=${op[1].toFixed(6)},${op[0].toFixed(6)}` : '',
      stand: `Stand ${datumCH(p.datum)}, ${orgName()}`,
      teile: T
    }
  };
}
/* Für das Online-Paket (huelle/online.js): alle veröffentlichten Pläne. Das Blatt entsteht aus dem veröffentlichten Stand und liegt
   danach im Ordner «handy», damit das nächste Paket nicht alle Karten neu laden muss. */
const HANDY_ART = 1;
const fassung = v => [v.zeit || v.datum, v.fassung].filter(Boolean).join(' ');
const handyStand = p => JSON.stringify([HANDY_ART, fassung(p.veroeffentlicht), kontakteText(p), hinweisText(p)]);
async function handyAblegen(p, blatt) {
  await legeAb(
    unterordner(zustand.wurzel, 'handy'),
    `EP_${p.nr}.json`,
    JSON.stringify({ stand: handyStand(p), zeit: fassung(p.veroeffentlicht), blatt })
  );
}
async function handyHolen(p) {
  let da = null;
  try {
    da = JSON.parse((await lies(await unter('handy'), `EP_${p.nr}.json`)) || 'null');
  } catch {
    /* beschädigt: neu machen */
  }
  // Wird der Plan gerade überarbeitet, gilt weiterhin das Blatt vom Veröffentlichen
  if (
    da &&
    (da.stand === handyStand(p) ||
      (!unveraendert(p) && da.zeit === fassung(p.veroeffentlicht) && JSON.parse(da.stand)[0] === HANDY_ART))
  )
    return da.blatt;
  if (!unveraendert(p)) return null;
  const { blatt, fehler } = await handyBlatt(p);
  if (fehler) throw new Error('Ein Teil der Karte konnte nicht geladen werden.');
  await handyAblegen(p, blatt).catch(e => console.warn(e));
  return blatt;
}
// Was im Dossier steckt und sich darum einzeln öffnen lässt, und was nur als Hinweis dasteht
function dokumente(p) {
  const drin = p.anhaenge.filter(
      a => p.veroeffentlicht.dateien.includes(a.datei) && /\.(pdf|jpe?g|png)$/i.test(a.datei)
    ),
    zeile = new Set(drin.map(a => anhangZeile(a, p)));
  return {
    inhalt: [
      ...leitungTitel(p).map(titel => ({ titel, zusatz: '' })),
      ...drin.map(a => ({ ...anhangTitel(a, p), ...(a.datei === fpDatei(p.nr) ? { fplan: 1 } : {}) }))
    ],
    notizen: zeilen(dokListe(p)).filter(t => !zeile.has(t))
  };
}
export async function epPaket() {
  await listeLaden();
  await kontakteFrisch({ kontakte: [] });
  const l = [],
    weg = [],
    da = new Set();
  for (const p of zustand.plaene) {
    const v = p.veroeffentlicht;
    if (!v || !hier(p)) {
      weg.push({ nr: epNr(p.nr), name: p.name, grund: 'noch nicht veröffentlicht' });
      continue;
    }
    da.add(`EP_${p.nr}.json`);
    const pdf = (name, datei, art) =>
      v.dateien.includes(datei)
        ? [{ name, art, hole: async () => holeDatei(await ordnerHandle(v.ordner, false, zustand.ziel), datei) }]
        : [];
    l.push({
      gruppe: 'Einsatzpläne',
      konzepte: p.konzepte || [],
      // Einsatzkonzepte und Feuerwehrpläne, die das veröffentlichte Dossier schon enthält
      enthaelt: v.dateien.includes(dossierDatei(p.nr))
        ? p.anhaenge.filter(a => (a.ek || a.typ === 'FP') && v.dateien.includes(a.datei)).map(a => a.ek || a.datei)
        : [],
      datum: v.datum,
      fassung: v.fassung || `${v.datum} ${v.zeit}`,
      schluessel: Nummern.schluessel(p.nr),
      nr: epNr(p.nr),
      name: p.name,
      adresse: adressen(p).join(', '),
      adressen: adressen(p),
      ort: p.ort,
      pos: planOrt(p),
      haus: p.karte?.gebaeude || [],
      blatt: () => handyHolen(p),
      // Wird der Plan überarbeitet, passt die Liste vielleicht nicht mehr zum veröffentlichten Dossier
      ...(unveraendert(p) ? dokumente(p) : {}),
      pdf: [...pdf('Einsatzplan', epDatei(p.nr), 'plan'), ...pdf('Dossier', dossierDatei(p.nr), 'dossier')],
      hinweis: unveraendert(p) ? '' : `Dieser Plan wird überarbeitet. Hier steht die Fassung vom ${datumCH(v.datum)}.`
    });
  }
  // Blätter von gelöschten Plänen wegräumen
  const dir = await unter('handy');
  for await (const [n] of dir.entries())
    if (/^EP_.*\.json$/.test(n) && !da.has(n)) await dir.removeEntry(n).catch(e => console.warn(e));
  return {
    l: l.sort(
      (a, b) => a.ort.localeCompare(b.ort, 'de') || a.adresse.localeCompare(b.adresse, 'de', { numeric: true })
    ),
    weg
  };
}
