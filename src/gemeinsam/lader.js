/* Das bewegte Logo von Plan118. Meldungen, die mit «…» enden, zeigen es von selbst, denn dann arbeitet das Programm noch. */
export const Lader = (() => {
  const quelle = '/gemeinsam/lader.svg',
    bild = px => Object.assign(new Image(px, px), { src: quelle, alt: '', className: 'lader' });
  const m = document.getElementById('meldung');
  if (m)
    new MutationObserver(() => {
      const an = /…$/.test(m.textContent.trim()),
        da = m.querySelector('.lader');
      if (an && !da) {
        const b = bild(26);
        b.style.cssText =
          'vertical-align:-7px;margin-right:10px;background:#fff;border-radius:6px;padding:2px;box-sizing:content-box';
        m.prepend(b);
      } else if (!an) da?.remove();
    }).observe(m, { childList: true, characterData: true, subtree: true });
  return { bild };
})();
