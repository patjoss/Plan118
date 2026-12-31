import { el } from '#werkzeug';

/* Liste zum Ankreuzen, mit Suche ab neun Einträgen. eintraege: [{wert, text, an}], aendern(werte) nach jedem Klick */
export function ebAuswahl(eintraege, mehrere, aendern) {
  const name = 'eb-' + Math.random().toString(36).slice(2),
    felder = eintraege.map(q =>
      el('input', {
        type: mehrere ? 'checkbox' : 'radio',
        name,
        checked: q.an,
        onchange: () => melden()
      })
    ),
    melden = () => aendern(eintraege.filter((_, i) => felder[i].checked).map(q => q.wert)),
    zeilen = eintraege.map((q, i) => el('label', { className: 'ck' }, felder[i], el('span', {}, q.text))),
    alle = el(
      'button',
      {
        type: 'button',
        onclick() {
          const an = !felder.every(f => f.checked);
          felder.forEach(f => (f.checked = an));
          melden();
        }
      },
      'Alle'
    );
  return el(
    'div',
    { className: 'eb-auswahl' },
    el(
      'div',
      { className: 'zeile' },
      el('b', {}, mehrere ? 'Was soll auf die Karte?' : 'Welche Karte?'),
      el('div', { className: 'sp' }),
      ...(eintraege.length > 8
        ? [
            el('input', {
              type: 'search',
              placeholder: `In ${eintraege.length} Ebenen suchen`,
              ariaLabel: 'Ebene suchen',
              oninput(v) {
                const t = v.target.value.trim().toLowerCase();
                zeilen.forEach((z, i) => (z.hidden = !eintraege[i].text.toLowerCase().includes(t)));
              }
            })
          ]
        : mehrere && eintraege.length > 1
          ? [alle]
          : [])
    ),
    el('div', { className: 'eb-zeilen' }, ...zeilen)
  );
}
