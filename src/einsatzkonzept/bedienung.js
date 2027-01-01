/* ---------- Start ---------- */
import { alles, palette } from './aufbau.js';
import { merke, oeffne, paket, schritt, selbst, verwerfen, vor, zurueck } from './bearbeiten.js';
import { datei, ladeAlles } from './bestand.js';
import { extrasStart } from './extras.js';
import { feld, fk } from './formular.js';
import { ziehenStart } from './sortieren.js';
import { freigabeDialog, freigeben, pdf, pdfDatei } from './freigabe.js';
import { $, EINST_LEER, FONT, el, frage, herunterladen, lauf, lies, melde } from './grund.js';
import { keStart } from './karte/editor.js';
import { importieren } from './importieren.js';
import { loeschen, neuDialog, neuOk } from './neu.js';
import { stammDialog, stammOk } from './stammdaten.js';
import { wert } from './stammwerte.js';
import { aktText, einsetzen, rtFormat, rtZeile } from './textfeld.js';
import { listeStart, zurListe } from './uebersicht.js';
import { vorschau, vorschauBald } from './vorschau.js';
import { uebersicht } from './uebersichtsliste.js';
import { zustand } from './zustand.js';
import { pdfVorschau } from '../gemeinsam/pdfvorschau.js';
import { uebersichtEinrichten } from '../teile/uebersichtsliste.js';
import { LOGO, SCHWEIZ, orgAnwenden } from '../teile/organisation.js';

export const linkFeld = o =>
  fk(
    'link',
    { titel: () => 'Link als QR-Code', kurz: () => o.link || 'Keiner', bild: 'link' },
    feld('Adresse', o, 'link', { platz: 'https://…' }),
    feld('Text daneben', o, 'linkText', { platz: 'z. B. Erklärvideo' })
  );
// Mitte der letzten Karte, sonst Mitte der eigenen Ortschaften
export function kartenStart(k) {
  if (k) return { e: k.e, n: k.n };
  const g = zustand.einst.gebiet || SCHWEIZ;
  return { e: Math.round((g[0] + g[2]) / 2), n: Math.round((g[1] + g[3]) / 2) };
}
export async function einstellungenLesen() {
  zustand.einst = {
    ...structuredClone(EINST_LEER),
    ...JSON.parse((await lies(zustand.wurzel, 'einstellungen.json')) || '{}')
  };
  await orgAnwenden();
  zustand.logoBild = el('img', { src: LOGO.png });
  await zustand.logoBild.decode();
}
export async function schriftenLaden() {
  await Promise.all(
    [
      ['Regular', '400', 'normal'],
      ['Bold', '700', 'bold']
    ].map(async ([d, w, n]) => {
      const b = await (await fetch(`../fremd/LiberationSans-${d}.ttf`)).arrayBuffer(),
        f = new FontFace('EK', b, { weight: w });
      document.fonts.add(await f.load());
      FONT[n] = new Uint8Array(b).toBase64();
    })
  );
}
export function bedienung() {
  keStart();
  $('f-form').onsubmit = e => e.preventDefault();
  const k = (id, f) => ($(id).onclick = lauf(f));
  k('b-verwerfen', verwerfen);
  k('b-neu', neuDialog);
  k('b-stamm', stammDialog);
  k('b-stamm2', stammDialog);
  k('st-ok', stammOk);
  k('st-weg', () => $('d-stamm').close());
  k('n-weg', () => $('d-neu').close());
  $('n-form').onsubmit = lauf(async e => {
    e.preventDefault();
    await neuOk();
  });
  k('b-zurueck', zurListe);
  k('b-undo', () => schritt(zurueck, vor));
  k('b-redo', () => schritt(vor, zurueck));
  k('b-pdf', () => pdfVorschau(pdf(), `${zustand.doc.nr} ${zustand.doc.titel}`, pdfDatei()));
  uebersichtEinrichten(uebersicht, pdfVorschau);
  k('b-vzu', () => $('d-vor').close());
  k('b-frei', freigabeDialog);
  k('b-stammneu', () => {
    merke();
    zustand.doc.schluss.versionen.at(-1).t = 'Stammdaten nachgeführt';
    alles();
  });
  k('fr-weg', () => $('d-frei').close());
  k('fr-ok', freigeben);
  k('b-loeschen', loeschen);
  extrasStart(k);
  k('b-sichern', () =>
    herunterladen(
      new Blob([JSON.stringify(paket(zustand.doc))], { type: 'application/json' }),
      `${zustand.doc.nr}_Sicherung.json`
    )
  );
  k('b-import', importieren);
  k('n-import', () => {
    $('d-neu').close();
    importieren();
  });
  k('ko-kopie', async () => {
    let n = zustand.doc.nr + '-Kopie',
      i = 2;
    while (await zustand.ablage.lies(datei(n))) n = zustand.doc.nr + '-Kopie' + i++;
    Object.assign(zustand.doc, { nr: n, revision: 1, freigabe: null, veroeffentlicht: null });
    selbst.stopp();
    if (!(await zustand.ablage.neu(datei(n), JSON.stringify(paket(zustand.doc)))))
      throw new Error(`${n} ist schon vergeben.`);
    zustand.offen = false;
    $('konflikt').hidden = true;
    await ladeAlles();
    alles();
    melde(`Deine Fassung liegt jetzt als ${n} in der Übersicht.`);
  });
  k('ko-neu', async () => {
    if (await frage('Deine letzten Änderungen verwerfen und die andere Fassung laden?', 'Verwerfen')) {
      zustand.offen = false;
      await oeffne(zustand.doc.nr);
    }
  });
  $('palette').addEventListener('beforetoggle', e => {
    if (e.newState === 'open') palette();
  });
  listeStart();
  $('zoom').onchange = e => {
    zustand.zoom = +e.target.value;
    vorschau();
  };
  ziehenStart();
  $('tl-fett').onclick = () => rtFormat('b');
  $('tl-rot').onclick = () => rtFormat('r');
  $('tl-titel').onclick = () => rtZeile('titel');
  $('tl-unter').onclick = () => rtZeile('unter');
  $('tl-frei').onclick = () => rtZeile('frei');
  for (const b of $('textleiste').querySelectorAll('button')) b.onmousedown = e => e.preventDefault();
  $('tl-stamm').onmousedown = () => {
    $('tl-stamm').replaceChildren(
      el('option', { value: '' }, 'Stammdaten einsetzen'),
      ...zustand.stamm.eintraege.flatMap(e => [
        el('option', { value: `{${e.k}}` }, wert(e)),
        ...(e.art === 'kontakt' && e.b ? [el('option', { value: `{${e.k}:Nr}` }, 'nur ' + e.b)] : [])
      ])
    );
  };
  $('tl-stamm').onchange = e => {
    const v = e.target.value;
    e.target.value = '';
    if (v) einsetzen(v);
  };
  addEventListener('keydown', e => {
    if (!zustand.doc || document.querySelector('dialog[open]') || !(e.ctrlKey || e.metaKey)) return;
    const t = e.key.toLowerCase();
    if (t === 'z' || t === 'y') {
      e.preventDefault();
      t === 'y' || e.shiftKey ? schritt(vor, zurueck) : schritt(zurueck, vor);
    }
    if (t === 's') {
      e.preventDefault();
      selbst.jetzt();
    }
    if (t === 'b' && aktText === document.activeElement) {
      e.preventDefault();
      rtFormat('b');
    }
  });
  addEventListener('resize', () => {
    if (zustand.doc) vorschauBald();
  });
}
