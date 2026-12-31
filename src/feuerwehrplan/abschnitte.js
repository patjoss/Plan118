/* ---------- Funkkanäle und Abschnitte ----------
   Ein Kanal gehört zu einer Organisation oder Aufgabe (doc.funk). Ein Abschnitt (doc.abschnitte) kann einen davon
   benutzen, muss aber nicht. In älteren Plänen war beides dieselbe Zeile: Diese werden hier aufgeteilt, die ids bleiben. */
import { blattReiter } from './blaetter.js';
import { eigenschaften } from './eigenschaften.js';
import { ausw, haken, knopf } from '../gemeinsam/felder.js';
import { doppelt, zoomFuer } from './geometrie.js';
import { $, el, heute, melde, neueId } from './grund.js';
import { nrFreigeben, nrReservieren } from './nummern.js';
import { merke, neuesBlatt, oeffne, planTitel } from './plan.js';
import { epListe, eps, lies, plaene } from './planliste.js';
import { elementName, falte } from './plansuche.js';
import { dirty, selbst } from './werkzeug.js';
import { waehle } from './zeichenflaeche/auswahl.js';
import { male } from './zeichenflaeche/schirm.js';
import { zustand } from './zustand.js';
import { fpNr } from '../teile/organisation.js';
import { SYM } from '../teile/signaturen.js';

export const FUNK = [
    ['Einsatzleitung', ''],
    ['Feuerwehr', ''],
    ['Polizei', ''],
    ['Sanität', '']
  ],
  funkVorlage = () => (zustand.einst.funkvorlage?.length ? zustand.einst.funkvorlage : FUNK);
const istAbschnitt = n => /abschnitt|wassertransport/i.test(n || '');
export function abschnitteVonPlan(p) {
  if (p.abschnitte) return p.abschnitte;
  const benutzt = new Set([...p.elemente.map(e => e.abschnitt), ...p.blaetter.flatMap(b => b.abschnitte || [])]);
  return (p.funk || [])
    .filter(f => f.name && (benutzt.has(f.id) || istAbschnitt(f.name)))
    .map(f => ({ id: f.id, name: f.name, funk: (f.kanal || '').trim() ? f.id : '' }));
}
export function neuerFunk() {
  const funk = funkVorlage().map(([name, kanal]) => ({ id: neueId(), name, kanal }));
  return {
    funk,
    abschnitte: funk.filter(f => istAbschnitt(f.name)).map(f => ({ id: f.id, name: f.name, funk: f.id }))
  };
}
export const abschnittName = id => zustand.doc.abschnitte.find(a => a.id === id)?.name || '';
export const abschnittTitel = n => (istAbschnitt(n) ? n : 'Abschnitt ' + n.replace(/^FW /, '')); // «Abschnitt Nord» nicht doppelt nennen
const zeileWeg = (was, f) =>
  el(
    'button',
    { type: 'button', className: 'weg', title: was + ' entfernen', ariaLabel: was + ' entfernen', onclick: f },
    '×'
  );
export function funkZeigen() {
  $('funk').replaceChildren(
    ...entwurf.funk.map((z, i) =>
      el(
        'div',
        { className: 'funkz' },
        el('input', {
          value: z.name,
          placeholder: 'z. B. Feuerwehr, Polizei, Sanität',
          ariaLabel: 'Organisation oder Aufgabe',
          oninput(e) {
            z.name = e.target.value;
            abschnittListe();
          }
        }),
        el('input', {
          value: z.kanal,
          placeholder: 'Kanal',
          ariaLabel: 'Kanal',
          oninput(e) {
            z.kanal = e.target.value;
            abschnittListe();
          }
        }),
        zeileWeg('Kanal', () => {
          entwurf.funk.splice(i, 1);
          for (const a of entwurf.abschnitte) if (a.funk === z.id) a.funk = '';
          funkZeigen();
        })
      )
    )
  );
  abschnittListe();
}
export function abschnittListe() {
  $('abschnitte').replaceChildren(
    ...entwurf.abschnitte.map((a, i) =>
      el(
        'div',
        { className: 'funkz' },
        el('input', {
          value: a.name,
          placeholder: 'z. B. Abschnitt 1, Wassertransport',
          ariaLabel: 'Name des Abschnitts',
          oninput(e) {
            a.name = e.target.value;
          }
        }),
        el(
          'select',
          {
            ariaLabel: 'Funkkanal des Abschnitts',
            onchange(e) {
              a.funk = e.target.value;
            }
          },
          el('option', { value: '' }, 'Kein eigener Kanal'),
          ...entwurf.funk
            .filter(z => z.name || z.kanal)
            .map(z =>
              el(
                'option',
                { value: z.id, selected: z.id === a.funk },
                [z.kanal && 'Kanal ' + z.kanal, z.name].filter(Boolean).join(', ')
              )
            )
        ),
        zeileWeg('Abschnitt', () => {
          entwurf.abschnitte.splice(i, 1);
          abschnittListe();
        })
      )
    )
  );
}

/* ---------- Was ist auf welchem Blatt zu sehen? ----------
   Reihenfolge: ausdrücklich eingeschaltet (b.an) oder ausgeblendet (b.aus), dann «nur auf einem Blatt», dann der Abschnitt. */
export function sichtbar(e, b) {
  if (doppelt(e, b) || b.aus.includes(e.id)) return 0;
  if (b.an?.includes(e.id)) return 1;
  if (e.nurBlatt && e.nurBlatt !== b.id) return 0;
  return !b.abschnitte || !e.abschnitt || b.abschnitte.includes(e.abschnitt) ? 1 : b.blass ? 0.28 : 0;
}
function setzeSicht(e, b, an) {
  // Aus «nur auf einem Blatt» wird die ausdrückliche Auswahl
  if (e.nurBlatt) {
    for (const x of zustand.doc.blaetter)
      if (x.id !== e.nurBlatt && !x.an?.includes(e.id) && !x.aus.includes(e.id)) x.aus.push(e.id);
    e.nurBlatt = '';
  }
  b.aus = b.aus.filter(i => i !== e.id);
  b.an = (b.an || []).filter(i => i !== e.id);
  if (!an) b.aus.push(e.id);
  else if (sichtbar(e, b) !== 1) b.an.push(e.id);
}
function ueberallZeigen(e) {
  e.nurBlatt = '';
  for (const b of zustand.doc.blaetter) setzeSicht(e, b, true);
}
function nurHierZeigen(e) {
  for (const b of zustand.doc.blaetter) {
    b.aus = b.aus.filter(i => i !== e.id);
    b.an = (b.an || []).filter(i => i !== e.id);
  }
  e.nurBlatt = zustand.blatt.id;
  if (sichtbar(e, zustand.blatt) !== 1) zustand.blatt.an.push(e.id);
}
const elementTitel = e =>
  e.art === 'text'
    ? `Text «${(e.text || '').split('\n')[0]}»`
    : e.text && e.art !== 'sym'
      ? `${elementName(e)} «${e.text}»`
      : elementName(e);
/* Eine Zeile pro Blatt mit Häkchen, dazu «Alle» und «Nur dieses» */
export function sichtFelder(l) {
  const bs = zustand.doc.blaetter,
    an = b => l.filter(e => sichtbar(e, b) === 1).length,
    alle = bs.every(b => an(b) === l.length) && !l.some(e => e.nurBlatt),
    nur =
      l.every(e => sichtbar(e, zustand.blatt) === 1) &&
      bs.every(b => b === zustand.blatt || !an(b)) &&
      (bs.length > 1 || l.every(e => e.nurBlatt));
  const tu = f => {
      merke();
      for (const e of l) f(e);
      if (!l.some(e => sichtbar(e, zustand.blatt))) waehle(null);
      else eigenschaften();
      male();
    },
    w = (t, p, f) => el('button', { type: 'button', ariaPressed: String(p), onclick: () => tu(f) }, t);
  return el(
    'section',
    { className: 'sicht' },
    el('h3', {}, 'Zu sehen auf'),
    el(
      'div',
      { className: 'seg', role: 'group', ariaLabel: 'Zu sehen auf' },
      w('Allen Blättern', alle, ueberallZeigen),
      w('Nur auf diesem', nur, nurHierZeigen)
    ),
    ...(bs.length > 1
      ? bs.map(b => {
          const n = an(b),
            k = haken(b.titel + (b === zustand.blatt ? ' (offen)' : ''), n === l.length, v =>
              tu(e => setzeSicht(e, b, v))
            );
          k.firstChild.indeterminate = n > 0 && n < l.length;
          return k;
        })
      : [
          el(
            'p',
            { className: 'klein' },
            nur
              ? 'Auf neuen Blättern erscheint es nicht.'
              : 'Es gibt erst dieses Blatt. Auf neuen Blättern erscheint es ebenfalls.'
          )
        ]),
    ...(zustand.doc.abschnitte.length ? [abschnittWahl(l)] : [])
  );
}
function abschnittWahl(l) {
  const gleich = l.every(e => (e.abschnitt || '') === (l[0].abschnitt || ''));
  return ausw(
    'Gehört zum Abschnitt',
    [
      ...(gleich ? [] : [['-', 'verschieden']]),
      ['', 'Keinem'],
      ...zustand.doc.abschnitte.filter(a => a.name).map(a => [a.id, a.name])
    ],
    gleich ? l[0].abschnitt || '' : '-',
    v => {
      if (v === '-') return;
      merke();
      for (const e of l) e.abschnitt = v;
      eigenschaften();
      male();
    }
  );
}
/* Dasselbe vom Blatt aus: welche Abschnitte, und was ist hier ausgeblendet? */
export function blattSichtFelder(b) {
  const neu = (k, v) => {
      merke();
      b[k] = v;
      eigenschaften();
      male();
    },
    ab = zustand.doc.abschnitte.filter(a => a.name),
    w = (t, p, f) => el('button', { type: 'button', ariaPressed: String(p), onclick: f }, t),
    fehlt = zustand.doc.elemente.filter(e => !doppelt(e, b) && sichtbar(e, b) !== 1);
  return [
    el(
      'section',
      { className: 'sicht' },
      el('h3', {}, 'Auf diesem Blatt'),
      ...(ab.length
        ? [
            el(
              'div',
              { className: 'seg', role: 'group', ariaLabel: 'Abschnitte auf diesem Blatt' },
              w('Alle Abschnitte', !b.abschnitte, () => neu('abschnitte', null)),
              w('Nur gewählte', !!b.abschnitte, () => b.abschnitte || neu('abschnitte', []))
            ),
            ...(b.abschnitte
              ? [
                  ...ab.map(a =>
                    haken(a.name, b.abschnitte.includes(a.id), v =>
                      neu('abschnitte', v ? [...b.abschnitte, a.id] : b.abschnitte.filter(x => x !== a.id))
                    )
                  ),
                  el('p', { className: 'klein' }, 'Was zu keinem Abschnitt gehört, ist immer zu sehen.'),
                  haken('Übrige Abschnitte blass zeigen', b.blass, v => neu('blass', v))
                ]
              : [])
          ]
        : []),
      fehlt.length
        ? el(
            'details',
            {},
            el(
              'summary',
              {},
              fehlt.length === 1
                ? '1 Element ist hier nicht zu sehen'
                : `${fehlt.length} Elemente sind hier nicht zu sehen`
            ),
            ...fehlt.map(e =>
              el(
                'div',
                { className: 'fehlt' },
                el('span', {}, elementTitel(e)),
                knopf('Zeigen', () => {
                  merke();
                  setzeSicht(e, b, true);
                  eigenschaften();
                  male();
                })
              )
            ),
            ...(fehlt.length > 1
              ? [
                  knopf('Alle zeigen', () => {
                    merke();
                    for (const e of fehlt) setzeSicht(e, b, true);
                    eigenschaften();
                    male();
                  })
                ]
              : [])
          )
        : el('p', { className: 'klein' }, 'Alles ist hier zu sehen.')
    )
  ];
}

/* ---------- Verbindung zum Einsatzplan ----------
   Jeder Feuerwehrplan gehört zum Einsatzplan mit derselben Nummer. Name und Adresse kommen von dort. */
export const epZum = async nr => {
  try {
    return JSON.parse((await lies(await zustand.wurzel.getDirectoryHandle('daten'), `EP_${nr}.json`)) || 'null');
  } catch (e) {
    if (e.name === 'NotFoundError') return null;
    throw e;
  }
};
const EP_FELDER = ['name', 'strasse', 'ort'];
export async function epAbgleich() {
  const p = zustand.doc,
    z = $('verbindung');
  z.hidden = true;
  const ep = await epZum(p.nr);
  if (zustand.doc !== p) return;
  if (!ep) {
    z.replaceChildren(
      el('span', {}, `Zu diesem Feuerwehrplan gibt es noch keinen Einsatzplan mit der Nummer ${p.nr}.`)
    );
    z.hidden = false;
    return;
  }
  if (EP_FELDER.every(k => (ep[k] || '') === (p[k] || ''))) return;
  z.replaceChildren(
    el('span', {}, `Im Einsatzplan steht jetzt: ${[ep.name, ep.strasse, ep.ort].filter(Boolean).join(', ')}.`),
    el(
      'button',
      {
        type: 'button',
        onclick() {
          merke();
          for (const k of EP_FELDER) p[k] = ep[k] || '';
          z.hidden = true;
          planTitel();
          male();
          melde('Aus dem Einsatzplan übernommen.');
        }
      },
      'Übernehmen'
    )
  );
  z.hidden = false;
}
// mehr: Gezeichnetes und Blätter aus einer importierten Vorlage
export async function planAusEp(ep, { funk, abschnitte, mehr }, zeichen = true) {
  const uid = crypto.randomUUID();
  await nrReservieren(ep.nr, uid);
  const o = ep.karte.symbole.find(s => s.typ === 'objekt') || ep.karte,
    k = { lon: o.lon, lat: o.lat, zoom: zoomFuer(2000, o.lat) };
  const elemente = zeichen
    ? ep.karte.symbole
        .filter(s => SYM[s.typ])
        .map(({ typ, lon, lat, rot, l, b }) => ({
          id: neueId(),
          abschnitt: '',
          art: 'sym',
          typ,
          lon,
          lat,
          rot: rot || 0,
          ...(l ? { l, b } : {})
        }))
    : [];
  const da = new Set(abschnitte.map(a => a.id)),
    nurDa = id => (da.has(id) ? id : '');
  elemente.push(...(mehr?.elemente || []).map(e => ({ ...e, abschnitt: nurDa(e.abschnitt) })));
  const blaetter = (mehr?.blaetter || []).map(b => {
    const l = b.abschnitte.filter(id => da.has(id));
    return neuesBlatt(b.titel, k, l.length ? l : null);
  });
  oeffne(
    {
      schema: 1,
      uid,
      nr: ep.nr,
      name: ep.name || '',
      strasse: ep.strasse || '',
      ort: ep.ort || '',
      funk,
      abschnitte,
      elemente,
      blaetter: blaetter.length ? blaetter : [neuesBlatt('Schadenplatzorganisation', k)],
      freigabe: null,
      gezeichnet: '',
      datum: heute(),
      revision: 0
    },
    true
  );
  dirty();
  if (await selbst.jetzt()) await nrFreigeben(ep.nr, uid);
}

/* ---------- Neuer Plan, Objekt und Funk ---------- */
export let entwurf = null;
export async function neuDialog(bestehend, vorgabe) {
  entwurf = bestehend
    ? {
        ...structuredClone({
          nr: zustand.doc.nr,
          name: zustand.doc.name,
          strasse: zustand.doc.strasse,
          ort: zustand.doc.ort,
          funk: zustand.doc.funk,
          abschnitte: zustand.doc.abschnitte
        }),
        da: true
      }
    : { ep: null, ...neuerFunk(), ...vorgabe };
  $('neu-titel').textContent = bestehend ? 'Objekt, Funk und Abschnitte' : 'Neuer Feuerwehrplan';
  $('n-ok').textContent = bestehend ? 'Übernehmen' : 'Anlegen';
  $('neu-ep').hidden = $('neu-zeichen').hidden = !!bestehend;
  const ep = bestehend && (await epZum(zustand.doc.nr)),
    f = $('f-neu').elements;
  $('neu-objekt').hidden = !bestehend || !!ep;
  $('neu-aus').hidden = !ep;
  if (ep)
    $('neu-aus').textContent =
      `${fpNr(zustand.doc.nr)} ${zustand.doc.name}, ${zustand.doc.strasse}, ${zustand.doc.ort}. Name und Adresse kommen aus dem Einsatzplan.`;
  if (bestehend) for (const k of EP_FELDER) f[k].value = entwurf[k];
  $('n-ep').value = '';
  funkZeigen();
  $('n-ok').disabled = !bestehend; // bis ein Einsatzplan gewählt ist
  $('d-neu').showModal();
  if (!bestehend) {
    await epListe();
    if (vorgabe?.nr) {
      $('n-ep').value = vorgabe.nr;
      // Gibt es den Feuerwehrplan schon, steht dort «Öffnen», und nichts ist gewählt
      if (!plaene.some(p => p.nr === vorgabe.nr)) entwurf.ep = eps.find(p => p.nr === vorgabe.nr) || null;
      if (!eps.some(p => p.nr === vorgabe.nr)) $('n-ep').value = '';
    }
    epZeigen();
    $('n-ep').focus();
  }
}
export function epZeigen() {
  const w = falte($('n-ep').value).split(/\s+/).filter(Boolean),
    da = new Map(plaene.map(p => [p.nr, p])),
    l = (eps || []).filter(p => w.every(x => falte([p.nr, p.name, p.strasse, p.ort].join(' ')).includes(x)));
  $('ep-liste').replaceChildren(
    ...l.slice(0, 40).map(p => {
      const fp = da.get(p.nr);
      return el(
        'button',
        {
          type: 'button',
          ariaPressed: String(entwurf.ep === p),
          onclick() {
            if (fp) {
              $('d-neu').close();
              return oeffne(structuredClone(fp), false);
            }
            entwurf.ep = p;
            epZeigen();
          }
        },
        el('b', {}, p.nr),
        el('span', {}, p.name || 'Ohne Name', el('small', {}, [p.strasse, p.ort].filter(Boolean).join(', '))),
        ...(fp ? [el('em', {}, 'Öffnen')] : [])
      );
    }),
    ...(l.length
      ? []
      : [
          el(
            'p',
            { className: 'klein' },
            eps?.length
              ? 'Kein Einsatzplan passt dazu.'
              : 'Es gibt noch keinen Einsatzplan. Ein Feuerwehrplan gehört immer zu einem.'
          )
        ])
  );
  $('n-ok').disabled = !entwurf.da && !entwurf.ep;
}
export async function neuFertig() {
  const funk = entwurf.funk.filter(z => z.name.trim() || z.kanal.trim()),
    abschnitte = entwurf.abschnitte.filter(a => a.name.trim());
  if (!entwurf.da) {
    if (!entwurf.ep) throw new Error('Bitte zuerst einen Einsatzplan wählen.');
    $('d-neu').close();
    return planAusEp(entwurf.ep, { funk, abschnitte, mehr: entwurf.mehr }, $('n-sym').checked);
  }
  const w = {};
  if (!$('neu-objekt').hidden) {
    const f = $('f-neu').elements;
    for (const k of EP_FELDER) w[k] = f[k].value.trim();
    if (!w.name || !w.strasse || !w.ort) throw new Error('Bitte Objekt, Strasse und Ort ausfüllen.');
  }
  merke();
  Object.assign(zustand.doc, w, { funk, abschnitte });
  const da = new Set(abschnitte.map(a => a.id));
  for (const e of zustand.doc.elemente) if (e.abschnitt && !da.has(e.abschnitt)) e.abschnitt = '';
  for (const b of zustand.doc.blaetter) if (b.abschnitte) b.abschnitte = b.abschnitte.filter(i => da.has(i));
  $('d-neu').close();
  planTitel();
  blattReiter();
  eigenschaften();
  male();
}
