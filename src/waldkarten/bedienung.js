import { pdfZeigen, qEbene, qOk, qWerte, qgisWaehlen } from './ausgabe.js';
import { TASTEN, ansicht, ganz, groesseLesen, imEdit, merke, schritt, setModus } from './bearbeiten.js';
import { eigenschaften } from './eigenschaften.js';
import { $, lauf } from './grund.js';
import { KLASSEN } from './kategorien.js';
import { pruefZeigen } from './pruefen.js';
import { suchen } from './suche.js';
import { blattGroesse, vorschauAn, vorschauZeigen, vsUmschalten } from './vorschau.js';
import { einteilen } from './wege.js';
import { aenderungenVerwerfen, karteVerlassen, neueKarte, selbst, veroeffentlichen } from './werkzeug.js';
import { bewegen, loeschen, male, maus, oben, unten, wegFertig, zoomen } from './zeichenflaeche.js';
import { uebersicht } from './uebersicht.js';
import { zustand } from './zustand.js';
import { pdfVorschau } from '../gemeinsam/pdfvorschau.js';
import { uebersichtEinrichten } from '../teile/uebersichtsliste.js';

export function einrichten() {
  $('b-neu').onclick = () => neueKarte();

  $('b-qgis').onclick = qgisWaehlen;

  uebersichtEinrichten(uebersicht, pdfVorschau);

  $('q-ebene').onchange = qEbene;

  $('q-feld').onchange = qWerte;

  $('q-ab').onclick = () => $('d-qgis').close();

  $('q-ok').onclick = lauf(qOk);

  $('b-zurueck').onclick = lauf(karteVerlassen);

  $('b-verwerfen').onclick = lauf(aenderungenVerwerfen);

  $('b-pub').onclick = lauf(veroeffentlichen);

  $('b-pdf').onclick = lauf(pdfZeigen);

  $('b-pruef').onclick = lauf(pruefZeigen);

  $('b-pzu').onclick = () => $('d-pruef').close();

  $('b-vzu').onclick = () => $('d-vor').close();

  $('b-ganz').onclick = ganz;

  $('b-vorschau').onclick = lauf(() => vorschauZeigen(!vorschauAn));

  $('b-vsgross').onclick = () => vsUmschalten();

  $('blatt').onclick = vsUmschalten;

  $('b-undo').onclick = () => schritt(zustand.zurueck, zustand.vor);

  $('b-redo').onclick = () => schritt(zustand.vor, zustand.zurueck);

  $('suche').oninput = () => {
    clearTimeout(zustand.suchTimer);
    zustand.suchTimer = setTimeout(lauf(suchen), 300);
  };

  $('suche').onkeydown = e => {
    if (e.key === 'Enter') $('treffer').querySelector('button')?.click();
    if (e.key === 'Escape') $('treffer').hidden = true;
  };

  {
    const c = $('ebene');
    c.onpointerdown = unten;
    c.onpointermove = bewegen;
    c.onpointerup = oben;
    c.onpointercancel = () => {
      zustand.zug = null;
    };
    c.oncontextmenu = e => e.preventDefault();
    c.ondblclick = () => {
      if (zustand.modus === 'weg') wegFertig();
    };
    c.addEventListener(
      'wheel',
      e => {
        e.preventDefault();
        zoomen(Math.exp(Math.max(-100, Math.min(100, e.deltaY)) * 0.0025), maus(e));
      },
      { passive: false }
    );
    new ResizeObserver(() => {
      if (zustand.k && !$('v-edit').hidden && zustand.karte) {
        groesseLesen();
        ansicht();
        if (vorschauAn) blattGroesse();
      }
    }).observe($('rahmen'));
  }

  addEventListener('keydown', e => {
    if (!imEdit() || document.querySelector('dialog[open]')) return;
    const c = e.ctrlKey || e.metaKey;
    if (c && e.key.toLowerCase() === 's') {
      e.preventDefault();
      return selbst.jetzt();
    }
    if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    if (c && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      return e.shiftKey ? schritt(zustand.vor, zustand.zurueck) : schritt(zustand.zurueck, zustand.vor);
    }
    if (c && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      return schritt(zustand.vor, zustand.zurueck);
    }
    if (c || e.altKey) return;
    if (vorschauAn) {
      if (e.key === 'Escape' || e.key.toLowerCase() === 'p') lauf(vorschauZeigen)(false);
      return;
    }
    if (e.key === 'Enter' && zustand.modus === 'weg') return wegFertig();
    if (e.key === 'Escape') {
      zustand.wahl = null;
      return setModus('wahl');
    }
    if (e.key === 'Delete' || e.key === 'Backspace') return loeschen();
    if (e.key === '+') return zoomen(0.7);
    if (e.key === '-') return zoomen(1.4);
    if (e.key.toLowerCase() === 'p') return lauf(vorschauZeigen)(!vorschauAn);
    const m = TASTEN[e.key.toLowerCase()];
    if (m) {
      if (zustand.wahl?.g && (KLASSEN[m] || m === 'weg0')) {
        merke();
        zustand.wahl = einteilen(zustand.wahl, m === 'weg0' ? '' : m) || null;
        eigenschaften();
        male();
      } else setModus(m);
    }
  });
}
