/* Reiter «Aufträge»: nummerierte Aufträge je Phase mit Karte, Zeichen, Posten und Fotos */
import { dateiWaehlen, datumCH, el, frage, lauf, melde, neueId } from './grund.js';
import { alleBausteine, bausteinAus, kurz } from './bausteine.js';
import { bausteinSichern } from './bausteinseite.js';
import { massnahmen } from './massnahmen.js';
import { fotoLesen, fotoSpeichern } from './bestand.js';
import { auswahl, feld, finde, knopf, titelZeigen } from './felder.js';
import { gewaehlt, merke } from './stand.js';
import { neuerAuftrag, nummern } from './plan.js';
import { hin, setzen } from './sicht.js';
import { waehle, zeigen } from './ansichten.js';
import { HINTERGRUND, PHASEN, hintergrund } from './stufen.js';
import { aufbauzeit, sandsaecke, zeitText } from './ausbildung.js';
import { hat } from './karte.js';
import { ZEICHEN, zeichenAdresse } from './zeichen.js';
import { zustand } from './zustand.js';

export const kreis = (nr, phase) =>
  el('span', { className: 'rund', style: `background:${PHASEN[phase].farbe};color:${PHASEN[phase].schrift}` }, nr);
// Ansicht der Liste, bleibt auf diesem Computer gemerkt
let nachPhase = localStorage.getItem('hw-auftraege') !== 'nummer';
const passt = (a, b) => !nachPhase || a.phase === b.phase;
function verschieben(a, um) {
  const l = zustand.d.auftraege,
    i = l.findIndex(x => x.id === a.id),
    // Mit dem sichtbaren Nachbarn tauschen, alle anderen behalten ihre Nummer
    nachbar = x => !x.zu && passt(x, a),
    j = um < 0 ? l.findLastIndex((x, n) => n < i && nachbar(x)) : l.findIndex((x, n) => n > i && nachbar(x));
  if (j < 0) return;
  merke();
  [l[i], l[j]] = [l[j], l[i]];
  zeigen();
}
function fotoRahmen(id, alt) {
  const r = el('div', { className: 'foto' }, 'Kein Foto');
  if (id)
    fotoLesen(id).then(
      src => src && r.replaceChildren(el('img', { src, alt })),
      e => console.warn(e)
    );
  return r;
}
function posten(a) {
  const wo = finde('auftraege', a.id);
  return a.posten.map((q, i) => {
    const hier = () => wo()?.posten.find(x => x.id === q.id),
      bild = fotoRahmen(q.foto, `Foto Posten ${i + 1}`);
    return el(
      'div',
      { className: 'posten' },
      bild,
      el(
        'div',
        {},
        feld(`Posten ${i + 1}`, hier, 'text', { zeilen: 2, placeholder: 'Was sieht man hier, wann melden?' }),
        el(
          'div',
          { className: 'zeile' },
          knopf(q.foto ? 'Foto ersetzen' : 'Foto wählen', () =>
            dateiWaehlen('image/*', async f => {
              const id = await fotoSpeichern(f);
              if (!hier()) return;
              merke();
              hier().foto = id;
              zeigen();
            })
          ),
          knopf('Entfernen', () => {
            merke();
            wo().posten = wo().posten.filter(x => x.id !== q.id);
            zeigen();
          })
        )
      )
    );
  });
}
// Bilder vom Ort, auch mehrere auf einmal
function bilder(a) {
  const wo = finde('auftraege', a.id);
  return [
    el('h3', {}, 'Bilder vom Ort'),
    ...(a.bilder || []).map((q, i) => {
      const hier = () => wo()?.bilder.find(x => x.id === q.id);
      return el(
        'div',
        { className: 'posten' },
        fotoRahmen(q.foto, `Bild ${i + 1}`),
        el(
          'div',
          {},
          feld(`Bild ${i + 1}`, hier, 'text', { zeilen: 2, placeholder: 'Was sieht man hier?' }),
          knopf('Entfernen', () => {
            merke();
            wo().bilder = wo().bilder.filter(x => x.id !== q.id);
            zeigen();
          })
        )
      );
    }),
    knopf('+ Bilder', () =>
      dateiWaehlen(
        'image/*',
        async l => {
          const neu = [];
          for (const f of l) neu.push({ id: neueId(), foto: await fotoSpeichern(f), text: '' });
          if (!wo()) return;
          merke();
          wo().bilder = [...(wo().bilder || []), ...neu];
          zeigen();
        },
        { mehrere: true }
      )
    )
  ];
}
async function alsBaustein(a) {
  const da = a.baustein && alleBausteine(zustand.einst).find(b => b.id === a.baustein),
    b = bausteinAus(a);
  if (
    !(await frage(
      da
        ? `Den Baustein «${kurz(da)}» für die ganze Organisation so anpassen, wie dieser Auftrag jetzt ist?`
        : `Daraus einen neuen Baustein «${kurz(b)}» für die ganze Organisation machen?`,
      'Übernehmen'
    ))
  )
    return;
  await bausteinSichern({ ...b, arten: da?.arten || [] });
  zeigen();
  melde('Übernommen. Anpassen könnt ihr die Bausteine unter «Einstellungen», «Hochwasserpläne».');
}
function genauer(a) {
  const d = zustand.d,
    wo = finde('auftraege', a.id),
    n = nummern(d),
    andere = Object.fromEntries([
      ['', 'Keinem'],
      ...d.auftraege.filter(x => x.id !== a.id && !x.zu).map(x => [x.id, `${n[x.id]} ${x.titel}`])
    ]),
    gemessen = aufbauzeit(a),
    hinweis = el('p', { className: 'klein' }),
    richtwert = () => {
      const s = sandsaecke(wo() || a);
      hinweis.hidden = !s;
      hinweis.textContent = `Richtwert für einen Damm dieser Grösse: rund ${s.toLocaleString('de-CH')} Sandsäcke (Handbuch Hochwasserschutz, BABS 2025).`;
    };
  richtwert();
  return el(
    'div',
    { className: 'genauer' },
    feld('Titel', wo, 'titel', {
      className: 'erstes',
      maxLength: 90,
      danach: titelZeigen,
      placeholder: 'zum Beispiel: Linienschutz Bachweg'
    }),
    el(
      'div',
      { className: 'zwei' },
      auswahl('Phase', wo, 'phase', Object.fromEntries(Object.entries(PHASEN).map(([k, p]) => [k, p.name])), zeigen),
      feld('Gefahrenquelle', wo, 'quelle', { maxLength: 50 })
    ),
    feld('Absicht', wo, 'absicht', { zeilen: 1 }),
    feld('Was', wo, 'was', { zeilen: 3 }),
    feld('Wo', wo, 'wo', { zeilen: 1 }),
    el(
      'div',
      { className: 'zwei' },
      feld('Personal, Anzahl AdF', wo, 'personal', {
        type: 'number',
        min: 0,
        max: 200,
        lesen: x => Math.max(0, Math.round(+x) || 0)
      }),
      feld('Zuständig', wo, 'wer', { placeholder: 'Feuerwehr' })
    ),
    feld('Material, je Zeile mit Anzahl', wo, 'material', {
      zeilen: 3,
      placeholder: '50 Sandsäcke\n1 Tauchpumpe',
      danach: richtwert
    }),
    feld('Standort Material', wo, 'standort'),
    el(
      'div',
      { className: 'drei' },
      feld('Länge in m', wo, 'laenge', { type: 'number', min: 0, max: 9999, danach: richtwert }),
      feld('Höhe in m', wo, 'hoehe', { type: 'number', min: 0, max: 5, step: 0.1, danach: richtwert }),
      feld('Aufbauzeit in min', wo, 'dauer', { type: 'number', min: 0, max: 999 })
    ),
    hinweis,
    gemessen?.am &&
      el('p', { className: 'klein' }, `Auf dem Blatt steht die geübte Zeit: ${zeitText(gemessen, datumCH)}.`),
    feld('Besonderes', wo, 'besonderes', { zeilen: 2 }),
    feld('Sicherheit', wo, 'sicherheit', { zeilen: 2 }),
    el('h3', {}, 'Auslöser'),
    el(
      'div',
      { className: 'zwei' },
      auswahl('Meldung aus Auftrag', wo, 'von', andere),
      feld('Meldung', wo, 'meldung', { placeholder: 'Markierung überschritten' })
    ),
    auswahl('Auftrag des Kommandos zu', wo, 'zu', andere, zeigen),
    !a.zu && [
      el('h3', {}, 'Karte'),
      el(
        'div',
        { className: 'zeile' },
        a.p
          ? knopf('Hinzoomen', () => hin(a.p, 0.35))
          : knopf('Ort setzen', () => setzen({ was: 'auftrag', id: a.id })),
        knopf('+ Posten', () => setzen({ was: 'posten' }))
      ),
      auswahl(
        'Hintergrund auf diesem Blatt',
        wo,
        'tiefe',
        {
          '': `Wie im ganzen Plan: ${HINTERGRUND[d.tiefe]}`,
          ...Object.fromEntries(Object.entries(HINTERGRUND).filter(([w]) => hat(zustand.karte, w)))
        },
        () => (wo().tiefe = hintergrund(wo().tiefe) || '')
      ),
      el(
        'div',
        { className: 'zeichenwahl' },
        ...Object.entries(ZEICHEN).map(([s, t]) =>
          el(
            'button',
            { type: 'button', title: t, ariaLabel: t, onclick: () => setzen({ was: 'zeichen', sym: s }) },
            el('img', { src: zeichenAdresse(s), alt: '' })
          )
        )
      ),
      !!a.zeichen.length &&
        el(
          'ul',
          { className: 'marken' },
          ...a.zeichen.map(z =>
            el(
              'li',
              {},
              ZEICHEN[z.sym],
              knopf(
                '×',
                () => {
                  merke();
                  wo().zeichen = wo().zeichen.filter(x => x.id !== z.id);
                  zeigen();
                },
                { ariaLabel: ZEICHEN[z.sym] + ' entfernen' }
              )
            )
          )
        ),
      ...posten(a)
    ],
    ...bilder(a),
    !a.zu && massnahmen(a, a.id),
    knopf(
      'Als Baustein übernehmen',
      lauf(() => alsBaustein(a))
    ),
    el(
      'div',
      { className: 'zeile' },
      knopf('↑', () => verschieben(a, -1), { ariaLabel: 'Nach oben', disabled: !!a.zu }),
      knopf('↓', () => verschieben(a, 1), { ariaLabel: 'Nach unten', disabled: !!a.zu }),
      el('span', { className: 'sp' }),
      knopf(
        'Löschen',
        lauf(async () => {
          if (!(await frage(`Auftrag ${n[a.id]} löschen? Die folgenden Nummern rücken nach.`, 'Löschen'))) return;
          merke();
          zustand.d.auftraege = zustand.d.auftraege
            .filter(x => x.id !== a.id)
            .map(x => ({ ...x, zu: x.zu === a.id ? '' : x.zu, von: x.von === a.id ? '' : x.von }));
          waehle(null);
        })
      )
    )
  );
}
/* Ziehen ändert nur die Reihenfolge und damit die Nummern, nie die Phase. Nach Phase gruppiert geht es nur innerhalb der Gruppe. */
let gezogen = null;
const unten = (e, x) => {
  const m = x.getBoundingClientRect();
  return e.clientY > m.top + m.height / 2;
};
function einordnen(id, ziel, danach) {
  const l = zustand.d.auftraege,
    a = l.find(x => x.id === id),
    z = l.find(x => x.id === ziel);
  if (!a || !z || a === z || !passt(a, z)) return;
  merke();
  l.splice(l.indexOf(a), 1);
  l.splice(l.indexOf(z) + (danach ? 1 : 0), 0, a);
  zeigen();
}
const auftrag = id => zustand.d.auftraege.find(x => x.id === id);
const ziehbar = (a, offen) => ({
  draggable: !offen && !a.zu,
  ondragstart(e) {
    gezogen = a.id;
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/x-plan118-auftrag', '');
  },
  ondragover(e) {
    const g = gezogen && auftrag(gezogen);
    if (!g || !passt(g, auftrag(a.zu) || a)) return;
    e.preventDefault();
    const u = unten(e, this);
    this.classList.toggle('drunter', u);
    this.classList.toggle('drueber', !u);
  },
  ondragleave(e) {
    if (!this.contains(e.relatedTarget)) this.classList.remove('drunter', 'drueber');
  },
  ondrop(e) {
    e.preventDefault();
    this.classList.remove('drunter', 'drueber');
    if (gezogen) einordnen(gezogen, a.zu || a.id, !!a.zu || unten(e, this));
    gezogen = null;
  },
  ondragend() {
    gezogen = null;
  }
});
// In der Reihenfolge der Nummern, Aufträge des Kommandos gleich nach dem Auftrag, zu dem sie gehören
function sortiert(l) {
  const haupt = l.filter(a => !a.zu),
    da = new Set(haupt.map(a => a.id));
  return [...haupt.flatMap(a => [a, ...l.filter(x => x.zu === a.id)]), ...l.filter(a => a.zu && !da.has(a.zu))];
}
// Aufträge des Kommandos stehen in der Gruppe des Auftrags, zu dem sie gehören
function gruppen(l) {
  const alle = sortiert(l);
  if (!nachPhase) return [['', alle]];
  return Object.keys(PHASEN)
    .map(p => [p, alle.filter(a => (auftrag(a.zu) || a).phase === p)])
    .filter(([, g]) => g.length);
}
const gruppenkopf = (p, l) =>
  el(
    'h3',
    { className: 'gruppenkopf', style: `--p:${PHASEN[p].farbe}` },
    `Phase ${PHASEN[p].name}`,
    el(
      'small',
      {},
      `${l.length === 1 ? 'Ein Auftrag' : l.length + ' Aufträge'}, ${l.reduce((s, a) => s + (+a.personal || 0), 0)} AdF`
    )
  );
const ansicht = (text, wert) =>
  knopf(
    text,
    () => {
      nachPhase = wert;
      localStorage.setItem('hw-auftraege', wert ? 'phase' : 'nummer');
      zeigen();
    },
    { ariaPressed: String(nachPhase === wert) }
  );
export function auftraege() {
  const d = zustand.d,
    n = nummern(d),
    w = gewaehlt();
  return [
    el(
      'div',
      { className: 'zeile' },
      el('h2', {}, 'Aufträge'),
      el('span', { className: 'sp' }),
      knopf('Ohne Ort', () => {
        merke();
        d.auftraege.push(neuerAuftrag());
        waehle('auftrag', d.auftraege.at(-1).id, { schreiben: true });
      }),
      knopf('+ Auftrag', () => setzen({ was: 'auftrag' }), { className: 'haupt' })
    ),
    !d.auftraege.length &&
      el('p', {}, 'Noch keine Aufträge. Sie entstehen aus den Vorschlägen oder mit «+ Auftrag» auf der Karte.'),
    d.auftraege.length > 1 &&
      el(
        'div',
        { className: 'ansichtwahl', role: 'group', ariaLabel: 'Aufträge ordnen' },
        ansicht('Nach Phase', true),
        ansicht('Nach Nummer', false)
      ),
    ...gruppen(d.auftraege).flatMap(([p, l]) => [
      p && gruppenkopf(p, l),
      el(
        'div',
        { className: 'karten' },
        ...l.map(a => {
          const an = w?.id === a.id;
          return el(
            'div',
            { className: 'eintrag' + (an ? ' an' : ''), ...ziehbar(a, an) },
            el(
              'button',
              {
                type: 'button',
                className: 'zeilenknopf',
                title: an || a.zu ? '' : 'Ziehen ändert die Nummer',
                ariaExpanded: String(an),
                onclick: () => waehle(an ? null : 'auftrag', a.id)
              },
              kreis(n[a.id], a.phase),
              el(
                'span',
                { className: 'was' },
                el('b', {}, a.titel || 'Ohne Titel'),
                el(
                  'small',
                  {},
                  [
                    (!nachPhase || (auftrag(a.zu) || a).phase !== a.phase) && `Phase ${PHASEN[a.phase].name}`,
                    `${a.personal || 0} AdF`,
                    a.quelle,
                    !a.p && !a.zu && 'noch nicht auf der Karte'
                  ]
                    .filter(Boolean)
                    .join(', ')
                )
              )
            ),
            an && genauer(a)
          );
        })
      )
    ])
  ];
}
