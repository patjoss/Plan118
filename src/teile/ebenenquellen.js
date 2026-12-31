/* ---------- Mehrere Quellen unter einem Schalter, je für eine Gemeinde oder das ganze Gebiet ----------
   Eine weitere Quelle ist eine eigene Ebene mit «zu»: id der Ebene, zu deren Schalter sie gehört.
   gilt: Name der Gemeinde, grenze: ihre Fläche in LV95. Ohne «gilt» zeigt die Quelle das ganze Gebiet. */
import { el, melde } from '#werkzeug';
import { ebNeu } from './ebenen/bild.js';
import { ebKnopf } from './ebenen/dialog.js';
import { EB_VORLAGEN, ebenen, ebenenSpeichern } from './ebenen/grund.js';

export const ebKoepfe = () => ebenen.filter(e => !e.zu || !ebenen.some(o => o.id === e.zu)),
  ebQuellen = k => [k, ...ebenen.filter(e => e.zu === k.id && e !== k)];
export const ebGilt = e => e.gilt || 'Ganzes Gebiet';
// Entfernt eine Quelle. War es die erste, übernimmt die nächste Schalter und id, damit eingeschaltete Karten eingeschaltet bleiben.
export function ebOhne(l, id) {
  const e = l.find(o => o.id === id),
    rest = l.filter(o => o.id !== id),
    neu = !e?.zu && rest.find(o => o.zu === id);
  if (!neu) return rest;
  return rest.map(o => {
    if (o !== neu) return o;
    const n = { ...o, id, name: e.name, dateiId: o.dateiId || o.id };
    delete n.zu;
    return n;
  });
}
// Grenze einer Gemeinde aus swissBOUNDARIES3D. Der Ort steht als «8953 Dietikon» in den Einstellungen.
async function ebGemeinde(ort) {
  const api = 'https://api3.geo.admin.ch/rest/services/',
    hol = async u => {
      const r = await fetch(api + u);
      if (!r.ok) throw new Error('Die Gemeindegrenze ist gerade nicht abrufbar.');
      return r.json();
    };
  const s = await hol(
      'api/SearchServer?' +
        new URLSearchParams({
          searchText: ort.slice(0, 4),
          type: 'locations',
          origins: 'zipcode',
          limit: 1,
          sr: '2056'
        })
    ),
    b = (s.results[0]?.attrs.geom_st_box2d || '').match(/[\d.]+/g)?.map(Number);
  if (!b) throw new Error(`«${ort}» wurde nicht gefunden.`);
  const m = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2],
    q = await hol(
      'api/MapServer/identify?' +
        new URLSearchParams({
          geometryType: 'esriGeometryPoint',
          geometry: m.join(','),
          imageDisplay: '600,400,96',
          mapExtent: b.slice(0, 4).join(','),
          tolerance: '0',
          sr: '2056',
          lang: 'de',
          geometryFormat: 'geojson',
          timeInstant: String(new Date().getFullYear()),
          layers: 'all:ch.swisstopo.swissboundaries3d-gemeinde-flaeche.fill'
        })
    );
  const f = q.results[0];
  if (!f?.geometry) throw new Error(`Zu «${ort}» wurde keine Gemeinde gefunden.`);
  return {
    gilt: f.properties.gemname,
    grenze: (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates).map(p =>
      p.map(r => r.map(c => c.slice(0, 2).map(Math.round)))
    )
  };
}
/* Eine Quelle kann für mehrere Ortschaften gelten: giltOrte nennt sie, «gilt» und «grenze» fassen ihre Gemeinden zusammen.
   Ältere Quellen kennen nur eine Gemeinde und kein giltOrte. */
const geholt = new Map(); // Ort → Gemeinde und Grenze, solange das Programm läuft
export function ebGiltWahl(e, orte) {
  let an = e.giltOrte;
  if (!an && e.gilt) {
    an = orte.filter(o => o.slice(5) === e.gilt).slice(0, 1);
    if (!an.length) an = ['Gemeinde ' + e.gilt];
    geholt.set(an[0], { gilt: e.gilt, grenze: e.grenze });
  }
  return [...new Set([...orte, ...(an || [])])].map(o => [o, !!an?.includes(o)]);
}
export async function ebGemeinden(orte) {
  const gemeinden = new Map();
  for (const o of orte) {
    if (!geholt.has(o)) geholt.set(o, await ebGemeinde(o));
    const g = geholt.get(o);
    gemeinden.set(g.gilt, g.grenze); // zwei Ortschaften derselben Gemeinde zählen einmal
  }
  return { giltOrte: [...orte], gilt: [...gemeinden.keys()].join(', '), grenze: [...gemeinden.values()].flat() };
}
// Alles ausserhalb der Gemeinde wegnehmen, mit 25 m Rand für Leitungen entlang der Grenze
export function ebZuschneiden(x, grenze, P, m) {
  const c = el('canvas', { width: x.canvas.width, height: x.canvas.height }),
    y = c.getContext('2d');
  y.lineWidth = 50 * m;
  y.lineJoin = 'round';
  y.beginPath();
  for (const p of grenze)
    for (const r of p) {
      r.forEach((q, i) => (i ? y.lineTo(...P(q)) : y.moveTo(...P(q))));
      y.closePath();
    }
  y.fill('evenodd');
  y.stroke();
  x.save();
  x.globalAlpha = 1;
  x.globalCompositeOperation = 'destination-in';
  x.drawImage(c, 0, 0);
  x.restore();
}

/* ---------- Öffentliche Karten von Bund und Kanton ----------
   Jede lässt sich in den Einstellungen ein- und ausschalten. Ausgeschaltet verschwindet sie aus der Auswahl auf allen Karten,
   behält aber Anpassungen und die Auswahl in den Plänen, falls sie wieder eingeschaltet wird (Merkmal aus). */
const ebVorlage = e => EB_VORLAGEN.some(v => v.id === e.id);
export const ebEigene = () => ebKoepfe().filter(e => !ebVorlage(e) || ebQuellen(e).length > 1);
const ebAn = id => ebenen.some(e => e.id === id && !e.aus);
async function ebSchalten(id, an) {
  await ebenenSpeichern(l => {
    const e = l.find(e => e.id === id);
    if (!e) return an ? [...l, structuredClone(EB_VORLAGEN.find(v => v.id === id))] : l;
    if (an) delete e.aus;
    else e.aus = true;
  });
  ebNeu();
}
// aendern(e) öffnet die Angaben einer eingeschalteten Karte
export function ebOeffentlich(aendern) {
  const zeile = v => {
    const knopf =
        aendern &&
        v.art !== 'av' &&
        ebKnopf('Ändern', () => aendern(ebenen.find(e => e.id === v.id)), {
          ariaLabel: v.name + ' ändern',
          hidden: !ebAn(v.id)
        }),
      s = el('input', {
        type: 'checkbox',
        checked: ebAn(v.id),
        async onchange() {
          s.disabled = true;
          try {
            await ebSchalten(v.id, s.checked);
          } catch (e) {
            s.checked = ebAn(v.id);
            melde(e.message, true);
          }
          s.disabled = false;
          if (knopf) knopf.hidden = !ebAn(v.id);
        }
      });
    s.setAttribute('role', 'switch');
    return el(
      'div',
      { className: 'eb-schalter' },
      el('label', {}, s, el('span', {}, v.name, el('small', {}, v.quelle))),
      knopf
    );
  };
  return [
    ['Karten des Bundes', v => !v.kanton],
    ['Karten des Kantons Zürich', v => v.kanton]
  ].map(([t, f]) => el('section', { className: 'eb-gruppe' }, el('h3', {}, t), ...EB_VORLAGEN.filter(f).map(zeile)));
}
