/* Eigene Punkte aus Erfahrung: Plan118 sucht in den Karten, was dort das Problem sein könnte */
import { strecke } from '../teile/kartenblatt.js';
import { neueId } from './grund.js';
import { EREIGNISSE, REGEN, STUFEN } from './stufen.js';
import { zustand } from './zustand.js';

// Kürzester Abstand zu einer Linie
function abstand(p, l) {
  let best = l.length ? strecke(p, l[0]) : Infinity;
  for (let i = 1; i < l.length; i++) {
    const [a, b] = [l[i - 1], l[i]],
      n = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 || 1,
      t = Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / n));
    best = Math.min(best, strecke(p, [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]));
  }
  return best;
}
const naechste = (p, l, linie = x => x.l) =>
  l.map(x => ({ x, m: abstand(p, linie(x)) })).sort((a, b) => a.m - b.m)[0] || { m: Infinity };

/* Ergebnis: {t: Wassertiefen, gruende: Sätze, arten: wofür Bausteine passen, bach, strasse} */
export function untersuchen(p, k = zustand.karte) {
  const t = k.tiefeAn(p),
    bach = naechste(p, k.baeche),
    dole = naechste(p, k.eingedolt, l => l),
    strasse = naechste(p, k.strassen),
    regen = k.regenAn(p),
    gruende = [],
    arten = [],
    erst = Object.keys(EREIGNISSE).find(q => t[q]),
    m = x => `${Math.max(1, Math.round(x))} m`;
  if (erst)
    gruende.push(
      `Gefahrenkarte: Hier steht ab ${EREIGNISSE[erst]} Wasser, ${STUFEN[t[erst]][0]}` +
        (t[300] > t[erst] ? `, bei HQ300 ${STUFEN[t[300]][0]}.` : '.')
    );
  else if (t.ohne)
    gruende.push('Gefahrenkarte: Beim Extremhochwasser steht hier Wasser. Wie tief, hat der Kanton nicht untersucht.');
  for (const v of k.vorschlaege.filter(v => v.art === 'bach' && strecke(v.p, p) < 80).slice(0, 2))
    gruende.push(`Schwachstelle am Gewässer in ${m(strecke(v.p, p))}: ${v.name}. ${v.text}.`);
  if (dole.m < 40)
    gruende.push(
      `Eingedolter Bach in ${m(dole.m)}: Der Einlauf kann verstopfen, dann fliesst das Wasser oberirdisch weiter.`
    );
  if (bach.m < 40) gruende.push(`${bach.x.name} in ${m(bach.m)}: kann über die Ufer treten oder Schwemmholz stauen.`);
  if (regen)
    gruende.push(
      `Oberflächenabfluss: Bei Starkregen läuft hier Wasser zusammen, ${REGEN[regen][0]}. Das passiert auch weit weg von einem Bach.`
    );
  for (const v of k.vorschlaege.filter(v => !['bach', 'strasse'].includes(v.art) && strecke(v.p, p) < 40).slice(0, 2)) {
    gruende.push(`Betroffen in der Nähe: ${v.name}, ${v.text}.`);
    arten.push(...(v.arten || [v.art]));
  }
  if (!gruende.length)
    gruende.push(
      'In den Karten ist hier nichts verzeichnet. Mögliche Gründe vor Ort prüfen: verstopfte Schächte, Rückstau aus der Kanalisation, Hangwasser, eine Senke.'
    );
  if (bach.m < 25 || dole.m < 25) arten.unshift('bach');
  if (strasse.m < 12) arten.push('strasse');
  if (!arten.length) arten.push(bach.m < 80 ? 'bach' : 'wohnen');
  return {
    t,
    gruende,
    arten: [...new Set(arten)],
    bach: bach.m < 60 ? bach.x.name : '',
    strasse: strasse.m < 60 ? strasse.x.name : ''
  };
}
export function eigenerPunkt(p) {
  const { t, gruende, arten, bach, strasse } = untersuchen(p);
  return {
    id: 'eigen-' + neueId(),
    art: 'eigen',
    arten,
    name: strasse || bach || 'Eigener Punkt',
    text: 'Aus Erfahrung',
    gewaesser: bach,
    p,
    t,
    gruende
  };
}
