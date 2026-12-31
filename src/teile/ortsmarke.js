/* Wo ein Konzept oder eine Karte auf der Karte der Online-Seite steht, mit welchem Zeichen und was dort hervorgehoben ist
   marke = {art: '' (von selbst) | 'eigen' | 'keine', e, n, z, f, x, mehr}
   z ist ein Schlüssel aus MARKEN, leer heisst das übliche Zeichen. f ist ein Schlüssel aus FARBEN, leer heisst die Farbe der Organisation.
   x = {was: 'gewaesser' | 'strasse' | 'objekt', name, nr, l} mit Linien in LV95, bei Objekten je Gebäude {id, name, flaechen}.
   mehr = weitere davon. Versionen bis 0.32 kennen nur x und lassen mehr stehen. */
import { el, lauf, melde } from '../gemeinsam/dom.js';
import { adresssuche } from './adresssuche.js';
import { GEWAESSER, gewaesserAn, strasseAn } from './gewaesser.js';
import { BASIS } from './grundkarten.js';
import { kachelAdresse, nachLv95 } from './kartenblatt.js';
import { gebaeudeAn } from './vermessung.js';

// Pfade in einem Feld von 24 auf 24
export const MARKEN = {
  punkt: { name: 'Einfacher Punkt', d: '' },
  dok: { name: 'Dokument', d: 'M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5' },
  karte: { name: 'Karte', d: 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14' },
  treff: {
    name: 'Notfalltreffpunkt',
    d: 'M12 10a2 2 0 100 4 2 2 0 000-4M3 3l5 5M8 4v4H4M21 3l-5 5M16 4v4h4M3 21l5-5M8 20v-4H4M21 21l-5-5M16 20v-4h4'
  },
  sammel: {
    name: 'Sammelplatz',
    d: 'M12 4a3 3 0 100 6 3 3 0 000-6M6.5 21v-3a5.5 5.5 0 0111 0v3M4.5 8a2 2 0 100 4M2 18a3.5 3.5 0 012.5-3.300M19.5 8a2 2 0 110 4M22 18a3.5 3.5 0 00-2.5-3.3'
  },
  kp: {
    name: 'Kommandoposten',
    d: 'M5 22V3M5 4h15v10H5M9 11V7M9 9.500l3-2.500M9.5 9l2.5 2M15 11V7h1.500a1.2 1.2 0 010 2.500H15'
  },
  info: { name: 'Information', d: 'M12 3a9 9 0 100 18 9 9 0 000-18M12 11v6M12 7.500v.1' },
  achtung: { name: 'Achtung', d: 'M12 4L2.5 20h19zM12 10v5M12 17.5v.5' },
  sanitaet: { name: 'Sanität', d: 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z' },
  spital: {
    name: 'Spital oder Heim',
    d: 'M3 5v14M3 15h18v4M21 15v-2a4 4 0 00-4-4h-6v6M7 9a1.5 1.5 0 100 3 1.5 1.5 0 000-3'
  },
  heli: { name: 'Helilandeplatz', d: 'M7 4v16M17 4v16M7 12h10' },
  feuer: {
    name: 'Feuer',
    d: 'M12 2.500c1 4.5 6 6.5 6 12a6 6 0 01-12 0c0-2.5 1.2-4 2.5-5 .3 2 1 2.8 2 3C10 8.5 10.5 5.5 12 2.500z'
  },
  wald: { name: 'Wald', d: 'M12 3l5 7h-3l4 6H6l4-6H7zM12 16v5' },
  wasser: { name: 'Gewässer', d: 'M3 9c3-3 6 3 9 0s6 3 9 0M3 15c3-3 6 3 9 0s6 3 9 0' },
  hochwasser: {
    name: 'Hochwasser',
    d: 'M4 10l8-7 8 7M6.5 9v4M17.5 9v4M3 17c3-2.5 6 2.5 9 0s6 2.5 9 0M3 21c3-2.5 6 2.5 9 0s6 2.5 9 0'
  },
  tropfen: { name: 'Wasserbezug', d: 'M12 3c4 5 6 8 6 11a6 6 0 01-12 0c0-3 2-6 6-11z' },
  schiff: { name: 'Schiff', d: 'M11 3v10H5zM14 6l4 7h-4M3 16h18l-3 5H6z' },
  bruecke: { name: 'Brücke', d: 'M2 9h20M4 9v11M20 9v11M4 18a8 6 0 0116 0' },
  tunnel: { name: 'Tunnel oder Unterführung', d: 'M2 20h20M4 20v-7a8 8 0 0116 0v7M9 20v-6a3 3 0 016 0v6' },
  weg: { name: 'Strasse oder Weg', d: 'M8 3L4 21M16 3l4 18M12 4v3M12 10.5v3M12 17v3' },
  parken: { name: 'Parkplatz', d: 'M8 21V4h5a5 5 0 010 10H8' },
  bahn: {
    name: 'Bahn',
    d: 'M7 3h10a2 2 0 012 2v10a2 2 0 01-2 2H7a2 2 0 01-2-2V5a2 2 0 012-2zM5 10.500h14M8.5 21l2-4M15.5 21l-2-4M9 13.800v.1M15 13.800v.1'
  },
  haus: { name: 'Gebäude', d: 'M4 11l8-7 8 7M6 10v10h12V10M10 20v-6h4v6' },
  schule: { name: 'Schule', d: 'M2 9l10-5 10 5-10 5zM6 11.500V16c3 3 9 3 12 0v-4.500M22 9v6' },
  industrie: { name: 'Industrie', d: 'M3 20V9l6 4V9l6 4V4h6v16zM7 16.500v.1M12 16.500v.1M17 16.500v.1' },
  strom: { name: 'Elektrizität', d: 'M13 2L5 13h6l-1 9 8-12h-6z' },
  chemie: { name: 'Gefährliche Stoffe', d: 'M8.5 3h7M10 3v6l-5 9a2 2 0 001.8 3h10.400a2 2 0 001.8-3l-5-9V3M7.5 15h9' },
  berg: { name: 'Berg', d: 'M2 20L9 6l4 7 3-4 6 11z' },
  zelt: { name: 'Zeltplatz', d: 'M12 4L3 20h18zM12 11l-4 9M12 11l4 9' },
  fest: { name: 'Anlass', d: 'M6 21V4M6 5h12l-3 4 3 4H6' }
};
// auf: Farbe des Zeichens darauf
const FARBEN = {
  rot: { name: 'Rot', farbe: '#c8102e', auf: '#ffffff' },
  orange: { name: 'Orange', farbe: '#e8710a', auf: '#16181d' },
  gelb: { name: 'Gelb', farbe: '#ffd21f', auf: '#16181d' },
  gruen: { name: 'Grün', farbe: '#1a7f37', auf: '#ffffff' },
  blau: { name: 'Blau', farbe: '#1766c2', auf: '#ffffff' },
  violett: { name: 'Violett', farbe: '#7b3fa0', auf: '#ffffff' },
  braun: { name: 'Braun', farbe: '#7a4a21', auf: '#ffffff' },
  schwarz: { name: 'Schwarz', farbe: '#16181d', auf: '#ffffff' }
};
const WAS = {
  '': { name: 'Punkt', hilfe: 'Klick auf die Karte setzt den Punkt.' },
  gewaesser: {
    name: 'Gewässer',
    hilfe: 'Klick auf einen Bach oder Fluss hebt ihn hervor, ein zweiter Klick nimmt ihn wieder weg.',
    nichts: 'kein Bach oder Fluss'
  },
  strasse: {
    name: 'Strasse',
    hilfe: 'Klick auf eine Strasse hebt sie in ihrer ganzen Länge hervor, ein zweiter Klick nimmt sie wieder weg.',
    nichts: 'keine Strasse'
  },
  objekt: {
    name: 'Objekt',
    hilfe: 'Klick auf ein Gebäude hebt es hervor, ein zweiter Klick nimmt es wieder weg.',
    nichts: 'kein Gebäude. Umrisse gibt es vorerst nur für den Kanton Zürich'
  }
};
const wgs = p => proj4('EPSG:2056', 'EPSG:4326', p),
  kurz = p => wgs(p).map(v => Math.round(v * 1e6) / 1e6),
  // Linien, und Flächen mit Rand und Löchern
  formVon = x =>
    x.was === 'objekt'
      ? { type: 'MultiPolygon', coordinates: x.l.flatMap(g => g.flaechen.map(f => f.map(r => r.map(kurz)))) }
      : { type: 'MultiLineString', coordinates: x.l.map(l => l.map(kurz)) },
  farbeVon = (m, x) => FARBEN[m?.f]?.farbe || (x?.was === 'gewaesser' ? GEWAESSER : ''),
  // Alles Hervorgehobene einzeln, auch jedes Gebäude für sich
  stuecke = m =>
    [m?.x, ...(m?.mehr || [])]
      .filter(Boolean)
      .flatMap(x => (x.was === 'objekt' ? x.l.map(g => ({ was: x.was, name: g.name, l: [g] })) : [x])),
  nameVon = x => x.name || WAS[x.was].name,
  gleich = (a, b) =>
    a.was === b.was &&
    (a.was === 'objekt'
      ? a.l[0].id === b.l[0].id
      : a.nr && b.nr
        ? a.nr === b.nr
        : JSON.stringify(a.l) === JSON.stringify(b.l));

// Fürs Online-Paket: üblich ist die Stelle in LV95, die ohne eigene Angabe gilt
export function markeOnline(marke, ueblich, zeichen) {
  const eigen = marke?.art === 'eigen' && marke.e,
    m = eigen ? [marke.e, marke.n] : ueblich,
    f = FARBEN[marke?.f],
    form = eigen ? stuecke(marke).map(x => ({ farbe: farbeVon(marke, x), g: formVon(x) })) : [];
  return {
    pos: marke?.art === 'keine' || !m ? null : wgs(m),
    zeichen: (MARKEN[marke?.z] || MARKEN[zeichen]).d,
    ...(f ? { farbe: f.farbe, auf: f.auf } : {}),
    ...(form.length ? { form } : {})
  };
}

function bild(d, f) {
  const s = el('span', { className: 'marke-bild' });
  // d kommt nur aus MARKEN
  s.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  s.classList.toggle('leer', !d);
  if (FARBEN[f]) {
    s.style.background = FARBEN[f].farbe;
    s.style.color = FARBEN[f].auf;
  }
  return s;
}

// Karte im Fenster: Klick setzt die Stelle oder hebt hervor, was dort liegt. Liefert die geänderte Marke oder null.
function ortWaehlen(m, start) {
  return new Promise(r => {
    let stelle = m.e ? [m.e, m.n] : null,
      l = stuecke(m),
      was = l[0]?.was || '',
      abbruch = null,
      zeiger = null,
      karte = null,
      wert = null;
    const box = el('div', { className: 'marke-karte' }),
      feld = el('input', { type: 'search', placeholder: 'Adresse oder Ort suchen', ariaLabel: 'Adresse suchen' }),
      treffer = el('div', { className: 'marke-treffer', hidden: true }),
      text = el('p', { className: 'klein', role: 'status' }),
      liste = el('ul', { className: 'marke-liste', ariaLabel: 'Hervorgehoben' }),
      arten = Object.entries(WAS).map(([k, w]) =>
        el('button', { type: 'button', value: k, onclick: lauf(() => wechseln(k)) }, w.name)
      ),
      ja = el('button', { type: 'button', className: 'haupt' }, 'Übernehmen'),
      d = el(
        'dialog',
        { className: 'marke-fenster' },
        el('h2', {}, 'Stelle auf der Karte wählen'),
        el('div', { className: 'marke-arten', role: 'group', ariaLabel: 'Was markieren?' }, ...arten),
        el('div', { className: 'marke-suche' }, feld, treffer),
        box,
        liste,
        text,
        el(
          'div',
          { className: 'marke-knoepfe' },
          el('button', { type: 'button', onclick: () => d.close() }, 'Abbrechen'),
          ja
        )
      );
    ja.onclick = () => {
      const { x: _x, mehr: _m, ...rest } = m,
        [x, ...mehr] = l;
      wert = {
        ...rest,
        art: 'eigen',
        e: Math.round(stelle[0]),
        n: Math.round(stelle[1]),
        ...(x ? { x } : {}),
        ...(mehr.length ? { mehr } : {})
      };
      d.close();
    };
    d.onclose = () => {
      abbruch?.abort();
      karte?.remove();
      d.remove();
      r(wert);
    };
    function zeigen(t) {
      for (const b of arten) b.ariaPressed = String(b.value === was);
      ja.disabled = !stelle;
      text.textContent = t || WAS[was].hilfe;
      liste.replaceChildren(
        ...l.map(x =>
          el(
            'li',
            {},
            nameVon(x),
            el(
              'button',
              {
                type: 'button',
                title: 'Nicht mehr hervorheben',
                ariaLabel: `${nameVon(x)} nicht mehr hervorheben`,
                onclick() {
                  abbruch?.abort();
                  l = l.filter(y => y !== x);
                  zeigen();
                }
              },
              '×'
            )
          )
        )
      );
      karte?.getSource('mal')?.setData({
        type: 'FeatureCollection',
        features: l.map(x => ({
          type: 'Feature',
          properties: { farbe: farbeVon(m, x) || '#c8102e' },
          geometry: formVon(x)
        }))
      });
    }
    function setzen(p) {
      stelle = p;
      zeiger ??= new maplibregl.Marker({ color: farbeVon(m) || '#c8102e' }).setLngLat(wgs(p)).addTo(karte);
      zeiger.setLngLat(wgs(p));
    }
    // Jeder Klick nimmt etwas dazu. Was schon hervorgehoben ist, nimmt er weg, ausser nach der Adresssuche (nurDazu).
    async function suchen(p, nurDazu) {
      abbruch?.abort();
      abbruch = null;
      if (!was) return zeigen();
      const a = (abbruch = new AbortController()),
        meter = Math.max(5, (12 * 156543 * Math.cos((wgs(p)[1] * Math.PI) / 180)) / 2 ** (karte.getZoom() + 1));
      text.textContent = 'Wird gesucht …';
      ja.disabled = true;
      const art = was;
      let neu;
      try {
        if (art === 'objekt') {
          const g = (await gebaeudeAn(p))[0];
          neu = g && { was: art, name: g.name, l: [g] };
        } else {
          const g = await (art === 'strasse' ? strasseAn : gewaesserAn)(p, meter, a.signal);
          neu = g && { was: art, name: g.name, ...(g.nr ? { nr: g.nr } : {}), l: g.linien };
        }
      } catch (e) {
        if (a.signal.aborted) return;
        zeigen();
        throw e;
      }
      if (a.signal.aborted) return;
      if (!neu) return zeigen(`Hier ist ${WAS[art].nichts}.`);
      const rest = l.filter(x => !gleich(x, neu));
      // Das Zeichen steht beim ersten, «Punkt» versetzt es
      if (!l.length) setzen(p);
      if (rest.length === l.length) l = [...l, neu];
      else if (!nurDazu) l = rest;
      zeigen();
    }
    function wechseln(k) {
      if (k === was) return;
      abbruch?.abort();
      was = k;
      zeigen();
      return stelle && !l.length && suchen(stelle, true);
    }
    const klick = p => {
      if (!was) setzen(p);
      return suchen(p);
    };
    document.body.append(d);
    d.showModal();
    karte = new maplibregl.Map({
      container: box,
      style: BASIS.basemap.style,
      center: wgs(stelle || start),
      zoom: 14,
      maxZoom: 19,
      dragRotate: false,
      pitchWithRotate: false,
      transformRequest: kachelAdresse,
      attributionControl: false
    });
    karte.touchZoomRotate.disableRotation();
    karte.addControl(new maplibregl.NavigationControl({ showCompass: false }));
    karte.addControl(new maplibregl.AttributionControl({ compact: false, customAttribution: BASIS.basemap.quelle }));
    let gemeldet = false;
    karte.on('error', e => {
      console.warn(e.error);
      if (gemeldet) return;
      gemeldet = true;
      melde('Die Karte konnte nicht vollständig geladen werden. Internetverbindung prüfen.', true);
    });
    karte.on('style.load', () => {
      karte.addSource('mal', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      karte.addLayer({
        id: 'mal-f',
        type: 'fill',
        source: 'mal',
        filter: ['==', ['geometry-type'], 'Polygon'],
        paint: { 'fill-color': ['get', 'farbe'], 'fill-opacity': 0.35 }
      });
      karte.addLayer({
        id: 'mal-l',
        type: 'line',
        source: 'mal',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': ['get', 'farbe'], 'line-width': 5, 'line-opacity': 0.75 }
      });
      zeigen();
    });
    karte.on(
      'click',
      lauf(e => klick(nachLv95([e.lngLat.lng, e.lngLat.lat])))
    );
    if (stelle) setzen(stelle);
    zeigen();
    adresssuche(
      lauf(p => {
        karte.jumpTo({ center: wgs(p), zoom: 17 });
        if (!was) setzen(p);
        return suchen(p, true);
      }),
      { feld, box: treffer }
    );
  });
}

// Felder für die Angaben. geaendert(marke) speichert und zeichnet die Felder neu.
export function markeFelder({ marke, von, start, zeichen, geaendert }) {
  const m = marke || {},
    art = m.art || '',
    waehlen = async () => {
      const neu = await ortWaehlen(m, start());
      if (neu) geaendert(neu);
      return !!neu;
    },
    wo = el(
      'select',
      {
        onchange: lauf(async () => {
          if (wo.value !== 'eigen' || m.e) return geaendert({ ...m, art: wo.value });
          if (!(await waehlen())) wo.value = art;
        })
      },
      ...[
        ['', von],
        ['eigen', 'An eigener Stelle'],
        ['keine', 'Nicht markieren']
      ].map(([v, t]) => el('option', { value: v, selected: v === art }, t))
    ),
    eigene = getComputedStyle(document.documentElement).getPropertyValue('--farbe').trim().toLowerCase() || '#c8102e',
    jetzt = MARKEN[m.z] ? m.z : zeichen,
    piktogramme = el(
      'details',
      { className: 'marke-wahl' },
      el('summary', {}, bild(MARKEN[jetzt].d, m.f), el('span', {}, el('small', {}, 'Piktogramm'), MARKEN[jetzt].name)),
      el(
        'div',
        { className: 'marke-raster' },
        ...Object.entries(MARKEN).map(([v, x]) =>
          el(
            'button',
            {
              type: 'button',
              title: x.name,
              ariaLabel: x.name,
              ariaPressed: String(v === jetzt),
              onclick: () => geaendert({ ...m, z: v === zeichen ? '' : v })
            },
            bild(x.d, m.f)
          )
        )
      )
    ),
    farben = el(
      'div',
      { className: 'marke-farben', role: 'group', ariaLabel: 'Farbe' },
      ...[['', { name: 'Farbe der Organisation' }], ...Object.entries(FARBEN)]
        .filter(([v, f]) => v === m.f || f.farbe !== eigene)
        .map(([v, f]) => {
          const b = el('button', {
            type: 'button',
            title: f.name,
            ariaLabel: f.name,
            ariaPressed: String(v === (FARBEN[m.f] ? m.f : '')),
            onclick: () => geaendert({ ...m, f: v })
          });
          if (f.farbe) b.style.background = f.farbe;
          return b;
        })
    );
  return [
    el('label', {}, 'Auf der Online-Karte', wo),
    art !== 'keine' && el('div', { className: 'marke-aussehen' }, piktogramme, farben),
    art === 'eigen' &&
      el(
        'div',
        { className: 'marke-stelle' },
        m.x && el('span', {}, `Markiert: ${stuecke(m).map(nameVon).join(', ')}`),
        el('button', { type: 'button', onclick: lauf(waehlen) }, 'Stelle oder Markierung ändern')
      )
  ].filter(Boolean);
}
