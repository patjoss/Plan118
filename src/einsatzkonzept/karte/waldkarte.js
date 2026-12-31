/* Eine Karte aus dem Werkzeug «Waldbrandkarten» ins Konzept einfügen: als Bild, mit oder ohne Plankopf, Legende und Raster.
   karte.wald = {id, o, stand} merkt sich, woher das Bild kommt. So lässt es sich mit einem Klick erneuern. */
import { el, knopf, lauf } from '../grund.js';
import { bildDazu } from './grundkarten.js';

const PT = 72 / 25.4,
  BREITE = 2000; // Bildpunkte, wie bei eigenen Bildern
const werkzeug = () => parent.Huelle.werkzeug('waldkarten');

async function alsKarte(id, o, v, mm, zeichen = []) {
  const w = await werkzeug(),
    b = await w.kartenbild(id, o, mm * PT, mm * v * PT, BREITE);
  if (!b) throw new Error('Diese Karte gibt es nicht mehr.');
  return {
    eigen: true,
    e: 0,
    n: 0,
    b: 1000,
    el: zeichen,
    bg: { id: await bildDazu(b.bild.toDataURL('image/jpeg', 0.88)), e: 0, n: 0, b: 1000, v },
    wald: { id, o: { ...o, mitte: b.mitte, mpp: b.mpp }, stand: b.stand }
  };
}
// Gleiche Karte, neuer Stand. Was im Konzept darauf gezeichnet ist, bleibt.
export const waldkarteErneuern = (k, mm) => alsKarte(k.wald.id, k.wald.o, k.bg.v, mm, k.el);
// 'gleich', 'neu' (hat sich geändert) oder 'weg' (gelöscht)
export async function waldkarteStand(k) {
  const s = await (await werkzeug()).kartenstand(k.wald.id);
  return !s ? 'weg' : s === k.wald.stand ? 'gleich' : 'neu';
}

/* Auswahl mit Vorschau. Liefert die Karte fürs Konzept oder null. mitte: wo eine neue Karte beginnen soll */
export async function waldkarteWaehlen(v, mm, alt, mitte) {
  const w = await werkzeug(),
    l = await w.zumEinfuegen(),
    o = { kopf: true, legende: true, raster: 0, ...alt?.wald?.o };
  let id = l.some(k => k.id === alt?.wald?.id) ? alt.wald.id : l[0]?.id,
    letztes = null,
    nr = 0;
  const c = el('canvas', { id: 'wk-bild', tabIndex: 0, ariaLabel: 'Vorschau, ziehen verschiebt den Ausschnitt' }),
    status = el('p', { className: 'hilfe', role: 'status' }),
    d = el('dialog', { id: 'd-wald' });
  // Zeichnet die Vorschau. Kommt inzwischen eine neuere, zählt diese nicht mehr.
  const zeichnen = lauf(async () => {
    const n = ++nr,
      px = 760;
    status.textContent = 'Karte wird gezeichnet …';
    try {
      const b = await w.kartenbild(id, o, mm * PT, mm * v * PT, px);
      if (n !== nr) return;
      letztes = b;
      c.width = b.bild.width;
      c.height = b.bild.height;
      c.getContext('2d').drawImage(b.bild, 0, 0);
      status.textContent = 'Ziehen verschiebt den Ausschnitt, das Mausrad ändert den Massstab.';
    } catch (e) {
      if (n === nr) status.textContent = 'Die Karte lässt sich nicht zeichnen.';
      throw e;
    }
  });
  let warten;
  const gleich = () => {
      clearTimeout(warten);
      warten = setTimeout(zeichnen, 250);
    },
    zoom = f => {
      if (!letztes) return;
      o.mitte ??= letztes.mitte;
      o.mpp = Math.min(60, Math.max(0.15, (o.mpp || letztes.mpp) * f));
      gleich();
    },
    schieben = (dx, dy) => {
      if (!letztes) return;
      const mpp = o.mpp || letztes.mpp,
        // Meter pro Bildpunkt auf dem Bildschirm
        m = (mpp * mm * PT) / c.getBoundingClientRect().width,
        q = o.mitte || letztes.mitte;
      o.mitte = [q[0] - dx * m, q[1] + dy * m];
      o.mpp = mpp;
      gleich();
    };
  c.onpointerdown = e => {
    const von = [e.clientX, e.clientY],
      kopie = document.createElement('canvas');
    kopie.width = c.width;
    kopie.height = c.height;
    kopie.getContext('2d').drawImage(c, 0, 0);
    const s = c.width / c.getBoundingClientRect().width;
    c.setPointerCapture(e.pointerId);
    c.onpointermove = z => {
      const x = c.getContext('2d');
      x.fillStyle = '#eee';
      x.fillRect(0, 0, c.width, c.height);
      x.drawImage(kopie, (z.clientX - von[0]) * s, (z.clientY - von[1]) * s);
    };
    c.onpointerup = c.onpointercancel = z => {
      c.onpointermove = c.onpointerup = c.onpointercancel = null;
      if (z.type === 'pointerup' && (z.clientX !== von[0] || z.clientY !== von[1]))
        schieben(z.clientX - von[0], z.clientY - von[1]);
      else c.getContext('2d').drawImage(kopie, 0, 0);
    };
  };
  c.addEventListener(
    'wheel',
    e => {
      e.preventDefault();
      zoom(e.deltaY > 0 ? 1.2 : 1 / 1.2);
    },
    { passive: false }
  );
  c.onkeydown = e => {
    const r = { ArrowLeft: [40, 0], ArrowRight: [-40, 0], ArrowUp: [0, 40], ArrowDown: [0, -40] }[e.key];
    if (r) schieben(...r);
    else if (e.key === '+') zoom(1 / 1.2);
    else if (e.key === '-') zoom(1.2);
    else return;
    e.preventDefault();
  };
  const haken = (text, n) => {
    const i = el('input', { type: 'checkbox', checked: !!o[n] });
    i.onchange = () => {
      o[n] = i.checked;
      zeichnen();
    };
    return el('label', { className: 'ck' }, i, text);
  };
  return new Promise(r => {
    const zu = x => {
        nr++;
        clearTimeout(warten);
        d.close();
        d.remove();
        r(x);
      },
      neu = lauf(async () => {
        zu(null);
        await parent.Huelle.imWerkzeug('waldkarten', w => w.neu('Befahrbarkeitskarte', mitte));
      });
    d.oncancel = e => {
      e.preventDefault();
      zu(null);
    };
    d.append(
      el('h2', {}, 'Waldbrand- oder Befahrbarkeitskarte einfügen'),
      ...(l.length
        ? [
            el(
              'div',
              { className: 'zeile' },
              el(
                'label',
                { className: 'breit' },
                'Karte',
                el(
                  'select',
                  {
                    onchange(e) {
                      id = e.target.value;
                      delete o.mitte;
                      delete o.mpp;
                      zeichnen();
                    }
                  },
                  ...l.map(k => el('option', { value: k.id, selected: k.id === id }, `${k.titel}: ${k.name}`))
                )
              ),
              el(
                'label',
                {},
                'Raster',
                el(
                  'select',
                  {
                    onchange(e) {
                      o.raster = +e.target.value;
                      zeichnen();
                    }
                  },
                  ...[
                    [0, 'Ohne'],
                    [100, '100 m'],
                    [1000, '1 km']
                  ].map(([n, t]) => el('option', { value: n, selected: n === o.raster }, t))
                )
              ),
              haken('Plankopf', 'kopf'),
              haken('Legende', 'legende')
            ),
            c,
            el(
              'div',
              { className: 'zeile' },
              status,
              el('span', { className: 'sp' }),
              knopf('−', () => zoom(1.2), { ariaLabel: 'Kleiner', title: 'Mehr Umgebung' }),
              knopf('+', () => zoom(1 / 1.2), { ariaLabel: 'Grösser', title: 'Näher' }),
              knopf('Ganze Karte', () => {
                delete o.mitte;
                delete o.mpp;
                zeichnen();
              })
            )
          ]
        : [el('p', {}, 'Es gibt noch keine Karte. Zeichne zuerst eine, danach kannst du sie hier einfügen.')]),
      el(
        'div',
        { className: 'zeile fuss' },
        knopf('Neue Karte zeichnen', neu, { className: l.length ? '' : 'haupt' }),
        el('span', { className: 'sp' }),
        knopf('Abbrechen', () => zu(null)),
        !!l.length &&
          knopf(
            'Einfügen',
            lauf(async e => {
              e.target.disabled = true;
              status.textContent = 'Karte wird eingefügt …';
              nr++;
              clearTimeout(warten);
              try {
                zu(await alsKarte(id, o, v, mm, alt?.wald?.id === id ? alt.el : []));
              } finally {
                e.target.disabled = false;
              }
            }),
            { className: 'haupt' }
          )
      )
    );
    document.body.append(d);
    d.showModal();
    if (l.length) zeichnen();
  });
}
