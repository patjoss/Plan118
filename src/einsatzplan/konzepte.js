/* ---------- Verknüpfte Einsatzkonzepte ----------
   Welche Konzepte zu einem Einsatzplan gehören, steht nur hier im Plan: p.konzepte=['EK-01'].
   Das veröffentlichte PDF hängt als Anhang mit dem Merkmal ek am Plan und kommt so ins Dossier. */
import { anhaengeZeigen } from './anhangnamen.js';
import { anhangOrdner, epDatei, holeDatei, ordnerHandle, veroeffentlichen } from './dossier.js';
import { fpDatei, fpHolen } from './fplan.js';
import { $, el, lauf, melde } from './grund.js';
import { kontakteFrisch } from './kontaktliste.js';
import { leererPlan, standZeigen } from './plan.js';
import { aktuell, dateiname, legeAb, lies, schreibe, schreibeBald, unter, unterordner } from './planliste.js';
import { planAktualisieren } from './serie.js';
import { selbst } from './speichern.js';
import { uebAlt } from './uebersicht.js';
import { zustand } from './zustand.js';
import { epNr } from '../teile/organisation.js';

let konzeptReihe = Promise.resolve();
// Eine Änderung nach der anderen, sonst überschreiben sich zwei Schreibvorgänge am selben Plan
const konzeptNacheinander = f => {
  const p = konzeptReihe.then(f);
  konzeptReihe = p.catch(() => {});
  return p;
};
const konzeptWerkzeug = () => parent.Huelle?.geladen.einsatzkonzept;

/* Ändert einen gespeicherten Plan. War er aktuell, wird nur sein Dossier neu gebaut:
   Das Blatt selbst bleibt, wie es veröffentlicht ist. Sonst wartet das Dossier auf das nächste Veröffentlichen. */
async function planMitKonzept(nr, aendern) {
  const offen = zustand.doc?.nr === nr && !zustand.istNeu;
  if (offen && !(await selbst.jetzt()))
    throw new Error(`${epNr(nr)} ist offen und lässt sich nicht speichern. ${$('sicher').textContent}`);
  const machen = async () => {
    const daten = await unter('daten'),
      roh = await lies(daten, dateiname(nr));
    if (!roh) throw new Error(`${epNr(nr)} ist nicht mehr da.`);
    const p = { ...leererPlan(), ...uebAlt[nr], ...JSON.parse(roh) },
      weg = [];
    p.konzepte ??= [];
    await kontakteFrisch(p);
    const frisch = !!zustand.ziel && aktuell(p);
    if (!(await aendern(p, weg))) return 'gleich';
    p.revision++;
    let stand = 'wartet';
    if (p.veroeffentlicht) {
      p.pdfOffen = true;
      if (frisch)
        try {
          const blatt = await holeDatei(await ordnerHandle(p.veroeffentlicht.ordner, false, zustand.ziel), epDatei(nr));
          if (blatt) {
            const q = structuredClone(p),
              hinweis = await veroeffentlichen(q, blatt);
            if (!hinweis.includes('unvollständig')) {
              Object.assign(p, q, { pdfOffen: false });
              stand = 'neu';
            }
          }
        } catch (e) {
          console.warn(e);
        }
    }
    await schreibeBald(daten, dateiname(nr), JSON.stringify(p));
    for (const n of weg)
      await (await anhangOrdner(nr, true)).removeEntry(n).catch(e => {
        if (e.name !== 'NotFoundError') throw e;
      });
    zustand.listeAlt = true;
    const i = zustand.plaene.findIndex(x => x.nr === nr);
    if (i >= 0) zustand.plaene[i] = p;
    if (offen && zustand.doc?.nr === nr) konzeptUebernehmen(p);
    return stand;
  };
  return offen ? selbst.exklusiv(machen) : machen();
}
// Der Plan ist gerade offen: nur übernehmen, was sich geändert hat, damit die Ansicht stehen bleibt
function konzeptUebernehmen(p) {
  for (const k of ['konzepte', 'anhaenge', 'revision', 'pdfOffen', 'veroeffentlicht']) zustand.doc[k] = p[k];
  if (zustand.anfang)
    Object.assign(
      zustand.anfang,
      structuredClone({
        konzepte: p.konzepte,
        anhaenge: p.anhaenge,
        pdfOffen: p.pdfOffen,
        veroeffentlicht: p.veroeffentlicht
      })
    );
  anhaengeZeigen();
  standZeigen();
}
// fassung: {datei, blob} des veröffentlichten Konzepts oder null, solange es keines gibt
export const konzeptSetzen = (nr, ek, fassung) =>
  konzeptNacheinander(() =>
    planMitKonzept(nr, async (p, weg) => {
      const neu = !p.konzepte.includes(ek);
      if (neu) p.konzepte.push(ek);
      if (!fassung) return neu;
      await legeAb(unterordner(zustand.wurzel, 'anhaenge', nr), fassung.datei, fassung.blob);
      const a = p.anhaenge.find(a => a.ek === ek);
      if (!a) p.anhaenge.push({ typ: 'EK', datei: fassung.datei, zusatz: ek, ek });
      else if (a.datei !== fassung.datei) {
        weg.push(a.datei);
        a.datei = fassung.datei;
      }
      return true;
    })
  );
export const konzeptLoesen = (nr, ek) =>
  konzeptNacheinander(() =>
    planMitKonzept(nr, (p, weg) => {
      if (!p.konzepte.includes(ek) && !p.anhaenge.some(a => a.ek === ek)) return false;
      p.konzepte = p.konzepte.filter(k => k !== ek);
      weg.push(...p.anhaenge.filter(a => a.ek === ek).map(a => a.datei));
      p.anhaenge = p.anhaenge.filter(a => a.ek !== ek);
      return true;
    })
  );
// Das Konzept hat eine neue Nummer bekommen. Das Dossier ändert sich erst, wenn es neu veröffentlicht wird.
export const konzeptNummer = (nr, alt, neu) =>
  konzeptNacheinander(async () => {
    const daten = await unter('daten'),
      aendern = p => {
        p.konzepte = (p.konzepte || []).map(k => (k === alt ? neu : k));
        for (const a of p.anhaenge || []) if (a.ek === alt) a.ek = a.zusatz = neu;
      };
    const offen = zustand.doc?.nr === nr && !zustand.istNeu;
    if (offen && !(await selbst.jetzt())) throw new Error(`${epNr(nr)} ist offen und lässt sich nicht speichern.`);
    const p = JSON.parse(await lies(daten, dateiname(nr)));
    aendern(p);
    p.revision = (p.revision || 0) + 1;
    await schreibe(daten, dateiname(nr), JSON.stringify(p));
    zustand.listeAlt = true;
    const q = zustand.plaene.find(x => x.nr === nr);
    if (q) aendern(q);
    if (offen && zustand.doc?.nr === nr) konzeptUebernehmen({ ...zustand.doc, ...p });
  });

// Der Feuerwehrplan mit derselben Nummer ist neu veröffentlicht
export const fpSetzen = (nr, datei, blob) =>
  konzeptNacheinander(() =>
    planMitKonzept(nr, async p => {
      await legeAb(unterordner(zustand.wurzel, 'anhaenge', nr), datei, blob);
      if (!p.anhaenge.some(a => a.datei === datei)) p.anhaenge.push({ typ: 'FP', datei });
      return true;
    })
  );
// Er ist schon veröffentlicht, steht aber noch nicht im Dossier
export async function fpAufnehmen(nr) {
  const f = await fpHolen(nr);
  if (!f)
    throw new Error('Das PDF des Feuerwehrplans fehlt. Bitte den Feuerwehrplan öffnen und nochmals veröffentlichen.');
  return fpSetzen(nr, fpDatei(nr), f);
}
// Veröffentlicht den ganzen Plan, damit ein neues Konzept oder ein neuer Feuerwehrplan ins Dossier kommt. Ein offener Plan bleibt offen.
export const ganzVeroeffentlichen = nr =>
  konzeptNacheinander(async () => {
    const offen = zustand.doc?.nr === nr && !zustand.istNeu;
    if (!offen) await planAktualisieren(nr);
    else {
      if (!(await selbst.jetzt()))
        throw new Error(`ist offen und lässt sich nicht speichern. ${$('sicher').textContent}`);
      await selbst.exklusiv(async () => {
        await planAktualisieren(nr);
        const p = JSON.parse(await lies(await unter('daten'), dateiname(nr)));
        if (zustand.doc?.nr !== nr) return;
        zustand.doc.kartenstand = p.kartenstand;
        konzeptUebernehmen(p);
      });
    }
    zustand.listeAlt = true;
  });

/* Im Baustein «Anhänge»: verknüpfte Konzepte und die Auswahl für weitere */
export function konzepteZeigen() {
  const w = konzeptWerkzeug(),
    alle = w?.alleKonzepte() || [],
    da = zustand.doc.konzepte || [],
    name = n => {
      const k = alle.find(k => k.nr === n);
      return k ? `${n} ${k.titel}` : n;
    };
  $('ek-liste').replaceChildren(
    ...da.map(n => {
      const a = zustand.doc.anhaenge.find(a => a.ek === n);
      return el(
        'div',
        { className: 'anhang' },
        el(
          'div',
          {},
          el(
            'button',
            {
              type: 'button',
              title: 'Konzept öffnen',
              onclick: lauf(() => parent.Huelle.imWerkzeug('einsatzkonzept', w => w.oeffneNr(n)))
            },
            name(n)
          ),
          el(
            'small',
            {},
            a ? 'Im Dossier, wird automatisch aktualisiert' : 'Kommt ins Dossier, sobald das Konzept veröffentlicht ist'
          )
        ),
        el(
          'button',
          {
            type: 'button',
            ariaLabel: name(n) + ' nicht mehr verknüpfen',
            title: 'Nicht mehr verknüpfen',
            onclick: lauf(async () => {
              melde('Wird gelöst …');
              await konzeptLoesen(zustand.doc.nr, n);
              melde(`${n} ist nicht mehr verknüpft.`);
            })
          },
          '×'
        )
      );
    })
  );
  const rest = alle.filter(k => !da.includes(k.nr));
  $('ek-wahl').hidden = !rest.length;
  $('ek-wahl').replaceChildren(
    el('option', { value: '' }, '+ Einsatzkonzept verknüpfen'),
    ...rest.map(k => el('option', { value: k.nr }, `${k.nr} ${k.titel}`))
  );
}

export function einrichten() {
  $('ek-wahl').onchange = lauf(async e => {
    const ek = e.target.value;
    e.target.value = '';
    if (!ek) return;
    if (zustand.istNeu && !(await selbst.jetzt()))
      throw new Error('Bitte zuerst Adresse und Nummer eintragen, damit der Plan gespeichert ist.');
    melde('Wird verknüpft …');
    await konzeptWerkzeug().verknuepfen(ek, zustand.doc.nr);
    melde(`${ek} ist verknüpft.`);
  });
}
