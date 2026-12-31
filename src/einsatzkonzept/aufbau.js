/* ---------- Aufbau links ---------- */
import { merke, vor, zurueck } from './bearbeiten.js';
import { stammSpeichern } from './bestand.js';
import { offeneRm } from './extras.js';
import { bausteinBild, bildVonArt, formular } from './formular.js';
import { GRIFF, halb, marke } from './sortieren.js';
import { $, el, frage, klon, knopf, lauf, neueId } from './grund.js';
import { abfrage, stammNeu } from './stammwerte.js';
import { stand } from './uebersicht.js';
import { BAUSTEINE, baustein } from './vorlagen.js';
import { vorschau, waehle } from './vorschau.js';
import { zustand } from './zustand.js';
import { pubAktuell } from '../gemeinsam/pubknopf.js';

export const typName = b =>
  b.typ === 'blatt'
    ? b.karte || b.mitKarte
      ? 'Auftrag'
      : 'Text'
    : b.typ === 'tabelle'
      ? 'Tabelle'
      : b.typ === 'bilder'
        ? 'Bilder'
        : 'Karte';
export function aufbau() {
  const reihe = (id, name, art, bild, b) => {
    const li = el(
      'li',
      { className: (id === zustand.wahl ? 'an ' : '') + (b ? '' : 'fest') },
      b && el('span', { className: 'griff', ariaHidden: 'true' }),
      el(
        'button',
        {
          type: 'button',
          className: 'name',
          ariaCurrent: String(id === zustand.wahl),
          onclick() {
            waehle(id);
          }
        },
        bildVonArt(bild),
        el('span', {}, el('span', {}, name), el('small', {}, art))
      )
    );
    if (b) {
      li.firstChild.innerHTML = GRIFF;
      li.draggable = true;
      li.ondragstart = e => {
        zustand.zug = { id };
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/x-plan118-reihe', '');
        setTimeout(() => li.classList.add('gezogen'));
      };
      li.ondragend = () => {
        zustand.zug = null;
        aufbau();
      };
    }
    // Seite 1 bleibt vorne, der Abschluss am Schluss
    const unten = e => id === 'seite1' || (id !== 'schluss' && halb(e, li));
    li.ondragover = e => {
      if (!zustand.zug?.id && !zustand.zug?.neu) return;
      e.preventDefault();
      marke(li, unten(e));
    };
    li.ondragleave = e => {
      if (!li.contains(e.relatedTarget)) li.classList.remove('drunter', 'drueber');
    };
    li.ondrop = e => {
      e.preventDefault();
      const z = zustand.zug,
        u = unten(e);
      zustand.zug = null;
      marke(null);
      if ((!z?.id && !z?.neu) || z.id === id) return;
      const ort = () =>
        id === 'seite1'
          ? 0
          : id === 'schluss'
            ? zustand.doc.bausteine.length
            : zustand.doc.bausteine.findIndex(x => x.id === id) + (u ? 1 : 0);
      if (z.neu) return einfuegen(z.neu(), ort());
      merke();
      const q = zustand.doc.bausteine.splice(
        zustand.doc.bausteine.findIndex(x => x.id === z.id),
        1
      )[0];
      zustand.doc.bausteine.splice(ort(), 0, q);
      aufbau();
      formular();
    };
    return li;
  };
  $('aufbau').replaceChildren(
    reihe('seite1', 'Seite 1', 'immer vorne', 'seite1'),
    ...zustand.doc.bausteine.map(b =>
      reihe(
        b.id,
        abfrage(zustand.doc).text(b.titel) || 'gehört zum Blatt oben',
        typName(b) + (b.online === false ? ', nicht online' : ''),
        bausteinBild(b),
        b
      )
    ),
    reihe('schluss', 'Abschluss', zustand.doc.schluss.ohne ? 'ohne eigene Seite' : 'immer am Schluss', 'schluss')
  );
}
export function einfuegen(b, ort) {
  merke();
  const i = zustand.doc.bausteine.findIndex(x => x.id === zustand.wahl);
  zustand.doc.bausteine.splice(
    ort ?? (zustand.wahl === 'seite1' ? 0 : i < 0 ? zustand.doc.bausteine.length : i + 1),
    0,
    b
  );
  $('palette').hidePopover();
  vorschau();
  waehle(b.id);
  const t = $('f-form').querySelector('[data-feld=titel]');
  t?.focus();
  t?.select();
}
export function palette() {
  const k = (n, d, neu, weg) =>
    el(
      'div',
      { className: 'wahl' },
      el(
        'button',
        {
          type: 'button',
          draggable: true,
          title: 'Klicken oder nach links an die richtige Stelle ziehen',
          onclick: () => einfuegen(neu()),
          ondragstart(e) {
            zustand.zug = { neu };
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData('text/x-plan118-reihe', '');
          },
          ondragend() {
            zustand.zug = null;
            marke(null);
          }
        },
        bildVonArt(bausteinBild(neu())),
        el('span', {}, el('b', {}, n), el('small', {}, d))
      ),
      weg &&
        knopf('×', weg, {
          className: 'klein',
          title: 'Eigenen Baustein löschen',
          ariaLabel: 'Eigenen Baustein löschen'
        })
    );
  $('palette').replaceChildren(
    el('div', { className: 'raster' }, ...Object.entries(BAUSTEINE).map(([a, [n, d]]) => k(n, d, () => baustein(a)))),
    ...(zustand.stamm.vorlagen.length
      ? [
          el('h3', {}, 'Eigene Bausteine'),
          el(
            'div',
            { className: 'raster' },
            ...zustand.stamm.vorlagen.map((v, i) =>
              k(
                v.name,
                typName(v.b),
                () => ({ ...klon(v.b), id: neueId() }),
                lauf(async () => {
                  if (
                    !(await frage(
                      `Den eigenen Baustein «${v.name}» löschen? Konzepte, die ihn schon benutzen, bleiben gleich.`,
                      'Löschen'
                    ))
                  )
                    return;
                  zustand.stamm.vorlagen.splice(i, 1);
                  await stammSpeichern();
                  palette();
                })
              )
            )
          )
        ]
      : [])
  );
}
export function kopf() {
  if (!zustand.doc) return;
  const [s, f] = stand(zustand.doc);
  $('titel').textContent = `${zustand.doc.nr} ${zustand.doc.titel}`;
  $('stand').textContent = s;
  $('stand').className = 'marke ' + f;
  $('b-rm').textContent = offeneRm(zustand.doc) ? `Rückmeldungen (${offeneRm(zustand.doc)})` : 'Rückmeldungen';
  $('b-stammneu').hidden = !zustand.doc.freigabe || !stammNeu(zustand.doc).length;
  pubAktuell($('b-frei'), zustand.doc.freigabe);
  $('b-undo').disabled = !zurueck.length;
  $('b-redo').disabled = !vor.length;
  $('b-verwerfen').textContent = zustand.anfang ? 'Änderungen verwerfen' : 'Neues Konzept verwerfen';
  $('b-verwerfen').disabled = !zustand.seitAnfang;
}
export function alles() {
  kopf();
  aufbau();
  formular();
  vorschau();
}
