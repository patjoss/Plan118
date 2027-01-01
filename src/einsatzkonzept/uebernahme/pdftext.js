/* ---------- Text aus einem PDF ----------
   Ein PDF kennt keine Absätze, nur Wörter mit ihrer Lage. Hier werden daraus Zeilen, Absätze, Listen und Tabellen, in der gleichen Form wie
   aus Word, damit gliedern.js sie versteht. Das gilt auch für den unsichtbaren Text, den eine Texterkennung (OCR) über einen Scan legt. */
const EMU = 12700,
  // Die Texterkennung macht aus einem Punkt gern «e», «o» oder ein Anführungszeichen. So allein beginnt kein deutscher Satz.
  PUNKT = /^[•●▪■◦○➢➤✓✔·*«»¢©°_\uf0b7\uf0a7\uf0d8\uf0fceoO–-]\s+(?=\S)/,
  KASTEN = /^[□☐❑❒▢\uf06f\uf071\uf0a8]\s*(?=\S)/,
  NUMMER = /^\d{1,2}[.)]\s+(?=\S)/;
const median = l => [...l].sort((a, b) => a - b)[l.length >> 1] || 0,
  absatz = (x = {}) => ({
    text: '',
    fett: false,
    gross: 0,
    ebene: null,
    liste: '',
    kasten: false,
    tiefe: 0,
    rahmen: false,
    bilder: [],
    formen: 0,
    felder: [],
    ...x
  }),
  mal = (a, b) => [
    a[0] * b[0] + a[2] * b[1],
    a[1] * b[0] + a[3] * b[1],
    a[0] * b[2] + a[2] * b[3],
    a[1] * b[2] + a[3] * b[3],
    a[0] * b[4] + a[2] * b[5] + a[4],
    a[1] * b[4] + a[3] * b[5] + a[5]
  ];

// Wo auf der Seite Bilder liegen, und ob sie viel Gezeichnetes hat, zum Beispiel einen Plan
async function bilderAuf(s, OPS, sicht) {
  const { fnArray, argsArray } = await s.getOperatorList(),
    stapel = [],
    l = [];
  let m = sicht.transform,
    striche = 0;
  fnArray.forEach((f, i) => {
    const a = argsArray[i];
    if (f === OPS.save) stapel.push(m);
    else if (f === OPS.restore) m = stapel.pop() || m;
    else if (f === OPS.transform) m = mal(m, a);
    else if (f === OPS.paintFormXObjectBegin) {
      stapel.push(m);
      if (a?.[0]) m = mal(m, a[0]);
    } else if (f === OPS.paintFormXObjectEnd) m = stapel.pop() || m;
    else if (f === OPS.constructPath) striche++;
    else if ([OPS.paintImageXObject, OPS.paintInlineImageXObject, OPS.paintImageMaskXObject].includes(f)) {
      const x = [m[4], m[4] + m[0], m[4] + m[2], m[4] + m[0] + m[2]],
        y = [m[5], m[5] + m[1], m[5] + m[3], m[5] + m[1] + m[3]];
      l.push([
        Math.max(0, Math.min(...x)),
        Math.max(0, Math.min(...y)),
        Math.min(sicht.width, Math.max(...x)),
        Math.min(sicht.height, Math.max(...y))
      ]);
    }
  });
  // Manche Programme zerlegen ein Bild in Streifen
  const zusammen = [];
  for (let r of l.filter(r => r[2] > r[0] && r[3] > r[1])) {
    for (let i = zusammen.length - 1; i >= 0; i--) {
      const q = zusammen[i];
      if (r[0] <= q[2] + 1 && q[0] <= r[2] + 1 && r[1] <= q[3] + 1 && q[1] <= r[3] + 1) {
        r = [Math.min(r[0], q[0]), Math.min(r[1], q[1]), Math.max(r[2], q[2]), Math.max(r[3], q[3])];
        zusammen.splice(i, 1);
      }
    }
    zusammen.push(r);
  }
  const ganz = r => (r[2] - r[0]) * (r[3] - r[1]) > sicht.width * sicht.height * 0.8;
  return {
    bilder: zusammen.filter(r => !ganz(r) && r[2] - r[0] > 20 && r[3] - r[1] > 20),
    scan: zusammen.some(ganz),
    plan: striche > 400
  };
}
const schneide = async (c, r, k) => {
  const [x, y, b, h] = [r[0] * k, r[1] * k, (r[2] - r[0]) * k, (r[3] - r[1]) * k],
    z = new OffscreenCanvas(Math.max(1, Math.round(b)), Math.max(1, Math.round(h)));
  z.getContext('2d').drawImage(c, x, y, b, h, 0, 0, z.width, z.height);
  return z.convertToBlob({ type: 'image/jpeg', quality: 0.9 });
};

// s ist schon auf c gezeichnet, darum sind die Schriften bekannt
export async function seiteLesen(s, OPS, c) {
  const sicht = s.getViewport({ scale: 1 }),
    { bilder, scan, plan } = await bilderAuf(s, OPS, sicht),
    fett = n => {
      try {
        const f = s.commonObjs.get(n);
        return !!f?.bold || !!f?.black || /bold|black|heavy/i.test(f?.name || '');
      } catch {
        return false;
      }
    },
    innen = (x, y) => bilder.some(r => x > r[0] && x < r[2] && y > r[1] && y < r[3]),
    woerter = (await s.getTextContent()).items.flatMap(i => {
      if (!i.str?.trim()) return [];
      const m = mal(sicht.transform, i.transform),
        h = Math.hypot(m[2], m[3]);
      // Schräges und Beschriftungen auf einem Bild gehören zum Bild
      if (Math.abs(m[1]) > 0.1 * h || m[0] < 0 || innen(m[4] + i.width / 2, m[5] - h / 3)) return [];
      return [{ x: m[4], y: m[5], b: i.width, h, t: i.str, fett: fett(i.fontName) }];
    }),
    zeilen = [];
  for (const w of woerter.sort((a, b) => a.y - b.y || a.x - b.x)) {
    // Hochgestelltes ist kleiner und liegt höher, gehört aber zur Zeile
    const z = zeilen.findLast(z => {
      const [k, g] = [Math.min(z.h, w.h), Math.max(z.h, w.h)];
      return Math.abs(z.y - w.y) < (k < 0.75 * g && w.t.trim().length < 4 ? 0.55 * g : 0.45 * k + 0.5);
    });
    if (z) {
      z.w.push(w);
      if (w.h > z.h) z.y = w.y;
      z.h = Math.max(z.h, w.h);
    } else zeilen.push({ y: w.y, h: w.h, w: [w] });
  }
  for (const z of zeilen) {
    z.w.sort((a, b) => a.x - b.x);
    z.zellen = [];
    for (const w of z.w) {
      const a = z.zellen.at(-1),
        luecke = a ? w.x - a.bis : 0;
      if (a && luecke < 1.6 * z.h) {
        a.t += (luecke > 0.12 * z.h && !/\s$/.test(a.t) && !/^\s/.test(w.t) ? ' ' : '') + w.t;
        a.bis = Math.max(a.bis, w.x + w.b);
      } else z.zellen.push({ x: w.x, bis: w.x + w.b, t: w.t });
    }
    // Ein Listenzeichen ist keine eigene Spalte
    const [a, b] = z.zellen;
    if (b && /^([^\p{L}\d\s]|o|\d{1,2}[.)])$/u.test(a.t.trim()) && b.x - a.bis < 5 * z.h)
      z.zellen.splice(0, 2, { x: a.x, bis: b.bis, t: a.t.trim() + '\t' + b.t });
    z.x = z.zellen[0].x;
    z.bis = z.zellen.at(-1).bis;
    z.text = z.zellen.map(q => q.t.trim()).join('\t');
    z.fett = z.w.every(w => w.fett);
  }
  const k = c.width / sicht.width,
    // In Bildern und Karten erkennt die Texterkennung allerlei, das keiner ist
    wort = t => /\p{L}{3}/u.test(t) && (t.match(/[\p{L}\d\s.,:;/()-]/gu) || []).length > t.length * 0.85;
  return {
    hoehe: sicht.height,
    zeilen: scan ? zeilen.filter(z => wort(z.text) || /^\+?[\d\s./-]{3,}$/.test(z.text)) : zeilen,
    scan: scan && woerter.length > 0,
    plan,
    bilder: await Promise.all(
      bilder.map(async r => ({
        y: r[1],
        lage: r.map(Math.round).join(),
        bild: {
          datei: await schneide(c, r, k),
          b: (r[2] - r[0]) * EMU,
          h: (r[3] - r[1]) * EMU,
          formen: []
        }
      }))
    )
  };
}

// Was auf den meisten Seiten an der gleichen Stelle steht, ist Kopf oder Fuss
function ohneKopfUndFuss(seiten) {
  if (seiten.length < 3) return;
  const zaehler = new Map(),
    // Seitenzahlen ändern sich, «Sperre 1» und «Sperre 2» sind dagegen Titel
    wo = (t, y, h) =>
      y > h * 0.85 ? t.replace(/\d+/g, '#') : `${/^(seite )?\d+$/i.test(t) ? '#' : t}|${Math.round(y / 4)}`,
    zaehle = k => zaehler.set(k, (zaehler.get(k) || 0) + 1),
    oft = k => zaehler.get(k) >= Math.max(3, seiten.length * 0.5);
  for (const s of seiten) {
    s.zeilen.forEach(z => zaehle(wo(z.text, z.y, s.hoehe)));
    s.bilder.forEach(b => zaehle(b.lage));
  }
  for (const s of seiten) {
    const rand = y => y < s.hoehe * 0.18 || y > s.hoehe * 0.88;
    s.zeilen = s.zeilen.filter(z => !(rand(z.y) && oft(wo(z.text, z.y, s.hoehe))));
    s.bilder = s.bilder.filter(b => !oft(b.lage));
  }
}

// Zeilen mit mehreren Spalten untereinander sind eine Tabelle
function tabelleAb(zeilen, i) {
  const reihen = [];
  let j = i;
  for (; j < zeilen.length; j++) {
    const z = zeilen[j],
      vor = zeilen[j - 1];
    if (j > i && z.y - vor.y > 3.2 * Math.max(z.h, vor.h)) break;
    if (z.zellen.length > 1) reihen.push(z.zellen.map(q => ({ ...q, fett: z.fett })));
    // Fortsetzung in einer Zelle, nicht ganz links
    else if (reihen.length && z.x > reihen[0][1].x - 6) {
      const q = reihen.at(-1).findLast(q => Math.abs(q.x - z.x) < 8);
      if (!q) break;
      q.t += ' ' + z.text;
    } else break;
  }
  if (reihen.length < 2) return null;
  const spalten = [];
  for (const q of reihen.flat().sort((a, b) => a.x - b.x))
    if (!spalten.length || q.x - spalten.at(-1) > 14) spalten.push(q.x);
  if (spalten.length > 9) return null;
  const rechts = Math.max(...reihen.flat().map(q => q.bis));
  return [
    j,
    {
      tabelle: true,
      kopf: false,
      breiten: spalten.map((x, n) => Math.max(20, (spalten[n + 1] ?? rechts) - x)),
      zeilen: reihen.map(r =>
        spalten.map((x, n) =>
          r
            .filter(q => q.x >= x - 1 && q.x < (spalten[n + 1] ?? Infinity) - 1)
            .map(q => absatz({ text: q.t.trim(), fett: q.fett, rahmen: true }))
        )
      )
    }
  ];
}

export function absaetze(seiten) {
  ohneKopfUndFuss(seiten);
  const grund = median(seiten.flatMap(s => s.zeilen.flatMap(z => Array(Math.ceil(z.text.length / 10)).fill(z.h)))),
    // Die Texterkennung misst jede Zeile ein wenig anders
    gross = (h, scan) => Math.round(2 * (Math.abs(h - grund) < (scan ? 0.25 : 0.15) * grund ? grund : h)),
    raus = [];
  for (const s of seiten) {
    const rechts = Math.max(0, ...s.zeilen.map(z => z.bis)),
      links = Math.min(...s.zeilen.map(z => z.x)),
      bilder = [...s.bilder].sort((a, b) => a.y - b.y);
    let letzte = null,
      offen = null;
    for (let i = 0; i < s.zeilen.length; i++) {
      const z = s.zeilen[i];
      while (bilder[0]?.y < z.y) {
        raus.push(absatz({ bilder: [bilders(bilder)] }));
        offen = null;
      }
      const tab = z.zellen.length > 1 && tabelleAb(s.zeilen, i);
      if (tab) {
        raus.push(tab[1]);
        i = tab[0] - 1;
        offen = null;
        continue;
      }
      const g = gross(z.h, s.scan),
        kasten = KASTEN.test(z.text),
        punkt = PUNKT.test(z.text),
        nummer = NUMMER.test(z.text) && !z.fett && g <= gross(grund),
        neu = kasten || punkt || nummer;
      // Ein Titel über zwei Zeilen auf dem Deckblatt
      if (
        s === seiten[0] &&
        offen?.gross === g &&
        g > gross(grund) + 3 &&
        offen.fett === z.fett &&
        z.y - letzte.y < 1.7 * z.h
      ) {
        offen.text += '\n' + z.text;
        letzte = z;
        continue;
      }
      // Läuft der Satz weiter, war die Zeile davor bis an den Rand gefüllt
      if (
        !neu &&
        offen &&
        offen.gross === g &&
        offen.fett === z.fett &&
        z.y - letzte.y < 1.7 * Math.max(z.h, letzte.h) &&
        (letzte.bis > links + (rechts - links) * 0.8 || (offen.liste && z.x > letzte.x + 4 && /^\p{Ll}/u.test(z.text)))
      )
        offen.text =
          /\p{L}-$/u.test(offen.text) && /^\p{Ll}/u.test(z.text)
            ? offen.text.slice(0, -1) + z.text
            : `${offen.text} ${z.text}`;
      else {
        offen = absatz({
          text: z.text.replace(kasten ? KASTEN : punkt ? PUNKT : nummer ? NUMMER : /^$/, ''),
          fett: z.fett,
          gross: g,
          liste: nummer ? 'nummer' : neu ? 'punkt' : '',
          kasten
        });
        raus.push(offen);
      }
      letzte = z;
    }
    while (bilder.length) raus.push(absatz({ bilder: [bilders(bilder)] }));
  }
  return raus;
}
const bilders = l => l.shift().bild;
