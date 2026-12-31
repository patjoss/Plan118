/* ---------- Übersichtskarte: ein Punkt pro Einsatzplan, Farbe nach Stand ---------- */
import { $, el, melde } from './grund.js';
import { BASIS } from './grundkarten.js';
import { oeffne, standText } from './plan.js';
import { aktuell, faellig, hier } from './planliste.js';
import { gefiltert, liste, zeileVon } from './plansuche.js';
import { zustand } from './zustand.js';
import { epNr, startKarte } from '../teile/organisation.js';

export const STAND = {
  gruen: { name: 'Aktuell', titel: 'Veröffentlicht, seither keine Änderungen', zeichen: '✓' },
  gelb: {
    name: 'Nicht aktuell',
    titel: 'Seit der Veröffentlichung geändert, Prüfung fällig oder befristeter Hinweis abgelaufen',
    zeichen: '!'
  },
  rot: { name: 'Noch nicht veröffentlicht', titel: 'Noch nie veröffentlicht', zeichen: '–' }
};
export const planStand = p => (!p.veroeffentlicht || !hier(p) ? 'rot' : aktuell(p) && !faellig(p) ? 'gruen' : 'gelb');
export const planOrt = p => {
  const o = p.karte?.symbole?.find(s => s.typ === 'objekt');
  return o ? [o.lon, o.lat] : null;
};
// Ansicht: Liste und Karte nebeneinander, nur Liste oder nur Karte
export const ANSICHT = ['beides', 'liste', 'karte'];
export let ansichtArt = localStorage.getItem('uebersicht'),
  uk = null,
  ukMarker = new Map(),
  ukSicht = [],
  ukFenster = null;
export const ukAus = new Set(),
  mitKarte = () => ansichtArt !== 'liste';
export function ansicht(k) {
  ansichtArt = k;
  localStorage.setItem('uebersicht', k);
  liste();
  if (mitKarte()) {
    uk?.resize();
    ukEinpassen();
  }
}
export function ukEinpassen() {
  const o = gefiltert().map(planOrt).filter(Boolean);
  if (!uk || !o.length) return;
  const b = new maplibregl.LngLatBounds();
  o.forEach(x => b.extend(x));
  uk.fitBounds(b, { padding: 50, maxZoom: 17, animate: false });
}
function ukHoehe() {
  if (!mitKarte() || $('v-liste').hidden) return;
  $('uk-karte').style.height =
    Math.max(
      420,
      innerHeight - $('uebersicht').getBoundingClientRect().top - scrollY - 16 - ($('uk-ohne').hidden ? 0 : 26)
    ) + 'px';
  uk?.resize();
}
export function ukZeigen() {
  for (const k of ANSICHT) $('b-als' + k).ariaPressed = String(k === ansichtArt);
  $('uebkarte').hidden = !mitKarte();
  $('plantab').hidden = $('gruppe-feld').hidden = ansichtArt === 'karte';
  if (ansichtArt === 'karte') $('b-klappen').hidden = true;
  $('uebersicht').className = ansichtArt;
  if (!mitKarte() || $('v-liste').hidden) return;
  const t = gefiltert(),
    ohne = t.filter(p => !planOrt(p)).length;
  $('uk-ohne').hidden = !ohne;
  $('uk-ohne').textContent = `${ohne === 1 ? '1 Plan' : ohne + ' Pläne'} ohne Objektpunkt, nur in der Liste sichtbar.`;
  ukHoehe();
  if (!uk) {
    uk = new maplibregl.Map({
      container: 'uk-karte',
      style: BASIS.basemap.style,
      center: [startKarte().lon, startKarte().lat],
      zoom: zustand.einst.gebiet ? 13 : 7.3,
      maxZoom: 19,
      dragRotate: false,
      pitchWithRotate: false,
      touchPitch: false,
      attributionControl: false
    });
    uk.touchZoomRotate.disableRotation();
    uk.keyboard.disableRotation();
    uk.addControl(new maplibregl.NavigationControl({ showCompass: false }));
    uk.addControl(new maplibregl.ScaleControl());
    uk.addControl(new maplibregl.AttributionControl({ compact: false, customAttribution: BASIS.basemap.quelle }));
    let gemeldet = false;
    uk.on('error', e => {
      console.warn(e.error);
      if (!gemeldet) {
        gemeldet = true;
        melde('Die Karte konnte nicht vollständig geladen werden. Internetverbindung prüfen.', true);
      }
    });
    ukEinpassen();
  }
  const ersteMal = !ukMarker.size;
  ukFenster?.remove();
  ukFenster = null;
  ukMarker.forEach(m => m.remove());
  // Von Nord nach Süd, damit die Tabulatortaste der Karte nach unten folgt
  const punkte = (ukSicht = t.filter(planOrt).sort((a, b) => planOrt(b)[1] - planOrt(a)[1]));
  ukMarker = new Map(
    punkte.map(p => {
      const s = planStand(p),
        b = el(
          'button',
          {
            className: 'punkt ' + s,
            title: `${epNr(p.nr)} ${p.name || p.strasse}`,
            ariaLabel: `${epNr(p.nr)} ${p.name}, ${p.strasse}: ${STAND[s].name}`,
            onclick(e) {
              e.stopPropagation();
              ukInfo(p, punkte);
            },
            onmouseenter: () => zeileVon(p.nr)?.classList.add('hervor'),
            onmouseleave: () => zeileVon(p.nr)?.classList.remove('hervor')
          },
          STAND[s].zeichen
        );
      return [p.nr, new maplibregl.Marker({ element: b }).setLngLat(planOrt(p)).addTo(uk)];
    })
  );
  if (ersteMal) ukEinpassen();
}
export const ukHervor = (nr, an) => ukMarker.get(nr)?.getElement().classList.toggle('hervor', an);
// Liegen mehrere Punkte aufeinander, zeigt das Fenster alle
export function ukInfo(p, punkte) {
  const a = uk.project(planOrt(p)),
    nah = punkte
      .filter(q => {
        const b = uk.project(planOrt(q));
        return Math.hypot(a.x - b.x, a.y - b.y) < 14;
      })
      .sort((x, y) => (y === p) - (x === p));
  ukFenster?.remove();
  ukFenster = new maplibregl.Popup({ offset: 14, maxWidth: '340px' })
    .setLngLat(planOrt(p))
    .setDOMContent(
      el(
        'div',
        { className: 'uk-info' },
        ...nah.map(q =>
          el(
            'div',
            {},
            el('b', {}, q.name || q.strasse || '(ohne Name)'),
            el('span', {}, [`${epNr(q.nr)}`, q.strasse, q.ort].filter(Boolean).join(', ')),
            el(
              'span',
              {},
              el('i', { className: 'punkt ' + planStand(q) }, STAND[planStand(q)].zeichen),
              ' ' + standText(q) + (q.uebernahme ? ' Übernahme prüfen.' : faellig(q) ? ' Prüfung fällig.' : '')
            ),
            el('button', { className: 'haupt', onclick: () => oeffne(structuredClone(q), false) }, 'Plan öffnen')
          )
        )
      )
    )
    .addTo(uk);
}

export function einrichten() {
  if (!ANSICHT.includes(ansichtArt)) ansichtArt = 'beides';

  addEventListener('resize', ukHoehe);

  // Hinweise über der Karte erscheinen erst nach dem Laden, dann passt sich die Höhe an
  new ResizeObserver(() => requestAnimationFrame(ukHoehe)).observe($('v-liste'));
}
