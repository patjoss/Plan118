/* ---------- Dokumente ablegen ----------
   Bewilligung, Signalisationsplan und Ähnliches: einsatzinfo/dokumente/<Kennung>_<Name>.
   In der Einsatzinformation steht nur { id, name, gross, mit }. mit = beim Versenden anhängen.
   Sie bleiben intern: weder das PDF noch die Online-Seite zeigt sie. */
import { pdfVorschau } from '../gemeinsam/pdfvorschau.js';
import { dateiArt, dateiGroesse, HOECHSTENS } from '../gemeinsam/dateiart.js';
import { sauber } from '../gemeinsam/dateiname.js';
import { ordner } from './bestand.js';
import { merke } from './editor.js';
import { $, dateiWaehlen, el, herunterladen, lauf, melde, neueId, schreibe } from './grund.js';
import { zustand } from './zustand.js';

const dokOrdner = async () => (await ordner()).getDirectoryHandle('dokumente', { create: true });
const datei = d => `${d.id}_${sauber(d.name)}`;

async function dokumentLesen(d) {
  try {
    return await (await (await dokOrdner()).getFileHandle(datei(d))).getFile();
  } catch (e) {
    if (e.name === 'NotFoundError')
      throw new Error(`«${d.name}» liegt nicht mehr im Ordner «einsatzinfo/dokumente».`, { cause: e });
    throw e;
  }
}
// Was beim Versenden mitgeht. Gleiche Namen bekommen eine Zahl, sonst überschreiben sie sich.
export async function anhaenge(info) {
  const da = new Set();
  return Promise.all(
    (info.dokumente || [])
      .filter(d => d.mit)
      .map(d => {
        const [, stamm, endung] = sauber(d.name).match(/^(.*?)(\.[^.]*)?$/);
        let name = stamm + (endung || '');
        for (let i = 2; da.has(name.toLowerCase()); i++) name = `${stamm} ${i}${endung || ''}`;
        da.add(name.toLowerCase());
        return dokumentLesen(d).then(f => new File([f], name, { type: dateiArt(name) || 'application/octet-stream' }));
      })
  );
}
// Dateien aus dieser Sitzung, die am Schluss niemand mehr braucht
export async function dokumenteAufraeumen(alle, gebraucht = []) {
  const weg = alle.filter(d => !gebraucht.some(g => g.id === d.id));
  if (!weg.length) return;
  const o = await dokOrdner();
  for (const d of weg)
    await o.removeEntry(datei(d)).catch(e => {
      if (e.name !== 'NotFoundError') throw e;
    });
}
async function ablegen(dateien) {
  const info = zustand.d,
    gross = dateien.find(f => f.size > HOECHSTENS);
  if (gross) throw new Error(`«${gross.name}» ist grösser als 50 MB.`);
  melde('Wird abgelegt …');
  const o = await dokOrdner(),
    neu = [];
  for (const f of dateien) {
    const d = { id: neueId(), name: f.name, gross: f.size, mit: false };
    zustand.dokumente.push(d);
    await schreibe(o, datei(d), f);
    neu.push(d);
  }
  // Inzwischen geschlossen oder eine andere offen: Dann gehört die Datei zu nichts mehr
  if (zustand.d?.id !== info.id) return dokumenteAufraeumen(neu);
  merke();
  zustand.d.dokumente = [...(zustand.d.dokumente || []), ...neu];
  dokumenteZeigen();
  melde(neu.length === 1 ? `«${neu[0].name}» ist abgelegt.` : `${neu.length} Dokumente sind abgelegt.`);
}
async function oeffnen(d) {
  const f = await dokumentLesen(d),
    typ = dateiArt(d.name);
  if (typ) return pdfVorschau(new Blob([f], { type: typ }), d.name, d.name);
  herunterladen(f, d.name);
  melde(`«${d.name}» liegt bei den Downloads.`);
}
const eine = d => {
  const mit = el('input', { type: 'checkbox', checked: !!d.mit });
  mit.onchange = () => {
    merke();
    zustand.d.dokumente = zustand.d.dokumente.map(x => (x.id === d.id ? { ...x, mit: mit.checked } : x));
  };
  return el(
    'li',
    {},
    el('button', { type: 'button', className: 'dok', onclick: lauf(() => oeffnen(d)) }, d.name),
    el('small', {}, dateiGroesse(d.gross)),
    el(
      'button',
      {
        type: 'button',
        className: 'weg',
        ariaLabel: `«${d.name}» entfernen`,
        title: 'Entfernen',
        onclick: () => {
          merke();
          zustand.d.dokumente = zustand.d.dokumente.filter(x => x.id !== d.id);
          dokumenteZeigen();
        }
      },
      '×'
    ),
    el('label', { className: 'ck' }, mit, 'Beim Versenden anhängen')
  );
};
export function dokumenteZeigen() {
  const l = zustand.d.dokumente || [];
  $('dokumente').replaceChildren(
    el('b', {}, 'Dokumente'),
    l.length ? el('ul', {}, ...l.map(eine)) : '',
    el(
      'button',
      { type: 'button', onclick: () => dateiWaehlen('', lauf(ablegen), { mehrere: true }) },
      '+ Dokument ablegen'
    ),
    el('p', { className: 'klein' }, 'Bewilligung, Signalisationsplan usw. Auch hierher ziehen. Sie bleiben intern.')
  );
}
export function einrichten() {
  const z = $('dokumente'),
    mitDatei = e => e.dataTransfer.types.includes('Files');
  z.ondragover = e => {
    if (!mitDatei(e)) return;
    e.preventDefault();
    z.classList.add('ziel');
  };
  z.ondragleave = () => z.classList.remove('ziel');
  z.ondrop = lauf(async e => {
    z.classList.remove('ziel');
    if (!mitDatei(e)) return;
    e.preventDefault();
    await ablegen([...e.dataTransfer.files]);
  });
}
