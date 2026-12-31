/* ---------- Maus und Tastatur ---------- */
import { eigenschaften } from '../eigenschaften.js';
import { $, melde } from '../grund.js';
import { merke, schritt, vor, zurueck } from '../plan.js';
import { selbst } from '../werkzeug.js';
import { ansichtSetzen, ganzesBlatt, groesse, passS, zoomen } from './ansicht.js';
import { alleSichtbaren, waehle, waehleAlle } from './auswahl.js';
import { ausschneiden, drehen, duplizieren, einsetzen, kopieren, loeschen, reihenfolge, ruecken } from './befehle.js';
import { schreibt, textBearbeiten, textFertig } from './einsetzen.js';
import { planPunkt, rahmenPunkt, treffer } from './fang.js';
import { einpassen, hinweis, kartePosition, sperren } from './karte.js';
import { menuZu } from './leiste.js';
import { werkzeug } from './palette.js';
import { male } from './schirm.js';
import { abbrechen, bewegt, fertig, hoch, runter } from './zeiger.js';
import { zustand } from '../zustand.js';

const KURZ = {
  t: ['text', 'weiss'],
  l: ['linie', 'schlauch'],
  d: ['linie', 'druck'],
  a: ['linie', 'anfahrt'],
  p: ['flaeche', 'perimeter'],
  h: ['hydrant', '']
};
export function flaecheVerbinden() {
  const eb = $('ebene'),
    f = $('schreiben');
  eb.onpointerdown = runter;
  eb.onpointermove = bewegt;
  eb.onpointerup = hoch;
  eb.onpointercancel = hoch;
  eb.onpointerleave = () => {
    if (zustand.geist || zustand.ueber) {
      zustand.geist = zustand.ueber = null;
      male();
    }
  };
  eb.oncontextmenu = e => e.preventDefault();
  $('menu').oncontextmenu = e => e.preventDefault();
  eb.ondblclick = ev => {
    if (zustand.zug?.art === 'zeichnen') return fertig();
    if (zustand.setzen || zustand.hand) return;
    const t = treffer(planPunkt(ev));
    if (t && !ev.shiftKey) {
      waehle(t.e);
      textBearbeiten(t.e);
    }
  };
  eb.addEventListener(
    'wheel',
    e => {
      e.preventDefault();
      if (schreibt) textFertig();
      menuZu();
      const n = e.deltaMode === 1 ? 33 : 1;
      if (e.shiftKey) return ansichtSetzen(zustand.S, zustand.VX - (e.deltaX || e.deltaY) * n, zustand.VY);
      if (e.altKey) return ansichtSetzen(zustand.S, zustand.VX, zustand.VY - e.deltaY * n);
      zoomen(Math.exp(-e.deltaY * n * (e.ctrlKey ? 0.008 : 0.0016)), ...rahmenPunkt(e));
    },
    { passive: false }
  );
  f.oninput = () => {
    const s = schreibt;
    if (!s) return;
    if (!s.gemerkt) {
      merke();
      s.gemerkt = true;
    }
    s.e.text = f.value;
    eigenschaften();
    male();
  };
  f.onblur = textFertig;
  f.onkeydown = e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') return;
    e.stopPropagation();
    if (e.key === 'Escape' || (e.key === 'Enter' && (!f.dataset.mehr || e.ctrlKey || e.metaKey))) {
      e.preventDefault();
      textFertig();
      eb.focus({ preventScroll: true });
    }
  };
  $('b-sperre').onclick = () => {
    abbrechen();
    waehle(null);
    sperren(!zustand.gesperrt);
    eigenschaften();
    male();
  };
  $('b-einpassen').onclick = () => {
    const k = einpassen();
    if (!k) return melde('Auf diesem Blatt ist noch nichts eingezeichnet.');
    kartePosition(k);
    ganzesBlatt();
  };
  $('z-minus').onclick = () => zoomen(1 / 1.4);
  $('z-plus').onclick = () => zoomen(1.4);
  $('z-ganz').onclick = ganzesBlatt;
  $('b-hand').onclick = () => {
    zustand.hand = !zustand.hand;
    $('b-hand').ariaPressed = String(zustand.hand);
    if (zustand.hand) abbrechen();
    hinweis();
  };
  $('b-hilfe').onclick = () => $('d-hilfe').showModal();
  $('b-hzu').onclick = () => $('d-hilfe').close();
  document.addEventListener(
    'pointerdown',
    e => {
      if (!e.target.closest?.('#menu')) menuZu();
    },
    true
  );
  addEventListener('keyup', e => {
    if (e.key === ' ') {
      zustand.raum = false;
      eb.style.cursor = '';
    }
  });
  addEventListener('blur', () => {
    zustand.raum = false;
  });
  let gTimer;
  addEventListener('resize', () => {
    clearTimeout(gTimer);
    gTimer = setTimeout(() => {
      if (!zustand.doc || !zustand.karte) return;
      const ganz = Math.abs(zustand.S - passS()) < 1e-6;
      groesse();
      zustand.karte.resize();
      ganz ? ganzesBlatt() : ansichtSetzen(zustand.S, zustand.VX, zustand.VY);
    }, 150);
  });
  addEventListener('keydown', tasten);
}
function tasten(e) {
  if ($('v-edit').hidden || document.querySelector('dialog[open]')) return;
  const feld = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName),
    c = e.ctrlKey || e.metaKey,
    t = e.key.toLowerCase(),
    ja = f => {
      e.preventDefault();
      f();
    };
  if (c && t === 's')
    return ja(() => {
      textFertig();
      selbst.jetzt();
    });
  if (!$('menu').hidden) {
    if (t === 'escape') return ja(menuZu);
    if (t === 'arrowdown' || t === 'arrowup')
      return ja(() => {
        const l = [...$('menu').querySelectorAll('button')],
          i = l.indexOf(document.activeElement);
        l[(i + (t === 'arrowdown' ? 1 : -1) + l.length) % l.length].focus();
      });
    if (t === 'enter' || t === ' ') return;
  }
  if (feld) return;
  const aufKnopf = e.target.tagName === 'BUTTON' || e.target.tagName === 'SUMMARY';
  if (c) {
    const f = {
      z: () => (e.shiftKey ? schritt(vor, zurueck) : schritt(zurueck, vor)),
      y: () => schritt(vor, zurueck),
      d: duplizieren,
      a: () => waehleAlle(alleSichtbaren()),
      c: kopieren,
      x: ausschneiden,
      v: () => einsetzen(),
      ...(e.shiftKey ? { f: () => reihenfolge(true), b: () => reihenfolge(false) } : {})
    }[t];
    if (t === 'c' && (String(getSelection()) || !zustand.gewaehlt.length)) return;
    if (f && zustand.gesperrt) ja(f);
    return;
  }
  if (t === ' ' && !aufKnopf)
    return ja(() => {
      zustand.raum = true;
      if (!zustand.zug) $('ebene').style.cursor = 'grab';
    });
  if (t === 'escape')
    return !zustand.gesperrt
      ? sperren(true)
      : zustand.zug?.art === 'zeichnen' || zustand.setzen
        ? abbrechen()
        : waehle(null);
  if (!zustand.gesperrt) return;
  if (zustand.zug?.art === 'zeichnen') {
    if (t === 'enter') return ja(fertig);
    if (t === 'backspace')
      return ja(() => {
        zustand.zug.e.pts.pop();
        if (!zustand.zug.e.pts.length) zustand.zug = null;
        hinweis();
        male();
      });
    return;
  }
  if (zustand.zug) return;
  if ((t === 'enter' || t === 'f2') && zustand.wahl && !aufKnopf) return ja(() => textBearbeiten(zustand.wahl));
  if ((t === 'delete' || t === 'backspace') && zustand.gewaehlt.length) return ja(loeschen);
  const r = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[t];
  if (r && !e.altKey)
    return ja(() => {
      const n = e.shiftKey ? 10 : 1;
      zustand.gewaehlt.length
        ? ruecken([r[0] * n, r[1] * n])
        : ansichtSetzen(zustand.S, zustand.VX - r[0] * 60, zustand.VY - r[1] * 60);
    });
  if (e.altKey) return;
  if (t === '+' || t === '=') return ja(() => zoomen(1.4));
  if (t === '-') return ja(() => zoomen(1 / 1.4));
  if (t === '0') return ja(ganzesBlatt);
  if (t === '?') return ja(() => $('d-hilfe').showModal());
  if (t === 'r' && zustand.gewaehlt.length) return ja(() => drehen(e.shiftKey ? -45 : 45));
  if (t === 'v')
    return ja(() => {
      zustand.hand = false;
      $('b-hand').ariaPressed = 'false';
      abbrechen();
    });
  if (KURZ[t]) ja(() => werkzeug(...KURZ[t]));
}
