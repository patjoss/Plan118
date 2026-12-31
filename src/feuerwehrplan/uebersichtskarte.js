/* ---------- Übersichtskarte: ein Punkt pro Feuerwehrplan, Farbe nach Stand. Gleiche Bedienung wie bei den Einsatzplänen. ---------- */
import { BASIS } from '../teile/grundkarten.js';
import { $, datumCH, el, melde } from './grund.js';
import { oeffne } from './plan.js';
import { faellig, lies, plaene } from './planliste.js';
import { gefiltert, zeileVon } from './plansuche.js';
import { zustand } from './zustand.js';
import { fpNr, startKarte } from '../teile/organisation.js';

export const STAND = {
  gruen: { name: 'Aktuell', titel: 'Freigegeben, veröffentlicht und nicht zur Prüfung fällig', zeichen: '✓' },
  gelb: {
    name: 'Aktualisieren',
    titel: 'Freigegeben, aber Prüfung fällig oder letzter Stand nicht veröffentlicht',
    zeichen: '!'
  },
  rot: { name: 'Nicht freigegeben', titel: 'Noch nicht freigegeben oder seit der Freigabe geändert', zeichen: '–' }
};
export const planGruende = p =>
  [
    faellig(p) && 'Prüfung fällig',
    !p.veroeffentlicht
      ? 'noch nicht veröffentlicht'
      : p.veroeffentlicht.revision !== p.revision && 'Änderungen nicht veröffentlicht'
  ].filter(Boolean);
export const planStand = p => (!p.freigabe ? 'rot' : planGruende(p).length ? 'gelb' : 'gruen');
// Objektpunkt aus dem Einsatzplan, sonst Mitte des ersten Blatts
const epPunkte = new Map();
export async function epPunkteLaden() {
  let d;
  try {
    d = await zustand.wurzel.getDirectoryHandle('daten');
  } catch (e) {
    if (e.name === 'NotFoundError') return;
    throw e;
  }
  await Promise.all(
    plaene.map(async p => {
      try {
        const o = JSON.parse((await lies(d, `EP_${p.nr}.json`)) || '{}').karte?.symbole?.find(s => s.typ === 'objekt');
        if (o) epPunkte.set(p.nr, [o.lon, o.lat]);
        else epPunkte.delete(p.nr);
      } catch (e) {
        console.warn(p.nr, e);
      }
    })
  );
}
export const planOrt = p => epPunkte.get(p.nr) || [p.blaetter[0].karte.lon, p.blaetter[0].karte.lat];
// Ansicht: Liste und Karte nebeneinander, nur Liste oder nur Karte
export const ANSICHT = ['beides', 'liste', 'karte'];
let ansichtArt = localStorage.getItem('fp-uebersicht'),
  uk = null,
  ukMarker = new Map(),
  ukFenster = null;
export const ukAus = new Set(),
  mitKarte = () => ansichtArt !== 'liste';
export function ansicht(k) {
  ansichtArt = k;
  localStorage.setItem('fp-uebersicht', k);
  ukZeigen();
  if (mitKarte()) {
    uk?.resize();
    ukEinpassen();
  }
}
export function ukEinpassen() {
  const o = gefiltert().map(planOrt);
  if (!uk || !o.length) return;
  const b = new maplibregl.LngLatBounds();
  o.forEach(x => b.extend(x));
  uk.fitBounds(b, { padding: 80, maxZoom: 16, animate: false });
}
export function ukZeigen() {
  for (const k of ANSICHT) $('b-als' + k).ariaPressed = String(k === ansichtArt);
  $('uebkarte').hidden = !mitKarte();
  $('plantab').hidden = $('gruppe-feld').hidden = ansichtArt === 'karte';
  if (ansichtArt === 'karte') $('b-klappen').hidden = true;
  $('uebersicht').className = ansichtArt;
  if (!mitKarte() || $('v-liste').hidden) return;
  $('uk-karte').style.height =
    Math.max(420, innerHeight - $('uebersicht').getBoundingClientRect().top - scrollY - 16) + 'px';
  uk?.resize();
  if (!uk) {
    uk = new maplibregl.Map({
      container: 'uk-karte',
      style: BASIS.basemap.style,
      center: [startKarte().lon, startKarte().lat],
      zoom: startKarte().zoom - 1.5,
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
  ukFenster?.remove();
  ukFenster = null;
  ukMarker.forEach(m => m.remove());
  // Von Nord nach Süd, damit die Tabulatortaste der Karte nach unten folgt
  const sicht = gefiltert().sort((a, b) => planOrt(b)[1] - planOrt(a)[1]);
  ukMarker = new Map(
    sicht.map(p => {
      const s = planStand(p),
        b = el(
          'button',
          {
            type: 'button',
            className: 'punkt ' + s,
            title: `${fpNr(p.nr)} ${p.name}`,
            ariaLabel: `${fpNr(p.nr)} ${p.name}, ${p.strasse}: ${STAND[s].name}`,
            onclick(e) {
              e.stopPropagation();
              ukInfo(p, sicht);
            },
            onmouseenter: () => zeileVon(p.nr)?.classList.add('hervor'),
            onmouseleave: () => zeileVon(p.nr)?.classList.remove('hervor')
          },
          STAND[s].zeichen
        );
      return [p.nr, new maplibregl.Marker({ element: b }).setLngLat(planOrt(p)).addTo(uk)];
    })
  );
}
export const ukHervor = (nr, an) => ukMarker.get(nr)?.getElement().classList.toggle('hervor', an);
// Liegen mehrere Punkte aufeinander, zeigt das Fenster alle
function ukInfo(p, sicht) {
  const a = uk.project(planOrt(p)),
    nah = sicht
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
        ...nah.map(q => {
          const s = planStand(q),
            g = planGruende(q);
          return el(
            'div',
            {},
            el('b', {}, q.name),
            el('span', {}, [`${fpNr(q.nr)}`, q.strasse, q.ort].filter(Boolean).join(', ')),
            el('span', {}, q.blaetter.map(b => b.titel).join(', ')),
            el(
              'span',
              {},
              el('i', { className: 'punkt ' + s }, STAND[s].zeichen),
              ` ${STAND[s].name}${g.length ? ': ' + g.join(', ') : ''}. Stand ${datumCH(q.datum)}`
            ),
            el('button', { className: 'haupt', onclick: () => oeffne(structuredClone(q), false) }, 'Plan öffnen')
          );
        })
      )
    )
    .addTo(uk);
}

export function einrichten() {
  if (!ANSICHT.includes(ansichtArt)) ansichtArt = 'beides';
}
