/* ---------- Öffnen, Ändern, Speichern ---------- */
import { alles, kopf } from './aufbau.js';
import { datei, ohneBilder } from './bestand.js';
import { jetzt } from './extras.js';
import { formular } from './formular.js';
import { $, frage, heute, klon, melde } from './grund.js';
import { bildLaden, bilder } from './karte/grundkarten.js';
import { liste, zeige } from './uebersicht.js';
import { vorschauBald } from './vorschau.js';
import { zustand } from './zustand.js';
import { epLaden, epLoesenAlle, epNummer } from './zuteilung.js';
import { Autospeichern } from '../gemeinsam/autospeichern.js';
import { Nummern } from '../gemeinsam/nummern.js';

export let zurueck = [],
  vor = [],
  grund = '',
  grundZeit = 0;
export async function oeffne(nr, istNeu = false) {
  const roh = await zustand.ablage.lies(datei(nr));
  if (!roh) throw new Error(`${nr} ist nicht mehr in der Ablage.`);
  const d = JSON.parse(roh);
  // Das Online-Paket räumt seine Bilder weg, aber nicht die von einem Konzept, das gerade aufgeht
  zustand.gehtAuf = true;
  try {
    await Promise.all(Object.entries(d.bilder || {}).map(([id, u]) => bildLaden(id, u)));
    selbst.stopp();
    zustand.doc = ohneBilder(d);
  } finally {
    zustand.gehtAuf = false;
  }
  zustand.anfang = istNeu ? null : JSON.stringify(zustand.doc);
  zustand.seitAnfang = istNeu;
  zurueck = [];
  vor = [];
  grund = '';
  zustand.offen = false;
  zustand.wahl = 'seite1';
  $('konflikt').hidden = true;
  zustand.epSuche = '';
  await epLaden();
  zeige('edit');
  alles();
}
const plus = v => {
  const m = String(v).match(/^(\d+)\.(\d+)$/);
  return m ? `${m[1]}.${+m[2] + 1}` : v + '.1';
};
// Vor jeder Änderung aufrufen. Eine Freigabe gilt nur für den freigegebenen Stand, darum beginnt danach eine neue Version.
export function merke(g = '') {
  const t = Date.now();
  if (!g || g !== grund || t - grundZeit > 1500) {
    zurueck.push(JSON.stringify(zustand.doc));
    if (zurueck.length > 100) zurueck.shift();
  }
  grund = g;
  grundZeit = t;
  vor = [];
  if (zustand.doc.freigabe) {
    zustand.doc.freigabe = null;
    zustand.doc.version = plus(zustand.doc.version);
    zustand.doc.stand = heute();
    zustand.doc.pruefen = heute(1);
    zustand.doc.schluss.versionen.push({ v: zustand.doc.version, d: zustand.doc.stand, t: '' });
    melde(
      `Neue Version ${zustand.doc.version} als Entwurf begonnen. Die freigegebene Fassung liegt als PDF im Archiv.`
    );
    setTimeout(kopf);
  }
  geaendert();
}
function geaendert() {
  zustand.offen = zustand.seitAnfang = true;
  selbst.angestossen();
  vorschauBald();
  $('b-undo').disabled = !zurueck.length;
  $('b-redo').disabled = !vor.length;
}
export function schritt(von, nach) {
  if (!von.length || !zustand.doc) return;
  nach.push(JSON.stringify(zustand.doc));
  const r = zustand.doc.revision,
    nr = zustand.doc.nr,
    rm = zustand.doc.rueckmeldungen,
    zu = zustand.doc.zuteilung;
  zustand.doc = JSON.parse(von.pop());
  zustand.doc.rueckmeldungen = rm;
  zustand.doc.zuteilung = zu;
  zustand.doc.revision = r;
  zustand.doc.nr = nr;
  grund = '';
  if (!['seite1', 'schluss'].includes(zustand.wahl) && !zustand.doc.bausteine.some(b => b.id === zustand.wahl))
    zustand.wahl = 'seite1';
  geaendert();
  alles();
}
export const selbst = Autospeichern({
  offen: () => !!zustand.doc && zustand.offen,
  sichern,
  zeigen(art, text) {
    if (!zustand.doc) return;
    $('gespeichert').textContent = {
      offen: 'Wird gleich gespeichert …',
      speichert: 'Wird gespeichert …',
      gut: `Gespeichert um ${jetzt()}`,
      halt: 'Nicht gespeichert, weil jemand anderes das Konzept geändert hat',
      fehler: 'Nicht gespeichert, neuer Versuch folgt: ' + text
    }[art];
    $('gespeichert').classList.toggle('fehler', ['halt', 'fehler'].includes(art));
  }
});
async function sichern() {
  const d = zustand.doc,
    da = await zustand.ablage.lies(datei(d.nr));
  if (!da || JSON.parse(da).revision !== d.revision) {
    $('konflikt').hidden = false;
    return false;
  }
  zustand.offen = false;
  d.revision++;
  try {
    await zustand.ablage.schreibeBald(datei(d.nr), JSON.stringify(paket(d)));
  } catch (e) {
    d.revision--;
    zustand.offen = true;
    throw e;
  }
  const i = zustand.konzepte.findIndex(k => k.nr === d.nr),
    k = klon(d);
  i < 0 ? zustand.konzepte.push(k) : (zustand.konzepte[i] = k);
  return true;
}
// Speichert sofort und bricht ab, wenn es nicht geht
export async function muss() {
  if (!(await selbst.jetzt())) throw new Error($('gespeichert').textContent + '.');
}
// Zurück zum Stand beim Öffnen. Ein neues Konzept verschwindet ganz, Rückmeldungen bleiben.
export async function verwerfen() {
  if (
    !(await frage(
      zustand.anfang
        ? 'Alle Änderungen seit dem Öffnen oder seit dem letzten Veröffentlichen verwerfen?'
        : 'Das neue Konzept mit allem Inhalt löschen?',
      'Verwerfen'
    ))
  )
    return;
  await muss();
  if (!zustand.anfang) {
    const nr = zustand.doc.nr;
    selbst.stopp();
    await epLoesenAlle(nr);
    await zustand.ablage.weg(datei(nr));
    zustand.konzepte = zustand.konzepte.filter(k => k.nr !== nr);
    zustand.doc = null;
    zeige('liste');
    liste();
    return melde('Das neue Konzept ist gelöscht.');
  }
  const r = zustand.doc.revision,
    rm = zustand.doc.rueckmeldungen,
    nr = zustand.doc.nr,
    zuteilung = zustand.doc.zuteilung;
  zustand.doc = JSON.parse(zustand.anfang);
  Object.assign(zustand.doc, { revision: r, rueckmeldungen: rm, nr, zuteilung });
  zurueck = [];
  vor = [];
  zustand.wahl = 'seite1';
  zustand.offen = true;
  await muss();
  zustand.seitAnfang = false;
  alles();
  melde('Die Änderungen sind verworfen.');
}
export const alleKarten = d =>
  [d.seite1.karte, ...d.bausteine.flatMap(b => [b.karte, ...(b.bilder || []).map(p => p.karte)])].filter(Boolean);
export const paket = d => ({
  ...d,
  bilder: Object.fromEntries(
    alleKarten(d)
      .map(k => k.bg?.id)
      .filter(id => bilder.has(id))
      .map(id => [id, bilder.get(id).url])
  )
});
export async function umnummerieren(neu) {
  neu = neu.trim();
  if (neu === zustand.doc.nr) return;
  if (!/^[A-Za-z0-9][\w-]{0,14}$/.test(neu)) {
    formular();
    throw new Error('Die Nummer darf nur Buchstaben, Ziffern und Bindestriche enthalten, zum Beispiel EK-09.');
  }
  if (vergeben(neu, zustand.doc.nr)) {
    formular();
    throw new Error(`${neu} ist schon vergeben.`);
  }
  merke();
  zustand.offen = true;
  await muss();
  await selbst.exklusiv(async () => {
    const alt = zustand.doc.nr;
    if (!(await zustand.ablage.neu(datei(neu), JSON.stringify(paket({ ...zustand.doc, nr: neu }))))) {
      formular();
      throw new Error(`${neu} ist schon vergeben.`);
    }
    zustand.doc.nr = neu;
    zustand.konzepte.push(klon(zustand.doc));
    await zustand.ablage.weg(datei(alt));
    zustand.konzepte = zustand.konzepte
      .filter(k => k.nr !== alt)
      .sort((a, b) => a.nr.localeCompare(b.nr, 'de', { numeric: true }));
    await epNummer(alt, neu);
  });
  alles();
}
// EK-1 und EK-01 gelten als dieselbe Nummer
export const vergeben = (nr, ausser) =>
  zustand.konzepte.some(k => k.nr !== ausser && Nummern.schluessel(k.nr) === Nummern.schluessel(nr));
