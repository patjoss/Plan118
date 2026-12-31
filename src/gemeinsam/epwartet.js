/* ---------- Was an einem Einsatzplan hängt, ist neu veröffentlicht: Einsatzkonzept oder Feuerwehrplan ----------
   War der Einsatzplan aktuell, erneuert Plan118 sein Dossier gleich selbst. Hat er noch andere offene Änderungen,
   fragt dieses Fenster, ob er auch veröffentlicht werden soll. */
import { el, lauf, melde } from './dom.js';

export const planWerkzeug = () => parent.Huelle?.geladen.einsatzplan;
export const epName = p => [p.titel, p.name || p.strasse || 'ohne Name'].join(' '),
  epAdresse = p => [p.strasse, p.ort.replace(/^\d{4}\s*/, '')].filter(Boolean).join(', ');

export function epWartet(quelle, l, danach = () => {}) {
  const einer = l.length === 1,
    kaesten = () => [...liste.querySelectorAll('input')],
    bereit = () => (ok.disabled = !kaesten().some(c => c.checked)),
    zeile = (p, grund = p.entwurf, an = einer || !p.entwurf) => {
      const c = el('input', { type: 'checkbox', checked: an, onchange: bereit });
      c.plan = p;
      return el(
        'li',
        {},
        el('label', { className: 'ck' }, c, epName(p)),
        el('small', {}, [epAdresse(p), grund].filter(Boolean).join(' · '))
      );
    };
  const text = el(
      'p',
      {},
      `${quelle} ist veröffentlicht. ` +
        (einer
          ? 'Der Einsatzplan dazu muss auch aktualisiert werden. Er hat noch andere offene Änderungen, sie gehen beim Veröffentlichen mit hinaus.'
          : 'Diese Einsatzpläne müssen auch aktualisiert werden. Sie haben noch andere offene Änderungen, diese gehen beim Veröffentlichen mit hinaus.')
    ),
    liste = el('ul', {}),
    stand = el('p', { role: 'status' }),
    weg = el('button', { type: 'button', onclick: () => fenster.close() }, 'Später'),
    ok = el('button', { type: 'button', className: 'haupt' }, 'Gleich veröffentlichen'),
    fenster = el(
      'dialog',
      { className: 'epwartet', onclose: () => fenster.remove() },
      el('h2', {}, einer ? 'Einsatzplan auch aktualisieren' : 'Einsatzpläne auch aktualisieren'),
      text,
      liste,
      stand,
      el('div', { className: 'zeile' }, weg, ok)
    );
  ok.onclick = lauf(async () => {
    const wahl = kaesten()
        .filter(c => c.checked)
        .map(c => c.plan),
      schlecht = [];
    for (const b of [ok, weg, ...kaesten()]) b.disabled = true;
    fenster.oncancel = e => e.preventDefault();
    for (const [i, p] of wahl.entries()) {
      stand.textContent = `${epName(p)} wird veröffentlicht, ${i + 1} von ${wahl.length} …`;
      try {
        await planWerkzeug().ganzVeroeffentlichen(p.nr);
      } catch (e) {
        console.warn(e);
        schlecht.push([p, e.message]);
      }
    }
    fenster.oncancel = null;
    stand.textContent = '';
    weg.disabled = false;
    if (schlecht.length) {
      weg.textContent = 'Schliessen';
      ok.textContent = 'Nochmals versuchen';
      text.textContent = 'Das hat nicht geklappt. Öffne den Einsatzplan und veröffentliche ihn dort.';
      liste.replaceChildren(...schlecht.map(([p, t]) => zeile(p, t, false)));
      bereit();
    } else fenster.close();
    const n = wahl.length - schlecht.length;
    if (n) melde(n === 1 ? '1 Einsatzplan veröffentlicht.' : `${n} Einsatzpläne veröffentlicht.`);
    await danach();
  });
  liste.replaceChildren(...l.map(p => zeile(p)));
  bereit();
  document.body.append(fenster);
  fenster.showModal();
}
