/* ---------- Maus und Tastatur ---------- */
import { $ } from '../grund.js';
import { dirty } from '../plan.js';
import { SYM } from '../../teile/signaturen.js';
import { ansichtSetzen, ganzerPlan, kartenHoehe, symbole, teilWaehlen, zoomen } from './ansicht.js';
import { drehbar, waehle, waehleAlle } from './auswahl.js';
import {
  ausrichten,
  ausschneiden,
  drehen,
  duplizieren,
  einsetzen,
  kopieren,
  loeschen,
  reihenfolge,
  ruecken
} from './befehle.js';
import { planPunkt, rahmenPunkt, treffer } from './einrasten.js';
import { abbrechen, textBearbeiten, textFertig } from './einsetzen.js';
import { hinweis, sperren } from './karte.js';
import { menuZu } from './leiste.js';
import { gebaeudeWahl } from './objekt.js';
import { paletteBauen, werkzeug } from './palette.js';
import { male } from './schirm.js';
import { merke, redo, schritt, undo } from './verlauf.js';
import { bewegt, hoch, runter } from './zeiger.js';
import { zustand } from '../zustand.js';

const KURZ = { t: 'text', s: 'schluessel', z: 'eingang', h: 'hydrant' };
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
  eb.oncontextmenu = $('menu').oncontextmenu = e => e.preventDefault();
  eb.ondblclick = ev => {
    if (zustand.setzen || zustand.hand || ev.shiftKey) return;
    const s = treffer(planPunkt(ev));
    if (s?.typ === 'text') {
      waehle(s);
      textBearbeiten(s);
    }
  };
  eb.addEventListener(
    'wheel',
    e => {
      e.preventDefault();
      textFertig();
      menuZu();
      const n = e.deltaMode === 1 ? 33 : 1;
      if (e.shiftKey) return ansichtSetzen(zustand.S, zustand.VX - (e.deltaX || e.deltaY) * n, zustand.VY);
      if (e.altKey) return ansichtSetzen(zustand.S, zustand.VX, zustand.VY - e.deltaY * n);
      zoomen(Math.exp(-e.deltaY * n * (e.ctrlKey ? 0.008 : 0.0016)), ...rahmenPunkt(e));
    },
    { passive: false }
  );
  f.oninput = () => {
    const s = zustand.schreibt;
    if (!s) return;
    if (!s.gemerkt) {
      merke();
      s.gemerkt = true;
    }
    s.s.text = f.value;
    dirty();
    male();
  };
  f.onblur = textFertig;
  f.onkeydown = e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') return;
    e.stopPropagation();
    if (e.key === 'Escape' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey))) {
      e.preventDefault();
      textFertig();
      eb.focus({ preventScroll: true });
    }
  };
  $('b-sperre').onclick = () => sperren(!zustand.gesperrt);
  $('b-undo').onclick = () => schritt(undo, redo);
  $('b-redo').onclick = () => schritt(redo, undo);
  for (const b of $('teile').children) b.onclick = () => teilWaehlen(b.dataset.teil);
  $('z-minus').onclick = () => zoomen(1 / 1.4);
  $('z-plus').onclick = () => zoomen(1.4);
  $('z-ganz').onclick = ganzerPlan;
  $('b-hand').onclick = () => {
    zustand.hand = !zustand.hand;
    $('b-hand').ariaPressed = String(zustand.hand);
    if (zustand.hand) abbrechen();
    hinweis();
  };
  $('b-gebaeude').onclick = () => gebaeudeWahl(!zustand.gebaeudeWahl);
  $('b-kuerzel').onclick = () => $('d-kuerzel').showModal();
  $('b-kzu').onclick = () => $('d-kuerzel').close();
  $('symrot').oninput = e => {
    merke('rot');
    for (const s of zustand.gew.filter(drehbar)) s.rot = +e.target.value;
    male();
  };
  $('symgr').oninput = e => {
    merke('gr');
    for (const s of zustand.gew.filter(s => !SYM[s.typ]?.masse)) s.gr = e.target.value / 100;
    male();
  };
  for (const [id, k] of [
    ['syml', 'l'],
    ['symb', 'b']
  ])
    $(id).oninput = e => {
      const v = +e.target.value;
      if (zustand.einz && v >= 1 && v <= 60) {
        merke('mass' + k);
        zustand.einz[k] = v;
        male();
      }
    };
  $('b-symtext').onclick = () => textBearbeiten(zustand.einz);
  $('symweg').onclick = loeschen;
  for (const b of $('symrichten').querySelectorAll('button')) b.onclick = () => ausrichten(b.dataset.wie);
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
      if (zustand.doc && zustand.karte && !$('v-edit').hidden) kartenHoehe(true);
    }, 150);
  });
  addEventListener('keydown', tasten);
  paletteBauen();
}
function tasten(e) {
  if (!zustand.doc || !zustand.karte || $('v-edit').hidden || document.querySelector('dialog[open]')) return;
  const c = e.ctrlKey || e.metaKey,
    t = e.key.toLowerCase(),
    ja = f => {
      e.preventDefault();
      f();
    },
    ziel = e.target;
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
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(ziel.tagName) && !['range', 'checkbox'].includes(ziel.type)) return;
  const aufKarte = ziel === $('ebene'),
    aufKnopf = /^(BUTTON|SUMMARY|INPUT)$/.test(ziel.tagName);
  if (c) {
    const f = {
      z: () => (e.shiftKey ? schritt(redo, undo) : schritt(undo, redo)),
      y: () => schritt(redo, undo),
      d: duplizieren,
      a: () => waehleAlle([...symbole()]),
      c: kopieren,
      x: ausschneiden,
      v: () => einsetzen(),
      ...(e.shiftKey ? { f: () => reihenfolge(true), b: () => reihenfolge(false) } : {})
    }[t];
    if (
      (t === 'c' && (String(getSelection()) || !zustand.gew.length)) ||
      (t === 'v' && !zustand.ablage.length) ||
      (t === 'a' && !aufKarte)
    )
      return;
    if (f && zustand.gesperrt) ja(f);
    return;
  }
  if (t === 'escape')
    return !zustand.gesperrt ? sperren(true) : zustand.setzen || zustand.gebaeudeWahl ? abbrechen() : waehle(null);
  if (!zustand.gesperrt || zustand.zug) return;
  if (t === ' ' && aufKarte)
    return ja(() => {
      zustand.raum = true;
      $('ebene').style.cursor = 'grab';
    });
  if ((t === 'enter' || t === 'f2') && zustand.einz?.typ === 'text' && !aufKnopf)
    return ja(() => textBearbeiten(zustand.einz));
  if ((t === 'delete' || t === 'backspace') && zustand.gew.length) return ja(loeschen);
  const r = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[t];
  if (r && !e.altKey && ziel.type !== 'range' && (zustand.gew.length || aufKarte))
    return ja(() => {
      const n = e.shiftKey ? 10 : 1;
      zustand.gew.length
        ? ruecken([r[0] * n, r[1] * n])
        : ansichtSetzen(zustand.S, zustand.VX - r[0] * 60, zustand.VY - r[1] * 60);
    });
  if (e.altKey) return;
  if (t === '+' || t === '=') return ja(() => zoomen(1.4));
  if (t === '-') return ja(() => zoomen(1 / 1.4));
  if (t === '0') return ja(ganzerPlan);
  if (t === '?') return ja(() => $('d-kuerzel').showModal());
  if (t === 'r' && zustand.gew.length) return ja(() => drehen(e.shiftKey ? -45 : 45));
  if (KURZ[t]) ja(() => werkzeug(KURZ[t]));
}
