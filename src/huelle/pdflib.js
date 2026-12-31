/* pdf-lib ist gross und wird darum erst geladen, wenn die Hülle ein PDF zusammensetzt */
import { el } from './grund.js';

export const pdfLib = () =>
  window.PDFLib ||
  new Promise((r, x) => {
    const s = el('script', { src: 'fremd/pdf-lib.js' });
    s.onload = () => r(window.PDFLib);
    s.onerror = () => x(new Error('Das PDF lässt sich nicht erstellen.'));
    document.head.append(s);
  });
