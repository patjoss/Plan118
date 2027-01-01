import { $, datumCH, el, lauf, melde, zeilen } from './grund.js';
import { gwrPlan, pvHolen, pvZeigen } from './gwr.js';
import { GWR_FELDER, gwrEintragen, gwrGasHinweis } from './gwrvergleich.js';
import { nummerVorschlagen } from './nummern.js';
import { dirty, internGeaendert, titel } from './plan.js';
import { adressen } from './planliste.js';
import { falte } from './plansuche.js';
import { selbst } from './speichern.js';
import { kartePosition, symZeigen } from './zeichenflaeche/karte.js';
import { merke } from './zeichenflaeche/verlauf.js';
import { zustand } from './zustand.js';

let suchTimer,
  suchNr = 0;
const labelText = l => new DOMParser().parseFromString(l, 'text/html').body.textContent;
async function adressenHolen(text, limit) {
  const r = await fetch(
    'https://api3.geo.admin.ch/rest/services/api/SearchServer?' +
      new URLSearchParams({ searchText: text, type: 'locations', origins: 'address', limit, sr: '4326' })
  );
  if (!r.ok) throw new Error('Die Adresssuche von swisstopo antwortet nicht.');
  return (await r.json()).results.map(({ attrs: a }) => ({ ...a, text: labelText(a.label) }));
}
// Pro Ortschaft aus den Einstellungen eine Abfrage. Ohne Ortschaften wird die ganze Schweiz durchsucht.
async function adressenSuchen(q) {
  if (!zustand.einst.orte.length) return adressenHolen(q, 8);
  const klein = q.toLowerCase(),
    genannt = zustand.einst.orte.filter(o =>
      o
        .toLowerCase()
        .split(/\s+/)
        .some(w => w.length > 3 && klein.split(/[\s,]+/).includes(w))
    );
  const orte = genannt.length ? genannt : zustand.einst.orte,
    je = Math.max(3, Math.ceil(8 / orte.length));
  const listen = await Promise.all(
    orte.map(async o =>
      (await adressenHolen(q + ' ' + o, 20)).filter(a => a.text.toLowerCase().includes(o.toLowerCase())).slice(0, je)
    )
  );
  return [...new Map(listen.flat().map(a => [a.text, a])).values()];
}
// Vorschläge unter einem Suchfeld. nehmen(a) bekommt die gewählte Adresse.
export function adressVorschlaege(eingabe, box, nehmen) {
  clearTimeout(suchTimer);
  const q = eingabe.value.trim(),
    n = ++suchNr;
  if (q.length < 3) {
    box.replaceChildren();
    return;
  }
  suchTimer = setTimeout(
    lauf(async () => {
      const t = await adressenSuchen(q);
      if (n !== suchNr) return;
      box.replaceChildren(
        ...(t.length
          ? t.map(a =>
              el(
                'button',
                {
                  type: 'button',
                  onclick() {
                    nehmen(a);
                  }
                },
                a.text
              )
            )
          : [
              el(
                'span',
                { className: 'lab' },
                'Keine Adresse gefunden' +
                  (zustand.einst.orte.length ? ' in ' + zustand.einst.orte.join(', ') : '') +
                  '.'
              )
            ])
      );
    }),
    300
  );
}
export const adressSuche = () => adressVorschlaege($('adresse'), $('treffer'), adresseNehmen);
const adressTeile = a => {
  const m = new DOMParser().parseFromString(a.label, 'text/html'),
    ort = m.querySelector('b')?.textContent.trim() || '';
  return { ort, str: m.body.textContent.replace(ort, '').trim() };
};
// Eine weitere Adresse kommt als eigene Zeile dazu. Die Ortschaft steht nur dabei, wenn sie anders ist.
export function weitereNehmen(a) {
  const { ort, str } = adressTeile(a),
    f = $('form').elements.weitereAdressen,
    neu = ort && zustand.doc.ort && ort !== zustand.doc.ort ? `${str}, ${ort}` : str;
  $('treffer2').replaceChildren();
  $('adresse2').value = '';
  $('adresse2').focus();
  if (adressen(zustand.doc).some(z => falte(z) === falte(neu))) return melde(`${neu} ist schon eingetragen.`);
  f.value = [...zeilen(f.value), neu].join('\n');
  f.rows = Math.max(1, zeilen(f.value).length);
  f.dispatchEvent(new Event('input', { bubbles: true }));
}
function adresseNehmen(a) {
  const { ort, str } = adressTeile(a),
    f = $('form').elements;
  f.strasse.value = zustand.doc.strasse = str;
  f.ort.value = zustand.doc.ort = ort;
  if (zustand.istNeu && /^\d{4}/.test(ort) && (!f.nr.value.trim() || zustand.nrAuto))
    lauf(async () => {
      await selbst.ruhe();
      if (zustand.istNeu) await nummerVorschlagen(ort.slice(0, 4));
    })();
  $('treffer').replaceChildren();
  merke();
  zustand.doc.karte.symbole = zustand.doc.karte.symbole.filter(s => s.typ !== 'objekt');
  zustand.doc.karte.gebaeude = [];
  zustand.doc.karte.gewaesser = [];
  zustand.doc.karte.symbole.unshift({ typ: 'objekt', lon: a.lon, lat: a.lat, rot: 0 });
  symZeigen();
  kartePosition({ lon: a.lon, lat: a.lat, zoom: 17.8 });
  titel();
  dirty();
  lauf(() => gwrHolen(true))();
}
export function gwrZeigen() {
  const g = zustand.doc.gwr;
  $('gwr-stand').textContent =
    (g
      ? `Gebäuderegister vom ${datumCH(g.stand)}.` +
        (g.fehlt?.length ? ` Nicht gefunden: Nr. ${g.fehlt.join(', ')}.` : '')
      : '') +
    (gwrGasHinweis(zustand.doc)
      ? ' Achtung: Laut Gebäuderegister wird mit Gas geheizt, bei Erdgas steht aber «Nein».'
      : '');
}
// Vor dem Veröffentlichen kurz auf laufende Abfragen warten. Sonst ändern sie den Plan gleich danach, und er gilt als überarbeitet.
const laufende = new Set();
const merkeLauf = p => {
  laufende.add(p);
  p.finally(() => laufende.delete(p)).catch(() => {});
  return p;
};
export async function abfragenFertig() {
  const frist = new Promise(f => setTimeout(f, 8000, 'zu lange'));
  while (laufende.size) if ((await Promise.race([Promise.allSettled([...laufende]), frist])) === 'zu lange') return;
}
export const gwrHolen = still => merkeLauf(gwrAbfragen(still));
async function gwrAbfragen(still) {
  const p = zustand.doc;
  $('b-gwr').disabled = true;
  try {
    const g = await gwrPlan(p);
    if (zustand.doc !== p) return;
    if (!g.haeuser.length) throw new Error('Diese Adresse steht nicht im Gebäuderegister.');
    const { n, behalten } = gwrEintragen(p, g);
    for (const k in GWR_FELDER) $('form').elements[k].value = p[k] ?? '';
    $('form').elements.name.value = p.name;
    titel();
    gwrZeigen();
    dirty();
    const pvVorschlag = async () => {
      const a = await pvHolen(p.gwr.egid).catch(e => {
        console.warn(e);
        return undefined;
      });
      if (a === undefined || zustand.doc !== p || JSON.stringify(a) === JSON.stringify(p.pvBund || null)) return;
      if (a) p.pvBund = a;
      else delete p.pvBund;
      pvZeigen();
      if (p.pv === 'Ja') dirty();
      else internGeaendert(); // steht nicht auf dem Blatt
    };
    merkeLauf(pvVorschlag()).catch(console.warn);
    melde(
      behalten.length
        ? 'Deine Einträge bleiben, das Gebäuderegister sagt etwas anderes: ' + behalten.join(', ') + '.'
        : n
          ? 'Angaben aus dem Gebäuderegister übernommen.'
          : 'Das Gebäuderegister hat nichts Neues.'
    );
  } catch (e) {
    if (!still) throw e;
    console.warn(e);
    if (zustand.doc === p) melde('Adresse übernommen, aber ohne Gebäuderegister: ' + e.message);
  } finally {
    $('b-gwr').disabled = false;
  }
}

// Nach dem Import: dieselbe Adresse suchen, als hätte jemand sie gewählt. false, wenn es sie so nicht gibt.
export async function adresseSetzen(strasse, ort) {
  const p = zustand.doc,
    erste = `${strasse.replace(/(\d+\s*[a-z]?)\s*[,+/&].*$/i, '$1')} ${ort}`,
    a = (await adressenHolen(erste, 10)).find(x => falte(x.text) === falte(erste));
  if (!a || zustand.doc !== p) return false;
  adresseNehmen(a);
  // «Schulstrasse 13 + 15» bleibt, wie es im Dokument steht
  $('form').elements.strasse.value = p.strasse = strasse;
  return true;
}
