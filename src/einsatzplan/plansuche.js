/* ---------- Liste: Volltextsuche, Filter, Gruppierung, Sortierung ---------- */
import { filterleiste } from '../gemeinsam/listenfilter.js';
import { falte } from '../gemeinsam/suchtext.js';
import { ANHANG } from './dossier.js';
import { pfad } from '../gemeinsam/dateiname.js';
import { $, el } from './grund.js';
import { kontakteNeu } from './kontaktliste.js';
import { telefonSuche } from '../gemeinsam/telefon.js';
import {
  aktuell,
  auswahlText,
  faellig,
  gewaehlt,
  haken,
  hier,
  natuerlich,
  planZeile,
  unveraendert,
  zu
} from './planliste.js';
import { auftrag, auftragSpaet, pruefOffen } from './planpruefung.js';
import {
  STAND,
  ansichtArt,
  mitKarte,
  planOrt,
  planStand,
  ukAus,
  ukEinpassen,
  ukInfo,
  ukSicht,
  ukZeigen
} from './uebersichtskarte.js';
import { zustand } from './zustand.js';
import { epNr } from '../teile/organisation.js';

export { falte };
// Diese Angaben stehen in der Liste selbst. Treffer in allen übrigen Feldern werden mit «Gefunden in» gezeigt.
const suchKopf = p => [epNr(p.nr), p.name, p.strasse, p.weitereAdressen, p.ort].filter(Boolean).join(' ');
const SUCHFELDER = {
  Nutzung: p => p.nutzung,
  Sofortmassnahmen: p => p.sofort,
  Hinweise: p => [...(p.befristet || []).map(b => b.text), p.hinweise].filter(Boolean).join(' '),
  Kontakte: p =>
    (p.kontakte || []).map(k => [k.funktion, k.name, telefonSuche(k.telefon)].filter(Boolean).join(' ')).join(' '),
  Kommunikation: p => p.funk,
  Abschaltungen: p => [p.abgas, p.abstrom, p.abwasser, p.ablueftung].filter(Boolean).join(' '),
  Zufahrt: p => p.zufahrt,
  'Weitere Infos': p => [p.infos, ...(p.infobilder || []).flatMap(b => [b.titel, b.text])].filter(Boolean).join(' '),
  Schlüsselrohr: p => [p.rohrTitel, ...(p.rohre || []).map(r => r.titel)].filter(Boolean).join(' '),
  Schlüsselquittung: p =>
    (p.quittungen || [])
      .flatMap(q => (q.angaben ? q.angaben.schluessel.flatMap(s => [s.nr, s.anlage, s.funktion]) : [q.name]))
      .filter(Boolean)
      .join(' '),
  Dokumente: p => p.dokumente,
  Anhänge: p => (p.anhaenge || []).map(a => `${a.datei} ${ANHANG[a.typ]?.[0] || ''}`).join(' '),
  Karte: p => (p.karte?.symbole || []).map(s => s.text || '').join(' '),
  Heizung: p => p.heizung,
  Baujahr: p => p.baujahr,
  Alarmnet: p => p.alarmnet,
  Auftrag: p => [p.zustaendig, p.offen].filter(Boolean).join(' '),
  Übersicht: p => [p.uName, p.uNotiz].filter(Boolean).join(' '),
  'Bearbeitet von': p => p.bearbeitetVon
};
const suchWoerter = () => falte($('suche').value).split(/\s+/).filter(Boolean);
const suchtext = new WeakMap(); // einmal pro geladenem Plan zusammenstellen
export function suchIndex(p) {
  let x = suchtext.get(p);
  if (!x) {
    const teile = Object.entries(SUCHFELDER)
      .map(([k, f]) => [k, falte(f(p) || '')])
      .filter(t => t[1].trim());
    x = { kopf: falte(suchKopf(p)), teile };
    x.alles = [x.kopf, ...teile.map(t => t[1])].join('\n');
    suchtext.set(p, x);
  }
  return x;
}
export function fundstellen(p) {
  const x = suchIndex(p),
    w = suchWoerter().filter(w => !x.kopf.includes(w));
  return x.teile.filter(t => w.some(v => t[1].includes(v))).map(t => t[0]);
}

export const jaNein = v => {
  const s = (v || '').trim();
  return !s || /^(-|nein|keine?r?)$/i.test(s) ? 'Nein' : /^unbekannt/i.test(s) ? 'unbekannt' : 'Ja';
};
// Jeder Filter liefert die Werte eines Plans. Ein Plan kann mehrere haben, z. B. mehrere Arten von Anhängen.
export const FILTER = {
  ort: { name: 'Ortschaft', vorne: true, alle: 'Alle Ortschaften', werte: p => [p.ort.trim() || 'Ohne Ortschaft'] },
  stand: {
    name: 'Zu erledigen',
    werte: p => {
      const w = [
        !p.veroeffentlicht || !hier(p)
          ? 'Noch nicht veröffentlicht'
          : !unveraendert(p)
            ? 'Änderungen nicht veröffentlicht'
            : kontakteNeu(p)
              ? 'Kontakt geändert, neu veröffentlichen'
              : !aktuell(p) && 'Befristeter Hinweis abgelaufen',
        p.uebernahme ? 'Übernahme prüfen' : faellig(p) && 'Prüfung fällig',
        auftragSpaet(p) ? 'Auftrag überfällig' : auftrag(p) && 'Auftrag offen'
      ].filter(Boolean);
      return w.length ? w : ['Nichts offen'];
    },
    folge: [
      'Noch nicht veröffentlicht',
      'Änderungen nicht veröffentlicht',
      'Übernahme prüfen',
      'Prüfung fällig',
      'Kontakt geändert, neu veröffentlichen',
      'Befristeter Hinweis abgelaufen',
      'Auftrag überfällig',
      'Auftrag offen',
      'Nichts offen'
    ]
  },
  nutzung: {
    name: 'Nutzung',
    alle: 'Alle Nutzungen',
    werte: p => {
      const w = (p.nutzung || '')
        .split(',')
        .map(x => x.trim())
        .filter(Boolean);
      return w.length ? w : ['Ohne Angabe'];
    }
  },
  pv: { name: 'PV-Anlage', werte: p => [jaNein(p.pv)] },
  schluesselrohr: { name: 'Schlüsselrohr', werte: p => [jaNein(p.schluesselrohr)] },
  bma: { name: 'BMA', werte: p => [jaNein(p.bma)] },
  spa: { name: 'SPA', werte: p => [jaNein(p.spa)] },
  erdgas: { name: 'Erdgas', werte: p => [jaNein(p.erdgas)] },
  anhang: {
    name: 'Anhang',
    werte: p => {
      const w = [...new Set((p.anhaenge || []).map(a => ANHANG[a.typ]?.[0] || 'Diverses'))];
      return w.length ? ['Mit Anhang', ...w] : ['Ohne Anhang'];
    },
    folge: ['Ohne Anhang', 'Mit Anhang']
  },
  angaben: {
    name: 'Angaben prüfen',
    werte: p => {
      const w = pruefOffen(p).map(q => q.kurz);
      return w.length ? ['Etwas zu prüfen', ...w] : ['Vollständig'];
    },
    folge: ['Etwas zu prüfen', 'Vollständig']
  },
  zustaendig: { name: 'Zuständig', werte: p => [(p.zustaendig || '').trim() || 'Niemand'], folge: ['Niemand'] },
  von: { name: 'Bearbeitet von', werte: p => [p.bearbeitetVon || 'Ohne Angabe'] }
};
export const filterWahl = {}; // gilt, bis das Tool geschlossen wird, damit morgen niemand Pläne vermisst
const gesucht = () => {
  const w = suchWoerter();
  return zustand.plaene.filter(p => {
    const s = suchIndex(p).alles;
    return w.every(x => s.includes(x));
  });
};
const passt = (p, ausser) =>
  (ausser === 'farbe' || !ukAus.has(planStand(p))) &&
  Object.entries(filterWahl).every(([k, v]) => !v || k === ausser || FILTER[k].werte(p).includes(v));
export function gefiltert() {
  return gesucht().filter(p => passt(p));
}
const nachFolge = f => (a, b) => {
  const i = x => {
    const n = (f.folge || []).indexOf(x);
    return n < 0 ? (x === 'Ohne Angabe' ? 999 : 99) : n;
  };
  return i(a) - i(b) || natuerlich(a, b);
};
function filterZeigen() {
  const t = gesucht(),
    farben = t.filter(p => passt(p, 'farbe'));
  // Die drei Farben sind Legende und Filter zugleich und gelten für Liste und Karte
  filterleiste({
    farben: Object.entries(STAND).map(([k, s]) => ({
      k,
      ...s,
      zahl: farben.filter(p => planStand(p) === k).length
    })),
    aus: ukAus,
    filter: FILTER,
    wahl: filterWahl,
    feld(k, f) {
      const zahl = new Map();
      for (const p of t) if (passt(p, k)) for (const w of f.werte(p)) zahl.set(w, (zahl.get(w) || 0) + 1);
      return { zahl, folge: nachFolge(f) };
    },
    geaendert: listeGeaendert
  });
  const g = t.filter(p => passt(p)).length,
    an = g < zustand.plaene.length || suchWoerter().length || Object.values(filterWahl).some(Boolean);
  $('filter-n').textContent = an ? `${g} von ${zustand.plaene.length} Plänen` : g === 1 ? '1 Plan' : `${g} Pläne`;
  $('b-filterweg').hidden = !an;
}
// Nach Suche oder Filter: Liste neu, Karte auf die Treffer
export function listeGeaendert() {
  liste();
  if (mitKarte()) ukEinpassen();
}
export function filterWeg() {
  for (const k in filterWahl) delete filterWahl[k];
  ukAus.clear();
  $('suche').value = '';
  listeGeaendert();
  $('suche').focus();
}

export const adrVgl = (a, b) => {
  const x = pfad(a),
    y = pfad(b);
  return natuerlich(x[1], y[1]) || natuerlich(x[2], y[2]) || natuerlich(x[0], y[0]) || natuerlich(a.nr, b.nr);
};
const verZeit = p => (p.veroeffentlicht && hier(p) ? p.veroeffentlicht.zeit || p.veroeffentlicht.datum || '' : '');
const SPALTEN = [
  ['adresse', 'Adresse', adrVgl],
  ['objekt', 'Objekt', (a, b) => natuerlich(a.name || '', b.name || '')],
  ['nr', 'Nummer', (a, b) => natuerlich(a.nr, b.nr)],
  ['datum', 'Stand', (a, b) => (a.datum || '').localeCompare(b.datum || '')],
  ['ver', 'Veröffentlicht', (a, b) => verZeit(a).localeCompare(verZeit(b))],
  ['anhaenge', 'Anhänge', (a, b) => (a.anhaenge || []).length - (b.anhaenge || []).length],
  ['von', 'Bearbeitet von', (a, b) => natuerlich(a.bearbeitetVon || '', b.bearbeitetVon || '')]
];
export const GRUPPEN = {
  strasse: 'Ortschaft und Strasse',
  ort: 'Ortschaft',
  stand: 'Stand',
  nutzung: 'Nutzung',
  von: 'Bearbeitet von',
  keine: 'Keine Gruppen'
};
export const sicht = { gruppe: 'strasse', spalte: 'adresse', ab: false };
try {
  const s = JSON.parse(localStorage.getItem('listensicht')) || {};
  if (GRUPPEN[s.gruppe]) sicht.gruppe = s.gruppe;
  if (SPALTEN.some(x => x[0] === s.spalte)) {
    sicht.spalte = s.spalte;
    sicht.ab = !!s.ab;
  }
} catch {}
export function sichtSetzen(x) {
  Object.assign(sicht, x);
  localStorage.setItem('listensicht', JSON.stringify(sicht));
  liste();
}
function sortiert(t) {
  const f = SPALTEN.find(s => s[0] === sicht.spalte)[2];
  return t.sort((a, b) => (sicht.ab ? -1 : 1) * f(a, b) || adrVgl(a, b));
}
// Liefert [{name, plaene, strassen?}]. Strassen als Zwischentitel nur, wenn nach Adresse sortiert ist, sonst zerreissen sie die Reihenfolge.
function gruppen(t) {
  sortiert(t);
  if (sicht.gruppe === 'keine') return [{ name: null, plaene: t }];
  const o = new Map(),
    wert = p =>
      sicht.gruppe === 'strasse' || sicht.gruppe === 'ort'
        ? FILTER.ort.werte(p)[0]
        : sicht.gruppe === 'stand'
          ? STAND[planStand(p)].name
          : sicht.gruppe === 'nutzung'
            ? (p.nutzung || '').trim() || 'Ohne Angabe'
            : FILTER.von.werte(p)[0];
  for (const p of t) {
    const k = wert(p);
    if (!o.has(k)) o.set(k, []);
    o.get(k).push(p);
  }
  return [...o]
    .sort((a, b) =>
      nachFolge(
        sicht.gruppe === 'stand'
          ? { folge: ['rot', 'gelb', 'gruen'].map(k => STAND[k].name) }
          : FILTER[sicht.gruppe] || FILTER.ort
      )(a[0], b[0])
    )
    .map(([name, ps]) => {
      const g = { name, plaene: ps };
      if (sicht.gruppe === 'strasse' && sicht.spalte === 'adresse') {
        const m = new Map();
        for (const p of ps) {
          const s = pfad(p)[1],
            k = s.toLowerCase();
          if (!m.has(k)) m.set(k, { name: p.strasse ? s : 'Ohne Strasse', plaene: [] });
          m.get(k).plaene.push(p);
        }
        g.strassen = [...m.values()];
      }
      return g;
    });
}
const zuSchluessel = name => (['strasse', 'ort'].includes(sicht.gruppe) ? name : sicht.gruppe + ':' + name);
const zuMerken = () => localStorage.setItem('zu', JSON.stringify([...zu]));
function kopfZeigen() {
  const fokus = document.activeElement?.dataset?.spalte;
  $('kopf').replaceChildren(
    $('kopf').firstElementChild,
    ...SPALTEN.map(([k, name]) => {
      const an = sicht.spalte === k,
        b = el(
          'button',
          { title: 'Nach dieser Spalte sortieren', onclick: () => sichtSetzen({ spalte: k, ab: an && !sicht.ab }) },
          name,
          el('i', {}, an ? (sicht.ab ? '▼' : '▲') : '')
        );
      b.dataset.spalte = k;
      const th = el('th', { className: 's-' + k }, b);
      th.setAttribute('aria-sort', an ? (sicht.ab ? 'descending' : 'ascending') : 'none');
      return th;
    })
  );
  if (fokus) $('kopf').querySelector(`[data-spalte=${fokus}]`)?.focus();
}
export function liste() {
  const t = gefiltert(),
    sucht = !!suchWoerter().length,
    z = [],
    gs = gruppen(t);
  for (const { name, plaene: ps, strassen } of gs) {
    if (name === null) {
      z.push(...ps.map(planZeile));
      continue;
    }
    const s = zuSchluessel(name),
      offen = sucht || !zu.has(s),
      um = () => {
        zu.has(s) ? zu.delete(s) : zu.add(s);
        zuMerken();
        liste();
        [...document.querySelectorAll('#tab .ort button')].find(b => b.dataset.ort === name)?.focus();
      };
    const b = el('button', { ariaExpanded: String(offen), disabled: sucht, onclick: um }, (offen ? '▾ ' : '▸ ') + name);
    b.dataset.ort = name;
    z.push(
      el(
        'tr',
        {
          className: 'ort',
          onclick(e) {
            if (!sucht && !e.target.closest('.wahl,button')) um();
          }
        },
        el('td', { className: 'wahl' }, haken(ps, name)),
        el('td', { colSpan: 7 }, b, el('span', {}, ps.length === 1 ? '1 Plan' : ps.length + ' Pläne'))
      )
    );
    if (!offen) continue;
    if (strassen)
      for (const g of strassen)
        z.push(
          el(
            'tr',
            { className: 'strasse' },
            el('td', { className: 'wahl' }, haken(g.plaene, g.name + ' in ' + name)),
            el('td', { colSpan: 7 }, g.name)
          ),
          ...g.plaene.map(planZeile)
        );
    else z.push(...ps.map(planZeile));
  }
  $('tab').replaceChildren(...z);
  kopfZeigen();
  filterZeigen();
  $('gruppe').value = sicht.gruppe;
  const zuNamen = gs.filter(g => g.name !== null).map(g => zuSchluessel(g.name)),
    alleZu = zuNamen.length > 0 && zuNamen.every(k => zu.has(k));
  $('b-klappen').hidden = sucht || !zuNamen.length;
  $('b-klappen').textContent = alleZu ? 'Aufklappen' : 'Zuklappen';
  $('b-klappen').onclick = () => {
    for (const k of zuNamen) alleZu ? zu.delete(k) : zu.add(k);
    zuMerken();
    liste();
  };
  $('leer').hidden = t.length > 0;
  const n = t.filter(p => gewaehlt.has(p.nr)).length;
  $('alle').checked = t.length > 0 && n === t.length;
  $('alle').indeterminate = n > 0 && n < t.length;
  auswahlText();
  ukZeigen();
}
/* Position: Der geöffnete Plan steht nach der Rückkehr wieder an derselben Stelle im Fenster */
let ruecksprung = null;
export const zeileVon = nr => document.querySelector(`#tab tr[data-nr="${CSS.escape(nr)}"]`);
export function positionMerken(p) {
  if ($('v-liste').hidden) return;
  ruecksprung = { nr: p.nr, y: scrollY, oben: zeileVon(p.nr)?.getBoundingClientRect().top };
}
export function positionZurueck() {
  const r = ruecksprung;
  ruecksprung = null;
  if (!r) return;
  if (ansichtArt === 'karte') {
    scrollTo(0, r.y);
    const q = zustand.plaene.find(p => p.nr === r.nr);
    if (q && planOrt(q) && ukSicht.includes(q)) ukInfo(q, ukSicht);
    return;
  }
  const z = zeileVon(r.nr);
  scrollTo(0, z && r.oben !== undefined ? scrollY + z.getBoundingClientRect().top - r.oben : r.y);
  if (!z) return;
  const k = z.getBoundingClientRect();
  if (k.top < 60 || k.bottom > innerHeight) z.scrollIntoView({ block: 'center' });
  z.classList.add('zuletzt');
  z.querySelector('td button').focus({ preventScroll: true });
}
