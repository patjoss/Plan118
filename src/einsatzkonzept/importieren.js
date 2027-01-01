/* ---------- Einsatzkonzept aus einer ausgefüllten Vorlage (gemeinsam/einlesen.js) ---------- */
import { importFenster, zahlwort } from '../gemeinsam/importfenster.js';
import { alles } from './aufbau.js';
import { merke, oeffne, vergeben } from './bearbeiten.js';
import { datei } from './bestand.js';
import { rahmen } from './formular.js';
import { melde, neueId } from './grund.js';
import { eigenesBild, grundkarte } from './karte/bild.js';
import { BASEN, KARTENSYM } from './karte/grundkarten.js';
import { freieNr, neuAblegen } from './neu.js';
import { TOKEN } from './stammwerte.js';
import { uebernehmen } from './uebernahme/fenster.js';
import { VORLAGEN, baustein, neuesKonzept } from './vorlagen.js';
import { zustand } from './zustand.js';

const DARSTELLUNG = { Abhaken: 'haken', Nummeriert: 'nummern', Punkte: 'punkte', Fliesstext: 'text' },
  SYMBOL = { Uhr: 'uhr', Warnung: 'warn', Info: 'info' },
  FORMAT = { 'A4 hoch': 'a4h', 'A4 quer': 'a4q', 'A3 quer': 'a3q' },
  TYPEN = ['Auftrag', 'Text', 'Tabelle', 'Bilder', 'Karte'],
  abschnitt = (titel, darstellung, farbe, text) => ({ titel, darstellung, farbe, symbol: '', text }),
  KARTE = {
    mitte: [2672000, 1251000],
    breite: 800,
    grundkarte: 'av',
    zeichen: [{ typ: 'eingang', ort: [2672010, 1251020], drehung: 0 }],
    texte: [{ text: 'Sammelplatz', ort: [2672080, 1251060], zeigtAuf: [2672020, 1251030] }]
  };
const stamm = art => zustand.stamm.eintraege.filter(e => e.art === art);

function vorlageInhalt() {
  const v = neuesKonzept('', '', 'leer');
  return {
    anleitung: [
      'Ein Einsatzkonzept hat eine Seite 1 mit dem Wichtigsten, danach beliebig viele Bausteine und am Schluss eine Abschlussseite. Seite 1 muss für sich allein genügen: Auslöser, Auftrag, Sofortmassnahmen und Sicherheit gehören dorthin, Einzelheiten in die Bausteine.',
      'Pro Auftrag oder Standort ein Baustein «Auftrag» mit den Abschnitten Was, Wo, Womit und Eskalation. Listen mit mehreren Angaben pro Zeile werden eine «Tabelle».',
      'Im Text eines Abschnitts: «# » am Zeilenanfang ist ein Zwischentitel, «- » ein Unterpunkt, «> » eine Zeile ohne Punkt. **fett** und !!rot!! heben hervor, bitte sparsam.',
      'In Tabellen: «[]» ist ein Kästchen zum Abhaken. «# » in der ersten Zelle macht die Zeile zum Zwischentitel, «[gelb] », «[orange] », «[grün] », «[blau] » oder «[grau] » davor färbt sie.',
      'Funkkanäle und Kontakte sind in Plan118 hinterlegt. Setze im Text ihr Kürzel in geschweiften Klammern ein, zum Beispiel {F-ELZ}, und bei «funk» und «kontakt» das Kürzel ohne Klammern. Andere Kontakte schreibst du aus.',
      'Bilder gehen nur als data:image/jpeg;base64 oder data:image/png;base64. Kannst du sie nicht aus dem Dokument holen, lässt du den Baustein weg und nennst die Bilder in deiner Antwort.'
    ],
    auswahl: {
      art: [...Object.values(VORLAGEN).map(x => x.name), 'oder ein eigenes Wort'],
      darstellung: Object.keys(DARSTELLUNG),
      farbe: ['schwarz', 'rot'],
      symbol: ['', ...Object.keys(SYMBOL)],
      baustein: TYPEN,
      format: Object.keys(FORMAT),
      grundkarte: Object.fromEntries(Object.entries(BASEN).map(([k, [n]]) => [k, n])),
      funk: Object.fromEntries(stamm('funk').map(e => [e.k, e.b])),
      // Ohne Telefonnummern: Die Datei geht aus dem Haus
      kontakte: Object.fromEntries(stamm('kontakt').map(e => [e.k, e.a])),
      zeichen: Object.fromEntries(KARTENSYM.map(([k, s]) => [k, s.name]))
    },
    beispiele: [
      {
        baustein: 'Auftrag',
        titel: 'Sperre 1: Dorfbach',
        neueSeite: true,
        abschnitte: [
          abschnitt('Was:', 'Nummeriert', 'schwarz', ['# Ölsperre erstellen', 'Sperre schräg zur Strömung legen']),
          abschnitt('Wo:', 'Fliesstext', 'schwarz', ['Brücke Schulstrasse']),
          abschnitt('Womit:', 'Abhaken', 'schwarz', ['1 Chargierter, 3 AdF', 'Schwimmwesten']),
          abschnitt('Eskalation:', 'Fliesstext', 'schwarz', ['Weiter mit Sperre 2'])
        ],
        karte: KARTE,
        legende: 'Gelb = Dorfbach'
      },
      {
        baustein: 'Text',
        titel: 'Checkliste',
        neueSeite: false,
        abschnitte: [abschnitt('Aufgaben:', 'Abhaken', 'schwarz', ['Strom ausschalten'])]
      },
      {
        baustein: 'Tabelle',
        titel: 'Material',
        neueSeite: false,
        spalten: [
          { titel: 'Anzahl', breite: 15 },
          { titel: 'Material', breite: 70 },
          { titel: 'Geladen', breite: 15 }
        ],
        zeilen: [['2', 'Tauchpumpe', '[]']],
        leereZeilen: 0
      },
      {
        baustein: 'Bilder',
        titel: 'Bildanleitung',
        neueSeite: true,
        spalten: 2,
        bilder: [{ bild: 'data:image/jpeg;base64,…', text: ['Schieber nach rechts drehen'] }]
      },
      { baustein: 'Karte', titel: 'Übersicht', format: 'A4 quer', karte: KARTE, legende: '' }
    ],
    plan: {
      titel: '',
      untertitel: '',
      art: v.art,
      seite1: {
        kennzahlen: [{ titel: '', wert: '' }],
        funk: v.seite1.funk,
        eigenerKanal: v.seite1.eigen,
        kontakt: '',
        abschnitte: [
          { ...abschnitt('Sofortmassnahmen', 'Abhaken', 'rot', []), symbol: 'Uhr' },
          { ...abschnitt('Sicherheit', 'Punkte', 'schwarz', []), symbol: 'Warnung' }
        ],
        zeilen: v.seite1.zeilen.map(z => ({ titel: z.t, text: [] })),
        karte: null,
        legende: ''
      },
      bausteine: [],
      abschluss: {
        ohneSeite: false,
        abschnitte: v.schluss.abschnitte.map(a => abschnitt(a.titel, 'Abhaken', a.farbe, a.text.split('\n')))
      }
    }
  };
}

/* ---------- Lesen ---------- */
function lesen(p, L) {
  L.nur(p, ['titel', 'untertitel', 'art', 'seite1', 'bausteine', 'abschluss'], 'Konzept');
  const schluessel = new Set(zustand.stamm.eintraege.map(e => e.k)),
    kuerzel = (v, name, art) => {
      const k = L.zeile(v, name).replace(/^\{(.*)\}$/, '$1');
      if (!k || stamm(art).some(e => e.k === k)) return k;
      L.hinweis(`${name}: Das Kürzel «${k}» gibt es in den Stammdaten nicht, weggelassen`);
      return '';
    },
    text = (v, name) => {
      const t = L.text(v, name);
      for (const [, k] of t.matchAll(TOKEN))
        if (!schluessel.has(k)) L.hinweis(`${name}: Das Kürzel {${k}} gibt es in den Stammdaten nicht`);
      return t;
    },
    farbe = (v, wo) => L.wahl(v, `${wo}, Farbe`, ['schwarz', 'rot'], 'schwarz'),
    abschnitte = (v, wo) =>
      L.liste(v, wo, 30).map((roh, i) => {
        const ort = `${wo}, Abschnitt ${i + 1}`,
          a = L.nur(L.objekt(roh, ort), ['titel', 'darstellung', 'farbe', 'symbol', 'text'], ort),
          s = SYMBOL[L.wahl(a.symbol, `${ort}, Symbol`, Object.keys(SYMBOL), '')];
        return {
          titel: L.zeile(a.titel, ort),
          farbe: farbe(a.farbe, ort),
          art: DARSTELLUNG[L.wahl(a.darstellung, `${ort}, Darstellung`, Object.keys(DARSTELLUNG), 'Punkte')],
          ...(s ? { icon: s } : {}),
          text: text(a.text, ort)
        };
      }),
    karte = (roh, wo) => {
      if (roh == null || roh === '') return null;
      const ort = `${wo}, Karte`,
        k = L.nur(L.objekt(roh, ort), ['mitte', 'breite', 'grundkarte', 'zeichen', 'texte'], ort),
        m = L.ort(k.mitte, ort);
      if (!m) return null;
      const b = L.zahl(k.breite, `${ort}, Breite`, 40, 50000, 800),
        elemente = [];
      for (const z of L.liste(k.zeichen, ort)) {
        const o = L.objekt(z, ort),
          typ = L.wahl(
            o.typ,
            `${ort}, Zeichen`,
            KARTENSYM.map(([s]) => s),
            ''
          ),
          stelle = L.ort(o.ort, ort);
        if (typ && stelle)
          elemente.push({
            id: neueId(),
            art: 'sym',
            typ,
            p: stelle,
            rot: L.zahl(o.drehung, `${ort}, Drehung`, -360, 360, 0)
          });
      }
      for (const z of L.liste(k.texte, ort)) {
        const o = L.objekt(z, ort),
          t = L.text(o.text, ort, 300),
          stelle = L.ort(o.ort, ort),
          ziel = L.ort(o.zeigtAuf, ort);
        if (t && stelle)
          elemente.push({
            id: neueId(),
            art: 'text',
            typ: '',
            text: t,
            stil: 'rot',
            p: stelle,
            ...(ziel ? { ziel } : {})
          });
      }
      return {
        e: m[0],
        n: m[1],
        b,
        basis: L.wahl(k.grundkarte, `${ort}, Grundkarte`, Object.keys(BASEN), 'av'),
        parzellen: false,
        el: elemente
      };
    };
  const bausteine = L.liste(p.bausteine, 'Bausteine', 80)
    .map((roh, i) => {
      const o = L.objekt(roh, `Baustein ${i + 1}`),
        titel = L.zeile(o.titel, `Baustein ${i + 1}, Titel`),
        wo = `Baustein ${i + 1}${titel ? ` «${titel}»` : ''}`,
        typ = L.wahl(o.baustein, wo, TYPEN, ''),
        neueSeite = L.janein(o.neueSeite, `${wo}, neue Seite`, true),
        legende = L.zeile(o.legende, wo, 300);
      L.nur(
        o,
        {
          Tabelle: ['baustein', 'titel', 'neueSeite', 'spalten', 'zeilen', 'leereZeilen'],
          Bilder: ['baustein', 'titel', 'neueSeite', 'spalten', 'bilder'],
          Karte: ['baustein', 'titel', 'neueSeite', 'format', 'karte', 'legende']
        }[typ] || ['baustein', 'titel', 'neueSeite', 'abschnitte', 'karte', 'legende'],
        wo
      );
      if (typ === 'Auftrag')
        return baustein('auftrag', {
          titel,
          neueSeite,
          abschnitte: abschnitte(o.abschnitte, wo),
          karte: karte(o.karte, wo),
          legende
        });
      if (typ === 'Text') {
        const k = karte(o.karte, wo);
        return baustein('text', {
          titel,
          neueSeite,
          abschnitte: abschnitte(o.abschnitte, wo),
          ...(k ? { karte: k, mitKarte: true, legende } : {})
        });
      }
      if (typ === 'Karte')
        return baustein('karte', {
          titel,
          format: FORMAT[L.wahl(o.format, `${wo}, Format`, Object.keys(FORMAT), 'A4 quer')],
          karte: karte(o.karte, wo),
          legende
        });
      if (typ === 'Bilder')
        return baustein('bilder', {
          titel,
          neueSeite,
          spalten: L.zahl(o.spalten, `${wo}, Spalten`, 1, 3, 2),
          roh: L.liste(o.bilder, wo, 40)
            .map(b => {
              const x = L.objekt(b, wo),
                bild = typeof x.bild === 'string' ? x.bild.trim() : '';
              if (/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=\s]+$/.test(bild))
                return { bild, text: text(x.text, wo) };
              L.hinweis(`${wo}: ein Bild fehlt, bitte danach selbst einfügen`);
              return null;
            })
            .filter(Boolean)
        });
      if (typ !== 'Tabelle') return null;
      const spalten = L.liste(o.spalten, wo, 12).map(s => {
        const x = L.objekt(s, wo);
        return { t: L.zeile(x.titel, wo), b: L.zahl(x.breite, `${wo}, Breite`, 1, 100, 20) };
      });
      if (!spalten.length) {
        L.hinweis(`${wo}: Tabelle ohne Spalten, weggelassen`);
        return null;
      }
      const zeilen = L.liste(o.zeilen, wo, 400).map(z => {
        const l = L.liste(z, wo, 60);
        if (l.length > spalten.length) L.hinweis(`${wo}: Eine Zeile hat zu viele Zellen, der Rest fehlt`);
        return spalten.map((_, j) => text(l[j], wo));
      });
      return baustein('tabelle', {
        titel,
        neueSeite,
        spalten: spalten.map((s, j) => (zeilen.length && zeilen.every(z => z[j] === '[]') ? { ...s, box: true } : s)),
        zeilen,
        leer: Math.round(L.zahl(o.leereZeilen, `${wo}, leere Zeilen`, 0, 60, 0))
      });
    })
    .filter(Boolean);

  const s1 = L.nur(
      L.objekt(p.seite1, 'Seite 1'),
      ['kennzahlen', 'funk', 'eigenerKanal', 'kontakt', 'abschnitte', 'zeilen', 'karte', 'legende'],
      'Seite 1'
    ),
    sch = L.nur(L.objekt(p.abschluss, 'Abschluss'), ['ohneSeite', 'abschnitte'], 'Abschluss'),
    d = neuesKonzept('', L.zeile(p.titel, 'Titel', 120), 'leer'),
    funk = L.liste(s1.funk, 'Funk', 12)
      .map(k => kuerzel(k, 'Funk', 'funk'))
      .filter(Boolean);
  Object.assign(d, {
    untertitel: L.zeile(p.untertitel, 'Untertitel'),
    art: L.zeile(p.art, 'Art', 40) || VORLAGEN.leer.name,
    bausteine
  });
  Object.assign(d.seite1, {
    kennzahlen: L.liste(s1.kennzahlen, 'Kennzahlen', 8)
      .map(k => L.objekt(k, 'Kennzahlen'))
      .map(k => ({ t: L.zeile(k.titel, 'Kennzahlen', 60), w: L.zeile(k.wert, 'Kennzahlen', 60) }))
      .filter(k => k.t || k.w),
    funk,
    eigen: kuerzel(s1.eigenerKanal, 'Eigener Kanal', 'funk'),
    kontakt: kuerzel(s1.kontakt, 'Kontakt', 'kontakt'),
    abschnitte: abschnitte(s1.abschnitte, 'Seite 1'),
    zeilen: L.liste(s1.zeilen, 'Seite 1', 20)
      .map(z => L.objekt(z, 'Seite 1'))
      .map(z => ({ t: L.zeile(z.titel, 'Seite 1', 60), text: text(z.text, 'Seite 1') })),
    karte: karte(s1.karte, 'Seite 1'),
    legende: L.zeile(s1.legende, 'Seite 1', 300)
  });
  d.schluss.ohne = L.janein(sch.ohneSeite, 'Abschluss');
  if (sch.abschnitte) d.schluss.abschnitte = abschnitte(sch.abschnitte, 'Abschluss');
  if (!d.titel) L.hinweis('Der Titel fehlt');
  return {
    titel: d.titel,
    punkte: [
      `Seite 1 mit ${zahlwort(d.seite1.abschnitte.length, 'Abschnitt', 'Abschnitten') || 'dem Kopf'}`,
      zahlwort(bausteine.length, 'Baustein', 'Bausteine') &&
        `${zahlwort(bausteine.length, 'Baustein', 'Bausteine')}: ${bausteine.map(b => b.titel || 'ohne Titel').join(', ')}`,
      `Bekommt die Nummer ${freieNr()}`
    ],
    anlegen: () => anlegen(d)
  };
}
const alsDatei = u => {
  const [kopf, b64] = u.split(',');
  return new File([Uint8Array.from(atob(b64.replace(/\s/g, '')), c => c.charCodeAt(0))], 'Bild', {
    type: kopf.slice(5, kopf.indexOf(';'))
  });
};
const grenze = (v, m) => (m > 0 ? Math.max(-m, Math.min(m, v)) : 0);
// Zuschnitt, Drehung und Zeichnungen stehen in Word neben dem Bild. Auf dem Bild ist die Mitte bei 0, 0 und die Breite 1000.
async function bildAus(x) {
  let f = x.datei || alsDatei(x.bild);
  const [l, o, r, u] = x.schnitt || [0, 0, 0, 0];
  const [sx, sy] = x.spiegel || [1, 1];
  if (x.dreh || l + o + r + u || sx < 0 || sy < 0) {
    const b = await createImageBitmap(f),
      w = Math.max(1, b.width * (1 - l - r)),
      h = Math.max(1, b.height * (1 - o - u)),
      c = new OffscreenCanvas(...(x.dreh % 2 ? [h, w] : [w, h])),
      z = c.getContext('2d');
    z.translate(c.width / 2, c.height / 2);
    z.rotate((x.dreh * Math.PI) / 2);
    z.scale(sx, sy);
    z.drawImage(b, b.width * l, b.height * o, w, h, -w / 2, -h / 2, w, h);
    f = await c.convertToBlob();
  }
  const k = await eigenesBild(f),
    hoehe = 1000 * k.bg.v,
    // Ungefähr so gross steht das Bild auf dem Blatt
    mm = Math.min(160, 94 / k.bg.v) / 1000,
    p = ([a, b]) => [Math.round((a - 0.5) * 1000), Math.round((0.5 - b) * hoehe)];
  for (const z of x.zeichen || []) {
    for (const pts of z.linien || [])
      k.el.push({
        id: neueId(),
        art: 'strich',
        typ: z.pfeil ? 'pfeil' : 'linie',
        pts: pts.map(p),
        leg: '-',
        ...(z.farbe ? { farbe: z.farbe } : {})
      });
    if (!z.mitte) continue;
    // Ein Schild am Rand rückt so weit hinein, dass man es lesen kann
    const zeilen = z.text.split('\n'),
      [a, b] = p(z.mitte);
    k.el.push({
      id: neueId(),
      art: 'text',
      typ: '',
      text: z.text,
      stil: 'rot',
      p: [
        grenze(a, 500 - (Math.max(...zeilen.map(t => t.length)) * 0.95 + 2) / mm),
        grenze(b, hoehe / 2 - (zeilen.length * 2 + 1) / mm)
      ],
      ...(z.ziel ? { ziel: p(z.ziel) } : {})
    });
  }
  return k;
}
export async function anlegen(vorlage) {
  const d = { ...structuredClone(vorlage), nr: freieNr() },
    fehlt = [];
  melde('Wird angelegt …');
  const roh = new Map(),
    rohKarte = new Map();
  for (const b of d.bausteine) {
    if (b.roh) roh.set(b.id, b.roh);
    if (b.rohKarte) rohKarte.set(b.id, b.rohKarte);
    delete b.roh;
    delete b.rohKarte;
  }
  await neuAblegen(d);
  await oeffne(d.nr, true);
  const doc = zustand.doc;
  // Bilder und Kartenhintergründe kommen erst jetzt dazu: Das offene Konzept schützt sie vor dem Aufräumen
  for (const b of doc.bausteine) {
    for (const x of roh.get(b.id) || [])
      try {
        b.bilder.push({ karte: await bildAus(x), text: x.text });
      } catch {
        fehlt.push(`ein Bild bei «${b.titel}»`);
      }
    if (rohKarte.has(b.id))
      try {
        b.karte = await bildAus(rohKarte.get(b.id));
      } catch {
        fehlt.push(`das Bild bei «${b.titel}»`);
      }
  }
  for (const [o, v, name] of [
    [doc.seite1, rahmen(), 'Seite 1'],
    ...doc.bausteine.filter(b => b.karte).map(b => [b, rahmen(b), b.titel])
  ])
    if (o.karte && !o.karte.eigen)
      try {
        o.karte.bg = await grundkarte(o.karte, v);
      } catch (e) {
        console.warn(e);
        fehlt.push(`die Karte bei «${name}»`);
        o.karte = null;
      }
  if (zustand.doc !== doc) return;
  if (roh.size || rohKarte.size || doc.seite1.karte || doc.bausteine.some(b => b.karte)) merke();
  alles();
  melde(
    fehlt.length
      ? `${d.nr} ist angelegt. Es fehlt noch: ${fehlt.join(', ')}.`
      : `${d.nr} ist als Entwurf angelegt. Bitte mit dem Dokument vergleichen.`,
    !!fehlt.length
  );
}
// Auch die Sicherung eines ganzen Konzepts lässt sich hier einlesen. Sie überschreibt nie etwas.
async function sicherung(d) {
  if (d.plan118 || !d.seite1) return false;
  if (!d.bausteine || !/^[\w-]+$/.test(d.nr || ''))
    throw new Error('Diese Datei ist keine Sicherung eines Einsatzkonzepts.');
  if (await zustand.ablage.lies(datei(d.nr)))
    throw new Error(`${d.nr} ist schon vorhanden und wird nicht überschrieben.`);
  if (vergeben(d.nr)) throw new Error(`${d.nr} ist schon vergeben.`);
  d.veroeffentlicht = null;
  await neuAblegen(d);
  await oeffne(d.nr);
  return true;
}
const mitKi = () =>
  importFenster({
    art: 'einsatzkonzept',
    was: 'ein fertiger Entwurf',
    inhalt: vorlageInhalt,
    lesen,
    sonst: sicherung
  });
export const importieren = () => uebernehmen({ mitKi });
