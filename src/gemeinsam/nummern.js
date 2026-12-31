/* Plannummern: Form mit Variablen, nächste freie Nummer und Reservation im Speicherort */
export const Nummern = (() => {
  const STANDARD = '{PLZ}-{NR:4}',
    FRIST = 24 * 3600e3; // so lange gilt eine Reservation ohne gespeicherten Plan
  const flucht = t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const VARIABLE = /\{([A-Z]+)(?::(\d))?\}/g;
  // Gibt den Grund zurück, warum eine Form nicht geht, sonst ''
  function formFehler(form) {
    const v = [...form.matchAll(VARIABLE)];
    if (v.filter(m => m[1] === 'NR').length !== 1) return 'Die Form braucht genau einmal {NR}, zum Beispiel {NR:4}.';
    const fremd = v.find(m => !['PLZ', 'ART', 'JAHR', 'NR'].includes(m[1]));
    if (fremd) return `Die Variable ${fremd[0]} gibt es nicht.`;
    if (v.some(m => m[2] && m[1] !== 'NR')) return 'Eine Anzahl Stellen geht nur bei {NR}.';
    if (v.some(m => m[2] === '0')) return '{NR} braucht mindestens eine Stelle.';
    if (/[^\p{L}\d ._{}:-]/u.test(form) || /[{}:]/.test(form.replace(VARIABLE, '')))
      return 'Erlaubt sind Buchstaben, Ziffern, Punkt, Leerschlag, - und _.';
    if (/^[ .]|[ .]$/.test(form) || form.length > 40)
      return 'Die Form darf nicht mit Punkt oder Leerschlag beginnen oder enden und höchstens 40 Zeichen haben.';
    // Ohne Trennung wüsste niemand, wo eine Zahl aufhört und die nächste beginnt
    if (/\}\{NR|\{NR(:\d)?\}\{|\d\{NR|\{NR(:\d)?\}\d/.test(form))
      return 'Zwischen {NR} und anderen Ziffern braucht es ein Trennzeichen.';
    return '';
  }
  const bauen = (form, { plz = '', art = '', jahr = '' }, nr) =>
    form.replace(VARIABLE, (_, k, n) =>
      k === 'NR' ? String(nr).padStart(+n || 1, '0') : { PLZ: plz, ART: art, JAHR: String(jahr) }[k]
    );
  // Auch Nummern mit weniger Stellen gelten, sonst wären bestehende Pläne nach einem Wechsel der Form ungültig
  function lesen(form, text) {
    const felder = [];
    let muster = '',
      i = 0;
    for (const m of form.matchAll(VARIABLE)) {
      muster +=
        flucht(form.slice(i, m.index)) + { PLZ: '(\\d{4})', ART: '([A-Z]+)', JAHR: '(\\d{4})', NR: '(\\d{1,7})' }[m[1]];
      felder.push(m[1]);
      i = m.index + m[0].length;
    }
    const t = new RegExp('^' + muster + flucht(form.slice(i)) + '$').exec(text);
    if (!t) return null;
    const r = {};
    felder.forEach((k, j) => {
      r[k.toLowerCase()] = k === 'NR' ? +t[j + 1] : t[j + 1];
    });
    return r;
  }
  // 8953-049 und 8953-0049 sind dieselbe Nummer
  const schluessel = nr =>
    nr
      .trim()
      .toUpperCase()
      .replace(/\d+/g, d => d.replace(/^0+(?=\d)/, ''));
  const brauchbar = nr => /^[\p{L}\d][\p{L}\d ._-]{0,39}$/u.test(nr) && /\d/.test(nr) && !/[ .]$/.test(nr);
  function naechste(form, kontext, belegt) {
    const da = belegt
      .map(n => lesen(form, n))
      .filter(x => x && ['plz', 'art', 'jahr'].every(k => x[k] === undefined || x[k] === String(kontext[k])));
    return Math.max(0, ...da.map(x => x.nr)) + 1;
  }
  // Leitet die Form aus bestehenden Nummern ab: Die häufigste Stellenzahl gilt, wenn sie mindestens die Hälfte ausmacht
  function formAus(nummern) {
    const zahl = {};
    for (const n of nummern) {
      const m = /^\d{4}-(\d{1,7})$/.exec(n);
      if (m) zahl[m[1].length] = (zahl[m[1].length] || 0) + 1;
    }
    const [stellen, n] = Object.entries(zahl).sort((a, b) => b[1] - a[1])[0] || [];
    return n && n * 2 >= nummern.length ? `{PLZ}-{NR:${stellen}}` : null;
  }
  const beispiel = (form, plz = '8953') => bauen(form, { plz, art: 'EP', jahr: new Date().getFullYear() }, 7);

  /* Reservation: eine kleine Datei pro Nummer im Ordner «nummern». Sie wird nur angelegt, wenn es sie noch nicht gibt.
     Damit bekommen zwei Personen, die gleichzeitig einen Plan beginnen, nie dieselbe Nummer. */
  const datei = (art, nr) => `${art}_${schluessel(nr)}.json`;
  const warte = ms => new Promise(f => setTimeout(f, ms));
  // Eine Datei wird zuerst angelegt und dann gefüllt. Ist sie noch leer oder halb, schreibt sie gerade jemand anderes:
  // kurz warten. Bleibt sie unlesbar, gilt sie nach ihrem Dateidatum. Sie sofort zu ersetzen, gäbe die Nummer doppelt aus.
  async function reservationLesen(dir, name) {
    for (let i = 0; ; i++) {
      try {
        const f = await (await dir.getFileHandle(name)).getFile();
        try {
          return JSON.parse(await f.text());
        } catch (e) {
          if (!(e instanceof SyntaxError)) throw e;
          if (i >= 9) return { zeit: new Date(f.lastModified || Date.now()).toISOString() };
        }
      } catch (e) {
        if (e.name === 'NotFoundError') return null;
        throw e;
      }
      await warte(100);
    }
  }
  async function reservieren(dir, art, nr, uid, von) {
    const name = datei(art, nr),
      inhalt = () => JSON.stringify({ uid, nr, von, zeit: new Date().toISOString() });
    let ersetzt = false;
    for (let i = 0; i < 2; i++) {
      if (await dir.neu(name, inhalt())) {
        if (!ersetzt) return { gut: true };
        // Haben zwei Personen dieselbe abgelaufene Reservation ersetzt, gehört die Nummer der letzten
        await warte(300);
        const r = await reservationLesen(dir, name);
        return r?.uid === uid ? { gut: true } : { gut: false, von: r?.von || '' };
      }
      const r = await reservationLesen(dir, name);
      if (!r) continue;
      if (r.uid === uid) return { gut: true };
      if (Date.now() - (Date.parse(r.zeit) || 0) < FRIST) return { gut: false, von: r.von || '' };
      ersetzt = true;
      await dir.removeEntry(name).catch(e => {
        if (e.name !== 'NotFoundError') throw e;
      });
    }
    return { gut: false, von: '' };
  }
  async function freigeben(dir, art, nr, uid) {
    const name = datei(art, nr);
    if ((await reservationLesen(dir, name))?.uid === uid)
      await dir.removeEntry(name).catch(e => {
        if (e.name !== 'NotFoundError') throw e;
      });
  }
  return {
    STANDARD,
    formFehler,
    formAus,
    bauen,
    lesen,
    schluessel,
    brauchbar,
    naechste,
    beispiel,
    reservieren,
    freigeben
  };
})();
