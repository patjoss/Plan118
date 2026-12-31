/* ---------- Textfeld, das zeigt, was gedruckt wird ----------
   Gespeichert wird weiterhin der einfache Text mit Zeichen, damit bestehende Konzepte gleich bleiben:
   **fett**, !!rot!!, {Kürzel} und am Zeilenanfang «# » Zwischentitel, «- » Unterpunkt, «> » ohne Punkt.
   Im Speicher ist jede Zeile {typ, z:[{t: Zeichen oder {Kürzel}, s: ''|'b'|'r'}]}. Ein Kürzel zählt als ein Zeichen. */
import { $, el } from './grund.js';
import { stuecke } from './seiten.js';
import { abfrage } from './stammwerte.js';
import { zustand } from './zustand.js';

const RT_TYP = { '# ': 'titel', '- ': 'unter', '> ': 'frei' },
  RT_VORN = { titel: '# ', unter: '- ', frei: '> ' };
export let aktText = null;

export function rtZerlegen(text, arten) {
  return String(text ?? '')
    .split('\n')
    .map(zeile => {
      let typ = '';
      if (arten && RT_TYP[zeile.slice(0, 2)] && !(arten === 'text' && zeile[0] === '-')) {
        typ = RT_TYP[zeile.slice(0, 2)];
        zeile = zeile.slice(2);
      }
      const z = [];
      for (const s of stuecke(zeile))
        for (const t of s.t.split(/(\{[^{}\n]+\})/)) {
          if (!t) continue;
          const f = s.c ? 'r' : s.b ? 'b' : '';
          if (rtKuerzel(t)) z.push({ t, s: f });
          else for (const c of t) z.push({ t: c, s: f });
        }
      return { typ, z };
    });
}
const rtKuerzel = t => /^\{[^{}\n]+\}$/.test(t) && abfrage(zustand.doc).text(t) !== t;
export function rtText(zeilen) {
  return zeilen
    .map(({ typ, z }) => {
      let aus = RT_VORN[typ] || '',
        i = 0;
      while (i < z.length) {
        let j = i,
          t = '';
        while (j < z.length && z[j].s === z[i].s) t += z[j++].t;
        const m = { b: '**', r: '!!' }[z[i].s] || '';
        aus += m + t + m;
        i = j;
      }
      return aus;
    })
    .join('\n');
}

export function rtMalen(e, zeilen) {
  e.replaceChildren(
    ...zeilen.map(({ typ, z }) => {
      const d = el('div', { className: typ });
      let i = 0;
      while (i < z.length) {
        const s = z[i].s,
          ziel = s ? el('b', { className: s === 'r' ? 'rot' : '' }) : d;
        let t = '';
        const raus = () => {
          if (t) ziel.append(t);
          t = '';
        };
        for (; i < z.length && z[i].s === s; i++)
          if (z[i].t.length > 2 && rtKuerzel(z[i].t)) {
            raus();
            ziel.append(
              el(
                'span',
                { className: 'kz', contentEditable: 'false', title: 'Aus den Stammdaten: ' + z[i].t, 'data-k': z[i].t },
                abfrage(zustand.doc).text(z[i].t)
              )
            );
          } else t += z[i].t;
        raus();
        if (s) d.append(ziel);
      }
      if (!z.length) d.append(el('br'));
      return d;
    })
  );
  rtLeer(e);
}
const rtLeer = e =>
  e.toggleAttribute('data-leer', !e.textContent && e.childNodes.length < 2 && !e.querySelector('.titel,.unter,.frei'));

/* Liest das Feld zurück. orte merkt sich, wo jedes Stück steht, damit die Schreibmarke gefunden wird. */
export function rtLesen(e) {
  const zeilen = [],
    orte = [];
  let offen = false,
    typ = '';
  const neu = () => {
      zeilen.push({ typ, z: [] });
      offen = true;
    },
    stil = n => {
      for (let p = n.parentElement; p && p !== e; p = p.parentElement) {
        if (p.tagName === 'FONT') return /c8101e|200, ?16, ?30/i.test(p.color) ? 'r' : '';
        if (p.tagName === 'B' || p.tagName === 'STRONG') return p.classList.contains('rot') ? 'r' : 'b';
      }
      return '';
    };
  const geh = n => {
    if (n.nodeType === 3) {
      if (!n.data) return;
      if (!offen) neu();
      const l = zeilen.at(-1),
        s = stil(n),
        zeichen = [...n.data.replace(/\n/g, ' ')];
      orte.push({ n, z: zeilen.length - 1, s: l.z.length, len: zeichen.length });
      for (const t of zeichen) l.z.push({ t, s });
      return;
    }
    if (n.nodeType !== 1) return;
    if (n.dataset.k) {
      if (!offen) neu();
      const l = zeilen.at(-1);
      orte.push({ n, z: zeilen.length - 1, s: l.z.length, len: 1 });
      l.z.push({ t: n.dataset.k, s: stil(n) });
      return;
    }
    if (n.tagName === 'BR') {
      if (!offen) {
        neu();
        orte.push({ n, z: zeilen.length - 1, s: 0, len: 0 });
      }
      offen = false;
      return;
    }
    const block = n !== e && /^(DIV|P|LI|UL)$/.test(n.tagName),
      vorher = typ;
    if (block) {
      offen = false;
      typ = ['titel', 'unter', 'frei'].find(t => n.classList.contains(t)) || '';
    }
    for (const k of n.childNodes) geh(k);
    if (block) {
      offen = false;
      typ = vorher;
    }
  };
  geh(e);
  if (!zeilen.length) zeilen.push({ typ: '', z: [] });
  return { zeilen, orte };
}
function rtStelle(orte, n, o) {
  if (n.nodeType === 3) {
    const r = orte.find(r => r.n === n);
    if (r) return [r.z, r.s + [...n.data.slice(0, o)].length];
  }
  const k = n.childNodes?.[o],
    in_ = (x, r) => x === r.n || x.contains(r.n),
    a = k && orte.find(r => in_(k, r));
  if (a) return [a.z, a.s];
  const b = orte.findLast(r => in_(n, r));
  return b ? [b.z, b.s + b.len] : [0, 0];
}
function rtWahl(e, orte = rtLesen(e).orte) {
  const s = getSelection();
  if (!s.rangeCount || !e.contains(s.anchorNode))
    return (
      e._wahl || [
        [0, 0],
        [0, 0]
      ]
    );
  const r = s.getRangeAt(0);
  return [rtStelle(orte, r.startContainer, r.startOffset), rtStelle(orte, r.endContainer, r.endOffset)];
}
function rtSetzeWahl(e, a, b = a) {
  const punkt = ([z, s]) => {
    const d = e.children[z] || e.lastElementChild;
    let rest = s,
      ort = [d, 0];
    const w = document.createTreeWalker(d, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      if (n.nodeType === 3) {
        if (n.parentElement.dataset.k) continue;
        const c = [...n.data];
        if (rest <= c.length) return [n, c.slice(0, rest).join('').length];
        rest -= c.length;
        ort = [n, n.data.length];
      } else if (n.dataset.k) {
        const i = [...n.parentNode.childNodes].indexOf(n);
        if (!rest) return [n.parentNode, i];
        rest--;
        ort = [n.parentNode, i + 1];
        if (!rest) return ort;
      }
    }
    return ort;
  };
  e.focus({ preventScroll: true });
  getSelection().setBaseAndExtent(...punkt(a), ...punkt(b));
  e._wahl = [a, b];
}
/* Ändert die Zeilen über f(zeilen,a,b) und stellt die Schreibmarke danach auf das, was f zurückgibt */
function rtAendern(e, f) {
  const { zeilen, orte } = rtLesen(e),
    [a, b] = rtWahl(e, orte),
    n = f(zeilen, a, b) || [a, b];
  rtMalen(e, zeilen);
  rtSetzeWahl(e, n[0], n[1]);
  e.dispatchEvent(new Event('input', { bubbles: true }));
  rtLeiste();
}
const rtAuswahl = (zeilen, a, b) =>
  zeilen.flatMap((l, i) =>
    i < a[0] || i > b[0] ? [] : l.z.slice(i === a[0] ? a[1] : 0, i === b[0] ? b[1] : undefined)
  );
function rtWeg(zeilen, a, b) {
  const l = zeilen[a[0]];
  l.z = [...l.z.slice(0, a[1]), ...zeilen[b[0]].z.slice(b[1])];
  zeilen.splice(a[0] + 1, b[0] - a[0]);
}
function rtEinsetzen(e, text) {
  rtAendern(e, (zeilen, a, b) => {
    rtWeg(zeilen, a, b);
    const neu = rtZerlegen(text, e._arten),
      l = zeilen[a[0]],
      rest = l.z.splice(a[1]),
      letzte = neu.at(-1);
    if (!l.z.length && neu[0].typ) l.typ = neu[0].typ;
    l.z.push(...neu[0].z);
    if (neu.length > 1) zeilen.splice(a[0] + 1, 0, ...neu.slice(1));
    const ziel = zeilen[a[0] + neu.length - 1],
      s = neu.length > 1 ? letzte.z.length : ziel.z.length;
    ziel.z.push(...rest);
    const m = [a[0] + neu.length - 1, s];
    return [m, m];
  });
}
export function rtFormat(s) {
  const e = aktText;
  if ((!e?._arten && !e?._rt) || !e.isConnected) return;
  const [a, b] = rtWahl(e);
  if (String(a) === String(b)) {
    e.focus();
    document.execCommand(
      s === 'b' ? 'bold' : 'foreColor',
      false,
      s === 'b' ? undefined : $('tl-rot').ariaPressed === 'true' ? '#111111' : '#c8101e'
    );
    return rtLeiste();
  }
  rtAendern(e, (zeilen, a, b) => {
    const l = rtAuswahl(zeilen, a, b),
      an = l.every(c => c.s === s);
    for (const c of l) c.s = an ? '' : s;
  });
}
export function rtZeile(typ) {
  const e = aktText;
  if (!e?._arten || !e.isConnected) return;
  rtAendern(e, (zeilen, a, b) => {
    const l = zeilen.slice(a[0], b[0] + 1),
      an = l.every(z => z.typ === typ);
    for (const z of l) z.typ = an ? '' : typ;
  });
}
export function einsetzen(v) {
  const e = aktText;
  if (!e?.isConnected) return;
  if (e._rt) return rtEinsetzen(e, v);
  e.setRangeText(v, e.selectionStart, e.selectionEnd, 'end');
  e.dispatchEvent(new Event('input', { bubbles: true }));
  e.focus();
}

/* Knöpfe über dem Formular: immer am gleichen Ort, aktiv nur, wo sie wirken */
export function rtLeiste() {
  const e = aktText?.isConnected ? aktText : null,
    rt = e?._rt,
    da = rt && e.contains(getSelection().anchorNode);
  let b = false,
    r = false,
    typ = '';
  if (da) {
    const { zeilen, orte } = rtLesen(e),
      [a, z] = rtWahl(e, orte),
      l = rtAuswahl(zeilen, a, z),
      c = l.length ? l : zeilen[a[0]]?.z.slice(Math.max(0, a[1] - 1), a[1]) || [];
    b = c.length > 0 && c.every(c => c.s === 'b');
    r = c.length > 0 && c.every(c => c.s === 'r');
    if (!l.length && document.queryCommandState('bold') && !r) b = true;
    typ = zeilen[a[0]]?.typ;
  }
  for (const [id, ok, an] of [
    ['tl-fett', rt, b],
    ['tl-rot', rt, r],
    ['tl-titel', e?._arten, typ === 'titel'],
    ['tl-unter', e?._arten && e._arten !== 'text', typ === 'unter'],
    ['tl-frei', e?._arten, typ === 'frei'],
    ['tl-stamm', e, false]
  ]) {
    $(id).disabled = !ok;
    if (id !== 'tl-stamm') $(id).ariaPressed = String(!!an);
  }
}
export function textLeiste(e) {
  aktText = e;
  rtLeiste();
}

/* arten: Darstellung des Abschnitts (haken, nummern, punkte, text) oder leer, wenn es keine Zeilenarten gibt */
export function textfeld(wert, setze, { name, arten = '', platz = '', klasse = '', einfuegen } = {}) {
  const e = el('div', {
    className: `rt ${arten} ${klasse}`,
    contentEditable: 'true',
    role: 'textbox',
    ariaMultiLine: 'true',
    ariaLabel: name,
    spellcheck: true,
    'data-platz': platz
  });
  e._rt = true;
  e._arten = arten;
  rtMalen(e, rtZerlegen(wert, arten));
  e.addEventListener('focus', () => textLeiste(e));
  e.addEventListener('input', () => {
    let { zeilen, orte } = rtLesen(e);
    // «- » oder «# » am Zeilenanfang getippt: gleich als Zeilenart zeigen
    const i = arten
      ? zeilen.findIndex(
          l => !l.typ && l.z.length >= 2 && RT_TYP[l.z[0].t + l.z[1].t] && !(arten === 'text' && l.z[0].t === '-')
        )
      : -1;
    if (i >= 0) {
      const [a] = rtWahl(e, orte);
      zeilen = rtZerlegen(rtText(zeilen), arten);
      rtMalen(e, zeilen);
      rtSetzeWahl(e, a[0] === i ? [i, Math.max(0, a[1] - 2)] : a);
    }
    rtLeer(e);
    setze(rtText(zeilen));
  });
  e.addEventListener('beforeinput', ev => {
    if (ev.inputType === 'insertParagraph' || ev.inputType === 'insertLineBreak') {
      ev.preventDefault();
      rtAendern(e, (zeilen, a, b) => {
        rtWeg(zeilen, a, b);
        const l = zeilen[a[0]];
        if (l.typ && !l.z.length) {
          l.typ = '';
          return;
        }
        zeilen.splice(a[0] + 1, 0, { typ: l.typ === 'titel' ? '' : l.typ, z: l.z.splice(a[1]) });
        return [
          [a[0] + 1, 0],
          [a[0] + 1, 0]
        ];
      });
    } else if (/^format(Italic|Underline|StrikeThrough)/.test(ev.inputType)) ev.preventDefault();
  });
  const kopiere = ev => {
    const { zeilen, orte } = rtLesen(e),
      [a, b] = rtWahl(e, orte);
    if (String(a) === String(b)) return;
    const l = zeilen.slice(a[0], b[0] + 1).map((z, i, x) => ({
      typ: i || !a[1] ? z.typ : '',
      z: z.z.slice(i ? 0 : a[1], i === x.length - 1 ? b[1] : undefined)
    }));
    ev.preventDefault();
    ev.clipboardData.setData('text/x-plan118', rtText(l));
    ev.clipboardData.setData(
      'text/plain',
      l.map(z => z.z.map(c => (c.t.length > 2 ? abfrage(zustand.doc).text(c.t) : c.t)).join('')).join('\n')
    );
    return true;
  };
  e.addEventListener('copy', kopiere);
  e.addEventListener('cut', ev => {
    if (kopiere(ev))
      rtAendern(e, (zeilen, a, b) => {
        rtWeg(zeilen, a, b);
        return [a, a];
      });
  });
  e.addEventListener('paste', ev => {
    if (einfuegen?.(ev)) return;
    ev.preventDefault();
    const eigen = ev.clipboardData.getData('text/x-plan118');
    let t = eigen || ev.clipboardData.getData('text/plain').replace(/\r/g, '').replace(/\n$/, '');
    if (!eigen && arten) t = t.replace(/^[ \t]*[•●▪☐·][ \t]*/gm, '');
    if (t) rtEinsetzen(e, t);
  });
  e.addEventListener('drop', ev => {
    if (!zustand.zug) return;
    ev.preventDefault();
  });
  return e;
}

export function einrichten() {
  document.addEventListener('selectionchange', () => {
    if (aktText?._rt && aktText.contains(getSelection().anchorNode)) {
      aktText._wahl = rtWahl(aktText);
      rtLeiste();
    }
  });
}
