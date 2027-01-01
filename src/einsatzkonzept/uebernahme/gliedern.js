/* ---------- Aus einem Word-Dokument wird ein Konzept ----------
   Feste Regeln, keine KI. Feuerwehren schreiben ihre Konzepte sehr verschieden, darum gilt: Was sich erkennen lässt, kommt an seinen Platz,
   alles andere bleibt in der Reihenfolge des Dokuments als Text stehen. Am Schluss zeigt eine Gegenprobe, was fehlt. */
import { baustein } from '../vorlagen.js';
import { texte } from './docx.js';

export const istAbsender = t => ABSENDER.test(t);
// Die vier Angaben, ohne die Seite 1 nichts nützt
export const FELDER = [
  ['ausloeser', 'Auslöser', /^(auslöser|ausgangslage|einleitung|ereignis|alarmierung bei|wann)$/i],
  ['auftrag', 'Auftrag', /^(auftrag|ziele?|zweck|zielsetzung|absicht)$/i],
  ['sofort', 'Sofortmassnahmen', /^(sofortmassnahmen( .{1,25})?|erste massnahmen|erstmassnahmen|sofort|wichtig)$/i],
  [
    'sicher',
    'Sicherheit',
    /^(sicherheit|sicherheitsbestimmungen|sicherheitshinweise|gefahren|eigenschutz|schutzmassnahmen)$/i
  ]
];
const DARSTELLUNG = [
    [/^(was|aufgaben?|vorgehen|massnahmen|ablauf|tätigkeiten)$/i, 'nummern'],
    [/^(womit|material|materialliste|mittel|checkliste|ausrüstung|personal)$/i, 'haken']
  ],
  ROT = /^(sicherheit|gefahren?|achtung|eigenschutz)$/i,
  AUFTRAG = /^(was|wo|womit|wer|auftrag|standort|material|mittel|eskalation|anfahrt|zufahrt|personal)$/i,
  KARTE = /^(karte|plan|situation|situationsplan|lageplan|übersicht|übersichtsplan|standort)$/i,
  // Steht auf Deckblättern und braucht es nicht, Plan118 setzt es selbst
  NEBENBEI =
    /^(konzept|einsatzkonzept|einsatzplanung|checkliste|merkblatt|anleitung|inhalt|inhaltsverzeichnis|(version|stand|datum|ausgabe|seite)\b.*|v?[\d.]+|[A-Z]{1,4}[- ]\d{1,4}|\d{1,2}\. ?\w+ \d{4})$/i,
  // Was in der Word-Vorlage von Plan118 noch nicht ausgefüllt ist
  PLATZHALTER =
    /^(…|titel des konzepts|wann kommt das konzept zum einsatz\?|was soll erreicht werden\?|(erste|zweite) massnahme|worauf müssen alle achten\?|(erster|zweiter) schritt)$/i,
  ABSENDER =
    /^(?:\S{1,3} )?(feuerwehr|stützpunktfeuerwehr|gemeinde|stadt)\b[^.:]{0,40}$|@|\b(tel|fax|mail|telefon)\b|^\d{4} \p{Lu}|(strasse|weg|gasse|platz) \d+\w?$/iu,
  MERKZEICHEN = /^[□☐❑❒▢•●▪–-]\s+/;

const blank = t =>
  t
    .replace(/\*\*/g, '')
    .replace(/^[\d.]+\)?\s+(?=\p{L})/u, '')
    .replace(/[:\s]+$/, '')
    .replace(/\s*\n\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const feldZu = t => FELDER.find(f => f[2].test(blank(t)))?.[0];
// «{» und «}» setzen in Plan118 Stammdaten ein
const rein = t => t.replace(/\t+/g, ' ').replace(/[{}]/g, '');

/* ---------- Titel finden ---------- */
// Word kennt Titel, aber viele machen sie mit Fett oder grosser Schrift von Hand
function rollen(teile) {
  const absaetze = teile.filter(t => !t.tabelle && t.text),
    haeufig = new Map();
  for (const t of absaetze) haeufig.set(t.gross, (haeufig.get(t.gross) || 0) + t.text.length);
  const grund = [...haeufig].sort((a, b) => b[1] - a[1])[0]?.[0] || 22,
    punkte = absaetze.filter(t => t.liste),
    fettePunkte = punkte.length > 2 && punkte.filter(t => t.fett).length < punkte.length * 0.6;
  teile.forEach((t, i) => {
    if (t.tabelle || !t.text) return;
    const n = blank(t.text),
      kurz = n.length < 90 && !/[.!?]$/.test(n) && !/^https?:|^www\./i.test(n),
      danach = teile[i + 1],
      gezaehlt = /^\d+(\.\d+)*\.?\)?\s+\p{Lu}/u.test(t.text);
    if (t.ebene !== null) t.titel = t.ebene;
    else if (!kurz) return;
    else if (/:\s*$/.test(t.text) && !t.liste) {
      // «Womit:» oder eine Zeile mit Doppelpunkt, unter der eine Liste steht
      if (t.fett || danach?.liste || (n.length < 30 && !/\s/.test(n))) t.schild = true;
    } else if (t.rahmen) {
      // In einem Rahmen sind nur bekannte Wörter ein Titel, der Rest ist oft eine Warnung
      if (t.fett && danach?.rahmen && (AUFTRAG.test(n) || feldZu(n) || DARSTELLUNG.some(([r]) => r.test(n))))
        t.schild = true;
    } else if (t.fett && (!t.liste || fettePunkte)) t.titel = gezaehlt && /^\d+\.\d/.test(t.text) ? 3 : 2;
    else if (t.liste) return;
    // «Sicherheit» allein auf einer Zeile ist ein Titel, auch wenn er nicht so aussieht
    else if (t.gross >= grund + 4 || (feldZu(n) && danach)) t.titel = 2;
    else if (gezaehlt && n.length < 60 && !danach?.text?.match(/^\d+[.)]\s/)) t.titel = 2;
    else if (n.length > 3 && n.length < 60 && n === n.toUpperCase() && /\p{Lu}{3}/u.test(n)) t.titel = 2;
    else if (danach?.liste && n.length < 50 && !teile[i - 1]?.liste) t.schild = true;
  });
}

/* ---------- Tabellen ---------- */
const zelltext = l =>
  rein(
    texte(l)
      .map(x => (x.liste && texte(l).filter(y => y.text).length > 1 ? '– ' : '') + x.text)
      .filter(x => x.replace('– ', ''))
      .join('\n')
  ).replace(/^[□☐❑❒▢]\s*$/, '[]');
// Viele Tabellen sind nur ein Rahmen um Text. Die werden aufgelöst.
function aufloesen(teile) {
  return teile.flatMap(t => {
    if (!t.tabelle) return [t];
    const z = t.zeilen.filter(l => l.length),
      breit = Math.max(0, ...z.map(l => l.length)),
      hat = l => texte(l).some(x => x.text || x.bilder.length);
    if (breit <= 1 || z.length === 1) return aufloesen(z.flat(2));
    // Ein Balken mit Titel, darunter ein Kasten, links vielleicht ein Symbol
    const balken = z[0][0].ueber === breit && texte(z[0][0]).filter(x => x.text);
    if (balken && balken.length === 1 && z.length === 2 && balken[0].text.length < 60)
      return [{ ...balken[0], liste: '', schild: true }, ...aufloesen(z[1].flat())];
    if (breit === 2 && !t.kopf) {
      const schilder = z.filter(([a]) => {
        const [x, ...r] = texte(a).filter(y => y.text);
        return (
          x &&
          !r.length &&
          x.text.length < 40 &&
          (/:\s*$/.test(x.text) || feldZu(x.text) || AUFTRAG.test(blank(x.text)))
        );
      });
      if (schilder.length >= z.length * 0.6)
        return z.flatMap(([a, b]) => {
          const x = texte(a).filter(y => y.text || y.bilder.length);
          return x.length === 1 && x[0].text
            ? [{ ...x[0], liste: '', schild: true }, ...aufloesen(b || [])]
            : [...aufloesen(a), ...aufloesen(b || [])];
        });
    }
    // Lauter Bilder, mit oder ohne Legende
    const zellen = z.flat().filter(hat),
      mitBild = zellen.filter(l => texte(l).some(x => x.bilder.length));
    if (mitBild.length && mitBild.length >= zellen.length * 0.4) {
      const bilder = [];
      for (const l of z)
        l.forEach((c, j) => {
          for (const x of texte(c)) bilder.push(...x.bilder.map(b => ({ b, j, text: '' })));
          const s = zelltext(c),
            ziel = bilder.findLast(x => x.j === j);
          if (s && ziel) ziel.text = [ziel.text, s].filter(Boolean).join('\n');
          else if (s) bilder.push({ j, text: s });
        });
      const ohne = bilder.filter(x => !x.b),
        mit = bilder.filter(x => x.b);
      return [
        ...ohne.map(x => ({ text: x.text, ebene: null, liste: '', rahmen: true, bilder: [], felder: [], formen: 0 })),
        { bildreihe: mit, spalten: Math.min(3, breit), bilder: [], felder: [], formen: 0, text: '' }
      ];
    }
    return [t];
  });
}
function alsTabelle(t, titel) {
  const breit = Math.max(...t.zeilen.map(l => l.length)),
    fettZeile = l => {
      const x = texte(l.flat()).filter(y => y.text);
      return !!x.length && x.every(y => y.fett);
    },
    kopf =
      t.kopf ||
      (t.zeilen.length > 1 && fettZeile(t.zeilen[0]) && !t.zeilen.slice(1).every(l => !hatText(l) || fettZeile(l))),
    nurKopf = t.zeilen.slice(1).every(l => !hatText(l)),
    erste = kopf || (nurKopf && hatText(t.zeilen[0])),
    summe = t.breiten.reduce((a, b) => a + b, 0) || 1,
    zeilen = t.zeilen.slice(erste ? 1 : 0).map(l => {
      const c = Array.from({ length: breit }, (_, j) => zelltext(l[j] || []));
      // Eine Zeile über die ganze Breite ist ein Zwischentitel
      return l[0]?.ueber === breit && c[0] && !c.slice(1).some(Boolean) ? ['# ' + c[0], ...c.slice(1)] : c;
    }),
    voll = zeilen.filter(l => l.some(x => x && x !== '[]')),
    spalten = Array.from({ length: breit }, (_, j) => ({
      t: erste ? blank(zelltext(t.zeilen[0][j] || [])) : '',
      b: Math.max(4, Math.round(((t.breiten[j] || summe / breit) / summe) * 100))
    }));
  return baustein('tabelle', {
    titel,
    neueSeite: false,
    spalten: spalten.map((s, j) => (zeilen.length && zeilen.every(l => l[j] === '[]') ? { ...s, box: true } : s)),
    zeilen: voll,
    leer: Math.min(40, zeilen.length - voll.length)
  });
}
const hatText = l => texte(l.flat(9)).some(x => x.text);

/* ---------- Bilder ---------- */
const bild = b => ({ ...b, zeichen: b.formen || [] }),
  MM = 36000,
  // Symbole und Logos bleiben klein, sonst füllt ein Warndreieck die halbe Seite
  klein = b => b.b > 0 && b.b < 45 * MM && b.h < 45 * MM;

/* ---------- Das ganze Dokument ---------- */
export function gliedern(roh, dateiname) {
  const fehlt = [],
    zeichnungen = new Map(),
    bausteine = [],
    seite1 = { ausloeser: [], auftrag: [], sofort: [], sicher: [] },
    teile = aufloesen(roh.filter(t => t.tabelle || t.bilder.length || !PLATZHALTER.test(t.text)));
  rollen(teile);

  /* Titel des Konzepts: die grösste Zeile am Anfang, die nicht Absender oder Datum ist */
  const voll = teile.filter(t => t.text || t.tabelle),
    ende = voll.findIndex((t, i) => i > 11 || t.tabelle || t.liste || t.schild || t.titel === 1 || t.text.length > 160),
    vorne = voll.slice(0, ende < 0 ? 12 : ende),
    namen = vorne.filter(t => !NEBENBEI.test(blank(t.text)) && !ABSENDER.test(blank(t.text))),
    haupt =
      namen.find(t => t.titel === 0) ||
      namen.reduce((a, t) => (!a || t.gross > a.gross || (t.gross === a.gross && t.fett && !a.fett) ? t : a), null),
    [name, ...dazu] = haupt ? haupt.text.replace(/\*\*/g, '').split('\n') : [];
  const untertitel = rein(dazu.join(' ').trim());
  const weg = new Set(),
    briefkopf = [];
  let vorDemTitel = true;
  if (haupt) {
    weg.add(haupt);
    // Briefkopf und Angaben vom Deckblatt
    for (const t of vorne) {
      const n = blank(t.text);
      if (t === haupt) vorDemTitel = false;
      else if (ABSENDER.test(n) || (vorDemTitel && NEBENBEI.test(n))) {
        weg.add(t);
        if (ABSENDER.test(n)) briefkopf.push(n);
      }
    }
    const danach = teile.slice(teile.indexOf(haupt) + 1);
    for (const t of danach) {
      if (!t.text && !t.bilder?.length) continue;
      if (!vorne.includes(t) || !NEBENBEI.test(blank(t.text))) break;
      weg.add(t);
    }
  }

  let block = null, // der Textbaustein, in den gerade geschrieben wird
    ab = null,
    symbole = 0,
    offen = null; // ein Titel, unter dem noch nichts steht
  const neu = titel => {
      block = { ...baustein('text', { titel, neueSeite: false, abschnitte: [] }), einleitung: '' };
      ab = null;
      bausteine.push(block);
      return block;
    },
    titelHolen = () => {
      const t = offen?.text || '';
      offen = null;
      return t;
    },
    bereit = () => {
      if (offen || !block) neu(titelHolen());
      return block;
    },
    abschnitt = titel => {
      bereit();
      const n = blank(rein(titel));
      ab = {
        titel: n && n + ':',
        farbe: ROT.test(n) ? 'rot' : 'schwarz',
        art: DARSTELLUNG.find(([r]) => r.test(n))?.[1] || '',
        text: []
      };
      block.abschnitte.push(ab);
    },
    bilderDazu = (l, spalten) => {
      const voll = l.filter(x => x.b.datei);
      for (const x of l) if (!x.b.datei) fehlt.push(`Ein Bild ${x.b.fehlt}`);
      if (!voll.length) return;
      // Das Symbol neben einem Balken ist Schmuck und reisst den Text auseinander
      if (ab && !ab.text.length && !KARTE.test(blank(ab.titel)) && voll.every(x => klein(x.b) && !x.text)) {
        symbole += voll.length;
        return;
      }
      const leer = offen || !block || (!block.abschnitte.some(a => a.text.length) && !block.einleitung);
      // Ein Bild gleich unter dem Titel oder unter «Karte:» steht oben auf dem Blatt
      if (
        voll.length === 1 &&
        !voll[0].text &&
        !klein(voll[0].b) &&
        (leer || (ab && !ab.text.length && KARTE.test(blank(ab.titel))))
      ) {
        bereit();
        if (!block.rohKarte) {
          block.rohKarte = bild(voll[0].b);
          return;
        }
      }
      const letzter = bausteine.at(-1),
        imAuftrag = !offen && block?.titel && block.abschnitte.some(a => AUFTRAG.test(blank(a.titel))) && block;
      if (!offen && letzter?.typ === 'bilder' && !letzter.hoehe === !voll.every(x => klein(x.b)))
        letzter.roh.push(...voll.map(x => ({ ...bild(x.b), text: x.text })));
      else
        bausteine.push(
          baustein('bilder', {
            titel: imAuftrag ? '' : titelHolen(),
            neueSeite: false,
            spalten: spalten || 2,
            ...(voll.every(x => klein(x.b))
              ? { hoehe: Math.max(10, Math.round(Math.max(...voll.map(x => x.b.h)) / MM)) }
              : {}),
            roh: voll.map(x => ({ ...bild(x.b), text: x.text }))
          })
        );
      // Ein Auftrag bleibt beisammen, das Bild kommt darunter
      if (imAuftrag) return;
      // Text nach dem Bild geht in einem neuen Baustein weiter, sonst stünde er davor
      block = null;
      ab = null;
    };

  for (const t of teile) {
    if (t.tabelle) {
      if (hatText(t.zeilen)) bausteine.push(alsTabelle(t, titelHolen()));
      const innen = texte(t.zeilen.flat(2)).flatMap(x => x.bilder);
      block = null;
      ab = null;
      if (innen.length) bilderDazu(innen.map(b => ({ b, text: '' })));
      continue;
    }
    if (t.bildreihe) {
      bilderDazu(t.bildreihe, t.spalten);
      continue;
    }
    if (weg.has(t));
    else if (t.titel != null) {
      const n = blank(rein(t.text));
      if (!/^inhalt(sverzeichnis)?$/i.test(n)) {
        // «Sperre 1» und darunter «Fischzucht», oder ein Kapitel und gleich darunter sein erster Teil
        if (offen && (t.titel > offen.stufe || (t.ebene === null && offen.vonHand)) && !feldZu(offen.text))
          offen.text += ': ' + n;
        else {
          if (offen && !feldZu(offen.text)) neu(titelHolen());
          offen = { text: n, stufe: t.titel, vonHand: t.ebene === null };
        }
        block = null;
        ab = null;
      }
    } else if (t.schild) abschnitt(t.text);
    else if (t.text) {
      bereit();
      const zeilen = rein(t.rahmen && t.fett ? t.text.replace(/^.+$/gm, '**$&**') : t.text).split('\n'),
        haken = MERKZEICHEN.test(zeilen[0]) && /^[□☐❑❒▢]/.test(zeilen[0]);
      // Fliesstext gleich unter dem Titel braucht keinen Kasten
      if (!ab && !t.liste && !haken && !block.abschnitte.length)
        block.einleitung = [block.einleitung, ...zeilen].filter(Boolean).join('\n');
      else {
        const art = haken || t.kasten ? 'haken' : t.liste === 'nummer' ? 'nummern' : t.liste ? 'punkte' : '';
        if (!ab) abschnitt('');
        ab.art ||= art || (ab.text.length ? 'text' : '');
        zeilen.forEach((s, i) => {
          const r = s.replace(MERKZEICHEN, '').trim();
          if (!r) return;
          const davor = (i && t.liste) || (ab.art && ab.art !== 'text' && !art) ? '> ' : t.tiefe && t.liste ? '- ' : '';
          ab.text.push(davor + r);
        });
      }
    }
    if (t.bilder.length) bilderDazu(t.bilder.map(b => ({ b, text: '' })));
    for (const f of t.felder) {
      bereit();
      if (!ab) abschnitt('');
      ab.text.push(...rein(f).split('\n'));
    }
    if (t.formen) {
      const wo = offen?.text || bausteine.at(-1)?.titel || name || 'Bild';
      zeichnungen.set(wo, (zeichnungen.get(wo) || 0) + t.formen);
    }
  }
  if (offen && !feldZu(offen.text)) neu(titelHolen());

  for (const [wo, n] of zeichnungen)
    fehlt.push(`${n === 1 ? 'Eine Zeichnung' : `${n} Zeichnungen`} bei «${wo}», bitte nachzeichnen`);

  /* Was auf Seite 1 gehört, kommt dorthin. Nur wenn es ein eigenes Kapitel ist: «Auftrag:» in einem Auftragsblatt bleibt, wo es ist. */
  const nachOben = (f, l) => seite1[f].push(...l.map(x => x.replace(/^(> |- )/, '')));
  for (const b of bausteine) {
    if (b.typ !== 'blatt') continue;
    // Ein leeres Feld zum Ausfüllen bleibt stehen
    b.abschnitte = b.abschnitte.filter(
      a => a.text.length || (a.titel && !KARTE.test(blank(a.titel)) && !feldZu(a.titel))
    );
    const kapitel = feldZu(b.titel);
    if (kapitel) {
      if (b.einleitung) nachOben(kapitel, b.einleitung.split('\n'));
      b.einleitung = '';
    }
    b.abschnitte = b.abschnitte.filter(a => {
      const f = a.titel ? (kapitel || !b.titel) && feldZu(a.titel) : kapitel;
      if (f) nachOben(f, a.text);
      return !f;
    });
    for (const a of b.abschnitte) {
      a.art ||= 'text';
      // «Was: Ölsperre erstellen» ist ein Satz und keine Liste
      if (a.text.every(x => x.startsWith('> '))) {
        a.art = 'text';
        a.text = a.text.map(x => x.slice(2));
      }
      a.text = a.text.join('\n');
    }
    if (kapitel) b.titel = '';
  }
  const fertig = bausteine.filter(b => {
    if (b.typ !== 'blatt' || b.abschnitte.length || b.einleitung || b.rohKarte) return true;
    if (b.titel) b.einleitung = ' ';
    return !!b.titel;
  });
  for (const b of fertig) {
    if (b.typ !== 'blatt') continue;
    if (b.einleitung === ' ') b.einleitung = '';
    const auftrag = b.abschnitte.filter(a => AUFTRAG.test(blank(a.titel))).length > 1;
    if (b.rohKarte) b.mitKarte = true;
    // Jeder Auftrag ist ein eigenes Blatt, das man mitgeben kann
    b.neueSeite = auftrag && !!b.titel;
  }

  const ergebnis = {
    titel:
      rein(name || '')
        .replace(/[:\s]+$/, '')
        .trim() ||
      dateiname
        .replace(/\.\w+$/, '')
        .replace(/[_]+/g, ' ')
        .trim(),
    untertitel,
    seite1,
    bausteine: fertig,
    fehlt
  };
  return { ...ergebnis, fehlt: [...fehlt, ...gegenprobe(roh, ergebnis, briefkopf, symbole)] };
}

// Jedes Wort und jedes Bild aus dem Dokument muss im Entwurf stehen
function gegenprobe(roh, e, briefkopf, symbole) {
  const worte = x => x.match(/[\p{L}\d]{2,}/gu) || [],
    alle = texte(roh),
    sichtbar = e.bausteine.map(b => [
      b.titel,
      b.einleitung,
      b.abschnitte?.map(a => [a.titel, a.text]),
      b.spalten?.length && b.spalten.map(s => s.t),
      b.zeilen,
      [b.rohKarte, ...(b.roh || [])].filter(Boolean).map(x => [x.text, x.zeichen.map(f => f.text)])
    ]),
    da = new Set(worte([e.titel, e.untertitel, Object.values(e.seite1), sichtbar].flat(9).filter(Boolean).join(' '))),
    offen = alle
      .filter(t => t.text && worte(t.text).some(w => !da.has(w)))
      .map(t => blank(t.text))
      .filter(t => !NEBENBEI.test(t) && !PLATZHALTER.test(t) && !briefkopf.includes(t) && !KARTE.test(t) && !feldZu(t)),
    bilder = alle.flatMap(t => t.bilder).filter(b => b.datei).length,
    uebernommen = e.bausteine.reduce((n, b) => n + (b.rohKarte ? 1 : 0) + (b.roh?.length || 0), 0);
  return [
    briefkopf.length && `Der Briefkopf (${briefkopf[0]})`,
    ...[...new Set(offen)].map(t => `«${t.length > 90 ? t.slice(0, 89) + '…' : t}»`),
    symbole && (symbole === 1 ? 'Ein kleines Symbol neben einem Titel' : `${symbole} kleine Symbole neben Titeln`),
    bilder > uebernommen + symbole && `${bilder - uebernommen - symbole} von ${bilder} Bildern`
  ].filter(Boolean);
}
