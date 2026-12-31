/* ---------- Ordner und Dateien ---------- */
import { imZiel } from '../gemeinsam/ziel.js';
import { nacheinander } from '../gemeinsam/nacheinander.js';
import { namenZeile } from './anhangnamen.js';
import { pdfOeffnen } from './bedienung.js';
import { $, EINST_LEER, datumCH, el, lauf, melde, zeilen } from './grund.js';
import { nummernNachholen, quellenLesen } from './hydranten.js';
import {
  kontakteAufloesen,
  kontakteErstmals,
  kontakteNachfuehren,
  kontakteNeu,
  kontaktlisteLesen
} from './kontaktliste.js';
import { konflikteSuchen, konflikteZeigen, reservationAufraeumen } from './nummern.js';
import { ortsBereit, rechtHolen } from './ortsordner.js';
import { oeffne, standText } from './plan.js';
import { auftrag, auftragSpaet, auftragText, fristVorbei } from './planpruefung.js';
import { fundstellen, gefiltert, liste, sicht } from './plansuche.js';
import { uebAlt, uebersichtLaden } from './uebersicht.js';
import { STAND, planStand, ukHervor, ukZeigen } from './uebersichtskarte.js';
import { teilAnwenden } from './zeichenflaeche/ansicht.js';
import { zustand } from './zustand.js';
import { Ablage } from '../gemeinsam/ablage.js';
import { ebenenLaden } from '../teile/ebenen/grund.js';
import { epNr, orgAnwenden, zugaengeErgaenzen } from '../teile/organisation.js';

export const { lies, schreibe, schreibeBald, unterordner, legeAb, einstellungenAendern } = Ablage;
export const unter = n => zustand.wurzel.getDirectoryHandle(n, { create: true });

// Zwei Ordner: Im Arbeitsordner liegen Daten, Einstellungen und Anhänge. Im Veröffentlichungsordner liegen nur fertige PDF und Anhänge.
// Beide wählt man in der Hülle (Einrichtung oder Einstellungen, «Speicherort»).
export async function hatPlaene(dir) {
  try {
    for await (const [n] of (await dir.getDirectoryHandle('daten')).entries()) if (n.endsWith('.json')) return true;
  } catch (e) {
    if (e.name !== 'NotFoundError') throw e;
  }
  return false;
}
export async function zielBereit(orte = []) {
  if (!zustand.ziel)
    throw new Error('Bitte zuerst unter «Einstellungen», «Speicherort» den Veröffentlichungsordner wählen.');
  await rechtHolen(zustand.ziel, 'den Veröffentlichungsordner');
  await ortsBereit(orte);
}
export async function ordnerLaden() {
  const e = await lies(zustand.wurzel, 'einstellungen.json');
  zustand.einst = { ...structuredClone(EINST_LEER), ...(e ? JSON.parse(e) : {}) };
  zustand.einst.dienste = await zugaengeErgaenzen(zustand.einst.dienste);
  await orgAnwenden();
  await ebenenLaden();
  quellenLesen(await lies(zustand.wurzel, 'hydranten.json'));
  await uebersichtLaden();
  await reservationAufraeumen().catch(x => console.warn(x));
  await listeLaden();
  await kontakteErstmals().catch(e => {
    console.warn(e);
    melde('Die Kontaktliste konnte nicht angelegt werden: ' + e.message, true);
  });
  nummernNachholen().catch(e => console.warn(e));
}
export const listeLaden = nacheinander(async () => {
  zustand.listeAlt = false;
  zustand.plaeneDa = false;
  await kontaktlisteLesen();
  zustand.plaene = [];
  const defekt = [],
    kopien = [];
  const d = await unter('daten');
  const eintraege = [];
  for await (const [name, h] of d.entries()) if (h.kind === 'file' && name.endsWith('.json')) eintraege.push([name, h]);
  let nochMelden = eintraege.length > 40;
  const los = Date.now();
  const lesen = async () => {
    for (let x; (x = eintraege.pop());) {
      const [name, h] = x;
      if (nochMelden && Date.now() - los > 1500) {
        nochMelden = false;
        melde('Einsatzpläne werden geladen. Beim ersten Mal kann das etwas dauern.');
      }
      try {
        const p = JSON.parse(await (await h.getFile()).text());
        // Google Drive legt bei gleichzeitigem Schreiben Kopien an, z. B. «EP_8953-0048 (1).json»
        if (p.uebernahme && !p.karte.gewaehlt) p.karte.basis = zustand.einst.basis; // noch nicht geprüft: Standardkarte
        if (name !== dateiname(p.nr)) kopien.push({ name, p });
        else {
          kontakteAufloesen(p);
          zustand.plaene.push({ ...uebAlt[p.nr], ...p });
        }
      } catch {
        defekt.push(name);
      }
    }
  };
  await Promise.all(Array.from({ length: 8 }, lesen));
  zustand.plaene.sort((a, b) => natuerlich(a.nr, b.nr));
  defekt.push(...konflikteSuchen(kopien));
  zustand.plaeneDa = true;
  liste();
  kontakteNachfuehren();
  konflikteZeigen();
  namenZeile();
  parent.Huelle?.standNeu();
  if (defekt.length)
    melde('Diese Dateien im Ordner «daten» bitte prüfen (Kopie oder defekt): ' + defekt.join(', '), true);
});
// Ein Plan wurde im Hintergrund geändert: nur ihn erneuern, ohne die ganze Liste nochmals zu lesen
export function planErsetzen(p) {
  const i = zustand.plaene.findIndex(q => q.nr === p.nr);
  if (i < 0) return;
  const neu = { ...uebAlt[p.nr], ...structuredClone(p) };
  kontakteAufloesen(neu);
  zustand.plaene[i] = neu;
  if (!$('v-liste').hidden) {
    const y = scrollY;
    liste();
    scrollTo(0, y);
  }
  parent.Huelle?.standNeu();
}
export const gewaehlt = new Set();
export function faellig(p) {
  const d = new Date(p.datum);
  d.setFullYear(d.getFullYear() + zustand.einst.pruefjahre);
  return !(d > new Date());
}
export const zu = new Set(JSON.parse(localStorage.getItem('zu') || '[]'));
export const natuerlich = new Intl.Collator('de-CH', { numeric: true, sensitivity: 'base' }).compare;
export function haken(ps, label) {
  const n = ps.filter(p => gewaehlt.has(p.nr)).length;
  return el('input', {
    type: 'checkbox',
    checked: n > 0 && n === ps.length,
    indeterminate: n > 0 && n < ps.length,
    ariaLabel: label + ' auswählen',
    onchange(e) {
      for (const p of ps) e.target.checked ? gewaehlt.add(p.nr) : gewaehlt.delete(p.nr);
      const y = scrollY;
      liste();
      scrollTo(0, y);
      [...document.querySelectorAll('#tab input')].find(x => x.ariaLabel === label + ' auswählen')?.focus();
    }
  });
}
// Veröffentlicht zählt nur für den jetzigen Veröffentlichungsordner
export const hier = p => !zustand.ziel || imZiel(p.veroeffentlicht, zustand),
  unveraendert = p => !!p.veroeffentlicht && !p.pdfOffen && hier(p),
  aktuell = p => unveraendert(p) && !fristVorbei(p) && !kontakteNeu(p);
export const adressen = p => [p.strasse.trim(), ...zeilen(p.weitereAdressen || '')];
export function planZeile(p) {
  const auf = () => oeffne(structuredClone(p), false),
    marke = t => el('span', { className: 'faellig' }, t);
  const fund = fundstellen(p),
    z = el(
      'tr',
      {
        className: 'plan',
        onclick(e) {
          if (e.target.closest('.wahl,button') || String(getSelection())) return;
          auf();
        },
        onmouseenter: () => ukHervor(p.nr, true),
        onmouseleave: () => ukHervor(p.nr, false)
      },
      el(
        'td',
        {
          className: 'wahl',
          onclick(e) {
            if (e.target.tagName !== 'INPUT') e.currentTarget.firstChild.click();
          }
        },
        haken([p], epNr(p.nr))
      ),
      el(
        'td',
        {},
        (p.strasse || '(ohne Adresse)').replace(/ (?=\d)/g, '\u00a0') +
          (['strasse', 'ort'].includes(sicht.gruppe) || !p.ort ? '' : ', ' + p.ort.replace(/^\d{4}\s*/, '')),
        ...(p.weitereAdressen ? [el('small', {}, adressen(p).slice(1).join(', '))] : [])
      ),
      el(
        'td',
        {},
        el('button', { onclick: auf }, p.name || '(ohne Name)'),
        ...(fund.length ? [el('small', {}, 'Gefunden in: ' + fund.join(', '))] : [])
      ),
      el('td', { className: 's-nr' }, epNr(p.nr)),
      el(
        'td',
        { className: 's-datum' },
        datumCH(p.datum),
        ...(p.uebernahme ? [marke('Übernahme prüfen')] : faellig(p) ? [marke('Prüfung fällig')] : []),
        ...(auftrag(p)
          ? [
              el(
                'span',
                { className: 'auftrag' + (auftragSpaet(p) ? ' spaet' : ''), title: p.offen || '' },
                auftragText(p)
              )
            ]
          : [])
      ),
      el(
        'td',
        { className: 's-ver', title: standText(p) },
        el('i', { className: 'punkt ' + planStand(p) }, STAND[planStand(p)].zeichen),
        ' ',
        ...(p.veroeffentlicht && hier(p)
          ? [
              datumCH(p.veroeffentlicht.datum),
              ' ',
              el(
                'button',
                { className: 'pdf-auf', ariaLabel: `PDF öffnen: ${epNr(p.nr)}`, onclick: lauf(() => pdfOeffnen(p)) },
                'PDF'
              )
            ]
          : []),
        aktuell(p)
          ? ''
          : el(
              'span',
              { className: 'faellig', style: p.veroeffentlicht && hier(p) ? '' : 'margin:0' },
              unveraendert(p)
                ? kontakteNeu(p)
                  ? 'Kontakt geändert'
                  : 'Hinweis abgelaufen'
                : p.veroeffentlicht && hier(p)
                  ? 'Änderungen' + (p.geaendert ? ' vom ' + datumCH(p.geaendert.am) : '') + ' offen'
                  : 'noch nicht'
            )
      ),
      el('td', { className: 's-anhaenge' }, String((p.anhaenge || []).length)),
      el('td', { className: 's-von' }, p.bearbeitetVon || '')
    );
  z.dataset.nr = p.nr;
  return z;
}
export function auswahl() {
  return zustand.plaene.filter(p => gewaehlt.has(p.nr));
}
export function auswahlText() {
  const n = auswahl().length;
  $('serie').hidden = !n;
  $('ueb-was').textContent = n
    ? n === 1
      ? '1 gewählten Plan'
      : n + ' gewählte Pläne'
    : gefiltert().length < zustand.plaene.length
      ? 'nur die gefundenen Pläne'
      : 'alle Pläne';
  const weg = n - gefiltert().filter(p => gewaehlt.has(p.nr)).length;
  $('serie-n').textContent =
    (n === 1 ? '1 Plan gewählt' : n + ' Pläne gewählt') + (weg ? `, davon ${weg} jetzt nicht angezeigt` : '');
}
export function zeige(v) {
  for (const x of ['liste', 'edit', 'einst']) $('v-' + x).hidden = x !== v;
  teilAnwenden();
  if (v === 'liste') ukZeigen();
}
export const dateiname = nr => `EP_${nr}.json`;
