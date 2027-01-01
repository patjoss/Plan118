/* Holt die Karte einer Gemeinde und macht daraus eine handliche Datei. Läuft im Hintergrund (arbeiter.js). */
import { auswerten } from './auswerten.js';
import { bundLaden } from './bund.js';
import {
  ZELLE,
  flaeche,
  hin,
  inFlaeche,
  kasten,
  linien,
  packen,
  raster,
  ringe,
  sammler,
  tiefsteUm,
  vereinfacht,
  zellen
} from './geo.js';
import { abfluss, ebene, fliesstiefen, gemeindeSuchen, kulturgueter, nebeneinander, register } from './quellen.js';

const FELD = 1200,
  RAND = 150,
  HQ = [30, 100, 300, 1000];
const felder = (g, s) => {
  const l = [];
  for (let x = g[0]; x < g[2]; x += s)
    for (let y = g[1]; y < g[3]; y += s) l.push([x, y, Math.min(g[2], x + s), Math.min(g[3], y + s)]);
  return l;
};
// Punkte alle 4 m entlang einer Linie
const dicht = l => {
  const aus = [];
  let rest = 0;
  for (let i = 1; i < l.length; i++) {
    const [a, b] = l[i - 1],
      [c, d] = l[i],
      n = Math.hypot(c - a, d - b);
    let s = rest;
    for (; s < n; s += 4) aus.push([a + ((c - a) * s) / n, b + ((d - b) * s) / n]);
    rest = s - n;
  }
  return aus.length ? aus : l.slice(0, 1);
};

export async function gemeindeLaden(name, melden) {
  melden('Gemeinde wird gesucht', 0);
  const gemeinde = await gemeindeSuchen(name);
  if (!gemeinde) throw new Error(`«${name}» ist keine Gemeinde im Kanton Zürich. Nur dort gibt es diese Daten offen.`);
  const k = kasten(gemeinde.flaechen.flatMap(f => f[0])),
    g = [Math.floor(k[0]) - RAND, Math.floor(k[1]) - RAND, Math.ceil(k[2]) + RAND, Math.ceil(k[3]) + RAND],
    R = raster(g),
    tiefen = Object.fromEntries(HQ.map(q => [q, new Uint8Array(R.w * R.h)])),
    S = () => sammler(g),
    E = { ehq: S(), haus: S(), strasse: S(), bahn: S(), wasser: S(), offen: S(), eingedolt: S() },
    T = Object.fromEntries([...HQ.map(q => [q, 7]), ['regen', 6]].map(([q, n]) => [q, Array.from({ length: n }, S)])),
    // Beim Extremhochwasser kennt der Kanton ausserhalb des untersuchten Gebiets nur die Fläche, nicht die Tiefe
    ohne = new Uint8Array(R.w * R.h),
    gedeckt = new Uint8Array(R.w * R.h),
    regen = new Uint8Array(R.w * R.h),
    unter = [],
    tunnel = [],
    da = new Set();
  const neu = (e, f) => {
    const s = e + f.properties.geodb_oid;
    return !da.has(s) && da.add(s);
  };
  const malen = (s, rs, tol, klein = 0) => {
    for (const r of rs) {
      if (flaeche(r) < klein) continue;
      const v = vereinfacht(r, tol);
      if (v.length > 3) s.dazu(v, true);
    }
  };
  const ART = [
    [/^Gebäude/, E.haus, 0.15],
    [/^(Strasse|Trottoir|Verkehrsinsel)/, E.strasse, 0.2],
    [/^Bahn/, E.bahn, 0.4],
    [/^(fliessendes|stehendes) Gewässer/, E.wasser, 0.4]
  ];
  const auftraege = felder(g, FELD).flatMap(f => [
    async () => {
      for (const x of await ebene('0401_arv_basis_avzh_bodenbedeckung_f', f)) {
        if (!neu('b', x)) continue;
        const a = ART.find(a => a[0].test(x.properties.art));
        for (const p of ringe(x.geometry)) {
          zellen(R, p, i => (gedeckt[i] = 1));
          if (a) malen(a[1], p, a[2]);
        }
      }
    },
    async () => {
      for (const x of await ebene('0402_arv_basis_avzh_einzelobjekte_f', f)) {
        const l = { 'unterirdisches Gebäude': unter, 'Tunnel, Unterführung, Galerie': tunnel }[x.properties.art];
        if (l && neu('e', x)) l.push(...ringe(x.geometry));
      }
    },
    async () => {
      for (const x of await fliesstiefen(f)) {
        if (!neu('r', x)) continue;
        const s = x.properties.waterlevel_code;
        for (const p of ringe(x.geometry)) {
          zellen(R, p, i => {
            if (regen[i] < s) regen[i] = s;
          });
          malen(T.regen[s - 1], p, 0.8, 12);
        }
      }
    },
    ...HQ.map(q => async () => {
      for (const x of await ebene(`0044_giszhpub_wb_hw_ik${q}_f`, f)) {
        const s = x.properties['tiefe_' + q];
        if (!(s >= 1 && s <= (q === 1000 ? 8 : 7)) || !neu(q, x)) continue;
        for (const p of ringe(x.geometry)) {
          zellen(R, p, i => {
            if (s === 8) ohne[i] = 1;
            else if (tiefen[q][i] < s) tiefen[q][i] = s;
          });
          if (q === 1000) malen(E.ehq, p, 0.6, 6);
          if (s < 8) malen(T[q][s - 1], p, 0.6, 6);
        }
      }
    })
  ]);
  let fertig = 0;
  await nebeneinander(auftraege, 5, async f => {
    await f();
    melden('Karte und Wassertiefen werden geladen', (0.85 * ++fertig) / auftraege.length);
  });

  // Jenseits der Kantonsgrenze gibt es nur die gröbere Karte des Bundes
  await nebeneinander(
    felder(g, FELD).filter(f => {
      for (let y = f[1] + 10; y < f[3]; y += 20)
        for (let x = f[0] + 10; x < f[2]; x += 20) if (!tiefsteUm(R, gedeckt, [x, y], 4)) return true;
      return false;
    }),
    4,
    async f => {
      // Das Bild beginnt an der oberen Kante einer Rasterzelle, damit jedes Pixel genau eine Zelle ist
      const oben = g[3] - Math.floor((g[3] - f[3]) / ZELLE) * ZELLE,
        a = await abfluss([f[0], f[1], f[2], oben], ZELLE),
        x0 = (f[0] - g[0]) / ZELLE,
        y0 = (g[3] - oben) / ZELLE;
      for (let y = 0; y < a.h && y0 + y < R.h; y++)
        for (let x = 0; x < a.w && x0 + x < R.w; x++) {
          const i = (y0 + y) * R.w + x0 + x;
          if (!gedeckt[i]) regen[i] = Math.max(regen[i], a.werte[y * a.w + x]);
        }
    }
  );

  // Die Karte für das Extremhochwasser lässt einzelne Flächen aus. Weniger Wasser als bei HQ300 kann es dort nicht sein.
  tiefen[300].forEach((t, i) => {
    if (t > tiefen[1000][i]) tiefen[1000][i] = t;
  });
  melden('Gewässer, Strassen und Gebäude werden geladen', 0.86);
  const [bach, achse, pfeil, sp, sl, einw, strom, halt, denkmal, fassung, umriss, belastet] = await nebeneinander(
    [
      '0045_giszhpub_wb_fliessgewaesser_l',
      '0476_arv_basis_avzh_strassenachsen_l',
      '0035_awel_wb_ofa_fliessricht_t300_1_3000_p',
      '0044_giszhpub_wb_schwachstellen_p',
      '0044_giszhpub_wb_schwachstellen_l',
      '0248_stat_geb_bev_besch_statistiken_ha_f',
      '3669_giszhpub_en_stromanlagen_p',
      '0140_giszhpub_zvv_haltestellen_p',
      '0368_giszhpub_arv_kaz_denkmalschutzobjekte_p',
      '0317_giszhpub_gs_grundwasserfassungen_ogd_p',
      '0517_giszhpub_kdp_invrev_isz_objekte_f',
      '0205_awel_aw_al_kbs_f'
    ],
    4,
    n => ebene(n, g)
  );
  const baeche = bach.flatMap(x =>
    linien(x.geometry).map(l => ({
      name: x.properties.gewaessername || '',
      offen: x.properties.offen_eingedolt_txt === 'offen',
      l
    }))
  );
  for (const b of baeche) (b.offen ? E.offen : E.eingedolt).dazu(vereinfacht(b.l, 0.5), false);
  const achsen = achse.flatMap(x =>
    x.properties.text && !/^namenlos/i.test(x.properties.text)
      ? linien(x.geometry).map(l => ({ name: x.properties.text, roh: l, l: dicht(l) }))
      : []
  );
  const gewaesserBei = p => {
    let n = '',
      d = 60;
    for (const b of baeche)
      if (b.name)
        for (const q of dicht(b.l)) {
          const e = Math.hypot(p[0] - q[0], p[1] - q[1]);
          if (e < d) [d, n] = [e, b.name];
        }
    return n;
  };
  const schwach = [...sp, ...sl].map(({ geometry: o, properties: p }) => {
    const q = o.type === 'Point' ? o.coordinates : o.type === 'MultiPoint' ? o.coordinates[0] : linien(o)[0];
    return {
      p: Array.isArray(q[0]) ? q[Math.floor(q.length / 2)] : q,
      ab: p.jaehrlichkeit_txt || '',
      verklaust: /verklaus/i.test(p.szenarium_txt || '')
    };
  });
  for (const s of schwach) s.gewaesser = gewaesserBei(s.p);

  const fern = await bundLaden(R, gedeckt),
    F = { wasser: S(), bahn: S() };
  for (const l of fern.haus) malen(E.haus, l, 0.3);
  for (const l of fern.wasser) malen(F.wasser, l, 0.5);
  for (const l of fern.bach) E.offen.dazu(vereinfacht(l, 0.5), false);
  for (const l of fern.bahn) F.bahn.dazu(vereinfacht(l, 0.3), false);
  const wege = Object.entries(fern.weg).map(([breite, linien]) => {
    const s = S();
    for (const l of linien) s.dazu(vereinfacht(l, 0.3), false);
    return [+breite, s.fertig()];
  });

  const kultur = await kulturgueter(g);

  // Ein Loch im Gemeindegebiet ist eine Enklave, zum Beispiel ein Kloster, das zu einer anderen Gemeinde gehört.
  // Der Weg dorthin führt durch die Gemeinde, darum gehört sie in den Plan.
  const loecher = gemeinde.flaechen.flatMap(f => f.slice(1)),
    enklave = p => loecher.some(r => inFlaeche(p, [r]));
  // Das Gebäuderegister nur dort fragen, wo es bei HQ300 oder bei Starkregen nass wird
  const nass = felder(g, 300).filter(f => {
    for (let y = f[1]; y < f[3]; y += 10)
      for (let x = f[0]; x < f[2]; x += 10)
        if (tiefsteUm(R, tiefen[300], [x, y], 6) || tiefsteUm(R, regen, [x, y], 6) > 2) return true;
    return false;
  });
  let n = 0;
  const haeuser = new Map();
  await nebeneinander(nass, 6, async f => {
    for (const h of await register(f))
      if (h.ggdenr === +gemeinde.bfsnr || enklave([h.gkode, h.gkodn])) haeuser.set(h.egid, h);
    melden('Gebäuderegister wird abgefragt', 0.88 + (0.1 * ++n) / nass.length);
  });

  melden('Wird ausgewertet', 0.99);
  const punkt = x => (x.geometry.type === 'Point' ? x.geometry.coordinates : x.geometry.coordinates[0]);
  const umrissBei = p => umriss.flatMap(x => ringe(x.geometry)).find(f => inFlaeche(p, f)),
    // Das Inventar zählt bei grossen Anlagen alle Adressen in Klammern auf
    kurzname = n => n.replace(/ \(.*$/, '') || 'Kulturgut';
  const orte = [
    ...strom.map(x => ({
      art: 'strom',
      name: x.properties.bezeichnung || 'Unterwerk',
      text: 'Stromversorgung',
      p: punkt(x)
    })),
    ...fassung
      .filter(x => !/aufgehoben/i.test(x.properties.beschreibung || '') && x.properties.nutzart === 'TW')
      .map(x => ({ art: 'wasser', name: x.properties.fassbez || 'Fassung', text: 'Trinkwasserfassung', p: punkt(x) })),
    ...halt.map(x => ({
      art: 'halt',
      name: 'Haltestelle ' + x.properties.chstname,
      text: x.properties.vtyp || 'Öffentlicher Verkehr',
      p: punkt(x)
    })),
    ...kultur.map(x => ({
      art: 'denkmal',
      name: kurzname(x.beschreibung),
      text: `Kulturgut von ${/^A/.test(x.kgs_kategorie) ? 'nationaler' : 'regionaler'} Bedeutung`,
      p: [x.x, x.y],
      flaeche: umrissBei([x.x, x.y])
    })),
    ...denkmal.map(x => ({
      art: 'denkmal',
      name: [x.properties.objekt, x.properties.strasse].filter(Boolean).join(', ') || 'Denkmal',
      text: /^(regional|kantonal)/.test(x.properties.einstufung)
        ? `Denkmalschutz, ${x.properties.einstufung}e Bedeutung`
        : 'Denkmalschutz',
      p: punkt(x),
      flaeche: umrissBei(punkt(x))
    })),
    ...belastet.flatMap(x =>
      ringe(x.geometry).map(f => ({
        art: 'altlast',
        text: 'Schadstoffe können ins Wasser gelangen',
        flaeche: f
      }))
    )
  ];
  const vorschlaege = auswerten({
    R,
    tiefen,
    ohne,
    regen,
    grenze: gemeinde.flaechen,
    unter,
    tunnel,
    achsen,
    register: [...haeuser.values()],
    schwach,
    orte
  });
  // Einwohner je Hektare, wenn mindestens ein Zehntel der Hektare nass ist
  const einwohner = Object.fromEntries(HQ.map(q => [q, 0]));
  for (const x of einw)
    for (const f of ringe(x.geometry)) {
      const z = {};
      let alle = 0;
      zellen(R, f, i => {
        alle++;
        for (const q of HQ) if (tiefen[q][i] || (q === 1000 && ohne[i])) z[q] = (z[q] || 0) + 1;
      });
      for (const q of HQ) if (z[q] > alle / 10) einwohner[q] += ((x.properties.anz_einw || 0) * z[q]) / alle;
    }
  // Fliesspfeile nur im Wasser und nicht dichter als alle 125 m
  const pfeile = [];
  for (const x of pfeil.sort((a, b) => (b.properties.score || 0) - (a.properties.score || 0))) {
    const p = punkt(x);
    if (!tiefsteUm(R, tiefen[1000], p, 1)) continue;
    if (pfeile.some(q => Math.abs(q[0] - p[0]) < 125 && Math.abs(q[1] - p[1]) < 125)) continue;
    pfeile.push([Math.round(p[0]), Math.round(p[1]), Math.round(x.properties.dir)]);
  }
  const H = hin(g),
    linie = (l, tol) => vereinfacht(l, tol).map(H);
  return {
    v: 1,
    datum: new Date().toISOString(),
    gemeinde: { name: gemeinde.name, bfsnr: gemeinde.bfsnr },
    g,
    grenze: gemeinde.flaechen.flatMap(f => f.map(r => linie(r, 0.5))),
    ebenen: Object.fromEntries(Object.entries(E).map(([k, s]) => [k, s.fertig()])),
    fern: { wasser: F.wasser.fertig(), bahn: F.bahn.fertig(), wege },
    tief: Object.fromEntries(Object.entries(T).map(([q, l]) => [q, l.map(s => s.fertig())])),
    baeche: baeche.filter(b => b.name).map(b => [b.name, linie(b.l, 3)]),
    eingedolt: baeche.filter(b => !b.offen).map(b => linie(b.l, 3)),
    strassen: achsen.map(a => [a.name, linie(a.roh, 1.5)]),
    pfeile,
    raster: Object.fromEntries(HQ.map(q => [q, packen(tiefen[q])])),
    ohne: packen(ohne),
    // Frühere Versionen kennen beim Starkregen nur drei Stufen
    regen: packen(regen.map(s => Math.min(s, 3))),
    starkregen: packen(regen),
    einwohner: Object.fromEntries(HQ.map(q => [q, Math.round(einwohner[q])])),
    vorschlaege
  };
}
