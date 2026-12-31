/* Speichert Änderungen von selbst, kurz nachdem die Person aufgehört hat zu arbeiten. Gleich in allen Werkzeugen.
   offen()    gibt es etwas zu speichern?
   fehlt()    was noch fehlt, bevor gespeichert werden kann, sonst ''
   mitten()   die Person zieht oder schreibt gerade etwas auf dem Plan, das Speichern wartet so lange
   sichern()  speichert; false heisst: Jemand anderes hat dasselbe geändert, und die Person will nicht überschreiben
   zeigen(art,text)  art: offen, speichert, gut, wartet, halt, fehler */
export function Autospeichern({
  offen,
  fehlt = () => '',
  mitten = () => false,
  sichern,
  zeigen,
  pause = 2500,
  hoechstens = 20000,
  nochmals = [5000, 15000, 30000, 60000]
}) {
  let uhr = 0,
    erste = 0,
    laeuft = null,
    versuche = 0,
    halt = false;
  const planen = ms => {
    clearTimeout(uhr);
    uhr = setTimeout(() => (mitten() ? planen(Math.min(500, pause)) : sichernJetzt()), ms);
  };
  // Nach jeder Änderung aufrufen. Wer lange am Stück arbeitet, soll trotzdem nie viel verlieren.
  function angestossen() {
    if (halt) return zeigen('halt');
    const t = Date.now();
    erste ||= t;
    planen(Math.max(0, Math.min(pause, erste + hoechstens - t)));
    const f = fehlt();
    if (!laeuft) f ? zeigen('wartet', f) : zeigen('offen');
  }
  function belegen(f) {
    const p = (async () => f())().finally(() => {
      if (laeuft === p) laeuft = null;
    });
    return (laeuft = p);
  }
  function sichernJetzt() {
    if (laeuft) return laeuft;
    clearTimeout(uhr);
    if (!offen()) return Promise.resolve(true);
    const f = fehlt();
    if (f) {
      zeigen('wartet', f);
      return Promise.resolve(false);
    }
    return belegen(async () => {
      erste = 0;
      zeigen('speichert');
      try {
        if (!(await sichern())) {
          halt = true;
          zeigen('halt');
          return false;
        }
        versuche = 0;
        if (offen()) {
          zeigen('offen');
          planen(pause);
          return false;
        }
        zeigen('gut');
        return true;
      } catch (e) {
        console.warn(e);
        zeigen('fehler', e.message);
        planen(nochmals[Math.min(versuche++, nochmals.length - 1)]);
        return false;
      }
    });
  }
  const ruhe = async () => {
    while (laeuft) await laeuft.catch(() => {});
  };
  return {
    angestossen,
    ruhe,
    // Sofort speichern, zum Beispiel vor dem Verlassen. Liefert true, wenn danach nichts mehr offen ist.
    async jetzt() {
      halt = false;
      for (let i = 0; i < 3; i++) {
        await ruhe();
        if (!offen()) return true;
        if (await sichernJetzt()) return true;
        if (halt || versuche || fehlt()) return false;
      }
      return !offen();
    },
    // Führt f aus, ohne dass dazwischen gespeichert wird, zum Beispiel das Veröffentlichen
    async exklusiv(f) {
      await ruhe();
      clearTimeout(uhr);
      try {
        return await belegen(f);
      } finally {
        if (offen()) angestossen();
      }
    },
    stopp() {
      clearTimeout(uhr);
      erste = versuche = 0;
      halt = false;
    }
  };
}
