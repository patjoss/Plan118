/* ---------- Fenster «Importieren», in allen Werkzeugen gleich ----------
   art: Planart, lesen(datei) prüft und liefert { titel, punkte, hinweise, anlegen }. Erst «Als Entwurf anlegen» schreibt etwas. */
import { dateiWaehlen, el, herunterladen, lauf, melde } from './dom.js';
import { ARTEN, dateiLesen, leser, planTeil, vorlage } from './einlesen.js';

const HOECHSTENS = 60e6;
const AUFTRAG = name =>
  `Fülle die angehängte Vorlage von Plan118 («${name}») anhand des angehängten Dokuments aus und gib mir die fertige Datei als .json zurück. Kannst du keine Dateien erstellen, gib sie vollständig in einem einzigen Codeblock aus. Halte dich genau an die Anleitung in der Vorlage. Nenne mir danach kurz, welche Angaben im Dokument fehlen oder unklar sind.`;

export function importFenster({ art, was, inhalt, lesen, sonst }) {
  const name = ARTEN[art],
    d = el('dialog', { id: 'd-import', className: 'importfenster' }),
    knopf = (t, f, klasse = '') => el('button', { type: 'button', className: klasse, onclick: lauf(f) }, t),
    kopf = t => el('div', { className: 'zeile' }, el('h2', {}, t));
  d.setAttribute('aria-label', name + ' importieren');
  const pruefen = async f => {
    if (f.size > HOECHSTENS) throw new Error('Diese Datei ist zu gross.');
    await textPruefen(await f.text());
  };
  const textPruefen = async text => {
    const roh = dateiLesen(text);
    // Zum Beispiel die Sicherung eines Einsatzkonzepts
    const anders = await sonst?.(roh);
    if (anders) return d.close();
    const L = leser(),
      x = lesen(planTeil(roh, art), L);
    melde(''); // eine frühere Fehlermeldung gilt nicht mehr
    ergebnis({ ...x, hinweise: L.hinweise });
  };
  const start = () => {
    const ziel = el(
      'div',
      { className: 'import-ziel' },
      knopf('Ausgefüllte Vorlage wählen', () => dateiWaehlen('.json,.txt', pruefen), 'haupt'),
      el('span', {}, 'oder die Datei hierher ziehen oder die Antwort mit Ctrl+V einfügen')
    );
    ziel.ondragover = e => {
      e.preventDefault();
      ziel.classList.add('ziel');
    };
    ziel.ondragleave = () => ziel.classList.remove('ziel');
    ziel.ondrop = lauf(async e => {
      e.preventDefault();
      ziel.classList.remove('ziel');
      if (e.dataTransfer.files[0]) await pruefen(e.dataTransfer.files[0]);
    });
    d.replaceChildren(
      kopf(name + ' importieren'),
      el('p', {}, `Aus einem PDF, Word oder Text wird mit deiner KI ${was}.`),
      el(
        'ol',
        {},
        el(
          'li',
          {},
          el('b', {}, 'Vorlage herunterladen'),
          el('p', {}, 'Darin steht für deine KI, was wohin gehört.'),
          knopf('Vorlage herunterladen', () => {
            herunterladen(
              new Blob([JSON.stringify(vorlage(art, inhalt()), null, 2)], { type: 'application/json' }),
              `Plan118_Vorlage_${name}.json`
            );
          })
        ),
        el(
          'li',
          {},
          el('b', {}, 'Deine KI ausfüllen lassen'),
          el('p', {}, 'Vorlage und Dokument bei deiner KI hochladen und den Auftrag dazu einfügen.'),
          knopf('Auftrag kopieren', async () => {
            await navigator.clipboard.writeText(AUFTRAG(name));
            melde('Der Auftrag ist kopiert.');
          })
        ),
        el('li', {}, el('b', {}, 'Fertige Datei importieren'), ziel)
      ),
      el(
        'div',
        { className: 'zeile fuss' },
        el('div', { className: 'sp' }),
        knopf('Abbrechen', () => d.close())
      )
    );
  };
  const ergebnis = ({ titel, punkte, hinweise, anlegen }) => {
    const fertig = knopf(
      'Als Entwurf anlegen',
      async () => {
        fertig.disabled = true;
        try {
          d.close();
          await anlegen();
        } finally {
          fertig.disabled = false;
        }
      },
      'haupt'
    );
    d.replaceChildren(
      kopf(titel || 'Ohne Titel'),
      el('ul', { className: 'import-inhalt' }, ...punkte.filter(Boolean).map(t => el('li', {}, t))),
      !!hinweise.length &&
        el(
          'div',
          { className: 'import-hinweise' },
          el('b', {}, 'Nicht alles liess sich übernehmen'),
          el('ul', {}, ...hinweise.slice(0, 40).map(t => el('li', {}, t)))
        ),
      el('p', {}, 'Bitte danach alles mit dem Dokument vergleichen. Veröffentlicht wird nichts von selbst.'),
      el(
        'div',
        { className: 'zeile fuss' },
        knopf('Andere Datei', start),
        el('div', { className: 'sp' }),
        knopf('Abbrechen', () => d.close()),
        fertig
      )
    );
    fertig.focus();
  };
  // replaceChildren nimmt anders als el kein «false»
  const alt = d.replaceChildren.bind(d);
  d.replaceChildren = (...k) => alt(...[...k, d.querySelector(':scope > .h-frage')].filter(Boolean));
  d.onclose = () => d.remove();
  // Antwort als Text aus der Zwischenablage, wenn die KI keine Datei erstellt
  const einfuegen = lauf(async e => {
    if (!d.querySelector('.import-ziel')) return;
    const datei = e.clipboardData.files[0],
      text = e.clipboardData.getData('text/plain');
    e.preventDefault();
    if (datei) await pruefen(datei);
    else if (text.trim()) await textPruefen(text);
  });
  document.addEventListener('paste', einfuegen);
  d.addEventListener('close', () => document.removeEventListener('paste', einfuegen));
  start();
  document.body.append(d);
  d.showModal();
}
export const zahlwort = (n, ein, mehr) => (n ? (n === 1 ? '1 ' + ein : `${n} ${mehr}`) : '');
