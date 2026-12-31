/* Was in ein Dossier gehört: Ohne Ortschaft alles, sonst nur, was dort gilt.
   Lässt sich keine Ortschaft herausfinden, bleibt es dabei und gilt als unklar. m.wahl={Schlüssel: true|false} ist die Wahl von Hand und geht vor. */
export const ohnePlz = o => o.trim().replace(/^\d{4}\s*/, '');
// «8953 Musterwil» und «Musterwil (ZH)» sind dieselbe Ortschaft
const glatt = o =>
  ohnePlz(o)
    .replace(/\s*\([A-Z]{2}\)$/, '')
    .toLowerCase();
export const gleicherOrt = (a, b) => glatt(a) === glatt(b);
// Ein Hochwasserplan besteht aus vielen Blättern, gewählt wird er als Ganzes
export const wahlSchluessel = (art, x) => `${art}:${art === 'hochwasser' ? x.schluessel.split('/')[0] : x.schluessel}`;
const genannt = (text, orte) => {
  const t = ` ${text.toLowerCase().replace(/[^\p{L}\d]+/gu, ' ')} `;
  return orte.filter(o => t.includes(` ${glatt(o).replace(/[^\p{L}\d]+/gu, ' ')} `));
};

/* Für welche Ortschaften gilt es? {orte: [Name], grund} oder {alle: true, grund}, leer heisst unbekannt */
function geltung(art, x, orte, plaene) {
  if (art === 'einsatzplan' || art === 'feuerwehrplan') return { orte: x.ort.trim() ? [x.ort] : [] };
  if (art === 'hochwasser') return { orte: orte.some(o => gleicherOrt(o, x.ort)) ? [x.ort] : [] };
  const g = x.gilt;
  if (g?.art === 'gebiet') return { alle: true, grund: 'Ganzes Einsatzgebiet' };
  let l = g?.text ? genannt(g.text, orte) : [];
  // Eine Ortschaft, die sonst niemand kennt, ist trotzdem eine andere
  if (g?.art === 'ortschaft' && g.text.trim() && !l.length) l = [g.text];
  if (art === 'einsatzkonzept')
    l.push(...plaene.filter(p => p.konzepte?.includes(x.schluessel) && p.ort.trim()).map(p => p.ort));
  return { orte: l.length ? l : genannt(x.name, orte) };
}
/* {dabei, unklar, vonHand, vorgabe, grund, orte, alle}. m.nurWahl: Nur was von Hand gewählt ist, gehört hinein. */
export function zuordnung(m, art, x, orte, plaene) {
  const g = geltung(art, x, orte, plaene),
    unbekannt = !g.alle && !g.orte.length,
    vorgabe =
      !m.nurWahl && (!m.orte.length || !!g.alle || unbekannt || g.orte.some(o => m.orte.some(p => gleicherOrt(o, p)))),
    hand = m.wahl?.[wahlSchluessel(art, x)];
  return {
    dabei: hand ?? vorgabe,
    vorgabe,
    unklar: !m.nurWahl && !!m.orte.length && unbekannt,
    orte: g.orte || [],
    alle: !!g.alle,
    vonHand: hand !== undefined,
    grund: g.grund || (unbekannt ? 'Ohne Ortschaft' : [...new Set(g.orte.map(ohnePlz))].join(', '))
  };
}
