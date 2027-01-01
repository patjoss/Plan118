/* ---------- Wassertransport: Reibung, Höhe und Verstärkerpumpen für 75-mm-Leitungen ---------- */
import { abschnittName, sichtbar } from './abschnitte.js';
import { ausw } from '../gemeinsam/felder.js';
import { PT, ab, doppelt, laenge, masstab, schlaeuche, schlauchLaenge, sicht, spur } from './geometrie.js';
import { $, el, frage, ichBin, lauf, melde, neueId } from './grund.js';
import { BH, BW, LINKS } from './blattmass.js';
import { lies, schreibe } from './planliste.js';
import { elementName } from './plansuche.js';
import { verdeckte } from './spalte.js';
import { hoeheHolen } from './swisstopo.js';
import { FB, FH, zeigen } from './zeichenflaeche/ansicht.js';
import { waehle } from './zeichenflaeche/auswahl.js';
import { einsetzen } from './zeichenflaeche/befehle.js';
import { blattOeffnen, sperren } from './zeichenflaeche/karte.js';
import { huelle } from './zeichenflaeche/schirm.js';
import { abbrechen } from './zeichenflaeche/zeiger.js';
import { zustand } from './zustand.js';

// Reibungsverlust in bar je 100 m: Hessische Landesfeuerwehrschule, Lernunterlage Wasserförderung, Tabelle 4
const REIBUNG = { 400: 0.3, 600: 0.6, 800: 1, 1000: 1.4, 1200: 2 };
const EINGANG = 1.5; // Mindestdruck am Eingang der nächsten Pumpe, gleiche Quelle
export function wasser(e) {
  const q = e.q || 800,
    n = e.straenge || 1,
    aus = e.druck || 8,
    s = schlauchLaenge(),
    l = schlaeuche(laenge(e), s) * s,
    r = (REIBUNG[q] * l) / 100 / n ** 2,
    h = e.hoehe?.spur === spur(e) ? e.hoehe : null,
    hoch = h ? Math.max(0, h.max) / 10 : 0,
    bar = r + hoch,
    pumpen = Math.max(1, Math.ceil(bar / (aus - EINGANG) - 1e-9));
  return { q, n, aus, l, r, h, hoch, bar, pumpen, abstand: Math.round(laenge(e) / pumpen / 10) * 10 };
}
const komma = n => n.toFixed(1);
export function wasserFelder(e, aendern) {
  const w = wasser(e),
    z = (a, b) => el('tr', {}, el('td', {}, a), el('td', {}, b));
  return [
    el(
      'details',
      {
        className: 'wasser',
        open: localStorage.getItem('fp-wasser') !== 'zu',
        ontoggle(ev) {
          localStorage.setItem('fp-wasser', ev.target.open ? 'offen' : 'zu');
        }
      },
      el('summary', {}, 'Druck und Pumpen'),
      el(
        'div',
        { className: 'zwei' },
        ausw(
          'Liter pro Minute',
          Object.keys(REIBUNG).map(v => [v, v]),
          String(w.q),
          v => aendern('q', +v, true)
        ),
        ausw(
          'Leitungen',
          [
            ['1', 'eine'],
            ['2', 'zwei parallel']
          ],
          String(w.n),
          v => aendern('straenge', +v, true)
        )
      ),
      ausw(
        'Ausgangsdruck der Pumpe',
        [6, 7, 8, 9, 10].map(v => [String(v), v + ' bar']),
        String(w.aus),
        v => aendern('druck', +v, true)
      ),
      el(
        'table',
        { className: 'rechnung' },
        el(
          'tbody',
          {},
          z('Reibung', komma(w.r) + ' bar'),
          z('Höhe', w.h ? komma(w.hoch) + ' bar' : 'noch nicht bekannt'),
          z('Zusammen', komma(w.bar) + ' bar')
        )
      ),
      el(
        'p',
        { className: 'daten' },
        el(
          'b',
          {},
          w.pumpen === 1 ? '1 Pumpe am Anfang reicht' : `${w.pumpen} Pumpen: am Anfang und ungefähr alle ${w.abstand} m`
        ),
        `Am Ende bleiben mindestens ${komma(EINGANG)} bar.${w.h ? '' : ' Noch ohne Höhe gerechnet.'}`
      ),
      el(
        'p',
        { className: 'klein' },
        'Richtwert für 75-mm-Schläuche. Bei ungleichmässiger Steigung die Pumpen vor den steilen Teil setzen und mit einer Übung prüfen.'
      )
    )
  ];
}

/* ---------- Plan prüfen: findet, was vor der Freigabe oft vergessen geht ---------- */
const VORGABETEXT = ['Text', 'Hinweis', 'Warteraum\nAdresse'];
export function pruefe(p) {
  const r = [],
    da = t => p.elemente.some(e => t.includes(e.typ)),
    da1 = (e, b) => {
      const [x, y] = ab(e.pts ? e.pts[0] : [sicht(e, b).lon, sicht(e, b).lat], b.karte);
      return e.pts
        ? e.pts.some(q => {
            const [X, Y] = ab(q, b.karte);
            return X > 0 && Y > 0 && X < BW && Y < BH;
          })
        : x > 0 && y > 0 && x < BW && y < BH;
    },
    sagen = (text, e, b) => r.push({ text, e: e?.id, b: b?.id });
  if (!da(['el', 'kpf', 'kpr'])) sagen('Kein Standort der Einsatzleitung eingezeichnet');
  if (!p.elemente.some(e => e.art === 'linie' && e.typ === 'anfahrt') && !da(['anfahrt']))
    sagen('Keine Anfahrt eingezeichnet');
  for (const e of p.elemente) {
    if (e.art === 'text' && VORGABETEXT.includes((e.text || '').trim()))
      sagen(`Text «${e.text.split('\n')[0]}» ist noch die Vorgabe`, e);
    if (e.art === 'text' && /^Hydrant \?/.test(e.text || '')) sagen('Hydrantennummer fehlt', e);
    if (
      !p.blaetter.some(b => sichtbar(e, b) === 1 && da1(e, b)) &&
      !p.blaetter.some(b => b.aus.includes(e.id)) &&
      !p.blaetter.some(b => doppelt(e, b))
    )
      sagen(`${elementName(e) || 'Text «' + (e.text || '').split('\n')[0] + '»'} ist auf keinem Blatt zu sehen`, e);
  }
  for (const a of p.abschnitte) {
    const f = p.funk.find(f => f.id === a.funk);
    if (f && !f.kanal.trim()) sagen(`Funkkanal fehlt bei ${f.name}`);
  }
  for (const b of p.blaetter) {
    if (!p.elemente.some(e => sichtbar(e, b) === 1 && da1(e, b))) sagen(`Blatt «${b.titel}» ist leer`, null, b);
    if (p === zustand.doc)
      for (const e of verdeckte(b))
        sagen(
          `«${b.titel}»: ${e.art === 'text' ? 'Text «' + (e.text || '').split('\n')[0] + '»' : elementName(e)} liegt unter der Spalte links oder neben dem Blatt`,
          e,
          b
        );
    if (/\(Kopie\)$/.test(b.titel)) sagen(`Blatt heisst noch «${b.titel}»`, null, b);
  }
  const titel = p.blaetter.map(b => b.titel);
  for (const t of new Set(titel.filter((t, i) => titel.indexOf(t) !== i))) sagen(`Zwei Blätter heissen «${t}»`);
  return r;
}
export function pruefZeigen() {
  const l = pruefe(zustand.doc);
  $('pruef-liste').replaceChildren(
    ...(l.length
      ? l.map(h =>
          el(
            'li',
            {},
            h.e || h.b
              ? el(
                  'button',
                  {
                    type: 'button',
                    onclick() {
                      $('d-pruef').close();
                      hinZu(h);
                    }
                  },
                  h.text
                )
              : h.text
          )
        )
      : [el('li', { className: 'gut' }, 'Nichts gefunden. Bitte den Plan trotzdem noch selbst ansehen.')])
  );
  $('pruef-n').textContent = l.length === 1 ? '1 Hinweis' : l.length ? `${l.length} Hinweise` : '';
  $('d-pruef').showModal();
}
// Element oder Blatt zeigen, das zum Hinweis gehört
function hinZu({ e, b }) {
  const x = e && zustand.doc.elemente.find(q => q.id === e),
    ziel = b
      ? zustand.doc.blaetter.find(q => q.id === b)
      : x &&
        (zustand.doc.blaetter.find(q => q === zustand.blatt && sichtbar(x, q) === 1) ||
          zustand.doc.blaetter.find(q => sichtbar(x, q) === 1));
  if (ziel && ziel !== zustand.blatt) blattOeffnen(ziel);
  if (x) {
    waehle(x);
    const h = huelle(sicht(x, zustand.blatt));
    zeigen([(h.l + h.r) / 2, (h.o + h.u) / 2]);
  }
}

/* ---------- Eigene Bausteine: Gruppen von Zeichen, die alle im Team wieder verwenden können ---------- */
const BAUDATEI = 'feuerwehrplan-bausteine.json';
let bausteine = [];
export async function bausteineLaden() {
  try {
    bausteine = JSON.parse((await lies(zustand.wurzel, BAUDATEI)) || '{}').bausteine || [];
  } catch (e) {
    bausteine = [];
    console.warn(BAUDATEI, e);
  }
  bausteineZeigen();
}
// Vor dem Schreiben frisch lesen, damit Bausteine von anderen erhalten bleiben
async function bausteineAendern(f) {
  bausteine = f(JSON.parse((await lies(zustand.wurzel, BAUDATEI)) || '{}').bausteine || []);
  await schreibe(zustand.wurzel, BAUDATEI, JSON.stringify({ bausteine }));
  bausteineZeigen();
}
function nameFragen() {
  return new Promise(r => {
    const d = $('d-name'),
      i = $('bn-name');
    let w = '';
    i.value = '';
    $('f-name').onsubmit = e => {
      e.preventDefault();
      w = i.value.trim();
      if (w) d.close();
    };
    $('bn-ab').onclick = () => d.close();
    d.onclose = () => r(w);
    d.showModal();
    i.focus();
  });
}
export async function bausteinSpeichern() {
  if (!zustand.gewaehlt.length) return;
  const l = zustand.gewaehlt.map(e => {
      const n = structuredClone(sicht(e, zustand.blatt));
      delete n.orte;
      delete n.nurBlatt;
      delete n.hoehe;
      n.abschnittName = abschnittName(n.abschnitt);
      delete n.abschnitt;
      return n;
    }),
    name = await nameFragen();
  if (!name) return;
  await bausteineAendern(b => [...b, { id: neueId(), name, von: ichBin(), elemente: l }]);
  melde(`Baustein «${name}» gespeichert. Er steht links unter «Eigene Bausteine», auch bei den anderen.`);
}
function bausteinSetzen(b) {
  if (!zustand.gesperrt) sperren(true);
  abbrechen();
  const alt = [zustand.ablage, zustand.ablageBlatt];
  zustand.ablage = b.elemente.map(({ abschnittName: n, ...e }) => ({
    ...structuredClone(e),
    abschnitt: zustand.doc.abschnitte.find(f => f.name === n)?.id || ''
  }));
  einsetzen([(FB / 2 - zustand.VX) / zustand.S, (FH / 2 - zustand.VY) / zustand.S]);
  [zustand.ablage, zustand.ablageBlatt] = alt;
  zustand.gewaehlt.forEach(e => hoeheHolen(e));
  melde('Eingesetzt in der Mitte und ausgewählt. Jetzt an die richtige Stelle ziehen.');
}
export function bausteineZeigen() {
  const b = $('p-bau');
  if (!b) return;
  b.querySelector('.bau').replaceChildren(
    ...bausteine.map(q =>
      el(
        'div',
        {},
        el(
          'button',
          {
            type: 'button',
            title: `${q.elemente.length} Zeichen${q.von ? ', von ' + q.von : ''}`,
            onclick: () => bausteinSetzen(q)
          },
          q.name
        ),
        el(
          'button',
          {
            type: 'button',
            ariaLabel: `Baustein ${q.name} löschen`,
            title: 'Baustein löschen',
            onclick: lauf(async () => {
              if (await frage(`Baustein «${q.name}» für alle löschen? Bereits eingesetzte Zeichen bleiben.`, 'Löschen'))
                await bausteineAendern(l => l.filter(x => x.id !== q.id));
            })
          },
          '×'
        )
      )
    ),
    ...(bausteine.length
      ? []
      : [
          el(
            'p',
            { className: 'klein' },
            'Mehrere Zeichen auf dem Plan auswählen und rechts «Als Baustein speichern» klicken.'
          )
        ])
  );
}

/* ---------- Raster: Felder wie A3 für die Verständigung am Funk ---------- */
const rasterSchritt = k => {
  const m = BW * PT * masstab(k);
  return [5, 10, 20, 25, 50, 100, 200, 250, 500, 1000].find(n => m / n <= 24) || 2000;
};
export function zeichneRaster(x, k) {
  const st = rasterSchritt(k),
    d = st / (masstab(k) * PT),
    n = Math.ceil(BW / d),
    m = Math.ceil(BH / d);
  x.save();
  x.strokeStyle = '#11111150';
  x.lineWidth = 0.6;
  x.beginPath();
  for (let i = 1; i < n; i++) {
    x.moveTo(i * d, 0);
    x.lineTo(i * d, BH);
  }
  for (let i = 1; i < m; i++) {
    x.moveTo(0, i * d);
    x.lineTo(BW, i * d);
  }
  x.stroke();
  x.font = 'bold 10px Arial';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  const z = (t, X, Y) => {
    x.fillStyle = '#fffffff0';
    x.fillRect(X - 8, Y - 7, 16, 14);
    x.fillStyle = '#111';
    x.fillText(t, X, Y + 0.5);
  };
  for (let i = 0; i < n; i++) {
    const X = (i * d + Math.min(BW, (i + 1) * d)) / 2;
    if (Math.min(BW, (i + 1) * d) - i * d < 18) continue;
    z(String.fromCharCode(65 + i), X, 8);
  }
  for (let i = 0; i < m; i++) {
    const u = Math.min(BH, (i + 1) * d);
    if (u - i * d < 18) continue;
    const Y = (i * d + u) / 2;
    z(String(i + 1), LINKS + 12, Y);
    z(String(i + 1), BW - 9, Y);
  }
  x.textAlign = 'left';
  x.font = 'bold 10px Arial';
  const t = `Raster ${st} × ${st} m`,
    w = x.measureText(t).width;
  x.fillStyle = '#fffffff0';
  x.fillRect(LINKS + 12, BH - 18, w + 10, 15);
  x.fillStyle = '#111';
  x.fillText(t, LINKS + 17, BH - 10);
  x.restore();
}
