/* Geführte Einrichtung beim ersten Start */
import { Ablage } from '../gemeinsam/ablage.js';
import { gebietVon } from '../gemeinsam/gebiet.js';
import { Nummern } from '../gemeinsam/nummern.js';
import { $, bild, el, feld, knopf, orgFelder, orgZeigen } from './grund.js';
import { Huelle } from './huelle.js';
import { vorschlag } from './kennwort.js';
import { orteFelder } from './orte.js';
import { neuerSchutz, Zugang } from './zugang.js';
import {
  ARBEIT,
  ARTEN,
  OBEN,
  ZIEL,
  uebernahmeErgaenzen,
  auftrag,
  angemeldet,
  anmeldeFelder,
  kandidatWaehlen,
  istArbeitsordner,
  lagePruefen,
  namenIn,
  ortAnlegen,
  ortPruefen
} from './speicherort.js';

export const Einrichtung = (() => {
  let neu, org, orte, art, fund, stand, vorgabe, fehltext; // neu: true = Feuerwehr neu einrichten, false = sie nutzt Plan118 schon, null = noch offen
  let neuesKw = '';
  let geschuetzt = null; // Einstellungen, wenn die Feuerwehr ein Kennwort hat, das dieser Computer noch nicht kennt
  const NAMEN = {
    kennwort: 'Kennwort',
    neuesKennwort: 'Kennwort',
    organisation: 'Organisation',
    speicherort: 'Speicherort',
    ortschaften: 'Ortschaften',
    fertig: 'Fertig'
  };
  const folge = () =>
    (neu
      ? ['organisation', 'speicherort', 'ortschaften', 'neuesKennwort', 'fertig']
      : ['speicherort', ...(geschuetzt ? ['kennwort'] : []), 'fertig']
    ).filter(k => k !== 'speicherort' || !vorgabe);

  function zeige(k) {
    orgZeigen(org);
    const i = folge().indexOf(k);
    $('er-schritte').replaceChildren(
      ...(neu === null
        ? []
        : folge().map((s, j) => {
            const l = el('li', {}, el('i', {}, j < i ? '✓' : String(j + 1)), NAMEN[s]);
            if (j === i) l.setAttribute('aria-current', 'step');
            return l;
          }))
    );
    $('er-inhalt').replaceChildren(el('div', { className: 'stapel' }, ...SCHRITTE[k]().filter(Boolean)));
    $('er-inhalt').scrollTop = 0;
    $('er-inhalt').focus();
  }
  const unten = (zurueck, text, weiter) =>
    el(
      'div',
      { className: 'zeile' },
      zurueck && el('button', { type: 'button', onclick: () => zeige(zurueck) }, 'Zurück'),
      el('div', { className: 'sp' }),
      weiter && knopf(text, weiter, { className: 'haupt' })
    );
  const wahl = (ic, titel, text, f, an) =>
    el(
      'button',
      { type: 'button', className: 'wahl', onclick: f, ...(an === undefined ? {} : { ariaPressed: String(an) }) },
      bild(ic),
      el('span', {}, el('b', {}, titel), el('small', {}, text))
    );

  function befund() {
    if (fund.bestehend)
      return el(
        'p',
        { className: 'gut' },
        fund.plaene
          ? 'Hier liegen schon Pläne. Plan118 übernimmt sie mit allen Einstellungen.'
          : 'Hier ist Plan118 schon eingerichtet. Alle Einstellungen werden übernommen.'
      );
    if (!neu)
      return el(
        'p',
        { className: 'fehlertext' },
        'In diesem Ordner ist Plan118 noch nicht eingerichtet. Bitte den gemeinsamen Ordner deiner Feuerwehr wählen.'
      );
    return el(
      'p',
      {},
      `${fund.unter ? `Darin entsteht der Ordner «${OBEN}» mit zwei Ordnern` : 'Darin entstehen zwei Ordner'}: «${ARBEIT}» für die Daten und «${ZIEL}» für die fertigen PDF. Alles andere bleibt unverändert.`
    );
  }
  async function abschliessen() {
    const gebiet = fund.bestehend ? null : await gebietVon(orte);
    await ortAnlegen(fund);
    if (fund.ziel) await lagePruefen(fund.arbeit.id, fund.ziel.id);
    const g = Ablage.wurzel(fund.arbeit.id, fund.arbeit.name);
    // Bei einer Verteilung starten oft mehrere gleichzeitig. War jemand schneller, gilt dessen Einrichtung.
    if (vorgabe && !fund.bestehend) fund.bestehend = istArbeitsordner(await namenIn(g));
    if (fund.bestehend) {
      const e = JSON.parse((await Ablage.lies(g, 'einstellungen.json', true)) || '{}');
      if (!(await Zugang.bekannt(e))) {
        neu = false;
        geschuetzt = e;
        org = e.org || org;
        return zeige('kennwort');
      }
    }
    if (!fund.bestehend) {
      const schutz = await neuerSchutz(neuesKw);
      await Ablage.einstellungenAendern(g, e => {
        Object.assign(e, {
          org: { ...org, name: org.name.trim() },
          orte,
          gebiet,
          nummernform: Nummern.STANDARD,
          ziel: fund.ziel.name,
          schutz
        });
      });
      await Zugang.merken(neuesKw);
    } else {
      await uebernahmeErgaenzen(g);
      org = JSON.parse((await Ablage.lies(g, 'einstellungen.json')) || '{}').org || org;
    }
    await auftrag('festlegen', 'ziel', fund.ziel?.id ?? null);
    await auftrag('festlegen', 'arbeit', fund.arbeit.id);
    if (vorgabe) await auftrag('vorgabeUebernommen');
    // Hat die IT nur den Ordner geändert, gibt es nichts mehr zu fragen
    if (vorgabe && !neu && localStorage.getItem('name')) return oeffnen();
    zeige('fertig');
  }
  async function oeffnen() {
    $('einrichtung').hidden = true;
    await Huelle.oeffnen();
  }
  /* Die IT gibt den Speicherort vor: Ist Plan118 dort eingerichtet, fragt es nur noch nach dem Namen */
  async function vorgabeUebernehmen() {
    try {
      const o = await auftrag('vorgabeOrte');
      if (o.oben) fund = await ortPruefen(o.oben);
      else {
        const n = await namenIn(Ablage.wurzel(o.arbeit.id, o.arbeit.name));
        await namenIn(Ablage.wurzel(o.ziel.id, o.ziel.name));
        fund = { ...o, bestehend: istArbeitsordner(n) };
      }
      neu = !fund.bestehend;
      if (neu) zeige('organisation');
      else await abschliessen();
    } catch (e) {
      neu = null;
      fehltext = e.message;
      zeige('vorgabeFehlt');
    }
  }

  const SCHRITTE = {
    anfang: () => [
      el('h1', {}, 'Willkommen bei Plan118'),
      el('p', {}, 'Ist das der erste Computer deiner Feuerwehr mit Plan118?'),
      wahl('neu', 'Ja, neu einrichten', 'Name, Logo und Speicherort festlegen', () => {
        neu = true;
        zeige('organisation');
      }),
      wahl(
        'da',
        'Nein, meine Feuerwehr nutzt Plan118 schon',
        'Nur den gemeinsamen Speicherort wählen, alles andere ist schon da',
        () => {
          neu = false;
          zeige('speicherort');
        }
      ),
      el(
        'p',
        { className: 'klein' },
        'Privates Open-Source-Projekt, kein offizieller Dienst und keine Alarmierung. Ohne Gewähr.'
      )
    ],
    vorgabeFehlt: () => [
      el('h1', {}, 'Der Speicherort ist nicht erreichbar'),
      el('p', {}, 'Eure IT gibt diesen Ordner vor:'),
      el('p', {}, el('b', {}, vorgabe.ordner)),
      el('p', { className: 'fehlertext' }, fehltext),
      el('p', {}, 'Bist du mit dem Netzwerk verbunden? Klappt es trotzdem nicht, hilft dir eure IT.'),
      unten(null, 'Nochmals versuchen', vorgabeUebernehmen)
    ],
    organisation: () => [
      el('h1', {}, 'Wie heisst eure Organisation?'),
      vorgabe &&
        el(
          'p',
          { className: 'gut' },
          `Eure IT gibt den Speicherort «${vorgabe.ordner}» vor. Dort ist Plan118 noch nicht eingerichtet. Richte es jetzt ein, dann gilt es für alle.`
        ),
      el('p', {}, 'Name und Logo stehen danach auf jedem Plan. Du kannst beides später ändern.'),
      ...orgFelder(org, () => orgZeigen(org)),
      unten(vorgabe ? null : 'anfang', 'Weiter', () => {
        if (!org.name.trim()) throw new Error('Bitte den Namen eurer Organisation eintragen.');
        zeige(vorgabe ? 'ortschaften' : 'speicherort');
      })
    ],
    speicherort() {
      const ort = (k, ic, t, x) =>
          wahl(
            ic,
            t,
            x,
            () => {
              if (art !== k) fund = null;
              art = k;
              zeige('speicherort');
            },
            art === k
          ),
        r = [
          el('h1', {}, 'Wo sollen die Pläne liegen?'),
          el(
            'p',
            {},
            neu
              ? 'Alle in der Feuerwehr wählen später denselben Ort.'
              : 'Wähle denselben Ort wie die anderen in deiner Feuerwehr.'
          ),
          ...ARTEN.map(a => ort(...a))
        ];
      if (art && art !== 'ordner')
        r.push(
          el(
            'div',
            { className: 'stapel eng' },
            ...anmeldeFelder(art, stand, s => {
              stand = s;
              zeige('speicherort');
            })
          )
        );
      if (art && angemeldet(art, stand)) {
        r.push(
          el(
            'div',
            { className: 'zeile' },
            knopf(
              'Ordner wählen',
              async () => {
                const k = await kandidatWaehlen(art, 'Gemeinsamen Ordner wählen');
                if (!k) return;
                fund = { ...(await ortPruefen(k)), wahl: k };
                geschuetzt = null;
                zeige('speicherort');
              },
              { className: fund ? '' : 'haupt' }
            ),
            fund && el('b', {}, fund.wahl.anzeige)
          )
        );
        if (fund) r.push(befund());
      }
      r.push(
        unten(
          neu ? 'organisation' : 'anfang',
          'Weiter',
          fund && (fund.bestehend || neu) && (() => (fund.bestehend ? abschliessen() : zeige('ortschaften')))
        )
      );
      return r;
    },
    ortschaften: () => [
      el('h1', {}, 'Welche Ortschaften betreut ihr?'),
      el(
        'p',
        {},
        'Tippe den Namen oder die Postleitzahl und wähle einen Vorschlag. Damit findet Plan118 Adressen und Hydranten in eurem Gebiet und zeigt die Karte an der richtigen Stelle.'
      ),
      orteFelder(orte, l => (orte = l)),
      unten(vorgabe ? 'organisation' : 'speicherort', 'Weiter', () => {
        if (!orte.length) throw new Error('Bitte mindestens eine Ortschaft eintragen.');
        zeige('neuesKennwort');
      })
    ],
    neuesKennwort() {
      const kw = el('input', {
        value: (neuesKw ||= vorschlag({ org: org.name, orte })),
        autocomplete: 'off',
        spellcheck: false,
        oninput() {
          neuesKw = kw.value;
        }
      });
      return [
        el('h1', {}, 'Ein Kennwort für eure Organisation'),
        el(
          'p',
          {},
          'Alle, die mit Plan118 arbeiten, geben es an ihrem Computer einmal ein. Es verschlüsselt auch die Zugangsdaten zu eurer Online-Seite.'
        ),
        feld(
          'Kennwort der Organisation',
          kw,
          'Ein Vorschlag, du kannst ihn ändern. Notiere ihn und gib ihn den anderen weiter.'
        ),
        unten('ortschaften', 'Fertigstellen', () => {
          neuesKw = kw.value.trim();
          const f = Zugang.mangel(neuesKw, { org, orte });
          if (f) throw new Error(f);
          return abschliessen();
        })
      ];
    },
    kennwort: () => [
      el('h1', {}, 'Kennwort der Organisation'),
      ...Zugang.abfrage(
        geschuetzt,
        Ablage.wurzel(fund.arbeit.id, fund.arbeit.name),
        abschliessen,
        vorgabe ? '' : el('button', { type: 'button', onclick: () => zeige('speicherort') }, 'Zurück')
      )
    ],
    fertig() {
      const name = el('input', { value: localStorage.getItem('name') || '', autocomplete: 'name' });
      return [
        el('h1', {}, 'Plan118 ist bereit'),
        el('p', {}, `Die Daten liegen in «${(fund.oben || fund.arbeit).anzeige}».`),
        ...(fund.ziel
          ? []
          : [
              el(
                'p',
                { className: 'fehlertext' },
                'Der Ordner für die fertigen PDF ist noch nicht gewählt. Das geht unter «Einstellungen», «Speicherort».'
              )
            ]),
        feld('Dein Name', name, 'Steht als Bearbeiter auf den Plänen. Gilt nur auf diesem Computer.'),
        unten(null, 'Plan118 öffnen', async () => {
          localStorage.setItem('name', name.value.trim());
          await oeffnen();
        })
      ];
    }
  };
  return {
    async starten() {
      neu = null;
      org = { name: '', farbe: '', logo: '' };
      orte = [];
      art = '';
      fund = null;
      geschuetzt = null;
      neuesKw = '';
      stand = await auftrag('stand');
      $('programm').hidden = true;
      $('einrichtung').hidden = false;
      vorgabe = stand.vorgabe;
      if (vorgabe) await vorgabeUebernehmen();
      else zeige('anfang');
    }
  };
})();
