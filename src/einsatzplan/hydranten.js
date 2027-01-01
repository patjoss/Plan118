/* ---------- Hydranten ---------- */
import { $, datumCH, el, frage, heute, lauf, melde } from './grund.js';
import { dateiWaehlen, hydAbfrage, hydDatei, hydPunkte, punkteAus, rohDaten, spaltenAus } from './hydrantendateien.js';
import { einstellungenAendern, schreibe } from './planliste.js';
import { hydZeigen } from './zeichenflaeche/karte.js';
import { zustand } from './zustand.js';
import { Ablage } from '../gemeinsam/ablage.js';
import { anmeldeKopf, offenHinweis } from '../teile/anmeldung.js';
import { geteilt } from '../teile/zustand.js';

// Jeder Dienst liefert eine Quelle in hydranten.json. Der Zugang steht in einstellungen.json, damit ihn alle nutzen können, oder auf Wunsch nur verschlüsselt auf dem Gerät.
export function quellenLesen(text) {
  zustand.hydrQuellen = text ? JSON.parse(text).quellen || [] : [];
  hydrantenBauen();
}
function hydrantenBauen() {
  const { punkte, herkunft } = zusammen(zustand.hydrQuellen);
  zustand.hydranten = punkte;
  zustand.hydrHerkunft = herkunft;
}
// derselbe Hydrant aus zwei Quellen erscheint einmal, der WFS geht vor
export function zusammen(quellen) {
  const punkte = [],
    herkunft = new Map();
  for (const q of [...quellen].sort((a, b) => (a.art !== 'wfs') - (b.art !== 'wfs'))) {
    const bisher = punkte.slice();
    for (const p of q.punkte)
      if (!bisher.some(h => Math.hypot((h[0] - p[0]) * 75300, (h[1] - p[1]) * 111195) < 8)) {
        punkte.push(p);
        herkunft.set(p, q);
      }
  }
  return { punkte, herkunft };
}
export const quelleText = q =>
  (q.art === 'wfs' ? `vom WFS ${q.name}` : `aus Datei ${q.name}`) + ` (${datumCH(q.stand)})`;
export function hydrImBild(b) {
  const da = new Set(zustand.hydranten.filter(p => b.contains(p)).map(p => zustand.hydrHerkunft.get(p)));
  return [...da].map(q => `${q.art === 'wfs' ? 'WFS ' + q.name : q.name} ${datumCH(q.stand)}`).join(', ');
}
export async function quelleSpeichern(d, art, name, punkte) {
  if (!punkte.length) throw new Error('In der Datei wurden keine Hydranten gefunden.');
  zustand.hydrQuellen = zustand.hydrQuellen.filter(q => q.id !== d.id);
  zustand.hydrQuellen.push({ id: d.id, art, name, stand: heute(), nrGesucht: true, punkte });
  await quellenSchreiben();
  await diensteSpeichern();
  dienstText(d);
}
// Merkt sich beim Datenabgleich Verworfenes. Die Hydranten bleiben, wie sie sind.
export async function quelleVerwerfen(id, kennzeichen) {
  zustand.hydrQuellen.find(q => q.id === id).verworfen = kennzeichen;
  await quellenSchreiben();
}
async function quellenSchreiben() {
  hydrantenBauen();
  await schreibe(zustand.wurzel, 'hydranten.json', JSON.stringify({ quellen: zustand.hydrQuellen }));
  if (zustand.doc) hydZeigen();
  parent.Huelle?.grundlagenGeaendert('einsatzplan');
}
const dienstFelder = new Map();
export async function diensteSpeichern() {
  for (const d of zustand.dienste)
    await Ablage.auftrag('geheimSetzen', d.id, d.nurGeraet && d.user ? { user: d.user, pass: d.pass || '' } : null);
  zustand.einst.dienste = structuredClone(zustand.dienste);
  const datei = zustand.einst.dienste.map(d => {
    const { user, pass, ...rest } = d;
    return d.nurGeraet ? rest : d;
  });
  await einstellungenAendern(zustand.wurzel, e => {
    e.dienste = datei;
  });
  geteilt.ebDienste = zustand.einst.dienste.filter(d => d.url);
}
function wfsUrl(d, par) {
  let u;
  try {
    u = new URL(d.url.trim());
  } catch {
    throw new Error(`Bitte bei «${d.name || 'Hydranten'}» eine gültige WFS-Adresse eintragen.`);
  }
  for (const k of [...u.searchParams.keys()])
    if (
      ['service', 'request', 'version', 'typename', 'typenames', 'outputformat', 'bbox', 'srsname'].includes(
        k.toLowerCase()
      )
    )
      u.searchParams.delete(k);
  for (const [k, v] of Object.entries({ SERVICE: 'WFS', VERSION: '2.0.0', ...par })) u.searchParams.set(k, v);
  return u;
}
async function wfsHole(d, par) {
  let r;
  const url = wfsUrl(d, par),
    kopf = anmeldeKopf(d);
  try {
    r = await fetch(url, { headers: kopf, credentials: 'omit' });
  } catch (e) {
    if (e instanceof TypeError)
      throw new Error(
        'Der WFS lässt den direkten Zugriff nicht zu oder ist nicht erreichbar. Bitte den Weg «Über den Browser holen» verwenden.',
        { cause: e }
      );
    throw e;
  }
  if (r.status === 401 || r.status === 403)
    throw new Error('Der WFS lehnt die Anmeldung ab. Bitte Benutzer und Passwort prüfen.');
  if (!r.ok) throw new Error(`Der WFS antwortet mit Fehler ${r.status}.`);
  return r.text();
}
export function layerAus(d, text) {
  const x = new DOMParser().parseFromString(text, 'text/xml');
  const t = [...x.getElementsByTagNameNS('*', 'FeatureType')]
    .map(f => f.getElementsByTagNameNS('*', 'Name')[0]?.textContent)
    .filter(Boolean);
  if (!t.length) throw new Error('Im WFS wurden keine Ebenen gefunden.');
  layerAuswahl(d, t, t.includes(d.layer) ? d.layer : t.find(n => /hydrant/i.test(n)));
  melde(`${t.length} Ebenen gefunden. Bitte die Hydranten-Ebene wählen.`);
}
function layerAuswahl(d, t, wahl) {
  const s = dienstFelder.get(d).layer;
  s.replaceChildren(
    ...(wahl ? [] : [el('option', { value: '' }, t.length ? 'Ebene wählen' : 'zuerst Ebenen laden')]),
    ...t.map(n => el('option', { value: n }, n))
  );
  s.value = d.layer = wahl || '';
}
function dienstText(d) {
  const f = dienstFelder.get(d),
    q = zustand.hydrQuellen.find(q => q.id === d.id);
  if (!f) return;
  const mit = q ? q.punkte.filter(p => p[2]).length : 0;
  f.stand.textContent = q
    ? `${q.punkte.length} Hydranten ${quelleText(q)}, ${mit === q.punkte.length ? 'alle' : mit || 'keiner'} mit Nummer.` +
      (mit || q.nrGesucht
        ? ''
        : ` Bitte ${q.art === 'wfs' ? 'neu holen' : 'die Datei neu hochladen'}, dann kommen die Nummern dazu.`)
    : 'Noch keine Hydranten geholt.';
  const r = rohDaten.get(d.id);
  f.nrZeile.hidden = !r;
  if (r) {
    const bsp = k =>
      String(r.roh.find(x => String(x[2]?.[k] ?? '').trim())[2][k])
        .trim()
        .slice(0, 20);
    f.nr.replaceChildren(
      el('option', { value: '' }, 'keine Nummer'),
      ...spaltenAus(r.roh).map(k => el('option', { value: k }, `${k} (z. B. ${bsp(k)})`))
    );
    f.nr.value = r.sp;
  }
}
async function nrSpalteWaehlen(d, k) {
  d.nrSpalte = k;
  const q = zustand.hydrQuellen.find(q => q.id === d.id);
  q.punkte = hydPunkte(rohDaten.get(d.id).roh, d);
  await quellenSchreiben();
  await diensteSpeichern();
  dienstText(d);
}
// Quellen aus der Zeit vor den Nummern: Der WFS wird beim Öffnen einmal neu geholt, bei Dateien geht das nur von Hand.
export async function nummernNachholen() {
  const alt = zustand.hydrQuellen.filter(q => !q.nrGesucht && !q.punkte.some(p => p[2]));
  if (!alt.length) return;
  zustand.dienste = structuredClone(zustand.einst.dienste);
  const offen = [];
  let neu = 0;
  for (const q of alt) {
    const d = zustand.dienste.find(d => d.id === q.id);
    try {
      if (q.art !== 'wfs' || !d?.url || !d.layer) throw 0;
      await dienstHolen(d);
      if (zustand.hydrQuellen.find(x => x.id === q.id).punkte.some(p => p[2])) neu++;
      else
        offen.push(`${d.name}: Der WFS liefert keine erkennbare Nummer. Bitte in den Einstellungen die Spalte wählen.`);
    } catch (e) {
      if (e) console.warn(e);
      offen.push(
        q.art === 'wfs'
          ? `${q.name}: Bitte in den Einstellungen neu holen.`
          : `${d?.name || q.name}: Bitte in den Einstellungen die Datei neu hochladen.`
      );
    }
  }
  if (offen.length) melde('Hydranten ohne Nummer. ' + offen.join(' '), true);
  else if (neu) melde('Die Hydrantennummern sind jetzt geladen.');
}
export function diensteZeigen() {
  dienstFelder.clear();
  $('e-dienste').replaceChildren(
    ...zustand.dienste.map(d => {
      const f = {},
        feld = (k, attr = {}) =>
          (f[k] = el('input', {
            value: d[k] || '',
            autocomplete: 'off',
            ...attr,
            oninput() {
              d[k] = this.value;
            }
          }));
      f.layer = el('select', {
        onchange() {
          d.layer = this.value;
        }
      });
      f.layer.setAttribute('aria-label', 'Ebene');
      f.nr = el('select', { onchange: lauf(() => nrSpalteWaehlen(d, f.nr.value)) });
      f.nrZeile = el('label', { hidden: true }, 'Feld mit der Hydrantennummer', f.nr);
      f.stand = el('p', { className: 'klein' });
      dienstFelder.set(d, f);
      const pass = feld('pass', { type: 'password', autocomplete: 'new-password' }),
        knopf = (t, g) => el('button', { type: 'button', onclick: lauf(g) }, t);
      const box = el(
        'fieldset',
        { className: 'dienst' },
        el('legend', {}, 'Hydranten'),
        el('label', {}, 'Ortschaft oder Name', feld('name')),
        el('label', {}, 'WFS-Adresse', feld('url', { placeholder: 'https://…' })),
        el('div', { className: 'zwei' }, el('label', {}, 'Benutzer', feld('user')), el('label', {}, 'Passwort', pass)),
        el(
          'label',
          { className: 'ck' },
          el('input', {
            type: 'checkbox',
            checked: !!d.nurGeraet,
            onchange() {
              d.nurGeraet = this.checked;
            }
          }),
          'Benutzer und Passwort nur auf diesem Computer speichern'
        ),
        el(
          'div',
          { className: 'zeile' },
          knopf('Ebenen laden', async () => layerAus(d, await wfsHole(d, { REQUEST: 'GetCapabilities' }))),
          f.layer
        ),
        el(
          'div',
          { className: 'zeile' },
          knopf('Hydranten holen', async () => melde(`${await dienstHolen(d)} Hydranten geholt.${offenHinweis(d)}`)),
          knopf('Über den Browser holen', () => {
            window.open(wfsUrl(d, d.layer ? hydAbfrage(d) : { REQUEST: 'GetCapabilities' }), '_blank', 'noopener');
          }),
          knopf('Datei hochladen oder erneuern', () =>
            dateiWaehlen('.gpkg,.geojson,.json,.gml,.xml', datei => hydDatei(d, datei))
          ),
          knopf('Entfernen', () => dienstWeg(d))
        ),
        f.nrZeile,
        f.stand
      );
      layerAuswahl(d, d.layer ? [d.layer] : [], d.layer);
      dienstText(d);
      return box;
    })
  );
  $('b-allehyd').hidden = zustand.dienste.length < 2;
}
async function dienstWeg(d) {
  if (
    (d.url || zustand.hydrQuellen.some(q => q.id === d.id)) &&
    !(await frage(`«${d.name || 'Dienst'}» mit Zugang und Hydranten entfernen?`, 'Entfernen'))
  )
    return;
  zustand.dienste = zustand.dienste.filter(x => x !== d);
  if (zustand.hydrQuellen.some(q => q.id === d.id)) {
    zustand.hydrQuellen = zustand.hydrQuellen.filter(q => q.id !== d.id);
    await quellenSchreiben();
  }
  await diensteSpeichern();
  diensteZeigen();
}
// Holt, ohne zu speichern
export async function dienstPunkte(d) {
  if (!d.name?.trim()) throw new Error('Bitte zuerst die Ortschaft oder einen Namen eintragen.');
  if (!d.url || !d.layer) throw new Error(`«${d.name}»: Zuerst die WFS-Adresse eintragen und die Ebenen laden.`);
  let p = [],
    letzter;
  for (const f of ['application/json', 'geojson', null]) {
    try {
      p = punkteAus(await wfsHole(d, f ? { ...hydAbfrage(d), OUTPUTFORMAT: f } : hydAbfrage(d)), d);
      if (p.length) break;
    } catch (e) {
      letzter = e;
    }
  }
  if (!p.length) throw letzter || new Error(`Der WFS «${d.name}» hat in euren Ortschaften keine Hydranten geliefert.`);
  return p;
}
async function dienstHolen(d) {
  const p = await dienstPunkte(d);
  await quelleSpeichern(d, 'wfs', d.name.trim(), p);
  return p.length;
}
export async function alleHolen() {
  const gut = [],
    fehler = [];
  for (const d of zustand.dienste.filter(d => d.url)) {
    melde(`${d.name}: Hydranten werden geholt …`);
    try {
      gut.push(`${d.name}: ${await dienstHolen(d)}`);
    } catch (e) {
      console.error(e);
      fehler.push(`${d.name}: ${e.message}`);
    }
  }
  melde((gut.length ? 'Hydranten geholt. ' + gut.join(', ') + '. ' : '') + fehler.join(' '), fehler.length > 0);
}
