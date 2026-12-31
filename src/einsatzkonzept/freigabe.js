/* ---------- Prüfen, Freigeben, PDF ---------- */
import { alles, typName } from './aufbau.js';
import { merke, muss, selbst } from './bearbeiten.js';
import { aenderungsListe, klartext, tipps } from './extras.js';
import { zeigFeld } from './formular.js';
import { $, el, heute, ichBin, klon, melde, legeAb, unterordner } from './grund.js';
import { bildVon } from './karte/bild.js';
import { pdfBauen, seitenBauen } from './seiten.js';
import { abfrage, benutzt, eintrag, wert } from './stammwerte.js';
import { waehle } from './vorschau.js';
import { zustand } from './zustand.js';
import { epWartet } from '../gemeinsam/epwartet.js';
import { epErneuern, epLaden, epMalen } from './zuteilung.js';

export function pruefe(d) {
  const h = [],
    p = (b, f, t, sperrt) => h.push({ b, f, t, sperrt }),
    S = d.seite1;
  if (!d.titel.trim()) p('seite1', 'titel', 'Der Titel fehlt.', true);
  if (!S.karte && !d.schluss.ohne) p('seite1', 'karte', 'Seite 1 hat keine Karte.');
  for (const k of benutzt(d))
    if (!eintrag(k, d)) p('seite1', 'titel', `«${k}» steht nicht in den Stammdaten.`, true);
    else if (wert(eintrag(k, d)).includes('…'))
      p('seite1', 'funk', `Stammdaten: «${k}» ist noch nicht ausgefüllt.`, true);
  S.kennzahlen.forEach(z => {
    if (z.t && !z.w.trim()) p('seite1', 'kennzahlen', `Kennzahl «${z.t}» ist leer.`);
  });
  S.abschnitte.forEach((a, i) => {
    if (!a.text.trim()) p('seite1', 'a' + i, `«${a.titel}» ist leer und erscheint nicht.`);
  });
  S.zeilen.forEach(z => {
    if (!z.text.trim()) p('seite1', 'zeilen', `«${z.t}» ist leer und erscheint nicht.`);
    else if (z.text.includes('…')) p('seite1', 'zeilen', `«${z.t}» enthält noch den Platzhalter «…».`);
  });
  for (const b of d.bausteine) {
    const n = b.titel || typName(b) + ' ohne Titel';
    if (JSON.stringify(b).includes('…')) p(b.id, 'titel', `${n}: enthält noch den Platzhalter «…».`);
    if ((b.mitKarte || b.typ === 'karte') && !b.karte) p(b.id, 'karte', `${n}: Die Karte fehlt.`, b.typ === 'karte');
    (b.abschnitte || []).forEach((a, i) => {
      if (!a.text.trim()) p(b.id, 'a' + i, `${n}: «${a.titel}» ist leer und erscheint nicht.`);
    });
    if (b.typ === 'tabelle' && !b.leer && !b.minH && !b.zeilen.some(z => z.some(v => v && v !== '[]')))
      p(b.id, 'zeilen', `${n}: Die Tabelle ist leer.`);
    if (b.typ === 'bilder' && !b.bilder.length) p(b.id, 'bilder', `${n}: Es hat keine Bilder.`);
  }
  if (!d.ablage.trim() && !d.schluss.ohne) p('schluss', 'dok', '«Ablage / Fahrzeuge» ist leer.');
  if (!d.gezeichnet.trim()) p('schluss', 'dok', '«Gezeichnet» ist leer.');
  if (!d.schluss.versionen.at(-1).t.trim())
    p('schluss', 'versionen', `Bei Version ${d.version} fehlt, was geändert wurde.`, true);
  if (d.schluss.ohne && !d.bausteine.length) {
    const n = seitenBauen(d, { ...abfrage(d), bild: () => null }).seiten.length;
    if (n > 1) p('seite1', 'titel', `Der Text braucht ${n} Seiten. Kürze ihn, damit alles auf eine passt.`);
  }
  tipps(d, (b, f, t) => h.push({ b, f, t, tipp: true }));
  return h;
}
export const pdfDatei = () =>
  `${zustand.doc.nr}_${
    zustand.doc.titel
      .replace(/[ÄÖÜäöü]/g, c => ({ Ä: 'Ae', Ö: 'Oe', Ü: 'Ue', ä: 'ae', ö: 'oe', ü: 'ue' })[c])
      .replace(/[^\w]+/g, '_')
      .replace(/^_|_$/g, '') || 'Konzept'
  }_V${zustand.doc.version}${zustand.doc.freigabe ? '' : '_Entwurf'}.pdf`;
export const pdf = () =>
  pdfBauen(zustand.doc, seitenBauen(zustand.doc, abfrage(zustand.doc)).seiten, bildVon).output('blob');
export function freigabeDialog() {
  const h = pruefe(zustand.doc),
    stop = h.some(p => p.sperrt);
  $('fr-liste').replaceChildren(
    ...(h.length
      ? h.map(p =>
          el(
            'li',
            { className: p.sperrt ? 'stop' : p.tipp ? 'tipp' : '' },
            el(
              'button',
              {
                type: 'button',
                onclick() {
                  $('d-frei').close();
                  waehle(p.b);
                  zeigFeld(p.f);
                }
              },
              p.t
            )
          )
        )
      : [el('li', { className: 'gut' }, 'Alles ausgefüllt.')])
  );
  $('fr-hinweis').textContent = stop
    ? 'Rote Punkte musst du vor der Freigabe beheben.'
    : h.length
      ? 'Diese Punkte sind Hinweise. Du kannst trotzdem freigeben.'
      : '';
  $('fr-anders').replaceChildren(...aenderungsListe(zustand.doc));
  $('fr-name').value = ichBin() || zustand.doc.gezeichnet;
  $('fr-ort').textContent = zustand.ziel
    ? `Das PDF kommt nach «${zustand.ziel.name}», Unterordner «Einsatzkonzepte».`
    : 'Bitte zuerst unter «Einstellungen», «Speicherort» den Veröffentlichungsordner wählen.';
  $('fr-bis').value = zustand.doc.pruefen || heute(1);
  $('fr-ok').disabled = stop || !zustand.ziel;
  $('d-frei').showModal();
}
// Das PDF im Veröffentlichungsordner wird ersetzt. Jede Fassung bleibt zusätzlich im Arbeitsordner unter einsatzkonzepte / archiv.
export async function freigeben() {
  const name = $('fr-name').value.trim();
  if (!name) throw new Error('Bitte den Namen für die Freigabe eintragen.');
  merke();
  zustand.doc.pruefen = $('fr-bis').value;
  zustand.doc.stand = zustand.doc.schluss.versionen.at(-1).d || heute();
  zustand.doc.freigabe = {
    name,
    datum: heute(),
    stamm: Object.fromEntries([...benutzt(zustand.doc)].map(k => [k, klon(eintrag(k, null) || { k, a: k, b: '' })]))
  };
  zustand.doc.vergleich = { v: zustand.doc.version, l: klartext(zustand.doc) };
  $('d-frei').close();
  const b = pdf(),
    n = pdfDatei(),
    oben = n.replace(/_V[^_]*\.pdf$/, '.pdf'),
    alt = zustand.doc.veroeffentlicht?.datei;
  try {
    await selbst.exklusiv(async () => {
      await zustand.ablage.legeAb('archiv/' + n, b);
      const d = unterordner(zustand.ziel, 'Einsatzkonzepte');
      await legeAb(d, oben, b);
      if (alt && alt !== oben)
        await d.removeEntry(alt).catch(e => {
          if (e.name !== 'NotFoundError') throw e;
        });
      // Bis 0.50 gab es auf Wunsch eine HTML-Datei daneben
      const handy = zustand.doc.veroeffentlicht?.handy;
      if (handy)
        await d.removeEntry(handy).catch(e => {
          if (e.name !== 'NotFoundError') throw e;
        });
      zustand.doc.veroeffentlicht = {
        datei: oben,
        v: zustand.doc.version,
        d: heute()
      };
      zustand.offen = true;
    });
    await muss();
  } catch (e) {
    zustand.doc.freigabe = null;
    zustand.offen = true;
    selbst.angestossen();
    alles();
    throw new Error('Das Veröffentlichen hat nicht geklappt: ' + e.message, { cause: e });
  }
  zustand.anfang = JSON.stringify(zustand.doc);
  zustand.seitAnfang = false;
  alles();
  const d = zustand.doc,
    { text, wartet } = await epErneuern(d);
  epMalen();
  melde(`Veröffentlicht in Einsatzkonzepte / ${oben}.${text}`);
  if (wartet.length)
    epWartet(d.nr, wartet, async () => {
      await epLaden();
      epMalen();
    });
}
