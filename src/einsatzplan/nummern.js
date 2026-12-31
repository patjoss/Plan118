/* ---------- Plannummern: reservieren, prüfen, doppelte auflösen (Regeln in gemeinsam/nummern.js) ---------- */
import { anhaengeZeigen } from './anhangnamen.js';
import { anhangOrdner, holeAnhang } from './dossier.js';
import { $, el, frage, ichBin, lauf, melde } from './grund.js';
import { geaendertMerken, titel } from './plan.js';
import { dateiname, lies, listeLaden, schreibe, unter } from './planliste.js';
import { entfernteLoeschen, selbst } from './speichern.js';
import { zustand } from './zustand.js';
import { Nummern } from '../gemeinsam/nummern.js';
import { epNr, nrForm, nrGleich } from '../teile/organisation.js';

// Pläne aus der Zeit vor Plan118 haben noch keine eigene Kennung. Sie muss für alle dieselbe sein, darum aus der Nummer.
export const uidVon = p => p.uid || (p.nr ? 'alt-' + p.nr : crypto.randomUUID());
let reserviert = null;
export function nrStand(t, fehler) {
  const s = $('nr-stand');
  s.textContent = t;
  s.classList.toggle('fehler', !!fehler);
}

// Alle Nummern, die es im Speicherort gibt, frisch gelesen. Kopien wie «EP_8953-0048 (1).json» zählen mit.
async function dateienMitNummer() {
  const l = [];
  for await (const [n, h] of (await unter('daten')).entries()) {
    const m = h.kind === 'file' && n.match(/^EP_(.+?)(?: \(\d+\))?\.json$/);
    if (m) l.push({ name: n, nr: m[1] });
  }
  return l;
}
// Ein Feuerwehrplan ohne Einsatzplan belegt seine Nummer auch
async function fpNummern() {
  const l = [];
  for await (const [n] of (await unter('feuerwehrplaene')).entries()) {
    const m = n.match(/^FP_(.+?)(?: \(\d+\))?\.json$/);
    if (m) l.push(m[1]);
  }
  return l;
}
// Ein anderer Plan mit derselben Nummer, sonst null
async function anderer(nr, uid) {
  const daten = await unter('daten');
  for (const d of (await dateienMitNummer()).filter(d => nrGleich(d.nr, nr))) {
    const t = await lies(daten, d.name);
    if (!t) continue;
    let p;
    try {
      p = JSON.parse(t);
    } catch {
      continue;
    }
    if (nrGleich(p.nr, nr) && uidVon(p) !== uid) return p;
  }
  return null;
}
export async function nummerFreigeben() {
  const r = reserviert;
  reserviert = null;
  localStorage.removeItem('reservation');
  if (r) await Nummern.freigeben(await unter('nummern'), 'EP', r.nr, r.uid);
}
// Wurde Plan118 geschlossen, bevor der Plan gespeichert war, wird die Nummer beim nächsten Start wieder frei
export async function reservationAufraeumen() {
  const t = localStorage.getItem('reservation');
  if (!t || zustand.doc) return;
  reserviert = JSON.parse(t);
  await nummerFreigeben();
}
// Reserviert zuerst und schaut danach nach, ob es die Nummer schon gibt. Nur in dieser Reihenfolge bleibt keine Lücke.
async function nummerReservieren(nr, uid) {
  const dir = await unter('nummern'),
    r = await Nummern.reservieren(dir, 'EP', nr, uid, ichBin());
  if (!r.gut) return { gut: false, text: `${epNr(nr)} ist gerade${r.von ? ` bei ${r.von}` : ''} in Arbeit.` };
  const p = await anderer(nr, uid);
  if (p) {
    await Nummern.freigeben(dir, 'EP', nr, uid);
    return { gut: false, text: `${epNr(p.nr)} gibt es schon (${p.name || p.strasse || 'ohne Name'}).` };
  }
  return { gut: true };
}
async function freieNummer(plz, uid) {
  const kontext = { plz, art: 'EP', jahr: new Date().getFullYear() },
    belegt = [...(await dateienMitNummer()).map(d => d.nr), ...(await fpNummern())];
  for (let i = 0; i < 40; i++) {
    const nr = Nummern.bauen(nrForm(), kontext, Nummern.naechste(nrForm(), kontext, belegt));
    if ((await nummerReservieren(nr, uid)).gut) return nr;
    belegt.push(nr);
  }
  throw new Error('Es wurde keine freie Nummer gefunden. Bitte von Hand eintragen.');
}
function nummerUebernehmen(p, nr) {
  reserviert = { nr, uid: p.uid };
  localStorage.setItem('reservation', JSON.stringify(reserviert));
  $('form').elements.nr.value = p.nr = nr;
  titel();
  nrStand('Reserviert für diesen Plan.');
  if (zustand.istNeu && zustand.geaendert) selbst.angestossen();
}
export async function nummerVorschlagen(plz) {
  const p = zustand.doc;
  nrStand('Nächste freie Nummer wird gesucht …');
  try {
    if (reserviert) await nummerFreigeben();
    if (zustand.doc !== p) return;
    p.nr = '';
    const nr = await freieNummer(plz, p.uid);
    if (zustand.doc !== p || !zustand.istNeu) return Nummern.freigeben(await unter('nummern'), 'EP', nr, p.uid);
    nummerUebernehmen(p, nr);
    zustand.nrAuto = true;
  } catch (e) {
    if (zustand.doc === p) nrStand('Noch keine Nummer. ' + e.message, true);
  }
}
async function nummerVonHand() {
  if (!zustand.istNeu) return;
  const p = zustand.doc,
    v = $('form').elements.nr.value.trim();
  if (v && reserviert?.nr === v && p.nr === v) return;
  if (reserviert) await nummerFreigeben();
  p.nr = '';
  titel();
  if (!v) {
    nrStand('');
    return;
  }
  const l = Nummern.lesen(nrForm(), v);
  if (!l) {
    nrStand(`Die Nummer braucht die Form ${Nummern.beispiel(nrForm())}.`, true);
    return;
  }
  const nr = Nummern.bauen(nrForm(), l, l.nr);
  nrStand('Nummer wird geprüft …');
  try {
    const r = await nummerReservieren(nr, p.uid);
    if (zustand.doc !== p || !zustand.istNeu) {
      if (r.gut) await Nummern.freigeben(await unter('nummern'), 'EP', nr, p.uid);
      return;
    }
    if (r.gut) nummerUebernehmen(p, nr);
    else nrStand(r.text + ' Bitte eine andere wählen.', true);
  } catch (e) {
    nrStand('Die Nummer konnte nicht geprüft werden. ' + e.message, true);
  }
}
// Der neue Plan ist schon gespeichert, die Person möchte aber eine andere Nummer
async function nummerWechseln() {
  const f = $('form').elements.nr,
    v = f.value.trim(),
    alt = zustand.doc.nr,
    l = Nummern.lesen(nrForm(), v),
    nr = l && Nummern.bauen(nrForm(), l, l.nr);
  if (v === alt) return;
  if (!nr || nrGleich(nr, alt)) {
    f.value = alt;
    nrStand(nr ? '' : `Die Nummer braucht die Form ${Nummern.beispiel(nrForm())}. Es bleibt bei ${alt}.`, !nr);
    return;
  }
  nrStand('Nummer wird geprüft …');
  const r = await nummerReservieren(nr, zustand.doc.uid);
  if (!r.gut) {
    f.value = alt;
    nrStand(`${r.text} Es bleibt bei ${alt}.`, true);
    return;
  }
  try {
    const daten = await unter('daten'),
      p = JSON.parse(await lies(daten, dateiname(alt)));
    if (p.revision !== zustand.doc.revision)
      throw new Error(
        `${p.bearbeitetVon || 'Jemand'} hat diesen Plan inzwischen geändert. Bitte zuerst zurück zur Liste.`
      );
    const namen = p.anhaenge.map(a => a.datei);
    await umnummerieren(p, nr);
    if (!(await daten.neu(dateiname(nr), JSON.stringify(p)))) throw new Error(`${epNr(nr)} wurde soeben vergeben.`);
    await daten.removeEntry(dateiname(alt));
    await entfernteLoeschen(alt, [...namen, ...zustand.wegDateien]);
    Object.assign(zustand.doc, { nr, revision: p.revision });
    for (const a of zustand.doc.anhaenge) a.datei = a.datei.replace(alt, nr);
    zustand.neueDateien = new Map([...zustand.neueDateien].map(([n, x]) => [n.replace(alt, nr), x]));
    zustand.wegDateien = [];
    zustand.listeAlt = true;
    f.value = nr;
    titel();
    anhaengeZeigen();
    nrStand('');
  } catch (e) {
    f.value = alt;
    nrStand('');
    throw e;
  } finally {
    await Nummern.freigeben(await unter('nummern'), 'EP', nr, zustand.doc.uid).catch(e => console.warn(e));
  }
}
// Gibt dem Plan die neue Nummer und legt seine Anhänge unter dem neuen Namen ab. Liefert die Namen, die fehlen.
async function umnummerieren(p, nr) {
  const alt = p.nr,
    fehlt = [];
  for (const a of p.anhaenge || []) {
    const f = await holeAnhang({ ...p, nr: alt }, a.datei),
      neu = a.datei.replace(alt, nr);
    if (f) await schreibe(await anhangOrdner(nr, true), neu, f);
    else fehlt.push(a.datei);
    a.datei = neu;
  }
  p.nr = nr;
  p.revision = (p.revision || 0) + 1;
  return fehlt;
}
// Vor dem ersten Speichern: Die Nummer im Feld ist geprüft und gehört immer noch uns
export async function nummerSichern() {
  const v = $('form').elements.nr.value.trim();
  if (!v && /^\d{4}/.test(zustand.doc.ort.trim())) await nummerVorschlagen(zustand.doc.ort.trim().slice(0, 4));
  else if (v !== zustand.doc.nr || !reserviert) await nummerVonHand();
  if (!zustand.doc.nr)
    throw new Error($('nr-stand').textContent || 'Bitte zuerst die Nummer oder PLZ und Ort eintragen.');
  const r = await nummerReservieren(zustand.doc.nr, zustand.doc.uid);
  if (!r.gut) {
    zustand.doc.nr = '';
    nrStand(r.text, true);
    throw new Error(r.text + ' Bitte eine andere Nummer wählen.');
  }
}
export async function nummerEindeutig(p) {
  const q = await anderer(p.nr, uidVon(p));
  if (q)
    throw new Error(
      `${epNr(p.nr)} gibt es doppelt, auch für «${q.name || q.strasse || 'ohne Name'}». Bitte zuerst in der Liste einem der beiden Pläne eine neue Nummer geben.`
    );
}

/* Doppelte Nummern entstehen nur, wenn ein Abgleichprogramm Änderungen verspätet überträgt. Beide Pläne bleiben erhalten. */
export let konflikte = []; // [{nr, plaene:[{name, p}]}]
// Liefert die Dateien zurück, die nur Kopien desselben Plans oder unbrauchbar sind
export function konflikteSuchen(kopien) {
  const m = new Map(),
    rest = [];
  for (const p of zustand.plaene) {
    const k = Nummern.schluessel(p.nr);
    if (!m.has(k)) m.set(k, []);
    m.get(k).push({ name: dateiname(p.nr), p });
  }
  for (const x of kopien) {
    const da = x.p?.nr && m.get(Nummern.schluessel(x.p.nr));
    if (da && !da.some(y => uidVon(y.p) === uidVon(x.p))) da.push(x);
    else rest.push(x.name);
  }
  konflikte = [...m.values()].filter(l => l.length > 1).map(l => ({ nr: l[0].p.nr, plaene: l }));
  return rest;
}
export function konflikteZeigen() {
  $('doppelbalken').hidden = !konflikte.length;
  $('doppel-liste').replaceChildren(
    ...konflikte.map(k =>
      el(
        'div',
        { className: 'zeile' },
        el('b', {}, epNr(k.nr)),
        ...k.plaene.map(x => {
          const n = [x.p.name || 'ohne Name', x.p.strasse].filter(Boolean).join(', ');
          return el(
            'span',
            { className: 'zeile' },
            n,
            el(
              'button',
              { type: 'button', ariaLabel: `${n}: neue Nummer geben`, onclick: lauf(() => neueNummer(k, x)) },
              'Neue Nummer geben'
            )
          );
        })
      )
    )
  );
}
async function neueNummer(k, x) {
  const daten = await unter('daten'),
    p = JSON.parse(await lies(daten, x.name)),
    alt = p.nr,
    uid = p.uid || crypto.randomUUID(),
    plz = (p.ort || '').match(/^\d{4}/)?.[0] || Nummern.lesen(nrForm(), alt)?.plz;
  if (!plz) throw new Error('In diesem Plan fehlt die Postleitzahl. Bitte zuerst eintragen.');
  const nr = await freieNummer(plz, uid);
  try {
    if (
      !(await frage(
        `«${p.name || p.strasse}» bekommt die Nummer ${epNr(nr)} statt ${epNr(alt)}. Die Anhänge werden mitgenommen und umbenannt.` +
          (p.veroeffentlicht ? ' Danach musst du den Plan neu veröffentlichen.' : ''),
        'Neue Nummer geben'
      ))
    )
      return;
    const fehlt = await umnummerieren(p, nr);
    Object.assign(p, { uid, pdfOffen: true });
    geaendertMerken(p);
    if (!(await daten.neu(dateiname(nr), JSON.stringify(p))))
      throw new Error(`${epNr(nr)} wurde soeben vergeben. Bitte nochmals versuchen.`);
    await daten.removeEntry(x.name);
    // Trug der Plan den richtigen Dateinamen, übernimmt ihn der andere, der bisher als Kopie danebenlag
    const rest = k.plaene.filter(y => y !== x);
    if (
      x.name === dateiname(alt) &&
      rest[0].name !== dateiname(rest[0].p.nr) &&
      (await daten.neu(dateiname(rest[0].p.nr), await lies(daten, rest[0].name)))
    )
      await daten.removeEntry(rest[0].name);
    await listeLaden();
    melde(
      `Der Plan heisst jetzt ${epNr(nr)}.` + (fehlt.length ? ' Diese Anhänge fehlen: ' + fehlt.join(', ') : ''),
      fehlt.length > 0
    );
  } finally {
    await Nummern.freigeben(await unter('nummern'), 'EP', nr, uid).catch(e => console.warn(e));
  }
}

export function einrichten() {
  $('form').elements.nr.onchange = lauf(async () => {
    await selbst.ruhe();
    if (zustand.istNeu) await nummerVonHand();
    else if (zustand.nrFrei) await selbst.exklusiv(nummerWechseln);
  });
}
