/* ---------- Einheitliche Namen der Anhänge: ART_NUMMER_Bezeichnung_Zusatz.pdf ---------- */
import { ANHANG, anhangOrdner, holeAnhang, holeDatei, pruefeNr } from './dossier.js';
import { fpZeigen } from './bausteine.js';
import { istFp } from './fplan.js';
import { Ablage } from '../gemeinsam/ablage.js';
import { sauber } from '../gemeinsam/dateiname.js';
import { herunterladen } from '../gemeinsam/dom.js';
import { $, el, frage, lauf, melde } from './grund.js';
import { konzepteZeigen } from './konzepte.js';
import { dirty, geaendertMerken } from './plan.js';
import { aktuell, dateiname, lies, listeLaden, schreibe, unter } from './planliste.js';
import { bericht, reihe } from './serie.js';
import { zustand } from './zustand.js';

// Wörter, die schon in der Bezeichnung stecken und darum nicht in den Zusatz gehören
const ART_WORTE = {
  FP: 'feuerwehrpl(?:a|ä|ae)ne?|feuerwehr|fwp',
  PV: 'photovoltaik(?:[ -]?anlagen?)?|pv(?:[ -]?anlagen?)?|solar(?:anlagen?)?',
  BMA: 'bma(?:[ -]?orientierungspl(?:a|ä|ae)ne?)?|orientierungspl(?:a|ä|ae)ne?|brandmeldeanlagen?',
  BS: 'brandschutz(?:[ -]?pl(?:a|ä|ae)ne?)?',
  GR: 'grundriss(?:e|pl(?:a|ä|ae)ne?)?',
  UP: '(?:ü|ue)bersichts?(?:pl(?:a|ä|ae)ne?)?',
  ZS: 'zufahrt und stellflächen',
  EX: 'einsatzpl(?:a|ä|ae)ne?',
  FD: 'foto(?:s|dokumentation)?',
  EK: 'einsatzkonzept',
  WL: 'werkleitungs?(?:pl(?:a|ä|ae)ne?|en)?',
  SBB: 'sbb(?:[ -]?pl(?:a|ä|ae)ne?)?',
  ASTRA: 'astra(?:[ -]?pl(?:a|ä|ae)ne?)?',
  DOK: 'diverses'
};
const nameKurz = typ => (typ === 'EX' ? 'Einsatzplan fremd' : ANHANG[typ][0]),
  dateiGleich = (a, b) => a.normalize('NFC').toLowerCase() === b.normalize('NFC').toLowerCase();
export const wort = (w, f = 'giu') => new RegExp('(?<![\\p{L}\\d])(?:' + w + ')(?![\\p{L}\\d])', f);
const zusatzSauber = t => sauber(t.normalize('NFC').replace(/_/g, ' ')).replace(/^-$/, '').slice(0, 60).trim();
// Liest aus dem Dateinamen, was über die Art hinaus wichtig ist: Geschoss, Haus, Schnitt usw.
export function zusatzAus(datei, typ, p) {
  let t = datei
    .normalize('NFC')
    .replace(/\.[a-z]\w{1,4}$/i, '')
    .replace(new RegExp('^(?:EP|' + Object.keys(ANHANG).join('|') + ')[ _-]+(?=\\d{4}-\\d{3,7})'), '')
    .replace(/_/g, ' ');
  const weg = (...r) =>
    r.forEach(x => {
      t = t.replace(x, ' ');
    });
  if (p.nr) t = t.replace(p.nr, ' ');
  weg(
    /(?<!\d)\d{4}-\d{3,7}(?!\d)/g,
    /\(\d+\)/g,
    /(?<!\d)(?:\d{1,2}[.-]\d{1,2}[.-](?:\d{4}|\d{2})|\d{4}[.-]\d{2}[.-]\d{2}|\d{2}[.-]\d{2}[.-]\d{2}|\d{5,8})(?!\d)/g
  );
  // eigene Adresse
  const m = (p.strasse || '').match(/^(.*?)(?:\s+(\d.*))?$/),
    str = (m?.[1] || '').trim();
  if (str.length > 3) {
    const flex = str
      .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      .replace(/str(?:asse)?$/i, 'str(?:asse|\\.)?')
      .replace(/ä/gi, '(?:ä|ae)')
      .replace(/ö/gi, '(?:ö|oe)')
      .replace(/ü/gi, '(?:ü|ue)')
      .replace(/\s+/g, '[ -]+');
    const nrn = (m[2] || '').match(/\d+\s?[a-z]?(?![a-z])/gi) || [];
    weg(
      new RegExp(
        '(?<!\\p{L})' +
          flex +
          (nrn.length
            ? '(?:[ ,+/-]*(?:' +
              nrn
                .map(x => x.replace(/\s/, '\\s?'))
                .sort((a, b) => b.length - a.length)
                .join('|') +
              ')(?![\\da-z]))*'
            : '') +
          '(?!\\p{L})',
        'giu'
      )
    );
  }
  const ort = (p.ort || '').replace(/^\d{4}\s*/, '').trim();
  if (ort) weg(wort(ort.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  weg(
    wort(ART_WORTE[typ] || '-'),
    wort('pl[ -]?\\d+|fwp|' + ((p.ort || '').match(/^\d{4}/) || ['-'])[0]),
    wort(
      '(?:scan|img|dsc|bild|dokument|document|unbenannt|whatsapp image|kopie|kopie von|copy|final|def|unterlagen|v)[ -]*\\d*'
    )
  );
  // Geschosse immer gleich schreiben: EG, 1. OG, 2. UG, DG
  t = t
    .replace(/erdgeschoss/gi, 'EG')
    .replace(/dachgeschoss/gi, 'DG')
    .replace(/obergeschoss+/gi, 'OG')
    .replace(/untergeschoss+/gi, 'UG')
    .replace(/(?<![\d.])([1-9])\s*\.?\s*([OU]G)(?!\p{L})/giu, (_, n, g) => `${n}. ${g.toUpperCase()}`)
    .replace(wort('eg|og|ug|dg'), x => x.toUpperCase());
  t = t
    .replace(/\s+-\s+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/(?<!\S)(\S+)(?: \1)+(?!\S)/g, '$1')
    .replace(/^[\s,;.+&-]+|[\s,;+&-]+$/g, '');
  return /\p{L}/u.test(t) ? zusatzSauber(t) : '';
}
function anhangName(a, endung, selbst = a, p = zustand.doc, belegt = []) {
  const teil = a.typ === 'DOK' && a.zusatz ? a.zusatz : nameKurz(a.typ) + (a.zusatz ? '_' + a.zusatz : ''),
    stamm = `${a.typ}_${p.nr}_${teil}`;
  let n = stamm + endung,
    i = 2;
  while (p.anhaenge.some(x => x !== selbst && dateiGleich(x.datei, n)) || belegt.some(x => dateiGleich(x, n)))
    n = `${stamm}_${i++}${endung}`;
  return n;
}
const endungVon = n => (n.match(/\.\w+$/) || [''])[0].toLowerCase().replace('.jpeg', '.jpg');
// Den Namen dieser Blätter vergeben die Werkzeuge für Feuerwehrpläne und Einsatzkonzepte
const nameFest = a => !!a.ek || /^FP_.*_Detailplaene\.pdf$/.test(a.datei);
const artUnklar = new WeakSet();
export function anhaengeDazu(dateien) {
  pruefeNr();
  for (const f of dateien) {
    const typ = Object.keys(ANHANG).find(k => ANHANG[k][1].test(f.name.normalize('NFC'))),
      a = { typ, datei: '', original: f.name };
    a.zusatz = zusatzAus(f.name, typ, zustand.doc);
    if (typ === 'DOK' && !/^DOK[_-]|divers/i.test(f.name)) artUnklar.add(a);
    zustand.doc.anhaenge.push(a);
    a.datei = anhangName(a, endungVon(f.name));
    zustand.neueDateien.set(a.datei, f);
    zustand.wegDateien = zustand.wegDateien.filter(n => !dateiGleich(n, a.datei));
  }
  anhaengeZeigen();
  dirty();
}
// Bereits gespeicherte Dateien erhalten den neuen Namen beim nächsten Speichern: zuerst wird die neue geschrieben, dann die alte entfernt
async function anhangUmbenennen(a) {
  if (nameFest(a)) return true;
  const p = zustand.doc,
    alt = a.datei,
    neu = anhangName(a, endungVon(alt));
  if (dateiGleich(alt, neu)) return true;
  const f = zustand.neueDateien.get(alt) || (await holeAnhang(p, alt));
  if (zustand.doc !== p || a.datei !== alt) return true;
  if (!f) return false;
  if (!zustand.neueDateien.delete(alt)) zustand.wegDateien.push(alt);
  a.original ??= alt;
  a.datei = anhangName(a, endungVon(alt));
  zustand.neueDateien.set(a.datei, f);
  zustand.wegDateien = zustand.wegDateien.filter(n => !dateiGleich(n, a.datei));
  return true;
}
const fehltNoch = n => `Der Name bleibt vorerst gleich, denn die Datei ist noch nicht im Arbeitsordner: ${n}`;
const uneinheitlich = () =>
  zustand.doc.anhaenge.filter(
    a =>
      !nameFest(a) &&
      !dateiGleich(
        a.datei,
        anhangName({ ...a, zusatz: a.zusatz ?? zusatzAus(a.datei, a.typ, zustand.doc) }, endungVon(a.datei), a)
      )
  );
export async function anhaengeVereinheitlichen() {
  const p = zustand.doc,
    fehlt = [];
  let n = 0;
  for (const a of uneinheitlich()) {
    const alt = a.datei;
    a.zusatz ??= zusatzAus(alt, a.typ, p);
    if (!(await anhangUmbenennen(a))) fehlt.push(alt);
    else if (a.datei !== alt) n++;
    if (zustand.doc !== p) return;
  }
  anhaengeZeigen();
  if (n) dirty();
  melde(
    `${n === 1 ? '1 Dokument' : n + ' Dokumente'} umbenannt. Es gilt, sobald du speicherst.` +
      (fehlt.length ? ' ' + fehltNoch(fehlt.join(', ')) : ''),
    fehlt.length > 0
  );
}
export function anhaengeZeigen() {
  konzepteZeigen();
  fpZeigen();
  $('anhaenge').replaceChildren(
    ...zustand.doc.anhaenge
      .filter(a => !a.ek && !istFp(a, zustand.doc))
      .map(a => {
        const name = el('button', {
            type: 'button',
            onclick: lauf(async () => {
              const f = zustand.neueDateien.get(a.datei) || (await holeAnhang(zustand.doc, a.datei));
              if (!f) throw new Error('Die Datei fehlt im Ordner: ' + a.datei);
              const type = Ablage.typ(a.datei);
              if (type === 'application/octet-stream') herunterladen(f, a.datei);
              else window.open(URL.createObjectURL(new Blob([f], { type })), '_blank');
            })
          }),
          art = el(
            'select',
            {
              onchange: lauf(async e => {
                a.typ = e.target.value;
                artUnklar.delete(a);
                a.zusatz ??= zusatzAus(a.original || a.datei, a.typ, zustand.doc);
                dirty();
                await neu();
              })
            },
            ...Object.entries(ANHANG).map(([k, v]) => el('option', { value: k, selected: k === a.typ }, v[0]))
          ),
          zusatz = el('input', {
            value: a.zusatz ?? zusatzAus(a.datei, a.typ, zustand.doc),
            placeholder: 'Zusatz, z. B. 1. OG',
            maxLength: 60,
            disabled: nameFest(a),
            onchange: lauf(async e => {
              a.zusatz = e.target.value = zusatzSauber(e.target.value);
              dirty();
              await neu();
            })
          }),
          weg = el(
            'button',
            {
              type: 'button',
              onclick: lauf(async () => {
                if (!zustand.neueDateien.has(a.datei)) {
                  if (
                    !(await frage(
                      `${a.datei} wird gelöscht, sobald du den Plan verlässt oder veröffentlichst. Entfernen?`,
                      'Entfernen'
                    ))
                  )
                    return;
                  zustand.wegDateien.push(a.datei);
                }
                zustand.neueDateien.delete(a.datei);
                zustand.doc.anhaenge.splice(zustand.doc.anhaenge.indexOf(a), 1);
                anhaengeZeigen();
                dirty();
              })
            },
            '×'
          ),
          hinweis = el('span', { className: 'faellig' }, 'Art nicht erkannt, bitte wählen');
        const text = () => {
          name.textContent = a.datei;
          name.title = 'Öffnen' + (a.original && a.original !== a.datei ? `. Ursprünglicher Name: ${a.original}` : '');
          art.ariaLabel = 'Art von ' + a.datei;
          zusatz.ariaLabel = 'Zusatz im Namen von ' + a.datei;
          weg.ariaLabel = a.datei + ' entfernen';
          hinweis.hidden = !artUnklar.has(a);
          namenKnopf();
        };
        const neu = async () => {
          const da = await anhangUmbenennen(a);
          text();
          if (!da) melde(fehltNoch(a.datei), true);
        };
        const zeile = el(
          'div',
          { className: 'anhang' },
          el('div', {}, name, hinweis),
          weg,
          el('div', { className: 'anhang-art' }, art, zusatz)
        );
        text();
        return zeile;
      })
  );
  namenKnopf();
}
function namenKnopf() {
  const n = uneinheitlich().length;
  $('b-namen').hidden = !n;
  $('b-namen').textContent = n === 1 ? '1 Namen vereinheitlichen' : n + ' Namen vereinheitlichen';
}

/* Alle Pläne auf einmal: zuerst zeigt das Tool jeden alten und neuen Namen, dann wird umbenannt */
// Alte Namen gelten als belegt, damit keine Datei überschrieben wird, bevor der Plan gespeichert ist
function neueNamen(plan) {
  const p = { nr: plan.nr, strasse: plan.strasse, ort: plan.ort, anhaenge: (plan.anhaenge || []).map(a => ({ ...a })) },
    l = [];
  for (const a of p.anhaenge) {
    if (nameFest(a) || !ANHANG[a.typ]) continue;
    const alt = a.datei,
      zusatz = a.zusatz ?? zusatzAus(alt, a.typ, p),
      neu = anhangName(
        { ...a, zusatz },
        endungVon(alt),
        a,
        p,
        p.anhaenge
          .filter(x => x !== a)
          .map(x => x.alt)
          .filter(Boolean)
      );
    if (!dateiGleich(alt, neu)) {
      a.alt = alt;
      a.datei = neu;
      l.push({ nr: p.nr, alt, neu, zusatz });
    }
  }
  return l;
}
const alleNeuenNamen = () => zustand.plaene.flatMap(neueNamen);
export function namenZeile() {
  const n = alleNeuenNamen().length;
  $('namenzeile').hidden = !n;
  $('nz-n').textContent =
    n === 1 ? '1 Anhang ist noch nicht einheitlich benannt.' : `${n} Anhänge sind noch nicht einheitlich benannt.`;
}
export async function namenAlle() {
  const l = alleNeuenNamen(),
    wahl = await new Promise(r => {
      const d = $('d-namen');
      let w = null;
      const haken = l.map(x =>
          el('input', { type: 'checkbox', checked: true, ariaLabel: x.alt + ' umbenennen', onchange: zahl })
        ),
        alle = $('n-alle');
      function zahl() {
        const n = haken.filter(h => h.checked).length;
        $('n-ja').disabled = !n;
        $('n-ja').textContent = n === 1 ? '1 Datei umbenennen' : n + ' Dateien umbenennen';
        alle.checked = n === l.length;
        alle.indeterminate = n > 0 && n < l.length;
      }
      alle.onchange = () => {
        haken.forEach(h => (h.checked = alle.checked));
        zahl();
      };
      $('n-tab').replaceChildren(
        ...l.map((x, i) => el('tr', {}, el('td', {}, haken[i]), el('td', {}, x.alt), el('td', {}, x.neu)))
      );
      zahl();
      $('n-ja').onclick = () => {
        w = l.filter((_, i) => haken[i].checked);
        d.close();
      };
      $('n-nein').onclick = () => d.close();
      d.onclose = () => r(w);
      d.showModal();
      $('n-rahmen').scrollTop = 0;
    });
  if (!wahl) return;
  const daten = await unter('daten'),
    nach = new Map();
  for (const x of wahl) nach.set(x.nr, [...(nach.get(x.nr) || []), x]);
  let n = 0,
    neuVer = 0;
  const f = await reihe(
    'Anhänge umbenennen',
    [...nach].map(([nr, namen]) => ({ nr, namen, name: zustand.plaene.find(p => p.nr === nr).name })),
    async ({ nr, namen }) => {
      const p = JSON.parse(await lies(daten, dateiname(nr))),
        fertig = [],
        fehlt = [];
      for (const x of namen) {
        const a = (p.anhaenge || []).find(a => a.datei === x.alt);
        if (!a || p.anhaenge.some(b => b !== a && dateiGleich(b.datei, x.neu))) continue; // inzwischen geändert
        const datei = await holeAnhang(p, x.alt);
        if (!datei) {
          fehlt.push(x.alt);
          continue;
        }
        const dir = await anhangOrdner(nr, true);
        await schreibe(dir, x.neu, datei);
        if ((await holeDatei(dir, x.neu))?.size !== datei.size)
          throw new Error(`${x.neu} wurde nicht vollständig geschrieben`);
        a.original ??= x.alt;
        a.datei = x.neu;
        a.zusatz = x.zusatz;
        fertig.push(x);
      }
      if (fertig.length) {
        p.revision = (p.revision || 0) + 1;
        if (p.veroeffentlicht) {
          if (aktuell(p)) neuVer++;
          p.pdfOffen = true;
        }
        geaendertMerken(p);
        await schreibe(daten, dateiname(nr), JSON.stringify(p));
        for (const x of fertig) {
          await (await anhangOrdner(nr, true)).removeEntry(x.alt).catch(() => {});
          if (x.alt.includes(nr)) await (await unter('anhaenge')).removeEntry(x.alt).catch(() => {});
        }
        n += fertig.length;
      }
      if (fehlt.length) throw new Error('Datei nicht im Arbeitsordner: ' + fehlt.join(', '));
    }
  );
  await listeLaden();
  bericht(
    f,
    `${zustand.abbruch ? 'Abgebrochen. ' : ''}${n === 1 ? '1 Anhang' : n + ' Anhänge'} umbenannt.` +
      (neuVer
        ? ` ${neuVer === 1 ? '1 veröffentlichter Plan ist' : neuVer + ' veröffentlichte Pläne sind'} deshalb jetzt gelb und ${neuVer === 1 ? 'muss' : 'müssen'} neu veröffentlicht werden.`
        : '')
  );
}
