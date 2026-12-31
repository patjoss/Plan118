/* ---------- Eine Ebene hinzufügen oder ändern ----------
   Zwei Schritte: zuerst die Quelle (Adresse oder Datei, die Art erkennt das Programm selbst), danach wählen, was auf die Karte soll.
   Daten und Vorschau kommen von allein. Selten Gebrauchtes steht zugeklappt unter «Darstellung» und «Weiteres». */
import { offenHinweis } from '../anmeldung.js';
import { el, melde } from '#werkzeug';
import { ebAuswahl } from './auswahl.js';
import { ebNeu } from './bild.js';
import { ebAblage, ebDateiLesen, ebGeo, ebGeoLesen, ebGeoMalen } from './dateien.js';
import { ebD, ebKnopf } from './dialog.js';
import { ebUrl, ebWms, ebWmts } from './dienste.js';
import { ebErkennen, ebKachelUrl, ebUebernehmen } from './faehigkeiten.js';
import { grundfarbe, hatNorm, normfarbenSetzen } from './normfarben.js';
import { ebFaerben, ebFelder, ebStilRaten, ebWerte } from './farben.js';
import { EB } from './anschluss.js';
import { EB_ARTEN, ebDatei, ebenen, ebenenSpeichern } from './grund.js';
import { ebFortschritt } from './hintergrund.js';
import { ebWfsHolen, ebWfsPar } from './wfs.js';
import { ebGemeinden, ebGiltWahl, ebZuschneiden } from '../ebenenquellen.js';
import { geteilt } from '../zustand.js';

const kurz = n => n.replace(/^[\w-]+:(?=\S)/, ''); // «sew:Haltung» heisst für Menschen «Haltung»

export function ebBearbeiten(alt, zurueck, neu) {
  const e = structuredClone(alt);
  let fund = null, // Ebenen des Dienstes, sobald verbunden
    text = null, // neue Daten, noch nicht gespeichert
    obj = null, // gelesene Objekte
    tabellen = null, // Ebenen einer gewählten Datei
    verbunden = !neu,
    anmeldung = !!e.user,
    nameVorschlag = '',
    liste = null,
    holtGerade = null, // { fuer, abbruch, fertig }
    nebenbei = false, // gespeichert, die Daten kommen im Hintergrund
    speichert = false,
    veraltet = false, // andere Ebenen gewählt, Daten dazu noch nicht geholt
    nr = 0,
    uhr = 0;
  const auf = { darstellung: false, weiteres: false };
  // Wozu die vorhandenen Daten gehören. Bleibt die Auswahl gleich, wird nichts neu geholt.
  const quelle = () => JSON.stringify([e.url, e.layer]);
  let datenZu = e.art === 'wfs' && e.datei ? quelle() : null;
  const daten = () => e.art === 'geojson' || e.art === 'wfs',
    f = el('form', { autocomplete: 'off', className: 'eb-form' }),
    st = el('p', { className: 'klein', role: 'status' }),
    probe = el('div'),
    sag = (t, rot) => {
      if (nebenbei) return ebFortschritt(e.id, `${e.name}: ${kurz(t)}`);
      st.textContent = t;
      st.className = rot ? 'klein eb-fehler' : 'klein';
    },
    tun = g => async v => {
      try {
        await g(v);
      } catch (x) {
        if (x.name !== 'AbortError') {
          console.warn(x);
          sag(x.message, true);
        }
      }
    };

  /* ---------- Quelle ---------- */
  const verbinden = tun(async () => {
    sag('Wird verbunden …');
    try {
      const art = e.art,
        l = await ebErkennen(e);
      if (art !== e.art || !verbunden) {
        for (const k of ['wmts', 'legende', 'datei', 'stand', 'farbfeld', 'farben', 'textfeld']) delete e[k];
        e.deckkraft = daten() ? 0.9 : 0.6;
        text = obj = tabellen = datenZu = null;
      }
      fund = l;
      liste = null;
      verbunden = true;
      e.layer = (e.layer || []).filter(n => l?.some(q => q.name === n));
      if (l?.length === 1) e.layer = [l[0].name];
      sag(l ? offenHinweis(e).trim() : '');
      male();
      if (!l || e.layer.length) gewaehlt(e.layer);
    } catch (x) {
      if (x.anmeldung) {
        anmeldung = true;
        male();
        f.querySelector('[name=benutzer]')?.focus();
        if (!e.user) return sag('Dieser Dienst verlangt eine Anmeldung. Bitte Benutzer und Passwort eintragen.');
      }
      throw x;
    }
  });
  const neuText = (t, stand) => {
    text = t;
    obj = ebGeoLesen(t);
    e.stand = stand || ebHeute();
    veraltet = false;
    ebStilRaten(e, obj);
    male();
    sag(`${obj.length} Objekte gelesen.`);
  };
  const abbrechen = () => {
    holtGerade?.abbruch.abort();
    holtGerade = null;
  };
  // Holt, was jetzt gewählt ist. Ändert sich die Wahl unterwegs, gilt die neue.
  async function holen() {
    for (;;) {
      const fuer = quelle();
      if (holtGerade?.fuer !== fuer) {
        abbrechen();
        const abbruch = new AbortController();
        const h = { fuer, abbruch };
        h.fertig = ebWfsHolen({ ...e, layer: [...e.layer] }, sag, abbruch.signal)
          .then(t => {
            if (holtGerade !== h) return;
            delete e.datei; // Daten aus dem Dienst ersetzen eine von Hand geladene Datei
            datenZu = fuer;
            neuText(t);
          })
          .finally(() => {
            if (holtGerade === h) holtGerade = null;
          });
        holtGerade = h;
      }
      try {
        await holtGerade.fertig;
      } catch (x) {
        if (fuer === quelle()) throw x;
      }
      if (fuer === quelle()) return;
    }
  }
  // Nach jeder Wahl: Name vorschlagen, Daten holen, Vorschau zeigen
  function gewaehlt(namen) {
    e.layer = namen;
    if (fund) ebUebernehmen(e, fund);
    const titel = (fund || []).filter(q => namen.includes(q.name)).map(q => kurz(q.titel));
    if (!e.zu && (!e.name || e.name === nameVorschlag)) {
      e.name = nameVorschlag = (titel.length > 1 && fund.dienst?.length > 5 ? fund.dienst : titel.join(', ')).slice(
        0,
        60
      );
      const feld = f.querySelector('[name=name]');
      if (feld) feld.value = e.name;
    }
    if (e.art === 'wfs') {
      veraltet = quelle() !== datenZu;
      if (!veraltet) abbrechen();
    }
    clearTimeout(uhr);
    nr++;
    if (!namen.length && !ebKachelUrl(e) && e.art !== 'geojson') {
      probe.replaceChildren();
      return sag('');
    }
    uhr = setTimeout(tun(vorschau), e.art === 'wfs' ? 700 : 150);
  }
  async function dateiLesen(datei, ersetzt) {
    sag('Datei wird gelesen …');
    const t = await ebDateiLesen(datei),
      a = ebAblage(t);
    if (ersetzt) {
      e.art = 'geojson';
      e.url = '';
      e.layer = [];
      e.deckkraft = 0.9;
      e.name ||= datei.name.replace(/\.[^.]*$/, '');
      fund = null;
      verbunden = true;
    }
    tabellen = t;
    liste = null;
    e.datei = datei.name;
    t.stand = ebHeute(new Date(datei.lastModified));
    neuText(a, t.stand);
    const gelesen = `${obj.length} Objekte gelesen.`;
    await vorschau();
    if (t.fremd) sag(`${gelesen} Nicht gelesen, bitte in LV95 exportieren: ${t.fremd.join(', ')}.`, true);
  }
  const waehle = ersetzt => {
    const i = el('input', { type: 'file', accept: '.gpkg,.geojson,.json,.gml,.xml' });
    i.onchange = tun(async () => i.files[0] && dateiLesen(i.files[0], ersetzt));
    i.click();
  };

  /* ---------- Vorschau ---------- */
  function ausschnitt() {
    const g = EB.gebiet(),
      um = ([x, y], b, h) => [x - b, y - h, x + b, y + h],
      flach = ([a, b, c, d]) => um([(a + c) / 2, (b + d) / 2], (c - a) / 2, (c - a) * 0.22),
      r = flach(EB.probe?.() || um(g ? [(g[0] + g[2]) / 2, (g[1] + g[3]) / 2] : [2600600, 1200000], 800, 0));
    // Liegt dort nichts, zeigt die Vorschau eine Stelle mit Daten
    if (!obj?.length || obj.some(o => o.b[0] <= r[2] && o.b[2] >= r[0] && o.b[1] <= r[3] && o.b[3] >= r[1])) return r;
    const o = obj[obj.length >> 1].b;
    return um([(o[0] + o[2]) / 2, (o[1] + o[3]) / 2], 400, 176);
  }
  async function vorschau() {
    if (e.art === 'wfs' && veraltet) {
      const lauf = nr;
      await holen();
      if (lauf !== nr) return; // inzwischen anders gewählt
    }
    const lauf = ++nr,
      id = e.id,
      alteGeo = ebGeo.get(id);
    ebFertig(e, veraltet ? null : text);
    if (!daten()) sag('Vorschau wird geladen …');
    let c;
    try {
      if (daten()) {
        if (obj) ebGeo.set(id, obj);
        else ebGeo.delete(id);
      }
      const g = ausschnitt(),
        m = 640 / (g[2] - g[0]),
        P = ([a, b]) => [(a - g[0]) * m, (g[3] - b) * m];
      c = el('canvas', { className: 'eb-probe', width: 640, height: Math.round((g[3] - g[1]) * m) });
      const x = c.getContext('2d');
      if (daten()) await ebGeoMalen(e, x, g, P, 1);
      else await (e.art === 'wms' ? ebWms : ebWmts)(e, x, g, m, P);
      if (e.grenze) ebZuschneiden(x, e.grenze, P, m);
      if (e.art === 'geojson' && !obj) {
        obj = ebGeo.get(id);
        if (neu) ebStilRaten(e, obj);
        if (lauf === nr) male();
      }
    } finally {
      alteGeo ? ebGeo.set(id, alteGeo) : ebGeo.delete(id);
    }
    if (lauf !== nr) return;
    const x = c.getContext('2d'),
      leer = !x.getImageData(0, 0, c.width, c.height).data.some((v, i) => i % 4 === 3 && v);
    x.globalCompositeOperation = 'destination-over';
    x.fillStyle = '#fff';
    x.fillRect(0, 0, c.width, c.height);
    probe.replaceChildren(c);
    if (leer) sag('Der Dienst antwortet, zeigt in diesem Ausschnitt aber nichts.');
    else if (!daten()) sag('');
  }
  const neuMalen = () => {
    clearTimeout(uhr);
    if (!veraltet) uhr = setTimeout(tun(vorschau), 200);
  };

  /* ---------- Felder ---------- */
  const ein = (n, k, attr = {}) =>
    el(
      'label',
      {},
      n,
      el('input', {
        value: e[k] || '',
        ...attr,
        oninput(v) {
          e[k] = v.target.value;
        }
      })
    );
  const klappe = (k, titel, kurztext, ...inhalt) =>
    el(
      'details',
      {
        open: auf[k],
        ontoggle(v) {
          auf[k] = v.target.open;
        }
      },
      el('summary', {}, titel, kurztext),
      el('div', { className: 'eb-klappe' }, ...inhalt)
    );
  const quelleWaehlen = () => {
    const adresse = el('input', {
      name: 'adresse',
      value: e.url || '',
      placeholder: 'https://…',
      ariaLabel: 'Adresse des Dienstes',
      oninput(v) {
        e.url = v.target.value;
        delete e.zugang; // ein gemerkter Zugang gilt nur für seine eigene Adresse
      },
      onkeydown(v) {
        if (v.key !== 'Enter') return;
        v.preventDefault();
        verbinden();
      }
    });
    const ablage = el(
      'button',
      {
        type: 'button',
        className: 'eb-ablage',
        onclick: () => waehle(true),
        ondragover(v) {
          v.preventDefault();
          ablage.classList.add('drueber');
        },
        ondragleave: () => ablage.classList.remove('drueber'),
        ondrop: tun(async v => {
          v.preventDefault();
          ablage.classList.remove('drueber');
          if (v.dataTransfer.files[0]) await dateiLesen(v.dataTransfer.files[0], true);
        })
      },
      el('b', {}, 'Datei wählen'),
      el('small', {}, 'oder hierher ziehen: GeoPackage, GeoJSON, GML')
    );
    return [
      el('b', {}, 'Adresse einfügen'),
      el('div', { className: 'eb-adresse' }, adresse, ebKnopf('Verbinden', verbinden, { className: 'haupt' })),
      el('p', { className: 'klein' }, 'WMS, WMTS, WFS, Kacheln oder GeoJSON. Die Art erkennt Plan118 selbst.'),
      ...(geteilt.ebDienste.length && !e.url
        ? [
            el(
              'div',
              { className: 'zeile' },
              el('span', { className: 'klein' }, 'Gleicher Zugang wie Hydranten:'),
              ...geteilt.ebDienste.map(q =>
                ebKnopf(q.name || 'WFS', () => {
                  Object.assign(
                    e,
                    q.nurGeraet
                      ? { url: q.url, user: '', pass: '', zugang: q.id }
                      : { url: q.url, user: q.user || '', pass: q.pass || '', zugang: undefined }
                  );
                  verbinden();
                })
              )
            )
          ]
        : []),
      ...(anmeldung
        ? [
            el(
              'div',
              { className: 'zwei' },
              ein('Benutzer', 'user', { name: 'benutzer' }),
              ein('Passwort', 'pass', {
                type: 'password',
                autocomplete: 'new-password',
                onkeydown(v) {
                  if (v.key !== 'Enter') return;
                  v.preventDefault();
                  verbinden();
                }
              })
            ),
            el(
              'p',
              { className: 'klein' },
              'Der Zugang liegt im Arbeitsordner und gilt für alle, die ihn öffnen können.'
            )
          ]
        : []),
      el('div', { className: 'eb-oder' }, 'oder'),
      ablage
    ];
  };
  const quelleZeigen = () => {
    let ort = e.datei && e.art === 'geojson' ? e.datei : e.url;
    try {
      ort = new URL(e.url).hostname;
    } catch {
      // Datei oder unvollständige Adresse: so zeigen, wie sie ist
    }
    return [
      el(
        'div',
        { className: 'eb-quelle' },
        el(
          'span',
          {},
          el('b', {}, ort || 'Datei'),
          el('small', {}, [EB_ARTEN[e.art], e.stand && 'Stand ' + ebDatum(e.stand)].filter(Boolean).join(', '))
        ),
        ...(e.art === 'wfs'
          ? [
              ebKnopf(
                'Neu holen',
                tun(async () => {
                  veraltet = true;
                  await vorschau();
                })
              )
            ]
          : []),
        ebKnopf('Andere Quelle', () => {
          nr++;
          clearTimeout(uhr);
          verbunden = false;
          sag('');
          male();
        })
      )
    ];
  };
  const ebenenWahl = () => {
    if (tabellen?.length > 1)
      return (liste ||= ebAuswahl(
        tabellen.map((t, i) => ({ wert: i, text: `${t.name} (${t.features.length})`, an: true })),
        true,
        tun(async w => {
          if (!w.length) return sag('Bitte mindestens eine Ebene ankreuzen.', true);
          neuText(ebAblage(w.map(i => tabellen[i])), tabellen.stand);
          await vorschau();
        })
      ));
    if (e.art === 'geojson' || ebKachelUrl(e)) return null;
    if (fund)
      return (liste ||= ebAuswahl(
        fund.map(q => ({ wert: q.name, text: kurz(q.titel), an: e.layer.includes(q.name) })),
        e.art !== 'wmts',
        w => {
          try {
            gewaehlt(w);
          } catch (x) {
            sag(x.message, true);
          }
        }
      ));
    return el(
      'div',
      { className: 'eb-quelle' },
      el('span', {}, el('small', {}, 'Auf der Karte'), (e.layer || []).map(kurz).join(', ')),
      ebKnopf('Auswahl ändern', verbinden)
    );
  };
  const wahl = (n, k, leer, g) =>
    el(
      'label',
      {},
      n,
      el(
        'select',
        {
          onchange(v) {
            g(v.target.value);
            neuMalen();
          }
        },
        el('option', { value: '' }, leer),
        ...ebFelder(obj).map(q =>
          el(
            'option',
            { value: q, selected: e[k] === q },
            `${q} (${ebWerte(obj, q).slice(0, 3).join(', ').slice(0, 40)})`
          )
        )
      )
    );
  const regler = (n, min, max, step, wert, g) =>
    el(
      'label',
      {},
      n,
      el('input', {
        type: 'range',
        min,
        max,
        step,
        value: wert,
        oninput(v) {
          g(+v.target.value);
        }
      })
    );
  const farbe = (wert, g) =>
    el('input', {
      type: 'color',
      value: wert,
      oninput(v) {
        g(v.target.value);
        neuMalen();
      }
    });
  const darstellung = () =>
    klappe(
      'darstellung',
      'Darstellung',
      el(
        'span',
        { className: 'eb-punkte' },
        ...(daten() ? [...new Set([...Object.values(e.farben || {}), ...(e.farben ? [] : [grundfarbe(e)])])] : [])
          .slice(0, 8)
          .map(c => {
            const i = el('i');
            i.style.background = c;
            return i;
          })
      ),
      ...(daten()
        ? [
            ...(obj
              ? [
                  wahl('Einfärben nach', 'farbfeld', 'Alles in einer Farbe', v => {
                    ebFaerben(e, obj, v);
                    male();
                  })
                ]
              : []),
            el(
              'div',
              { className: 'eb-werte' },
              ...Object.entries(e.farben || {}).map(([t, c]) =>
                el(
                  'label',
                  { className: 'eb-farbe' },
                  farbe(c, n => (e.farben[t] = n)),
                  t
                )
              ),
              el(
                'label',
                { className: 'eb-farbe' },
                farbe(grundfarbe(e), n => (e.farbe = n)),
                e.farben ? 'Alles andere' : 'Farbe'
              )
            ),
            ...(hatNorm(e)
              ? [
                  ebKnopf(
                    'Farben nach Norm',
                    () => {
                      normfarbenSetzen(e);
                      male();
                      neuMalen();
                    },
                    { title: 'Wasser und Abwasser nach SIA 405, Kanäle nach ihrer Nutzungsart' }
                  )
                ]
              : []),
            ...(obj
              ? [
                  wahl('Beschriften mit', 'textfeld', 'Keine Beschriftung', v => {
                    v ? (e.textfeld = v) : delete e.textfeld;
                  })
                ]
              : []),
            regler('Strichstärke und Grösse', 0.4, 2.5, 0.1, e.groesse || 1, v => {
              e.groesse = v;
              neuMalen();
            })
          ]
        : []),
      regler('Deckkraft', 0.1, 1, 0.05, e.deckkraft ?? 0.6, v => (e.deckkraft = v))
    );
  const weiteres = () =>
    klappe(
      'weiteres',
      'Weiteres',
      '',
      ein('Quelle, steht auf der Karte', 'quelle', { placeholder: 'z. B. © Gemeinde Musterwil', maxLength: 90 }),
      ...(e.art === 'wfs'
        ? [
            el('p', { className: 'klein' }, 'Lässt der Dienst das Programm nicht zu, geht es über den Browser:'),
            el(
              'div',
              { className: 'zeile' },
              ebKnopf(
                'Über den Browser holen',
                tun(() => {
                  if (!e.layer?.length) throw new Error('Bitte zuerst ankreuzen, was auf die Karte soll.');
                  for (const n of e.layer) window.open(ebUrl(e, ebWfsPar(n)), '_blank', 'noopener');
                  sag('Speichere die Antwort und wähle sie mit «Datei laden».');
                })
              ),
              ebKnopf('Datei laden', () => waehle(false))
            )
          ]
        : [])
    );
  // orte: angekreuzte Ortschaften, leer heisst ganzes Gebiet
  async function giltSetzen(orte) {
    try {
      if (!orte.length) {
        for (const k of ['gilt', 'grenze', 'giltOrte']) delete e[k];
        return sag('Zeigt das ganze Gebiet.');
      }
      sag('Gemeindegrenze wird geholt …');
      Object.assign(e, await ebGemeinden(orte));
      sag(`Zeigt nur, was hier liegt: ${e.gilt}.`);
    } finally {
      male();
    }
  }
  const giltFuer = () =>
    el(
      'fieldset',
      { className: 'eb-gilt' },
      el('legend', {}, 'Gilt für'),
      el(
        'label',
        { className: 'ck' },
        el('input', { type: 'checkbox', checked: !e.gilt, disabled: !e.gilt, onchange: tun(() => giltSetzen([])) }),
        ' Ganzes Gebiet'
      ),
      ...ebGiltWahl(e, EB.orte()).map(([ort, an]) =>
        el(
          'label',
          { className: 'ck' },
          el('input', {
            type: 'checkbox',
            checked: an,
            onchange: tun(v => {
              const l = ebGiltWahl(e, EB.orte())
                .filter(x => x[1])
                .map(x => x[0]);
              for (const c of v.target.closest('fieldset').querySelectorAll('input')) c.disabled = true;
              return giltSetzen(v.target.checked ? [...l, ort] : l.filter(x => x !== ort));
            })
          }),
          ' ' + ort
        )
      )
    );
  function male() {
    const fokus = document.activeElement,
      zeilen = liste?.querySelector('.eb-zeilen'),
      oben = zeilen?.scrollTop;
    f.replaceChildren(
      el(
        'h2',
        {},
        e.zu
          ? (neu ? 'Weitere Quelle für ' : 'Quelle von ') + `«${ebenen.find(o => o.id === e.zu)?.name || e.name}»`
          : neu
            ? 'Neue Ebene'
            : 'Ebene ändern'
      ),
      ...(verbunden
        ? [
            ...quelleZeigen(),
            ...[ebenenWahl()].filter(Boolean),
            st,
            probe,
            ...(e.zu ? [] : [ein('Name', 'name', { name: 'name', maxLength: 60 })]),
            giltFuer(),
            darstellung(),
            weiteres()
          ]
        : [...quelleWaehlen(), st]),
      el(
        'div',
        { className: 'zeile' },
        el('div', { className: 'sp' }),
        ebKnopf('Abbrechen', () => {
          nr++;
          clearTimeout(uhr);
          abbrechen();
          zurueck();
        }),
        ...(verbunden
          ? [el('button', { className: 'haupt', disabled: speichert }, speichert ? 'Wird gespeichert …' : 'Speichern')]
          : [])
      )
    );
    if (zeilen) zeilen.scrollTop = oben;
    if (f.contains(fokus)) fokus.focus({ preventScroll: true });
  }
  async function sichern() {
    if (text != null) await EB.schreibe(ebDatei(e), text);
    if (e.art === 'wfs') e.datei ||= 'WFS';
    else if (e.url) {
      delete e.datei;
      delete e.stand;
    }
    await ebenenSpeichern(l => {
      const i = l.findIndex(o => o.id === e.id);
      if (i < 0) l.push(e);
      else l[i] = e;
      return l;
    });
    ebNeu();
  }
  // Ein grosser Dienst braucht Minuten. Das Fenster geht darum gleich zu, gespeichert wird, sobald alles da ist.
  async function imHintergrund() {
    const inListe = () => ebD.open && !!ebD.querySelector(':scope > ul'),
      sagen = parent.Huelle?.melde || melde;
    nebenbei = true;
    sag('Daten werden geholt …');
    zurueck();
    try {
      await holen();
      await sichern();
      sagen(`${e.name}: ${obj.length} Objekte geholt und gespeichert.`);
      ebFortschritt(e.id);
      if (inListe()) zurueck();
    } catch (x) {
      console.warn(x);
      ebFortschritt(e.id);
      nebenbei = false;
      sagen(`${e.name} ist nicht gespeichert. ${x.message}`, true);
      if (!inListe()) return;
      // Die Angaben sind noch da und lassen sich berichtigen
      ebD.replaceChildren(f);
      sag(x.message, true);
    }
  }
  f.onsubmit = v => {
    v.preventDefault();
    tun(async () => {
      if (!verbunden || speichert) return;
      if (!e.name.trim()) throw new Error('Bitte einen Namen eintragen.');
      e.name = e.name.trim();
      ebFertig(e, veraltet ? null : text);
      clearTimeout(uhr);
      nr++;
      if (e.art === 'wfs' && (veraltet || (text == null && !e.datei))) return imHintergrund();
      speichert = true;
      male();
      try {
        await sichern();
      } finally {
        speichert = false;
        male();
      }
      zurueck();
    })();
  };
  male();
  ebD.replaceChildren(f);
  if (neu) f.querySelector('[name=adresse]').focus();
  if (daten() && e.datei)
    EB.lies(ebDatei(e))
      .then(t => {
        if (t && text == null) {
          obj = ebGeoLesen(t);
          male();
        }
      })
      .catch(x => console.warn(x));
}
export const ebHeute = (d = new Date()) => {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
export const ebDatum = s => s.split('-').reverse().join('.');
function ebFertig(e, text) {
  if (e.art === 'geojson') {
    if (!e.url && text == null && !e.datei) throw new Error('Bitte eine Datei wählen oder eine Adresse eintragen.');
    return;
  }
  if (ebKachelUrl(e)) {
    delete e.wmts;
    e.layer = [];
    return;
  }
  ebUrl(e, {});
  if (((!e.layer?.length || !e.layer[0]) && text == null) || (e.art === 'wmts' && !e.wmts))
    throw new Error('Bitte ankreuzen, was auf die Karte soll.');
}
