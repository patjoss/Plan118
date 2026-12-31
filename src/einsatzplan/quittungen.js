/* ---------- Schlüsselquittungen ----------
   Erhaltene Quittungen liegen als quittungen/<Kennung>_<Name> im Arbeitsordner, im Plan steht { id, name, gross, am }.
   Selbst erstellte stehen mit ihren Angaben im Plan: { id, angaben }. Das PDF entsteht beim Ansehen.
   Beides bleibt intern: weder Einsatzplan noch Dossier noch Online-Seite zeigen es. */
import { Ablage } from '../gemeinsam/ablage.js';
import { dateiArt, dateiGroesse, HOECHSTENS } from '../gemeinsam/dateiart.js';
import { sauber } from '../gemeinsam/dateiname.js';
import { a4, druckseite, mit, sicher } from '../gemeinsam/druckblatt.js';
import { epNr, LOGO, orgName } from '../teile/organisation.js';
import { vorschauZeigen } from './bedienung.js';
import { $, dateiWaehlen, datumCH, el, frage, herunterladen, heute, ichBin, lauf, melde, neueId } from './grund.js';
import { internGeaendert } from './plan.js';
import { schreibe, unter } from './planliste.js';
import { zustand } from './zustand.js';
import { kartenHoeheNeu } from './zeichenflaeche/ansicht.js';

const ordner = () => unter('quittungen'),
  datei = q => `${q.id}_${sauber(q.name)}`,
  SPALTEN = [
    ['nr', 'Schlüssel-Nr.', 'z. B. 4'],
    ['anlage', 'Schliessanlage', 'z. B. Musterschliess 1234'],
    ['funktion', 'Funktion', 'z. B. Hauptschlüssel'],
    ['anzahl', 'Anzahl', '1']
  ],
  FELDER = ['datum', 'von', 'an', 'aufbewahrung', 'bemerkung'];

/* ---------- Ablegen, öffnen, entfernen ---------- */
export async function quittungenLoeschen(l) {
  const mitDatei = l.filter(q => q.name);
  if (!mitDatei.length) return;
  const o = await ordner();
  for (const q of mitDatei)
    await o.removeEntry(datei(q)).catch(e => {
      if (e.name !== 'NotFoundError') throw e;
    });
}
function setzen(l) {
  zustand.doc.quittungen = l;
  internGeaendert();
  quittungenZeigen();
  kartenHoeheNeu();
}
async function ablegen(dateien) {
  const { uid } = zustand.doc,
    gross = dateien.find(f => f.size > HOECHSTENS);
  if (gross) throw new Error(`«${gross.name}» ist grösser als 50 MB.`);
  melde('Wird abgelegt …');
  const o = await ordner(),
    neu = [];
  for (const f of dateien) {
    const q = { id: neueId(), name: f.name, gross: f.size, am: heute() };
    await schreibe(o, datei(q), f);
    neu.push(q);
  }
  // Inzwischen geschlossen oder ein anderer Plan offen: Dann gehört die Datei zu nichts mehr
  if (zustand.doc?.uid !== uid) return quittungenLoeschen(neu);
  setzen([...zustand.doc.quittungen, ...neu]);
  melde(neu.length === 1 ? `«${neu[0].name}» ist abgelegt.` : `${neu.length} Quittungen sind abgelegt.`);
}
async function oeffnen(q) {
  if (q.angaben) {
    melde('Quittung wird erstellt …');
    return vorschauZeigen(await quittungPdf(zustand.doc, q.angaben), titel(q));
  }
  let f;
  try {
    f = await (await (await ordner()).getFileHandle(datei(q))).getFile();
  } catch (e) {
    if (e.name === 'NotFoundError')
      throw new Error(`«${q.name}» liegt nicht mehr im Ordner «quittungen».`, { cause: e });
    throw e;
  }
  const typ = dateiArt(q.name);
  if (typ) return vorschauZeigen(new Blob([f], { type: typ }), q.name);
  herunterladen(f, q.name);
  melde(`«${q.name}» liegt bei den Downloads.`);
}
async function entfernen(q) {
  if (!(await frage(`«${titel(q)}» endgültig löschen?`, 'Löschen'))) return;
  // Auch «Änderungen verwerfen» holt sie nicht zurück, die Datei ist ja weg
  const ohne = l => (l || []).filter(x => x.id !== q.id);
  if (zustand.anfang) zustand.anfang.quittungen = ohne(zustand.anfang.quittungen);
  setzen(ohne(zustand.doc.quittungen));
  await quittungenLoeschen([q]);
}

/* ---------- Liste beim Schlüsselrohr ---------- */
const schluesselText = a => a.schluessel.map(s => s.nr || s.funktion || s.anlage).join(', '),
  titel = q => q.name || `Quittung vom ${datumCH(q.angaben.datum) || 'offenen Datum'}`;
const eine = q =>
  el(
    'li',
    {},
    el('button', { type: 'button', className: 'dok', onclick: lauf(() => oeffnen(q)) }, titel(q)),
    el(
      'small',
      {},
      q.angaben ? `Schlüssel ${schluesselText(q.angaben)}` : `abgelegt am ${datumCH(q.am)}, ${dateiGroesse(q.gross)}`
    ),
    q.angaben && el('button', { type: 'button', onclick: () => bearbeiten(q) }, 'Ändern'),
    el(
      'button',
      {
        type: 'button',
        ariaLabel: `«${titel(q)}» löschen`,
        title: 'Löschen',
        onclick: lauf(() => entfernen(q))
      },
      '×'
    )
  );
export function quittungenZeigen() {
  const l = zustand.doc.quittungen;
  $('q-liste').replaceChildren(...l.map(eine));
  $('q-liste').hidden = !l.length;
}

/* ---------- Quittung erstellen ---------- */
let offen = null;
const zeile = (s = {}) =>
  el(
    'div',
    { className: 'q-zeile' },
    ...SPALTEN.map(([k, name, bsp]) =>
      el('label', {}, name, el('input', { 'data-k': k, value: s[k] || '', placeholder: bsp }))
    ),
    el(
      'button',
      {
        type: 'button',
        ariaLabel: 'Schlüssel entfernen',
        title: 'Schlüssel entfernen',
        onclick(e) {
          e.currentTarget.parentElement.remove();
          if (!$('q-schluessel').children.length) $('q-schluessel').append(zeile());
        }
      },
      '×'
    )
  );
function bearbeiten(q) {
  const p = zustand.doc,
    a = q?.angaben || {
      datum: heute(),
      von: '',
      an: [ichBin(), orgName()].filter(Boolean).join(', '),
      aufbewahrung: ['Schlüsselrohr', p.rohrTitel].filter(Boolean).join(' '),
      bemerkung: '',
      schluessel: [{ anzahl: '1' }]
    };
  offen = q || { id: neueId() };
  $('q-objekt').textContent = [epNr(p.nr), p.name, p.strasse, p.ort].filter(Boolean).join(', ');
  for (const k of FELDER) $('q-' + k).value = a[k] || '';
  $('q-schluessel').replaceChildren(...a.schluessel.map(zeile));
  $('d-quittung').showModal();
  $('q-schluessel').querySelector('input').focus();
}
async function sichern() {
  const wert = e => e.value.trim(),
    angaben = Object.fromEntries(FELDER.map(k => [k, wert($('q-' + k))]));
  angaben.schluessel = [...$('q-schluessel').children]
    .map(z => Object.fromEntries([...z.querySelectorAll('input')].map(i => [i.dataset.k, wert(i)])))
    .filter(s => s.nr || s.anlage || s.funktion);
  if (!angaben.schluessel.length) return melde('Bitte mindestens einen Schlüssel eintragen.', true);
  const q = { ...offen, angaben },
    l = zustand.doc.quittungen;
  setzen(l.some(x => x.id === q.id) ? l.map(x => (x.id === q.id ? q : x)) : [...l, q]);
  $('d-quittung').close();
  await oeffnen(q);
}

/* ---------- Blatt ---------- */
const CSS = `
.inhalt.q{padding:26px 48px;font-size:16px}
.q h1{margin:0 0 20px;font-size:32px;line-height:1.1}
.q h1 small{display:block;margin-top:4px;font-size:17px;font-weight:500;color:#59616c}
.q h3{margin:26px 0 8px}
.q .tb{font-size:16px}
.q .tb td{overflow-wrap:anywhere}
.q .an td:first-child{width:170px;color:#59616c}
.q p{margin:26px 0 0}
.q .bem{white-space:pre-line}
.q .unter{display:grid;grid-template-columns:1fr 1fr;gap:40px;margin-top:34px}
.q .unter b{font-size:17px}
.q .unter span{display:block;min-height:22px}
.q .unter i{display:block;margin-top:46px;padding-top:4px;border-top:1.5px solid #16181d;font-style:normal;font-size:13px;color:#59616c}`;
function quittungHtml(p, a, { logo, org }) {
  const reihe = (k, v) => (v ? `<tr><td>${k}</td><td>${sicher(v)}</td></tr>` : ''),
    // Leere Spalten bleiben weg
    spalten = SPALTEN.filter(([k]) => a.schluessel.some(s => s[k])),
    unterschrift = (rolle, wer) =>
      `<div><b>${rolle}</b><span>${sicher(wer)}</span><i>Ort und Datum</i><i>Unterschrift</i></div>`,
    adresse = [p.strasse, p.ort].filter(Boolean).join(', '),
    mehrere = a.schluessel.length > 1 || +a.schluessel[0].anzahl > 1;
  return `<div class="a4"><div class="rot bk"><span>${logo ? `<img src="${logo}" alt="">` : ''}</span><div><b>${sicher(org)}</b></div><div><b>Schlüsselquittung</b><br>${sicher(epNr(p.nr))}</div></div>
<div class="inhalt q"><h1>Schlüsselquittung<small>Übergabe und Empfangsbestätigung</small></h1>
<table class="tb an">${reihe('Objekt', p.name)}${reihe('Adresse', adresse)}${reihe('Einsatzplan', epNr(p.nr))}${reihe('Abgabedatum', datumCH(a.datum))}${reihe('Aufbewahrung', a.aufbewahrung)}</table>
<h3>Schlüssel</h3><table class="tb"><tr>${spalten.map(s => `<th>${s[1]}</th>`).join('')}</tr>${a.schluessel.map(s => `<tr>${spalten.map(([k]) => `<td>${sicher(s[k])}</td>`).join('')}</tr>`).join('')}</table>
${a.bemerkung ? `<h3>Bemerkung</h3><div class="bem">${sicher(a.bemerkung)}</div>` : ''}
<p>Mit der Unterschrift wird der Empfang ${mehrere ? 'der oben genannten Schlüssel' : 'des oben genannten Schlüssels'} bestätigt.</p>
<div class="unter">${unterschrift('Übergeben durch', a.von)}${unterschrift('Erhalten durch', a.an)}</div></div>
<div class="fu"><span>${sicher(org)}</span>${mit()}</div></div>`;
}
async function quittungPdf(p, a) {
  const html = quittungHtml(p, a, { logo: LOGO?.png, org: orgName() });
  return new Blob([await Ablage.auftrag('drucken', await druckseite(a4(html), { org: zustand.einst.org, css: CSS }))], {
    type: 'application/pdf'
  });
}

export function einrichten() {
  $('b-q-ablegen').onclick = () => dateiWaehlen('', lauf(ablegen), { mehrere: true });
  $('b-q-neu').onclick = () => bearbeiten();
  $('q-dazu').onclick = () => {
    $('q-schluessel').append(zeile({ anzahl: '1' }));
    $('q-schluessel').lastChild.querySelector('input').focus();
  };
  $('q-nein').onclick = () => $('d-quittung').close();
  $('q-ja').onclick = lauf(sichern);
  const z = $('quittungen'),
    an = v => z.classList.toggle('zieht', v);
  z.ondragover = e => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    an(true);
  };
  z.ondragleave = e => {
    if (!z.contains(e.relatedTarget)) an(false);
  };
  z.ondrop = lauf(async e => {
    an(false);
    if (!e.dataTransfer.files.length) return;
    e.preventDefault();
    await ablegen([...e.dataTransfer.files]);
  });
}
