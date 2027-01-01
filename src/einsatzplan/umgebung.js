/* ---------- Was offene Geodaten über die Umgebung eines Gebäudes wissen, und was sich an Hydranten und Leitungen geändert hat ----------
   Ohne Oberfläche und ohne Netz, damit es sich einzeln prüfen lässt. Das Fenster steht in gwrabgleich.js, die Abfragen in geodaten.js. */

/* ---------- Themen ---------- */
// «aus» in den Einstellungen nennt die abgewählten. So ist ein später dazugekommenes Thema von selbst dabei.
export const THEMEN = [
  {
    name: 'Gebäuderegister und Solaranlagen',
    text: 'Bund, ganze Schweiz',
    themen: {
      nutzung: 'Nutzung',
      geschosse: 'Geschosse',
      wohnungen: 'Wohnungen',
      baujahr: 'Baujahr',
      heizung: 'Heizung',
      erdgas: 'Erdgas',
      pv: 'PV-Anlage',
      gebaeude: 'Abgebrochene, neue und nicht gefundene Gebäude'
    }
  },
  {
    name: 'Gefahren und Hinweise',
    text: 'offene Geodaten, bisher nur Kanton Zürich',
    themen: {
      'u-tief': 'Mögliche Tiefgarage',
      'u-hoch': 'Hochwasser',
      'u-regen': 'Wasser bei Starkregen',
      'u-gas': 'Gas-Transportleitung',
      'u-strom': 'Hochspannungsleitung',
      'u-denkmal': 'Denkmalschutz',
      'u-altlast': 'Belasteter Standort'
    }
  },
  {
    name: 'Hydranten und Leitungen',
    text: 'eure eigenen Dienste aus den Einstellungen',
    themen: { hydranten: 'Hydranten', leitungen: 'Leitungskataster und andere WFS-Karten' }
  }
];

/* ---------- Abstände in LV95, Meter ---------- */
const strecke = ([x, y], [ax, ay], [bx, by]) => {
  const dx = bx - ax,
    dy = by - ay,
    t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - ax - t * dx, y - ay - t * dy);
};
const zug = (p, l) => l.slice(1).reduce((m, b, i) => Math.min(m, strecke(p, l[i], b)), Infinity);
function drin([x, y], ring) {
  let ja = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [a, b] = ring[i],
      [c, d] = ring[j];
    if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a) ja = !ja;
  }
  return ja;
}
export function abstand(p, g) {
  const flaeche = ([rand, ...loch]) =>
    drin(p, rand) && !loch.some(l => drin(p, l)) ? 0 : Math.min(...[rand, ...loch].map(r => zug(p, r)));
  return {
    Point: c => Math.hypot(p[0] - c[0], p[1] - c[1]),
    LineString: c => zug(p, c),
    MultiLineString: c => Math.min(...c.map(l => zug(p, l))),
    Polygon: flaeche,
    MultiPolygon: c => Math.min(...c.map(flaeche))
  }[g.type]?.(g.coordinates);
}
const ringFlaeche = r =>
  Math.abs(r.reduce((s, [x, y], i) => s + x * r[(i + 1) % r.length][1] - r[(i + 1) % r.length][0] * y, 0)) / 2;
export const inhalt = g =>
  (g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []).reduce(
    (s, [rand, ...loch]) => s + ringFlaeche(rand) - loch.reduce((t, l) => t + ringFlaeche(l), 0),
    0
  );

/* ---------- Funde zu einem Plan ---------- */
const rund = (v, auf) => Math.max(auf, Math.round(v / auf) * auf),
  entfernt = d => (d < 5 ? 'direkt beim Gebäude' : `rund ${rund(d, 5)} m neben dem Gebäude`);
const TIEFE = t =>
  t
    .replace(/^<\s*(.*)$/, 'weniger als $1')
    .replace(/^>=?\s*(.*?)\s*m$/, '$1 m und mehr')
    .replace(' - ', ' bis ');
// Ein kleiner Kellerteil neben dem Haus ist keine Tiefgarage
const TIEF_AB = 200;
/* Jede Regel erhält die Objekte in der Nähe als { d, p, g } (Abstand, Merkmale, Geometrie), das nächste zuerst,
   und liefert den Satz für die Hinweise oder nichts. «nah»: so weit weg zählt es noch. */
export const UMGEBUNG = {
  'u-tief': {
    nah: 10,
    satz(l, p) {
      const m = Math.max(0, ...l.map(x => inhalt(x.g)));
      // Steht schon etwas davon im Plan, weiss es dort jemand besser
      if (m < TIEF_AB || /tiefgarage|einstellhalle|parkgarage/i.test(JSON.stringify([p.hinweise, p.infos, p.sofort])))
        return '';
      return `Grosses unterirdisches Gebäude (rund ${rund(m, 50)} m²), möglicherweise Tiefgarage`;
    }
  },
  'u-hoch': {
    nah: 5,
    satz(l) {
      const x = l.reduce((a, b) => ((b.p.tiefe_100 || 0) > (a.p.tiefe_100 || 0) ? b : a)),
        t = x.p.tiefe_100 < 8 && x.p.tiefe_100_txt;
      return `Hochwassergefahr${x.p.gewaessername ? ` (${x.p.gewaessername})` : ''}: beim Gebäude ${t ? `${TIEFE(t)} Wasser` : 'Wasser möglich'} bei einem Ereignis, wie es alle 100 Jahre vorkommt`;
    }
  },
  'u-regen': {
    nah: 10,
    // Unter 25 cm ist fast jedes Haus betroffen, das hilft niemandem
    gilt: p => p.waterlevel_code >= 3 && p.waterlevel_code <= 6,
    satz(l) {
      const x = l.reduce((a, b) => (b.p.waterlevel_code > a.p.waterlevel_code ? b : a));
      return `Starkregen: beim Gebäude ${TIEFE(x.p.waterlevel_txt)} Wasser möglich bei einem Ereignis, wie es alle 100 Jahre vorkommt`;
    }
  },
  'u-gas': {
    nah: 50,
    satz: ([x]) =>
      `${x.p.art === 'Gas' ? 'Gas-Transportleitung' : `Transportleitung ${x.p.art}`}${x.p.betreiber ? ` (${x.p.betreiber})` : ''} ${entfernt(x.d)}`
  },
  'u-strom': {
    nah: 50,
    gilt: p => p.betriebsstatus !== 'ausserBetrieb',
    satz: ([x]) =>
      `${/kabel/i.test(x.p.leitung_typ) ? 'Hochspannungskabel im Boden' : 'Hochspannungsleitung'} ${x.p.spannung1 ? `${x.p.spannung1} kV` : ''}${x.p.eigentuemer1 ? ` (${x.p.eigentuemer1})` : ''} ${entfernt(x.d)}`.replace(
        / {2,}/g,
        ' '
      )
  },
  'u-denkmal': {
    nah: 60,
    satz(l, p, egids) {
      const x = l.find(x => x.p.egid && egids.includes(String(x.p.egid)));
      return x
        ? `Denkmalschutz${x.p.einstufung ? ` (${x.p.einstufung}e Bedeutung)` : ''}: ${x.p.objekt || x.p.ensemble || 'Gebäude'}`
        : '';
    }
  },
  'u-altlast': {
    nah: 5,
    satz([x]) {
      // Die Nummer im Kataster nennt die Art: D Ablagerung, I Betrieb, U Unfall
      const art = { D: 'Ablagerung', I: 'Betriebsstandort', U: 'Unfallstandort' }[
        /\/(\w)/.exec(x.p.katasternummer || '')?.[1]
      ];
      return `Belasteter Standort${art ? ` (${art})` : ''}, Kataster Nr. ${x.p.katasternummer}`;
    }
  }
};
const NAMEN = THEMEN[1].themen;
// orte: Gebäude in LV95. funde: { Thema: Objekte aus dem Dienst }
export function umgebungVergleichen(p, orte, egids, funde) {
  const weg = p.gwr?.verworfen || {},
    zeilen = String(p.hinweise || '')
      .split('\n')
      .map(t => t.trim());
  return Object.entries(UMGEBUNG).flatMap(([k, r]) => {
    const l = (funde[k] || [])
      .filter(f => !r.gilt || r.gilt(f.properties))
      .map(f => ({ d: Math.min(...orte.map(o => abstand(o, f.geometry))), p: f.properties, g: f.geometry }))
      .filter(x => x.d <= r.nah)
      .sort((a, b) => a.d - b.d);
    const soll = l.length ? r.satz(l, p, egids.map(String)) : '';
    if (!soll || zeilen.includes(soll)) return [];
    // Früher Übernommenes, das heute anders lautet, wird ersetzt
    const ist = weg[k] && zeilen.includes(weg[k]) ? weg[k] : '';
    return [
      {
        k,
        name: NAMEN[k],
        ist,
        soll,
        art: 'umgebung',
        merken: soll,
        vorschlag: false,
        verworfen: weg[k] === soll,
        info: 'Kommt zu den Hinweisen auf Seite 1.'
      }
    ];
  });
}

/* ---------- Hydranten ---------- */
const meter = (a, b) => Math.hypot((a[0] - b[0]) * Math.cos((a[1] * Math.PI) / 180), a[1] - b[1]) * 111195;
// Ein Hydrant ist [Länge, Breite, Nummer?]. Gleiche Nummer an anderem Ort heisst versetzt.
export function hydrantenVergleichen(alt, neu) {
  const rest = new Set(alt),
    offen = new Set(neu),
    r = { neu: [], weg: [], versetzt: [], nummer: [] },
    paar = (passt, wohin) => {
      for (const n of offen) {
        let a = null,
          d = Infinity;
        for (const x of rest) {
          const m = meter(x, n);
          if (m < d && passt(x, n, m)) [a, d] = [x, m];
        }
        if (!a) continue;
        rest.delete(a);
        offen.delete(n);
        wohin?.push([a, n]);
      }
    };
  paar((a, n, m) => m < 2 && (a[2] || '') === (n[2] || ''));
  paar((a, n, m) => m < 2, r.nummer);
  paar((a, n, m) => !!n[2] && a[2] === n[2] && m < 500, r.versetzt);
  r.neu = [...offen];
  r.weg = [...rest];
  return r;
}
const mitNr = (n, t, l) => {
  const nr = l.map(x => x[2]).filter(Boolean);
  return `${n} ${t}${nr.length ? ` (Nr. ${nr.slice(0, 6).join(', ')}${nr.length > 6 ? ' …' : ''})` : ''}`;
};
export const hydrantenText = r =>
  [
    r.neu.length && mitNr(r.neu.length, 'neu', r.neu),
    r.weg.length && mitNr(r.weg.length, 'entfernt', r.weg),
    r.versetzt.length &&
      mitNr(
        r.versetzt.length,
        'versetzt',
        r.versetzt.map(x => x[1])
      ),
    r.nummer.length &&
      mitNr(
        r.nummer.length,
        'mit anderer Nummer',
        r.nummer.map(x => x[1])
      )
  ]
    .filter(Boolean)
    .join(', ');

/* ---------- Leitungen ---------- */
const form = o => o.t + JSON.stringify(o.c, (k, v) => (typeof v === 'number' ? Math.round(v * 10) / 10 : v));
// Kennungen und Daten, die der Dienst bei jeder Abfrage neu vergibt, ändern fast überall gleichzeitig und zählen nicht
function fluechtig(paare) {
  const n = new Map();
  for (const [a, b] of paare)
    for (const k of new Set([...Object.keys(a.w), ...Object.keys(b.w)]))
      if (JSON.stringify(a.w[k]) !== JSON.stringify(b.w[k])) n.set(k, (n.get(k) || 0) + 1);
  return new Set([...n].filter(([, z]) => paare.length > 4 && z > paare.length / 2).map(([k]) => k));
}
// alt, neu: Objekte aus ebGeoLesen { t, c, b, w }
export function leitungenVergleichen(alt, neu) {
  const da = new Map();
  for (const o of alt) {
    const k = form(o);
    da.has(k) ? da.get(k).push(o) : da.set(k, [o]);
  }
  const r = { neu: [], weg: [], angaben: [] },
    paare = [];
  for (const o of neu) {
    const l = da.get(form(o));
    if (!l?.length) {
      r.neu.push(o);
      continue;
    }
    // Liegen zwei genau aufeinander, zuerst die mit denselben Angaben
    const i = l.findIndex(a => JSON.stringify(a.w) === JSON.stringify(o.w));
    paare.push([l.splice(Math.max(0, i), 1)[0], o]);
  }
  r.weg = [...da.values()].flat();
  const egal = fluechtig(paare),
    kern = w =>
      JSON.stringify(
        Object.entries(w)
          .filter(([k]) => !egal.has(k))
          .sort()
      );
  r.angaben = paare.filter(([a, b]) => kern(a.w) !== kern(b.w)).map(x => x[1]);
  return r;
}
export const leitungenText = r =>
  [
    r.neu.length && `${r.neu.length} neu`,
    r.weg.length && `${r.weg.length} entfernt`,
    r.angaben.length && `${r.angaben.length} mit anderen Angaben`
  ]
    .filter(Boolean)
    .join(', ');
// Kurzes Kennzeichen eines Unterschieds, damit Verworfenes erst wiederkommt, wenn es anders ist
export function kennzeichen(r) {
  let h = 5381;
  for (const z of JSON.stringify(
    Object.entries(r).map(([k, l]) => [k, l.map(x => JSON.stringify(x.c ? form(x) : x)).sort()])
  ))
    h = ((h * 33) ^ z.charCodeAt(0)) >>> 0;
  return h.toString(36);
}
