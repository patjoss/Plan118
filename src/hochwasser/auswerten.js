/* Sucht in den Kartendaten Stellen, an denen Probleme zu erwarten sind. Ob es stimmt, entscheidet die Feuerwehr. */
import { flaeche, inFlaeche, tiefsteIn, tiefsterPunkt, tiefsteUm } from './geo.js';
import { EREIGNISSE, REGEN } from './stufen.js';

const HQ = Object.keys(EREIGNISSE);
const REGISTER = {
  1130: 'Heim',
  1263: 'Schule',
  1264: 'Heim oder Spital',
  1261: 'Halle',
  1262: 'Museum oder Bibliothek',
  1272: 'Kirche'
};
const abstand = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
function mitteFlaeche(r) {
  let x = 0,
    y = 0,
    s = 0;
  for (let i = 1; i < r.length; i++) {
    const k = r[i - 1][0] * r[i][1] - r[i][0] * r[i - 1][1];
    x += (r[i - 1][0] + r[i][0]) * k;
    y += (r[i - 1][1] + r[i][1]) * k;
    s += 3 * k;
  }
  return s ? [x / s, y / s] : r[0];
}
// Autobahnen heissen A1 oder A1H. Kein Haus hat dort seine Adresse.
const AUTOBAHN = /^A\d/;
function strasseBei(achsen, p) {
  let n = '',
    d = 120;
  for (const a of achsen)
    for (const q of a.l) {
      const e = abstand(p, q);
      if (e < d) [d, n] = [e, a.name];
    }
  return n;
}
// Fasst nahe Punkte derselben Art zusammen, der wichtigste bleibt
function ausgeduennt(l, weit) {
  const aus = [];
  for (const v of l) if (!aus.some(a => a.art === v.art && abstand(a.p, v.p) < weit)) aus.push(v);
  return aus;
}
/* q: {R, tiefen: {30: Raster …}, ohne: Raster mit EHQ ohne Angabe der Tiefe, regen: Raster des Oberflächenabflusses, grenze: Flächen mit Ringen, unter, tunnel: Flächen, achsen: [{name, l}], register, schwach, orte: [{art, name, p, flaeche}]} */
export function auswerten({ R, tiefen, ohne, regen, grenze, unter, tunnel, achsen, register, schwach, orte }) {
  // Löcher im Gebiet sind Enklaven und zählen mit
  const enklave = p => grenze.some(f => f.slice(1).some(r => inFlaeche(p, [r]))),
    drin = p => grenze.some(f => inFlaeche(p, f.slice(0, 1))),
    an = wert => {
      const t = Object.fromEntries(HQ.map(q => [q, wert(tiefen[q])]));
      if (!t[1000] && wert(ohne)) t.ohne = 1;
      return t;
    },
    anPunkt = (p, r) => an(w => tiefsteUm(R, w, p, r)),
    anFlaeche = f => an(w => tiefsteIn(R, w, f)),
    fremde = register.filter(g => enklave([g.gkode, g.gkodn])),
    // Wie dringend: früh und tief zuerst
    gewicht = t => t[30] * 100 + t[100] * 30 + t[300] * 6 + t[1000] + (t.ohne || 0),
    l = [];
  const dazu = v => {
    v.p = v.p.map(x => Math.round(x * 10) / 10);
    if (!drin(v.p)) return;
    if (enklave(v.p)) v.text += `, Enklave${fremde[0]?.ggdename ? ' ' + fremde[0].ggdename : ''}`;
    l.push({ gewicht: gewicht(v.t), ...v });
  };
  for (const s of schwach) {
    const ab = +(/HQ(\d+)/.exec(s.ab)?.[1] || 1000);
    if (ab > 300) continue;
    const strasse = strasseBei(achsen, s.p);
    dazu({
      art: 'bach',
      name: [s.gewaesser || 'Bach', strasse].filter(Boolean).join(', '),
      text: `Tritt ab HQ${ab} über die Ufer${s.verklaust ? ', Schwemmholz kann stauen' : ''}`,
      p: s.p,
      t: anPunkt(s.p, 10),
      ab,
      verklaust: s.verklaust,
      gewicht: 100000 / ab + (s.verklaust ? 50 : 0)
    });
  }
  // Wo kein Bach hinkommt, kann bei Starkregen trotzdem Wasser stehen
  const starkregen = (tief, v, gewicht) =>
    tief > 2 &&
    dazu({ ...v, arten: [v.art], art: 'regen', text: `${v.text}, bei Starkregen ${REGEN[tief][0]} Wasser`, gewicht });
  for (const g of register) {
    const p = [g.gkode, g.gkodn];
    if (!p[0] || !p[1] || (g.gstat && g.gstat !== 1004)) continue;
    // In einer Enklave zählt jedes Gebäude mit eigenem Namen, dort fehlen die anderen Quellen
    const besonders = REGISTER[g.gklas] || (g.gbez && enklave(p) ? 'Gebäude' : ''),
      wohnungen = g.ganzwhg || 0;
    if (!besonders && wohnungen < 8) continue;
    const t = anPunkt(p, 10);
    const name = [g.gbez, g.strname_deinr].filter(Boolean).join(', ') || besonders || 'Wohnhaus';
    if (besonders ? !t[300] : t[100] < 2) {
      if (besonders && !t[1000])
        starkregen(tiefsteUm(R, regen, p, 10), { art: 'haus', name, text: besonders, klasse: g.gklas, p, t }, 30);
      continue;
    }
    dazu({
      art: besonders ? 'haus' : 'wohnen',
      name,
      text: besonders || `${wohnungen} Wohnungen`,
      klasse: g.gklas,
      p,
      t
    });
  }
  for (const f of unter) {
    const m2 = Math.round(flaeche(f[0]));
    if (m2 < 300) continue;
    const t = anFlaeche(f),
      nass = t[100] || t[300] > 1,
      abfluss = nass ? 0 : tiefsteIn(R, regen, f);
    if (!nass && (t[1000] || abfluss < 3)) continue;
    const p = mitteFlaeche(f[0]),
      strasse = strasseBei(
        achsen.filter(a => !AUTOBAHN.test(a.name)),
        p
      ),
      v = {
        art: 'garage',
        name: 'Untergeschoss' + (strasse ? ' ' + strasse : ''),
        text: `Tiefgarage oder Keller, ${m2} m²`,
        p,
        t
      };
    if (nass) dazu(v);
    else starkregen(abfluss, v, 10 + abfluss + Math.min(m2 / 10000, 0.9));
  }
  for (const f of tunnel) {
    const t = anFlaeche(f),
      nass = t[100] || t[300],
      abfluss = nass ? 0 : tiefsteIn(R, regen, f);
    if (!nass && (t[1000] || abfluss < 3)) continue;
    const p = mitteFlaeche(f[0]),
      strasse = strasseBei(achsen, p),
      v = {
        art: 'unterfuehrung',
        name: 'Unterführung' + (strasse ? ' ' + strasse : ''),
        text: 'Kann sich füllen',
        p,
        t
      };
    if (nass) dazu(v);
    else starkregen(abfluss, v, 20);
  }
  // Strassen: die tiefste Stelle je Name, wenn mindestens 20 m im Wasser stehen
  const namen = new Map();
  for (const a of achsen)
    for (const p of a.l) {
      const t = tiefsteUm(R, tiefen[100], p, 2);
      if (t < 2 || !drin(p)) continue;
      const n = namen.get(a.name) || { n: 0, t: 0 };
      n.n++;
      if (t > n.t) Object.assign(n, { t, p });
      namen.set(a.name, n);
    }
  for (const [name, n] of namen)
    if (n.n * 4 >= 20)
      dazu({
        art: 'strasse',
        name,
        text: `Rund ${Math.round((n.n * 4) / 10) * 10} m im Wasser bei HQ100`,
        p: n.p,
        t: anPunkt(n.p, 4)
      });
  for (const { flaeche: f, ...o } of orte) {
    // Was lange zum Ausräumen braucht oder nicht ausfallen darf, zählt auch beim Extremhochwasser
    const extrem = ['denkmal', 'strom', 'wasser'].includes(o.art);
    const t = f ? anFlaeche(f) : anPunkt(o.p, 12);
    if (o.art === 'denkmal' && enklave(o.p) && fremde.length) {
      // Eine Anlage aus vielen Gebäuden, zum Beispiel ein Kloster: Es zählt das am stärksten betroffene.
      // Für die Tiefe enger messen, sonst zählt das Bachbett daneben.
      const bei = g => [g.gkode, g.gkodn],
        nass = fremde.filter(g => gewicht(anPunkt(bei(g), 10)));
      for (const n of nass.map(g => anPunkt(bei(g), 6))) {
        for (const q of HQ) t[q] = Math.max(t[q], n[q]);
        if (n.ohne) t.ohne = 1;
      }
      if (nass.length) o.text += `, ${nass.length} von ${fremde.length} Gebäuden im oder am Wasser`;
    }
    if (!t[300] && !(extrem && (t[1000] || t.ohne))) continue;
    o.p ??= tiefsterPunkt(R, tiefen[300], f);
    o.name ??= ['Belasteter Standort', strasseBei(achsen, o.p)].filter(Boolean).join(', ');
    dazu({ ...o, t });
  }
  // Je Art nur die wichtigsten, sonst prüft das niemand
  const grenzen = { bach: 40, wohnen: 20, garage: 25, strasse: 20, denkmal: 15, altlast: 10, halt: 12, regen: 20 };
  return ausgeduennt(
    l.sort((a, b) => b.gewicht - a.gewicht),
    25
  )
    .filter(v => !(v.art in grenzen) || grenzen[v.art]-- > 0)
    .map(({ gewicht: _, ...v }) => ({ id: `${v.art}-${Math.round(v.p[0])}-${Math.round(v.p[1])}`, ...v }));
}
