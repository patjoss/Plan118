/* ---------- Anleitung ----------
   Steht als Spalte rechts neben dem Programm und beginnt beim Thema der Seite, die gerade offen ist.
   Die Texte liegen in docs/anleitung, bau/anleitung.js stellt sie zusammen. */
import { falte } from '../gemeinsam/suchtext.js';
import { Einstellungen } from './einstellungen.js';
import { $, el, lauf } from './grund.js';
import { anleitungPdf } from './hilfepdf.js';
import { Huelle } from './huelle.js';

// Welche Seite zu welchem Thema gehört. Dass es jedes davon gibt, prüft test/einheit/anleitung.test.js.
export const THEMEN = {
  seiten: { start: 'startseite', offen: 'offene-punkte', kalender: 'kalender', mappe: 'ordner-drucken' },
  einstellungen: {
    uebersicht: 'einstellungen',
    organisation: 'einstellungen',
    zugang: 'kennwort',
    nummern: 'einstellungen',
    kontakte: 'kontaktliste',
    lizenz: 'lizenz',
    plaene: 'einstellungen',
    feuerwehrplan: 'feuerwehrplan',
    einsatzkonzept: 'einsatzkonzept',
    waldkarten: 'waldbrandkarte',
    hochwasser: 'hochwasser-auftraege',
    hydranten: 'hydranten',
    ebenen: 'kartenebenen',
    speicherort: 'speicherort',
    ortsordner: 'speicherort',
    online: 'online-einrichten',
    darstellung: 'einstellungen',
    version: 'updates'
  },
  editoren: {
    einsatzplan: 'einsatzplan-angaben',
    feuerwehrplan: 'feuerwehrplan',
    einsatzkonzept: 'einsatzkonzept',
    waldkarten: 'waldbrandkarte',
    einsatzinfo: 'einsatzinformation',
    hochwasser: 'hochwasser'
  },
  // Fenster in den Werkzeugen, nach ihrer Kennung
  fenster: {
    'd-vor': 'veroeffentlichen',
    'd-frei': 'veroeffentlichen',
    'd-kuerzel': 'tastenkuerzel',
    'd-ke-kuerzel': 'tastenkuerzel',
    'd-hilfe': 'tastenkuerzel',
    'd-quittung': 'schluesselrohr',
    'd-kontakte': 'kontaktliste',
    'd-mappe': 'einsatzmappe',
    'd-gwr': 'gwr-abgleich',
    'd-themen': 'gwr-abgleich',
    'd-namen': 'veroeffentlichen',
    'd-karte': 'karteneditor',
    'd-wald': 'waldbrandkarte',
    'd-stamm': 'einsatzkonzept',
    'd-einsatz': 'einsatzkonzept',
    'd-rm': 'einsatzkonzept',
    'd-qgis': 'waldbrandkarte',
    'd-senden': 'einsatzinformation',
    'd-ebenen': 'kartenebenen',
    'd-import': 'importieren'
  }
};
// Fenster, die oben rechts Platz für ein eigenes «?» haben
const MIT_KNOPF = [
  'd-import',
  'd-gwr',
  'd-themen',
  'd-kontakte',
  'd-mappe',
  'd-namen',
  'd-quittung',
  'd-frei',
  'd-ebenen',
  'd-qgis'
];

let gruppen = null,
  jetzt = null; // Thema, das zu sehen ist, null: Inhaltsverzeichnis
const themen = () => gruppen.flatMap(g => g.themen);
const laden = async () => (gruppen ??= await (await fetch('anleitung/inhalt.json')).json());
const rahmen = () => document.querySelector('iframe.werkzeug:not([hidden])');
const offenesFenster = d => [...d.querySelectorAll('dialog[open]')].findLast(x => THEMEN.fenster[x.id]);

function themaDerSeite() {
  const w = rahmen()?.contentDocument,
    f = w && offenesFenster(w),
    seite = Huelle.seite;
  if (f) return THEMEN.fenster[f.id];
  if (seite === 'einst') return THEMEN.einstellungen[Einstellungen.teil()];
  if (THEMEN.seiten[seite]) return THEMEN.seiten[seite];
  if (!w || w.getElementById('v-edit').hidden) return 'listen';
  const ansicht = w.querySelector('#teile [aria-pressed=true]')?.dataset;
  if (seite === 'einsatzplan' && ansicht?.teil === 'karte') return 'einsatzplan-karte';
  if (seite === 'hochwasser' && !['karte', 'vorschlaege', 'schutz'].includes(ansicht?.r)) return 'hochwasser-auftraege';
  return THEMEN.editoren[seite];
}

/* ---------- Anzeige ---------- */
const verweis = t => el('button', { type: 'button', className: 'h-thema', onclick: () => zeige(t.k) }, t.titel);
function inhaltsverzeichnis() {
  return gruppen.map(g => el('section', {}, el('h2', {}, g.name), ...g.themen.map(verweis)));
}
const nurText = html => new DOMParser().parseFromString(html, 'text/html').body.textContent.replace(/\s+/g, ' ');
function suchen(worte) {
  const l = themen()
    .map(t => {
      t.text ??= nurText(t.html);
      const titel = falte(t.titel),
        text = falte(t.text);
      if (!worte.every(w => titel.includes(w) || text.includes(w))) return null;
      return { t, punkte: worte.filter(w => titel.includes(w)).length, stelle: text.indexOf(worte[0]) };
    })
    .filter(Boolean)
    .sort((a, b) => b.punkte - a.punkte);
  if (!l.length) return [el('p', {}, 'Dazu steht nichts in der Anleitung. Versuche es mit einem anderen Wort.')];
  return l.map(({ t, stelle }) => {
    const b = verweis(t),
      von = Math.max(0, stelle - 40);
    if (stelle >= 0) b.append(el('small', {}, `${von ? '… ' : ''}${t.text.slice(von, von + 130).trim()} …`));
    return b;
  });
}
function zeige(k) {
  jetzt = k;
  const l = themen(),
    i = l.findIndex(t => t.k === k),
    t = l[i],
    text = $('h-text');
  $('h-suche').value = '';
  $('h-inhalt').setAttribute('aria-pressed', String(!t));
  if (!t) text.replaceChildren(el('h1', {}, 'Anleitung'), ...inhaltsverzeichnis());
  else {
    const inhalt = el('article');
    inhalt.innerHTML = t.html; // aus den eigenen Dateien, beim Bauen erzeugt
    text.replaceChildren(
      el('h1', {}, t.titel),
      inhalt,
      l[i + 1] && el('p', { className: 'h-weiter' }, 'Weiter: ', verweis(l[i + 1]))
    );
  }
  text.scrollTop = 0;
  hinweis();
}
// Wer inzwischen anderswo ist, kommt mit einem Klick zum passenden Thema. Von selbst wechselt nichts.
function hinweis() {
  if ($('hilfe').hidden || !gruppen) return;
  const t = themen().find(x => x.k === themaDerSeite());
  $('h-hier').hidden = !t || t.k === jetzt;
  $('h-hier').textContent = t ? `Zu dieser Seite: ${t.titel}` : '';
}
function schliessen() {
  $('hilfe').hidden = true;
  $('programm').classList.remove('mit-hilfe');
  $('n-hilfe')?.setAttribute('aria-pressed', 'false');
}
async function oeffnen(k = themaDerSeite()) {
  await laden();
  // Über einem Fenster der Hülle wäre die Spalte sonst gesperrt
  ([...document.querySelectorAll('dialog[open]')].at(-1) || $('programm')).append($('hilfe'));
  $('hilfe').hidden = false;
  $('programm').classList.add('mit-hilfe');
  $('n-hilfe')?.setAttribute('aria-pressed', 'true');
  zeige(k);
  $('h-text').focus({ preventScroll: true });
}
// «?» und F1: öffnen, zum Thema dieser Seite wechseln oder schliessen, wenn es schon da steht
const umschalten = lauf(async () => {
  if (!$('hilfe').hidden && jetzt === themaDerSeite()) schliessen();
  else await oeffnen();
});
function bildGross(e) {
  const d = el('dialog', { className: 'h-bild', onclick: () => d.close(), onclose: () => d.remove() });
  d.append(el('img', { src: e.src, alt: e.alt }), el('button', { type: 'button' }, 'Schliessen'));
  document.body.append(d);
  d.showModal();
}

function lauschen(d) {
  d.addEventListener(
    'keydown',
    e => {
      if (e.key !== 'F1') return;
      e.preventDefault();
      umschalten();
    },
    true
  );
  d.addEventListener('click', () => setTimeout(hinweis, 400), true);
}
export const Hilfe = {
  oeffnen,
  umschalten,
  offen: () => !$('hilfe').hidden,
  hinweis,
  // Auch in den Werkzeugen gilt F1, und ihre Fenster bekommen ein «?»
  imWerkzeug(d) {
    lauschen(d);
    d.addEventListener(
      'toggle',
      e => {
        const f = e.target;
        if (e.newState !== 'open' || !MIT_KNOPF.includes(f.id) || f.querySelector(':scope > .h-frage')) return;
        const b = d.createElement('button');
        Object.assign(b, { type: 'button', className: 'h-frage', textContent: '?', title: 'Anleitung (F1)' });
        b.setAttribute('aria-label', 'Anleitung zu diesem Fenster');
        b.onclick = lauf(() => oeffnen(THEMEN.fenster[f.id]));
        f.append(b);
      },
      true
    );
  },
  einrichten() {
    lauschen(document);
    // Bevor ein Fenster verschwindet, geht die Anleitung zurück an ihren Platz
    addEventListener('close', e => e.target.contains($('hilfe')) && $('programm').append($('hilfe')), true);
    $('h-zu').onclick = schliessen;
    $('h-inhalt').onclick = () => zeige(null);
    $('h-hier').onclick = () => zeige(themaDerSeite());
    $('h-pdf').onclick = lauf(async () => {
      $('h-pdf').disabled = true;
      try {
        await anleitungPdf(gruppen);
      } finally {
        $('h-pdf').disabled = false;
      }
    });
    $('h-suche').oninput = () => {
      const worte = falte($('h-suche').value).split(/\s+/).filter(Boolean);
      if (worte.length) $('h-text').replaceChildren(el('h1', {}, 'Gefunden'), ...suchen(worte));
      else zeige(jetzt);
    };
    $('hilfe').onkeydown = e => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      schliessen();
    };
    $('h-text').onclick = e => {
      const a = e.target.closest('a[data-thema]');
      if (e.target.matches('article img')) bildGross(e.target);
      if (!a) return;
      e.preventDefault();
      zeige(a.dataset.thema);
    };
  }
};
