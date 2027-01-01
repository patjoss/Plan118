/* Information, Ausbildung und Übung: Konzept, Übungsprotokoll je Auftrag und ein Plan für die nächsten Jahre.
   Den Aufbau verlangt der Leitfaden des Kantons Zürich: wer, in welchem Turnus, mit welchem Inhalt und in welcher Form. */
const uid = () => crypto.randomUUID().slice(0, 8);

export const neueAusbildung = () => ({
  wer: {
    information: 'Gemeinde',
    pruefung: 'Kommando Feuerwehr',
    ausbildung: 'Ausbildungsverantwortliche der Feuerwehr'
  },
  information: [
    'Bevölkerung: Gefahrenkarte und richtiges Verhalten, über Webseite und Gemeindeblatt',
    'Eigentümerschaft der Schutzgüter: persönlich, mit dem Hinweis auf eigene Schutzmassnahmen',
    'Gemeindeführungsorgan, Werke und Nachbarfeuerwehren: Ablauf und Meldeweg'
  ],
  // Abstand in Jahren
  pruefungAlle: 4,
  geprueft: '',
  anlaesse: [
    'Nach jedem Einsatz bei Hochwasser oder Starkregen',
    'Neue Gefahrenkarte oder fertiges Hochwasserschutzprojekt',
    'Neue Bauten, Strassen oder Brücken im Gefahrengebiet',
    'Wechsel bei Material, Fahrzeugen oder Verantwortlichen'
  ],
  inhalt: [
    'Gefahren durch strömendes Wasser, Strom und Schwemmholz',
    'Phasen, Auslöser und Meldeweg dieses Einsatzplans',
    'Aufbau der Sperren und Pumpen, die in den Aufträgen stehen',
    'Beobachtungsposten: was man sieht und wann man es meldet'
  ],
  proJahr: 3,
  stabAlle: 2,
  verbundAlle: 4
});
// Pläne vor 1.1.0 haben noch kein Konzept
export const ausbildung = d => (d.ausbildung ??= neueAusbildung());

export const neueUebung = datum => ({ id: uid(), datum, dauer: '', adf: '', lehren: '' });
const nachDatum = a => [...(a.uebungen || [])].sort((x, y) => (y.datum || '').localeCompare(x.datum || ''));
export const letzteUebung = a => nachDatum(a)[0] || null;
/* Gemessen schlägt geschätzt. Ergebnis: {min, am} oder null */
export function aufbauzeit(a) {
  const u = nachDatum(a).find(u => +u.dauer > 0);
  if (u) return { min: +u.dauer, am: u.datum };
  return +a.dauer > 0 ? { min: +a.dauer, am: '' } : null;
}
export const zeitText = (z, datum) => (z ? `${z.min} min${z.am ? `, gemessen am ${datum(z.am)}` : ', geschätzt'}` : '');

// Richtwert aus dem Handbuch Hochwasserschutz des BABS (2025): 100 m Damm brauchen 3500 Säcke bei 0.5 m und 14'000 bei 1 m Höhe
export function sandsaecke(a) {
  const h = +a.hoehe,
    l = +a.laenge;
  if (!(h >= 0.3 && h <= 1 && l > 0) || !/sands(ä|a)ck/i.test(a.material || '')) return 0;
  return Math.ceil((140 * h * h * l) / 10) * 10;
}

/* Was in den nächsten Jahren dran ist. Nie Geübtes zuerst, dann was am längsten her ist.
   Ergebnis: [{jahr, auftraege, stab, verbund, pruefung}] */
export function uebungsplan(d, jahr, jahre = 4) {
  const x = ausbildung(d),
    je = Math.max(0, Math.round(+x.proJahr) || 0),
    alle = d.auftraege
      .filter(a => !a.zu)
      .map((a, i) => ({ a, i, zuletzt: letzteUebung(a)?.datum || '' }))
      .sort((p, q) => p.zuletzt.localeCompare(q.zuletzt) || p.i - q.i),
    // Was dieses Jahr schon geübt ist, kommt erst wieder dran, wenn alles andere durch ist
    faellig = [...alle],
    turnus = (n, i) => +n > 0 && (i + 1) % +n === 0,
    letzte = +(x.geprueft || '').slice(0, 4) || 0;
  let pruefen = letzte && +x.pruefungAlle > 0 ? Math.max(jahr, letzte + +x.pruefungAlle) : jahr;
  return Array.from({ length: jahre }, (_, i) => {
    const l = faellig.splice(0, Math.min(je, alle.length));
    faellig.push(...l);
    const j = jahr + i,
      pruefung = +x.pruefungAlle > 0 && j === pruefen;
    if (pruefung) pruefen += +x.pruefungAlle;
    return {
      jahr: j,
      auftraege: l.map(y => y.a),
      stab: turnus(x.stabAlle, i),
      verbund: turnus(x.verbundAlle, i),
      pruefung
    };
  });
}
