/* ---------- Gebäude- und Wohnungsregister (GWR) des Bundes ---------- */
import { segZeigen } from './bausteine.js';
import { $, el, heute } from './grund.js';
import { dirty, titel } from './plan.js';
import { adressen } from './planliste.js';
import { zustand } from './zustand.js';

export const GWR_KLASSE = {
  1110: 'Einfamilienhaus',
  1121: 'Zweifamilienhaus',
  1122: 'Mehrfamilienhaus',
  1130: 'Wohnheim',
  1211: 'Hotel',
  1212: 'Beherbergung',
  1220: 'Büro',
  1230: 'Verkauf',
  1231: 'Restaurant',
  1241: 'Bahnhof, Verkehr',
  1242: 'Garage, Parkhaus',
  1251: 'Industrie, Gewerbe',
  1252: 'Lager',
  1261: 'Kultur, Freizeit',
  1262: 'Museum, Bibliothek',
  1263: 'Schule',
  1264: 'Spital, Heim',
  1265: 'Sporthalle',
  1271: 'Landwirtschaft',
  1272: 'Kirche',
  1276: 'Landwirtschaft',
  1277: 'Landwirtschaft',
  1278: 'Landwirtschaft'
};
const GWR_ENERGIE = {
  7500: 'keine',
  7501: 'Luft',
  7510: 'Erdwärme',
  7511: 'Erdwärme',
  7512: 'Erdwärme',
  7513: 'Wasser',
  7520: 'Gas',
  7530: 'Heizöl',
  7540: 'Holz',
  7541: 'Holz',
  7542: 'Pellets',
  7543: 'Holzschnitzel',
  7550: 'Abwärme',
  7560: 'Elektrizität',
  7570: 'Sonne',
  7580: 'Fernwärme',
  7581: 'Fernwärme',
  7582: 'Fernwärme'
};
export const GWR_FELDER = {
  nutzung: 'Nutzung',
  geschosse: 'Geschosse',
  wohnungen: 'Wohnungen',
  baujahr: 'Baujahr',
  heizung: 'Heizung'
};
// «5, 7», «156a+b», «7-19» in einzelne Hausnummern auflösen. Bereiche zählen auf einer Strassenseite in Zweierschritten.
function hausnummern(strasse) {
  const m = strasse
    .replace(/\u00a0/g, ' ')
    .trim()
    .match(/^(\D*?)\s*(\d.*)$/);
  if (!m) return null;
  const nrn = [];
  let zahl = '';
  const t = m[2]
    .toLowerCase()
    .replace(/(\d+)\s*[-–]\s*(\d+)(?![a-z\d])/g, (g, a, b) =>
      +a < +b && b - a < 40 ? Array.from({ length: Math.floor((b - a) / 2) + 1 }, (_, i) => +a + 2 * i).join(',') : g
    )
    .replace(/(\d[a-z]?)\s+(?=\d)/g, '$1,');
  for (const x of t.split(/[,+/&]|\s+und\s+|\s+-\s+/).map(x => x.replace(/\s/g, ''))) {
    if (/^\d+[a-z]?$/.test(x)) {
      zahl = x.match(/^\d+/)[0];
      nrn.push(x);
    } else if (/^[a-z]$/.test(x) && zahl) nrn.push(zahl + x);
  }
  return nrn.length ? { strasse: m[1], nrn: [...new Set(nrn)] } : null;
}
async function gwrJson(u) {
  const r = await fetch('https://api3.geo.admin.ch/rest/services/' + u);
  if (!r.ok) throw new Error('Das Gebäuderegister antwortet nicht.');
  return r.json();
}
// Liefert pro Gebäude (EGID) die Angaben. Ein Gebäude mit mehreren Eingängen zählt einmal.
async function gwrHaeuser(strasse, ort) {
  const h = hausnummern(strasse),
    plz = ort.trim().slice(0, 4);
  if (!h || !/^\d{4}$/.test(plz)) throw new Error('Für das Gebäuderegister braucht es Strasse, Hausnummer und PLZ.');
  const haeuser = new Map(),
    fehlt = [];
  await Promise.all(
    h.nrn.map(async nr => {
      const s = await gwrJson(
        'api/SearchServer?' +
          new URLSearchParams({
            searchText: `${h.strasse} ${nr} ${plz}`,
            type: 'locations',
            origins: 'address',
            limit: 10,
            sr: '4326'
          })
      );
      const a = s.results
        .map(r => r.attrs)
        .find(a => new RegExp(`\\s${nr} <b>${plz}|\\s${nr} ${plz}`, 'i').test(a.label));
      if (!a?.featureId) {
        fehlt.push(nr);
        return;
      }
      const g = (await gwrJson(`ech/MapServer/ch.bfs.gebaeude_wohnungs_register/${a.featureId}?lang=de`)).feature
        ?.attributes;
      if (!g) {
        fehlt.push(nr);
        return;
      }
      const alt = haeuser.get(g.egid);
      if (alt) {
        alt.nrn.push(nr);
        return;
      }
      haeuser.set(g.egid, {
        egid: g.egid,
        nrn: [nr],
        status: g.gstat,
        klasse: g.gklas,
        geschosse: g.gastw,
        wohnungen: g.ganzwhg,
        baujahr: g.gbauj,
        energie: [g.genh1, g.genh2].map(e => GWR_ENERGIE[e]).filter(e => e && e !== 'keine')
      });
    })
  );
  const pos = n => h.nrn.indexOf(n);
  for (const x of haeuser.values()) x.nrn.sort((a, b) => pos(a) - pos(b));
  fehlt.sort((a, b) => pos(a) - pos(b));
  return { haeuser: [...haeuser.values()].sort((a, b) => pos(a.nrn[0]) - pos(b.nrn[0])), fehlt };
}
// Alle Adressen eines Plans zusammen, auch wenn er an mehreren Strassen liegt
export async function gwrPlan(p) {
  const l = adressen(p);
  if (l.length === 1) return gwrHaeuser(l[0], p.ort);
  const alle = await Promise.all(
      l.map(a =>
        gwrHaeuser(a, p.ort).then(g => ({ ...g, fehlt: g.fehlt.map(n => a.replace(/\s*\d.*$/, '') + ' ' + n) }))
      )
    ),
    h = new Map();
  for (const g of alle) for (const x of g.haeuser) if (!h.has(x.egid)) h.set(x.egid, { ...x, mehrere: true });
  return { haeuser: [...h.values()], fehlt: alle.flatMap(g => g.fehlt) };
}
function gwrWerte(haeuser) {
  const einzeln = haeuser.some(x => x.mehrere) ? 0 : 4; // Nummern allein sind bei mehreren Strassen nicht eindeutig
  const eins = a => [...new Set(a.filter(Boolean))],
    nr = x => x.nrn.join('+'),
    mit = k => haeuser.filter(x => x[k] > 0);
  // gleiche Werte einmal, bis vier Häuser einzeln, sonst als Bereich
  const zahl = k => {
    const l = mit(k),
      v = eins(l.map(x => x[k]));
    if (!v.length) return '';
    if (v.length === 1 && l.length === haeuser.length) return String(v[0]);
    if (l.length <= einzeln) return l.map(x => `Nr. ${nr(x)}: ${x[k]}`).join(', ');
    return v.length === 1 ? String(v[0]) : `${Math.min(...v)} bis ${Math.max(...v)}`;
  };
  const w = mit('wohnungen'),
    summe = w.reduce((s, x) => s + x.wohnungen, 0),
    b = eins(haeuser.map(x => x.baujahr));
  return {
    nutzung: eins(haeuser.map(x => GWR_KLASSE[x.klasse])).join(', '),
    geschosse: zahl('geschosse'),
    wohnungen: !summe
      ? ''
      : w.length === 1
        ? String(summe)
        : `${summe} (${w.length <= einzeln ? w.map(x => `Nr. ${nr(x)}: ${x.wohnungen}`).join(', ') : `in ${w.length} Häusern`})`,
    baujahr: !b.length ? '' : b.length === 1 ? String(b[0]) : `${Math.min(...b)} bis ${Math.max(...b)}`,
    heizung: eins(haeuser.flatMap(x => x.energie)).join(', ')
  };
}
// Füllt leere Felder und solche, die noch den letzten GWR-Wert tragen. Eigene Eingaben bleiben stehen und werden gemeldet.
// Name aus der Nutzung im Gebäuderegister, solange niemand einen eigenen eingetragen hat
export const nutzungName = p => (p.gwr?.werte?.nutzung || '').split(',')[0].trim();
export function gwrEintragen(p, g) {
  const neu = gwrWerte(g.haeuser),
    alt = p.gwr?.werte || {},
    behalten = [];
  let n = 0;
  for (const k in GWR_FELDER) {
    if (!neu[k]) {
      if (p[k] && p[k] === alt[k]) {
        p[k] = '';
        n++;
      }
      continue;
    }
    if (!p[k] || p[k] === alt[k]) {
      if (p[k] !== neu[k]) n++;
      p[k] = neu[k];
    } else if (p[k] !== neu[k]) behalten.push(`${GWR_FELDER[k]} (GWR: ${neu[k]})`);
  }
  const autoName = !p.name.trim() || p.name === nutzungName(p);
  p.gwr = { stand: heute(), egid: g.haeuser.map(x => x.egid), werte: neu, fehlt: g.fehlt };
  if (autoName && nutzungName(p) && p.name !== nutzungName(p)) {
    p.name = nutzungName(p);
    n++;
  }
  return { n, behalten };
}
export const gwrGasHinweis = p => /\bGas\b/.test(p.gwr?.werte?.heizung || '') && p.erdgas === 'Nein';

/* ---------- Photovoltaik aus dem Verzeichnis der Stromproduktion des Bundes (BFE) ----------
   Kleine Anlagen fehlen dort oft. Ein fehlender Eintrag heisst darum nie «keine PV-Anlage». */
export async function pvHolen(egids) {
  const l = [];
  await Promise.all(
    [...new Set(egids)]
      .filter(Boolean)
      .slice(0, 12)
      .map(async id => {
        const r = await gwrJson(
          'api/MapServer/find?' +
            new URLSearchParams({
              layer: 'ch.bfe.elektrizitaetsproduktionsanlagen',
              searchField: 'egid',
              searchText: id,
              contains: 'false',
              returnGeometry: 'false',
              lang: 'de'
            })
        );
        for (const { attributes: a } of r.results || [])
          if (/photovoltaik/i.test(a.sub_category_de || ''))
            l.push({ kw: parseFloat(a.total_power) || 0, seit: (a.beginning_of_operation || '').slice(-4) });
      })
  );
  return l.length
    ? {
        stand: heute(),
        kw: Math.round(l.reduce((s, a) => s + a.kw, 0) * 10) / 10,
        anzahl: l.length,
        seit:
          l
            .map(a => a.seit)
            .filter(Boolean)
            .sort()[0] || ''
      }
    : null;
}
const pvText = a =>
  `${a.anzahl > 1 ? a.anzahl + ' Photovoltaik-Anlagen' : 'Photovoltaik-Anlage'}${a.kw ? ` mit ${a.kw} kW` : ''}${a.seit ? `, seit ${a.seit}` : ''}`;
export const pvBlatt = p => (p.pv === 'Ja' && p.pvBund?.kw ? `Ja, ${Math.round(p.pvBund.kw) || p.pvBund.kw} kW` : p.pv);
export function pvZeigen() {
  const a = zustand.doc.pvBund;
  $('pv-bund').hidden = !a;
  if (!a) return;
  $('pv-bund').replaceChildren(
    el('span', {}, `Laut Bund: ${pvText(a)}.`),
    ...(zustand.doc.pv === 'Ja'
      ? []
      : [
          el(
            'button',
            {
              type: 'button',
              onclick() {
                const f = $('form').elements.pv;
                f.value = zustand.doc.pv = 'Ja';
                segZeigen();
                pvZeigen();
                titel();
                dirty();
              }
            },
            'PV auf «Ja» setzen'
          )
        ])
  );
}
