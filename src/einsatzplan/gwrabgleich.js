/* ---------- Datenabgleich ----------
   Vergleicht viele Pläne mit dem Gebäuderegister, offenen Geodaten und den eigenen Diensten für Hydranten und Leitungen.
   Geschrieben wird erst, was jemand entschieden hat. Was als Abweichung gilt, steht in gwrvergleich.js und umgebung.js. */
import { grundlagenAufgaben, umgebungHolen } from './geodaten.js';
import { $, el, frage, lauf, melde } from './grund.js';
import { gwrPlan, pvHolen } from './gwr.js';
import { ARTEN, gwrEntscheiden, gwrVergleichen } from './gwrvergleich.js';
import { geaendertMerken } from './plan.js';
import {
  aktuell,
  auswahl,
  dateiname,
  einstellungenAendern,
  gewaehlt,
  lies,
  listeLaden,
  schreibe,
  unter
} from './planliste.js';
import { filterWeg, gefiltert, liste } from './plansuche.js';
import { reihe } from './serie.js';
import { THEMEN } from './umgebung.js';
import { zustand } from './zustand.js';
import { epNr } from '../teile/organisation.js';

let funde = [], // [{ p, g, pv, zeilen }], bei Hydranten und Leitungen { p: { titel }, grundlage, zeilen }
  nur = '', // gezeigte Art, leer: alle
  beruehrt = false; // jemand hat selbst etwas entschieden
const zahl = (n, eins, viele) => `${n} ${n === 1 ? eins : viele}`;
const inPlaenen = n => zahl(n, 'Plan', 'Plänen');
const alleZeilen = () => funde.flatMap(f => f.zeilen.filter(z => !z.aus)),
  sichtbar = z => (!z.verworfen || $('g-alt').checked) && (!nur || z.art === nur);

/* ---------- Themen wählen ---------- */
const alleThemen = THEMEN.flatMap(g => Object.keys(g.themen)),
  aus = () => zustand.einst.abgleich?.aus || [];
// Die Auswahl gilt für alle, die mit diesem Ordner arbeiten, wie die übrigen Einstellungen
async function themenMerken(l) {
  if (JSON.stringify(l) === JSON.stringify(aus())) return;
  zustand.einst.abgleich = { aus: l };
  await einstellungenAendern(zustand.wurzel, e => {
    e.abgleich = { aus: l };
  });
}
const themenAus = () => [...$('t-themen').querySelectorAll('input[value]')].filter(i => !i.checked).map(i => i.value);
let gemeint = []; // Pläne, die abgeglichen werden sollen
function themenFragen(l) {
  if (!l.length) return melde('Es gibt keine Einsatzpläne zum Abgleichen.');
  gemeint = l;
  const weg = aus();
  $('t-text').textContent =
    `Was soll mit ${inPlaenen(l.length)} verglichen werden? Deine Auswahl bleibt fürs nächste Mal gespeichert.`;
  $('t-themen').replaceChildren(
    ...THEMEN.map(g => {
      const felder = Object.entries(g.themen).map(([k, name]) => [
          el('input', { type: 'checkbox', value: k, checked: !weg.includes(k), onchange: () => kopfStand() }),
          name
        ]),
        kopf = el('input', {
          type: 'checkbox',
          className: 't-alle',
          ariaLabel: `${g.name}: alle`,
          onchange() {
            for (const [i] of felder) i.checked = kopf.checked;
            kopfStand();
          }
        }),
        kopfStand = () => {
          const n = felder.filter(([i]) => i.checked).length;
          kopf.checked = n === felder.length;
          kopf.indeterminate = n > 0 && n < felder.length;
          $('t-ja').disabled = themenAus().length === alleThemen.length;
        };
      g.stand = kopfStand;
      return el(
        'fieldset',
        {},
        el('legend', {}, el('label', { className: 'ck' }, kopf, g.name)),
        el('small', {}, g.text),
        ...felder.map(([i, name]) => el('label', { className: 'ck' }, i, name))
      );
    })
  );
  for (const g of THEMEN) g.stand();
  $('d-themen').showModal();
}

// Ein WFS kann lange brauchen. «Abbrechen» soll auch dann sofort wirken.
function abbruchSignal() {
  const a = new AbortController(),
    uhr = setInterval(() => zustand.abbruch && a.abort(new Error('abgebrochen')), 300);
  return [a.signal, () => clearInterval(uhr)];
}
async function abgleichen(l, themen) {
  funde = [];
  const an = new Set(themen),
    imPlan = themen.some(k => k !== 'hydranten' && k !== 'leitungen'),
    umgebung = umgebungHolen(themen),
    grundlagen = grundlagenAufgaben(themen),
    platz = new Map([...grundlagen, ...l].map((x, i) => [x, i])),
    [signal, uhrWeg] = abbruchSignal();
  let n = 0;
  const fehler = await reihe(
    'Datenabgleich',
    [...grundlagen, ...(imPlan ? l : [])],
    async p => {
      if (p.holen) {
        const f = await p.holen(signal);
        if (f) funde.push({ p, grundlage: f, zeilen: [f.zeile] });
        return;
      }
      const g = await gwrPlan(p);
      if (!g.haeuser.length) throw new Error('Adresse nicht im Gebäuderegister gefunden');
      // Ohne das PV-Verzeichnis bleibt der Rest brauchbar
      const pv = an.has('pv') ? await pvHolen(g.haeuser.map(x => x.egid)).catch(e => console.warn(e)) : undefined;
      // Abgewähltes bleibt dabei, aber unsichtbar: So gilt es beim Speichern als offen und kommt später wieder
      const zeilen = [...gwrVergleichen(p, g, pv), ...(await umgebung.zeilen(p, g.haeuser))].map(z => ({
        ...z,
        aus: !an.has(z.k)
      }));
      n++;
      funde.push({ p, g, pv, zeilen });
    },
    3
  ).finally(uhrWeg);
  for (const k of umgebung.kaputt)
    fehler.push(`${THEMEN[1].themen[k]}: Der Dienst des Kantons antwortet nicht. Bitte später nochmals versuchen`);
  for (const z of alleZeilen()) if (z.vorschlag && !z.verworfen) z.wahl = 'ja';
  const angehalten = zustand.abbruch;
  funde = funde.filter(f => f.zeilen.some(z => !z.aus)).sort((a, b) => platz.get(a.p) - platz.get(b.p));
  const offen = funde.filter(f => !f.grundlage && f.zeilen.some(z => !z.aus && !z.verworfen)).length,
    dienste = funde.filter(f => f.grundlage && !f.zeilen[0].verworfen).length,
    teile = [
      dienste &&
        zahl(dienste, 'Karte mit Hydranten oder Leitungen hat', 'Karten mit Hydranten oder Leitungen haben') +
          ' geändert',
      imPlan && (offen ? `Abweichungen in ${offen} von ${inPlaenen(n)}` : `Keine neuen Abweichungen in ${inPlaenen(n)}`)
    ].filter(Boolean);
  if (!funde.length && !fehler.length)
    return melde(
      angehalten
        ? 'Der Abgleich ist abgebrochen.'
        : imPlan
          ? `Keine Abweichungen in ${inPlaenen(n)}.`
          : 'Hydranten und Leitungen sind unverändert.'
    );
  $('g-text').textContent =
    (angehalten ? 'Abgebrochen. ' : '') +
    (teile.length ? teile.join('. ') + '. ' : '') +
    (offen || dienste
      ? 'Was fehlt oder an der Quelle geändert hat, ist schon auf «Übernehmen» gesetzt. Von Hand Eingetragenes und zusätzlich Gefundenes bleibt offen, bis du entscheidest.'
      : '');
  $('g-fehler').hidden = !fehler.length;
  $('g-fehler').open = false;
  $('g-fehler-n').textContent = `Nicht abgeglichen: ${fehler.length}`;
  $('g-fehler-l').replaceChildren(...fehler.map(t => el('li', {}, t)));
  $('g-alt').checked = false;
  nur = '';
  beruehrt = false;
  zeigen();
  $('d-gwr').showModal();
  $('g-rahmen').scrollTop = 0;
}

function wahlKnoepfe(z, wo) {
  const knopf = (wert, t) => {
    const b = el(
      'button',
      {
        type: 'button',
        ariaLabel: `${t}: ${z.name}, ${wo}`,
        onclick() {
          // Nochmals klicken nimmt den Entscheid zurück
          z.wahl = z.wahl === wert ? '' : wert;
          beruehrt = true;
          for (const x of b.parentElement.children) x.ariaPressed = String(x === b && !!z.wahl);
          stand();
        }
      },
      t
    );
    b.ariaPressed = String(z.wahl === wert);
    return b;
  };
  return el(
    'span',
    { className: 'g-wahl', role: 'group' },
    ...(z.art === 'hinweis'
      ? [knopf('ja', 'Als Auftrag'), knopf('nein', 'Erledigt')]
      : [knopf('ja', 'Übernehmen'), knopf('nein', 'Verwerfen')])
  );
}
const wert = t => (t ? t : el('span', { className: 'g-leer' }, '(leer)'));
function zeigen() {
  const da = alleZeilen().filter(z => !z.verworfen || $('g-alt').checked),
    alt = alleZeilen().filter(z => z.verworfen).length,
    knopf = (k, name, n) => {
      const b = el(
        'button',
        {
          type: 'button',
          onclick() {
            nur = k;
            zeigen();
          }
        },
        `${name} (${n})`
      );
      b.ariaPressed = String(nur === k);
      return b;
    };
  if (nur && !da.some(z => z.art === nur)) nur = '';
  $('g-arten').replaceChildren(
    knopf('', 'Alle', da.length),
    ...Object.entries(ARTEN)
      .map(([k, name]) => [k, name, da.filter(z => z.art === k).length])
      .filter(x => x[2])
      .map(x => knopf(...x))
  );
  $('g-alt-feld').hidden = !alt;
  $('g-alt-n').textContent = `Früher Verworfenes zeigen (${alt})`;
  const tr = funde.flatMap(({ p, zeilen }) => {
    const l = zeilen.filter(z => !z.aus && sichtbar(z)),
      wo = p.titel || epNr(p.nr);
    if (!l.length) return [];
    return [
      el(
        'tr',
        { className: 'g-plan' },
        el(
          'td',
          { colSpan: 4 },
          p.titel || `${wo} ${p.name}`,
          el('span', {}, [p.strasse, p.ort].filter(Boolean).join(', '))
        )
      ),
      ...l.map(z =>
        el(
          'tr',
          {},
          el('td', {}, z.name, el('small', {}, z.verworfen ? 'Früher verworfen' : ARTEN[z.art])),
          ...(z.art === 'hinweis'
            ? [el('td', { colSpan: 2 }, z.soll)]
            : [el('td', {}, wert(z.ist)), el('td', {}, wert(z.soll), z.info && el('small', {}, z.info))]),
          el('td', {}, wahlKnoepfe(z, wo))
        )
      )
    ];
  });
  $('g-tab').replaceChildren(...tr);
  $('g-leer').hidden = tr.length > 0;
  for (const id of ['g-alleja', 'g-allenein', 'g-alleoffen']) $(id).disabled = !tr.length;
  stand();
}
function stand() {
  const l = alleZeilen(),
    ja = l.filter(z => z.wahl === 'ja').length,
    nein = l.filter(z => z.wahl === 'nein').length,
    offen = l.filter(z => !z.wahl && !z.verworfen).length;
  $('g-stand').textContent = `${ja} übernehmen, ${nein} verwerfen, ${offen} offen`;
  $('g-ja').disabled = !ja && !nein;
}
function alleSetzen(wahl) {
  for (const z of alleZeilen().filter(sichtbar)) {
    // Gebäude prüfen heisst hinschauen. Daraus wird nur einzeln ein Auftrag.
    if (wahl === 'ja' && z.art === 'hinweis') continue;
    z.wahl = wahl;
  }
  beruehrt = true;
  zeigen();
}

async function speichern() {
  const l = funde.filter(f => !f.grundlage && f.zeilen.some(z => z.wahl)),
    grundlagen = funde.filter(f => f.grundlage && f.zeilen[0].wahl),
    daten = await unter('daten'),
    warAktuell = new Set(zustand.plaene.filter(aktuell).map(p => p.nr)),
    summe = { ja: 0, nein: 0 },
    hinweise = [],
    neu = new Set(),
    karteNeu = new Set(); // Pläne, auf denen sich Hydranten oder Leitungen ändern
  $('d-gwr').close();
  // Nacheinander, denn alle schreiben in dieselben Dateien
  const fehler = await reihe(
    'Hydranten und Leitungen speichern',
    grundlagen.map(f => f.p),
    async p => {
      const { grundlage, zeilen } = grundlagen.find(f => f.p === p),
        { wahl } = zeilen[0];
      await grundlage[wahl]();
      summe[wahl]++;
      if (wahl === 'ja') for (const q of grundlage.betroffen) if (q.veroeffentlicht) karteNeu.add(q.nr);
    }
  );
  let angehalten = zustand.abbruch;
  const nrn = [...new Set([...l.map(f => f.p.nr), ...karteNeu])];
  if (!angehalten && nrn.length)
    fehler.push(
      ...(await reihe(
        'Entscheide speichern',
        nrn.map(nr => zustand.plaene.find(p => p.nr === nr) || l.find(f => f.p.nr === nr).p),
        async ({ nr }) => {
          const f = l.find(f => f.p.nr === nr),
            p = JSON.parse(await lies(daten, dateiname(nr))),
            n = f ? gwrEntscheiden(p, f.zeilen, f.g, f.pv) : { ja: 0, nein: 0, druck: 0, ueberholt: [] };
          if (n.ueberholt.length)
            hinweise.push(`${epNr(nr)}: ${n.ueberholt.join(', ')} inzwischen geändert, bleibt wie im Plan`);
          const druck = n.druck || karteNeu.has(nr);
          if (!n.ja && !n.nein && !druck) return;
          p.revision++;
          if (druck) {
            p.pdfOffen = true;
            geaendertMerken(p);
          }
          await schreibe(daten, dateiname(nr), JSON.stringify(p));
          summe.ja += n.ja;
          summe.nein += n.nein;
          if (druck && warAktuell.has(nr)) neu.add(nr);
        },
        3
      ))
    );
  angehalten ||= zustand.abbruch;
  funde = [];
  await listeLaden();
  const text =
    (angehalten ? 'Abgebrochen. ' : '') +
    `${zahl(summe.ja, 'Angabe', 'Angaben')} übernommen, ${summe.nein} verworfen.` +
    (fehler.length + hinweise.length ? ' Nicht geklappt: ' + [...fehler, ...hinweise].join('; ') + '.' : '');
  if (!neu.size) return fehler.length + hinweise.length ? frage(text, 'Verstanden') : melde(text);
  const ein = neu.size === 1;
  if (
    await frage(
      `${text} ${ein ? '1 veröffentlichter Plan zeigt' : `${neu.size} veröffentlichte Pläne zeigen`} noch die alten Angaben.`,
      ein ? 'Diesen Plan auswählen' : 'Diese Pläne auswählen'
    )
  ) {
    filterWeg();
    gewaehlt.clear();
    neu.forEach(nr => gewaehlt.add(nr));
    liste();
    melde('Ausgewählt. Klicke auf «Aktualisieren und veröffentlichen».');
  }
}

export function einrichten() {
  $('b-gwrserie').onclick = lauf(() => themenFragen(auswahl()));
  // Im Menü «Mehr» wie bei den Übersichten: die gewählten Pläne, sonst alle angezeigten
  $('b-gwralle').onclick = lauf(() => themenFragen(auswahl().length ? auswahl() : gefiltert()));
  // Auch wer doch nicht startet, findet seine Auswahl beim nächsten Mal wieder
  $('d-themen').onclose = lauf(() => themenMerken(themenAus()));
  $('t-nein').onclick = () => $('d-themen').close();
  $('t-ja').onclick = lauf(() => {
    const weg = themenAus();
    $('d-themen').close();
    return abgleichen(
      gemeint,
      alleThemen.filter(k => !weg.includes(k))
    );
  });
  $('g-alt').onchange = () => {
    // Was man nicht mehr sieht, soll auch nicht gespeichert werden
    if (!$('g-alt').checked) for (const z of alleZeilen()) if (z.verworfen) z.wahl = '';
    zeigen();
  };
  $('g-alleja').onclick = () => alleSetzen('ja');
  $('g-allenein').onclick = () => alleSetzen('nein');
  $('g-alleoffen').onclick = () => alleSetzen('');
  const d = $('d-gwr'),
    schliessen = lauf(async () => {
      if (beruehrt && !(await frage('Ohne zu speichern schliessen? Deine Entscheide gehen verloren.', 'Schliessen')))
        return;
      funde = [];
      d.close();
    });
  $('g-nein').onclick = schliessen;
  d.oncancel = e => {
    e.preventDefault();
    schliessen();
  };
  $('g-ja').onclick = lauf(speichern);
}
