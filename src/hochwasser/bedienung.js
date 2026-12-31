/* ---------- Knöpfe, Tasten, Karte ---------- */
import { adresssuche } from '../teile/adresssuche.js';
import { blattZeiger } from './einsatz.js';
import { $, herunterladen, lauf } from './grund.js';
import {
  abbrechen,
  bewegen,
  ganz,
  groesseLesen,
  hin,
  imEdit,
  male,
  oben,
  rad,
  setzen,
  unten,
  zoomen
} from './sicht.js';
import { schritt } from './stand.js';
import { waehle } from './ansichten.js';
import {
  blattZeigen,
  ladenAbbrechen,
  neuFragen,
  neuePlanung,
  pdfDatei,
  pdfZeigen,
  selbst,
  verlassen,
  veroeffentlichen
} from './werkzeug.js';
import { zustand } from './zustand.js';

export function einrichten() {
  const zurueck = () => schritt(zustand.zurueck, zustand.vor),
    vor = () => schritt(zustand.vor, zustand.zurueck);
  $('b-neu').onclick = neuFragen;
  $('n-zu').onclick = () => $('d-neu').close();
  $('n-form').onsubmit = lauf(async e => {
    e.preventDefault();
    $('d-neu').close();
    await neuePlanung($('n-ort').value);
  });
  $('laden-halt').onclick = ladenAbbrechen;
  $('d-laden').oncancel = e => {
    e.preventDefault();
    ladenAbbrechen();
  };
  $('b-zurueck').onclick = lauf(verlassen);
  $('b-pub').onclick = lauf(veroeffentlichen);
  $('b-pdf').onclick = lauf(() => pdfZeigen());
  blattZeiger(pdfZeigen);
  $('vor-wahl').onchange = lauf(blattZeigen);
  $('b-vzu').onclick = () => $('d-vor').close();
  $('b-laden').onclick = () => pdfDatei() && herunterladen(...pdfDatei());
  $('b-undo').onclick = zurueck;
  $('b-redo').onclick = vor;
  $('b-ganz').onclick = ganz;
  $('b-mehr').onclick = () => zoomen(0.6);
  $('b-weniger').onclick = () => zoomen(1.6);
  $('tiefe').onchange = male;
  adresssuche(p => hin(p));
  const c = $('punkte');
  c.onpointerdown = unten;
  c.onpointermove = bewegen;
  c.onpointerup = oben;
  c.onpointercancel = abbrechen;
  c.addEventListener('wheel', rad, { passive: false });
  new ResizeObserver(() => {
    if (!imEdit()) return;
    groesseLesen();
    male();
  }).observe($('rahmen'));
  addEventListener('keydown', e => {
    if (!imEdit() || document.querySelector('dialog[open]')) return;
    const c = e.ctrlKey || e.metaKey,
      t = e.key.toLowerCase();
    if (c && t === 's') {
      e.preventDefault();
      return selbst.jetzt();
    }
    if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    if (c && (t === 'z' || t === 'y')) {
      e.preventDefault();
      return t === 'y' || e.shiftKey ? vor() : zurueck();
    }
    if (c || e.altKey) return;
    if (e.key === 'Escape') return zustand.setzen ? setzen(null) : waehle(null);
    if (e.key === '+') return zoomen(0.7);
    if (e.key === '-') return zoomen(1.4);
  });
}
