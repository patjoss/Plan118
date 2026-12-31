/* ---------- Karten im Formular ----------
   Jeder Teil ist eine Karte mit Symbol und Kurzinhalt. Offen ist immer nur eine, pro Blatt gemerkt. */
import { aufbau, einfuegen, typName } from './aufbau.js';
import { alleKarten, merke, umnummerieren } from './bearbeiten.js';
import { kartenStart, linkFeld } from './bedienung.js';
import { stammSpeichern } from './bestand.js';
import { $, datumCH, el, klon, knopf, lauf, melde, neueId, oeffneDatei } from './grund.js';
import { eigenesBild, malKarte } from './karte/bild.js';
import { karteBearbeiten } from './karte/editor.js';
import { waldkarteErneuern, waldkarteStand, waldkarteWaehlen } from './karte/waldkarte.js';
import { FORMATE } from './seiten.js';
import { abfrage, eintrag, wert } from './stammwerte.js';
import { rtLeiste, textLeiste, textfeld } from './textfeld.js';
import { ABSCHNITTE, VORLAGEN, absch } from './vorlagen.js';
import { waehle } from './vorschau.js';
import { zustand } from './zustand.js';
import { griff, reihe, weg } from './sortieren.js';
import { tabellenFeld } from './tabellenfeld.js';
import { epMalen, zuteilungFeld } from './zuteilung.js';

const BILD = {
  ort: 'M12 21.5c4-5 6.5-8 6.5-11.5a6.5 6.5 0 0 0-13 0C5.5 13.5 8 16.5 12 21.5ZM12 7.5v5M9.5 10h5',
  titel: 'M5 5h14M12 5v14M9 19h6',
  karte: 'm9 4-6 2.5v13.5l6-2.5 6 2.5 6-2.5V4l-6 2.5ZM9 4v13.5M15 6.5V20',
  kennzahlen: 'M4 20h16M7 16v-5M12 16V6M17 16v-8',
  funk: 'M8 9h8v12H8ZM10 9V3M11 13h2M11 16h2',
  kontakt: 'M6.5 3.5 9.5 4l1 4-2 1.5a12 12 0 0 0 6 6l1.5-2 4 1 .5 3a2 2 0 0 1-2 2.5A16 16 0 0 1 4 5.5a2 2 0 0 1 2.5-2Z',
  haken: 'M4 6h3v3H4ZM4 14h3v3H4ZM11 7.5h9M11 15.5h9',
  nummern: 'M5 5v5M4 14h2.5L4 18h2.5M11 7.5h9M11 16h9',
  punkte: 'M5 7.5h.1M5 12h.1M5 16.5h.1M10 7.5h10M10 12h10M10 16.5h10',
  text: 'M4 6h16M4 10.5h16M4 15h16M4 19.5h9',
  zeilen: 'M4 5h16v14H4ZM4 10h16M4 14.5h16',
  tabelle: 'M4 5h16v14H4ZM4 10h16M10 5v14M15 10v9',
  bilder: 'M4 5h16v14H4ZM4 16l5-5 4 4 2.5-2.5L20 17M15 9h.1',
  link: 'M4 4h6v6H4ZM14 4h6v6h-6ZM4 14h6v6H4ZM14 14h2.5v2.5H14ZM18 18h2v2h-2Z',
  darstellung: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4',
  versionen: 'M12 7v5l3.5 2M4.5 12a7.5 7.5 0 1 0 2.5-5.6M4 4v4h4',
  dok: 'M6 3h8l4 4v14H6ZM14 3v4h4M9 12h6M9 16h6',
  seite1: 'M5 3h14v18H5ZM5 8h14M9 12h6',
  blatt: 'M6 3h8l4 4v14H6ZM9 11h6M9 14.5h6M9 18h4',
  schluss: 'M5 21V4h13l-3 4.5 3 4.5H5'
};
export const bildVonArt = (k, klasse = '') => {
  const e = el('span', { className: 'symbol ' + klasse, ariaHidden: 'true' });
  e.innerHTML = `<svg viewBox="0 0 24 24"><path d="${BILD[k] || BILD.text}"/></svg>`;
  return e;
};
export const klar = (t, n = 70) => {
  const s = abfrage(zustand.doc)
    .text(String(t ?? ''))
    .replace(/\*\*|!!/g, '')
    .split('\n')
    .map(z => z.replace(/^(# |- |> |\[[^\]]*\] ?)/, '').trim())
    .filter(Boolean)
    .join(' · ');
  return s.length > n ? s.slice(0, n - 1) + '…' : s;
};
export const auf = new Map();
export function fk(id, { titel, kurz = () => '', bild, rot, reihe }, ...inhalt) {
  const an = auf.get(zustand.wahl) === id,
    t = el('h3', {}, titel()),
    k = el('small', {}, kurz()),
    c = el('section', {
      className: 'fk' + (rot ? ' rot' : '') + (an ? '' : ' zu') + (reihe ? ' reihe' : ''),
      'data-feld': id
    });
  const kopf = el(
    'header',
    {
      onclick(e) {
        if (!e.target.closest('.griff,.weg')) karteAuf(id, c.classList.contains('zu'));
      }
    },
    reihe && griff(...reihe),
    bildVonArt(bild, rot ? 'rot' : ''),
    el('div', {}, t, k),
    reihe && weg(...reihe),
    el(
      'button',
      { type: 'button', className: 'auf', ariaLabel: titel() + ' auf- und zuklappen', ariaExpanded: String(an) },
      '⌄'
    )
  );
  c._kopf = () => {
    t.textContent = titel() || 'Ohne Titel';
    k.textContent = kurz();
  };
  if (reihe) c._zieh = reihe;
  c.append(kopf, el('div', { className: 'fk-inhalt', hidden: !an }, ...inhalt.filter(Boolean)));
  return c;
}
// Die Karte mit Titel und Einleitung eines Bausteins ist immer offen und hat keinen Pfeil
export const klappbar = () => $('f-form').querySelectorAll('.fk:not(.kopfkarte)');
function karteAuf(id, an = true) {
  auf.set(zustand.wahl, an ? id : '');
  for (const c of klappbar()) {
    const o = an && c.dataset.feld === id;
    c.classList.toggle('zu', !o);
    c.lastElementChild.hidden = !o;
    c.querySelector('.auf').ariaExpanded = String(o);
    if (o && c.getBoundingClientRect().top < $('f-form').getBoundingClientRect().top)
      c.scrollIntoView({ block: 'start' });
  }
}
/* Öffnet die Karte zu einem Feld und setzt die Schreibmarke hinein */
export function zeigFeld(f) {
  const z = $('f-form').querySelector(`[data-feld="${f}"]`);
  if (!z) return;
  const c = z.closest('.fk');
  if (c && c.classList.contains('zu')) karteAuf(c.dataset.feld);
  (c || z).scrollIntoView({ block: c && c.offsetHeight > 400 ? 'start' : 'center' });
  const raum = z.matches('.fk') ? z.lastElementChild : z;
  (raum.matches('input,textarea,select,.rt')
    ? raum
    : raum.querySelector('.rt') || raum.querySelector('input:not([type=checkbox],[type=radio]),select,button')
  )?.focus({ preventScroll: true });
}
/* ---------- Felder ---------- */
export const feld = (name, o, k, { mehr, arten, platz = '', f, typ, klasse = '', id, stumm, attr = {} } = {}) => {
  const setze = v => {
    merke(name + k + zustand.wahl + (o.titel || '') + (id || ''));
    o[k] = v;
    f?.();
  };
  let e;
  if (mehr) {
    e = textfeld(o[k], setze, { name, arten, platz });
    if (id) e.dataset.feld = id;
    return el('div', { className: 'lab ' + klasse }, !stumm && el('span', {}, name), e);
  }
  e = el('input', {
    value: o[k] ?? '',
    placeholder: platz || (stumm ? name : ''),
    ...(typ ? { type: typ } : {}),
    ...(stumm ? { ariaLabel: name } : {}),
    ...attr,
    oninput() {
      setze(e.value);
    }
  });
  if (!typ) e.addEventListener('focus', () => textLeiste(e));
  if (id) e.dataset.feld = id;
  if (stumm) {
    e.classList.add(...klasse.split(' ').filter(Boolean));
    return e;
  }
  return el('label', { className: klasse }, name, e);
};
export const haken = (name, an, f) =>
  el(
    'label',
    { className: 'ck' },
    el('input', {
      type: 'checkbox',
      checked: !!an,
      onchange(e) {
        merke();
        f(e.target.checked);
        formular();
      }
    }),
    name
  );
const wahlfeld = (name, opt, w, f, neu = true) =>
  el(
    'label',
    {},
    name,
    el(
      'select',
      {
        onchange(e) {
          merke();
          f(e.target.value);
          if (neu) formular();
        }
      },
      ...opt.map(([v, t]) => el('option', { value: v, selected: v === w }, t))
    )
  );
const seg = (name, opt, w, f) =>
  el(
    'div',
    { className: 'lab' },
    el('span', {}, name),
    el(
      'div',
      { className: 'seg', role: 'group', ariaLabel: name },
      ...opt.map(([v, t]) =>
        knopf(
          t,
          () => {
            if (v === w) return;
            merke();
            f(v);
            formular();
          },
          { ariaPressed: String(v === w) }
        )
      )
    )
  );
export const zeile = (...k) => el('div', { className: 'zeile' }, ...k);
export const dazu = (t, f) =>
  knopf(
    '+ ' + t,
    () => {
      merke();
      f();
      formular();
    },
    { className: 'dazu' }
  );
const DARSTELLUNG = [
    ['haken', 'Abhaken'],
    ['nummern', 'Nummeriert'],
    ['punkte', 'Punkte'],
    ['text', 'Fliesstext']
  ],
  ICONS = [
    ['', 'Keines'],
    ['uhr', 'Uhr'],
    ['warn', 'Warnung'],
    ['info', 'Info']
  ];
function abschnitte(l) {
  return [
    ...l.map((a, i) =>
      fk(
        'a' + i,
        {
          titel: () => klar(a.titel) || 'Ohne Titel',
          kurz: () => klar(a.text) || 'Noch leer, erscheint nicht',
          bild: a.art,
          rot: a.farbe === 'rot',
          reihe: [l, i, 'Abschnitt']
        },
        feld('Titel', a, 'titel', { id: 't' + i }),
        feld('Eine Zeile pro Punkt', a, 'text', { mehr: 3, arten: a.art, id: 'x' + i, platz: 'Hier schreiben' }),
        el(
          'div',
          { className: 'zeile segs' },
          seg('Darstellung', DARSTELLUNG, a.art, v => (a.art = v)),
          seg(
            'Balken',
            [
              ['schwarz', 'Schwarz'],
              ['rot', 'Rot']
            ],
            a.farbe || 'schwarz',
            v => (a.farbe = v)
          ),
          seg('Symbol', ICONS, a.icon || '', v => (a.icon = v))
        )
      )
    ),
    el(
      'div',
      { className: 'neu' },
      el('b', {}, 'Abschnitt hinzufügen'),
      el(
        'div',
        {},
        ...Object.keys(ABSCHNITTE).map(n =>
          knopf('+ ' + n, () => {
            merke();
            l.push(absch(n));
            auf.set(zustand.wahl, 'a' + (l.length - 1));
            formular();
            zeigFeld('x' + (l.length - 1));
          })
        )
      )
    )
  ];
}
// Standard-Rahmen der Karte, Höhe geteilt durch Breite
export function rahmen(b) {
  if (!b) return (+zustand.doc.seite1.hoehe || 71) / 160;
  if (b.typ !== 'karte') return (+b.hoehe || (b.neueSeite === false ? 80 : 94)) / 160;
  const [w, h, m] = FORMATE[b.format];
  return (h - 19 - (m === 25 ? 57 : 49) - 8) / (w - 2 * m);
}
const papier = b => (b?.typ === 'karte' ? FORMATE[b.format][0] - 2 * FORMATE[b.format][2] : 160);
function kartenFeld(o, v, mm, titel) {
  const k = o.karte,
    c = k && el('canvas', { className: 'mini', onclick: () => lauf(bearbeite)() });
  if (c) {
    c.width = 640;
    c.height = Math.round(640 * v);
    malKarte(c.getContext('2d'), k, c.width, c.height, 640 / mm);
  }
  const setze = n => {
      if (!n) return;
      merke();
      o.karte = n;
      formular();
    },
    bearbeite = async () => setze(await karteBearbeiten(o.karte, v, titel, mm));
  const letzte = alleKarten(zustand.doc).find(k => !k.eigen);
  return fk(
    'karte',
    {
      titel: () => 'Karte',
      kurz: () =>
        k
          ? klar(o.legende) ||
            (k.wald
              ? 'Karte aus «Waldbrandkarten»'
              : k.eigen
                ? 'Eigenes Bild'
                : 'Karte mit ' + (k.el.length === 1 ? '1 Zeichen' : k.el.length + ' Zeichen'))
          : 'Noch keine Karte',
      bild: 'karte'
    },
    c,
    k?.wald && waldHinweis(k, v, mm, setze),
    zeile(
      k
        ? knopf('Bearbeiten', lauf(bearbeite), { className: 'haupt' })
        : knopf(
            'Karte einfügen',
            lauf(async () =>
              setze(
                await karteBearbeiten(
                  {
                    ...kartenStart(letzte),
                    b: letzte?.b || 1200,
                    basis: letzte?.basis || 'av',
                    parzellen: !!letzte && letzte.parzellen !== false,
                    el: []
                  },
                  v,
                  titel,
                  mm
                )
              )
            ),
            { className: 'haupt' }
          ),
      knopf(
        k ? 'Durch eigenes Bild ersetzen' : 'Eigenes Bild',
        lauf(async () => {
          const [f] = await oeffneDatei('image/*');
          if (f) setze(await karteBearbeiten(await eigenesBild(f), v, titel, mm));
        })
      ),
      knopf(
        k?.wald ? 'Ausschnitt und Legende' : 'Waldbrandkarte',
        lauf(async () => {
          const m = kartenStart(k && !k.eigen ? k : letzte);
          setze(await waldkarteWaehlen(v, mm, k, [m.e, m.n]));
        })
      ),
      k &&
        knopf('Entfernen', () => {
          merke();
          o.karte = null;
          formular();
        })
    ),
    feld('Text unter der Karte', o, 'legende', { platz: 'z. B. Gelb = Dorfbach' }),
    o.typ !== 'karte' && hoeheFeld(o, 'Höhe der Karte')
  );
}
// Hat sich die eingefügte Waldbrandkarte seither geändert, lässt sie sich hier mit einem Klick erneuern
function waldHinweis(k, v, mm, setze) {
  const p = el('p', { className: 'hilfe', role: 'status' });
  waldkarteStand(k)
    .then(s => {
      if (s === 'weg') p.textContent = 'Die Karte ist unter «Waldbrandkarten» gelöscht. Das Bild hier bleibt.';
      if (s !== 'neu') return;
      p.append(
        'Die Karte hat sich unter «Waldbrandkarten» geändert. ',
        knopf(
          'Übernehmen',
          lauf(async e => {
            e.target.disabled = true;
            setze(await waldkarteErneuern(k, mm));
          }),
          { className: 'haupt' }
        )
      );
    })
    .catch(e => console.warn(e));
  return p;
}
const hoeheFeld = (o, name) =>
  wahlfeld(
    name,
    [...new Set([0, 40, 50, 60, 70, 80, 90, 100, 115, 130, 150, 170, 200, +o.hoehe || 0])]
      .sort((a, b) => a - b)
      .map(n => [String(n), n ? n + ' mm' : 'Automatisch']),
    String(o.hoehe || 0),
    v => (o.hoehe = +v)
  );
function stammWahl(art, wertK, f, leer) {
  return el(
    'select',
    {
      ariaLabel: art === 'funk' ? 'Kanal' : 'Kontakt',
      onchange(e) {
        merke();
        f(e.target.value);
        formular();
      }
    },
    leer != null && el('option', { value: '' }, leer),
    ...zustand.stamm.eintraege
      .filter(e => e.art === art)
      .map(e => el('option', { value: e.k, selected: e.k === wertK }, wert(e)))
  );
}

function bilderFeld(b) {
  return fk(
    'bilder',
    {
      titel: () => 'Bilder',
      kurz: () =>
        b.bilder.length ? (b.bilder.length === 1 ? '1 Bild' : b.bilder.length + ' Bilder') : 'Noch keine Bilder',
      bild: 'bilder'
    },
    ...b.bilder.map((p, i) => {
      const v = p.karte.bg.v,
        c = el('canvas', { className: 'mini klein', width: 320, height: Math.round(320 * v) });
      malKarte(c.getContext('2d'), p.karte, c.width, c.height, 320 / 78);
      const mm = (160 - ((b.spalten || 1) - 1) * 4) / (b.spalten || 1);
      const be = lauf(async () => {
        const n = await karteBearbeiten(
          p.karte,
          v,
          'Bild beschriften',
          Math.min(mm, (+b.hoehe || (+b.spalten === 1 ? 115 : 85)) / v)
        );
        if (n) {
          merke();
          p.karte = n;
          formular();
        }
      });
      c.onclick = be;
      return reihe(
        b.bilder,
        i,
        'Bild',
        c,
        el(
          'div',
          { className: 'breit' },
          feld('Text zum Bild', p, 'text', { mehr: 3, id: 'b' + i }),
          knopf('Pfeile und Text', be)
        )
      );
    }),
    zeile(
      knopf(
        '+ Bilder',
        lauf(async () => {
          const l = await oeffneDatei('image/*', true);
          if (!l.length) return;
          const n = [];
          for (const f of l) n.push({ karte: await eigenesBild(f), text: '' });
          merke();
          b.bilder.push(...n);
          formular();
        }),
        { className: 'haupt' }
      ),
      knopf(
        '+ Karte',
        lauf(async () => {
          const l = alleKarten(zustand.doc).find(k => !k.eigen),
            n = await karteBearbeiten(
              { ...kartenStart(l), b: 400, basis: 'av', parzellen: false, el: [] },
              0.6,
              'Kleine Karte',
              78
            );
          if (n) {
            merke();
            b.bilder.push({ karte: n, text: '' });
            formular();
          }
        })
      )
    ),
    el(
      'div',
      { className: 'zeile segs' },
      seg(
        'Nebeneinander',
        [
          ['1', '1, gross'],
          ['2', '2'],
          ['3', '3, klein']
        ],
        String(b.spalten || 1),
        v => (b.spalten = +v)
      ),
      hoeheFeld(b, 'Höchste Bildhöhe'),
      haken('Text über dem Bild', b.textOben, v => (b.textOben = v))
    )
  );
}

function seite1Formular() {
  const S = zustand.doc.seite1,
    name = k => eintrag(k)?.a || k;
  return [
    fk(
      'titel',
      {
        titel: () => 'Titel und Nummer',
        kurz: () => [zustand.doc.nr, zustand.doc.titel, zustand.doc.untertitel].filter(Boolean).join(', '),
        bild: 'titel'
      },
      zeile(
        el(
          'label',
          { className: 'schmal' },
          'Nummer',
          el('input', { value: zustand.doc.nr, onchange: lauf(e => umnummerieren(e.target.value)) })
        ),
        feld('Titel', zustand.doc, 'titel', { klasse: 'breit' })
      ),
      feld('Untertitel', zustand.doc, 'untertitel', { platz: 'Ort oder Gewässer' }),
      zeile(
        wahlfeld(
          'Bezeichnung im roten Feld',
          [
            ['', 'Einsatzkonzept'],
            ['Checkliste', 'Checkliste'],
            ['Merkblatt', 'Merkblatt']
          ],
          zustand.doc.etikett || '',
          v => (zustand.doc.etikett = v)
        ),
        feld('Abteilung im Kopf', zustand.doc, 'abteilung', { klasse: 'breit', platz: 'Einsatzplanung' })
      ),
      feld('E-Mail in der Fusszeile', zustand.doc, 'mail', {
        platz: zustand.einst.mail || 'einsatzplanung@feuerwehr-musterwil.ch'
      }),
      wahlfeld(
        'Art',
        [...new Set([...Object.values(VORLAGEN).map(v => v.name), zustand.doc.art])].map(n => [n, n]),
        zustand.doc.art,
        v => (zustand.doc.art = v)
      )
    ),
    zuteilungFeld(),
    kartenFeld(S, rahmen(), 160, 'Karte auf Seite 1'),
    fk(
      'kennzahlen',
      {
        titel: () => 'Kennzahlen',
        kurz: () => S.kennzahlen.map(z => klar(z.t + ' ' + z.w)).join(' · ') || 'Keine',
        bild: 'kennzahlen'
      },
      ...S.kennzahlen.map((z, i) =>
        reihe(
          S.kennzahlen,
          i,
          'Kennzahl',
          feld('Bezeichnung', z, 't', { klasse: 'breit', id: 'kt' + i, stumm: true }),
          feld('Wert', z, 'w', { klasse: 'breit', id: 'kw' + i, stumm: true })
        )
      ),
      S.kennzahlen.length < 5 && dazu('Kennzahl', () => S.kennzahlen.push({ t: '', w: '' }))
    ),
    fk(
      'funk',
      { titel: () => 'Funk', kurz: () => S.funk.map(name).join(', ') || 'Keine Kanäle', bild: 'funk' },
      ...S.funk.map((f, i) =>
        reihe(
          S.funk,
          i,
          'Kanal',
          stammWahl('funk', f, v => {
            if (S.eigen === f) S.eigen = v;
            S.funk[i] = v;
          }),
          el(
            'label',
            { className: 'ck' },
            el('input', {
              type: 'radio',
              name: 'eigen',
              checked: S.eigen === f,
              onchange() {
                merke();
                S.eigen = f;
              }
            }),
            'eigener Kanal'
          )
        )
      ),
      zustand.stamm.eintraege.some(e => e.art === 'funk' && !S.funk.includes(e.k)) &&
        S.funk.length < 5 &&
        dazu('Kanal', () =>
          S.funk.push(zustand.stamm.eintraege.find(e => e.art === 'funk' && !S.funk.includes(e.k)).k)
        ),
      haken('Eigenen Kanal auf Seite 1 rot zeigen', S.funkRot, v => (S.funkRot = v))
    ),
    fk(
      'kontakt',
      {
        titel: () => 'Wichtigster Kontakt',
        kurz: () => (eintrag(S.kontakt) ? wert(eintrag(S.kontakt)) : 'Keiner'),
        bild: 'kontakt'
      },
      stammWahl('kontakt', S.kontakt, v => (S.kontakt = v), 'Keiner')
    ),
    ...abschnitte(S.abschnitte),
    fk(
      'zeilen',
      {
        titel: () => 'Übersichtszeilen',
        kurz: () =>
          S.zeilen
            .map(z => klar(z.t))
            .filter(Boolean)
            .join(' · ') || 'Keine',
        bild: 'zeilen'
      },
      ...S.zeilen.map((z, i) =>
        reihe(
          S.zeilen,
          i,
          'Zeile',
          feld('Titel', z, 't', { klasse: 'kurz', id: 'zt' + i, stumm: true }),
          feld('Text', z, 'text', { mehr: 2, klasse: 'breit', id: 'zx' + i, stumm: true, platz: 'Text' })
        )
      ),
      dazu('Zeile', () => S.zeilen.push({ t: '', text: '' })),
      haken('Inhaltsverzeichnis zeigen', S.inhalt, v => (S.inhalt = v))
    ),
    linkFeld(S)
  ];
}
function schlussFormular() {
  const S = zustand.doc.schluss,
    V = S.versionen;
  return [
    haken('Abschlussseite im PDF', !S.ohne, v => {
      S.ohne = !v;
      aufbau();
    }),
    ...(S.ohne ? [] : abschnitte(S.abschnitte)),
    fk(
      'versionen',
      {
        titel: () => 'Versionen',
        kurz: () => `${V.at(-1).v} vom ${datumCH(V.at(-1).d)}${V.at(-1).t ? ', ' + klar(V.at(-1).t) : ''}`,
        bild: 'versionen'
      },
      ...V.map((v, i) =>
        zeile(
          feld('Version', v, 'v', {
            klasse: 'schmal',
            id: 'vv' + i,
            stumm: true,
            f() {
              if (i === V.length - 1) zustand.doc.version = v.v;
            }
          }),
          feld('Datum', v, 'd', {
            typ: 'date',
            id: 'vd' + i,
            stumm: true,
            f() {
              if (i === V.length - 1) zustand.doc.stand = v.d;
            }
          }),
          feld('Was wurde geändert?', v, 't', { klasse: 'breit', id: 'vt' + i, stumm: true }),
          V.length > 1 && i < V.length - 1 && weg(V, i, 'Version')
        )
      ),
      el(
        'p',
        { className: 'hilfe' },
        'Die unterste Zeile gilt als aktuelle Version. Nach dem Veröffentlichen legt das Programm bei der ersten Änderung selbst eine neue an.'
      )
    ),
    fk(
      'dok',
      {
        titel: () => 'Dokument',
        kurz: () =>
          [
            zustand.doc.gezeichnet,
            zustand.doc.pruefen && 'prüfen bis ' + datumCH(zustand.doc.pruefen),
            zustand.doc.ablage
          ]
            .filter(Boolean)
            .join(', '),
        bild: 'dok'
      },
      feld('Gezeichnet', zustand.doc, 'gezeichnet'),
      feld('Prüfen bis', zustand.doc, 'pruefen', { typ: 'date' }),
      feld('Ablage / Fahrzeuge', zustand.doc, 'ablage', { platz: 'Wo liegt das Konzept im Einsatz?' })
    )
  ];
}
const FORMATNAME = { a4h: 'A4 hoch', a4q: 'A4 quer', a3q: 'A3 quer' };
function bausteinFormular(b) {
  const S = zustand.doc.seite1,
    format = b.typ === 'karte' || b.typ === 'tabelle';
  return [
    el(
      'div',
      { className: 'fk kopfkarte' },
      feld('Titel', b, 'titel', {
        id: 'titel',
        f: aufbau,
        platz: b.neueSeite === false ? 'Leer: gehört ohne Titel zum Blatt oben' : ''
      }),
      b.typ !== 'karte' && feld('Einleitung (freiwillig)', b, 'einleitung', { mehr: 1, id: 'einleitung' })
    ),
    (b.typ === 'blatt' || b.typ === 'karte') && kartenFeld(b, rahmen(b), papier(b), b.titel),
    b.typ === 'tabelle' && tabellenFeld(b),
    b.typ === 'bilder' && bilderFeld(b),
    ...abschnitte((b.abschnitte ??= [])),
    linkFeld(b),
    fk(
      'darstellung',
      {
        titel: () => 'Darstellung',
        kurz: () =>
          [
            format && FORMATNAME[b.format || 'a4h'],
            b.typ !== 'karte' && (b.neueSeite !== false ? 'neue Seite' : 'gleiche Seite wie oben'),
            b.funk ? 'mit Funkleiste' : 'ohne Funkleiste',
            b.online === false && 'online nicht angezeigt'
          ]
            .filter(Boolean)
            .join(', '),
        bild: 'darstellung'
      },
      format && seg('Format', Object.entries(FORMATNAME), b.format || 'a4h', v => (b.format = v)),
      b.typ !== 'karte' && haken('Auf neuer Seite beginnen', b.neueSeite !== false, v => (b.neueSeite = v)),
      haken('Online nicht anzeigen (im PDF steht er immer)', b.online === false, v => {
        if (v) b.online = false;
        else delete b.online;
        aufbau();
      }),
      haken('Funkleiste zeigen', b.funk, v => (b.funk = v)),
      ...(b.funk
        ? S.funk.map(f => {
            const r = b.rot || [S.eigen];
            return haken(
              (eintrag(f)?.a || f) + ' rot',
              r.includes(f),
              v => (b.rot = v ? [...r, f] : r.filter(x => x !== f))
            );
          })
        : [])
    )
  ];
}
/* Titelzeile über den Karten, mit allem, was den ganzen Baustein betrifft */
function blattKopf(b) {
  const h = $('blatt-kopf'),
    i = zustand.doc.bausteine.indexOf(b),
    um = d => () => {
      $('blatt-menu').hidePopover();
      merke();
      zustand.doc.bausteine.splice(i + d, 0, zustand.doc.bausteine.splice(i, 1)[0]);
      aufbau();
      formular();
    };
  h.replaceChildren(
    bildVonArt(b ? bausteinBild(b) : zustand.wahl),
    el('h2', {}, b ? typName(b) : zustand.wahl === 'seite1' ? 'Seite 1' : 'Abschluss'),
    el('span', { className: 'sp' }),
    ...(b
      ? [
          el(
            'button',
            {
              type: 'button',
              popoverTargetElement: $('blatt-menu'),
              title: 'Kopieren, merken, löschen',
              ariaLabel: 'Mehr zu diesem Baustein'
            },
            '⋯'
          )
        ]
      : [])
  );
  if (b)
    $('blatt-menu').replaceChildren(
      knopf('Nach oben', um(-1), { disabled: !i }),
      knopf('Nach unten', um(1), { disabled: i === zustand.doc.bausteine.length - 1 }),
      knopf('Kopieren', () => {
        const n = { ...klon(b), id: neueId() };
        n.titel += ' (Kopie)';
        einfuegen(n);
        $('blatt-menu').hidePopover();
      }),
      knopf(
        'Als eigenen Baustein merken',
        lauf(async () => {
          $('blatt-menu').hidePopover();
          const c = klon(b);
          c.karte = null;
          if (c.bilder) c.bilder = [];
          zustand.stamm.vorlagen.push({ name: b.titel || typName(b), b: c });
          try {
            await stammSpeichern();
          } catch (e) {
            zustand.stamm.vorlagen.pop();
            throw e;
          }
          melde('Gemerkt. Du findest ihn unter «+ Baustein», ohne Karte und Bilder.');
        })
      ),
      knopf('Löschen', () => {
        $('blatt-menu').hidePopover();
        merke();
        zustand.doc.bausteine.splice(i, 1);
        waehle(zustand.doc.bausteine[i]?.id || zustand.doc.bausteine[i - 1]?.id || 'seite1');
        melde('Baustein gelöscht. Mit «Rückgängig» kommt er zurück.');
      })
    );
}
export const bausteinBild = b => (b.typ === 'blatt' ? (b.karte || b.mitKarte ? 'haken' : 'blatt') : b.typ);
export function formular() {
  const F = $('f-form'),
    rollen = F.scrollTop,
    b = zustand.doc.bausteine.find(b => b.id === zustand.wahl);
  if (!auf.has(zustand.wahl))
    auf.set(
      zustand.wahl,
      zustand.wahl === 'seite1'
        ? 'titel'
        : zustand.wahl === 'schluss'
          ? 'versionen'
          : b.typ === 'tabelle'
            ? 'zeilen'
            : b.typ === 'bilder'
              ? 'bilder'
              : b.typ === 'karte' || !b.abschnitte?.length
                ? 'karte'
                : 'a0'
    );
  blattKopf(b);
  F.replaceChildren(
    ...(zustand.wahl === 'seite1'
      ? seite1Formular()
      : zustand.wahl === 'schluss'
        ? schlussFormular()
        : bausteinFormular(b)
    ).filter(Boolean)
  );
  epMalen();
  F.scrollTop = formular.wahl === zustand.wahl ? rollen : 0;
  formular.wahl = zustand.wahl;
  rtLeiste();
}
