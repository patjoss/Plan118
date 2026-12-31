/* Speicherort wählen: gemeinsamer Ordner, Google Drive oder WebDAV. Darin liegen «Arbeitsordner» und «Veröffentlicht». */
import { Nummern } from '../gemeinsam/nummern.js';
import { Ablage } from '../gemeinsam/ablage.js';
import { gebietVon } from '../gemeinsam/gebiet.js';
import { bild, dialog, el, feld, knopf, lauf } from './grund.js';

export const ARBEIT = 'Arbeitsordner',
  ZIEL = 'Veröffentlicht',
  OBEN = 'Plan118';
export const auftrag = Ablage.auftrag;
export async function namenIn(griff) {
  const m = new Map();
  for await (const [n, h] of griff.entries()) m.set(n, h.kind);
  return m;
}
async function hatPlaene(griff) {
  try {
    for await (const [n] of (await griff.getDirectoryHandle('daten')).entries()) if (n.endsWith('.json')) return true;
  } catch (e) {
    if (e.name !== 'NotFoundError') throw e;
  }
  return false;
}
export const istArbeitsordner = n => n.has('einstellungen.json') || n.get('daten') === 'directory';

// Wie man durch die Ordner eines Dienstes geht. «weg» sind die geöffneten Ordner, zuvorderst eine der Wurzeln.
const DRIVE = {
  wurzeln: async () => [
    { id: 'root', name: 'Meine Ablage' },
    { id: 'ablagen', name: 'Geteilte Ablagen' },
    { id: 'freigegeben', name: 'Für mich freigegeben' }
  ],
  echt: weg => !['ablagen', 'freigegeben'].includes(weg.at(-1).id),
  liste: weg => auftrag('driveListe', weg.at(-1).id),
  neu: (weg, name) => auftrag('driveOrdnerNeu', weg.at(-1).id, name),
  nehmen: weg => auftrag('driveWaehlen', weg.at(-1).id, weg.at(-1).name, weg.map(w => w.name).join(' / '))
};
const teile = weg => weg.slice(1).map(w => w.name);
const WEBDAV = {
  wurzeln: async () => [{ name: (await auftrag('stand')).webdav.server }],
  echt: () => true,
  liste: weg => auftrag('webdavListe', teile(weg)),
  async neu(weg, name) {
    await auftrag('webdavOrdnerNeu', teile(weg), name);
    return { name };
  },
  nehmen: weg => auftrag('webdavWaehlen', teile(weg))
};

// Ordner eines Dienstes durchsuchen. Liefert einen Kandidaten oder null.
async function durchsuchen(dienst, titel) {
  const wurzeln = await dienst.wurzeln(),
    einzige = wurzeln.length === 1;
  let weg = einzige ? [...wurzeln] : [];
  const liste = el('div', { className: 'auswahl' }),
    pfad = el('p', { className: 'klein' }),
    status = el('p', { className: 'fehlertext', role: 'status' });
  let nr = 0;
  const echt = () => weg.length && dienst.echt(weg);
  let nehmen, neuer;
  const zeig = async () => {
    const n = ++nr;
    status.textContent = '';
    pfad.textContent = weg.map(w => w.name).join(' / ') || 'Bitte einen Ordner öffnen.';
    nehmen.disabled = neuer.disabled = !echt();
    const oben =
      weg.length > (einzige ? 1 : 0)
        ? [
            el(
              'button',
              {
                type: 'button',
                onclick() {
                  weg.pop();
                  zeig();
                }
              },
              '‹ Zurück'
            )
          ]
        : [];
    if (!weg.length) {
      liste.replaceChildren(
        ...wurzeln.map(w =>
          el(
            'button',
            {
              type: 'button',
              onclick() {
                weg = [w];
                zeig();
              }
            },
            bild('wolke'),
            w.name
          )
        )
      );
      return;
    }
    liste.replaceChildren(...oben, el('p', { className: 'klein', style: 'padding:10px' }, 'Wird geladen …'));
    try {
      const l = (await dienst.liste(weg)).sort((a, b) => a.name.localeCompare(b.name, 'de-CH'));
      if (n !== nr) return;
      liste.replaceChildren(
        ...oben,
        ...l.map(o =>
          el(
            'button',
            {
              type: 'button',
              onclick() {
                weg.push(o);
                zeig();
              }
            },
            bild('ordner'),
            o.name
          )
        ),
        ...(l.length ? [] : [el('p', { className: 'klein', style: 'padding:10px' }, 'Keine Unterordner.')])
      );
    } catch (e) {
      if (n === nr) {
        liste.replaceChildren(...oben);
        status.textContent = e.message;
      }
    }
  };
  const wahl = await dialog(el('div', { className: 'stapel eng' }, el('h2', {}, titel), pfad, liste, status), zu => {
    nehmen = el('button', { type: 'button', className: 'haupt', onclick: () => zu(weg) }, 'Diesen Ordner nehmen');
    neuer = el(
      'button',
      {
        type: 'button',
        onclick: () => {
          const n = el('input', { placeholder: 'Name des neuen Ordners', ariaLabel: 'Name des neuen Ordners' });
          liste.prepend(
            el(
              'form',
              {
                className: 'zeile',
                style: 'padding:8px;flex-wrap:nowrap',
                onsubmit(e) {
                  e.preventDefault();
                  const name = n.value.trim();
                  if (name)
                    lauf(async () => {
                      const o = await dienst.neu(weg, name);
                      weg.push(o);
                      zeig();
                    })();
                }
              },
              n,
              el('button', {}, 'Anlegen')
            )
          );
          n.focus();
        }
      },
      'Neuer Ordner'
    );
    zeig();
    return el(
      'div',
      { className: 'zeile', style: 'margin-top:20px' },
      neuer,
      el('div', { className: 'sp' }),
      el('button', { type: 'button', onclick: () => zu(null) }, 'Abbrechen'),
      nehmen
    );
  });
  return wahl ? dienst.nehmen(wahl) : null;
}
export const kandidatWaehlen = (art, titel) => {
  const dienst = { drive: DRIVE, webdav: WEBDAV }[art];
  return dienst ? durchsuchen(dienst, titel) : auftrag('ordnerWaehlen', titel);
};

// Art, Bild, Name und Erklärung für die Auswahl
export const ARTEN = [
  [
    'ordner',
    'ordner',
    'Ordner',
    'Netzlaufwerk, lokaler Ordner oder ein Ordner, den Google Drive, OneDrive, Dropbox oder Nextcloud abgleicht'
  ],
  ['drive', 'wolke', 'Google Drive direkt', 'Ohne Zusatzprogramm, mit deinem Google-Konto'],
  ['webdav', 'wolke', 'WebDAV direkt', 'Nextcloud, ownCloud, NAS oder Webserver, ohne Zusatzprogramm']
];
export const angemeldet = (art, stand) =>
  art === 'ordner' || { drive: stand.google, webdav: stand.webdav }[art].angemeldet;
export const anmeldeFelder = (art, stand, neu) =>
  ({ ordner: () => [], drive: googleFelder, webdav: webdavFelder })[art](stand, neu);

// Neu entsteht darin «Plan118» mit beiden Ordnern. Aus dem gewählten Ordner werden Arbeitsordner und Veröffentlichungsordner. Auch wer direkt den Arbeitsordner wählt, kommt ans Ziel.
export async function ortPruefen(k) {
  const g = Ablage.wurzel(k.id, k.name),
    n = await namenIn(g);
  if (istArbeitsordner(n)) return { arbeit: k, ziel: null, bestehend: true, plaene: await hatPlaene(g) };
  if (n.get(ARBEIT) === 'directory') {
    const a = await auftrag('unterordner', k.id, ARBEIT),
      ag = Ablage.wurzel(a.id, a.name);
    return {
      arbeit: a,
      ziel: n.get(ZIEL) === 'directory' ? await auftrag('unterordner', k.id, ZIEL) : null,
      oben: k,
      bestehend: istArbeitsordner(await namenIn(ag)),
      plaene: await hatPlaene(ag)
    };
  }
  if (n.get(OBEN) === 'directory') return ortPruefen(await auftrag('unterordner', k.id, OBEN));
  return { oben: k, unter: k.name !== OBEN, bestehend: false, plaene: false };
}
// Legt an, was noch fehlt. Bestehendes bleibt.
export async function ortAnlegen(f) {
  if (f.unter) {
    await Ablage.wurzel(f.oben.id, f.oben.name).getDirectoryHandle(OBEN, { create: true });
    Object.assign(f, { oben: await auftrag('unterordner', f.oben.id, OBEN), unter: false });
  }
  if (f.oben) {
    const g = Ablage.wurzel(f.oben.id, f.oben.name);
    if (!f.arbeit) {
      await g.getDirectoryHandle(ARBEIT, { create: true });
      f.arbeit = await auftrag('unterordner', f.oben.id, ARBEIT);
    }
    if (!f.ziel) {
      await g.getDirectoryHandle(ZIEL, { create: true });
      f.ziel = await auftrag('unterordner', f.oben.id, ZIEL);
    }
  }
  return f;
}
// Arbeitsordner der früheren Einzelwerkzeuge kennen weder Nummernform noch Gebiet
export async function uebernahmeErgaenzen(g) {
  const e = JSON.parse((await Ablage.lies(g, 'einstellungen.json')) || '{}');
  if (!e.nummernform) {
    const n = await namenIn(await g.getDirectoryHandle('daten')).catch(() => new Map()),
      form = Nummern.formAus([...n.keys()].map(x => /^EP_(.+)\.json$/.exec(x)?.[1]).filter(Boolean));
    if (form)
      await Ablage.einstellungenAendern(g, d => {
        d.nummernform ??= form;
      });
  }
  await gebietErgaenzen(g, e);
}
// Das Gebiet ergibt sich aus den Ortschaften
async function gebietErgaenzen(g, e) {
  if (e.gebiet || !e.orte?.length) return;
  try {
    const gebiet = await gebietVon(e.orte);
    await Ablage.einstellungenAendern(g, d => {
      d.gebiet ??= gebiet;
    });
  } catch (x) {
    // Ohne Internet bleibt es offen, «Ortschaften und Nummern» holt es beim Speichern nach
    console.warn(x);
  }
}
export async function lagePruefen(arbeit, ziel) {
  const l = await auftrag('lage', arbeit, ziel);
  if (l === 'gleich')
    throw new Error('Arbeitsordner und Veröffentlichungsordner müssen zwei verschiedene Ordner sein.');
  if (l) throw new Error('Einer der beiden Ordner liegt im anderen. Bitte zwei getrennte Ordner wählen.');
}
const GLEICHZEITIG = 4;
// nurDateien: ohne Unterordner. schonend: Was am neuen Ort schon liegt, bleibt.
async function kopieren(von, nach, schritt, { ohne = [], nurDateien = false, schonend = false } = {}) {
  const l = [],
    da = schonend ? await namenIn(nach) : new Map(),
    dateien = [];
  for await (const e of von.entries()) if (!ohne.includes(e[0])) l.push(e);
  for (const [n, h] of l) {
    if (h.kind !== 'directory') {
      if (!da.has(n)) dateien.push([n, h]);
    } else if (!nurDateien)
      await kopieren(h, await nach.getDirectoryHandle(n, { create: true }), schritt, { schonend });
  }
  await Promise.all(
    Array.from({ length: GLEICHZEITIG }, async () => {
      for (let d; (d = dateien.shift()); schritt()) await Ablage.schreibe(nach, d[0], await d[1].getFile());
    })
  );
}
const zaehler = melden => {
  let n = 0;
  return () => melden(`Wird kopiert: ${++n} Dateien`);
};
// Fertige PDF an den neuen Ort
export const zielKopieren = (von, nach, melden, schonend) => kopieren(von, nach, zaehler(melden), { schonend });
// Neu beginnen: Einstellungen, Kontakte und Ebenen kommen mit, Pläne nicht. Die Einstellungen zuletzt.
export async function grundlagenKopieren(von, nach) {
  await kopieren(von, nach, () => {}, { ohne: ['einstellungen.json', 'mappen.json'], nurDateien: true });
  const t = await Ablage.lies(von, 'einstellungen.json');
  if (t) await Ablage.schreibe(nach, 'einstellungen.json', t);
}
// Die Pläne zuletzt: Bricht das Kopieren vorher ab, gilt der neue Ort weiterhin als leer
export async function allesKopieren(von, nach, melden) {
  const schritt = zaehler(melden);
  await kopieren(von, nach, schritt, { ohne: ['daten', 'nummern'] });
  let d;
  try {
    d = await von.getDirectoryHandle('daten');
  } catch (e) {
    if (e.name === 'NotFoundError') return;
    throw e;
  }
  await kopieren(d, await nach.getDirectoryHandle('daten', { create: true }), schritt);
}

const ohneSchluesselbund = stand =>
  stand.geheimSicher
    ? []
    : [
        el(
          'p',
          { className: 'klein' },
          'Dieser Computer hat keinen Schlüsselbund. Darum gilt die Anmeldung nur, bis du Plan118 schliesst.'
        )
      ];
// Anmeldung beim WebDAV-Server, gleich in der Einrichtung und in den Einstellungen
function webdavFelder(stand, neu) {
  const w = stand.webdav;
  return w.angemeldet
    ? [el('p', { className: 'gut' }, `Angemeldet bei ${w.server} als ${w.name}.`), ...ohneSchluesselbund(stand)]
    : [webdavFormular(neu)];
}
export function webdavFormular(neu) {
  const adresse = el('input', { placeholder: 'https://cloud.example.ch', autocomplete: 'off', spellcheck: false }),
    name = el('input', { autocomplete: 'off', spellcheck: false }),
    kennwort = el('input', { type: 'password', autocomplete: 'off' });
  const verbinden = knopf(
    'Verbinden',
    async () => {
      if (!adresse.value.trim() || !name.value.trim() || !kennwort.value)
        throw new Error('Bitte Adresse, Benutzername und Kennwort eintragen.');
      neu(await auftrag('webdavAnmelden', adresse.value, name.value.trim(), kennwort.value));
    },
    { className: 'haupt' }
  );
  return el(
    'div',
    {
      className: 'stapel eng',
      onkeydown(e) {
        if (e.key !== 'Enter' || e.target.tagName !== 'INPUT') return;
        e.preventDefault();
        verbinden.click();
      }
    },
    feld('Adresse', adresse, 'Bei Nextcloud und ownCloud genügt die Adresse der Webseite.'),
    feld('Benutzername', name),
    feld(
      'Kennwort',
      kennwort,
      'Bei Nextcloud am besten ein App-Passwort, zu finden unter «Einstellungen», «Sicherheit».'
    ),
    el('div', { className: 'zeile' }, verbinden)
  );
}
// Anmeldung bei Google, gleich in der Einrichtung und in den Einstellungen
function googleFelder(stand, neu) {
  const g = stand.google,
    eigener = knopf('Eigenen Google-Zugang verwenden', async () => neu(await auftrag('zugangWaehlen')), {
      className: 'link',
      style: 'align-self:flex-start'
    });
  if (!g.zugang)
    return [
      el(
        'p',
        {},
        'In dieser Version ist die Anmeldung bei Google noch nicht eingebaut. Bitte vorerst einen Ordner verwenden.'
      ),
      eigener
    ];
  if (!g.angemeldet)
    return [
      el('p', {}, 'Melde dich im Browser mit deinem Google-Konto an. Plan118 sieht danach dieselben Ordner wie du.'),
      el(
        'p',
        { className: 'klein' },
        'Plan118 erhält Zugriff auf dein Google Drive und deine E-Mail-Adresse. Es arbeitet nur in den Ordnern, die du wählst. ',
        knopf('Datenschutz', () => auftrag('oeffnen', 'https://plan118.ch/datenschutz.html'), { className: 'link' })
      ),
      el(
        'div',
        { className: 'zeile' },
        knopf(
          'Mit Google anmelden',
          async b => {
            b.textContent = 'Warte auf die Anmeldung im Browser …';
            try {
              neu(await auftrag('googleAnmelden'));
            } finally {
              b.textContent = 'Mit Google anmelden';
            }
          },
          { className: 'haupt' }
        )
      ),
      eigener
    ];
  return [el('p', { className: 'gut' }, `Angemeldet als ${g.mail || 'Google-Konto'}.`), ...ohneSchluesselbund(stand)];
}
