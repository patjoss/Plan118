/* Läuft als eigener Hintergrundprozess, damit die Oberfläche beim Laden bedienbar bleibt */
import './projektion-arbeiter.js';
import '../gemeinsam/projektion.js';
import { gemeindeLaden } from './laden.js';

onmessage = async ({ data: name }) => {
  try {
    const d = await gemeindeLaden(name, (text, teil) => postMessage({ text, teil })),
      gepackt = new Response(new Blob([JSON.stringify(d)]).stream().pipeThrough(new CompressionStream('gzip')));
    postMessage({ fertig: await gepackt.arrayBuffer() });
  } catch (e) {
    postMessage({ fehler: e.message });
  }
};
