/* ---------- Übersicht, Vergleich, Rückmeldungen, Mappe, Einsatzansicht ---------- */
import { gehoertNachOben } from './vorlagen.js';
import { hinweis, hinweisAuf } from '../gemeinsam/lizenz.js';
import { kopf } from './aufbau.js';
import { alsMarkdown } from './ausgabe.js';
import { selbst } from './bearbeiten.js';
import { datei } from './bestand.js';
import { rahmen } from './formular.js';
import { pdfDatei } from './freigabe.js';
import {
  $,
  FONT,
  datumCH,
  el,
  frage,
  herunterladen,
  heute,
  ichBin,
  jsPDF,
  knopf,
  lauf,
  melde,
  neueId
} from './grund.js';
import { bildVon, fertig, malKarte } from './karte/bild.js';
import { bildLaden } from './karte/grundkarten.js';
import { ROTB } from './farben.js';
import { breite, logoMass, pdfBauen, seitenBauen, stuecke, umbruch } from './seiten.js';
import { abfrage, eintrag, wert } from './stammwerte.js';
import { stand } from './uebersicht.js';
import { seiten } from './vorschau.js';
import { zustand } from './zustand.js';
import { orgName } from '../teile/organisation.js';

export const inTagen = n => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.toLocaleDateString('sv');
};
export const offeneRm = d => (d.rueckmeldungen || []).filter(r => !r.ok).length;
/* QR-Code, nur für echte Webadressen */
const qrs = new Map();
export function qrCode(url) {
  if (!/^https?:\/\/\S+\.\S+/.test(url || '')) return null;
  if (!qrs.has(url)) {
    let c = null;
    try {
      const q = qrcode(0, 'M');
      q.addData(url);
      q.make();
      const n = q.getModuleCount(),
        f = 8;
      c = el('canvas', { width: (n + 4) * f, height: (n + 4) * f });
      const x = c.getContext('2d');
      x.fillStyle = '#fff';
      x.fillRect(0, 0, c.width, c.height);
      x.fillStyle = '#000';
      for (let i = 0; i < n; i++)
        for (let j = 0; j < n; j++) if (q.isDark(i, j)) x.fillRect((j + 2) * f, (i + 2) * f, f, f);
    } catch {
      /* zu lange Adresse */
    }
    qrs.set(url, c);
  }
  return qrs.get(url);
}
/* Schreibregeln aus der Checklisten-Praxis: kurze Listen, kurze Schritte, Warnung vor dem Schritt */
export function tipps(d, p) {
  const zeilen = a => a.text.split('\n').filter(z => z.trim() && !/^[#>] /.test(z)),
    rein = t =>
      abfrage(d)
        .text(t)
        .replace(/\*\*|!!/g, '');
  const s = d.seite1.abschnitte.findIndex(a => /^Sofort/i.test(a.titel));
  if (s >= 0 && zeilen(d.seite1.abschnitte[s]).length > 9)
    p(
      'seite1',
      'a' + s,
      `Tipp: ${zeilen(d.seite1.abschnitte[s]).length} Sofortmassnahmen sind viel. Bis 9 bleibt es übersichtlich.`
    );
  for (const [b, n, l] of [
    ['seite1', 'Seite 1', d.seite1.abschnitte],
    ...d.bausteine.map(b => [b.id, b.titel || 'Baustein ohne Titel', b.abschnitte || []])
  ]) {
    l.forEach((a, i) => {
      if (['haken', 'nummern'].includes(a.art))
        for (const z of zeilen(a))
          if (rein(z).length > 150)
            p(b, 'a' + i, `Tipp: ${n}, «${rein(z).slice(0, 45)} …» ist lang. Besser in zwei Schritte teilen.`);
    });
    const w = l.findIndex(a => /^Sicherheit/i.test(a.titel)),
      t = l.findIndex(a => /^Was/i.test(a.titel));
    if (b !== 'seite1' && w > t && t >= 0)
      p(b, 'a' + w, `Tipp: ${n}: Die Sicherheit steht nach den Schritten. Besser davor.`);
  }
  if (!d.schluss.ohne && !d.seite1.abschnitte.some(a => /^Sicherheit/i.test(a.titel) && a.text.trim()))
    p('seite1', 'a0', 'Tipp: Auf Seite 1 steht nichts zur Sicherheit.');
}
/* Vergleich mit der letzten Freigabe, zeilenweise */
export function klartext(d) {
  const r = [],
    t = abfrage(d).text,
    p = (o, s) =>
      String(s ?? '')
        .split('\n')
        .forEach(z => {
          z = t(z).trim();
          if (z && z !== '[]') r.push([o, z]);
        }),
    S = d.seite1,
    A = (o, l) =>
      l.forEach(a => {
        p(o, a.titel);
        p(o, a.text);
      }),
    karten = (o, k) => {
      if (k)
        p(
          o,
          'Karte oder Bild: ' +
            k.el.length +
            ' Zeichen, ' +
            pruefzahl(JSON.stringify([k.e, k.n, k.b, k.basis, k.bg?.id, k.el]))
        );
    };
  p('Titel', d.titel);
  p('Titel', d.untertitel);
  karten('Seite 1', S.karte);
  S.kennzahlen.forEach(z => p('Seite 1', z.t + ': ' + z.w));
  S.funk.forEach(f => {
    const e = eintrag(f, d);
    if (e) p('Funk', wert(e));
  });
  if (S.kontakt) {
    const e = eintrag(S.kontakt, d);
    if (e) p('Kontakt', wert(e));
  }
  A('Seite 1', S.abschnitte);
  S.zeilen.forEach(z => p('Seite 1', z.t + ': ' + z.text.replace(/\n/g, ' ')));
  let n = '';
  for (const b of d.bausteine) {
    n = b.titel || n || 'Seite 1';
    p(n, b.titel);
    p(n, b.einleitung);
    karten(n, b.karte);
    p(n, b.legende);
    (b.bilder || []).forEach(x => {
      karten(n, x.karte);
      p(n, x.text);
    });
    if (b.zeilen) {
      p(n, b.spalten.map(c => c.t).join(' | '));
      b.zeilen.forEach(z => {
        if (z.some(v => v && v !== '[]'))
          p(
            n,
            z
              .filter(v => v !== '[]')
              .join(' | ')
              .replace(/\n/g, ' ')
          );
      });
    }
    A(n, b.abschnitte || []);
    p(n, b.link);
  }
  if (!d.schluss.ohne) A('Abschluss', d.schluss.abschnitte);
  p('Abschluss', 'Ablage: ' + d.ablage);
  return r;
}
const pruefzahl = s => {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return h.toString(36);
};
function unterschied(alt, neu) {
  const z = new Map();
  for (const x of alt) {
    const k = x.join('\u0001');
    z.set(k, (z.get(k) || 0) + 1);
  }
  const dazu = neu.filter(x => {
      const k = x.join('\u0001'),
        n = z.get(k);
      if (n) {
        z.set(k, n - 1);
        return false;
      }
      return true;
    }),
    weg = alt.filter(x => {
      const k = x.join('\u0001'),
        n = z.get(k);
      if (n) {
        z.set(k, n - 1);
        return true;
      }
      return false;
    });
  return { dazu, weg };
}
export function aenderungsListe(d) {
  if (!d.vergleich) return [];
  const { dazu, weg } = unterschied(d.vergleich.l, klartext(d)),
    schoen = t => (t.startsWith('Karte oder Bild: ') ? 'Karte oder Bild geändert' : t.replace(/\*\*|!!/g, '')),
    orte = [...new Set([...weg, ...dazu].map(x => x[0]))];
  return [
    el(
      'b',
      {},
      dazu.length + weg.length
        ? `Geändert seit Version ${d.vergleich.v}`
        : `Kein Unterschied zu Version ${d.vergleich.v}`
    ),
    ...orte.flatMap(o => [
      ...weg
        .filter(x => x[0] === o && !x[1].startsWith('Karte oder Bild: '))
        .map(x => el('p', { className: 'diff weg' }, el('small', {}, o), schoen(x[1]))),
      ...dazu.filter(x => x[0] === o).map(x => el('p', { className: 'diff' }, el('small', {}, o), schoen(x[1]))),
      ...(weg.some(x => x[0] === o && x[1].startsWith('Karte oder Bild: ')) &&
      !dazu.some(x => x[0] === o && x[1].startsWith('Karte oder Bild: '))
        ? [el('p', { className: 'diff weg' }, el('small', {}, o), 'Karte oder Bild')]
        : [])
    ])
  ];
}
/* Rückmeldungen: gehören zum Konzept, ändern aber weder Freigabe noch Version */
async function rmSpeichern() {
  zustand.offen = true;
  await selbst.jetzt();
  rmZeigen();
  kopf();
}
function rmZeigen() {
  const l = (zustand.doc.rueckmeldungen ||= []);
  $('rm-liste').replaceChildren(
    ...(l.length
      ? [...l]
          .sort((a, b) => !!a.ok - !!b.ok || b.d.localeCompare(a.d))
          .map(r =>
            el(
              'div',
              { className: 'rm' + (r.ok ? ' ok' : '') },
              el('p', {}, el('small', {}, [r.a, datumCH(r.d), r.von].filter(Boolean).join(', ')), r.t),
              el(
                'label',
                { className: 'ck' },
                el('input', {
                  type: 'checkbox',
                  checked: !!r.ok,
                  onchange: lauf(async e => {
                    r.ok = e.target.checked;
                    await rmSpeichern();
                  })
                }),
                'erledigt'
              ),
              knopf(
                '×',
                lauf(async () => {
                  if (!(await frage('Diese Rückmeldung löschen?', 'Löschen'))) return;
                  zustand.doc.rueckmeldungen = l.filter(x => x !== r);
                  await rmSpeichern();
                }),
                { className: 'klein', ariaLabel: 'Rückmeldung löschen' }
              )
            )
          )
      : [el('p', {}, 'Noch keine Rückmeldungen.')])
  );
}
/* Mehrere Konzepte in einem PDF, vorne ein Verzeichnis mit Links */
async function mappe() {
  const l = zustand.listeAkt.slice(),
    alle = [],
    start = [];
  zustand.fertigMax = 5000;
  try {
    for (const k of l) {
      melde(`${k.nr} wird gezeichnet …`);
      await new Promise(r => setTimeout(r));
      const d = JSON.parse(await zustand.ablage.lies(datei(k.nr)));
      await Promise.all(Object.entries(d.bilder || {}).map(([id, u]) => bildLaden(id, u)));
      start.push(alle.length);
      for (const s of seitenBauen(d, abfrage(d)).seiten)
        alle.push({
          ...s,
          ops: s.ops.map(o => (o.k === 'v' && o.seite ? { ...o, seite: o.seite + start.at(-1) } : o))
        });
    }
    const vor = Math.ceil(l.length / 28),
      deck = Array.from({ length: vor }, () => ({ w: 210, h: 297, ops: [], zonen: [] }));
    deck.forEach((s, i) => {
      const t = (x, y, t, pt, o = {}) => s.ops.push({ k: 't', x, y, t, pt, ...o });
      s.ops.push(
        { k: 'i', x: 25, y: 11, src: 'logo', ...logoMass(16.3, 20.2) },
        { k: 'r', x: 25, y: 44.5, w: 160, h: 13.4, f: '#000' }
      );
      t(185, 25, orgName(), 13, { b: true, a: 'right' });
      t(185, 30, 'Einsatzplanung', 11, { a: 'right' });
      t(27, 53, 'Einsatzkonzepte', 17, { b: true, c: '#fff' });
      t(183, 53, 'Stand ' + datumCH(heute()), 9, { c: '#fff', a: 'right' });
      if (hinweis()) t(105, 289.8, hinweis(), 7, { a: 'center', c: '#5a5a5a' });
      l.slice(i * 28, i * 28 + 28).forEach((k, j) => {
        const y = 66 + j * 7.4,
          n = start[i * 28 + j] + vor + 1,
          [st] = stand(k);
        t(25, y, k.nr, 10, { b: true, c: ROTB });
        const n1 = [k.titel, k.untertitel].filter(Boolean).join(', ');
        let pt = 10;
        while (pt > 6.5 && breite(n1, pt) > 92) pt -= 0.25;
        t(
          43,
          y,
          umbruch(n1, 92, pt)[0]
            .map(z => z.t)
            .join(''),
          pt
        );
        t(137, y, `V ${k.version}, ${st}`, 8, { c: st === 'Freigegeben' ? '#111' : ROTB });
        t(185, y, String(n), 10, { a: 'right' });
        s.ops.push(
          { k: 'l', a: 25, b: y + 2, c: 185, d: y + 2, lw: 0.15, f: '#aaa' },
          { k: 'v', x: 25, y: y - 4, w: 160, h: 6, seite: n }
        );
      });
    });
    const s = [
      ...deck,
      ...alle.map(p => ({ ...p, ops: p.ops.map(o => (o.k === 'v' && o.seite ? { ...o, seite: o.seite + vor } : o)) }))
    ];
    herunterladen(
      pdfBauen({ nr: 'Mappe', titel: 'Einsatzkonzepte' }, s, bildVon).output('blob'),
      `Einsatzkonzepte_Mappe_${heute()}.pdf`
    );
    melde(`Mappe mit ${l.length} Konzepten und ${s.length} Seiten erstellt.`);
  } finally {
    zustand.fertigMax = 60;
    fertig.clear();
  }
}
function blattPdf() {
  const s = seitenBauen(zustand.doc, abfrage(zustand.doc))
    .seiten.filter(p => p.zonen.some(z => z.b === zustand.wahl))
    .map(p => ({ ...p, ops: p.ops.filter(o => o.k !== 'v' || o.url) }));
  if (!s.length) throw new Error('Zu dieser Auswahl gibt es kein Blatt.');
  herunterladen(
    pdfBauen(zustand.doc, s, bildVon).output('blob'),
    pdfDatei().replace(/\.pdf$/, `_Seite_${seiten.findIndex(p => p.zonen.some(z => z.b === zustand.wahl)) + 1}.pdf`)
  );
}
/* Einsatzansicht: gross, zum Antippen, mit Uhrzeit. Der Stand bleibt auf diesem Gerät, bis man neu beginnt. */
let EI = null,
  eiUhr;
export const jetzt = () => new Date().toLocaleTimeString('de-CH', { hour: '2-digit', minute: '2-digit' }),
  eiSchluessel = () => 'einsatz-' + zustand.doc.nr,
  eiSpeichern = () => localStorage.setItem(eiSchluessel(), JSON.stringify(EI));
const eiNeu = () => ({
  v: zustand.doc.version,
  start: new Date().toLocaleString('de-CH', { dateStyle: 'short', timeStyle: 'short' }),
  ok: {},
  log: []
});
function eiBlaetter() {
  const r = [{ id: 'seite1', titel: 'Seite 1', teile: [zustand.doc.seite1] }];
  for (const b of zustand.doc.bausteine) {
    if (gehoertNachOben(b)) r.at(-1).teile.push(b);
    else r.push({ id: b.id, titel: abfrage(zustand.doc).text(b.titel) || 'Ohne Titel', teile: [b] });
  }
  if (!zustand.doc.schluss.ohne)
    r.push({ id: 'schluss', titel: 'Abschluss', teile: [{ abschnitte: zustand.doc.schluss.abschnitte }] });
  return r;
}
function eiFett(t) {
  return stuecke(abfrage(zustand.doc).text(t)).map(s =>
    s.b ? el('b', { style: s.c ? 'color:' + s.c : '' }, s.t) : s.t
  );
}
// Alle Punkte zum Abhaken eines Blatts: Schlüssel und Text
function eiPunkte(B) {
  const r = [];
  B.teile.forEach((o, i) => {
    (o.abschnitte || []).forEach((a, j) => {
      if (['haken', 'nummern'].includes(a.art))
        a.text.split('\n').forEach((z, n) => {
          if (z.trim() && !/^[#>-] /.test(z.trim())) r.push([`${B.id}.${i}.a${j}.${n}`, z.trim()]);
        });
    });
    (o.zeilen || []).forEach((z, n) => {
      if (Array.isArray(z) && z.some(v => /^\[ ?\]/.test(v)))
        r.push([`${B.id}.${i}.z${n}`, z.filter(v => v && !/^\[ ?\]/.test(v)).join(', ')]);
    });
  });
  return r;
}
function eiZeichnen() {
  const B = eiBlaetter();
  if (!B.some(b => b.id === EI.blatt)) EI.blatt = 'seite1';
  const b = B.find(b => b.id === EI.blatt),
    q = abfrage(zustand.doc),
    I = [];
  $('ei-nav').replaceChildren(
    ...B.map(x => {
      const p = eiPunkte(x),
        n = p.filter(([k]) => EI.ok[k]).length;
      return el(
        'button',
        {
          type: 'button',
          ariaCurrent: String(x === b),
          onclick() {
            EI.blatt = x.id;
            eiSpeichern();
            eiZeichnen();
            $('ei-inhalt').scrollTop = 0;
          }
        },
        x.titel,
        p.length ? el('small', {}, `${n} von ${p.length} erledigt`) : null
      );
    })
  );
  const bild = (k, v) => {
      const c = el('canvas', { width: 1500, height: Math.round(1500 * v) });
      malKarte(c.getContext('2d'), k, c.width, c.height, 1500 / 160);
      I.push(c);
    },
    schritt = (k, t) => {
      const z = EI.ok[k];
      return el(
        'button',
        {
          type: 'button',
          className: 'schritt' + (z ? ' ok' : ''),
          ariaPressed: String(!!z),
          onclick() {
            const text = abfrage(zustand.doc)
              .text(t)
              .replace(/\*\*|!!/g, '');
            if (EI.ok[k]) {
              delete EI.ok[k];
              EI.log.push([jetzt(), 'Zurückgenommen: ' + text, b.titel]);
            } else {
              EI.ok[k] = jetzt();
              EI.log.push([EI.ok[k], text, b.titel]);
            }
            eiSpeichern();
            const s = $('ei-inhalt').scrollTop;
            eiZeichnen();
            $('ei-inhalt').scrollTop = s;
          }
        },
        el('i', {}, z ? '✓' : ''),
        el('span', {}, ...eiFett(t)),
        z ? el('b', {}, z) : null
      );
    };
  b.teile.forEach((o, i) => {
    if (o.karte?.bg) bild(o.karte, o === zustand.doc.seite1 ? rahmen() : o.typ === 'karte' ? o.karte.bg.v : rahmen(o));
    if (o === zustand.doc.seite1) {
      const f = o.funk.map(k => q.funk(k)).filter(Boolean);
      if (f.length) I.push(el('h3', {}, 'Funk'), el('p', { className: 'p' }, f.map(wert).join('   |   ')));
      const c = q.kontakt(o.kontakt);
      if (c) I.push(el('h3', {}, 'Kontakt'), el('p', { className: 'p grosskontakt' }, wert(c)));
    }
    if (o.einleitung) I.push(el('p', {}, ...eiFett(o.einleitung)));
    for (const p of o.bilder || []) {
      I.push(el('p', {}, ...eiFett(p.text)));
      if (p.karte?.bg) bild(p.karte, p.karte.bg.v);
    }
    (o.abschnitte || []).forEach((a, j) => {
      if (!a.text.trim()) return;
      I.push(el('h3', { className: a.farbe === 'rot' ? 'rot' : '' }, q.text(a.titel)));
      a.text.split('\n').forEach((z, n) => {
        z = z.trim();
        if (!z) return;
        const frei = /^[#>-] /.test(z);
        I.push(
          !frei && ['haken', 'nummern'].includes(a.art)
            ? schritt(`${b.id}.${i}.a${j}.${n}`, z)
            : el(
                'p',
                { className: 'p' },
                ...(z[0] === '#' && frei ? [el('b', {}, q.text(z.slice(2)))] : eiFett(frei ? z.slice(2) : z))
              )
        );
      });
    });
    if (o === zustand.doc.seite1)
      for (const z of o.zeilen)
        if (z.text.trim())
          I.push(el('h3', {}, z.t), el('p', { className: 'p', style: 'white-space:pre-line' }, ...eiFett(z.text)));
    if (o.typ === 'tabelle') {
      const voll = o.zeilen.map((z, n) => [z, n]).filter(([z]) => z.some(v => v && v !== '[]'));
      if (voll.length)
        I.push(
          el(
            'h3',
            {},
            o.spalten
              .filter(c => !c.box)
              .map(c => c.t)
              .filter(Boolean)
              .join(' | ') || 'Tabelle'
          )
        );
      for (const [z, n] of voll) {
        const t = z
          .filter(v => v && !/^\[ ?\]/.test(v))
          .join('  |  ')
          .replace(/\[(gelb|orange|grün|blau|grau)\] ?/g, '')
          .replace(/^# /, '');
        I.push(
          z.some(v => /^\[ ?\]/.test(v)) ? schritt(`${b.id}.${i}.z${n}`, t) : el('p', { className: 'p' }, ...eiFett(t))
        );
      }
    }
  });
  $('ei-inhalt').replaceChildren(...I);
  $('ei-log').replaceChildren(
    ...[...EI.log]
      .reverse()
      .map(([z, t, o]) => el('li', {}, el('b', {}, z + ' '), t, o ? el('small', { className: 'unter' }, o) : null))
  );
}
function einsatz() {
  let alt = null;
  try {
    alt = JSON.parse(localStorage.getItem(eiSchluessel()));
  } catch {
    /* beschädigt: neu beginnen */
  }
  EI = alt && alt.v === zustand.doc.version && alt.log ? alt : eiNeu();
  $('ei-nr').textContent = zustand.doc.nr;
  $('ei-titel').textContent = [zustand.doc.titel, zustand.doc.untertitel].filter(Boolean).join(', ');
  const [s, f] = stand(zustand.doc);
  $('ei-stand').textContent = s;
  $('ei-stand').className = 'marke ' + f;
  eiZeichnen();
  const u = () => ($('ei-uhr').textContent = jetzt());
  u();
  clearInterval(eiUhr);
  eiUhr = setInterval(u, 5000);
  $('d-einsatz').showModal();
}
function eiPdf() {
  const d = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  for (const [s, b] of Object.entries(FONT)) {
    d.addFileToVFS(s + '.ttf', b);
    d.addFont(s + '.ttf', 'EK', s);
  }
  let y = 0;
  const T = (t, x, pt, fett) => {
    d.setFont('EK', fett ? 'bold' : 'normal');
    d.setFontSize(pt);
    d.text(t, x, y);
  };
  const kopfz = () => {
    y = 22;
    T('Einsatzprotokoll', 25, 17, true);
    y += 7;
    T(`${zustand.doc.nr} ${zustand.doc.titel}, Version ${zustand.doc.version}`, 25, 10);
    y += 5;
    T(`Begonnen ${EI.start}`, 25, 10);
    y += 3;
    d.line(25, y, 185, y);
    y += 7;
  };
  kopfz();
  for (const [z, t, o] of EI.log) {
    const l = umbruch(t, 95, 10).map(z => z.map(g => g.t).join('')),
      lo = umbruch(o || '', 42, 8).map(z => z.map(g => g.t).join(''));
    const h = Math.max(l.length * 4.6, lo.length * 3.8);
    if (y + h > 275) {
      d.addPage();
      kopfz();
    }
    const y0 = y;
    T(z, 25, 10, true);
    for (const s of l) {
      T(s, 40, 10);
      y += 4.6;
    }
    y = y0;
    for (const s of lo) {
      T(s, 141, 8);
      y += 3.8;
    }
    y = y0 + h + 1;
    d.setDrawColor('#bbbbbb');
    d.line(25, y - 3.2, 185, y - 3.2);
    y += 2;
  }
  const n = d.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    d.setPage(i);
    y = 286;
    T(`Seite ${i} von ${n}`, 25, 8);
    hinweisAuf(d, 185, y, { align: 'right', schrift: 'EK' });
  }
  herunterladen(d.output('blob'), `${zustand.doc.nr}_Einsatzprotokoll_${heute()}.pdf`);
}
export function extrasStart(k) {
  k('b-mappe', mappe);
  k('b-blatt', blattPdf);
  k('b-md', alsMarkdown);
  k('b-anders', () => {
    $('an-liste').replaceChildren(
      ...(zustand.doc.vergleich
        ? aenderungsListe(zustand.doc)
        : [
            el(
              'p',
              {},
              'Dieses Konzept wurde noch nie veröffentlicht. Der Vergleich beginnt mit der ersten Veröffentlichung.'
            )
          ])
    );
    $('d-anders').showModal();
  });
  k('an-zu', () => $('d-anders').close());
  k('b-rm', () => {
    $('rm-d').value = heute();
    $('rm-von').value = ichBin();
    $('rm-t').value = '';
    rmZeigen();
    $('d-rm').showModal();
  });
  k('rm-zu', () => $('d-rm').close());
  $('rm-form').onsubmit = lauf(async e => {
    e.preventDefault();
    (zustand.doc.rueckmeldungen ||= []).push({
      id: neueId(),
      d: $('rm-d').value,
      a: $('rm-a').value,
      von: $('rm-von').value.trim(),
      t: $('rm-t').value.trim(),
      ok: false
    });
    $('rm-t').value = '';
    await rmSpeichern();
  });
  k('b-einsatz', einsatz);
  k('ei-zu', () => $('d-einsatz').close());
  $('d-einsatz').onclose = () => clearInterval(eiUhr);
  k('ei-pdf', eiPdf);
  k('ei-neu', async () => {
    if (
      EI.log.length &&
      !(await frage(
        'Alle Haken und Einträge dieses Einsatzes löschen und neu beginnen? Lade vorher das Protokoll herunter, wenn du es brauchst.',
        'Neu beginnen'
      ))
    )
      return;
    EI = eiNeu();
    eiSpeichern();
    eiZeichnen();
  });
  $('ei-form').onsubmit = e => {
    e.preventDefault();
    const t = $('ei-text').value.trim();
    if (!t) return;
    EI.log.push([jetzt(), t, '']);
    $('ei-text').value = '';
    eiSpeichern();
    eiZeichnen();
  };
}
