/* ---------- Übersichtskarte: mehrere Einsatzinformationen eines Zeitraums auf einem Blatt ----------
   Der Bildschirm zeigt das Blatt, wie es gedruckt wird. Gespeichert wird nichts, die Auswahl gilt bis zum Schliessen des Programms. */
import { druckfein } from '../gemeinsam/druckfein.js';
import { druckseite, schirmblatt, sicher } from '../gemeinsam/druckblatt.js';
import { sauber } from '../gemeinsam/dateiname.js';
import { einzeln } from '../gemeinsam/einzeln.js';
import { pdfVorschau } from '../gemeinsam/pdfvorschau.js';
import {
  hintergrundBild,
  kachelAdresse,
  mercAnpassung,
  nachLv95,
  nachWgs84,
  punktIn,
  zoomBei
} from '../teile/kartenblatt.js';
import { orgName, startKarte } from '../teile/organisation.js';
import { PMM, legendeFeld, legendeHtml, legendeLinie, mstText, plankopf, plankopfCss } from '../teile/plankopf.js';
import { richtungen, zeiger } from '../teile/zeiger.js';
import { $, auftrag, datumCH, el, heute, ichBin, lauf, melde } from './grund.js';
import { BASIS } from './kartenbild.js';
import { MASSSTAEBE, ankerpunkt, auswahl, einpassen, sichtbar } from './kartenwahl.js';
import { ARTEN, DURCHFAHRT } from './texte.js';
import css from './uebersichtskarte.css?text';
import { zeige } from './werkzeug.js';
import { FARBE, betrifft, formenMalen } from './zeichnen.js';
import { zeitraum } from './zeit.js';
import { zustand } from './zustand.js';

// Auf A4 ist die Schrift etwas kleiner, damit neben dem Plankopf genug Karte bleibt
const FORMATE = {
  A4: { b: 297, h: 210, pmm: 6 },
  A3: { b: 420, h: 297, pmm: PMM },
  A2: { b: 594, h: 420, pmm: PMM }
};
const GRUND = ['hell', 'basemap', 'luft'];
const SPALTE = 28 + 490, // rechter Rand des Plankopfs
  LUFT = 110, // so viel Platz bleibt rund um das Gezeichnete, für die Nummern
  ZEIGER = 62;
const ZEIGEN = { zufahrt: 'Zufahrten', umleitung: 'Umleitungen', zeichen: 'Signale und Texte' };
const tag = plus => {
  const d = new Date();
  d.setDate(d.getDate() + plus);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const ZEITEN = {
  Heute: () => [tag(0), tag(0)],
  '7 Tage': () => [tag(0), tag(6)],
  '30 Tage': () => [tag(0), tag(29)],
  'Dieses Jahr': () => [heute().slice(0, 4) + '-01-01', heute().slice(0, 4) + '-12-31'],
  Alle() {
    const l = zustand.infos.filter(d => d.ab && d.bis);
    return l.length
      ? [
          l.map(d => d.ab).sort()[0],
          l
            .map(d => d.bis)
            .sort()
            .at(-1)
        ].map(t => t.slice(0, 10))
      : [tag(0), tag(29)];
  }
};
const alleAn = o => Object.fromEntries(Object.keys(o).map(k => [k, true]));
let w = null, // die Auswahl
  grundkarte = null,
  fuellen = null, // macht HTML für das Blatt am Bildschirm fertig
  sicht = null, // {m, mst}: Mitte und Massstab, die gerade gelten
  lang = false; // Liste hat auf dem Kartenblatt keinen Platz

const daten = () => {
  const a = auswahl(zustand.infos, w),
    l = a.gezeigt.map(d => ({ d, formen: sichtbar(d.formen, w.zeigen) }));
  let nr = 0;
  for (const x of l) {
    x.p = ankerpunkt(x.formen);
    x.nr = x.p ? String(++nr) : '–';
  }
  return { ...a, l };
};
const blattV = () => {
  const { b, h, pmm } = FORMATE[w.format];
  return { m: sicht.m, mpp: sicht.mst / 1000 / pmm, w: b * pmm, h: h * pmm };
};
// Ohne eigene Wahl folgen Mitte und Massstab dem Gezeichneten
function sichtSetzen(l) {
  const { b, h, pmm } = FORMATE[w.format],
    breit = b * pmm,
    hoch = h * pmm,
    frei = [SPALTE + LUFT, LUFT, breit - LUFT, hoch - LUFT],
    s = einpassen(
      l.flatMap(x => x.formen),
      { w: breit, h: hoch, frei, pmm, mst: w.mst }
    ),
    g = startKarte();
  sicht = {
    mst: w.mst || s?.mst || (zustand.einst.gebiet ? 10000 : 100000),
    m: w.m || s?.m || nachLv95([g.lon, g.lat])
  };
}

/* ---------- Blatt ---------- */
const strich = V => Math.max(0.6, Math.min(1, 1 / V.mpp));
const formen = (x, V, l) =>
  formenMalen(
    x,
    V,
    l.flatMap(e => e.formen),
    strich(V)
  );
function nummern(V, l) {
  const P = punktIn(V),
    da = l.filter(e => e.p),
    q = da.map(e => P(e.p)),
    frei = richtungen(q, ZEIGER);
  return `<svg width="${V.w}" height="${V.h}" viewBox="0 0 ${V.w} ${V.h}">${da
    .map((e, i) =>
      zeiger(q[i], { nr: e.nr, farbe: DURCHFAHRT[e.d.durchfahrt].farbe, schrift: '#fff', w: frei[i], l: ZEIGER, r: 20 })
    )
    .join('')}</svg>`;
}
const spanne = () => {
  const [a, b] = [w.von, w.bis].map(t => t && datumCH(t));
  return a && b ? (a === b ? a : `${a} bis ${b}`) : a ? `ab ${a}` : b ? `bis ${b}` : 'Alle';
};
const kreis = (f, t) =>
  `<circle cx="19" cy="9" r="8" fill="${f}" stroke="#111"/><text x="19" y="13" text-anchor="middle" font-size="11" font-weight="700" fill="#fff">${t}</text>`;
function zeichenliste(l) {
  const typen = new Set(l.flatMap(e => e.formen.map(f => f.typ))),
    arten = new Set(l.filter(e => e.p).map(e => e.d.durchfahrt)),
    // Einbahn und «Möglich» sind gleich grün
    farben = new Map();
  for (const [k, f] of Object.entries(DURCHFAHRT))
    if (arten.has(k)) farben.set(f.farbe, [...(farben.get(f.farbe) || []), f.name]);
  return legendeHtml([
    ...[...farben].map(([f, n]) => [kreis(f, 'n'), 'Durchfahrt: ' + n.join(', ')]),
    ...(typen.has('strecke') || typen.has('flaeche')
      ? [
          [
            typen.has('strecke')
              ? legendeLinie(FARBE.rot, 10) + legendeLinie('#fff', 4.5, '6 6')
              : legendeFeld(FARBE.rot + '80'),
            'Betroffener Bereich'
          ]
        ]
      : []),
    ...['einbahn', 'zufahrt', 'umleitung']
      .filter(t => typen.has(t))
      .map(t => [
        legendeLinie(FARBE[t], 6, t === 'umleitung' ? '9 4' : ''),
        { einbahn: 'Nur in eine Richtung befahrbar', zufahrt: 'Zufahrt Feuerwehr', umleitung: 'Umleitung' }[t]
      ])
  ]);
}
const nrMarke = e => `<span class="nr" style="background:${DURCHFAHRT[e.d.durchfahrt].farbe}">${e.nr}</span>`;
const titel = d => sicher(d.titel || 'Ohne Titel');
const entwurf = d => (d.veroeffentlicht ? '' : ' · Entwurf');
function spalte(l) {
  const themen = Object.keys(ARTEN).filter(k => l.some(e => e.d.art === k));
  return `<div class="spalte">${plankopf({
    gross: 'Einsatz&shy;informationen',
    art: sicher(spanne()),
    unter: [w.titel.trim(), themen.map(k => ARTEN[k]).join(', ')].filter(Boolean),
    format: w.format,
    mst: sicht.mst,
    pmm: FORMATE[w.format].pmm,
    angaben: [['Gez.', w.gez]]
  })}${
    l.length
      ? `<div class="karte liste"><div class="legende">${zeichenliste(l)}</div>${
          lang
            ? `<p>${l.length} Einsatzinformationen, Liste auf der nächsten Seite</p>`
            : l
                .map(
                  e =>
                    `<div class="ei">${nrMarke(e)}<div><b>${titel(e.d)}</b><span>${zeitraum(e.d)}</span><span>${[DURCHFAHRT[e.d.durchfahrt].name, e.d.ort].filter(Boolean).map(sicher).join(' · ')}${entwurf(e.d)}</span></div></div>`
                )
                .join('')
        }</div>`
      : ''
  }</div><div class="quelle">Karte: ${sicher(BASIS[w.basis].quelle)}</div>`;
}
const JE_SEITE = { A4: 21, A3: 26, A2: 38 };
function listenseiten(l, stil) {
  const je = JE_SEITE[w.format];
  let html = '';
  for (let i = 0; i < l.length; i += je)
    html += `<div class="plan listenseite" style="${stil}"><div class="rot bk"><div><b>Einsatzinformationen</b><br>${sicher(orgName())}</div><div><b>${sicher(spanne())}</b><br>Stand ${datumCH(heute())}</div></div><table class="tb"><tr><th>Nr.</th><th>Was</th><th>Ort</th><th>Zeitraum</th><th>Durchfahrt</th><th>Zufahrt</th></tr>${l
      .slice(i, i + je)
      .map(
        e =>
          `<tr><td>${nrMarke(e)}</td><td><b>${titel(e.d)}</b></td><td>${sicher(e.d.ort)}</td><td>${zeitraum(e.d)}</td><td>${DURCHFAHRT[e.d.durchfahrt].name}${entwurf(e.d)}</td><td>${sicher((e.d.zufahrt || '').trim().split('\n')[0])}</td></tr>`
      )
      .join('')}</table></div>`;
  return html;
}

/* ---------- Bildschirm ---------- */
const offen = () => !$('v-karte').hidden;
const schirm = s => $('uk-schirm').shadowRoot.querySelector(s);
let malNr = 0;
const bewegt = () =>
  (malNr ||= requestAnimationFrame(() => {
    malNr = 0;
    if (offen()) bewegen();
  }));
// Karte, Formen und Nummern. Plankopf und Liste bleiben, wie sie sind.
function bewegen() {
  const V = blattV(),
    { l } = daten(),
    r = $('uk-rahmen').getBoundingClientRect(),
    f = Math.min(r.width / V.w, r.height / V.h),
    b = $('uk-blatt').style,
    a = mercAnpassung(V.m),
    k = $('uk-karte').style,
    h = Math.ceil(V.h / a.sy) + 6;
  Object.assign(b, {
    width: V.w + 'px',
    height: V.h + 'px',
    left: (r.width - V.w * f) / 2 + 'px',
    top: (r.height - V.h * f) / 2 + 'px',
    transform: `scale(${f})`
  });
  Object.assign(k, {
    left: '-2px',
    width: V.w + 4 + 'px',
    height: h + 'px',
    top: (V.h - h) / 2 + 'px',
    transform: `scale(1,${a.sy})`
  });
  const fein = f * (devicePixelRatio || 1);
  grundkarte.setPixelRatio(fein);
  grundkarte.resize();
  grundkarte.jumpTo({ center: nachWgs84(V.m), zoom: zoomBei(V.mpp, a.kx), bearing: a.drehung });
  const c = schirm('canvas'),
    x = c.getContext('2d');
  c.width = Math.round(V.w * fein);
  c.height = Math.round(V.h * fein);
  x.scale(fein, fein);
  formen(x, V, l);
  schirm('.nummern').innerHTML = nummern(V, l);
}
// Alles neu, nach jeder Änderung links
function neu() {
  const d = daten();
  sichtSetzen(d.l);
  const V = blattV(),
    setze = () =>
      ($('uk-schirm').shadowRoot.innerHTML = fuellen(
        `<div class="plan" style="width:${V.w}px;height:${V.h}px"><canvas></canvas><div class="nummern"></div>${spalte(d.l)}</div>`
      ));
  lang = false;
  setze();
  // Lieber auf die nächste Seite als unten abgeschnitten
  if ((lang = schirm('.spalte').offsetHeight > V.h - 90)) setze();
  bewegen();
  listeZeigen(d);
  $('uk-mst').value = w.mst || '';
  $('uk-mst').options[0].textContent = `Automatisch (${mstText(sicht.mst)})`;
  const draussen = zustand.infos.filter(i => i.ab && i.bis).length - d.alle.length;
  $('uk-leer').hidden = !!d.l.length;
  if (!d.l.length)
    $('uk-leer').replaceChildren(
      d.alle.length
        ? d.zaehlt.length
          ? 'Mit dieser Auswahl bleibt nichts übrig.'
          : 'Im gewählten Zeitraum gibt es nur Entwürfe. Setze links den Haken bei «Entwürfe», damit sie erscheinen.'
        : `Im gewählten Zeitraum gilt keine Einsatzinformation.${draussen ? ` ${draussen} ${draussen === 1 ? 'liegt' : 'liegen'} ausserhalb.` : ''}`
    );
}
export const karteNeu = () => offen() && neu();
const haken = (k, name, an, geaendert, zahl) => {
  const i = el('input', { type: 'checkbox', checked: an, onchange: e => geaendert(e.target.checked) });
  i.dataset.k = k;
  return el(
    'label',
    { className: 'ck' + (zahl === 0 ? ' leer' : '') },
    i,
    el('span', {}, zahl == null ? name : `${name} (${zahl})`)
  );
};
// Die Haken mit ihren Zahlen und die Liste der Treffer
function listeZeigen(d) {
  const fokus = document.activeElement?.dataset?.k,
    gruppe = (name, werte, wo, feld) =>
      el(
        'div',
        {},
        el('h3', {}, name),
        ...Object.entries(werte).map(([k, n]) =>
          haken(
            feld + k,
            n.name || n,
            wo[k],
            an => {
              wo[k] = an;
              neu();
            },
            d.zaehlt.filter(x => x[feld] === k).length
          )
        )
      );
  $('uk-themen').replaceChildren(
    gruppe('Art', ARTEN, w.arten, 'art'),
    gruppe('Durchfahrt', DURCHFAHRT, w.durchfahrt, 'durchfahrt')
  );
  const nr = Object.fromEntries(d.l.map(e => [e.d.id, e.nr]));
  $('uk-liste').replaceChildren(
    el('b', {}, `${d.l.length} auf der Karte`),
    haken(
      'entwurf',
      'Entwürfe, noch nicht veröffentlicht',
      w.entwurf,
      an => {
        w.entwurf = an;
        neu();
      },
      d.entwuerfe
    ),
    ...d.passend.map(i => {
      const h = haken(i.id, '', !w.ohne.has(i.id), an => {
        an ? w.ohne.delete(i.id) : w.ohne.add(i.id);
        neu();
      });
      h.lastChild.append(
        `${nr[i.id] ? nr[i.id] + '. ' : ''}${i.titel || 'Ohne Titel'}`,
        el('small', {}, zeitraum(i) + (i.formen.some(betrifft) ? '' : ' · nichts eingezeichnet'))
      );
      return h;
    })
  );
  for (const b of $('uk-zeit').children)
    b.ariaPressed = String(ZEITEN[b.textContent]().join() === [w.von, w.bis].join());
  if (fokus) document.querySelector(`#v-karte [data-k="${CSS.escape(fokus)}"]`)?.focus();
}
// Felder, die beim Tippen stehen bleiben müssen: nur einmal beim Öffnen
function felder() {
  const feld = (name, k, attr) =>
      el(
        'label',
        {},
        name,
        el('input', {
          ...attr,
          value: w[k],
          oninput(e) {
            w[k] = e.target.value;
            neu();
          }
        })
      ),
    wahl = (name, id, werte, wert, geaendert) =>
      el(
        'label',
        {},
        name,
        el(
          'select',
          {
            id,
            onchange(e) {
              geaendert(e.target.value);
              neu();
            }
          },
          ...Object.entries(werte).map(([k, n]) => el('option', { value: k, selected: k === String(wert) }, n))
        )
      ),
    von = feld('Von', 'von', { type: 'date', id: 'uk-von' }),
    bis = feld('Bis', 'bis', { type: 'date', id: 'uk-bis' });
  $('uk-angaben').replaceChildren(
    el('h3', {}, 'Zeitraum'),
    el('div', { className: 'zwei' }, von, bis),
    el(
      'div',
      { id: 'uk-zeit' },
      ...Object.keys(ZEITEN).map(n =>
        el(
          'button',
          {
            type: 'button',
            onclick() {
              [w.von, w.bis] = ZEITEN[n]();
              $('uk-von').value = w.von;
              $('uk-bis').value = w.bis;
              neu();
            }
          },
          n
        )
      )
    )
  );
  $('uk-blattwahl').replaceChildren(
    el('h3', {}, 'Auch zeigen'),
    ...Object.entries(ZEIGEN).map(([k, n]) =>
      haken('zeigen' + k, n, w.zeigen[k], an => {
        w.zeigen[k] = an;
        neu();
      })
    ),
    el('h3', {}, 'Blatt'),
    el(
      'div',
      { className: 'zwei' },
      wahl(
        'Format',
        'uk-format',
        Object.fromEntries(Object.keys(FORMATE).map(f => [f, f + ' quer'])),
        w.format,
        f => (w.format = f)
      ),
      wahl(
        'Massstab',
        'uk-mst',
        { '': 'Automatisch', ...Object.fromEntries(MASSSTAEBE.map(m => [m, mstText(m)])) },
        w.mst,
        m => {
          // «Automatisch» holt auch eine verschobene Karte zurück
          w.mst = +m;
          w.m = m ? sicht.m : null;
        }
      ),
      wahl('Grundkarte', 'uk-basis', Object.fromEntries(GRUND.map(b => [b, BASIS[b].name])), w.basis, b => {
        w.basis = b;
        grundkarte.setStyle(BASIS[b].style, { diff: false });
      }),
      feld('Gezeichnet', 'gez', { maxLength: 12 })
    ),
    feld('Zeile im Plankopf, freiwillig', 'titel', { maxLength: 60, placeholder: 'zum Beispiel: Stand Wochenrapport' })
  );
}

/* ---------- Öffnen und schliessen ---------- */
const oeffnen = einzeln(async () => {
  w ??= {
    arten: alleAn(ARTEN),
    durchfahrt: alleAn(DURCHFAHRT),
    zeigen: alleAn(ZEIGEN),
    entwurf: false,
    ohne: new Set(),
    format: 'A3',
    basis: 'hell',
    mst: 0,
    m: null,
    titel: '',
    gez: ichBin().slice(0, 12)
  };
  if (!w.von && !w.bis) [w.von, w.bis] = ZEITEN['30 Tage']();
  fuellen = await schirmblatt($('uk-schirm'), { org: zustand.einst.org, css: plankopfCss + css });
  zeige('karte');
  grundkarte?.remove();
  grundkarte = new maplibregl.Map({
    container: 'uk-karte',
    style: BASIS[w.basis].style,
    interactive: false,
    transformRequest: kachelAdresse,
    attributionControl: false,
    center: [8.2, 46.8],
    zoom: 7,
    fadeDuration: 0
  });
  grundkarte.on('error', e => console.warn(e.error));
  felder();
  neu();
});
export function karteSchliessen() {
  if (!offen()) return;
  grundkarte?.remove();
  grundkarte = null;
  zeige('liste');
}

/* ---------- PDF ---------- */
export async function uebersichtskartePdf() {
  const { l } = daten(),
    V = blattV(),
    { b, h, pmm } = FORMATE[w.format],
    bild = await hintergrundBild(BASIS[w.basis].style, V, druckfein(3)),
    x = bild.getContext('2d');
  x.scale(bild.width / V.w, bild.height / V.h);
  formen(x, V, l);
  // Der Druck rechnet mit 96 Punkten pro Zoll
  const stil = `width:${V.w}px;height:${V.h}px;zoom:${96 / 25.4 / pmm}`,
    html = `<div class="plan" style="${stil}"><img class="grund" src="${bild.toDataURL('image/jpeg', 0.92)}" alt="">${nummern(V, l)}${spalte(l)}</div>${lang ? listenseiten(l, stil) : ''}`;
  return new Blob(
    [await auftrag('drucken', await druckseite({ b, h, html }, { org: zustand.einst.org, css: plankopfCss + css }))],
    { type: 'application/pdf' }
  );
}
async function pdfZeigen() {
  if (!daten().l.length) throw new Error('Auf der Karte ist noch nichts. Bitte Zeitraum oder Auswahl anpassen.');
  melde('PDF wird erstellt …');
  $('uk-pdf').disabled = true;
  let pdf;
  try {
    pdf = await uebersichtskartePdf();
  } finally {
    $('uk-pdf').disabled = false;
  }
  melde('');
  pdfVorschau(pdf, `Übersichtskarte, ${spanne()}`, sauber(`Karte Einsatzinformationen ${spanne()}`) + '.pdf');
}
export function einrichten() {
  $('b-ukarte').onclick = lauf(oeffnen);
  $('uk-zurueck').onclick = karteSchliessen;
  $('uk-pdf').onclick = lauf(pdfZeigen);
  const blatt = $('uk-blatt');
  let zug = null;
  const faktor = () => blatt.getBoundingClientRect().width / blattV().w;
  blatt.onpointerdown = e => {
    zug = { x: e.clientX, y: e.clientY, m: sicht.m };
    blatt.setPointerCapture(e.pointerId);
  };
  blatt.onpointermove = e => {
    if (!zug) return;
    const f = blattV().mpp / faktor();
    w.m = sicht.m = [zug.m[0] - (e.clientX - zug.x) * f, zug.m[1] + (e.clientY - zug.y) * f];
    w.mst = sicht.mst;
    $('uk-mst').value = w.mst;
    bewegt();
  };
  blatt.onpointerup = blatt.onpointercancel = () => (zug = null);
  let weg = 0;
  blatt.addEventListener(
    'wheel',
    e => {
      e.preventDefault();
      // Ein Touchpad schickt viele kleine Schritte
      weg += e.deltaY;
      if (Math.abs(weg) < 60) return;
      const i = MASSSTAEBE.indexOf(sicht.mst) + Math.sign(weg);
      weg = 0;
      if (!MASSSTAEBE[i]) return;
      // Was unter der Maus liegt, bleibt dort
      const r = blatt.getBoundingClientRect(),
        V = blattV(),
        dx = (e.clientX - r.left) / faktor() - V.w / 2,
        dy = (e.clientY - r.top) / faktor() - V.h / 2,
        d = V.mpp - MASSSTAEBE[i] / 1000 / FORMATE[w.format].pmm;
      w.m = [V.m[0] + dx * d, V.m[1] - dy * d];
      w.mst = MASSSTAEBE[i];
      neu();
    },
    { passive: false }
  );
  new ResizeObserver(() => offen() && grundkarte && bewegt()).observe($('uk-rahmen'));
}
