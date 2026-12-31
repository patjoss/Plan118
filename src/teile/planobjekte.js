/* Die in Einsatzplänen markierten Gebäude, für «AV farbig» */
import { zustand } from '#werkzeug';
import { umrandeteMalen } from './avkarte.js';

// Nur was in einem Einsatzplan markiert ist. An einer Adresse können Haus und Garage stehen, geraten wird darum nicht.
async function markierte() {
  let d;
  try {
    d = await zustand.wurzel.getDirectoryHandle('daten');
  } catch (e) {
    if (e.name === 'NotFoundError') return [];
    throw e;
  }
  const rest = [],
    m = new Map();
  for await (const [n, h] of d.entries()) if (/^EP_.+\.json$/.test(n) && !/ \(\d+\)\.json$/.test(n)) rest.push(h);
  await Promise.all(
    Array.from({ length: 8 }, async () => {
      for (let h; (h = rest.pop());)
        try {
          for (const b of JSON.parse(await (await h.getFile()).text()).karte?.gebaeude || []) m.set(b.id, b);
        } catch (e) {
          console.warn(h.name, e);
        }
    })
  );
  return [...m.values()];
}
export const planGebaeudeMalen = async (x, P, s) => umrandeteMalen(x, await markierte(), P, s);
