/* Kleine Helfer der Hülle */
import { dateiWaehlen, el, lauf } from '../gemeinsam/dom.js';
import { Organisation } from '../gemeinsam/organisation.js';

export { $, el, lauf, melde } from '../gemeinsam/dom.js';
// Knopf, der während der Arbeit gesperrt ist, damit nichts doppelt läuft
export const knopf = (text, f, attr = {}) => {
  const b = el('button', { type: 'button', ...attr }, text);
  b.onclick = lauf(async () => {
    b.disabled = true;
    try {
      return await f(b);
    } finally {
      b.disabled = false;
    }
  });
  return b;
};
export const haken = (text, an, f, id = '') => {
  const c = el('input', { type: 'checkbox', checked: an, id });
  c.onchange = () => f(c.checked);
  return el('label', { className: 'ck' }, c, text);
};
export const feld = (name, eingabe, hinweis) => el('label', {}, name, eingabe, hinweis && el('small', {}, hinweis));
const IC = {
  hilfe:
    '<circle cx="12" cy="12" r="9"/><path d="M9.300 9.500a2.700 2.700 0 115 1.300c-.8 1-2.300 1.400-2.300 3M12 16.900v.1"/>',
  offen:
    '<path d="M10 6h10M10 12h10M10 18h10"/><path d="M4 6l1 1 2-2M4 12l1 1 2-2"/><circle cx="5.500" cy="18" r="1.200"/>',
  kalender: '<path d="M4 6h16v14H4zM4 10.5h16M8 3.5v4M16 3.5v4"/>',
  wald: '<path d="M12 3l5 7h-3l4 6H6l4-6H7zM12 16v5"/>',
  sperre: '<path d="M3 8h18v6H3zM6 14v7M18 14v7M7 14l4-6M13 14l4-6"/>',
  wasser:
    '<path d="M12 3c3 4 4.500 6 4.500 8.200a4.500 4.500 0 01-9 0C7.500 9 9 7 12 3zM3 20c1.500-1.500 3-1.500 4.500 0s3 1.500 4.500 0 3-1.500 4.500 0 3 1.500 4.500 0"/>',
  start: '<path d="M4 11l8-7 8 7v9H4z"/><path d="M10 20v-6h4v6"/>',
  konzept:
    '<rect x="5" y="4" width="14" height="17"/><path d="M9 2h6v4H9zM8 11l1.500 1.500L12 10M14 11h2M8 16l1.500 1.500L12 15M14 16h2"/>',
  fplan: '<rect x="3" y="5" width="18" height="14"/><path d="M3 15h18M8 5v10M12 11l4-3"/>',
  plan: '<rect x="5" y="3" width="14" height="18"/><path d="M9 8h6M9 12h6M9 16h3"/>',
  einst: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
  ordner: '<path d="M3 6h7l2 2h9v11H3z"/>',
  wolke: '<path d="M7 18a4 4 0 010-8 6 6 0 0111-1 4.5 4.5 0 01-1 9z"/>',
  neu: '<path d="M12 5v14M5 12h14"/>',
  organisation: '<path d="M12 3l7 2.500v6c0 4.500-3 7.500-7 9.500-4-2-7-5-7-9.500v-6z"/>',
  ort: '<path d="M12 21c4-4.500 6-8 6-11a6 6 0 00-12 0c0 3 2 6.500 6 11z"/><circle cx="12" cy="10" r="2.200"/>',
  kontakte:
    '<path d="M6 4h3l1.500 4-2 1.500a11 11 0 006 6l1.500-2 4 1.500v3a2 2 0 01-2 2A15 15 0 014 6a2 2 0 012-2z"/>',
  hydrant: '<path d="M8 20V9a4 4 0 018 0v11M6 20h12M8 13H5.500v-2.500H8M16 13h2.500v-2.500H16M8 9.500h8"/>',
  ebenen: '<path d="M12 4l9 5-9 5-9-5zM4 13.500l8 4.500 8-4.500"/>',
  handy: '<rect x="7" y="3" width="10" height="18" rx="2"/><path d="M11 18h2"/>',
  person: '<circle cx="12" cy="8" r="3.500"/><path d="M5 20c.5-4 3.500-6 7-6s6.500 2 7 6"/>',
  update: '<path d="M19 8a8 8 0 10.8 6M19 4v4h-4"/>',
  lizenz: '<circle cx="8" cy="14" r="4.500"/><path d="M11.500 11L20 3M16 6.500l3 3"/>',
  schloss: '<rect x="5" y="11" width="14" height="9"/><path d="M8 11V8a4 4 0 018 0v3M12 14.5v2"/>',
  da: '<path d="M5 12l5 5 9-10"/>'
};
export const zeichnung = n => IC[n];
export const bild = n => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('class', 'ic');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('aria-hidden', 'true');
  s.innerHTML = IC[n];
  return s;
};
// Ein Text an erster Stelle ist die CSS-Klasse des Fensters
export function dialog(...inhalt) {
  return new Promise(r => {
    let wert = null;
    const d = el('dialog', { className: typeof inhalt[0] === 'string' ? inhalt.shift() : '' });
    const zu = w => {
      wert = w;
      d.close();
    };
    d.append(...inhalt.map(k => (typeof k === 'function' ? k(zu) : k)));
    d.onclose = () => {
      d.remove();
      r(wert);
    };
    document.body.append(d);
    d.showModal();
  });
}
export const frage = (titel, text, ja, nein = 'Abbrechen') =>
  dialog(el('div', { className: 'stapel' }, el('h2', {}, titel), el('p', {}, text)), zu =>
    el(
      'div',
      { className: 'zeile', style: 'margin-top:24px' },
      el('div', { className: 'sp' }),
      el('button', { type: 'button', onclick: () => zu(false) }, nein),
      el('button', { type: 'button', className: 'haupt', onclick: () => zu(true) }, ja)
    )
  );
export function orgZeigen(org) {
  document.documentElement.style.setProperty('--farbe', Organisation.farbe(org));
  document.documentElement.style.setProperty('--auf-farbe', Organisation.schrift(org) ? '#fff' : '#16181d');
  for (const i of document.querySelectorAll('img.logo')) i.src = Organisation.logo(org);
  for (const t of document.querySelectorAll('.org')) t.textContent = Organisation.name(org);
}
// Name, Logo und Farbe, gleich in der Einrichtung und in den Einstellungen. org wird direkt geändert.
export function orgFelder(org, neu) {
  const logo = el('img', { alt: 'Logo' }),
    farben = el('div', { className: 'farben' });
  const zeig = () => {
    logo.src = Organisation.logo(org);
    const f = Organisation.farbe(org);
    farben.replaceChildren(
      ...Organisation.FARBEN.map(([c, n]) => {
        const b = el('button', {
          type: 'button',
          ariaLabel: n,
          title: n,
          ariaPressed: String(c === f),
          onclick() {
            org.farbe = c;
            zeig();
          }
        });
        b.style.background = c;
        return b;
      }),
      el('input', {
        type: 'color',
        value: f,
        ariaLabel: 'Eigene Farbe',
        title: 'Eigene Farbe',
        onchange(e) {
          org.farbe = e.target.value;
          zeig();
        }
      })
    );
    neu();
  };
  const r = [
    feld(
      'Name',
      el('input', {
        value: org.name || '',
        maxLength: 60,
        placeholder: 'z. B. Feuerwehr Musterwil',
        oninput(e) {
          org.name = e.target.value;
          neu();
        }
      }),
      'Steht auf jedem Plan.'
    ),
    el(
      'div',
      { className: 'logofeld' },
      logo,
      el(
        'div',
        { className: 'stapel eng' },
        el('b', {}, 'Logo'),
        el(
          'div',
          { className: 'zeile' },
          knopf('Bild wählen', () =>
            dateiWaehlen('image/png,image/jpeg,image/svg+xml,image/webp', async d => {
              const u = URL.createObjectURL(d);
              try {
                org.logo = (await Organisation.alsPng(u)).png;
              } finally {
                URL.revokeObjectURL(u);
              }
              zeig();
            })
          ),
          knopf('Entfernen', () => {
            org.logo = '';
            zeig();
          })
        ),
        el(
          'span',
          { className: 'klein' },
          'PNG, JPG oder SVG. Ohne eigenes Bild steht ein neutrales Zeichen auf den Plänen.'
        )
      )
    ),
    el('div', { className: 'stapel eng' }, el('b', {}, 'Farbe'), farben)
  ];
  zeig();
  return r;
}
