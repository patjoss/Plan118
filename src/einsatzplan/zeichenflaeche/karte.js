/* ---------- Karte ---------- */
import { istAv } from '../../teile/vermessung.js';
import { layout } from '../blatt.js';
import { $, el, melde } from '../grund.js';
import { BASIS, KARTE_PT, KARTE_PX, kartenStil, wmsBild } from '../grundkarten.js';
import { hydrImBild, quelleText } from '../hydranten.js';
import { mitHausnr } from '../kartenbild.js';
import { hausnrHolen } from '../../teile/hausnummern.js';
import { dirty } from '../plan.js';
import { SYMNAME } from '../../teile/signaturen.js';
import { BW, FB, FH, ganzerPlan, grenzen, groesse, kamera, kartenHoehe, passS, symbole } from './ansicht.js';
import { waehle, waehleAlle } from './auswahl.js';
import { abbrechen } from './einsetzen.js';
import { male } from './schirm.js';
import { merke } from './verlauf.js';
import { zustand } from '../zustand.js';

export let nachladen,
  hausnrListe = [],
  hausnrLauf = 0,
  hydText = '';
const wmsFein = () => Math.min(1.5, 4000 / (FB * 1.3));
export function karteStarten() {
  zustand.karte?.remove();
  zustand.karte = null;
  zustand.BH = Math.round((KARTE_PX * layout(zustand.doc).karteH) / KARTE_PT);
  groesse();
  zustand.S = passS();
  zustand.VX = (FB - BW * zustand.S) / 2;
  zustand.VY = (FH - zustand.BH * zustand.S) / 2;
  $('z-wert').textContent = '100 %';
  hausnrListe = [];
  zustand.gesperrt = true;
  const k = { ...kamera(), basis: zustand.doc.karte.basis };
  zustand.karte = new maplibregl.Map({
    container: 'karte',
    style: kartenStil(k, FB * 1.3, FH * 1.3, wmsFein()),
    center: [k.lon, k.lat],
    zoom: k.zoom,
    minZoom: 7,
    maxZoom: 24,
    dragRotate: false,
    pitchWithRotate: false,
    touchPitch: false,
    attributionControl: false
  });
  zustand.karte.touchZoomRotate.disableRotation();
  zustand.karte.keyboard.disableRotation();
  zustand.karte.on('move', () => {
    if (zustand.gesperrt || zustand.stumm) return;
    const c = zustand.karte.unproject([zustand.VX + (BW / 2) * zustand.S, zustand.VY + (zustand.BH / 2) * zustand.S]);
    Object.assign(zustand.doc.karte, {
      lon: c.lng,
      lat: c.lat,
      zoom: Math.max(12, Math.min(20, zustand.karte.getZoom() - Math.log2(zustand.S)))
    });
    dirty();
    male();
  });
  zustand.karte.on('moveend', () => {
    const w = BASIS[zustand.doc.karte.basis].wms;
    clearTimeout(nachladen);
    nachladen = setTimeout(() => {
      if (!zustand.karte || !zustand.doc) return;
      if (w) zustand.karte.getSource('r')?.updateImage?.(wmsBild(w, kamera(), FB * 1.3, FH * 1.3, wmsFein()));
      if (!zustand.gesperrt) hydZeigen();
    }, 200);
  });
  let gemeldet = false;
  zustand.karte.on('error', e => {
    console.warn(e.error);
    if (!gemeldet) {
      gemeldet = true;
      melde('Die Karte konnte nicht vollständig geladen werden. Internetverbindung prüfen.', true);
    }
  });
  sperren(true);
  symZeigen();
}
export function kartePosition(k) {
  Object.assign(zustand.doc.karte, k);
  ganzerPlan();
  hydZeigen();
}
// Der gedruckte Ausschnitt ändert sich nur, solange «Kartenausschnitt ändern» eingeschaltet ist
export function sperren(zu) {
  if (!zu && zustand.gesperrt) {
    abbrechen();
    waehle(null);
    merke();
    ganzerPlan();
  }
  zustand.gesperrt = zu;
  zustand.stumm = true;
  zustand.karte?.setMinZoom(zu ? 7 : 12 + Math.log2(zustand.S));
  zustand.karte?.setMaxZoom(zu ? 24 : 20 + Math.log2(zustand.S));
  zustand.stumm = false;
  $('rahmen').classList.toggle('frei', !zu);
  $('b-sperre').textContent = zu ? 'Kartenausschnitt ändern' : 'Ausschnitt übernehmen';
  $('b-sperre').classList.toggle('haupt', !zu);
  if (zu && zustand.karte) hydZeigen();
  hinweis();
  male();
}
export function hinweis() {
  $('hinweis').textContent = !zustand.gesperrt
    ? 'Karte ziehen und mit dem Mausrad zoomen. Der helle Bereich wird gedruckt.'
    : zustand.gebaeudeWahl
      ? 'Gebäude, Tiefgarage, Bach oder Fluss anklicken. Nochmals klicken entfernt die Markierung. Esc beendet.'
      : zustand.setzen
        ? zustand.setzen.dauer
          ? 'Klicken setzt weitere Zeichen. Esc beendet.'
          : 'Auf die gewünschte Stelle klicken. Mit Shift mehrere setzen.'
        : zustand.hand
          ? 'Ziehen verschiebt die Ansicht.'
          : zustand.gew.length > 1
            ? `${zustand.gew.length} Zeichen gewählt. Ziehen verschiebt alle.`
            : zustand.einz
              ? `Gewählt: ${SYMNAME[zustand.einz.typ] || 'Text'}. Ziehen verschiebt, Ecken ändern die Grösse.`
              : 'Zeichen auf die Karte ziehen oder anklicken. Mausrad vergrössert nur die Ansicht, nicht den Druck.';
}
// Nach jeder Änderung an den Zeichen von aussen aufrufen: Auswahl bereinigen, Höhe, Leisten und Bild nachführen
export function symZeigen() {
  waehleAlle(zustand.gew.filter(s => symbole().includes(s)));
  kartenHoehe();
  hydZeigen();
}
export function hydZeigen() {
  if (!zustand.karte) return;
  hausnrLaden();
  const b = grenzen(zustand.doc.karte),
    da = zustand.doc.karte.hydranten ? zustand.hydranten.filter(p => b.contains(p)) : [];
  hydText = hydrImBild(b);
  const vonHand = symbole().filter(s => s.typ === 'hydrant' && b.contains([s.lon, s.lat])).length,
    teile = zustand.hydrQuellen
      .map(q => [q.art, da.filter(p => zustand.hydrHerkunft.get(p) === q).length, quelleText(q)])
      .filter(t => t[1]);
  if (vonHand) teile.push(['hand', vonHand, 'von Hand gesetzt']);
  $('hydherkunft').replaceChildren(
    el('b', {}, 'Hydranten im Ausschnitt:'),
    ...(teile.length
      ? teile.map(([art, n, t]) => el('span', { className: 'herkunft' }, el('i', { className: art }), `${n} ${t}`))
      : [zustand.doc.karte.hydranten ? 'keine' : 'ausgeblendet'])
  );
  male();
}
async function hausnrLaden() {
  const lauf = ++hausnrLauf,
    m = zustand.karte;
  $('hausnr-feld').hidden = !istAv(zustand.doc.karte.basis);
  $('parz-feld').hidden = zustand.doc.karte.basis !== 'av';
  let l = [];
  if (mitHausnr(zustand.doc.karte))
    try {
      l = await hausnrHolen(grenzen(zustand.doc.karte, FB / passS(), FH / passS()), zustand.doc.karte.basis);
    } catch (e) {
      console.warn(e);
      if (lauf === hausnrLauf) melde('Die Hausnummern konnten nicht geladen werden. Internetverbindung prüfen.', true);
    }
  if (lauf !== hausnrLauf || m !== zustand.karte || !zustand.karte) return;
  hausnrListe = l;
  male();
}
