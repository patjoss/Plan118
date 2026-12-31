/* Ein Knopf der Palette lässt sich auf die Karte ziehen. Ein Klick ohne Ziehen bleibt ein Klick.
   bild(): was am Zeiger hängt. versatz: Lage zum Zeiger. beginnen(), ueber(e oder null), setzen(e), abbrechen(). */
export function ziehbar(knopf, { flaeche, bild, versatz = [0, 0], beginnen, ueber, setzen, abbrechen }) {
  let gezogen = false;
  const klick = knopf.onclick;
  knopf.onclick = e => {
    if (gezogen) gezogen = false;
    else klick(e);
  };
  knopf.ondragstart = e => e.preventDefault();
  knopf.onpointerdown = ev => {
    if (ev.button || ev.pointerType === 'touch') return;
    let fliegt = null;
    const drin = e => {
        const r = flaeche.getBoundingClientRect();
        return e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom;
      },
      ende = new AbortController(),
      weg = () => {
        ende.abort();
        fliegt?.remove();
        document.body.classList.remove('zieht');
      },
      stopp = () => {
        weg();
        if (gezogen) abbrechen();
        gezogen = false;
      },
      hoeren = (art, f, capture = false) => addEventListener(art, f, { signal: ende.signal, capture });
    hoeren('pointermove', e => {
      if (!fliegt) {
        if (Math.hypot(e.clientX - ev.clientX, e.clientY - ev.clientY) < 6) return;
        gezogen = true;
        beginnen();
        fliegt = bild();
        fliegt.className = 'fliegt';
        document.body.append(fliegt);
        document.body.classList.add('zieht');
      }
      const d = drin(e);
      fliegt.style.left = e.clientX + versatz[0] + 'px';
      fliegt.style.top = e.clientY + versatz[1] + 'px';
      fliegt.hidden = d;
      ueber(d ? e : null);
    });
    hoeren('pointerup', e => {
      weg();
      if (!gezogen) return;
      // Erst nach dem Klick, der jetzt noch folgt
      setTimeout(() => {
        gezogen = false;
      });
      if (drin(e)) setzen(e);
      else abbrechen();
    });
    hoeren('pointercancel', stopp);
    hoeren(
      'keydown',
      e => {
        if (e.key !== 'Escape') return;
        e.stopPropagation();
        stopp();
      },
      true
    );
  };
}
