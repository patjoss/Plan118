/* ---------- Neues Konzept ---------- */
import { kopf } from './aufbau.js';
import { muss, oeffne, paket, selbst, vergeben } from './bearbeiten.js';
import { datei, ohneBilder } from './bestand.js';
import { $, el, frage, heute, melde } from './grund.js';
import { liste, zeige } from './uebersicht.js';
import { VORLAGEN, neuesKonzept } from './vorlagen.js';
import { zustand } from './zustand.js';
import { epLoesenAlle } from './zuteilung.js';

export const freieNr = () =>
  'EK-' + String(Math.max(0, ...zustand.konzepte.map(k => +(k.nr.match(/^EK-(\d+)$/)?.[1] || 0))) + 1).padStart(2, '0');
export function neuDialog() {
  $('n-nr').value = freieNr();
  $('n-titel').value = '';
  $('n-vorlage').replaceChildren(
    ...Object.entries(VORLAGEN).map(([k, v]) =>
      el(
        'option',
        { value: 'v:' + k },
        k === 'leer' ? 'Leer beginnen' : v.einseitig ? v.name + ', nur eine Seite' : 'Vorlage ' + v.name
      )
    ),
    ...zustand.konzepte.map(k => el('option', { value: 'k:' + k.nr }, `Kopie von ${k.nr} ${k.titel}`))
  );
  $('d-neu').showModal();
  $('n-titel').focus();
}
export async function neuOk() {
  const nr = $('n-nr').value.trim(),
    t = $('n-titel').value.trim(),
    w = $('n-vorlage').value;
  if (!/^[A-Za-z0-9][\w-]{0,14}$/.test(nr))
    throw new Error('Die Nummer darf nur Buchstaben, Ziffern und Bindestriche enthalten.');
  if (vergeben(nr)) throw new Error(`${nr} ist schon vergeben.`);
  let d;
  if (w[0] === 'v') d = neuesKonzept(nr, t, w.slice(2));
  else {
    d = JSON.parse(await zustand.ablage.lies(datei(w.slice(2))));
    Object.assign(d, {
      nr,
      titel: t || d.titel,
      version: '1.0',
      stand: heute(),
      pruefen: heute(1),
      freigabe: null,
      veroeffentlicht: null,
      revision: 0,
      vergleich: null,
      zuteilung: null,
      rueckmeldungen: []
    });
    d.schluss.versionen = [{ v: '1.0', d: heute(), t: 'Erste Fassung' }];
  }
  await neuAblegen(d);
  $('d-neu').close();
  await oeffne(nr, true);
  kopf();
}
export async function neuAblegen(d) {
  d.revision = 1;
  if (!(await zustand.ablage.neu(datei(d.nr), JSON.stringify(d))))
    throw new Error(`${d.nr} wurde soeben von jemand anderem vergeben. Bitte eine andere Nummer wählen.`);
  zustand.konzepte.push(ohneBilder(d));
  zustand.konzepte.sort((a, b) => a.nr.localeCompare(b.nr, 'de', { numeric: true }));
}
export async function loeschen() {
  const d = zustand.doc;
  if (
    !(await frage(
      `${d.nr} ${d.titel} löschen? Es kommt in den Unterordner «geloescht» und verschwindet aus der Übersicht.${d.veroeffentlicht ? ' Das veröffentlichte PDF wird entfernt.' : ''}`,
      'Löschen'
    ))
  )
    return;
  await muss();
  selbst.stopp();
  await epLoesenAlle(d.nr);
  await zustand.ablage.schreibe(`geloescht/${d.nr}_${Date.now()}.json`, JSON.stringify(paket(d)));
  await zustand.ablage.weg(datei(d.nr));
  if (d.veroeffentlicht && zustand.ziel)
    await (
      await zustand.ziel.getDirectoryHandle('Einsatzkonzepte', { create: true })
    )
      .removeEntry(d.veroeffentlicht.datei)
      .catch(e => {
        if (e.name !== 'NotFoundError') throw e;
      });
  zustand.konzepte = zustand.konzepte.filter(k => k.nr !== d.nr);
  zustand.doc = null;
  zeige('liste');
  liste();
  melde(`${d.nr} gelöscht.`);
}
