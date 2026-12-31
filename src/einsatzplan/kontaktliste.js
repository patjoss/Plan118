/* ---------- Gemeinsame Kontaktliste ---------- */
import { $, el, frage, ichBin, lauf, melde } from './grund.js';
import { dirty, internGeaendert, jetzt, standZeigen } from './plan.js';
import { aktuell, dateiname, gewaehlt, lies, listeLaden, natuerlich, schreibe, unter } from './planliste.js';
import { falte, filterWeg, liste } from './plansuche.js';
import { bericht, reihe } from './serie.js';
import { zustand } from './zustand.js';
import { telefonForm, telefonSuche } from '../gemeinsam/telefon.js';
import { epNr } from '../teile/organisation.js';

// kontakte.json im Arbeitsordner hält jeden Kontakt einmal. Ein Kontakt im Plan mit «id» zeigt darauf und bekommt beim Laden die Angaben aus der Liste.
// Was auf dem veröffentlichten PDF steht, merkt sich veroeffentlicht.kontakte. Weicht es ab, muss der Plan neu veröffentlicht werden.
let kListe = [],
  kFehlt = false;
const KFELDER = [
  ['funktion', 'Funktion'],
  ['name', 'Name'],
  ['telefon', 'Telefon']
];
// Nur in der Liste, nie in einem Plan
const KINTERN = [
  ['ort', 'Ortschaft'],
  ['bemerkung', 'Bemerkung']
];
const kWert = (k, f) => (f === 'telefon' ? telefonForm(k[f]) : k[f] || '').trim();
const kText = k => KFELDER.map(([f]) => kWert(k, f)).join('\t');
export const kontakteText = p =>
  (p.kontakte || [])
    .map(kText)
    .filter(t => t.trim())
    .join('\n');
const kZeile = k =>
  KFELDER.map(([f]) => kWert(k, f))
    .filter(Boolean)
    .join(', ');
const kVon = k => (k.id ? kListe.find(q => q.id === k.id) : null),
  kPlaene = id => zustand.plaene.filter(p => (p.kontakte || []).some(k => k.id === id));
export const kontakteNeu = p =>
  // Eine nur anders geschriebene Nummer verlangt keine neue Veröffentlichung
  p.veroeffentlicht?.kontakte !== undefined &&
  p.veroeffentlicht.kontakte
    .split('\n')
    .map(z => z.split('\t').map(telefonForm).join('\t'))
    .join('\n') !== kontakteText(p);
export async function kontaktlisteLesen() {
  const t = await lies(zustand.wurzel, 'kontakte.json');
  kFehlt = t === null;
  try {
    kListe = t ? JSON.parse(t).kontakte : [];
  } catch {
    kListe = [];
    kFehlt = true;
  }
}
export function kontakteAufloesen(p) {
  if (p.veroeffentlicht && p.veroeffentlicht.kontakte === undefined) p.veroeffentlicht.kontakte = kontakteText(p);
  for (const k of p.kontakte || []) {
    const q = kVon(k);
    if (q) for (const [f] of KFELDER) k[f] = q[f] || '';
    if (k.telefon) k.telefon = telefonForm(k.telefon);
  }
}
// Vor dem Veröffentlichen den neusten Stand holen, damit nie eine alte Nummer aufs PDF kommt
export async function kontakteFrisch(p) {
  await kontaktlisteLesen();
  if (kFehlt && (p.kontakte || []).some(k => k.id))
    throw new Error(
      'Die Kontaktliste (kontakte.json) lässt sich nicht lesen. Bitte warte, bis Google Drive synchronisiert hat.'
    );
  kontakteAufloesen(p);
}
// Schreibt nur die eigenen Änderungen in den neusten Stand der Liste: was andere inzwischen geändert haben, bleibt
async function kontaktlisteSchreiben(neu, weg = []) {
  const t = await lies(zustand.wurzel, 'kontakte.json');
  let l = [];
  if (t)
    try {
      l = JSON.parse(t).kontakte;
    } catch {
      throw new Error('Die Datei kontakte.json ist defekt. Bitte im Arbeitsordner prüfen, es wurde nichts geändert.');
    }
  l = l.filter(k => !weg.includes(k.id));
  for (const k of neu) {
    const i = l.findIndex(q => q.id === k.id),
      e = { ...k, geaendert: jetzt(), von: ichBin() };
    i < 0 ? l.push(e) : (l[i] = e);
  }
  l.sort((a, b) => natuerlich(kZeile(a), kZeile(b)));
  await schreibe(zustand.wurzel, 'kontakte.json', JSON.stringify({ kontakte: l }, null, 1));
  kListe = l;
  kFehlt = false;
}
const kNeuId = () => 'k' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const kNur = (k, felder = KFELDER) => ({ id: k.id, ...Object.fromEntries(felder.map(([f]) => [f, kWert(k, f)])) }),
  kGanz = k => kNur(k, [...KFELDER, ...KINTERN]);

/* Kontakte im geöffneten Plan */
export function kontakteZeigen() {
  $('kontakte').replaceChildren(
    ...zustand.doc.kontakte.map((k, i) => {
      const fest = !!kVon(k),
        n = fest ? kPlaene(k.id).filter(p => p.nr !== zustand.doc.nr).length + 1 : 0,
        knopf = (t, f) => el('button', { type: 'button', className: 'link', onclick: f }, t);
      return el(
        'div',
        { className: 'kontakt' + (fest ? ' fest' : '') },
        ...KFELDER.map(([f, l]) =>
          el('input', {
            value: k[f] || '',
            placeholder: l,
            ariaLabel: l,
            readOnly: fest,
            oninput(e) {
              k[f] = e.target.value;
              delete k.id;
              dirty();
            },
            onchange(e) {
              if (f !== 'telefon' || k[f] === telefonForm(k[f])) return;
              e.target.value = k[f] = telefonForm(k[f]);
              dirty();
            }
          })
        ),
        el(
          'button',
          {
            type: 'button',
            title: 'Kontakt entfernen',
            ariaLabel: 'Kontakt entfernen',
            onclick() {
              zustand.doc.kontakte.splice(i, 1);
              kontakteZeigen();
              dirty();
            }
          },
          '×'
        ),
        el(
          'div',
          { className: 'k-info' },
          ...(fest
            ? [
                `Aus der Kontaktliste, ${n === 1 ? 'nur in diesem Plan' : `in ${n} Plänen`}. `,
                knopf(
                  'In der Liste ändern',
                  lauf(() => kontaktlisteOeffnen(k.id))
                ),
                ' ',
                knopf('Nur hier ändern', () => {
                  delete k.id;
                  internGeaendert();
                  kontakteZeigen();
                  $('kontakte').children[i].querySelector('input').focus();
                })
              ]
            : [
                knopf(
                  'In die Kontaktliste aufnehmen',
                  lauf(async () => {
                    if (!kText(k).trim()) throw new Error('Bitte zuerst den Kontakt ausfüllen.');
                    await kontaktlisteLesen();
                    let q = kListe.find(q => kText(q) === kText(k));
                    if (!q) {
                      q = { ...kNur(k), id: kNeuId() };
                      await kontaktlisteSchreiben([q]);
                    }
                    k.id = q.id;
                    internGeaendert();
                    kontakteZeigen();
                    melde('Der Kontakt steht jetzt in der Kontaktliste.');
                  })
                )
              ])
        )
      );
    })
  );
  const da = new Set(zustand.doc.kontakte.map(k => k.id)),
    frei = kListe.filter(k => !da.has(k.id));
  $('k-wahl').hidden = !frei.length;
  $('k-wahl').replaceChildren(
    el('option', { value: '' }, 'Aus der Kontaktliste wählen'),
    ...frei.map(k => el('option', { value: k.id }, kZeile(k)))
  );
}

/* Die Liste selbst */
const kOffene = () => {
  const m = new Map();
  for (const p of zustand.plaene)
    for (const k of p.kontakte || [])
      if (!kVon(k) && kText(k).trim()) {
        const t = kText(k);
        if (!m.has(t)) m.set(t, { k, nrn: new Set() });
        m.get(t).nrn.add(p.nr);
      }
  return m;
};
/* Dieselbe Liste steht in den Einstellungen und, aus Liste oder Plan geöffnet, in einem Fenster.
   Nicht Gespeichertes bleibt stehen, wenn man die Einstellungen verlässt und zurückkommt. */
let l = [], // so wie sie gerade auf dem Bildschirm steht
  vorher = new Map(); // was davon gespeichert ist
const inhaltVon = k => JSON.stringify(kGanz(k)),
  leer = k => ![...KFELDER, ...KINTERN].some(([f]) => kWert(k, f)),
  geaendertL = () => l.filter(k => !leer(k) && (!vorher.has(k.id) || inhaltVon(vorher.get(k.id)) !== inhaltVon(k))),
  wegL = () => [...vorher.keys()].filter(id => !l.some(k => k.id === id)),
  offen = () => geaendertL().length + wegL().length > 0,
  imFenster = () => $('d-kontakte').open;
// Frisch gelesen, die eigenen, noch nicht gespeicherten Änderungen darüber
async function listeHolen() {
  const meine = new Map(geaendertL().map(k => [k.id, k])),
    weg = wegL();
  await kontaktlisteLesen();
  vorher = new Map(kListe.map(k => [k.id, kGanz(k)]));
  l = kListe.filter(k => !weg.includes(k.id)).map(k => meine.get(k.id) || kGanz(k));
  for (const k of meine.values()) if (!l.includes(k)) l.push(k);
}
const verwerfen = () => {
  l = [...vorher.values()].map(kGanz);
};

const ansicht = { gruppe: 'ort', spalte: 'funktion', ab: false },
  zu = new Set();
try {
  Object.assign(ansicht, JSON.parse(localStorage.getItem('kontaktansicht')));
} catch {
  // unlesbar: es gilt die Vorgabe
}
const ansichtSetzen = neu => {
  Object.assign(ansicht, neu);
  localStorage.setItem('kontaktansicht', JSON.stringify(ansicht));
  zeigen();
};
// Ohne eigene Angabe zählt die Ortschaft der Pläne, in denen der Kontakt steht
const ortAusPlaenen = k => {
    const o = [...new Set(kPlaene(k.id).map(p => (p.ort || '').trim()))].filter(Boolean);
    return o.length > 1 ? 'Mehrere Ortschaften' : o[0] || '';
  },
  ortVon = k => kWert(k, 'ort') || ortAusPlaenen(k),
  spaltenwert = (k, f) => (f === 'plaene' ? String(kPlaene(k.id).length) : f === 'ort' ? ortVon(k) : kWert(k, f)),
  ziffern = t => (t || '').replace(/\D/g, '').replace(/^(0041|41)/, '0');
function sortiert(t) {
  const f = ansicht.spalte;
  return [...t].sort((a, b) => {
    const x = spaltenwert(a, f),
      y = spaltenwert(b, f);
    // Leere Felder immer am Schluss
    return !x - !y || (ansicht.ab ? -1 : 1) * natuerlich(x, y) || natuerlich(kZeile(a), kZeile(b));
  });
}
// [{name, kontakte}]. Neu Erfasstes steht zuoberst, bis es gespeichert ist.
function gruppen(t) {
  const neu = t.filter(k => !vorher.has(k.id)),
    alt = sortiert(t.filter(k => vorher.has(k.id))),
    m = new Map();
  if (!ansicht.gruppe) return [{ kontakte: [...neu, ...alt] }];
  for (const k of alt) {
    const g = ansicht.gruppe === 'ort' ? ortVon(k) : kWert(k, 'funktion');
    m.has(g) ? m.get(g).push(k) : m.set(g, [k]);
  }
  const ohne = ansicht.gruppe === 'ort' ? 'Ohne Ortschaft' : 'Ohne Funktion';
  return [
    ...(neu.length ? [{ name: 'Neu, noch nicht gespeichert', kontakte: neu }] : []),
    ...[...m]
      .sort(([a], [b]) => !a - !b || natuerlich(a, b))
      .map(([name, kontakte]) => ({ name: name || ohne, kontakte }))
  ];
}
const treffer = () => {
  const w = falte($('k-suche').value).split(/\s+/).filter(Boolean);
  return l.filter(k => {
    if (leer(k)) return true;
    const t = falte(
      [
        kZeile(k),
        telefonSuche(k.telefon),
        ortVon(k),
        k.bemerkung,
        ...kPlaene(k.id).map(p => `${p.nr} ${p.name} ${p.strasse}`)
      ].join(' ')
    );
    return w.every(x => t.includes(x));
  });
};
function stand() {
  const g = geaendertL(),
    n = g.length + wegL().length,
    b = new Set(
      g.filter(k => vorher.has(k.id) && kText(vorher.get(k.id)) !== kText(k)).flatMap(k => kPlaene(k.id).map(p => p.nr))
    ).size;
  $('k-ja').disabled = !n;
  $('k-nein').hidden = !imFenster() && !n;
  $('k-nein').textContent = imFenster() ? 'Schliessen' : 'Verwerfen';
  $('k-stand').textContent = [
    n && `${n === 1 ? '1 Änderung' : n + ' Änderungen'} noch nicht gespeichert.`,
    b && `Betrifft ${b === 1 ? '1 Plan' : b + ' Pläne'}.`
  ]
    .filter(Boolean)
    .join(' ');
}
function kontaktzeile(k) {
  const ps = kPlaene(k.id),
    z = ziffern(k.telefon),
    gleich = z.length > 8 ? l.filter(q => q !== k && ziffern(q.telefon) === z) : [];
  const feld = ([f, n]) => {
    const e = el('input', {
      value: k[f] || '',
      ariaLabel: n,
      title: k[f] || '',
      placeholder: f === 'ort' ? ortAusPlaenen(k) : '',
      oninput(e) {
        k[f] = e.target.value;
        stand();
      },
      onchange(e) {
        if (f === 'telefon') e.target.value = k[f] = telefonForm(k[f]);
      }
    });
    if (f === 'ort') e.setAttribute('list', 'k-orte');
    return el(
      'td',
      { className: 'k-' + f },
      e,
      ...(f === 'telefon' && gleich.length
        ? [el('small', {}, 'Gleiche Nummer: ' + gleich.map(q => q.funktion || q.name).join(', '))]
        : [])
    );
  };
  const zeile = el(
    'tr',
    { className: 'k-zeile' },
    ...[...KFELDER, ...KINTERN].map(feld),
    el(
      'td',
      { className: 'k-plaene' },
      ps.length
        ? el(
            'details',
            {},
            el('summary', {}, ps.length === 1 ? '1 Plan' : ps.length + ' Pläne'),
            ...ps.map(p => el('div', {}, `${epNr(p.nr)} ${p.name}`))
          )
        : zustand.plaeneDa
          ? 'keinem'
          : 'wird geladen'
    ),
    el(
      'td',
      { className: 'k-weg' },
      el(
        'button',
        {
          type: 'button',
          // Solange die Pläne noch laden, ist nicht sicher, ob der Kontakt gebraucht wird
          disabled: ps.length > 0 || !zustand.plaeneDa,
          title: ps.length ? 'Wird noch verwendet. Zuerst in den Plänen entfernen.' : 'Aus der Liste entfernen',
          ariaLabel: 'Kontakt aus der Liste entfernen',
          onclick() {
            l = l.filter(q => q !== k);
            zeigen();
          }
        },
        '×'
      )
    )
  );
  zeile.dataset.id = k.id;
  return zeile;
}
function zeigen() {
  const t = treffer(),
    sucht = !!$('k-suche').value.trim();
  $('k-gruppe').value = ansicht.gruppe;
  $('k-sort').value = ansicht.spalte;
  $('k-kopf').replaceChildren(
    ...[...KFELDER, ...KINTERN, ['plaene', 'Verwendet in']].map(([f, n]) => {
      const an = ansicht.spalte === f,
        th = el(
          'th',
          {},
          el(
            'button',
            {
              type: 'button',
              title: 'Nach dieser Spalte sortieren',
              onclick: () => ansichtSetzen({ spalte: f, ab: an && !ansicht.ab })
            },
            n + (an ? (ansicht.ab ? ' ▼' : ' ▲') : '')
          )
        );
      th.setAttribute('aria-sort', an ? (ansicht.ab ? 'descending' : 'ascending') : 'none');
      return th;
    }),
    el('th', {})
  );
  $('k-tab').replaceChildren(
    ...gruppen(t).flatMap(({ name, kontakte }) => {
      if (!name) return kontakte.map(kontaktzeile);
      const auf = sucht || !zu.has(name),
        knopf = el(
          'button',
          {
            type: 'button',
            ariaExpanded: String(auf),
            onclick() {
              zu.has(name) ? zu.delete(name) : zu.add(name);
              zeigen();
            }
          },
          `${auf ? '▾' : '▸'} ${name} (${kontakte.length})`
        );
      return [
        el('tr', { className: 'k-gruppe' }, el('td', { colSpan: 7 }, knopf)),
        ...(auf ? kontakte.map(kontaktzeile) : [])
      ];
    })
  );
  $('k-orte').replaceChildren(
    ...[...new Set([...l.map(k => kWert(k, 'ort')), ...zustand.plaene.map(p => (p.ort || '').trim())])]
      .filter(Boolean)
      .sort(natuerlich)
      .map(value => el('option', { value }))
  );
  $('k-leer').hidden = t.length > 0;
  $('k-leer').textContent = l.length ? 'Kein Kontakt gefunden.' : 'Die Liste ist noch leer.';
  stand();
  const o = kOffene().size;
  $('k-uebernahme').hidden = !o || !!zustand.doc;
  $('k-u-text').textContent =
    o === 1 ? '1 Kontakt steht erst in einem Plan.' : `${o} Kontakte stehen erst in den Plänen.`;
}
// Die Pläne sind fertig geladen: Ortschaften und Verwendung stimmen erst jetzt. Wer schon tippt, bleibt im Feld.
export function kontakteNachfuehren() {
  if (!$('k-inhalt').offsetParent) return;
  const a = document.activeElement,
    id = a.closest('.k-zeile')?.dataset.id,
    feld = id && a.closest('td').className,
    wo = feld && a.selectionStart;
  zeigen();
  const neu = feld && $('k-tab').querySelector(`[data-id="${id}"] .${feld} input`);
  if (!neu) return;
  neu.focus();
  neu.setSelectionRange(wo, wo);
}
// In den Einstellungen steht die Liste direkt auf der Seite
export const kontakteEinstellen = lauf(async () => {
  $('k-einst').append($('k-inhalt'));
  await listeHolen();
  zeigen();
});
async function kontaktlisteOeffnen(zeigeId) {
  await listeHolen();
  const d = $('d-kontakte');
  d.append($('k-inhalt'));
  $('k-suche').value = '';
  if (zeigeId) zu.clear();
  d.showModal();
  zeigen();
  $('k-rahmen').scrollTop = 0;
  const z = zeigeId && [...$('k-tab').children].find(x => x.dataset.id === zeigeId);
  if (z) {
    z.scrollIntoView({ block: 'center' });
    z.querySelectorAll('input')[2].focus();
  }
}
async function speichern() {
  const warAktuell = new Set(zustand.plaene.filter(aktuell).map(p => p.nr)),
    fenster = imFenster();
  $('k-ja').disabled = true;
  try {
    await kontaktlisteSchreiben(geaendertL().map(kGanz), wegL());
    vorher = new Map(kListe.map(k => [k.id, kGanz(k)]));
    verwerfen();
  } finally {
    stand();
  }
  if (fenster) $('d-kontakte').close();
  zustand.plaene.forEach(kontakteAufloesen);
  if (zustand.doc) {
    kontakteAufloesen(zustand.doc);
    kontakteZeigen();
    standZeigen();
  }
  const neu = zustand.plaene.filter(p => warAktuell.has(p.nr) && !aktuell(p)).map(p => p.nr);
  if (!zustand.doc) await listeLaden();
  if (!fenster) zeigen();
  if (!neu.length) {
    melde('Kontaktliste gespeichert.');
    return;
  }
  const text = `Gespeichert. ${neu.length === 1 ? '1 veröffentlichter Plan zeigt' : neu.length + ' veröffentlichte Pläne zeigen'} noch die alten Angaben und ${neu.length === 1 ? 'muss' : 'müssen'} neu veröffentlicht werden: ${neu.map(n => epNr(n)).join(', ')}.`;
  if (zustand.doc) {
    await frage(text, 'Verstanden');
    return;
  }
  if (await frage(text, neu.length === 1 ? 'Diesen Plan auswählen' : 'Diese Pläne auswählen')) {
    if (!fenster) await parent.Huelle.zeige('einsatzplan');
    filterWeg();
    gewaehlt.clear();
    neu.forEach(n => gewaehlt.add(n));
    liste();
    $('serie').scrollIntoView({ block: 'nearest' });
    melde('Ausgewählt. Klicke auf «Karten aktualisieren und veröffentlichen».');
  }
}
// Kontakte, die erst in den Plänen stehen, in die Liste aufnehmen und dort verknüpfen. Am Inhalt der Pläne ändert sich nichts.
async function kontakteUebernehmen() {
  await listeLaden();
  const m = kOffene(),
    ids = new Map(),
    neu = [];
  for (const [t, { k }] of m) {
    let q = kListe.find(q => kText(q) === t);
    if (!q) {
      q = { ...kNur(k), id: kNeuId() };
      neu.push(q);
    }
    ids.set(t, q.id);
  }
  if (neu.length) await kontaktlisteSchreiben(neu);
  const daten = await unter('daten'),
    nrn = new Set([...m.values()].flatMap(x => [...x.nrn]));
  const f = await reihe(
    'Kontakte verknüpfen',
    zustand.plaene.filter(p => nrn.has(p.nr)),
    async ({ nr }) => {
      const p = JSON.parse(await lies(daten, dateiname(nr)));
      let n = 0;
      for (const k of p.kontakte || [])
        if (!kVon(k) && ids.has(kText(k))) {
          k.id = ids.get(kText(k));
          n++;
        }
      if (n) await schreibe(daten, dateiname(nr), JSON.stringify(p));
    }
  );
  await listeLaden();
  bericht(f, `${neu.length === 1 ? '1 Kontakt' : neu.length + ' Kontakte'} in die Liste übernommen.`);
}
// Beim ersten Öffnen kommen alle bestehenden Kontakte von selbst in die Liste. Nur solange noch kein Plan auf eine Liste verweist,
// sonst entstünde bei noch nicht synchronisiertem Google Drive eine zweite.
export async function kontakteErstmals() {
  if (kFehlt && kOffene().size && !zustand.plaene.some(p => (p.kontakte || []).some(k => k.id)))
    await kontakteUebernehmen();
}

export function einrichten() {
  $('k-wahl').onchange = e => {
    const q = kListe.find(k => k.id === e.target.value);
    if (!q) return;
    zustand.doc.kontakte.push(kNur(q));
    kontakteZeigen();
    dirty();
  };

  $('b-kliste').onclick = lauf(() => kontaktlisteOeffnen());

  $('k-suche').oninput = zeigen;
  $('k-gruppe').onchange = e => ansichtSetzen({ gruppe: e.target.value });
  $('k-sort').onchange = e => ansichtSetzen({ spalte: e.target.value, ab: false });
  $('k-neu').onclick = () => {
    $('k-suche').value = '';
    const k = kGanz({ id: kNeuId() });
    l.unshift(k);
    zu.delete('Neu, noch nicht gespeichert');
    zeigen();
    $('k-tab').querySelector(`[data-id="${k.id}"] input`).focus();
  };
  const d = $('d-kontakte'),
    schliessen = lauf(async () => {
      if (offen() && !(await frage('Nicht gespeicherte Änderungen verwerfen?', 'Verwerfen'))) return;
      verwerfen();
      imFenster() ? d.close() : zeigen();
    });
  $('k-nein').onclick = schliessen;
  d.oncancel = e => {
    e.preventDefault();
    schliessen();
  };
  $('k-u').onclick = lauf(async () => {
    if (offen()) throw new Error('Bitte zuerst die Änderungen in der Liste speichern.');
    const fenster = imFenster();
    if (fenster) d.close();
    await kontakteUebernehmen();
    await (fenster ? kontaktlisteOeffnen() : kontakteEinstellen());
  });
  $('k-ja').onclick = lauf(speichern);
}
