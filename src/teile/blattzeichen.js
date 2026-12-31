/* Zeichen vor den Abschnitten eines Blatts: Uhr, Warnung, Buch, Dokument, Info */
import { el } from '../gemeinsam/dom.js';

export function blattzeichen(typ, farbe, schrift) {
  const c = el('canvas', { width: 240, height: 240 }),
    x = c.getContext('2d');
  x.scale(8, 8);
  x.fillStyle = x.strokeStyle = farbe;
  x.lineCap = x.lineJoin = 'round';
  if (typ === 'uhr') {
    x.lineWidth = 2.4;
    x.beginPath();
    x.arc(15, 17, 10, 0, 7);
    x.stroke();
    x.beginPath();
    x.moveTo(15, 17);
    x.arc(15, 17, 6.5, -Math.PI / 2, 0);
    x.fill();
    x.fillRect(11, 2, 8, 2.6);
    x.fillRect(13.8, 3, 2.4, 4);
    x.beginPath();
    x.moveTo(23.5, 6.5);
    x.lineTo(25, 8);
    x.stroke();
  }
  if (typ === 'warn') {
    x.lineWidth = 3;
    x.beginPath();
    x.moveTo(15, 4);
    x.lineTo(28, 26);
    x.lineTo(2, 26);
    x.closePath();
    x.fill();
    x.stroke();
    x.fillStyle = '#fff';
    x.fillRect(13.6, 10, 2.8, 9);
    x.beginPath();
    x.arc(15, 22.6, 1.7, 0, 7);
    x.fill();
  }
  if (typ === 'buch') {
    x.lineWidth = 1.8;
    x.strokeRect(4, 3, 21, 24);
    x.beginPath();
    x.moveTo(8.5, 3);
    x.lineTo(8.5, 27);
    x.stroke();
    x.beginPath();
    x.arc(16.7, 12, 2.8, 0, 7);
    x.stroke();
    x.beginPath();
    x.moveTo(11.5, 21);
    x.quadraticCurveTo(11.5, 17, 16.7, 17);
    x.quadraticCurveTo(22, 17, 22, 21);
    x.closePath();
    x.stroke();
  }
  if (typ === 'dok') {
    x.lineWidth = 2.2;
    x.beginPath();
    x.moveTo(5, 2);
    x.lineTo(18, 2);
    x.lineTo(25, 9);
    x.lineTo(25, 28);
    x.lineTo(5, 28);
    x.closePath();
    x.stroke();
    x.beginPath();
    x.moveTo(18, 2);
    x.lineTo(18, 9);
    x.lineTo(25, 9);
    x.stroke();
    for (const y of [13, 16.5, 20, 23.5]) {
      x.beginPath();
      x.moveTo(9, y);
      x.lineTo(21, y);
      x.stroke();
    }
  }
  if (typ === 'info') {
    x.beginPath();
    x.arc(15, 15, 13.5, 0, 7);
    x.fill();
    x.fillStyle = '#fff';
    x.font = `bold 23px ${schrift}`;
    x.textAlign = 'center';
    x.fillText('i', 15, 23);
  }
  return c;
}
