/* ---------- Prüfung der Angaben, befristete Hinweise und Aufträge ---------- */
import { BAUSTEINE, hatBaustein } from './bausteine.js';
import { hydrantDistanz } from './blatt.js';
import { $, datumCH, el, heute, melde } from './grund.js';
import { alarmnetNoetig, dirty, internGeaendert } from './plan.js';
import { natuerlich } from './planliste.js';
import { jaNein } from './plansuche.js';
import { UEB_FELDER } from './uebersicht.js';
import { kartenHoehe } from './zeichenflaeche/ansicht.js';
import { zustand } from './zustand.js';
import { ebAktiv } from '../teile/ebenen/grund.js';

// Diese Felder stehen nicht auf dem Einsatzplan. Wer nur sie ändert, muss nicht neu veröffentlichen.
export const AUFTRAG_FELDER = ['zustaendig', 'erledigenBis', 'offen'],
  istIntern = n => UEB_FELDER.includes(n) || AUFTRAG_FELDER.includes(n);
export const gilt = b => !!(b.text || '').trim() && (!b.bis || b.bis >= heute());
const befristet = p => (p.befristet || []).filter(gilt);
// Steht auf dem veröffentlichten Plan ein Hinweis, dessen Frist seither abgelaufen ist?
export const fristVorbei = p =>
  !!p.veroeffentlicht &&
  (p.befristet || []).some(b => (b.text || '').trim() && b.bis && b.bis < heute() && b.bis >= p.veroeffentlicht.datum);
export const hinweisText = p =>
  [...befristet(p).map(b => (b.bis ? `Bis ${datumCH(b.bis)}: ` : '') + b.text.trim()), p.hinweise || ''].join('\n');

export const auftrag = p => !!((p.offen || '').trim() || (p.zustaendig || '').trim() || p.erledigenBis);
export const auftragSpaet = p => auftrag(p) && !!p.erledigenBis && p.erledigenBis < heute();
export const auftragText = p =>
  [(p.zustaendig || '').trim() || 'Auftrag', p.erledigenBis && 'bis ' + datumCH(p.erledigenBis)]
    .filter(Boolean)
    .join(' ');

// Jeder Punkt: Kürzel, kurzer Name für den Filter, Satz im Plan, Bedingung
const PRUEFUNG = [
  ['objekt', 'Objektpunkt fehlt', 'Auf der Karte fehlt der Objektpunkt.', (p, z) => !z('objekt')],
  ['zugang', 'Zugang fehlt', 'Auf der Karte ist kein Zugang eingezeichnet.', (p, z) => !z('eingang')],
  [
    'rohr',
    'Schlüsselrohr nicht auf Karte',
    'Schlüsselrohr steht auf «Ja», fehlt aber auf der Karte.',
    (p, z) => jaNein(p.schluesselrohr) === 'Ja' && !z('schluessel')
  ],
  [
    'rohrfoto',
    'Foto Schlüsselrohr fehlt',
    'Schlüsselrohr steht auf «Ja», es gibt aber kein Foto davon.',
    p => jaNein(p.schluesselrohr) === 'Ja' && ![p.fotos, ...(p.rohre || []).map(r => r.fotos)].flat().some(Boolean)
  ],
  [
    'rohrnein',
    'Schlüsselrohr widersprüchlich',
    'Schlüsselrohr steht auf «Nein», ist aber auf der Karte eingezeichnet.',
    (p, z) => jaNein(p.schluesselrohr) === 'Nein' && z('schluessel')
  ],
  [
    'bma',
    'BMA nicht auf Karte',
    'BMA steht auf «Ja», die Brandmeldezentrale fehlt aber auf der Karte.',
    (p, z) => jaNein(p.bma) === 'Ja' && !z('bmz')
  ],
  [
    'spa',
    'SPA nicht auf Karte',
    'SPA steht auf «Ja», die Sprinklerzentrale fehlt aber auf der Karte.',
    (p, z) => jaNein(p.spa) === 'Ja' && !z('spa')
  ],
  [
    'alarmnet',
    'Alarmnet widersprüchlich',
    'Alarmnet ist ausgefüllt, BMA und SPA stehen aber auf «Nein» oder «Ja, privat». Darum erscheint es nicht auf dem Plan.',
    p => jaNein(p.alarmnet) === 'Ja' && !alarmnetNoetig(p)
  ],
  [
    'pv',
    'PV nicht auf Karte',
    'PV-Anlage steht auf «Ja», auf der Karte fehlt aber das Zeichen «Photovoltaik».',
    (p, z) => jaNein(p.pv) === 'Ja' && !z('gfpv')
  ],
  [
    'pvnein',
    'PV widersprüchlich',
    'PV-Anlage steht auf «Nein», es gibt aber ein PV-Zeichen oder eine PV-Unterlage.',
    (p, z) => jaNein(p.pv) === 'Nein' && (z('gfpv') || z('pv') || (p.anhaenge || []).some(a => a.typ === 'PV'))
  ],
  [
    'gas',
    'Gasabschaltung fehlt',
    'Erdgas steht auf «Ja», es steht aber nirgends, wo man es abstellt.',
    (p, z) => jaNein(p.erdgas) === 'Ja' && !(p.abgas || '').trim() && !z('gas')
  ],
  ['unbekannt', 'Angabe unbekannt', p => `Noch unbekannt: ${unbekannt(p).join(', ')}.`, p => unbekannt(p).length > 0],
  [
    'kontakt',
    'Telefonnummer fehlt',
    'BMA oder SPA ist vorhanden, es gibt aber keinen Kontakt mit Telefonnummer.',
    p => (jaNein(p.bma) === 'Ja' || jaNein(p.spa) === 'Ja') && !(p.kontakte || []).some(k => (k.telefon || '').trim())
  ],
  [
    'kontaktfeld',
    'Telefonnummer im falschen Feld',
    'Bei einem Kontakt steht die Telefonnummer nicht im Feld «Telefon». Darum fehlt sie auf Seite 1.',
    p =>
      (p.kontakte || []).some(
        k => !(k.telefon || '').trim() && /\d[\d\s]{6,}/.test(`${k.funktion || ''} ${k.name || ''}`)
      )
  ],
  [
    'hydrant',
    'Kein Hydrant in 250 m',
    'Im Umkreis von 250 m ist kein Hydrant erfasst.',
    (p, z) => z('objekt') && zustand.hydranten.length > 0 && !(hydrantDistanz(p)[0]?.m <= 250)
  ],
  ['nutzung', 'Nutzung fehlt', 'Die Nutzung des Gebäudes fehlt.', p => !(p.nutzung || '').trim()],
  [
    'pvbund',
    'PV-Anlage laut Bund',
    'Im Verzeichnis des Bundes steht eine Photovoltaik-Anlage, im Plan steht aber nicht «Ja».',
    p => !!p.pvBund && p.pv !== 'Ja'
  ],
  [
    'leitung',
    'Leitungskataster ohne Ebene',
    'Beim Leitungskataster ist keine Kartenebene gewählt.',
    p => BAUSTEINE.some(b => b.leitung && hatBaustein(p, b.k) && !ebAktiv(p.leitungen?.[b.leitung]?.ebenen).length)
  ],
  [
    'frist',
    'Befristeter Hinweis abgelaufen',
    'Ein befristeter Hinweis ist abgelaufen. Entfernen oder verlängern.',
    p => (p.befristet || []).some(b => (b.text || '').trim() && !gilt(b))
  ]
];
const unbekannt = p =>
  [
    ['BMA', p.bma],
    ['SPA', p.spa],
    ['PV-Anlage', p.pv],
    ['Erdgas', p.erdgas],
    ['Schlüsselrohr', p.schluesselrohr]
  ]
    .filter(x => jaNein(x[1]) === 'unbekannt')
    .map(x => x[0]);
// Alle Punkte eines Plans. «ok» heisst: jemand hat sie mit «Passt so» bestätigt.
function pruefpunkte(p) {
  const typen = new Set((p.karte?.symbole || []).map(s => s.typ)),
    z = t => typen.has(t);
  return PRUEFUNG.filter(x => x[3](p, z)).map(([k, kurz, text]) => ({
    k,
    kurz,
    text: typeof text === 'function' ? text(p) : text,
    ok: (p.passtSo || []).includes(k)
  }));
}
const pruefSpeicher = new WeakMap(); // einmal pro geladenem Plan, für Liste und Filter
export function pruefOffen(p) {
  let x = pruefSpeicher.get(p);
  if (!x) {
    x = pruefpunkte(p).filter(q => !q.ok);
    pruefSpeicher.set(p, x);
  }
  return x;
}

let pruefBild = 0;
export function pruefungZeigen() {
  cancelAnimationFrame(pruefBild);
  pruefBild = requestAnimationFrame(() => {
    if (!zustand.doc) return;
    const l = pruefpunkte(zustand.doc),
      n = l.filter(q => !q.ok).length;
    $('pruefung').hidden = !l.length;
    $('pruefung').classList.toggle('offen', n > 0);
    $('pr-titel').textContent = n
      ? `Angaben prüfen: ${n === 1 ? '1 Punkt' : n + ' Punkte'}`
      : 'Angaben geprüft, nichts offen';
    $('pr-liste').replaceChildren(
      ...l.map(q =>
        el(
          'li',
          { className: q.ok ? 'ok' : '' },
          el('span', {}, q.text),
          el(
            'button',
            {
              type: 'button',
              ariaLabel: (q.ok ? 'Wieder prüfen: ' : 'Passt so: ') + q.text,
              onclick() {
                zustand.doc.passtSo = q.ok
                  ? zustand.doc.passtSo.filter(k => k !== q.k)
                  : [...(zustand.doc.passtSo || []), q.k];
                internGeaendert();
              }
            },
            q.ok ? 'Wieder prüfen' : 'Passt so'
          )
        )
      )
    );
  });
}

export function befristetZeigen() {
  $('befristet').replaceChildren(
    ...zustand.doc.befristet.map((b, i) =>
      el(
        'div',
        { className: 'frist' + (gilt(b) || !(b.text || '').trim() ? '' : ' vorbei') },
        el('input', {
          value: b.text || '',
          placeholder: 'z. B. Gerüst an der Nordfassade',
          ariaLabel: 'Befristeter Hinweis',
          oninput(e) {
            b.text = e.target.value;
            dirty();
            kartenHoehe();
          }
        }),
        el(
          'label',
          {},
          'bis',
          el('input', {
            type: 'date',
            value: b.bis || '',
            ariaLabel: 'Gilt bis und mit',
            onchange(e) {
              b.bis = e.target.value;
              dirty();
              befristetZeigen();
              kartenHoehe();
            }
          })
        ),
        el(
          'button',
          {
            type: 'button',
            title: 'Hinweis entfernen',
            ariaLabel: 'Hinweis entfernen',
            onclick() {
              zustand.doc.befristet.splice(i, 1);
              befristetZeigen();
              dirty();
              kartenHoehe();
            }
          },
          '×'
        )
      )
    )
  );
}
export function auftragZeigen() {
  $('l-namen').replaceChildren(
    ...[...new Set(zustand.plaene.flatMap(p => [p.zustaendig, p.bearbeitetVon]).filter(Boolean))]
      .sort(natuerlich)
      .map(value => el('option', { value }))
  );
  $('b-erledigt').hidden = !auftrag(zustand.doc);
}

export function einrichten() {
  $('b-frist').onclick = () => {
    zustand.doc.befristet.push({ text: '', bis: '' });
    befristetZeigen();
    $('befristet').lastChild.querySelector('input').focus();
  };

  $('b-erledigt').onclick = () => {
    for (const k of AUFTRAG_FELDER) $('form').elements[k].value = zustand.doc[k] = '';
    internGeaendert();
    auftragZeigen();
    melde('Auftrag erledigt.');
  };
}
