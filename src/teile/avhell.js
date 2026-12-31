import { NAH, NAMEN_AB, holeNamen, namenMalen } from './avkarte.js';
import { hellen } from './avton.js';
import { ebWms } from './ebenen/dienste.js';
import { imKanton } from './vermessung.js';

/* AV hell ohne Parzellennummern: Der Bund liefert sie fest im Bild, der Kanton Zürich als eigene Ebene, die hier fehlt.
   Deckt die Karte darunter zu. Ausserhalb des Kantons und von weitem ist das Bild durchsichtig. */
const OHNE_NUMMERN = {
  url: 'https://wms.zh.ch/AVfarbigZH',
  version: '1.3.0',
  crs: 'EPSG:2056',
  layer: ['hintergrund-weiss', 'LCSFC-1', 'LCSFC', 'LCSFPROJ', 'SOSFC-1', 'SOSFC', 'RESF-1', 'RESF', 'SOLI', 'SOPT']
};
// Gärten und Plätze weiss wie auf der Karte des Bundes
function gartenWeiss(x) {
  const d = x.getImageData(0, 0, x.canvas.width, x.canvas.height),
    p = d.data;
  for (let i = 0; i < p.length; i += 4) {
    const [r, g, b] = [p[i], p[i + 1], p[i + 2]],
      garten = r > 225 && g > r && g - b > 25,
      platz = r > 234 && r === g && g === b;
    if (garten || platz) p[i] = p[i + 1] = p[i + 2] = 255;
  }
  x.putImageData(d, 0, 0);
}
export async function ohneParzellenMalen(x, g, P, m, s, signal, hindernisse) {
  if (!imKanton(g)) return;
  const [namen] = await Promise.all([
    m / s >= NAMEN_AB ? holeNamen(g, signal) : { namen: [], achsen: new Map() },
    ebWms(OHNE_NUMMERN, x, g, m, P, signal)
  ]);
  gartenWeiss(x);
  hellen(x);
  namenMalen(x, namen, P, (m / s >= NAH ? 14 : 11) * s, s, m, hindernisse);
}
