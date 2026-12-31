/* ---------- Ablage: Unterordner «einsatzkonzepte» im Arbeitsordner ---------- */
import { nachgefuehrt } from '../gemeinsam/nachgefuehrt.js';
import { nacheinander } from '../gemeinsam/nacheinander.js';
import { telefonForm } from '../gemeinsam/telefon.js';
import { klon, lies, melde, schreibe, schreibeBald, legeAb, unterordner } from './grund.js';
import { STAMM_START } from './vorlagen.js';
import { zustand } from './zustand.js';

export async function ordnerAblage() {
  const d = await zustand.wurzel.getDirectoryHandle('einsatzkonzepte', { create: true }),
    sub = async n => {
      const t = n.split('/');
      let o = d;
      for (const s of t.slice(0, -1)) o = await o.getDirectoryHandle(s, { create: true });
      return [o, t.at(-1)];
    };
  return {
    async liste() {
      const r = [];
      for await (const [n, h] of d.entries()) if (h.kind === 'file') r.push(n);
      return r;
    },
    async lies(n) {
      return lies(...(await sub(n)));
    },
    async schreibe(n, i) {
      await schreibe(...(await sub(n)), i);
    },
    async schreibeBald(n, i) {
      await schreibeBald(...(await sub(n)), i);
    },
    async legeAb(n, i) {
      const t = n.split('/'),
        f = t.pop();
      await legeAb(unterordner(d, ...t), f, i);
    },
    async neu(n, i) {
      const [o, f] = await sub(n);
      return o.neu(f, i);
    }, // false, wenn es die Datei schon gibt
    async weg(n) {
      const [o, f] = await sub(n);
      await o.removeEntry(f);
    }
  };
}
/* ---------- Bestand ---------- */
zustand.stamm = klon(STAMM_START);
export const datei = nr => nr + '.json';
export const ohneBilder = d => {
  const { bilder: _, ...r } = d;
  return r;
};
// Telefonnummern der Kontakte erscheinen einheitlich, auch wenn sie anders abgelegt sind
export const einheitlich = e => (e.art === 'kontakt' ? { ...e, b: telefonForm(e.b) } : e);
export const stammLesen = t => {
  const s = JSON.parse(t);
  return { ...s, eintraege: s.eintraege.map(einheitlich) };
};
export const ladeAlles = nacheinander(async () => {
  zustand.listeAlt = false;
  const s = await zustand.ablage.lies('stammdaten.json');
  zustand.stamm = s ? stammLesen(s) : klon(STAMM_START);
  const vorher = [...zustand.konzepte],
    gelesen = [],
    schlecht = [];
  for (const n of await zustand.ablage.liste()) {
    if (!n.endsWith('.json') || n === 'stammdaten.json') continue;
    try {
      const d = JSON.parse(await zustand.ablage.lies(n));
      if (datei(d.nr) !== n || !d.seite1) throw 0;
      gelesen.push(ohneBilder(d));
    } catch {
      schlecht.push(n);
    }
  }
  zustand.konzepte = nachgefuehrt(gelesen, vorher, zustand.konzepte).sort((a, b) =>
    a.nr.localeCompare(b.nr, 'de', { numeric: true })
  );
  if (schlecht.length) melde('Diese Dateien bitte prüfen (Kopie oder defekt): ' + schlecht.join(', '), true);
  parent.Huelle?.standNeu();
});
export async function stammSpeichern() {
  const da = await zustand.ablage.lies('stammdaten.json');
  if (da && JSON.parse(da).revision !== zustand.stamm.revision)
    throw new Error(
      'Die Stammdaten wurden inzwischen an einem anderen Ort geändert. Bitte dieses Fenster schliessen, neu öffnen und die Änderung nochmals eingeben.'
    );
  zustand.stamm.revision++;
  await zustand.ablage.schreibe('stammdaten.json', JSON.stringify(zustand.stamm, null, 1));
}
