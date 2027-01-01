/* ---------- Spalte links auf einem Kartenblatt, am Bildschirm und im Druck ----------
   Wie hoch sie wird, zeigt erst das fertige Blatt. Gemessen wird darum an einem unsichtbaren. */
import { schirmblatt } from '../gemeinsam/druckblatt.js';
import { el } from '../gemeinsam/dom.js';
import { plankopfCss } from './plankopf.js';
import spalteCss from './spalte.css?text';

const ENG = ['', ' eng', ' eng sehr']; // wird der Platz knapp, rückt alles zusammen
export const blattCss = plankopfCss + spalteCss;
export function Spalte(eigen = '') {
  const css = blattCss + eigen;
  let fuellen = null,
    probe = null,
    wirt = null;
  const blatt = (html, b, h) => `<div class="plan blatt" style="width:${b}px;height:${h}px">${fuellen(html)}</div>`;
  return {
    css,
    get bereit() {
      return !!fuellen;
    },
    // Logo, Farbe und Schrift der Organisation holen
    async vorbereiten(ziel, org) {
      if (!probe) {
        probe = el('div', { className: 'spaltenprobe', ariaHidden: 'true' });
        document.body.append(probe);
      }
      wirt = ziel;
      await schirmblatt(probe, { org, css });
      fuellen = await schirmblatt(wirt, { org, css });
    },
    /* bauen(eng) liefert HTML, b und h sind die Masse des Blatts in Punkten, hoch(wurzel) die Höhe des Inhalts.
       Ergebnis: die lockerste Fassung, die Platz hat */
    messen(bauen, b, h, platz, hoch = w => w.querySelector('.spalte').offsetHeight) {
      let html, hoehe;
      for (const eng of ENG) {
        html = bauen(eng);
        probe.shadowRoot.innerHTML = blatt(html, b, h);
        hoehe = hoch(probe.shadowRoot);
        if (hoehe <= platz) return { html, hoehe, passt: true };
      }
      return { html, hoehe, passt: false };
    },
    zeigen(html, b, h) {
      wirt.shadowRoot.innerHTML = blatt(html, b, h);
    }
  };
}
