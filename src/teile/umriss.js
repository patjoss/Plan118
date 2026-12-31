// Text mit hellem Rand, damit er auf jeder Karte lesbar bleibt
export const umrissMit =
  schrift =>
  (x, t, px, farbe, X, Y, align = 'center') => {
    x.font = `bold ${px}px ${schrift}`;
    x.textAlign = align;
    x.textBaseline = 'middle';
    x.lineJoin = 'round';
    x.strokeStyle = '#ffffffe0';
    x.lineWidth = px * 0.32;
    x.strokeText(t, X, Y);
    x.fillStyle = farbe;
    x.fillText(t, X, Y);
  };
