// Wartet, bis eine Karte für den Druck fertig gezeichnet ist. fehler(): eine Kachel oder Schrift kam nicht an.
export const karteBereit = (karte, { frist, fehler }) =>
  new Promise((gut, schlecht) => {
    const uhr = setTimeout(
      () => schlecht(new Error('Die Karte wurde nicht rechtzeitig geladen. Bitte nochmals versuchen.')),
      frist
    );
    karte.on('error', e => {
      fehler();
      console.warn(e.error);
      if (karte.style?._loaded) return;
      clearTimeout(uhr);
      schlecht(new Error('Die Karte konnte nicht geladen werden. Internetverbindung prüfen.'));
    });
    karte.once('idle', () => {
      clearTimeout(uhr);
      gut();
    });
  });
