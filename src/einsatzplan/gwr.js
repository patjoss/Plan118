/* ---------- Gebäude- und Wohnungsregister (GWR) des Bundes ---------- */
import { falte } from '../gemeinsam/suchtext.js';
import { segZeigen } from './bausteine.js';
import { $, el, heute } from './grund.js';
import { dirty, titel } from './plan.js';
import { adressen } from './planliste.js';
import { GWR_ENERGIE, pvText } from './gwrvergleich.js';
import { zustand } from './zustand.js';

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
// «Dorfstr.» meint «Dorfstrasse», «Schulstrasse» aber nicht «Pflanzschulstrasse». Die Adresssuche liefert beides.
const gleicheStrasse = (a, b) => {
  const kurz = t => falte(t).replace(/[^a-z0-9]/g, '');
  return !!kurz(a) && kurz(b).startsWith(kurz(a));
};
// Auf Dauer höchstens rund acht Abfragen pro Sekunde, damit der Abgleich vieler Pläne den Dienst des Bundes nicht überlastet.
// Die ersten gehen sofort weg: Ein einzelner Plan wartet nie.
const ABSTAND = 120,
  SOFORT = 20;
let naechste = 0;
async function gwrJson(u, versuch = 1) {
  naechste = Math.max(naechste, Date.now() - SOFORT * ABSTAND) + ABSTAND;
  const warten = naechste - Date.now();
  if (warten > 0) await new Promise(f => setTimeout(f, warten));
  const r = await fetch('https://api3.geo.admin.ch/rest/services/' + u);
  if ((r.status === 429 || r.status >= 500) && versuch < 3) {
    await new Promise(f => setTimeout(f, versuch * 2000));
    return gwrJson(u, versuch + 1);
  }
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
        .find(
          a =>
            new RegExp(`\\s${nr} <b>${plz}|\\s${nr} ${plz}`, 'i').test(a.label) &&
            gleicheStrasse(h.strasse, a.label.replace(/\s\S+ (<b>)?\d{4} .*$/, ''))
        );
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
        kanton: g.gdekt,
        ort: g.gkode && g.gkodn ? [+g.gkode, +g.gkodn] : null,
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
