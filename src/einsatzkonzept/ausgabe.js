/* ---------- Konzept als Blatt: Markdown und Online-Paket ----------
   ohneKontakte: Bei Kontakten steht nur der Name, ohne Telefonnummer.
   online: Bausteine mit online:false fehlen. Im PDF steht immer alles. */
import { datei, ladeAlles } from './bestand.js';
import { rahmen } from './formular.js';
import { pdfDatei } from './freigabe.js';
import { datumCH, el, herunterladen, melde } from './grund.js';
import { legende, legendenBild, malKarte } from './karte/bild.js';
import { bildLaden, bilder } from './karte/grundkarten.js';
import { gehoertNachOben } from './vorlagen.js';
import { stuecke } from './seiten.js';
import { TOKEN, abfrage, eintrag } from './stammwerte.js';
import { zustand } from './zustand.js';
import { naheVon, zuText } from './zuteilung.js';
import { markeOnline } from '../teile/ortsmarke.js';
import { Handy } from '../gemeinsam/handy.js';
import { orgName } from '../teile/organisation.js';

export const klein = (k, v) => {
  const c = el('canvas', { width: 1500, height: Math.round(1500 * v) });
  malKarte(c.getContext('2d'), k, c.width, c.height, 1500 / 160);
  return c.toDataURL('image/jpeg', 0.85);
};
// Ein Baustein ohne Titel gehört zum Blatt darüber und fällt mit ihm weg
export function fuerOnline(l) {
  let weg = false;
  return l.filter(b => {
    weg = b.online === false || (weg && gehoertNachOben(b));
    return !weg;
  });
}
export async function ekBlatt(d, { ohneKontakte = false, online = false } = {}) {
  await Promise.all(Object.entries(d.bilder || {}).map(([id, u]) => bildLaden(id, u)));
  const q = abfrage(d),
    T = [],
    text = t =>
      q.text(
        ohneKontakte
          ? String(t ?? '').replace(TOKEN, (g, k) => {
              const e = eintrag(k, d);
              return e?.art === 'kontakt' ? e.a : g;
            })
          : (t ?? '')
      ),
    fett = t => stuecke(text(t)).map(s => ({ t: s.t, ...(s.b ? { b: 1 } : {}), ...(s.c ? { c: 1 } : {}) })),
    rein = t => text(t).replace(/\*\*|!!/g, '');
  const karte = (k, v, leg) => {
    if (!k?.bg) return;
    T.push({ a: 'bild', src: klein(k, v), alt: 'Karte', ...(leg?.trim() ? { t: fett(leg) } : {}) });
    const l = legende(k);
    if (l.length)
      T.push({ a: 'legende', l: l.map(e => ({ src: legendenBild(e.key).toDataURL('image/png'), t: e.name })) });
  };
  function abschnitt(a, ebene) {
    if (!a.text.trim()) return;
    T.push({
      a: ebene,
      t: ebene === 'titel' ? rein(a.titel) : fett(a.titel),
      ...(a.farbe === 'rot' && ebene === 'titel' ? { rot: true } : {})
    });
    let l = null,
      n = 0;
    const reihe = () => {
      if (!l) {
        l = {
          a: 'liste',
          l: [],
          ...(a.art === 'haken' ? { haken: true } : a.art === 'nummern' ? { nummern: true, ab: n + 1 } : {})
        };
        T.push(l);
      }
      return l.l;
    };
    for (const roh of a.text.split('\n')) {
      const z = roh.trim();
      if (!z) continue;
      if (/^# /.test(z)) {
        l = null;
        n = 0;
        T.push({ a: 'zwischentitel', t: fett(z.slice(2)) });
      } else if (/^> /.test(z) || a.art === 'text') {
        l = null;
        T.push({ a: 'absatz', t: fett(z.replace(/^> /, '')) });
      } else if (/^- /.test(z)) reihe().push({ t: fett(z.slice(2)), unter: true });
      else {
        reihe().push({ t: fett(z) });
        n++;
      }
    }
  }
  function tabelle(o) {
    const zeilen = [];
    for (const z of o.zeilen) {
      if (/^# /.test(z[0] || '')) {
        zeilen.push({ balken: fett(z[0].slice(2)) });
        continue;
      }
      if (!z.some(v => (v || '').replace(/^\[[^\]]*\] ?/, '').trim())) continue;
      let ton = '';
      const l = o.spalten.map((_, i) => {
        let t = text(z[i] ?? '');
        const f = t.match(/^\[(gelb|orange|grün|blau|grau)\] ?/);
        if (f) {
          ton = f[1];
          t = t.slice(f[0].length);
        }
        return stuecke(t.replace(/^\[ ?\] ?/, '☐ ')).map(s => ({
          t: s.t,
          ...(s.b ? { b: 1 } : {}),
          ...(s.c ? { c: 1 } : {})
        }));
      });
      zeilen.push({ l, ...(ton ? { ton } : {}) });
    }
    if (zeilen.length) T.push({ a: 'tabelle', kopf: o.spalten.map(c => rein(c.t || '')), zeilen });
  }
  const link = o => {
    if (/^https?:\/\/\S+$/.test(o.link?.trim() || ''))
      T.push({ a: 'link', href: o.link.trim(), t: rein(o.linkText || '') || 'Mehr dazu' });
  };
  const S = d.seite1,
    frei = d.freigabe,
    kz = S.kennzahlen.filter(z => z.w?.trim());
  if (!frei) T.push({ a: 'absatz', t: [{ t: 'Entwurf, nicht freigegeben', b: 1, c: 1 }] });
  if (kz.length) T.push({ a: 'werte', l: kz.map(z => [rein(z.t), rein(z.w)]) });
  const c = q.kontakt(S.kontakt);
  if (c && !ohneKontakte) T.push({ a: 'kontakte', l: [{ funktion: c.a, name: '', telefon: c.b }] });
  const f = S.funk.map(k => q.funk(k)).filter(Boolean);
  if (f.length)
    T.push(
      { a: 'titel', t: 'Funk' },
      { a: 'werte', l: f.map(e => [e.b || 'Kanal', e.a, !!S.funkRot && e.k === S.eigen]) }
    );
  karte(S.karte, (+S.hoehe || 71) / 160, S.legende);
  if (!d.schluss.ohne) S.abschnitte.forEach(a => abschnitt(a, 'titel'));
  const zl = S.zeilen.filter(z => z.text?.trim());
  if (zl.length)
    T.push({ a: 'tabelle', kopf: ['', ''], zeilen: zl.map(z => ({ l: [fett(`**${z.t}**`), fett(z.text)] })) });
  if (d.schluss.ohne) S.abschnitte.forEach(a => abschnitt(a, 'titel'));
  link(S);
  for (const b of online ? fuerOnline(d.bausteine) : d.bausteine) {
    if (b.titel.trim()) T.push({ a: 'titel', t: rein(b.titel), kapitel: 1 });
    karte(b.karte, b.typ === 'karte' ? b.karte?.bg?.v : rahmen(b), b.legende);
    if (b.einleitung?.trim()) T.push({ a: 'absatz', t: fett(b.einleitung) });
    if (b.typ === 'tabelle') tabelle(b);
    for (const p of b.bilder || []) {
      if (p.karte?.bg)
        T.push({
          a: 'bild',
          src: klein(p.karte, p.karte.bg.v),
          alt: 'Bild',
          ...(p.text?.trim() ? { t: fett(p.text) } : {})
        });
      else if (p.text?.trim()) T.push({ a: 'absatz', t: fett(p.text) });
    }
    (b.abschnitte || []).forEach(a => abschnitt(a, 'zwischentitel'));
    link(b);
  }
  const S9 = (d.schluss.ohne ? [] : d.schluss.abschnitte || []).filter(a => a.text.trim());
  if (S9.length) {
    T.push({ a: 'titel', t: 'Abschluss', kapitel: 1 });
    S9.forEach(a => abschnitt(a, 'zwischentitel'));
  }
  return {
    nr: d.nr,
    titel: rein(d.titel) || 'Ohne Titel',
    unter: rein(d.untertitel),
    stand: `Version ${d.version}, Stand ${datumCH(d.stand)}${frei ? `, freigegeben von ${frei.name}` : ', Entwurf'}, ${orgName()}`,
    teile: T
  };
}
// Ein Konzept ohne Bilder ist eine einzelne Datei, sonst kommt ein ZIP mit den Bildern daneben
export async function alsMarkdown() {
  const { text, bilder } = Handy.markdown(await ekBlatt(zustand.doc)),
    name = pdfDatei().replace(/\.pdf$/, '');
  if (!bilder.length) return herunterladen(new Blob([text], { type: 'text/markdown' }), name + '.md');
  const z = { [name + '/' + name + '.md']: new TextEncoder().encode(text) };
  for (const b of bilder)
    z[name + '/' + b.name] = [new Uint8Array(await (await fetch(b.src)).arrayBuffer()), { level: 0 }];
  herunterladen(new Blob([fflate.zipSync(z)], { type: 'application/zip' }), name + '_Markdown.zip');
  melde(`Markdown mit ${bilder.length === 1 ? 'einem Bild' : bilder.length + ' Bildern'} heruntergeladen.`);
}
export async function ekPaket({ ohneKontakte }) {
  await ladeAlles();
  const l = [],
    weg = [];
  for (const d of zustand.konzepte) {
    const v = d.veroeffentlicht;
    if (!v || !zustand.ziel) {
      weg.push({ nr: d.nr, name: d.titel, grund: 'noch nicht veröffentlicht' });
      continue;
    }
    const z = d.zuteilung,
      m = naheVon(d) || (d.seite1.karte?.e ? [d.seite1.karte.e, d.seite1.karte.n] : null),
      frei = !!d.freigabe;
    l.push({
      gruppe: 'Einsatzkonzepte',
      schluessel: d.nr,
      datum: v.d,
      fassung: `${v.d} ${v.v}`,
      nr: d.nr,
      name: [d.titel, d.untertitel].filter(Boolean).join(', ') || 'Ohne Titel',
      adresse: z?.art ? zuText(d) : '',
      gilt: z?.art ? { art: z.art, text: z.text || '' } : null, // für «Ordner drucken»
      ort: 'Einsatzkonzepte',
      ...markeOnline(z?.marke, m, 'dok'),
      blatt: async () => {
        if (!frei) return null;
        const ganz = JSON.parse(await zustand.ablage.lies(datei(d.nr)));
        try {
          return await ekBlatt(ganz, { ohneKontakte, online: true });
        } finally {
          if (!zustand.doc && !zustand.gehtAuf) for (const id of Object.keys(ganz.bilder || {})) bilder.delete(id);
        }
      },
      pdf: [
        {
          name: 'Einsatzkonzept',
          art: 'konzept',
          hole: async () =>
            (await (await zustand.ziel.getDirectoryHandle('Einsatzkonzepte')).getFileHandle(v.datei)).getFile()
        }
      ],
      hinweis: frei ? '' : `Dieses Konzept wird überarbeitet. Das PDF ist die freigegebene Version ${v.v}.`
    });
  }
  return { l, weg };
}
