/* ---------- Fenster «Bestehendes Konzept übernehmen» ----------
   Datei hineinziehen, das Wichtigste ergänzen, fertig. Erst «Als Entwurf anlegen» schreibt etwas. */
import { dateiWaehlen, el, herunterladen, lauf, melde } from '../../gemeinsam/dom.js';
import { zahlwort } from '../../gemeinsam/importfenster.js';
import { anlegen } from '../importieren.js';
import { VORLAGEN, neuesKonzept, sicher, sofort } from '../vorlagen.js';
import { docxLesen } from './docx.js';
import { FELDER, gliedern } from './gliedern.js';
import { pdfLesen } from './pdf.js';
import { wordVorlage } from './wordvorlage.js';

const HOECHSTENS = 200e6;
const FRAGEN = {
  ausloeser: 'Wann kommt das Konzept zum Einsatz?',
  auftrag: 'Was soll erreicht werden?',
  sofort: 'Was ist als Erstes zu tun? Eine Zeile pro Punkt.',
  sicher: 'Worauf müssen alle achten? Eine Zeile pro Punkt.'
};
const ARTEN = Object.entries(VORLAGEN).filter(([, v]) => !v.einseitig),
  vorschlag = (art, f) => VORLAGEN[art].seite1?.[f] || '',
  passendeArt = titel =>
    /öl(sperre|wehr|unfall|spur)/i.test(titel)
      ? 'oel'
      : /hochwasser|überschwemm/i.test(titel)
        ? 'hw'
        : /notfalltreffpunkt/i.test(titel)
          ? 'ntp'
          : 'leer';

async function dateiLesen(f) {
  if (f.size > HOECHSTENS) throw new Error('Diese Datei ist zu gross.');
  const endung = f.name.split('.').pop().toLowerCase();
  if (endung === 'pdf') return pdfLesen(f, (i, n) => melde(`Seite ${i} von ${n} wird gelesen …`));
  if (['docx', 'docm', 'dotx', 'dotm'].includes(endung))
    return gliedern(docxLesen(new Uint8Array(await f.arrayBuffer())), f.name);
  if (endung === 'doc' || endung === 'dot')
    throw new Error(
      'Das ist das alte Word-Format. Öffne die Datei in Word und speichere sie als «Word-Dokument (.docx)».'
    );
  if (endung === 'odt' || endung === 'rtf' || endung === 'pages')
    throw new Error('Speichere dieses Dokument zuerst als Word-Dokument (.docx) oder als PDF.');
  if (endung === 'json') throw new Error('Diese Datei gehört unter «Mit KI oder aus Sicherung».');
  throw new Error('Hier gehen Word-Dokumente (.docx) und PDF.');
}

function beschreibung(b) {
  if (b.typ === 'tabelle') return `Tabelle, ${zahlwort(b.zeilen.length + b.leer, 'Zeile', 'Zeilen')}`;
  if (b.typ === 'bilder') return zahlwort(b.roh.length, 'Bild', 'Bilder');
  if (b.typ === 'karte') return 'Seite als Bild';
  const t = [
    ...b.abschnitte.map(a => a.titel.replace(/:$/, '')).filter(Boolean),
    ...(b.einleitung ? [b.einleitung] : []),
    ...b.abschnitte.filter(a => !a.titel).map(a => a.text)
  ]
    .join(', ')
    .replace(/\*\*/g, '')
    .replace(/\s+/g, ' ');
  return [b.rohKarte && 'Bild', t.length > 90 ? t.slice(0, 89) + '…' : t].filter(Boolean).join(', ');
}
const zeilenVon = b =>
  [b.einleitung, ...b.abschnitte.map(a => a.text)]
    .filter(Boolean)
    .join('\n')
    .split('\n')
    .map(z => z.replace(/^(# |> |- )/, ''))
    .filter(Boolean);

export function uebernehmen({ mitKi, start: gleich }) {
  const d = el('dialog', { id: 'd-uebernehmen', className: 'importfenster' }),
    knopf = (t, f, klasse = '') => el('button', { type: 'button', className: klasse, onclick: lauf(f) }, t);
  d.setAttribute('aria-label', 'Bestehendes Konzept übernehmen');
  const inhalt = (...k) => d.replaceChildren(...[...k.flat(), d.querySelector(':scope > .h-frage')].filter(Boolean));
  const lesen = async f => {
    melde('Das Dokument wird gelesen …');
    try {
      const e = await dateiLesen(f);
      melde('');
      if (d.open) pruefen(e);
    } catch (e) {
      melde('');
      throw e;
    }
  };

  function start() {
    d.classList.remove('breit');
    const ziel = el(
      'div',
      { className: 'import-ziel gross' },
      knopf('Word oder PDF wählen', () => dateiWaehlen('.docx,.docm,.dotx,.pdf,.doc', lesen), 'haupt'),
      el('span', {}, 'oder die Datei hierher ziehen')
    );
    d.ondragover = e => {
      e.preventDefault();
      ziel.classList.add('ziel');
    };
    d.ondragleave = e => d.contains(e.relatedTarget) || ziel.classList.remove('ziel');
    d.ondrop = lauf(async e => {
      e.preventDefault();
      ziel.classList.remove('ziel');
      if (e.dataTransfer.files[0]) await lesen(e.dataTransfer.files[0]);
    });
    const wahl = el(
      'select',
      { ariaLabel: 'Word-Vorlage für' },
      ...ARTEN.map(([k, v]) => el('option', { value: k }, v.name))
    );
    inhalt(
      el('div', { className: 'zeile' }, el('h2', {}, 'Bestehendes Konzept übernehmen')),
      el('p', {}, 'Plan118 liest dein Dokument und macht daraus einen Entwurf. Es bleibt auf deinem Computer.'),
      ziel,
      el(
        'ul',
        { className: 'import-arten' },
        el('li', {}, el('b', {}, 'Word: '), 'Texte, Listen, Tabellen und Bilder lassen sich danach bearbeiten.'),
        el('li', {}, el('b', {}, 'PDF: '), 'Die Seiten kommen unverändert hinter die neue Seite 1.')
      ),
      el(
        'div',
        { className: 'import-weg' },
        el('b', {}, 'Lieber in Word schreiben?'),
        el('p', {}, 'Vorlage herunterladen, in Word ausfüllen und hier wieder hineinziehen.'),
        el(
          'div',
          { className: 'zeile' },
          wahl,
          knopf('Word-Vorlage herunterladen', () => {
            herunterladen(wordVorlage(wahl.value), `Plan118_Word-Vorlage_${VORLAGEN[wahl.value].name}.docx`);
          })
        )
      ),
      el(
        'div',
        { className: 'zeile fuss' },
        knopf('Mit KI oder aus Sicherung', () => {
          d.close();
          d.remove(); // sonst sind kurz zwei Fenster da
          mitKi();
        }),
        el('div', { className: 'sp' }),
        knopf('Abbrechen', () => d.close())
      )
    );
  }

  function pruefen(e) {
    d.classList.add('breit');
    d.ondragover = d.ondragleave = d.ondrop = null;
    const titel = el('input', { value: e.titel, required: true }),
      untertitel = el('input', { value: e.untertitel }),
      art = el('select', {}, ...ARTEN.map(([k, v]) => el('option', { value: k }, v.name))),
      felder = {};
    art.value = passendeArt(e.titel);
    const ausDokument = {};
    for (const [f, name] of FELDER) {
      ausDokument[f] = e.seite1[f].length > 0;
      // Kein <label> darum: Ein Klick darauf würde den Knopf drücken
      const feld = el('textarea', { rows: 3, ariaLabel: name, value: e.seite1[f].join('\n'), placeholder: FRAGEN[f] }),
        stand = el('span', { className: 'import-stand' }),
        hilfe = knopf('Vorschlag einsetzen', () => {
          feld.value = vorschlag(art.value, f);
          zeigen();
          feld.focus();
        }),
        // Höhe nach Inhalt, damit man alles sieht
        zeigen = () => {
          const leer = !feld.value.trim();
          stand.textContent = leer ? 'fehlt' : ausDokument[f] ? 'aus dem Dokument' : 'ergänzt';
          stand.classList.toggle('fehlt', leer);
          hilfe.hidden = !leer || !vorschlag(art.value, f);
          feld.rows = Math.min(
            8,
            Math.max(
              2,
              feld.value.split('\n').reduce((n, z) => n + 1 + Math.floor(z.length / 62), 0)
            )
          );
        };
      feld.oninput = zeigen;
      felder[f] = { feld, zeigen };
      felder[f].block = el(
        'div',
        { className: 'import-feld' },
        el('div', { className: 'import-kopf' }, el('b', {}, name), stand, hilfe),
        feld
      );
      zeigen();
    }
    art.onchange = () => Object.values(felder).forEach(f => f.zeigen());

    // Was Plan118 falsch eingeordnet hat, lässt sich hier umhängen
    const wohin = new Map(),
      zeilen = new Map(),
      // Beim Wechsel der Fassung bleibt, was schon gewählt ist
      zeileZu = b => zeilen.get(b) || zeilen.set(b, reihe(b)).get(b),
      reihe = b => {
        const w = el(
          'select',
          { ariaLabel: `Wohin mit «${b.titel || beschreibung(b)}»` },
          el('option', { value: '' }, 'Eigener Baustein'),
          ...(b.typ === 'blatt' && zeilenVon(b).length
            ? FELDER.map(([f, n]) => el('option', { value: f }, `Seite 1: ${n}`))
            : []),
          el('option', { value: 'weg' }, 'Weglassen')
        );
        let vorher = '';
        w.onchange = () => {
          const t = b.typ === 'blatt' ? zeilenVon(b) : [];
          if (felder[vorher]) {
            const { feld, zeigen } = felder[vorher];
            feld.value = feld.value
              .split('\n')
              .filter(z => !t.includes(z))
              .join('\n');
            zeigen();
          }
          if (felder[w.value]) {
            const { feld, zeigen } = felder[w.value];
            ausDokument[w.value] = true;
            feld.value = [feld.value.trim(), ...t].filter(Boolean).join('\n');
            zeigen();
          }
          vorher = w.value;
          wohin.set(b, w.value);
          z.classList.toggle('weg', w.value === 'weg');
        };
        const text = beschreibung(b),
          z = el(
            'li',
            {},
            el(
              'span',
              { className: 'sp' },
              el('b', {}, b.titel || { tabelle: 'Tabelle', bilder: 'Bilder' }[b.typ] || 'Text'),
              el('small', {}, text)
            ),
            w
          );
        return z;
      };
    // Ein PDF mit Text gibt es in zwei Fassungen: die Seiten als Bild oder der Text zum Bearbeiten
    let fassung = e;
    const rechts = el('div', {}),
      teileZeigen = () =>
        rechts.replaceChildren(
          ...[
            e.text &&
              el(
                'fieldset',
                { className: 'import-fassung' },
                el('legend', {}, 'Seiten aus dem PDF'),
                ...[
                  [e, 'Unverändert als Bild', 'Sieht aus wie das Original.'],
                  [
                    e.text,
                    'Text zum Bearbeiten',
                    e.text.scan
                      ? 'Aus der Texterkennung, bitte gut vergleichen. Die Seiten kommen dahinter auch als Bild.'
                      : 'Plan118 errät Titel, Listen und Tabellen, bitte gut vergleichen.'
                  ]
                ].map(([f, t, hilfe]) =>
                  el(
                    'label',
                    {},
                    el('input', {
                      type: 'radio',
                      name: 'fassung',
                      checked: fassung === f,
                      onchange: () => {
                        fassung = f;
                        teileZeigen();
                        rechts.querySelector('input:checked').focus();
                      }
                    }),
                    el('span', {}, t, el('small', {}, hilfe))
                  )
                )
              ),
            el(
              'b',
              {},
              `Aus dem Dokument: ${zahlwort(fassung.bausteine.length, 'Baustein', 'Bausteine') || 'keine weiteren Bausteine'}`
            ),
            el('ul', { className: 'import-teile' }, ...fassung.bausteine.map(zeileZu)),
            !!fassung.fehlt.length &&
              el(
                'div',
                { className: 'import-hinweise' },
                el('b', {}, 'Das fehlt im Entwurf'),
                el('ul', {}, ...fassung.fehlt.slice(0, 60).map(t => el('li', {}, t)))
              )
          ].filter(Boolean)
        );
    const fertig = knopf(
      'Als Entwurf anlegen',
      async () => {
        if (!titel.value.trim()) {
          titel.focus();
          throw new Error('Bitte einen Titel eintragen.');
        }
        fertig.disabled = true;
        const wert = f => felder[f].feld.value.trim(),
          k = neuesKonzept('', titel.value.trim(), art.value);
        k.untertitel = untertitel.value.trim();
        Object.assign(k.seite1, {
          kennzahlen: [],
          abschnitte: [sofort(wert('sofort')), sicher(wert('sicher'))],
          zeilen: [
            { t: 'Auslöser', text: wert('ausloeser') },
            { t: 'Auftrag', text: wert('auftrag') },
            { t: 'Eskalation', text: '' }
          ]
        });
        k.bausteine = fassung.bausteine.flatMap(b => {
          const w = wohin.get(b) || '';
          if (!w) return [b];
          // Nur der Text steht jetzt auf Seite 1, das Bild bleibt als Baustein
          return felder[w] && b.rohKarte ? [{ ...b, einleitung: '', abschnitte: [] }] : [];
        });
        k.seite1.inhalt = k.bausteine.filter(b => b.titel).length > 3;
        try {
          d.close();
          await anlegen(k);
        } finally {
          fertig.disabled = false;
        }
      },
      'haupt'
    );
    const offen = FELDER.filter(([f]) => !ausDokument[f]).length;
    inhalt(
      el('div', { className: 'zeile' }, el('h2', {}, 'Noch das Wichtigste')),
      el(
        'p',
        {},
        offen
          ? `${offen === 4 ? 'Diese vier Angaben' : offen === 1 ? 'Eine Angabe' : `${zahlwort(offen, '', 'Angaben')}`} für Seite 1 hat Plan118 im Dokument nicht gefunden. Du kannst sie jetzt ergänzen oder später.`
          : 'Plan118 hat alles für Seite 1 gefunden. Bitte kurz prüfen.'
      ),
      el(
        'div',
        { className: 'import-pruefen' },
        el(
          'div',
          {},
          el('label', { className: 'import-feld' }, el('b', {}, 'Titel'), titel),
          el(
            'div',
            { className: 'import-paar' },
            el('label', { className: 'import-feld' }, el('b', {}, 'Untertitel'), untertitel),
            el('label', { className: 'import-feld' }, el('b', {}, 'Art'), art)
          ),
          ...FELDER.map(([f]) => felder[f].block)
        ),
        rechts
      ),
      el(
        'div',
        { className: 'zeile fuss' },
        knopf('Andere Datei', start),
        el('div', { className: 'sp' }),
        knopf('Abbrechen', () => d.close()),
        fertig
      )
    );
    teileZeigen();
    const erstes = FELDER.find(([f]) => !ausDokument[f]);
    (erstes ? felder[erstes[0]].feld : fertig).focus();
  }

  d.onclose = () => d.remove();
  start();
  document.body.append(d);
  d.showModal();
  if (gleich) lauf(lesen)(gleich);
}
