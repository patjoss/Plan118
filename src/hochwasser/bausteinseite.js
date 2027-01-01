/* Einstellungen: Bausteine der Organisation. Gespeichert wird je Baustein, damit sich zwei Personen nicht überschreiben. */
import { Ablage } from '../gemeinsam/ablage.js';
import { FELDER, VORGABE, alleBausteine, kurz, leer } from './bausteine.js';
import { $, el, frage, lauf, melde } from './grund.js';
import { knopf } from './felder.js';
import { PHASEN } from './stufen.js';
import { ZEICHEN } from './zeichen.js';
import { zustand } from './zustand.js';

const ARTEN = {
  bach: 'Bach',
  strasse: 'Strasse',
  unterfuehrung: 'Unterführung',
  halt: 'Haltestelle',
  haus: 'Schule, Heim, Halle',
  wohnen: 'Wohnhaus',
  garage: 'Tiefgarage',
  strom: 'Strom',
  wasser: 'Trinkwasser',
  denkmal: 'Denkmal, Kulturgut',
  altlast: 'Belasteter Standort'
};
// eintrag null: zurück zur Vorgabe oder löschen
async function schreiben(id, eintrag) {
  zustand.einst.hwBausteine = (
    await Ablage.einstellungenAendern(zustand.wurzel, e => {
      const l = (Array.isArray(e.hwBausteine) ? e.hwBausteine : []).filter(b => b.id !== id);
      e.hwBausteine = eintrag ? [...l, eintrag] : l;
    })
  ).hwBausteine;
}
export const bausteinSichern = b =>
  schreiben(b.id, Object.fromEntries(['id', 'aus', ...FELDER].filter(k => b[k] !== undefined).map(k => [k, b[k]])));

let offen = '';
export function bausteineZeigen() {
  const eigen = new Set((zustand.einst.hwBausteine || []).map(b => b.id));
  $('bausteine').replaceChildren(
    ...Object.entries(PHASEN).flatMap(([p, x]) => [
      el('h3', {}, 'Phase ' + x.name),
      el(
        'div',
        { className: 'karten' },
        ...alleBausteine(zustand.einst)
          .filter(b => b.phase === p)
          .map(b => {
            const vorgabe = VORGABE.some(v => v.id === b.id);
            return el(
              'div',
              { className: 'eintrag' + (offen === b.id ? ' an' : '') },
              el(
                'button',
                {
                  type: 'button',
                  className: 'zeilenknopf',
                  ariaExpanded: String(offen === b.id),
                  onclick() {
                    offen = offen === b.id ? '' : b.id;
                    bausteineZeigen();
                  }
                },
                el('span', { className: 'rund', style: `background:${x.farbe}` }),
                el(
                  'span',
                  { className: 'was' },
                  el('b', {}, kurz(b)),
                  el(
                    'small',
                    {},
                    [`${b.personal || 0} AdF`, ...(b.material || '').split('\n').filter(Boolean)].join(', ')
                  )
                ),
                el(
                  'span',
                  { className: 'bewertung' },
                  b.aus ? 'Ausgeschaltet' : !vorgabe ? 'Eigener' : eigen.has(b.id) ? 'Angepasst' : 'Vorgabe'
                )
              ),
              offen === b.id && formular(b, vorgabe, eigen.has(b.id))
            );
          })
      ),
      knopf(
        '+ Baustein',
        async () => {
          const b = { ...leer(), phase: p };
          neu = b;
          offen = '';
          bausteineZeigen();
          $('bausteine').querySelector('.neu input').focus();
        },
        { ariaLabel: `Baustein für Phase ${x.name} hinzufügen` }
      ),
      neu?.phase === p && el('div', { className: 'eintrag an neu' }, formular(neu, false, false))
    ])
  );
}
let neu = null;
function formular(b, vorgabe, angepasst) {
  const w = structuredClone(b),
    feld = (name, k, zeilen = 0, attr = {}) => {
      const e = el(zeilen ? 'textarea' : 'input', { value: w[k] ?? '', ...(zeilen ? { rows: zeilen } : {}), ...attr });
      e.oninput = () => (w[k] = attr.type === 'number' ? Math.max(0, Math.round(+e.value) || 0) : e.value);
      return el('label', {}, name, e);
    },
    wahl = (name, k, werte) => {
      const e = el(
        'select',
        {},
        ...Object.entries(werte).map(([v, t]) => el('option', { value: v, selected: v === (w[k] || '') }, t))
      );
      e.onchange = () => (w[k] = e.value);
      return el('label', {}, name, e);
    },
    fertig = async text => {
      neu = null;
      offen = '';
      bausteineZeigen();
      melde(text);
    };
  return el(
    'div',
    { className: 'genauer' },
    feld('Titel', 'titel', 0, { maxLength: 90, placeholder: 'zum Beispiel: Schlauchsperre {ort}' }),
    el(
      'div',
      { className: 'zwei' },
      wahl('Phase', 'phase', Object.fromEntries(Object.entries(PHASEN).map(([k, x]) => [k, x.name]))),
      wahl('Zeichen auf der Karte', 'sym', { '': 'Keines', ...ZEICHEN })
    ),
    feld('Absicht', 'absicht', 1),
    feld('Was', 'was', 3),
    el(
      'div',
      { className: 'zwei' },
      feld('Personal, Anzahl AdF', 'personal', 0, { type: 'number', min: 0, max: 200 }),
      feld('Standort Material', 'standort')
    ),
    feld('Material, je Zeile mit Anzahl', 'material', 3),
    feld('Besonderes', 'besonderes', 2),
    feld('Sicherheit', 'sicherheit', 2),
    el('b', {}, 'Vorschlagen bei'),
    el(
      'div',
      { className: 'zeile artenwahl' },
      ...Object.entries(ARTEN).map(([k, t]) => {
        const e = el('input', { type: 'checkbox', checked: w.arten.includes(k) });
        e.onchange = () => (w.arten = e.checked ? [...w.arten, k] : w.arten.filter(x => x !== k));
        return el('label', { className: 'haken' }, e, t);
      })
    ),
    el('p', { className: 'klein' }, 'Ohne Auswahl passt der Baustein überall.'),
    el(
      'div',
      { className: 'zeile' },
      vorgabe &&
        knopf(
          w.aus ? 'Wieder verwenden' : 'Nicht verwenden',
          lauf(async () => {
            await bausteinSichern({ ...b, aus: !b.aus });
            await fertig('Gespeichert.');
          })
        ),
      vorgabe &&
        angepasst &&
        knopf(
          'Vorgabe',
          lauf(async () => {
            if (!(await frage(`«${kurz(b)}» auf die Vorgabe zurücksetzen?`, 'Zurücksetzen'))) return;
            await schreiben(b.id, null);
            await fertig('Zurückgesetzt.');
          })
        ),
      !vorgabe &&
        knopf(
          b === neu ? 'Abbrechen' : 'Löschen',
          lauf(async () => {
            if (b === neu) {
              neu = null;
              return bausteineZeigen();
            }
            if (!(await frage(`Den Baustein «${kurz(b)}» löschen? Bestehende Aufträge bleiben.`, 'Löschen'))) return;
            await schreiben(b.id, null);
            await fertig('Gelöscht.');
          })
        ),
      el('span', { className: 'sp' }),
      knopf(
        'Speichern',
        lauf(async () => {
          w.titel = w.titel.trim();
          if (!w.titel) throw new Error('Der Baustein braucht einen Titel.');
          await bausteinSichern(w);
          await fertig('Gespeichert. Neue Aufträge entstehen ab jetzt so.');
        }),
        { className: 'haupt' }
      )
    )
  );
}
