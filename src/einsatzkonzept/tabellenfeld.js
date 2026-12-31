import { dazu, fk, formular, haken, klar, zeile } from './formular.js';
import { griff, weg } from './sortieren.js';
import { merke } from './bearbeiten.js';
import { el, frage, knopf, lauf } from './grund.js';
import { TON } from './seiten.js';
import { textfeld } from './textfeld.js';

/* ---------- Tabelle ----------
   Zeilenart steckt wie bisher im Text: «# » in der ersten Zelle ist ein schwarzer Balken, «[gelb]» färbt die Zeile, «[]» ist ein Kästchen. */
const TONART = /^\[(gelb|orange|grün|blau|grau)\] ?/,
  KASTEN = /^\[ ?\] ?/;
const zeilenArt = z =>
  /^# /.test(z[0] || '') ? 'balken' : z.map(v => TONART.exec(v || '')?.[1]).findLast(Boolean) || '';
function setZeilenArt(z, art) {
  z.forEach((v, i) => {
    v = (v || '').replace(TONART, '');
    if (!i) v = v.replace(/^# /, '');
    z[i] = v;
  });
  if (art === 'balken') z[0] = '# ' + (z[0] || '');
  else if (art) z[0] = `[${art}] ` + (z[0] || '');
}
export function tabellenFeld(b) {
  const n = b.spalten.length,
    setze = (i, j, v) => {
      while (b.zeilen[i].length < n) b.zeilen[i].push('');
      b.zeilen[i][j] = v;
    },
    leereZeile = () => b.spalten.map(c => (c.box ? '[]' : ''));
  // Aus Excel oder Word kopierte Zellen verteilen sich auf die Tabelle
  const einfuegenAus = (e, i, j) => {
    const t = e.clipboardData.getData('text/plain').replace(/\r/g, '').replace(/\n$/, '');
    if (!t.includes('\t')) return false;
    e.preventDefault();
    merke();
    t.split('\n').forEach((z, a) => {
      if (!b.zeilen[i + a]) b.zeilen.push(Array(n).fill(''));
      z.split('\t').forEach((v, c) => {
        if (j + c < n) setze(i + a, j + c, v);
      });
    });
    formular();
    return true;
  };
  const t = el('div', { className: 'tab' });
  t.style.gridTemplateColumns = `26px ${b.spalten.map(c => `minmax(56px,${+c.b || 1}fr)`).join(' ')} 34px 28px`;
  t.append(
    el(
      'div',
      { className: 'tab-kopf' },
      el('span'),
      ...b.spalten.map((c, j) =>
        el(
          'div',
          { className: 'sp-kopf' },
          el('input', {
            value: c.t,
            ariaLabel: 'Spalte ' + (j + 1),
            oninput(e) {
              merke('sp' + j);
              c.t = e.target.value;
            }
          }),
          el(
            'div',
            {},
            el('input', {
              type: 'number',
              min: 4,
              max: 100,
              value: c.b,
              title: 'Breite der Spalte',
              ariaLabel: 'Breite der Spalte',
              oninput(e) {
                if (+e.target.value > 0) {
                  merke('sb' + j);
                  c.b = +e.target.value;
                }
              }
            }),
            n > 1 &&
              knopf(
                '×',
                lauf(async () => {
                  if (
                    b.zeilen.some(z => z[j] && z[j] !== '[]') &&
                    !(await frage(`Die Spalte «${c.t}» mit ihrem Inhalt löschen?`, 'Löschen'))
                  )
                    return;
                  merke();
                  b.spalten.splice(j, 1);
                  b.zeilen.forEach(z => z.splice(j, 1));
                  formular();
                }),
                { className: 'weg', title: 'Spalte löschen', ariaLabel: 'Spalte löschen' }
              )
          )
        )
      )
    )
  );
  b.zeilen.forEach((z, i) => {
    const art = zeilenArt(z),
      zelle = j => {
        const v = z[j] ?? '',
          m = /^(# )?(\[(?:gelb|orange|grün|blau|grau)\] ?)?(\[ ?\] ?)?/.exec(v),
          vorn = art === 'balken' ? '# ' : (m[2] || '') + (m[3] || ''),
          e = textfeld(
            v.slice(vorn.length),
            w => {
              merke(`z${i}.${j}`);
              setze(i, j, (vorn && w && !/ $/.test(vorn) ? vorn + ' ' : vorn) + w);
            },
            { name: `${b.spalten[j].t}, Zeile ${i + 1}`, einfuegen: ev => einfuegenAus(ev, i, j) }
          );
        return KASTEN.test(vorn.replace(TONART, ''))
          ? el(
              'div',
              { className: 'mit-box' },
              el('span', { className: 'box' }, '☐'),
              !(b.spalten[j].box && v === '[]') && e
            )
          : e;
      };
    const farbe = el(
      'select',
      {
        className: 'ton',
        title: 'Zeile einfärben',
        ariaLabel: `Zeile ${i + 1} einfärben`,
        onchange(e) {
          merke();
          setZeilenArt(z, e.target.value);
          formular();
        }
      },
      ...[
        ['', 'Normal'],
        ['balken', 'Schwarzer Balken'],
        ['gelb', 'Gelb'],
        ['orange', 'Orange'],
        ['grün', 'Grün'],
        ['blau', 'Blau'],
        ['grau', 'Grau']
      ].map(([v, t]) => el('option', { value: v, selected: v === art }, t))
    );
    const r = el(
      'div',
      { className: 'reihe tab-zeile ' + (art === 'balken' ? 'balken' : '') },
      griff(b.zeilen, i, 'Zeile'),
      ...(art === 'balken' ? [zelle(0)] : b.spalten.map((_, j) => zelle(j))),
      farbe,
      weg(b.zeilen, i, 'Zeile')
    );
    r._zieh = [b.zeilen, i, 'Zeile'];
    if (TON[art]) r.style.setProperty('--ton', TON[art]);
    t.append(r);
  });
  return fk(
    'zeilen',
    {
      titel: () => 'Tabelle',
      kurz: () =>
        `${b.zeilen.length} Zeilen, ${b.spalten
          .map(c => klar(c.t))
          .filter(Boolean)
          .join(', ')}`,
      bild: 'tabelle'
    },
    t,
    zeile(
      dazu('Zeile', () => b.zeilen.push(leereZeile())),
      dazu('Spalte', () => {
        b.spalten.push({ t: 'Neu', b: 20 });
        b.zeilen.forEach(z => z.push(''));
      }),
      dazu('Spalte zum Abhaken', () => {
        b.spalten.push({ t: 'Erledigt', b: 12, box: true });
        b.zeilen.forEach(z => z.push('[]'));
      })
    ),
    zeile(
      el(
        'label',
        {},
        'Leere Zeilen zum Ausfüllen',
        el('input', {
          type: 'number',
          min: 0,
          max: 200,
          value: b.leer || 0,
          oninput(e) {
            merke('leer');
            b.leer = Math.max(0, Math.min(200, +e.target.value || 0));
          }
        })
      ),
      el(
        'label',
        {},
        'Zeilenhöhe in mm, mindestens',
        el('input', {
          type: 'number',
          min: 0,
          max: 60,
          value: b.minH || 0,
          oninput(e) {
            merke('minH');
            b.minH = Math.max(0, Math.min(60, +e.target.value || 0));
          }
        })
      ),
      haken('Letzte Zeile fett (Total)', b.fettLetzte, v => (b.fettLetzte = v))
    ),
    el('p', { className: 'hilfe' }, 'Zellen aus Excel kannst du kopieren und in die erste Zelle einfügen.')
  );
}
