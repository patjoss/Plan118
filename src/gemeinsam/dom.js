/* Kleine Helfer für die Oberfläche, gleich in der Hülle und in allen Werkzeugen */
export const $ = id => document.getElementById(id);
export function el(tag, attr = {}, ...kinder) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attr)) k in e ? (e[k] = v) : e.setAttribute(k, v);
  e.append(...kinder.flat().filter(k => k != null && k !== false));
  return e;
}

// Meldung am unteren Rand. Fehler bleiben länger stehen.
let uhr;
export function melde(text, fehler) {
  const m = $('meldung');
  m.textContent = text;
  m.className = fehler ? 'fehler' : '';
  if (m.matches(':popover-open')) m.hidePopover();
  if (text) m.showPopover();
  clearTimeout(uhr);
  if (text)
    uhr = setTimeout(
      () => {
        m.textContent = '';
        if (m.matches(':popover-open')) m.hidePopover();
      },
      fehler ? 12000 : 5000
    );
}
// Führt f aus und zeigt einen Fehler als Meldung
export const lauf =
  f =>
  async (...a) => {
    try {
      return await f(...a);
    } catch (e) {
      if (e.name !== 'AbortError') {
        console.error(e);
        melde(e.message, true);
      }
    }
  };
// Rückfrage im Fenster #d-frage der Werkzeuge
export function frage(text, ja) {
  return new Promise(r => {
    const d = $('d-frage');
    $('f-text').textContent = text;
    $('f-ja').textContent = ja;
    let w = false;
    $('f-ja').onclick = () => {
      w = true;
      d.close();
    };
    $('f-nein').onclick = () => d.close();
    d.onclose = () => r(w);
    d.showModal();
  });
}
// Mit mehrere: true bekommt f eine Liste
export function dateiWaehlen(accept, f, { mehrere = false } = {}) {
  const i = el('input', { type: 'file', accept, multiple: mehrere });
  i.onchange = lauf(() => i.files[0] && f(mehrere ? [...i.files] : i.files[0]));
  i.click();
}
export function herunterladen(blob, name) {
  const a = el('a', { href: URL.createObjectURL(blob), download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 20000);
}

export const zeilen = t =>
  (t || '')
    .split('\n')
    .map(x => x.trim())
    .filter(Boolean);
// Zeitpunkte mit «Z» sind Weltzeit: Kurz nach Mitternacht wäre ihr Tag sonst noch der von gestern
export const datumCH = iso =>
  iso ? (iso.endsWith('Z') ? isoTag(new Date(iso)) : iso.slice(0, 10)).split('-').reverse().join('.') : '';
export const isoTag = d =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const heute = (jahre = 0) => {
  const d = new Date();
  d.setFullYear(d.getFullYear() + jahre);
  return isoTag(d);
};
export const neueId = () => crypto.randomUUID().slice(0, 8);
export const ichBin = () => localStorage.getItem('name') || '';
