/* ---------- Knöpfe, Tasten, Suche ---------- */
import { adresssuche } from '../teile/adresssuche.js';
import {
  V,
  angefasst,
  ansicht,
  basisWechseln,
  bewegen,
  doppelt,
  formFertig,
  ganz,
  groesseLesen,
  imEdit,
  loeschen,
  maus,
  merke,
  oben,
  schritt,
  setModus,
  unten,
  zoomen
} from './editor.js';
import { formAngaben } from './eingabe.js';
import { einrichten as dokumenteEinrichten } from './dokumente.js';
import { $, lauf } from './grund.js';
import { aenderungenVerwerfen, neueInfo, pdfZeigen, selbst, verlassen, veroeffentlichen } from './werkzeug.js';
import { importieren } from './importieren.js';
import { uebersicht } from './uebersicht.js';
import { einrichten as karteEinrichten } from './uebersichtskarte.js';
import { versendenEinrichten } from './versenden.js';
import { zustand } from './zustand.js';
import { pdfVorschau } from '../gemeinsam/pdfvorschau.js';
import { uebersichtEinrichten } from '../teile/uebersichtsliste.js';

export function einrichten() {
  const { zurueck, vor } = {
    zurueck: () => schritt(zustand.zurueck, zustand.vor),
    vor: () => schritt(zustand.vor, zustand.zurueck)
  };
  $('b-neu').onclick = () => neueInfo();
  $('b-import').onclick = importieren;
  uebersichtEinrichten(uebersicht, pdfVorschau);
  karteEinrichten();
  $('b-zurueck').onclick = lauf(verlassen);
  $('b-verwerfen').onclick = lauf(aenderungenVerwerfen);
  $('b-pub').onclick = lauf(veroeffentlichen);
  $('b-pdf').onclick = lauf(pdfZeigen);
  $('b-vzu').onclick = () => $('d-vor').close();
  $('b-undo').onclick = zurueck;
  $('b-redo').onclick = vor;
  $('b-ganz').onclick = ganz;
  $('b-auto').onclick = () => {
    merke();
    zustand.d.ausschnitt = null;
    formAngaben();
    ganz();
  };
  $('basis').onchange = () => {
    merke();
    zustand.d.basis = $('basis').value;
    angefasst();
    basisWechseln();
  };
  versendenEinrichten();
  dokumenteEinrichten();
  adresssuche(p => {
    V.m = p;
    V.mpp = 0.35;
    ansicht();
    $('ebene').focus();
  });
  const c = $('ebene');
  c.onpointerdown = unten;
  c.onpointermove = bewegen;
  c.onpointerup = oben;
  c.onpointercancel = () => (zustand.zug = null);
  c.oncontextmenu = e => e.preventDefault();
  c.ondblclick = doppelt;
  c.addEventListener(
    'wheel',
    e => {
      e.preventDefault();
      zoomen(Math.exp(Math.max(-100, Math.min(100, e.deltaY)) * 0.0025), maus(e));
    },
    { passive: false }
  );
  new ResizeObserver(() => {
    if (imEdit() && zustand.karte) {
      groesseLesen();
      ansicht();
    }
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
    if (e.key === 'Enter' && zustand.neu) return formFertig();
    if (e.key === 'Escape') {
      zustand.wahl = '';
      return setModus('wahl');
    }
    if (e.key === 'Delete' || e.key === 'Backspace') return loeschen();
    if (e.key === '+') return zoomen(0.7);
    if (e.key === '-') return zoomen(1.4);
  });
}
