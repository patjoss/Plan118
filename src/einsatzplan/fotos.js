/* ---------- Fotos ---------- */
import { layout } from './blatt.js';
import { $, el, frage, ladeBild, lauf, melde } from './grund.js';
import { dateiWaehlen } from './hydrantendateien.js';
import { dirty } from './plan.js';
import { kartenHoehe, kartenHoeheNeu } from './zeichenflaeche/ansicht.js';
import { zustand } from './zustand.js';

async function fotoLesen(datei) {
  let b;
  try {
    b = await createImageBitmap(datei, { imageOrientation: 'from-image' });
  } catch {
    throw new Error('Dieses Bildformat geht nicht. Bitte JPG oder PNG verwenden.');
  }
  const f = Math.min(1, 1600 / Math.max(b.width, b.height)),
    c = el('canvas', { width: Math.round(b.width * f), height: Math.round(b.height * f) });
  c.getContext('2d').drawImage(b, 0, 0, c.width, c.height);
  return { src: c.toDataURL('image/jpeg', 0.85), kreis: null };
}
// Ausschnitt im Seitenverhältnis des Rahmens, möglichst um den Kreis zentriert
function ausschnitt(w, h, verh, kreis) {
  let bw = w,
    bh = w / verh;
  if (bh > h) {
    bh = h;
    bw = h * verh;
  }
  const cx = (kreis ? kreis.x : 0.5) * w,
    cy = (kreis ? kreis.y : 0.5) * h;
  return { x: Math.max(0, Math.min(w - bw, cx - bw / 2)), y: Math.max(0, Math.min(h - bh, cy - bh / 2)), w: bw, h: bh };
}
// Ein Bildfeld. halter[schluessel] ist das Foto, verh das Seitenverhältnis im Druck (null: ganzes Bild)
function fotoFeld(halter, schluessel, leer, verh, neu) {
  const f = halter[schluessel],
    box = el('div', { className: 'foto' }),
    p = zustand.doc,
    nehmen = async d => {
      const x = await fotoLesen(d);
      if (zustand.doc !== p) return;
      halter[schluessel] = x;
      neu();
      dirty();
    };
  box.ondragover = e => e.preventDefault();
  box.ondrop = lauf(async e => {
    e.preventDefault();
    if (e.dataTransfer.files[0]) await nehmen(e.dataTransfer.files[0]);
  });
  const waehlen = el(
    'button',
    {
      type: 'button',
      onclick() {
        dateiWaehlen('image/*', nehmen);
      }
    },
    f ? 'Foto ersetzen' : 'Foto wählen'
  );
  if (!f) {
    box.append(el('div', { className: 'ab' }, leer), waehlen);
    return box;
  }
  const c = el('canvas'),
    leiste = el(
      'div',
      { className: 'zeile' },
      waehlen,
      el(
        'button',
        {
          type: 'button',
          onclick() {
            halter[schluessel] = null;
            neu();
            dirty();
          }
        },
        'Entfernen'
      )
    );
  box.append(c, leiste);
  const g = el('input', { type: 'range', min: 6, max: 34, value: f.kreis?.r || 13 });
  leiste.append(el('label', { className: 'ck' }, 'Kreis', g));
  if (!verh)
    leiste.append(
      el(
        'button',
        {
          type: 'button',
          onclick() {
            f.kreis = null;
            neu();
            dirty();
          }
        },
        'Ohne Kreis'
      )
    );
  ladeBild(f.src)
    .then(img => {
      const male = () => {
        c.width = img.width;
        c.height = img.height;
        const x = c.getContext('2d');
        x.drawImage(img, 0, 0);
        const a = ausschnitt(img.width, img.height, verh ? verh() : img.width / img.height, f.kreis);
        x.fillStyle = '#fff9';
        x.beginPath();
        x.rect(0, 0, c.width, c.height);
        x.rect(a.x, a.y, a.w, a.h);
        x.fill('evenodd');
        if (f.kreis) {
          const s = a.w / 255;
          x.strokeStyle = '#f00';
          x.lineWidth = 2 * s;
          x.beginPath();
          x.arc(f.kreis.x * c.width, f.kreis.y * c.height, f.kreis.r * s, 0, 7);
          x.stroke();
        }
      };
      male();
      c.onclick = e => {
        f.kreis = { x: e.offsetX / c.clientWidth, y: e.offsetY / c.clientHeight, r: +g.value };
        male();
        dirty();
      };
      g.oninput = () => {
        if (f.kreis) {
          f.kreis.r = +g.value;
          male();
          dirty();
        }
      };
    })
    .catch(e => melde(e.message, true));
  return box;
}
export function fotosZeigen() {
  const paar = fotos => [
    fotoFeld(fotos, 0, 'Übersicht hierher ziehen', fotoVerh, fotosZeigen),
    fotoFeld(fotos, 1, 'Nahaufnahme hierher ziehen', fotoVerh, fotosZeigen)
  ];
  $('rohrtitel').value = zustand.doc.rohrTitel || '';
  $('fotos').replaceChildren(...paar(zustand.doc.fotos));
  $('rohre').replaceChildren(
    ...zustand.doc.rohre.map((r, i) =>
      el(
        'div',
        { className: 'rohr' },
        el(
          'div',
          { className: 'zeile werk' },
          el('b', {}, 'Schlüsselrohr'),
          el('input', {
            value: r.titel || '',
            placeholder: 'Standort, z. B. Schulstrasse 81',
            ariaLabel: `Standort Schlüsselrohr ${i + 2}`,
            oninput(e) {
              r.titel = e.target.value;
              dirty();
            }
          }),
          el(
            'button',
            {
              type: 'button',
              onclick: lauf(async () => {
                if (
                  r.fotos.some(Boolean) &&
                  !(await frage('Dieses Schlüsselrohr mit seinen Fotos entfernen?', 'Entfernen'))
                )
                  return;
                zustand.doc.rohre = zustand.doc.rohre.filter(x => x !== r);
                fotosZeigen();
                kartenHoeheNeu();
                dirty();
              })
            },
            'Entfernen'
          )
        ),
        el('div', { className: 'paar' }, ...paar(r.fotos))
      )
    )
  );
  $('infobilder').replaceChildren(
    ...zustand.doc.infobilder.map((b, i) =>
      el(
        'div',
        { className: 'infobild' },
        fotoFeld(b, 'foto', 'Bild hierher ziehen', null, fotosZeigen),
        el(
          'div',
          {},
          el(
            'label',
            {},
            'Titel',
            el('input', {
              value: b.titel || '',
              placeholder: 'z. B. Bedienung RWA Garage',
              oninput(e) {
                b.titel = e.target.value;
                dirty();
              }
            })
          ),
          el(
            'label',
            {},
            'Text',
            el('textarea', {
              rows: 5,
              value: b.text || '',
              oninput(e) {
                b.text = e.target.value;
                dirty();
              }
            })
          ),
          el(
            'button',
            {
              type: 'button',
              onclick: lauf(async () => {
                if ((b.foto || b.text) && !(await frage(`Bild ${i + 1} mit Titel und Text entfernen?`, 'Entfernen')))
                  return;
                zustand.doc.infobilder = zustand.doc.infobilder.filter(x => x !== b);
                fotosZeigen();
                dirty();
              })
            },
            'Entfernen'
          )
        )
      )
    )
  );
  kartenHoehe();
}
const fotoVerh = () => 255 / layout(zustand.doc).fotoH;
export async function fotoBild(f, verh) {
  const img = await ladeBild(f.src),
    a = ausschnitt(img.width, img.height, verh, f.kreis),
    W = Math.round(Math.min(1100, a.w)),
    c = el('canvas', { width: W, height: Math.round(W / verh) });
  const x = c.getContext('2d');
  x.drawImage(img, a.x, a.y, a.w, a.h, 0, 0, c.width, c.height);
  if (f.kreis) {
    const s = W / 255;
    x.strokeStyle = '#f00';
    x.lineWidth = 2.2 * s;
    x.beginPath();
    x.arc(((f.kreis.x * img.width - a.x) * W) / a.w, ((f.kreis.y * img.height - a.y) * W) / a.w, f.kreis.r * s, 0, 7);
    x.stroke();
  }
  return c.toDataURL('image/jpeg', 0.88);
}
