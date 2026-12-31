/* Eingabe der Ortschaften: eine Zeile pro Ort, mit Vorschlägen aus dem amtlichen Ortschaftenverzeichnis von swisstopo */
import { bild, el } from './grund.js';

const DIENST = 'https://api3.geo.admin.ch/rest/services/api/MapServer/find?',
  HOECHSTENS = 8;

// Sucht nach Postleitzahl («895», «8953 Diet») oder Name («diet»). Der Name darf auch mitten im Wort beginnen.
async function orteSuchen(text, signal) {
  const t = text.trim(),
    plz = t.match(/^\d{1,4}/)?.[0];
  if ((plz || t).length < 2) return [];
  const r = await fetch(
    DIENST +
      new URLSearchParams({
        layer: 'ch.swisstopo-vd.ortschaftenverzeichnis_plz',
        searchField: plz ? 'plz' : 'langtext',
        searchText: plz || t,
        contains: 'true',
        returnGeometry: 'false'
      }),
    { signal }
  );
  if (!r.ok) return [];
  return orteOrdnen(
    (await r.json()).results.map(x => [String(x.attributes.plz), x.attributes.langtext]),
    t
  );
}
// Zuerst, was mit der Eingabe beginnt. Bei einer Postleitzahl zählt nur der Anfang.
function orteOrdnen(liste, text) {
  const klein = s => s.toLocaleLowerCase('de-CH'),
    t = klein(text.trim()),
    [, plz, name] = t.match(/^(\d*)\s*(.*)$/),
    rang = ([, ort]) => (klein(ort) === name ? 0 : klein(ort).startsWith(name) ? 1 : 2);
  const passend = liste.filter(([p, ort]) => p.startsWith(plz.slice(0, 4)) && klein(ort).includes(name));
  return [...new Map(passend.map(x => [x.join(' '), x])).values()]
    .sort((a, b) => rang(a) - rang(b) || (plz ? a[0] - b[0] : 0) || a[1].localeCompare(b[1], 'de'))
    .slice(0, HOECHSTENS)
    .map(x => x.join(' '));
}

let nummer = 0;
// neu(liste) bekommt nach jeder Änderung alle ausgefüllten Zeilen
export function orteFelder(orte, neu) {
  const zeilen = el('div', { className: 'orte' });
  const melden = () => neu([...zeilen.querySelectorAll('input')].map(i => i.value.trim()).filter(Boolean));
  const benennen = () =>
    [...zeilen.children].forEach((z, i) => {
      z.querySelector('input').ariaLabel = `Ortschaft ${i + 1}`;
      z.querySelector('.weg').ariaLabel = `Ortschaft ${i + 1} entfernen`;
    });
  function dazu(wert = '') {
    const z = zeile(wert);
    zeilen.append(z);
    benennen();
    return z.querySelector('input');
  }
  function zeile(wert) {
    const id = `orte-${++nummer}`,
      liste = el('ul', { id, className: 'vorschlaege', role: 'listbox', ariaLabel: 'Vorschläge', hidden: true }),
      feld = el('input', {
        value: wert,
        placeholder: 'Ort oder Postleitzahl',
        autocomplete: 'off',
        spellcheck: false,
        role: 'combobox',
        ariaAutoComplete: 'list',
        'aria-controls': id,
        ariaExpanded: 'false'
      });
    let warten,
      abbruch,
      aktiv = -1;
    const zu = () => {
      clearTimeout(warten);
      abbruch?.abort();
      liste.hidden = true;
      feld.ariaExpanded = 'false';
      feld.removeAttribute('aria-activedescendant');
      aktiv = -1;
    };
    const markieren = i => {
      aktiv = i;
      [...liste.children].forEach((l, n) => (l.ariaSelected = String(n === i)));
      if (i >= 0) {
        feld.setAttribute('aria-activedescendant', liste.children[i].id);
        liste.children[i].scrollIntoView({ block: 'nearest' });
      } else feld.removeAttribute('aria-activedescendant');
    };
    const nehmen = ort => {
      feld.value = ort;
      zu();
      melden();
    };
    const zeigen = l => {
      liste.replaceChildren(
        ...l.map((ort, i) =>
          el(
            'li',
            {
              id: `${id}-${i}`,
              role: 'option',
              ariaSelected: 'false',
              // vor dem blur des Felds, sonst wäre die Liste schon zu
              onpointerdown(e) {
                e.preventDefault();
                nehmen(ort);
              }
            },
            ort
          )
        )
      );
      liste.hidden = !l.length;
      feld.ariaExpanded = String(!!l.length);
      markieren(-1);
    };
    feld.oninput = () => {
      melden();
      zu();
      warten = setTimeout(async () => {
        abbruch = new AbortController();
        const { signal } = abbruch;
        try {
          const l = await orteSuchen(feld.value, signal);
          if (!signal.aborted) zeigen(l);
        } catch {
          // Ohne Internet geht die Eingabe von Hand weiter
        }
      }, 180);
    };
    feld.onblur = zu;
    feld.onkeydown = e => {
      const n = liste.hidden ? 0 : liste.children.length;
      if (n && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
        e.preventDefault();
        markieren((aktiv + (e.key === 'ArrowDown' ? 1 : aktiv < 0 ? 0 : -1) + n) % n);
      } else if (n && e.key === 'Enter') {
        e.preventDefault();
        nehmen(liste.children[Math.max(aktiv, 0)].textContent);
      } else if (n && e.key === 'Escape') {
        e.preventDefault();
        zu();
      } else if (e.key === 'Enter' && feld.value.trim()) {
        e.preventDefault();
        (z.nextElementSibling?.querySelector('input') || dazu()).focus();
      }
    };
    const weg = el('button', { type: 'button', className: 'weg', title: 'Entfernen' }, '×');
    const z = el('div', { className: 'ortzeile' }, feld, weg, liste);
    weg.onclick = () => {
      zu();
      z.remove();
      if (!zeilen.children.length) dazu();
      benennen();
      melden();
    };
    return z;
  }
  for (const o of orte.length ? orte : ['']) dazu(o);
  return el(
    'div',
    { className: 'stapel eng', role: 'group', ariaLabel: 'Ortschaften' },
    zeilen,
    el(
      'div',
      { className: 'zeile' },
      el('button', { type: 'button', onclick: () => dazu().focus() }, bild('neu'), 'Ortschaft hinzufügen')
    )
  );
}
