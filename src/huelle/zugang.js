/* Kennwort der Organisation. Alle, die mit Plan118 arbeiten, kennen es und geben es pro Computer einmal ein.
   Damit sind die Zugangsdaten in einstellungen.json verschlüsselt (Kennwort der Online-Seite, Webserver und LAGORIS). Die Pläne selbst sind es nicht:
   Wer sie sehen darf, regeln die Rechte am Arbeitsordner.
   In «schutz» stehen Salz, Runden und eine Probe, an der sich zeigt, ob ein Kennwort stimmt. Ein neues Kennwort hat ein neues Salz. */
import { Ablage } from '../gemeinsam/ablage.js';
import { dialog, el, feld, knopf } from './grund.js';
import { mangel, vorschlag } from './kennwort.js';
import { auftrag } from './speicherort.js';

const RUNDEN = 600000,
  PROBE = 'plan118',
  GEHEIM = ['kennwort', 'server', 'lagorisPasswort']; // was in e.online nie lesbar stehen soll, sobald es ein Kennwort gibt
const text = s => new TextEncoder().encode(s),
  b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))),
  roh = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

const gemerkt = new Map(); // Ableiten dauert, darum pro Salz und Kennwort nur einmal
function ableiten({ salz, runden }, kennwort) {
  const n = salz + kennwort;
  if (!gemerkt.has(n))
    gemerkt.set(
      n,
      crypto.subtle
        .importKey('raw', text(kennwort.normalize('NFC')), 'PBKDF2', false, ['deriveKey'])
        .then(k =>
          crypto.subtle.deriveKey(
            { name: 'PBKDF2', hash: 'SHA-256', salt: roh(salz), iterations: runden },
            k,
            { name: 'AES-GCM', length: 256 },
            false,
            ['encrypt', 'decrypt']
          )
        )
    );
  return gemerkt.get(n);
}
export async function zu(k, wert) {
  const iv = crypto.getRandomValues(new Uint8Array(12)),
    c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, text(JSON.stringify(wert))));
  return b64([...iv, ...c]);
}
async function auf(k, s) {
  const b = roh(s);
  return JSON.parse(
    new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.subarray(0, 12) }, k, b.subarray(12)))
  );
}
// Der Schlüssel, wenn das Kennwort stimmt, sonst null
export async function schluessel(schutz, kennwort) {
  const k = await ableiten(schutz, kennwort);
  return (await auf(k, schutz.probe).catch(() => null)) === PROBE ? k : null;
}
export async function neuerSchutz(kennwort) {
  const s = { runden: RUNDEN, salz: b64(crypto.getRandomValues(new Uint8Array(16))) };
  s.probe = await zu(await ableiten(s, kennwort), PROBE);
  return s;
}
// Zugangsdaten in e.online öffnen und wieder verschliessen. Ohne Kennwort der Organisation bleibt alles, wie es ist.
export async function geheimesAuf(e, k) {
  if (!e.online?.geheim) return;
  const { geheim, ...rest } = e.online;
  e.online = { ...rest, ...(await auf(k, geheim)) };
}
export async function geheimesZu(e, k) {
  const da = GEHEIM.filter(n => e.online?.[n]);
  if (!da.length) return;
  const g = Object.fromEntries(da.map(n => [n, e.online[n]]));
  for (const n of da) delete e.online[n];
  e.online.geheim = await zu(k, g);
}

const hier = async () => (await auftrag('geheimLesen', 'zugang'))?.kennwort || '',
  wurzel = () => Ablage.wurzel('arbeit', '');
async function meiner(e) {
  const kw = await hier();
  return kw ? schluessel(e.schutz, kw) : null;
}
async function meinerOderFehler(e) {
  const k = await meiner(e);
  if (!k)
    throw new DOMException(
      'Das Kennwort der Organisation ist neu. Plan118 fragt beim nächsten Start danach.',
      'ZugangError'
    );
  return k;
}
export const Zugang = {
  hier,
  async oeffnen(e) {
    if (e.schutz) await geheimesAuf(e, await meinerOderFehler(e));
    return e;
  },
  async schliessen(e) {
    if (e.schutz) await geheimesZu(e, await meinerOderFehler(e));
    return e;
  },
  bekannt: async e => !e.schutz || !!(await meiner(e)),
  // Stimmt es, merkt es sich dieser Computer
  async eingeben(e, kennwort) {
    if (!(await schluessel(e.schutz, kennwort.trim()))) throw new Error('Das Kennwort stimmt nicht.');
    await this.merken(kennwort.trim());
  },
  // Warum taugt ein neues Kennwort nicht? Leer heisst: Es ist gut.
  mangel(kennwort, e) {
    if (!kennwort) return 'Bitte ein Kennwort eintragen.';
    if (kennwort === e.online?.kennwort)
      return 'Das ist das Kennwort der Online-Seite. Das kennen alle, die Pläne nur ansehen. Bitte ein anderes nehmen.';
    return mangel(kennwort, { org: e.org?.name, orte: e.orte });
  },
  merken: kennwort => auftrag('geheimSetzen', 'zugang', kennwort ? { kennwort } : null),
  // Setzen, ändern oder mit leerem Kennwort entfernen. Gibt es schon eines, braucht es das bisherige.
  async setzen(kennwort, bisher) {
    const vorher = await hier();
    try {
      return await Ablage.einstellungenAendern(wurzel(), async e => {
        if (e.schutz) {
          if (!(await schluessel(e.schutz, bisher))) throw new Error('Das bisherige Kennwort stimmt nicht.');
          await this.merken(bisher);
        }
        await this.oeffnen(e);
        const f = kennwort && this.mangel(kennwort, e);
        if (f) throw new Error(f);
        if (kennwort) e.schutz = await neuerSchutz(kennwort);
        else delete e.schutz;
        await this.merken(kennwort);
        await this.schliessen(e);
      });
    } catch (x) {
      await this.merken(vorher);
      throw x;
    }
  },
  // Niemand weiss es mehr: Ein neues gilt, verloren gehen nur die Zugangsdaten
  async zuruecksetzen(g, neu) {
    await Ablage.einstellungenAendern(g, async e => {
      const f = this.mangel(neu, e);
      if (f) throw new Error(f);
      e.schutz = await neuerSchutz(neu);
      if (e.online) delete e.online.geheim;
    });
    await this.merken(neu);
  },
  vergessen(e, g, fertig) {
    const name = el('input', { autocomplete: 'off', spellcheck: false }),
      neu = el('input', {
        value: vorschlag({ org: e.org?.name, orte: e.orte }),
        autocomplete: 'off',
        spellcheck: false
      });
    return el(
      'details',
      {},
      el('summary', {}, 'Kennwort vergessen?'),
      el(
        'div',
        { className: 'stapel eng' },
        el('p', {}, 'Frage zuerst die anderen, die mit Plan118 arbeiten. Alle benutzen dasselbe.'),
        el(
          'p',
          {},
          'Weiss es niemand mehr, legst du hier für alle ein neues fest. Alle Pläne bleiben. Den Zugang zum Webserver und das Kennwort der Online-Seite müsst ihr danach neu eintragen.'
        ),
        feld('Kennwort ab jetzt', neu, 'Ein Vorschlag, du kannst ihn ändern. Notiere es und gib es allen weiter.'),
        feld('Zur Bestätigung den Namen der Organisation eintragen', name, e.org?.name),
        el(
          'div',
          { className: 'zeile' },
          knopf('Für alle zurücksetzen', async () => {
            if (name.value.trim() !== (e.org?.name || '').trim())
              throw new Error('Bitte zuerst den Namen der Organisation genau so eintragen, wie er dasteht.');
            await this.zuruecksetzen(g, neu.value.trim());
            await fertig();
          })
        )
      )
    );
  },
  // Felder für die Abfrage, in der Einrichtung und im Fenster. fertig(e) kommt mit dem richtigen Kennwort oder nach dem Zurücksetzen.
  abfrage(e, g, fertig, daneben) {
    const kw = el('input', { type: 'password', autocomplete: 'off', spellcheck: false }),
      fehler = el('p', { className: 'fehlertext', role: 'status' }),
      weiter = knopf(
        'Weiter',
        async () => {
          fehler.textContent = '';
          try {
            await this.eingeben(e, kw.value);
          } catch (x) {
            fehler.textContent = x.message;
            kw.select();
            return;
          }
          await fertig();
        },
        { className: 'haupt' }
      );
    kw.onkeydown = x => {
      if (x.key === 'Enter') weiter.click();
    };
    return [
      el(
        'p',
        {},
        'Deine Feuerwehr schützt Plan118 mit einem Kennwort. Du gibst es an diesem Computer nur einmal ein. Es ist nicht das Kennwort der Online-Seite.'
      ),
      feld('Kennwort der Organisation', kw),
      fehler,
      this.vergessen(e, g, fertig),
      el('div', { className: 'zeile' }, daneben, el('div', { className: 'sp' }), weiter)
    ];
  },
  // Fragt nach dem Kennwort, wenn dieser Computer es nicht kennt. Liefert false, wenn jemand «nein» wählt.
  async pruefen(e, nein, g = wurzel()) {
    if (await this.bekannt(e)) return true;
    let gut = false;
    await dialog(el('h2', {}, 'Kennwort der Organisation'), zuMachen => {
      const s = el('div', { className: 'stapel', style: 'margin-top:16px' });
      s.append(
        ...this.abfrage(
          e,
          g,
          () => {
            gut = true;
            zuMachen();
          },
          nein ? el('button', { type: 'button', onclick: () => zuMachen() }, nein) : ''
        )
      );
      return s;
    });
    return gut || (nein ? false : this.pruefen(e, nein, g));
  }
};
