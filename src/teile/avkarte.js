/* ---------- Amtliche Vermessung farbig ----------
   Selbst gezeichnet aus Flächen, Gebäuden und Strassennamen in LV95. Nah mit schwarzen Umrissen, weiter weg nur Flächen.
   Dazu die Gebäude, die in einem Einsatzplan markiert sind. Läuft auch auf der Online-Seite, darum ohne «#werkzeug». */
import { ausserhalb, bundMalen } from './avbund.js';
import { BODEN, EINZEL, avGebaeude, avHole, gemerkt, unterirdische, weg } from './vermessung.js';

const NAMEN = 'ms:ogd-0406_arv_basis_avzh_lokalisationsname_pos_p',
  ACHSEN = 'ms:ogd-0476_arv_basis_avzh_strassenachsen_l',
  NUMMERN = 'ms:ogd-0406_arv_basis_avzh_hausnummer_pos_p',
  LINIEN = 'ms:ogd-0402_arv_basis_avzh_einzelobjekte_l',
  EINZEL_NAMEN = 'ms:ogd-0402_arv_basis_avzh_einzelobjekte_fpos_p',
  FLURNAMEN = 'ms:ogd-0403_arv_basis_avzh_nomenklatur_pos_p',
  BODEN_NAMEN = 'ms:ogd-0401_arv_basis_avzh_bodenbedeckung_pos_p',
  IM_BAU = 'ms:ogd-0401_arv_basis_avzh_bodenbedeckung_proj_f';
export const AV_FARBEN = {
  Gebäude: '#fcd5ce',
  'Gebäude im Bau': '#ffe8a3',
  Strasse: '#d2c7c5',
  'Trottoir, Platz': '#e0e0e0',
  Wald: '#d8eab8',
  Gewässer: '#c7e8f0',
  'Unterirdisches Gebäude': '#f6b5a9'
};
export const PLAN_FARBEN = { 'Gebäude mit Einsatzplan': '#a80000', 'Tiefgarage mit Einsatzplan': '#6e6e6e' };
const GRUND = '#fff',
  LINIE = '#1a1a1a',
  UFER = '#6fb0bf';
// Dieselbe Karte in Grau, damit die Zeichen darauf hervortreten: Feuerwehrplan
const GRAU = {
  Gebäude: '#bcc0c8',
  'Gebäude im Bau': '#dde0e5',
  Strasse: '#ffffff',
  'Trottoir, Platz': '#f6f7f8',
  Wald: '#dfead6',
  Gewässer: '#bfdcf0',
  'Unterirdisches Gebäude': '#d5d8dd'
};
const BUNT = { ton: f => f, schrift: 'Arial' },
  RUHIG = {
    ton: f => TOENE.get(f) || f,
    schrift: 'Barlow,Arial'
  },
  TOENE = new Map([
    ...Object.entries(AV_FARBEN).map(([k, f]) => [f, GRAU[k]]),
    [LINIE, '#aeb3bb'],
    [UFER, '#8fbfe0'],
    ['#dcdcdc', '#eceef0'], // Bahngebiet
    ['#f0a070', '#aeb3bb'], // Rand im Bau
    ['#6b8f96', '#b4b9c1'], // Rand unter dem Boden
    ['#c7e8f0b3', '#ffffff99']
  ]);
// Ab so vielen Punkten pro Meter gibt es Umrisse und Namen
export const NAH = 0.7,
  NAMEN_AB = 0.45,
  UNTEN_AB = 0.2,
  TEXTE_AB = 1.6;
// [Rang, Farbe, auch von weitem]. Was fehlt, bleibt in der Grundfarbe.
const ART = {
  'geschlossener Wald': [1, AV_FARBEN.Wald, true],
  'bestockte Fläche': [1, AV_FARBEN.Wald, true],
  'fliessendes Gewässer': [2, AV_FARBEN.Gewässer, true],
  'stehendes Gewässer': [2, AV_FARBEN.Gewässer, true],
  'befestigte Fläche': [3, AV_FARBEN['Trottoir, Platz'], false],
  Trottoir: [3, AV_FARBEN['Trottoir, Platz'], false],
  Verkehrsinsel: [3, AV_FARBEN['Trottoir, Platz'], false],
  Bahngebiet: [3, '#dcdcdc', true],
  'Strasse, Weg': [4, AV_FARBEN.Strasse, true],
  Wasserbecken: [5, AV_FARBEN.Gewässer, true],
  Gebäude: [6, AV_FARBEN.Gebäude, true]
};

const alsName = f => ({
  text: f.properties.lokalisationsname,
  p: f.geometry.coordinates,
  // Grad im Gegenuhrzeigersinn ab Osten
  dreh: Number(f.properties.ori) || 0
});
const alsText = ({ geometry: g, properties: p }) => ({
  id: p.objectid,
  text: String(p.beschriftung ?? ''),
  p: g.coordinates,
  dreh: Number(p.ori) || 0,
  hali: p.hali,
  vali: p.vali
});
// Der Kanton führt Wege ohne Namen als «namenlos035»
const NAMENLOS = /^namenlos/i;
const alsLinien = g => (g.type === 'LineString' ? [g.coordinates] : g.coordinates);
const bogen = dreh => (-dreh * Math.PI) / 180;
// Strassennamen an ihrer amtlichen Stelle und dazu die Strassenachsen, je Name alle Stücke
export const holeNamen = (g, signal) =>
  gemerkt('namen', g, async weit => {
    const [namen, stuecke] = await Promise.all([avHole(NAMEN, weit, null, signal), avHole(ACHSEN, weit, null, signal)]),
      achsen = new Map();
    for (const f of stuecke) {
      const t = f.properties.text;
      if (t && !NAMENLOS.test(t)) achsen.set(t, [...(achsen.get(t) || []), ...alsLinien(f.geometry)]);
    }
    return { namen: namen.map(alsName).filter(n => !NAMENLOS.test(n.text)), achsen };
  });
const holeKarte = (g, signal) =>
  gemerkt('karte', g, async weit => {
    const [boden, bau] = await Promise.all([
      avHole(BODEN, weit, null, signal),
      avHole(IM_BAU, weit, 'Gebäude', signal)
    ]);
    const alle = boden.map(f => ({ ...avGebaeude(f), stil: ART[f.properties.art] }));
    return {
      alle,
      flaechen: alle.filter(f => f.stil).sort((a, b) => a.stil[0] - b.stil[0]),
      bau: bau.map(f => avGebaeude(f))
    };
  });

// Mauern, Treppen und übrige Einzelobjekte: feine Linien, [Füllung, Strich in Punkten]. Was fehlt, ist ein feiner Umriss.
const FEIN = {
    Mauer: ['#fff'],
    Brunnen: [AV_FARBEN.Gewässer],
    'übriger Gebäudeteil': [null, [3, 2]],
    'eingedoltes öffentliches Gewässer': [null, [1, 2]],
    'Tunnel, Unterführung, Galerie': [null, [3, 2]]
  },
  UNTERIRDISCH = 'unterirdisches Gebäude';
const steht = f => f.properties.gueltigkeit !== 'projektiert';
const holeFeines = (g, signal) =>
  gemerkt('fein', g, async weit => {
    const [flaechen, linien, namen, einzelnamen, fluren] = await Promise.all([
      avHole(EINZEL, weit, null, signal),
      avHole(LINIEN, weit, null, signal),
      avHole(BODEN_NAMEN, weit, null, signal),
      avHole(EINZEL_NAMEN, weit, null, signal),
      avHole(FLURNAMEN, weit, null, signal)
    ]);
    const einzeln = flaechen.filter(steht).map(f => ({ ...avGebaeude(f), art: f.properties.art }));
    return {
      flaechen: einzeln.filter(f => ![UNTERIRDISCH, 'Unterstand'].includes(f.art)),
      unterstaende: einzeln.filter(f => f.art === 'Unterstand'),
      linien: linien.filter(steht).map(f => ({ art: f.properties.art, linien: alsLinien(f.geometry) })),
      // Ohne Versicherungs- und Objektnummern, die im Einsatz nichts sagen
      namen: [...namen, ...einzelnamen].filter(f => /^Name/.test(f.properties.typ)).map(alsText),
      fluren: fluren
        .filter(f => f.properties.kategorie === 'Flurname')
        .map(f => ({ ...alsText(f), text: f.properties.name, gross: true }))
    };
  });

/* ---------- Schrift ---------- */
const lage = (a, b, w, d) => [a + d * Math.cos(w), b + d * Math.sin(w)];
// nie auf dem Kopf
const lesbar = w => (w > Math.PI / 2 ? w - Math.PI : w <= -Math.PI / 2 ? w + Math.PI : w);
// Mitte und Richtung für einen Namen auf der Strassenachse: möglichst gerade und ganz im Bild.
// Mit «ziel» der nächste Ort dazu, den «frei» gutheisst.
function aufAchse(linien, P, breite, drin, ziel, frei) {
  let beste = null;
  for (const l of linien) {
    const q = l.map(P),
      weit = [0];
    for (let i = 1; i < q.length; i++)
      weit.push(weit[i - 1] + Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]));
    const punkt = d => {
      let i = 1;
      while (i < q.length - 1 && weit[i] < d) i++;
      const t = (d - weit[i - 1]) / (weit[i] - weit[i - 1] || 1);
      return [q[i - 1][0] + t * (q[i][0] - q[i - 1][0]), q[i - 1][1] + t * (q[i][1] - q[i - 1][1])];
    };
    for (let d = 0; d + breite <= weit.at(-1); d += breite / 4) {
      const a = punkt(d),
        b = punkt(d + breite);
      if (!drin(a) || !drin(b)) continue;
      const m = punkt(d + breite / 2),
        krumm = Math.hypot(m[0] - (a[0] + b[0]) / 2, m[1] - (a[1] + b[1]) / 2),
        w = lesbar(Math.atan2(b[1] - a[1], b[0] - a[0]));
      if (ziel) {
        const weg = Math.hypot(m[0] - ziel[0], m[1] - ziel[1]);
        if (krumm <= breite / 8 && (!beste || weg < beste.weg) && frei(...m, w)) beste = { krumm, weg, m, w };
      } else if (!beste || krumm < beste.krumm - 1) beste = { krumm, m, w };
    }
  }
  if (!beste || beste.krumm > breite / 8) return null;
  return [...beste.m, beste.w];
}
// Was gezeichnet wird und keine Schrift verdecken soll, als Kreise [x, y, Radius] in Bildpunkten.
// hindernis = { p: Punkte in LV95, zu: Fläche, halb: halbe Breite in Strichgrössen, meter: mindestens so viele Meter }
function kreise(x, hindernisse, P, m, s) {
  const r = [];
  for (const { p, zu, halb, meter = 0 } of hindernisse) {
    const q = p.map(P),
      radius = Math.max(halb * s, meter * m),
      linie = zu ? [...q, q[0]] : q;
    if (q.length === 1) r.push([...q[0], radius]);
    for (let i = 1; i < linie.length; i++) {
      const [a, b] = [linie[i - 1], linie[i]],
        n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / radius) || 1;
      for (let j = 0; j <= n; j++) r.push([a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n, radius]);
    }
    if (!zu) continue;
    const innen = new Path2D(),
      schritt = 12 * s;
    q.forEach(z => innen.lineTo(...z));
    for (let a = 0; a < x.canvas.width; a += schritt)
      for (let b = 0; b < x.canvas.height; b += schritt) if (x.isPointInPath(innen, a, b)) r.push([a, b, schritt / 2]);
  }
  return r;
}
// Strassennamen entlang der Strasse. Liegt die amtliche Stelle nicht im Bild, steht der Name auf der Strassenachse.
// Ein Name, der einen anderen berühren würde, fällt weg. Verglichen wird entlang der Schrift Punkt für Punkt.
// Liegt auf dem Namen etwas Gezeichnetes, rückt er der Strasse entlang, sonst neben die Strasse.
// h = Schrifthöhe, m = Bildpunkte pro Meter
export function namenMalen(x, { namen, achsen }, P, h, s, m, hindernisse = [], schrift = 'Arial') {
  const zu = kreise(x, hindernisse, P, m, s),
    belegt = [],
    da = new Set(),
    drin = ([a, b]) => a > h && b > h && a < x.canvas.width - h && b < x.canvas.height - h;
  x.save();
  x.font = `${h}px ${schrift}`;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.lineJoin = 'round';
  x.lineWidth = 3 * s;
  x.strokeStyle = '#ffffffd9';
  x.fillStyle = '#111';
  const punkteAuf = (text, a, b, w) => {
    const halb = x.measureText(text).width / 2,
      punkte = [];
    for (let d = -halb; d < halb; d += h * 0.8) punkte.push(lage(a, b, w, d));
    punkte.push(lage(a, b, w, halb));
    return punkte;
  };
  const trifft = (punkte, kreise, rand) =>
    punkte.some(p => kreise.some(q => Math.hypot(p[0] - q[0], p[1] - q[1]) < (q[2] || 0) + rand));
  const verdeckt = (...o) => trifft(punkteAuf(...o), zu, h * 0.6);
  const passt = (...o) => {
    const p = punkteAuf(...o);
    return p.every(drin) && !trifft(p, belegt, h * 1.1) && !trifft(p, zu, h * 0.6);
  };
  const setze = (text, a, b, w) => {
    const punkte = punkteAuf(text, a, b, w);
    if (!passt(text, a, b, w)) return;
    belegt.push(...punkte);
    da.add(text);
    x.save();
    x.translate(a, b);
    x.rotate(w);
    x.strokeText(text, 0, 0);
    x.fillText(text, 0, 0);
    x.restore();
  };
  const weichen = [];
  for (const n of namen) {
    const o = [n.text, ...P(n.p), bogen(n.dreh)];
    if (verdeckt(...o)) weichen.push(o);
    else setze(...o);
  }
  for (const [text, a, b, w] of weichen) {
    if (da.has(text)) continue;
    const frei = (...o) => passt(text, ...o),
      breite = x.measureText(text).width;
    let o = aufAchse(achsen.get(text) || [], P, breite, drin, [a, b], frei);
    for (let d = h; !o && d < 8 * h; d += h / 2)
      o = [d, -d].map(v => [...lage(a, b, w + Math.PI / 2, v), w]).find(q => frei(...q));
    if (o) setze(text, ...o);
  }
  for (const [text, linien] of achsen) {
    if (da.has(text)) continue;
    const o = aufAchse(linien, P, x.measureText(text).width, drin);
    if (o) setze(text, ...o);
  }
  x.restore();
  return [...belegt, ...zu];
}
// Gebäude- und Flurnamen dort, wo neben den Strassennamen noch Platz ist
function texteMalen(x, texte, belegt, P, s, schrift) {
  for (const t of texte) {
    const h = (t.gross ? 15 : 11) * s,
      [a, b] = P(t.p),
      halb = (t.text.length * h) / 4,
      punkte = [-1, -0.5, 0, 0.5, 1].map(i => lage(a, b, bogen(t.dreh), i * halb));
    if (punkte.some(([a, b]) => a < h || b < h || a > x.canvas.width - h || b > x.canvas.height - h)) continue;
    if (punkte.some(p => belegt.some(q => Math.hypot(p[0] - q[0], p[1] - q[1]) < (q[2] || h * 0.6) + h * 0.6)))
      continue;
    belegt.push(...punkte);
    x.save();
    x.translate(a, b);
    avTextMalen(x, t, h, s, 'italic', schrift);
    x.restore();
  }
}
const WAAGRECHT = ['left', 'center', 'right'],
  SENKRECHT = ['top', 'top', 'middle', 'alphabetic', 'bottom'];
// Schreibt einen Text der Vermessung an der Stelle, auf die x verschoben ist, mit seiner Drehung und Ausrichtung
export function avTextMalen(x, t, h, s, stil = '', schrift = 'Arial') {
  const zeilen = t.text.split(/\\n|\r?\n/);
  x.save();
  x.rotate(bogen(t.dreh));
  x.font = `${stil} ${h}px ${schrift}`;
  x.textAlign = WAAGRECHT[t.hali] || 'center';
  x.textBaseline = SENKRECHT[t.vali] || 'middle';
  x.lineJoin = 'round';
  x.lineWidth = 2.5 * s;
  x.strokeStyle = '#ffffffb3';
  x.fillStyle = '#111';
  zeilen.forEach((z, i) => {
    const y = (i - (zeilen.length - 1) / 2) * h * 1.15;
    x.strokeText(z, 0, y);
    x.fillText(z, 0, y);
  });
  x.restore();
}
// Hausnummern, wie sie die amtliche Vermessung setzt
export const avNummern = async g => (await gemerkt('nummern', g, weit => avHole(NUMMERN, weit))).map(alsText);

// Punkte in versetzten Reihen
function punkte(x, s, ton) {
  const c = document.createElement('canvas'),
    b = (c.width = Math.max(4, Math.round(4 * s))),
    h = (c.height = Math.max(6, Math.round(8 * s))),
    y = c.getContext('2d');
  y.fillStyle = ton(AV_FARBEN['Unterirdisches Gebäude']);
  for (const [i, j] of [
    [b / 4, h / 4],
    [(b * 3) / 4, (h * 3) / 4]
  ]) {
    y.beginPath();
    y.arc(i, j, Math.max(0.6, 0.75 * s), 0, 7);
    y.fill();
  }
  return x.createPattern(c, 'repeat');
}
// Unterirdische Gebäude mit blaugrauem Rand, Unterstände mit feinem schwarzem
function untenMalen(x, unten, unterstaende, P, s, ton) {
  x.save();
  x.fillStyle = punkte(x, s, ton);
  for (const [liste, ...raender] of [
    [unten, ['#c7e8f0b3', 3.2], ['#6b8f96', 1.1]],
    [unterstaende, [LINIE, 0.7]]
  ])
    for (const b of liste) {
      weg(x, b, P);
      x.fill('evenodd');
      for (const [farbe, breite] of raender) {
        x.strokeStyle = ton(farbe);
        x.lineWidth = breite * s;
        x.stroke();
      }
    }
  x.restore();
}

function feinesMalen(x, { flaechen, linien }, P, s, ton) {
  x.save();
  x.lineWidth = 0.6 * s;
  const strich = ([, muster] = []) => x.setLineDash((muster || []).map(v => v * s));
  for (const f of flaechen) {
    const stil = FEIN[f.art];
    weg(x, f, P);
    if (stil?.[0]) {
      x.fillStyle = ton(stil[0]);
      x.fill('evenodd');
    }
    strich(stil);
    x.strokeStyle = ton(f.art === 'Brunnen' ? UFER : LINIE);
    x.stroke();
  }
  x.strokeStyle = ton(LINIE);
  for (const l of linien) {
    x.beginPath();
    for (const k of l.linien) k.forEach((p, i) => (i ? x.lineTo(...P(p)) : x.moveTo(...P(p))));
    strich(FEIN[l.art]);
    x.stroke();
  }
  x.restore();
}

// m = Bildpunkte pro Meter, s = Strichgrösse in Bildpunkten
export async function avKarteMalen(x, g, P, m, s, signal, hindernisse, { ton, schrift } = BUNT) {
  const nah = m / s >= NAH,
    [k, unten, fein, namen] = await Promise.all([
      holeKarte(g, signal),
      m / s < UNTEN_AB ? [] : unterirdische(g, signal),
      nah && holeFeines(g, signal),
      m / s >= NAMEN_AB && holeNamen(g, signal)
    ]);
  x.save();
  x.fillStyle = GRUND;
  x.fillRect(0, 0, x.canvas.width, x.canvas.height);
  const maske = ausserhalb(k.alle, P, x.canvas.width, x.canvas.height);
  if (maske)
    await bundMalen(
      x,
      maske,
      {
        haus: ton(AV_FARBEN.Gebäude),
        wasser: ton(AV_FARBEN.Gewässer),
        wald: ton(AV_FARBEN.Wald),
        strasse: ton(AV_FARBEN.Strasse)
      },
      g,
      m,
      P,
      signal
    );
  x.lineJoin = 'round';
  x.lineWidth = 0.8 * s;
  x.strokeStyle = ton(LINIE);
  const flaechen = l => {
    for (const f of l) {
      const [rang, farbe, weitweg] = f.stil;
      if (!nah && !weitweg) continue;
      weg(x, f, P);
      x.fillStyle = ton(farbe);
      x.fill('evenodd');
      if (farbe === AV_FARBEN.Gewässer) x.strokeStyle = ton(UFER);
      if (nah && rang > 1) x.stroke();
      x.strokeStyle = ton(LINIE);
    }
  };
  // Unterirdische Gebäude liegen über dem Boden und unter den Häusern
  const haus = f => f.stil === ART.Gebäude;
  flaechen(k.flaechen.filter(f => !haus(f)));
  untenMalen(x, unten, fein ? fein.unterstaende : [], P, s, ton);
  flaechen(k.flaechen.filter(haus));
  x.strokeStyle = ton('#f0a070');
  x.fillStyle = ton(AV_FARBEN['Gebäude im Bau']);
  for (const f of k.bau) {
    weg(x, f, P);
    x.fill('evenodd');
    x.stroke();
  }
  if (fein) feinesMalen(x, fein, P, s, ton);
  const belegt = namen ? namenMalen(x, namen, P, (nah ? 13 : 11) * s, s, m, hindernisse, schrift) : [];
  if (fein && m / s >= TEXTE_AB) texteMalen(x, [...fein.namen, ...fein.fluren], belegt, P, s, schrift);
  x.restore();
}
// Feiner gezeichnet, damit auf dem Blatt A3 mehr Strassennamen Platz haben
export const avGrauMalen = (x, g, P, m, s, signal, hindernisse) =>
  avKarteMalen(x, g, P, m, s * 0.72, signal, hindernisse, RUHIG);

// Umrandet Gebäude, die in einem Einsatzplan markiert sind. Tiefgaragen zuerst, damit der Rand des Hauses oben liegt.
export function umrandeteMalen(x, liste, P, s) {
  x.save();
  x.lineJoin = 'round';
  x.lineWidth = 4 * s;
  for (const b of [...liste].sort((a, b) => !!b.unter - !!a.unter)) {
    weg(x, b, P);
    x.strokeStyle = PLAN_FARBEN[b.unter ? 'Tiefgarage mit Einsatzplan' : 'Gebäude mit Einsatzplan'];
    x.stroke();
  }
  x.restore();
}
