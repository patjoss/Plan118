/* Rahmen um die Werkzeuge: Navigation, Startseite, Einstellungen */
import { giltFuer } from '../gemeinsam/lizenz.js';
import { Ablage } from '../gemeinsam/ablage.js';
import { Einrichtung } from './einrichtung.js';
import { Einstellungen } from './einstellungen.js';
import { $, bild, dialog, el, frage, lauf, melde, orgZeigen } from './grund.js';
import { Hilfe } from './hilfe.js';
import { Kalender } from './kalender.js';
import { Offen } from './offen.js';
import { Mappe } from './mappe.js';
import { Nachlauf } from './nachlauf.js';
import { Online } from './online.js';
import { auftrag, kandidatWaehlen, webdavFormular } from './speicherort.js';
import { startseite } from './startseite.js';
import { Versionen } from './versionen.js';
import { Zugang } from './zugang.js';

export const WERKZEUGE = [
  ['einsatzplan', 'plan', 'Einsatzpläne'],
  ['feuerwehrplan', 'fplan', 'Feuerwehrpläne'],
  ['einsatzkonzept', 'konzept', 'Einsatzkonzepte'],
  ['waldkarten', 'wald', 'Waldbrandkarten'],
  ['einsatzinfo', 'sperre', 'Einsatzinformationen'],
  ['hochwasser', 'wasser', 'Hochwasserpläne']
]; // Ordner, Bild, Name
export const Huelle = (window.Huelle = {
  seite: 'start',
  geladen: {},
  laufend: {},
  nachladen: null, // läuft, bis alle Werkzeuge da sind
  warten: {},
  nebenbei: new Map(), // was im Hintergrund läuft: wer, Text
  lizenz: null, // aus einem geprüften Schlüssel: Nummer, Name, Ablauf (gemeinsam/lizenz.js)
  standWartet: false,
  amOeffnen: new Map(), // in welchem Werkzeug gerade ein Plan aufgeht
  async oeffnen() {
    const e = JSON.parse((await Ablage.lies(Ablage.wurzel('arbeit', ''), 'einstellungen.json')) || '{}');
    if (e.schutz) {
      const s = await auftrag('stand');
      orgZeigen(e.org);
      if (!(await Zugang.pruefen(e, s.vorgabe ? '' : 'Anderen Speicherort wählen'))) return Einrichtung.starten();
    }
    $('programm').hidden = false;
    await this.neuLaden();
    await this.zeige('start');
    Online.beginnen();
  },
  // Jedes Werkzeug läuft in einem eigenen Rahmen. Nach einem Wechsel des Speicherorts beginnen alle von vorn.
  async neuLaden() {
    const e = JSON.parse((await Ablage.lies(Ablage.wurzel('arbeit', ''), 'einstellungen.json')) || '{}');
    orgZeigen(e.org);
    await this.lizenzLesen(e);
    await Versionen.pruefen(e);
    this.geladen = {};
    this.laufend = {};
    for (const r of document.querySelectorAll('iframe.werkzeug')) r.remove();
    await this.werkzeug('einsatzplan');
    // Die übrigen im Hintergrund, damit die Startseite sofort da ist
    this.nachladen = (async () => {
      for (const [w] of WERKZEUGE)
        await this.werkzeug(w).catch(x => {
          console.error(x);
          melde(x.message, true);
        });
      this.standNeu();
    })();
  },
  // Der Schlüssel liegt bei den Einstellungen im Arbeitsordner und gilt darum für alle, die damit arbeiten
  async lizenzLesen(e) {
    this.lizenz = e.lizenz
      ? await auftrag('lizenzPruefen', e.lizenz).catch(x => (console.warn('lizenz', x.message), null))
      : null;
    if (this.lizenz) this.lizenz.fremd = !giltFuer(this.lizenz, e.org?.name);
  },
  // Lädt ein Werkzeug, wenn es noch nicht da ist
  werkzeug(name) {
    return (this.laufend[name] ??= (async () => {
      const da = new Promise(r => {
          this.warten[name] = r;
        }),
        rahmen = el('iframe', {
          id: 'w-' + name,
          className: 'werkzeug',
          title: WERKZEUGE.find(w => w[0] === name)[2],
          hidden: true,
          src: name + '/index.html'
        });
      $('programm').append(rahmen);
      const w = await da;
      await w.laden();
      return (this.geladen[name] = w);
    })().catch(e => {
      delete this.laufend[name];
      $('w-' + name)?.remove();
      throw e;
    }));
  },
  bereit(w) {
    Hilfe.imWerkzeug($('w-' + w.art).contentDocument);
    this.warten[w.art]?.(w);
  },
  rahmenZeigen(name) {
    for (const [w] of WERKZEUGE) {
      const r = $('w-' + w);
      if (r) r.hidden = w !== name;
    }
  },
  // Vor einem Wechsel oder Update: Alles muss gespeichert sein
  async gesichert() {
    for (const x of [Online, Mappe]) if (x.beschaeftigt()) throw new Error(x.beschaeftigt());
    if (this.ebeneLaeuft()) throw new Error('Die Daten einer Kartenebene werden noch geholt. Bitte kurz warten.');
    for (const w of Object.values(this.geladen)) if (w.beschaeftigt?.()) throw new Error(w.beschaeftigt());
    for (const name of Nachlauf.offeneFragen) await this.zeige(name); // die Frage soll zu sehen sein
    for (const w of Object.values(this.geladen))
      if (!(await w.sichern())) throw new Error(`Im offenen Plan sind Änderungen nicht gespeichert. ${w.grund()}`);
  },
  async einstellungenNeu() {
    for (const w of Object.values(this.geladen)) await w.einstellungenNeu();
  },
  // Ein Werkzeug hat etwas geschrieben, das ein anderes auch zeigt
  fremdGeaendert(name) {
    this.geladen[name]?.fremdGeaendert().catch(e => console.warn(e));
  },
  // Hydranten und Kartenebenen gelten für alle Werkzeuge
  grundlagenGeaendert(von) {
    for (const [w] of WERKZEUGE) if (w !== von) this.fremdGeaendert(w);
  },
  dossier: (art, schluessel) => Mappe.neu(art, schluessel),
  zielGeaendert: () => Online.zielGeaendert(),
  melde, // auch für Werkzeuge, die gerade nicht zu sehen sind
  ebeneLaeuft() {
    return [...this.nebenbei.keys()].some(k => k.startsWith('ebene-'));
  },
  // Was ein Werkzeug im Hintergrund tut, steht auf jeder Seite unten im Menü
  hintergrund(wer, text) {
    if (text) this.nebenbei.set(wer, text);
    else this.nebenbei.delete(wer);
    $('n-hintergrund').replaceChildren(...[...this.nebenbei.values()].map(t => el('span', {}, t)));
    $('n-hintergrund').hidden = !this.nebenbei.size;
  },
  schmal(an) {
    $('programm').classList.toggle('schmal', an);
  },
  // Im Menü steht, bei wie vielen Plänen ein Termin vorbei ist
  faelligZeigen() {
    const n = Offen.ueberfaellig(),
      knopf = $('n-offen');
    knopf?.querySelector('.faellig')?.remove();
    if (n) knopf?.append(el('span', { className: 'faellig', title: `${n} überfällig` }, String(n)));
  },
  // Nie zwischen Drücken und Loslassen neu zeichnen, sonst verschwindet der Knopf und der Klick geht verloren
  standNeu() {
    this.standWartet = gedrueckt;
    if (gedrueckt) return;
    this.faelligZeigen();
    if (this.seite === 'start') startseite();
    if (this.seite === 'kalender') Kalender.zeige();
    if (this.seite === 'offen') Offen.zeige();
  },
  ordnerWaehlen: async titel => kandidatWaehlen((await auftrag('stand')).art, titel),

  // «vorne»: aus dem Menü geöffnet, die Einstellungen beginnen dann bei der Übersicht
  async zeige(seite, vorne = false) {
    $('warten').hidden = true;
    this.seite = seite;
    $('start').hidden = seite !== 'start';
    $('kalender').hidden = seite !== 'kalender';
    $('offen').hidden = seite !== 'offen';
    $('mappe').hidden = seite !== 'mappe';
    $('einstellungen').hidden = seite !== 'einst';
    if (seite !== 'einst') $('programm').classList.remove('geteilt');
    this.rahmenZeigen(seite);
    $('nav').replaceChildren(
      ...[
        ['start', 'start', 'Startseite'],
        ['offen', 'offen', 'Offene Punkte'],
        ['kalender', 'kalender', 'Kalender'],
        ['Pläne'],
        ...WERKZEUGE,
        [],
        ['mappe', 'ordner', 'Ordner drucken'],
        ['hilfe', 'hilfe', 'Anleitung'],
        ['einst', 'einst', 'Einstellungen']
      ].map(([k, ic, t]) => {
        if (!ic) return k ? el('h2', {}, k) : el('hr');
        const b = el('button', { type: 'button', title: t, onclick: lauf(() => this.zeige(k, true)) }, bild(ic), t);
        b.id = 'n-' + k;
        if (k === 'hilfe') {
          b.title = 'Anleitung zu dieser Seite (F1)';
          b.setAttribute('aria-pressed', String(Hilfe.offen()));
          b.onclick = Hilfe.umschalten;
        }
        if (k === seite) b.setAttribute('aria-current', 'page');
        return b;
      })
    );
    this.faelligZeigen();
    if (seite === 'einst') return vorne ? Einstellungen.uebersicht() : Einstellungen.zeige();
    if (seite === 'mappe') return Mappe.zeige();
    const uebersicht = { kalender: Kalender, offen: Offen }[seite];
    if (uebersicht) {
      uebersicht.zeige();
      for (const w of Object.values(this.geladen)) await w.frisch();
      if (this.seite === seite) uebersicht.zeige();
      return;
    }
    if (seite === 'start') {
      startseite(true);
      for (const w of Object.values(this.geladen)) await w.frisch();
      return;
    }
    // Ist das Werkzeug noch nicht bereit, zeigt das Logo, dass es kommt
    if (!this.geladen[seite]) $('warten').hidden = false;
    let w;
    try {
      w = await this.werkzeug(seite);
    } finally {
      if (this.seite === seite) $('warten').hidden = true;
    }
    if (this.seite !== seite) return;
    this.rahmenZeigen(seite);
    this.schmal(!!w.gross?.());
    w.zeigeWerkzeug();
    if (Nachlauf.offeneFragen.delete(seite)) w.sichern();
  },
  // Zuerst die Seite wechseln, denn eine Karte braucht beim Aufbau ihre Grösse
  async imWerkzeug(name, f) {
    await this.zeige(name);
    const w = this.geladen[name],
      dran = f(w);
    this.amOeffnen.set(name, dran);
    try {
      await dran;
    } finally {
      if (this.amOeffnen.get(name) === dran) this.amOeffnen.delete(name);
    }
  },
  versionZeigen(s) {
    $('n-version').replaceChildren(
      el('img', { src: 'plan118.svg', alt: '' }),
      el('span', {}, `Plan118 ${s.version}`),
      ...(s.art === 'neu' ? [el('b', {}, 'Update verfügbar')] : [])
    );
    if (Einstellungen.istOffen('version')) Einstellungen.zeige();
  }
});
let gedrueckt = false; // eine Maustaste oder ein Finger ist unten
// Beim Schliessen zuerst speichern, was noch offen ist, und das Fenster danach schliessen
export let schliesst = false,
  verwerfen = false;
// Der Startbildschirm geht weg, sobald das Programm bereit ist, auch wenn das Logo noch nicht fertig aufgefaltet ist
function geladen() {
  const l = $('laden');
  l.classList.add('fertig');
  l.inert = true;
  setTimeout(() => l.remove(), 250);
}

export function einrichten() {
  const los = () =>
    setTimeout(() => {
      gedrueckt = false;
      if (Huelle.standWartet) Huelle.standNeu();
    });
  addEventListener('pointerdown', () => (gedrueckt = true), true);
  for (const x of ['pointerup', 'pointercancel', 'blur']) addEventListener(x, los, true);

  addEventListener('focus', () => Versionen.nochmals().catch(e => console.warn('datenstand', e.message)));
  Hilfe.einrichten();
  $('n-version').onclick = lauf(() => Einstellungen.springe('version'));

  Nachlauf.beginnen();
  window.plan118.beiUpdate(s => Huelle.versionZeigen(s));

  addEventListener('beforeunload', e => {
    const offen =
      Online.beschaeftigt() ||
      Mappe.beschaeftigt() ||
      Huelle.ebeneLaeuft() ||
      Nachlauf.offen() ||
      Object.values(Huelle.geladen).some(w => w.ungespeichert() || w.beschaeftigt?.());
    if (verwerfen || !offen) return;
    e.preventDefault();
    if (schliesst) return;
    schliesst = true;
    (async () => {
      try {
        verwerfen = await Huelle.gesichert().then(
          () => true,
          x => frage('Trotzdem schliessen?', x.message, 'Verwerfen und schliessen', 'Zurück')
        );
        verwerfen &&= await Nachlauf.vorSchluss();
      } finally {
        schliesst = false;
      }
      if (verwerfen) window.close();
    })();
  });

  lauf(async () => {
    Huelle.versionZeigen(await auftrag('updateStand'));
    const s = await auftrag('stand');
    if (!s.orte.arbeit || s.vorgabe?.offen) {
      geladen();
      return Einrichtung.starten();
    }
    // Ist der Speicherort nicht erreichbar (Netzlaufwerk getrennt, abgemeldet), hilft nur ein neuer Versuch oder die neue Auswahl
    try {
      await Huelle.oeffnen();
      geladen();
    } catch (e) {
      geladen();
      console.error(e);
      $('programm').hidden = true;
      const w = await dialog(
        el(
          'div',
          { className: 'stapel' },
          el('h2', {}, 'Der Speicherort ist nicht erreichbar'),
          el('p', {}, s.orte.arbeit.anzeige),
          el('p', {}, e.message)
        ),
        zu =>
          el(
            'div',
            { className: 'zeile', style: 'margin-top:24px' },
            !s.vorgabe && el('button', { type: 'button', onclick: () => zu('neu') }, 'Anderen Speicherort wählen'),
            el('div', { className: 'sp' }),
            s.art !== 'ordner' && el('button', { type: 'button', onclick: () => zu('anmelden') }, 'Neu anmelden'),
            el('button', { type: 'button', className: 'haupt', onclick: () => zu('nochmals') }, 'Nochmals versuchen')
          )
      );
      if (w === 'neu') return Einrichtung.starten();
      if (w === 'anmelden' && s.art === 'drive') await auftrag('googleAnmelden');
      if (w === 'anmelden' && s.art === 'webdav')
        await dialog(
          el('div', { className: 'stapel eng' }, el('h2', {}, 'Neu anmelden'), el('p', {}, s.orte.arbeit.anzeige)),
          zu =>
            el(
              'div',
              { className: 'stapel eng' },
              webdavFormular(() => zu(true)),
              el('button', { type: 'button', onclick: () => zu(false) }, 'Abbrechen')
            )
        );
      location.reload();
    }
  })();
}
