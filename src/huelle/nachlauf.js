/* Was auf diesem Computer gesichert, aber noch nicht bei Google Drive oder auf dem WebDAV-Server ist (desktop/nachlauf.js):
   Anzeige unten im Menü, Warten beim Schliessen und was gilt, wenn jemand anderes dasselbe geändert hat. */
import { $, dialog, el, frage, knopf, lauf, melde } from './grund.js';
import { Huelle } from './huelle.js';
import { auftrag } from './speicherort.js';

const ORDNER = {
  daten: 'einsatzplan',
  feuerwehrplaene: 'feuerwehrplan',
  einsatzkonzepte: 'einsatzkonzept',
  waldkarten: 'waldkarten',
  einsatzinfo: 'einsatzinfo',
  hochwasser: 'hochwasser'
};
const FRIST = 10000; // danach fragt das Abmelden, statt weiter zu warten
export const Nachlauf = (() => {
  let stand = { offen: 0, fehler: '', konflikte: [] },
    benutzt = false; // erst anzeigen, wenn etwas hochgeladen wurde
  const offeneFragen = new Set(), // in diesen Werkzeugen wartet eine Frage, bis man sie wieder sieht
    dran = new Set(),
    anzahl = () => (stand.offen === 1 ? 'Eine Änderung ist' : `${stand.offen} Änderungen sind`);

  function zeigen() {
    const n = $('n-nachlauf');
    n.hidden = !benutzt;
    n.className = stand.fehler ? 'fehlt' : stand.offen ? 'offen' : '';
    n.textContent = stand.fehler ? 'Noch nicht hochgeladen' : stand.offen ? 'Wird hochgeladen …' : 'Alles hochgeladen';
    n.title = stand.offen ? `${anzahl()} auf diesem Computer gesichert und noch nicht hochgeladen.` : '';
    n.onclick = lauf(mehr);
  }
  const mehr = () =>
    dialog(
      el(
        'div',
        { className: 'stapel' },
        el('h2', {}, stand.offen ? 'Noch nicht alles hochgeladen' : 'Alles ist hochgeladen'),
        el(
          'p',
          {},
          'Plan118 sichert jede Änderung und alles Veröffentlichte zuerst auf diesem Computer und lädt sie danach im Hintergrund hoch. Du kannst ohne Warten weiterarbeiten.'
        ),
        stand.offen && el('p', {}, `${anzahl()} erst auf diesem Computer.`),
        stand.fehler && el('p', { className: 'fehlertext' }, stand.fehler)
      ),
      zu =>
        el(
          'div',
          { className: 'zeile', style: 'margin-top:24px' },
          el('div', { className: 'sp' }),
          stand.offen &&
            knopf('Jetzt hochladen', async () => {
              const s = await auftrag('nachlaufJetzt');
              if (s.fehler) throw new Error(s.fehler);
              zu();
            }),
          el('button', { type: 'button', className: 'haupt', onclick: () => zu() }, 'Schliessen')
        )
    );

  // Ist die Datei gerade offen, entscheidet die Person dort. Sonst bleiben beide Fassungen nebeneinander.
  async function klaeren({ k, teile }) {
    const name = ORDNER[teile[0]],
      w = Huelle.geladen[name];
    if (w?.inzwischenGeaendert(teile.at(-1))) {
      await auftrag('nachlaufKlaeren', k, 'offen');
      if (Huelle.seite === name) return w.sichern();
      offeneFragen.add(name);
      return melde(`${teile.at(-1)} wurde inzwischen auch an einem anderen Ort geändert. Bitte dort nachsehen.`, true);
    }
    const kopie = await auftrag('nachlaufKlaeren', k, 'kopie');
    if (kopie)
      melde(
        `${teile.at(-1)} wurde inzwischen auch an einem anderen Ort geändert. Diese Fassung gilt, deine liegt daneben als «${kopie}».`,
        true
      );
    w?.fremdGeaendert().catch(e => console.warn(e));
  }
  function neu(s) {
    stand = s;
    benutzt ||= s.offen > 0;
    zeigen();
    for (const x of s.konflikte) {
      if (dran.has(x.k)) continue;
      dran.add(x.k);
      klaeren(x)
        .catch(e => console.warn(e))
        .finally(() => dran.delete(x.k));
    }
  }

  return {
    offeneFragen,
    offen: () => stand.offen > 0,
    async beginnen() {
      window.plan118.beiNachlauf(neu);
      neu(await auftrag('nachlaufStand'));
    },
    // Vor dem Schliessen noch alles hinauf. Liefert false, wenn die Person doch bleiben will.
    async vorSchluss() {
      if (!stand.offen) return true;
      let zu;
      const warten = dialog(
        el(
          'div',
          { className: 'stapel' },
          el('h2', {}, 'Änderungen werden noch hochgeladen'),
          el('p', {}, 'Plan118 schliesst danach von selbst.')
        ),
        f => {
          zu = f;
          return el(
            'div',
            { className: 'zeile', style: 'margin-top:24px' },
            el('div', { className: 'sp' }),
            el('button', { type: 'button', onclick: () => f('bleiben') }, 'Zurück'),
            el('button', { type: 'button', onclick: () => f('schliessen') }, 'Jetzt schliessen')
          );
        }
      );
      auftrag('nachlaufJetzt').then(
        s => zu(s.offen ? 'offen' : 'schliessen'),
        () => zu('offen')
      );
      const w = await warten;
      if (w !== 'offen') return w === 'schliessen';
      return frage(
        'Trotzdem schliessen?',
        `${anzahl()} erst auf diesem Computer. ${stand.fehler} Beim nächsten Start lädt Plan118 sie von selbst hoch.`,
        'Schliessen',
        'Zurück'
      );
    },
    // Vor dem Abmelden: Danach kommt nichts mehr hinauf, bis man sich wieder anmeldet
    async vorAbmelden() {
      if (!stand.offen) return true;
      const s = await Promise.race([auftrag('nachlaufJetzt'), new Promise(r => setTimeout(r, FRIST))]);
      return (
        (s && !s.offen) ||
        frage(
          'Trotzdem abmelden?',
          `${anzahl()} erst auf diesem Computer. Plan118 lädt sie hoch, sobald du dich wieder anmeldest.`,
          'Abmelden'
        )
      );
    }
  };
})();
