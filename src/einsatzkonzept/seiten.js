/* Seitenaufbau in Millimetern. Vorschau und PDF zeichnen dieselbe Liste, darum sehen beide gleich aus. */
import { hinweis } from '../gemeinsam/lizenz.js';
import { qrCode } from './extras.js';
import { GRAU, ROTB } from './farben.js';
import { FONT, datumCH, jsPDF } from './grund.js';
import { legende } from './karte/bild.js';
import { zustand } from './zustand.js';
import { Organisation } from '../gemeinsam/organisation.js';
import { LOGO, orgName, orgSchrift } from '../teile/organisation.js';

export const PT = 0.3528;
export const FORMATE = { a4h: [210, 297, 25], a4q: [297, 210, 18], a3q: [420, 297, 18] };
const mess = document.createElement('canvas').getContext('2d');
export const breite = (t, pt, fett) => {
  mess.font = `${fett ? 'bold ' : ''}100px EK`;
  return (mess.measureText(t).width / 100) * pt * PT;
};
// **fett** und !!rot!! im Text, {Kürzel} kommt aus den Stammdaten
export function stuecke(text, fett) {
  return text
    .split(/(\*\*.+?\*\*|!!.+?!!)/)
    .filter(Boolean)
    .map(t =>
      /^\*\*.+\*\*$/.test(t)
        ? { t: t.slice(2, -2), b: true }
        : /^!!.+!!$/.test(t)
          ? { t: t.slice(2, -2), b: true, c: ROTB }
          : { t, b: !!fett }
    );
}
export function umbruch(text, w, pt, fett) {
  const zeilen = [];
  for (const abs of String(text ?? '').split('\n')) {
    let z = [],
      x = 0;
    const neu = () => {
      zeilen.push(z);
      z = [];
      x = 0;
    };
    for (const s of stuecke(abs, fett))
      for (let wort of s.t.split(/( +)/)) {
        if (!wort) continue;
        let bw = breite(wort, pt, s.b);
        if (x + bw > w + 0.01 && wort.trim()) {
          if (x) neu();
          while (bw > w && wort.length > 1) {
            let n = wort.length - 1;
            while (n > 1 && breite(wort.slice(0, n), pt, s.b) > w) n--;
            z.push({ ...s, t: wort.slice(0, n), x: 0 });
            neu();
            wort = wort.slice(n);
            bw = breite(wort, pt, s.b);
          }
        }
        if (!x && !wort.trim()) continue;
        const l = z.at(-1);
        if (l && l.b === s.b && l.c === s.c) l.t += wort;
        else z.push({ ...s, t: wort, x });
        x += bw;
      }
    neu();
  }
  return zeilen;
}
export const TON = { gelb: '#ffe699', orange: '#f4b183', grün: '#a9d18e', blau: '#9dc3e6', grau: GRAU };
const orgText = () => (orgSchrift() ? '#fff' : '#111');
// Das Logo passt in das Feld, ohne verzerrt zu werden
export const logoMass = (b, h) => {
  const f = Math.min((b * 1.6) / LOGO.w, h / LOGO.h);
  return { w: LOGO.w * f, h: LOGO.h * f };
};
const zh = pt => pt * PT * 1.17;
const GRADE = [12, 11.5, 11, 10.5, 10, 9.5, 9, 8.5, 8];
/* q: Stammdaten-Abfrage (text, funk, kontakt), bild(karte,w,h) liefert eine Leinwand, mail und abteilung für Kopf und Fuss */
function baue(doc, q, verzeichnis = null, G = 9) {
  const P = [];
  let s,
    y,
    ML,
    W,
    UNTEN,
    fmtAkt,
    blk = 'seite1',
    titelLauf = '';
  const balken = (4.6 * G) / 9; // Höhe der schwarzen und roten Titelbalken
  const op = o => s.ops.push(o),
    r = (x, y, w, h, f, st, lw = 0.25) => op({ k: 'r', x, y, w, h, f, s: st, lw }),
    t = (x, y, t, pt = G, o = {}) => op({ k: 't', x, y, t, pt, ...o }),
    l = (a, b, c, d, lw = 0.25, f = '#000') => op({ k: 'l', a, b, c, d, lw, f });
  const zone = (y0, y1, feld) => s.zonen.push({ b: blk, f: feld, y0, y1 });
  const zeilenText = (zeilen, x, yy, pt, f) =>
    zeilen.forEach((z, i) =>
      z.forEach(g => t(x + g.x, yy + i * zh(pt) + pt * PT * 0.86, g.t, pt, { b: g.b, c: g.c || f }))
    );
  const T = x => q.text(x ?? '');
  function seite(format = 'a4h') {
    fmtAkt = format;
    const [w, h, m] = FORMATE[format];
    s = { w, h, ops: [], zonen: [], blk };
    P.push(s);
    ML = m;
    W = w - 2 * m;
    UNTEN = h - 19;
    y = m === 25 ? 44.5 : 36;
    const k = m === 25 ? 1 : 0.72;
    op({ k: 'i', x: ML, y: m === 25 ? 11 : 9, w: 16.3 * k, h: 20.2 * k, src: 'logo', ...logoMass(16.3 * k, 20.2 * k) });
    const ky = m === 25 ? 25 : 18;
    t(ML + W, ky, orgName(), 13 * Math.max(k, 0.9), { b: true, a: 'right' });
    t(ML + W, ky + 5, doc.abteilung || 'Einsatzplanung', 11 * Math.max(k, 0.9), { a: 'right' });
    l(ML, ky + 10, ML + W, ky + 10);
  }
  function banner(titel, unter, gross) {
    const h = gross ? 13.4 : 10.8,
      rw = 37.5;
    r(ML, y, W - rw, h, '#000');
    r(ML + W - rw, y, rw, h, Organisation.farbe(zustand.einst.org));
    let pt = gross ? 17 : 14;
    while (pt > 9 && breite(titel, pt, true) > W - rw - 4) pt -= 0.5;
    t(ML + 1.4, y + (gross ? 6.2 : 4.9), titel, pt, { b: true, c: '#fff' });
    if (unter)
      t(
        ML + 1.4,
        y + (gross ? 11.3 : 9.1),
        umbruch(unter, W - rw - 4, gross ? 9.5 : 8.5)[0]
          ?.map(z => z.t)
          .join('') || '',
        gross ? 9.5 : 8.5,
        { c: '#fff' }
      );
    t(ML + W - rw / 2, y + (gross ? 4.2 : 3.6), (doc.etikett || 'Einsatzkonzept').toUpperCase(), 6.8, {
      b: true,
      c: orgText(),
      a: 'center'
    });
    t(ML + W - rw / 2, y + (gross ? 10.4 : 8.8), doc.nr, gross ? 15 : 13.5, { b: true, c: orgText(), a: 'center' });
    zone(y, y + h, 'titel');
    y += h + 1.9;
  }
  const lang = [doc.titel, doc.untertitel].filter(Boolean).join(', ');
  const weiter = () => {
    seite(fmtAkt);
    banner(titelLauf + ' (Fortsetzung)', blk === 'seite1' ? doc.untertitel : lang);
  };
  const platz = h => {
    if (y + h > UNTEN) weiter();
  };
  function funkleiste(rote = []) {
    const f = doc.seite1.funk.map(k => q.funk(k)).filter(Boolean);
    if (!f.length) return;
    platz(6);
    const h = 4.6,
      b0 = 16.5,
      b = (W - b0) / f.length;
    r(ML, y, b0, h, '#000');
    t(ML + b0 / 2, y + 3.3, 'FUNK', 8, { b: true, c: '#fff', a: 'center' });
    f.forEach((c, i) => {
      const rot = rote.includes(c.k),
        x = ML + b0 + i * b,
        f = rot ? '#fff' : '#000';
      r(x, y, b, h, rot ? ROTB : GRAU, '#000');
      let pt = 8;
      while (pt > 5 && breite(c.a + ' ', pt, true) + breite(c.b, pt) > b - 2) pt -= 0.25;
      const w1 = breite(c.a + ' ', pt, true),
        x0 = x + (b - w1 - breite(c.b, pt)) / 2;
      t(x0, y + 3.3, c.a, pt, { b: true, c: f });
      t(x0 + w1, y + 3.3, c.b, pt, { c: f });
    });
    zone(y, y + h, 'funk');
    y += h + 1.9;
  }
  // Ein Abschnitt: Balken und Kasten. Passt er nicht auf die Seite, läuft er auf der nächsten weiter.
  function abschnitt(a, feld) {
    const x0 = a.icon ? ML + 14 : ML,
      ew = W - (a.icon ? 14 : 0),
      teile = [];
    let nr = 0;
    for (const roh of T(a.text).split('\n')) {
      if (!roh.trim()) {
        if (a.art === 'text' && teile.length) teile.push({ h: zh(G) * 0.6 });
        continue;
      }
      let z = roh.trim(),
        art = a.art,
        ein = 0;
      if (/^# /.test(z)) {
        z = z.slice(2);
        art = 'titel';
        nr = 0;
      } else if (/^> /.test(z)) {
        z = z.slice(2);
        art = 'text';
      } else if (/^- /.test(z) && art !== 'text') {
        z = z.slice(2);
        art = 'unter';
      }
      ein = art === 'text' || art === 'titel' ? 1.4 : art === 'unter' ? 12 : 8.3;
      const u = umbruch(z, ew - ein - 1.6, G, art === 'titel'),
        n = art === 'nummern' ? ++nr : 0;
      teile.push({
        h: u.length * zh(G) + (a.art === 'haken' ? 0.35 : 0),
        z(yy) {
          zeilenText(u, x0 + ein, yy, G);
          if (art === 'haken') r(x0 + 1.8, yy + 0.55 * (G / 9), 2.5, 2.5, null, '#000', 0.22);
          if (art === 'punkte') op({ k: 'c', x: x0 + 2.6, y: yy + 1.9 * (G / 9), r: 0.55, f: '#000' });
          if (art === 'nummern') t(x0 + 1.4, yy + G * PT * 0.86, n + '.', G);
          if (art === 'unter') t(x0 + 9, yy + G * PT * 0.86, '–', G);
        }
      });
    }
    if (!teile.length) return;
    const klein = a.icon ? Math.max(0, 9.5 - teile.reduce((n, p) => n + p.h, 0)) : 0;
    let i = 0;
    // Ohne Titel gibt es nur den Kasten
    const bh = T(a.titel).trim() ? balken : 0;
    platz(bh + Math.min(24, teile.reduce((n, p) => n + p.h, 0) + klein + 1.6));
    while (i < teile.length) {
      const y0 = y;
      if (bh) r(ML, y, W, bh, a.farbe === 'rot' ? ROTB : '#000', '#000');
      if (bh) t(ML + 1.4, y + 0.73 * balken, T(a.titel) + (i ? ' (Fortsetzung)' : ''), G, { b: true, c: '#fff' });
      y += bh;
      const k0 = y;
      y += 0.8 + klein / 2;
      do {
        teile[i].z?.(y);
        y += teile[i].h;
        i++;
      } while (i < teile.length && y + teile[i].h < UNTEN - 1);
      y += 0.8 + klein / 2;
      r(ML, k0, W, y - k0, null, '#000');
      if (a.icon) {
        l(ML + 14, k0, ML + 14, y);
        op({ k: 'i', x: ML + 2.75, y: (k0 + y) / 2 - 4.25, w: 8.5, h: 8.5, src: 'icon:' + a.icon });
      }
      zone(y0, y, feld);
      if (i < teile.length) weiter();
      else y += 1.9;
    }
  }
  // Tabelle mit Titelzeile auf jeder Seite. «[]» am Anfang einer Zelle zeichnet ein Kästchen.
  function tabelle({ spalten, zeilen, leer = 0, leerH = 8, minH = 0, fettLetzte, feld, schwarz }) {
    const sum = spalten.reduce((n, c) => n + (+c.b || 1), 0),
      bs = spalten.map(c => ((+c.b || 1) / sum) * W),
      xs = bs.map((b, i) => ML + bs.slice(0, i).reduce((a, c) => a + c, 0)),
      mitKopf = spalten.some(c => c.t);
    const zellen = (z, fett) => {
      let ton = null;
      const c = z.map((v, i) => {
        let txt = T(v),
          box = false;
        const f = txt.match(/^\[(gelb|orange|grün|blau|grau)\] ?/);
        if (f) {
          ton = TON[f[1]];
          txt = txt.slice(f[0].length);
        }
        if (/^\[ ?\]/.test(txt)) {
          box = true;
          txt = txt.replace(/^\[ ?\] ?/, '');
        }
        return { box, u: umbruch(txt, bs[i] - 2.6 - (box ? 4 : 0), G, fett || (schwarz && !i)) };
      });
      c.ton = ton;
      return c;
    };
    const zeichne = (c, h, kopf) => {
      if (c.balken) {
        r(ML, y, W, h, '#000', '#000');
        zeilenText(c.balken, ML + 1.3, y + 0.75, G, '#fff');
        y += h;
        return;
      }
      c.forEach((v, i) => {
        const dunkel = kopf || (schwarz && !i);
        r(xs[i], y, bs[i], h, dunkel ? '#000' : c.ton, '#000');
        zeilenText(v.u, xs[i] + 1.3 + (v.box ? 4 : 0), y + 0.75, G, dunkel ? '#fff' : '#000');
        if (v.box) r(xs[i] + 1.3, y + 1.3, 2.5, 2.5, null, '#000', 0.22);
      });
      y += h;
    };
    const kc =
        mitKopf &&
        zellen(
          spalten.map(c => c.t),
          true
        ),
      hoehe = c => (c.balken ? c.balken.length * zh(G) + 1.5 : Math.max(...c.map(v => v.u.length)) * zh(G) + 1.5),
      kopf = () => kc && zeichne(kc, hoehe(kc), true);
    const alle = [
      ...zeilen.map((z, i) => {
        if (/^# /.test(z[0] || '')) {
          const c = { balken: umbruch(T(z[0].slice(2)), W - 2.6, G, true) };
          return [c, hoehe(c)];
        }
        const c = zellen(
          spalten.map((_, j) => z[j] ?? ''),
          fettLetzte && i === zeilen.length - 1
        );
        return [c, Math.max(minH, hoehe(c))];
      }),
      ...Array.from({ length: leer }, () => [zellen(spalten.map(c => (c.box ? '[]' : ''))), leerH])
    ];
    platz((kc ? hoehe(kc) : 0) + (alle[0]?.[1] || 0));
    let y0 = y;
    kopf();
    for (const [c, h] of alle) {
      if (y + h > UNTEN) {
        zone(y0, y, feld);
        weiter();
        y0 = y;
        kopf();
      }
      zeichne(c, h);
    }
    zone(y0, y, feld);
    y += 1.9;
  }
  function karte(k, h, feld, leg) {
    const b = q.bild(k, W, h);
    if (b) op({ k: 'i', x: ML, y, w: W, h, src: b });
    else {
      r(ML, y, W, h, '#f3f3f3');
      t(ML + W / 2, y + h / 2, k ? 'Karte wird geladen …' : 'Karte fehlt', 10, { c: '#777', a: 'center' });
    }
    const y0 = y;
    y += h;
    const L = k ? legende(k) : [];
    const fuss = T(leg);
    if (L.length) {
      const sp = 5;
      let x = ML + 2,
        yy = y + 0.8;
      const zeilen = [];
      for (const e of L) {
        const w = 9 + breite(e.name, 7.5) + sp;
        if (x + w > ML + W && x > ML + 2) {
          x = ML + 2;
          yy += 5;
        }
        zeilen.push([e, x, yy]);
        x += w;
      }
      for (const [e, x, yy] of zeilen) {
        op({ k: 'i', x, y: yy - 0.2, w: 7.6, h: 4.2, src: 'leg:' + e.key });
        t(x + 9, yy + 2.9, e.name, 7.5);
      }
      y = yy + 4.8;
    }
    r(ML, y0, W, y - y0, null, '#000');
    if (fuss) {
      const u = umbruch(fuss, W, 7.5);
      zeilenText(u, ML, y + 0.8, 7.5);
      y += 0.8 + u.length * zh(7.5);
    }
    zone(y0, y, feld);
    y += 1.9;
  }
  // Link zum Scannen, zum Beispiel ein Erklärvideo
  function qrFeld(o) {
    const url = o.link?.trim();
    if (!qrCode(url)) return;
    platz(21);
    const y0 = y;
    op({ k: 'i', x: ML, y, w: 19, h: 19, src: 'qr:' + url });
    t(ML + 22, y + 8, T(o.linkText) || 'Mehr dazu', G, { b: true });
    t(
      ML + 22,
      y + 12.5,
      umbruch(url, W - 24, 8)[0]
        .map(z => z.t)
        .join(''),
      8,
      { c: '#0050a0' }
    );
    op({ k: 'v', x: ML, y, w: W, h: 19, url });
    y += 20.9;
    zone(y0, y, 'link');
  }
  // Karte so hoch wie möglich, aber alles auf einer Seite, wenn das geht
  function mitKarte(hoch, tief, f) {
    const n = P.length,
      merk = () => {
        P.length = n;
      };
    for (let h = hoch; h >= tief; h -= 4) {
      f(h);
      if (P.length === n + 1) return;
      merk();
    }
    f(hoch);
  }
  /* Seite 1 */
  const S1 = doc.seite1,
    frei = doc.freigabe;
  titelLauf = doc.titel;
  mitKarte(S1.karte ? +S1.hoehe || 71 : 0, S1.karte ? (G > 9 ? +S1.hoehe || 71 : 44) : 0, h => {
    seite();
    banner(doc.titel || 'Ohne Titel', doc.untertitel, true);
    const st = [
        ['Stand ' + datumCH(doc.stand)],
        ['Version ' + doc.version],
        [frei ? 'Freigegeben: ' + frei.name : 'Entwurf, nicht freigegeben', !frei],
        ['Prüfen bis: ' + (datumCH(doc.pruefen) || 'offen')]
      ],
      sb = [0.218, 0.218, 0.31, 0.254];
    let x = ML;
    st.forEach(([a, gelb], i) => {
      r(x, y, sb[i] * W, 4.6, gelb ? '#ffed00' : null, '#000');
      t(x + 1.3, y + 3.3, a, 8, { b: gelb });
      x += sb[i] * W;
    });
    zone(y, y + 4.6, 'dok');
    y += 6.5;
    if (h) karte(S1.karte, h, 'karte', S1.legende);
    const kz = S1.kennzahlen.filter(k => k.t || k.w);
    if (kz.length) {
      const b = W / kz.length,
        u = kz.map(k => umbruch(T(k.w), b - 2.6, 12, true)),
        hh = 4.4 + Math.max(...u.map(z => z.length)) * zh(12) + 0.8;
      platz(hh);
      kz.forEach((k, i) => {
        r(ML + i * b, y, b, hh, null, '#000');
        t(ML + i * b + 1.3, y + 3, T(k.t), 7, { c: '#666' });
        zeilenText(u[i], ML + i * b + 1.3, y + 4, 12);
      });
      zone(y, y + hh, 'kennzahlen');
      y += hh + 1.9;
    }
    funkleiste(S1.funkRot ? [S1.eigen] : []);
    const c = q.kontakt(S1.kontakt);
    if (c) {
      platz(10);
      r(ML, y, W, 8.6, null, '#000');
      l(ML + 14, y, ML + 14, y + 8.6);
      op({ k: 'i', x: ML + 4, y: y + 1.3, w: 6, h: 6, src: 'icon:buch' });
      const tw = breite(c.b, 15, true);
      zeilenText(umbruch(c.a, W - 20 - tw, G).slice(0, 2), ML + 16, y + (breite(c.a, G) > W - 20 - tw ? 0.4 : 2.4), G);
      t(ML + W - 1.8, y + 6.2, c.b, 15, { b: true, a: 'right' });
      zone(y, y + 8.6, 'kontakt');
      y += 10.5;
    }
    const zl = S1.zeilen.filter(z => z.text?.trim()),
      uebersicht = () =>
        zl.length &&
        tabelle({ spalten: [{ b: 20 }, { b: 80 }], zeilen: zl.map(z => [z.t, z.text]), schwarz: true, feld: 'zeilen' });
    // Auf dem Merkblatt steht der Auslöser vor dem Vorgehen
    if (doc.schluss.ohne) uebersicht();
    S1.abschnitte.forEach((a, i) => abschnitt(a, 'a' + i));
    if (!doc.schluss.ohne) uebersicht();
    if (S1.inhalt) {
      const E = [
          ...doc.bausteine.filter(b => b.titel.trim()),
          ...(doc.schluss.ohne ? [] : [{ id: 'schluss', titel: 'Abschluss und Dokumentkontrolle' }])
        ],
        hh = Math.ceil(E.length / 2);
      if (E.length) {
        platz(5 + hh * zh(8.5));
        t(ML, y + 3.2, 'Inhalt', G, { b: true });
        const y0 = y;
        y += 4.6;
        E.forEach((b, i) => {
          const sp = i < hh ? 0 : 1,
            yy = y + (i % hh) * zh(8.5) * 1.05,
            x = ML + sp * (W / 2 + 2),
            w = W / 2 - 2,
            n = verzeichnis?.[b.id];
          t(x, yy + 2.7, (umbruch(T(b.titel), w - 8, 8.5)[0] || []).map(g => g.t).join(''), 8.5);
          if (n) {
            t(x + w, yy + 2.7, String(n), 8.5, { a: 'right' });
            op({ k: 'v', x, y: yy, w, h: zh(8.5), seite: n });
          }
        });
        y += hh * zh(8.5) * 1.05;
        zone(y0, y, 'inhalt');
        y += 1.9;
      }
    }
    qrFeld(S1);
  });
  /* Bausteine */
  const ziel = {};
  for (const b of doc.bausteine) {
    blk = b.id;
    if (b.titel.trim()) titelLauf = T(b.titel);
    const anfang = (fmt = 'a4h', h = 0) => {
      if (b.neueSeite !== false || fmt !== fmtAkt) {
        seite(fmt);
        banner(titelLauf, lang);
      } else if (b.titel.trim()) {
        platz(Math.max(24, h + 12)); // Titel und Karte bleiben beisammen
        y += 2;
        const u = umbruch(titelLauf, W, 12, true);
        zeilenText(u, ML, y, 12);
        zone(y, y + u.length * zh(12), 'titel');
        y += u.length * zh(12) + 1.5;
      }
      ziel[b.id] = P.length;
    };
    const inhalt = h => {
      anfang(b.format, h);
      if (b.funk) funkleiste(b.rot || [doc.seite1.eigen]);
      if (b.typ === 'karte')
        karte(
          b.karte,
          Math.max(40, UNTEN - y - 8 - (b.karte ? Math.ceil(legende(b.karte).length / 5) * 5 : 0)),
          'karte',
          b.legende
        );
      else if (h) {
        platz(h);
        karte(b.karte, h, 'karte', b.legende);
      }
      if (b.einleitung) {
        const u = umbruch(T(b.einleitung), W, G);
        platz(u.length * zh(G) + 1);
        zeilenText(u, ML, y, G);
        zone(y, y + u.length * zh(G), 'einleitung');
        y += u.length * zh(G) + 1.9;
      }
      if (b.typ === 'tabelle') tabelle({ ...b, feld: 'zeilen' });
      if (b.typ === 'bilder') {
        const n = +b.spalten || 1,
          bw = (W - (n - 1) * 4) / n;
        for (let i = 0; i < b.bilder.length; i += n) {
          const reihe = b.bilder.slice(i, i + n).map(p => {
              const v = p.karte?.bg?.v || 0.6,
                w = Math.min(bw, (+b.hoehe || (n === 1 ? 115 : 85)) / v);
              return { p, w, h: w * v, u: umbruch(T(p.text), bw, G) };
            }),
            hh = Math.max(...reihe.map(p => p.h)),
            th = Math.max(...reihe.map(p => (p.p.text ? p.u.length : 0))) * zh(G);
          platz(hh + th + 3);
          const oben = b.textOben && th ? th + 0.8 : 0,
            ab = (bw - 0) / 2;
          reihe.forEach((p, j) => {
            const x0 = ML + j * (bw + 4),
              x = x0 + ab - p.w / 2,
              c = q.bild(p.p.karte, p.w, p.h);
            if (c) op({ k: 'i', x, y: y + oben, w: p.w, h: p.h, src: c });
            r(x, y + oben, p.w, p.h, c ? null : '#f3f3f3', '#000');
            if (p.p.text) zeilenText(p.u, x0, oben ? y : y + hh + 1, G);
          });
          zone(y, y + hh + th, 'bilder');
          y += hh + th + 4;
        }
      }
      (b.abschnitte || []).forEach((a, i) => abschnitt(a, 'a' + i));
      qrFeld(b);
    };
    if (b.typ === 'blatt' && b.karte)
      b.neueSeite === false ? inhalt(+b.hoehe || 80) : mitKarte(+b.hoehe || 94, Math.min(56, +b.hoehe || 56), inhalt);
    else inhalt(0);
  }
  /* Abschluss */
  if (!doc.schluss.ohne) {
    blk = 'schluss';
    titelLauf = 'Abschluss und Dokumentkontrolle';
    seite();
    ziel.schluss = P.length;
    banner(titelLauf, lang);
    doc.schluss.abschnitte.forEach((a, i) => abschnitt(a, 'a' + i));
    y += 3;
    tabelle({
      spalten: [
        { t: 'Version', b: 15.5 },
        { t: 'Datum', b: 15.5 },
        { t: 'Änderung', b: 53.5 },
        { t: 'Visum', b: 15.5 }
      ],
      zeilen: doc.schluss.versionen.map(v => [v.v, datumCH(v.d), v.t, v.visum || '']),
      feld: 'versionen'
    });
    tabelle({
      spalten: [{ b: 20.5 }, { b: 29.5 }, { b: 20.5 }, { b: 29.5 }],
      zeilen: [
        ['Gezeichnet', doc.gezeichnet, 'Prüfen bis', datumCH(doc.pruefen)],
        ['Freigabe', frei ? `${frei.name}, ${datumCH(frei.datum)}` : 'offen', 'Ablage / Fahrzeuge', doc.ablage]
      ],
      feld: 'dok'
    });
  }
  P.forEach((p, i) => {
    s = p;
    const m = p.w === 210 ? 25 : 18,
      x1 = p.w - m,
      yf = p.h - 14;
    l(m, yf, x1, yf);
    t(m, yf + 3.4, `${datumCH(doc.stand)} | V ${doc.version}${frei ? '' : ' | Entwurf'}`, 8);
    t(p.w / 2, yf + 3.4, `Seite ${i + 1} von ${P.length}`, 8, { a: 'center' });
    t(x1, yf + 3.4, q.mail || '', 8, { a: 'right' });
    if (hinweis()) t(p.w / 2, yf + 6.8, hinweis(), 7, { a: 'center', c: '#5a5a5a' });
  });
  return { seiten: P, ziel };
}
export const seitenBauen = (doc, q) => {
  // Ein Merkblatt hat nur eine Seite: die grösste Schrift, mit der alles darauf passt
  const leer = { ...q, bild: () => null },
    G =
      (doc.schluss.ohne && !doc.bausteine.length && GRADE.find(g => baue(doc, leer, null, g).seiten.length === 1)) || 9;
  const a = baue(doc, q, null, G);
  return doc.seite1.inhalt ? baue(doc, q, a.ziel, G) : a;
};
/* Ausgabe auf Leinwand und in PDF */
export function malSeite(c, p, k, bildVon) {
  c.width = Math.round(p.w * k);
  c.height = Math.round(p.h * k);
  const x = c.getContext('2d');
  x.fontKerning = 'none';
  x.imageSmoothingQuality = 'high';
  x.fillStyle = '#fff';
  x.fillRect(0, 0, c.width, c.height);
  x.scale(k, k);
  for (const o of p.ops) {
    if (o.k === 'r') {
      if (o.f) {
        x.fillStyle = o.f;
        x.fillRect(o.x, o.y, o.w, o.h);
      }
      if (o.s) {
        x.strokeStyle = o.s;
        x.lineWidth = o.lw;
        x.strokeRect(o.x, o.y, o.w, o.h);
      }
    } else if (o.k === 'l') {
      x.strokeStyle = o.f;
      x.lineWidth = o.lw;
      x.beginPath();
      x.moveTo(o.a, o.b);
      x.lineTo(o.c, o.d);
      x.stroke();
    } else if (o.k === 'c') {
      x.fillStyle = o.f;
      x.beginPath();
      x.arc(o.x, o.y, o.r, 0, 7);
      x.fill();
    } else if (o.k === 't') {
      x.save();
      x.translate(o.x, o.y);
      const f = (o.pt * PT) / 100;
      x.scale(f, f);
      x.font = `${o.b ? 'bold ' : ''}100px EK`;
      x.textAlign = o.a || 'left';
      x.fillStyle = o.c || '#000';
      x.fillText(o.t, 0, 0);
      x.restore();
    } else if (o.k === 'i') {
      const b = bildVon(o.src);
      if (b) x.drawImage(b, o.x, o.y, o.w, o.h);
    }
  }
}
export function pdfBauen(doc, seiten, bildVon) {
  const d = new jsPDF({ unit: 'mm', format: [seiten[0].w, seiten[0].h], compress: true });
  for (const [s, b] of Object.entries(FONT)) {
    d.addFileToVFS(s + '.ttf', b);
    d.addFont(s + '.ttf', 'EK', s);
  }
  d.setProperties({ title: `${doc.nr} ${doc.titel}`, author: orgName(), subject: 'Einsatzkonzept' });
  const namen = new Map();
  seiten.forEach((p, i) => {
    if (i) d.addPage([p.w, p.h], p.w > p.h ? 'l' : 'p');
    for (const o of p.ops) {
      if (o.k === 'r') {
        if (o.f) d.setFillColor(o.f);
        if (o.s) {
          d.setDrawColor(o.s);
          d.setLineWidth(o.lw);
        }
        if (o.f || o.s) d.rect(o.x, o.y, o.w, o.h, o.f && o.s ? 'FD' : o.f ? 'F' : 'S');
      } else if (o.k === 'l') {
        d.setDrawColor(o.f);
        d.setLineWidth(o.lw);
        d.line(o.a, o.b, o.c, o.d);
      } else if (o.k === 'c') {
        d.setFillColor(o.f);
        d.circle(o.x, o.y, o.r, 'F');
      } else if (o.k === 't') {
        d.setFont('EK', o.b ? 'bold' : 'normal');
        d.setFontSize(o.pt);
        d.setTextColor(o.c || '#000000');
        const w = o.a ? breite(o.t, o.pt, o.b) : 0;
        d.text(o.t, o.x - (o.a === 'right' ? w : o.a === 'center' ? w / 2 : 0), o.y);
      } else if (o.k === 'v') {
        if (o.url) d.link(o.x, o.y, o.w, o.h, { url: o.url });
        else if (o.seite <= seiten.length) d.link(o.x, o.y, o.w, o.h, { pageNumber: o.seite });
      } else if (o.k === 'i') {
        const b = bildVon(o.src);
        if (!b) continue;
        if (!namen.has(o.src)) namen.set(o.src, 'b' + namen.size);
        const foto = o.src[0] === '#';
        d.addImage(
          foto ? b.toDataURL('image/jpeg', 0.9) : b,
          foto ? 'JPEG' : 'PNG',
          o.x,
          o.y,
          o.w,
          o.h,
          namen.get(o.src),
          'FAST'
        );
      }
    }
  });
  return d;
}

export function einrichten() {
  mess.fontKerning = 'none';
}
