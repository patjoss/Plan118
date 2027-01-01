/* ---------- Abfragen für den Datenabgleich: offene Geodaten des Kantons Zürich, Hydranten und Leitungen der eigenen Dienste ---------- */
import { leitungKarte, hatBaustein } from './bausteine.js';
import { hydrantDistanz } from './blatt.js';
import { datumCH, heute } from './grund.js';
import { KARTE_PT, KARTE_PX } from './grundkarten.js';
import { dienstPunkte, quelleSpeichern, quelleVerwerfen, zusammen } from './hydranten.js';
import { lies } from './planliste.js';
import {
  hydrantenText,
  hydrantenVergleichen,
  kennzeichen,
  leitungenText,
  leitungenVergleichen,
  umgebungVergleichen
} from './umgebung.js';
import { BW, grenzen } from './zeichenflaeche/ansicht.js';
import { zustand } from './zustand.js';
import { fliesstiefen } from '../hochwasser/quellen.js';
import { ebNeu } from '../teile/ebenen/bild.js';
import { EB } from '../teile/ebenen/anschluss.js';
import { ebGeoLesen } from '../teile/ebenen/dateien.js';
import { ebAktiv, ebDatei, ebenen, ebenenSpeichern } from '../teile/ebenen/grund.js';
import { ebWfsHolen } from '../teile/ebenen/wfs.js';
import { epNr } from '../teile/organisation.js';
import { EINZEL, avHole } from '../teile/vermessung.js';

/* ---------- Umgebung ---------- */
const ebene = (name, art) => g => avHole(name, g, art, AbortSignal.timeout(60_000)),
  DIENSTE = {
    'u-tief': ebene(EINZEL, 'unterirdisches Gebäude'),
    'u-hoch': ebene('ms:ogd-0044_giszhpub_wb_hw_ik100_f'),
    'u-regen': fliesstiefen,
    'u-gas': ebene('ms:ogd-0410_arv_basis_avzh_rohrleitungen_l'),
    'u-strom': ebene('ms:ogd-3669_giszhpub_en_stromleitungen_l'),
    'u-denkmal': ebene('ms:ogd-0368_giszhpub_arv_kaz_denkmalschutzobjekte_p'),
    'u-altlast': ebene('ms:ogd-0205_awel_aw_al_kbs_f')
  };
// Die Pläne einer Gemeinde liegen nahe beieinander. Geholt wird darum kilometerweise und jede Kachel nur einmal.
const KACHEL = 1000,
  RAND = 60;
export function umgebungHolen(themen) {
  const lager = new Map(),
    kaputt = new Set();
  const kachel = (k, x, y) => {
    const id = [k, x, y].join();
    if (!lager.has(id))
      lager.set(
        id,
        DIENSTE[k]([x * KACHEL - RAND, y * KACHEL - RAND, (x + 1) * KACHEL + RAND, (y + 1) * KACHEL + RAND]).catch(
          e => {
            console.warn(k, e);
            kaputt.add(k);
            return [];
          }
        )
      );
    return lager.get(id);
  };
  return {
    kaputt,
    async zeilen(p, haeuser) {
      const l = haeuser.filter(x => x.kanton === 'ZH' && x.ort);
      if (!l.length) return [];
      const orte = l.map(x => x.ort),
        wo = [...new Set(orte.map(([x, y]) => `${Math.floor(x / KACHEL)},${Math.floor(y / KACHEL)}`))].map(t =>
          t.split(',').map(Number)
        ),
        funde = {};
      await Promise.all(
        themen
          .filter(k => DIENSTE[k])
          .map(async k => {
            funde[k] = (await Promise.all(wo.map(([x, y]) => kachel(k, x, y)))).flat();
          })
      );
      return umgebungVergleichen(
        p,
        orte,
        l.map(x => x.egid),
        funde
      );
    }
  };
}

/* ---------- Hydranten und Leitungen ---------- */
// Karten eines Plans als [Karte, Höhe in Pixeln]. Die Seiten zum Leitungskataster haben einen eigenen Ausschnitt.
const SEITE = (KARTE_PX * 600) / KARTE_PT,
  karten = p => [
    ...(p.karte ? [[p.karte, Math.max(zustand.BH, SEITE)]] : []),
    ...['wasser', 'abwasser']
      .filter(a => p.karte && p.leitungen?.[a]?.ebenen && hatBaustein(p, 'leit' + a))
      .map(a => [leitungKarte(p, a), SEITE])
  ];
function plaeneText(l) {
  if (!l.length) return 'Betrifft keinen Einsatzplan.';
  return `Betrifft ${l.length === 1 ? '1 Plan' : `${l.length} Pläne`}: ${l
    .slice(0, 5)
    .map(p => `${epNr(p.nr)} ${p.name}`)
    .join(', ')}${l.length > 5 ? ' und weitere' : ''}.`;
}
// Fehlt plötzlich viel, hat der Dienst vielleicht nur einen Teil geliefert
const verdacht = (weg, alt) => weg > 5 && weg > alt / 4;
const zeile = (o, betroffen, zuViel) => ({
  art: 'grundlage',
  vorschlag: !zuViel,
  info:
    (zuViel ? 'Achtung, es fehlt viel. Vielleicht hat der Dienst nur einen Teil geliefert. ' : '') +
    plaeneText(betroffen),
  ...o
});
const hyd = l => (l.length === 1 ? '1 Hydrant' : `${l.length} Hydranten`),
  obj = l => (l.length === 1 ? '1 Objekt' : `${l.length} Objekte`);
const ausDatei = 'kommt aus einer Datei und lässt sich nur in den Einstellungen erneuern';

function hydrantenAufgaben() {
  return zustand.hydrQuellen.map(q => ({
    titel: `Hydranten ${q.name}`,
    async holen() {
      const d = zustand.einst.dienste.find(d => d.id === q.id);
      if (q.art !== 'wfs' || !d?.url || !d.layer) throw new Error(ausDatei);
      const neu = await dienstPunkte(structuredClone(d)),
        r = hydrantenVergleichen(q.punkte, neu),
        text = hydrantenText(r);
      if (!text) return null;
      const orte = [...r.neu, ...r.weg, ...r.versetzt.flat(), ...r.nummer.flat()],
        vorher = zustand.hydranten,
        nachher = zusammen(zustand.hydrQuellen.map(x => (x === q ? { ...q, punkte: neu } : x))).punkte,
        betroffen = zustand.plaene.filter(
          p =>
            karten(p).some(([k, h]) => k.hydranten && orte.some(o => grenzen(k, BW, h).contains([o[0], o[1]]))) ||
            (p.karte && JSON.stringify(hydrantDistanz(p, vorher)) !== JSON.stringify(hydrantDistanz(p, nachher)))
        ),
        merken = kennzeichen(r);
      return {
        zeile: zeile(
          {
            k: 'hydranten',
            name: 'Hydranten',
            ist: `${hyd(q.punkte)}, Stand ${datumCH(q.stand)}`,
            soll: `${hyd(neu)}: ${text}`,
            verworfen: q.verworfen === merken
          },
          betroffen,
          verdacht(r.weg.length, q.punkte.length)
        ),
        betroffen,
        async ja() {
          zustand.dienste = structuredClone(zustand.einst.dienste);
          await quelleSpeichern(
            zustand.dienste.find(x => x.id === q.id),
            'wfs',
            q.name,
            neu
          );
        },
        nein: () => quelleVerwerfen(q.id, merken)
      };
    }
  }));
}
function leitungsAufgaben() {
  // Karten, die auf den Seiten zum Leitungskataster stehen, auch wenn sie sich nicht vergleichen lassen
  const genutzt = new Set(
    zustand.plaene.flatMap(p =>
      ['wasser', 'abwasser'].filter(a => hatBaustein(p, 'leit' + a)).flatMap(a => p.leitungen?.[a]?.ebenen || [])
    )
  );
  const inGebrauch = new Set(ebAktiv([...genutzt]).map(e => e.id));
  return ebenen
    .filter(e => !e.aus && e.art !== 'av' && (e.art === 'wfs' || inGebrauch.has(e.id)))
    .map(e => ({
      titel: e.name + (e.gilt ? ` (${e.gilt})` : ''),
      async holen(signal) {
        if (e.art === 'wms' || e.art === 'wmts')
          throw new Error('kommt als fertiges Bild, immer aktuell, aber ohne vergleichbare Angaben');
        if (e.art !== 'wfs' || e.datei) throw new Error(ausDatei);
        const alt = await lies(zustand.wurzel, ebDatei(e));
        if (!alt) throw new Error('noch nie geholt, bitte in den Einstellungen holen');
        const neu = await ebWfsHolen(e, undefined, signal),
          a = ebGeoLesen(alt),
          n = ebGeoLesen(neu),
          r = leitungenVergleichen(a, n),
          text = leitungenText(r);
        if (!text) return null;
        const kopf = e.zu || e.id,
          wo = [...r.neu, ...r.weg, ...r.angaben].map(o => o.b),
          trifft = (k, h) => {
            const g = grenzen(k, BW, h),
              ecken = [
                [g.getWest(), g.getSouth()],
                [g.getEast(), g.getNorth()]
              ].map(c => proj4('EPSG:4326', 'EPSG:2056', c));
            return wo.some(
              b => b[2] >= ecken[0][0] && b[0] <= ecken[1][0] && b[3] >= ecken[0][1] && b[1] <= ecken[1][1]
            );
          },
          betroffen = zustand.plaene.filter(p => karten(p).some(([k, h]) => k.ebenen?.includes(kopf) && trifft(k, h))),
          merken = kennzeichen(r);
        return {
          zeile: zeile(
            {
              k: 'leitungen',
              name: 'Leitungen',
              ist: `${obj(a)}${e.stand ? `, Stand ${datumCH(e.stand)}` : ''}`,
              soll: `${obj(n)}: ${text}`,
              verworfen: e.verworfen === merken
            },
            betroffen,
            verdacht(r.weg.length, a.length)
          ),
          betroffen,
          async ja() {
            await EB.schreibe(ebDatei(e), neu);
            await ebenenSpeichern(l => {
              const o = l.find(o => o.id === e.id);
              if (!o) return;
              o.stand = heute();
              delete o.verworfen;
            });
            ebNeu();
          },
          nein: () =>
            ebenenSpeichern(l => {
              const o = l.find(o => o.id === e.id);
              if (o) o.verworfen = merken;
            })
        };
      }
    }));
}
export const grundlagenAufgaben = themen => [
  ...(themen.includes('hydranten') ? hydrantenAufgaben() : []),
  ...(themen.includes('leitungen') ? leitungsAufgaben() : [])
];
