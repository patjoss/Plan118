/* ---------- Vorschau: das ganze Blatt wie im PDF, Änderungen rechts erscheinen sofort ---------- */
import { LOGO } from '../teile/organisation.js';
import { ansicht, hinweis, setModus } from './bearbeiten.js';
import { FORMATE, blattSicht, feld, groesse, hintergrund, massbalken, spalte, spaltenBreite } from './druck.js';
import { $, lauf } from './grund.js';
import { canvasStift, zeichneInhalt } from './zeichnen.js';
import { zustand } from './zustand.js';

export let vorschauAn = false,
  vsGross = false,
  vsNr = 0,
  vsTimer,
  vsBilder = null;
const VSF = 1.5; // Bildpunkte pro Punkt auf Papier
// Die Randspalte ist für jsPDF geschrieben. Dieser Ersatz zeichnet dieselben Aufrufe auf den Bildschirm.
function blattErsatz(x) {
  let art = 'normal',
    px = 10,
    farbe = '#111';
  const font = () => {
    x.font = `${art === 'bold' ? 'bold ' : ''}${px}px Arial,Helvetica,sans-serif`;
  };
  return {
    setFont(_, a) {
      art = a;
    },
    setFontSize(n) {
      px = n;
    },
    setTextColor(f) {
      farbe = f;
    },
    text(t, a, b) {
      font();
      x.fillStyle = farbe;
      x.textAlign = 'left';
      x.textBaseline = 'alphabetic';
      [t].flat().forEach((z, i) => x.fillText(z, a, b + i * px * 1.15));
    },
    splitTextToSize(t, w) {
      font();
      const r = [];
      for (const abs of String(t).split('\n')) {
        let z = '';
        for (const wort of abs.split(' ')) {
          const n = z ? z + ' ' + wort : wort;
          if (z && x.measureText(n).width > w) {
            r.push(z);
            z = wort;
          } else z = n;
        }
        r.push(z);
      }
      return r;
    },
    getImageProperties: q => ({ width: vsBilder[q].naturalWidth, height: vsBilder[q].naturalHeight }),
    addImage(q, _, a, b, w, h) {
      x.drawImage(vsBilder[q], a, b, w, h);
    }
  };
}
const vsSchluessel = () =>
  JSON.stringify([
    zustand.k.mitte,
    zustand.k.massstab,
    zustand.k.format,
    zustand.k.basis,
    zustand.k.namen !== false,
    zustand.k.ebenen || []
  ]);
function blattZeichnen() {
  const f = FORMATE[zustand.k.format],
    F = feld(zustand.k),
    B = blattSicht(zustand.k),
    c = $('blatt'),
    W = Math.round(f.w * VSF),
    H = Math.round(f.h * VSF);
  if (c.width !== W || c.height !== H) {
    c.width = W;
    c.height = H;
  }
  const x = c.getContext('2d');
  x.setTransform(VSF, 0, 0, VSF, 0, 0);
  x.fillStyle = '#fff';
  x.fillRect(0, 0, f.w, f.h);
  x.save();
  x.translate(F.x, F.y);
  x.beginPath();
  x.rect(0, 0, F.w, F.h);
  x.clip();
  if (zustand.vsGrund?.k === vsSchluessel()) x.drawImage(zustand.vsGrund.c, 0, 0, F.w, F.h);
  else {
    x.fillStyle = '#eeeeee';
    x.fillRect(0, 0, F.w, F.h);
  }
  const S = canvasStift(x);
  zeichneInhalt(S, B, zustand.k, groesse(zustand.k));
  massbalken(S, B, spaltenBreite(zustand.k) / 308);
  x.restore();
  const S0 = canvasStift(x);
  S0.flaeche(
    [
      [F.x, F.y],
      [F.x + F.w, F.y],
      [F.x + F.w, F.y + F.h],
      [F.x, F.y + F.h]
    ],
    null,
    '#111111',
    0.8
  );
  spalte(blattErsatz(x), S0, zustand.k, B);
  blattGroesse();
}
export function blattGroesse() {
  const f = FORMATE[zustand.k.format],
    r = $('vorschau'),
    c = $('blatt').style,
    m = vsGross ? 96 / 72 : Math.min((r.clientWidth - 24) / f.w, (r.clientHeight - 24) / f.h);
  c.width = f.w * m + 'px';
  c.height = f.h * m + 'px';
  c.cursor = vsGross ? 'zoom-out' : 'zoom-in';
  $('b-vsgross').textContent = vsGross ? 'Ganzes Blatt' : 'Druckgrösse';
}
async function vorschauNeu() {
  if (!vorschauAn) return;
  const nr = ++vsNr;
  blattZeichnen();
  const s = vsSchluessel();
  if (zustand.vsGrund?.k === s) {
    $('hinweis').textContent = VSTEXT;
    return;
  }
  $('hinweis').textContent = 'Hintergrund wird geladen …';
  try {
    const c = await hintergrund(zustand.k, blattSicht(zustand.k), VSF);
    if (nr !== vsNr || !vorschauAn) return;
    zustand.vsGrund = { k: s, c };
    blattZeichnen();
    $('hinweis').textContent = VSTEXT;
  } catch (e) {
    if (nr === vsNr && vorschauAn) {
      $('hinweis').textContent = 'Hintergrund fehlt';
      throw e;
    }
  }
}
const VSTEXT = 'So wird die Karte gedruckt. Änderungen rechts erscheinen sofort.';
export function vorschauSpaeter() {
  clearTimeout(vsTimer);
  vsTimer = setTimeout(lauf(vorschauNeu), 120);
}
export async function vorschauZeigen(an) {
  vorschauAn = an;
  vsNr++;
  $('b-vorschau').setAttribute('aria-pressed', String(an));
  $('b-vorschau').textContent = an ? 'Bearbeiten' : 'Vorschau';
  $('vorschau').hidden = !an;
  $('rahmen').style.visibility = an ? 'hidden' : '';
  $('werkzeug').inert = an;
  $('suche').disabled = an;
  $('b-ganz').hidden = an;
  $('b-vsgross').hidden = !an;
  $('fuss').hidden = an;
  $('treffer').hidden = true;
  if (!an) {
    vsGross = false;
    hinweis();
    return ansicht();
  }
  setModus('wahl');
  vsBilder = Object.fromEntries(
    await Promise.all(
      [LOGO.png, ...(zustand.SKIZZE ? [zustand.SKIZZE.bild, zustand.SKIZZE.quer] : [])].map(async q => {
        const b = new Image();
        b.src = q;
        await b.decode();
        return [q, b];
      })
    )
  );
  await vorschauNeu();
}
export function vsUmschalten(e) {
  const r = $('vorschau'),
    b = $('blatt').getBoundingClientRect(),
    X = e?.clientX != null ? (e.clientX - b.left) / b.width : 0.5,
    Y = e?.clientY != null ? (e.clientY - b.top) / b.height : 0.5;
  vsGross = !vsGross;
  blattGroesse();
  if (vsGross) {
    r.scrollLeft = X * $('blatt').offsetWidth - r.clientWidth / 2;
    r.scrollTop = Y * $('blatt').offsetHeight - r.clientHeight / 2;
  }
}
