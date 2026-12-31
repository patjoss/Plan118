/* ---------- Versenden: Text mit Karte in die Zwischenablage, PDF und Kalenderdatei als Anhänge ---------- */
import { LOGO, orgName } from '../teile/organisation.js';
import { anhaenge } from './dokumente.js';
import { dateiName, pdfErstellen } from './druck.js';
import { $, auftrag, el, herunterladen, lauf, melde } from './grund.js';
import { icsBauen } from './ics.js';
import { kartenbildInfo, quelle } from './kartenbild.js';
import { mailBauen } from './mail.js';
import { betroffene } from './orte.js';
import { betreff, nurText } from './texte.js';
import { zeitFehler } from './zeit.js';
import { feldVon } from './zeichnen.js';
import { zustand } from './zustand.js';

// Was noch fehlt, bevor jemand diese Information erhalten darf, sonst ''
export function fehlt(d) {
  if (!d.titel.trim()) return 'Bitte einen Titel eintragen.';
  if (zeitFehler(d)) return zeitFehler(d);
  return d.formen.length ? '' : 'Bitte auf der Karte einzeichnen, was gesperrt ist.';
}
const b64 = async b =>
  (
    await new Promise((gut, schlecht) => {
      const l = new FileReader();
      l.onload = () => gut(l.result);
      l.onerror = () => schlecht(l.error);
      l.readAsDataURL(b);
    })
  ).split(',')[1];
let fertig = null; // {html, text, karte, dateien}
async function vorbereiten(info) {
  const f = fehlt(info);
  if (f) throw new Error(f);
  const d = { ...info, plaene: betroffene(info) },
    karte = await kartenbildInfo(d, 2),
    bild = karte.toDataURL('image/jpeg', 0.88),
    name = dateiName(d),
    pdf = await pdfErstellen(d),
    text = nurText(d),
    ics = icsBauen({
      d,
      titel: d.titel,
      text,
      org: orgName(),
      pdf: await b64(pdf),
      name: name + '.pdf'
    });
  return {
    d,
    html: mailBauen({ d, org: orgName(), logo: LOGO, karte: bild, quelle: quelle(d, feldVon(d)) }),
    text,
    karte,
    dateien: [
      new File([pdf], name + '.pdf', { type: 'application/pdf' }),
      new File([ics], name + '.ics', { type: 'text/calendar' }),
      ...(await anhaenge(d))
    ]
  };
}
async function versendenZeigen() {
  melde('Mail wird vorbereitet …');
  $('b-senden').disabled = true;
  try {
    fertig = await vorbereiten(zustand.d);
  } finally {
    $('b-senden').disabled = false;
  }
  melde('');
  $('mail').srcdoc =
    `<!doctype html><meta charset="utf-8"><body style="margin:0;padding:20px;background:#e9ebee">${fertig.html}`;
  $('s-betreff').value = betreff(fertig.d);
  $('s-dateien').replaceChildren(
    ...fertig.dateien.map(f =>
      el('li', {}, el('b', {}, f.name), el('small', {}, `${Math.max(1, Math.round(f.size / 1000))} KB`))
    )
  );
  $('s-stand').textContent = '';
  // Fürs Ziehen müssen die Dateien schon auf der Festplatte liegen
  $('s-ziehen').draggable = false;
  if (!$('d-senden').open) $('d-senden').showModal();
  await auftrag(
    'ziehenBereit',
    await Promise.all(fertig.dateien.map(async f => ({ name: f.name, inhalt: new Uint8Array(await f.arrayBuffer()) })))
  );
  $('s-ziehen').draggable = true;
}
const sagen = t => ($('s-stand').textContent = t);
export function versendenEinrichten() {
  $('b-senden').onclick = lauf(versendenZeigen);
  $('s-zu').onclick = () => $('d-senden').close();
  $('s-kopieren').onclick = lauf(async () => {
    await navigator.clipboard.write([
      new ClipboardItem({
        'text/html': new Blob([fertig.html], { type: 'text/html' }),
        'text/plain': new Blob([fertig.text], { type: 'text/plain' })
      })
    ]);
    sagen('Kopiert. Jetzt im Mail mit Ctrl+V einfügen.');
  });
  $('s-karte').onclick = lauf(async () => {
    const b = await new Promise(r => fertig.karte.toBlob(r, 'image/png'));
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': b })]);
    sagen('Die Karte ist kopiert.');
  });
  $('s-bk').onclick = lauf(async () => {
    await navigator.clipboard.writeText($('s-betreff').value);
    sagen('Der Betreff ist kopiert.');
  });
  $('s-laden').onclick = () => {
    for (const f of fertig.dateien) herunterladen(f, f.name);
    sagen('Die Dateien liegen bei den Downloads.');
  };
  $('s-ziehen').ondragstart = e => {
    e.preventDefault();
    lauf(auftrag)('ziehen');
  };
}
