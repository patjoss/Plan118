/* ---------- Verkehr und Anlass ----------
   Selbst gezeichnete Zeichen für Sperrungen und Umleitungen, zum Beispiel an einem Fest. Die Signale sind den Schweizer
   Strassensignalen nachempfunden, aber keine massgenauen Vorlagen. max: höchstens so viele Buchstaben im Zeichen. */
import { SYM, Z } from './signaturen.js';
import { GRUPPEN, LINIEN } from './zeichen.js';

const SIGNAL = { rot: '#d5141b', blau: '#0b5ba8', orange: '#f39200', anlass: '#6a2c91' };
const V = {
  verbot(x) {
    Z.kreis(x, 0, 0, 11.6, '#fff', SIGNAL.rot, 4);
  },
  gebot(x) {
    Z.kreis(x, 0, 0, 13.4, SIGNAL.blau, '#fff', 1);
  },
  tafel(x, w = 26, h = 26) {
    x.beginPath();
    x.roundRect(-w / 2, -h / 2, w, h, 2.5);
    x.fillStyle = SIGNAL.blau;
    x.fill();
    x.strokeStyle = '#fff';
    x.lineWidth = 1;
    x.stroke();
  },
  pfeil(x, f = '#fff') {
    Z.linie(
      x,
      [
        [0, 9],
        [0, -3]
      ],
      f,
      4
    );
    Z.poly(
      x,
      [
        [0, -10],
        [7, -1.5],
        [-7, -1.5]
      ],
      f
    );
  },
  parkverbot(x, kreuz) {
    Z.kreis(x, 0, 0, 12, SIGNAL.blau, SIGNAL.rot, 3);
    Z.linie(
      x,
      [
        [-7.6, -7.6],
        [7.6, 7.6]
      ],
      SIGNAL.rot,
      3
    );
    if (kreuz)
      Z.linie(
        x,
        [
          [-7.6, 7.6],
          [7.6, -7.6]
        ],
        SIGNAL.rot,
        3
      );
  },
  warnung(x) {
    x.lineJoin = 'round';
    Z.poly(
      x,
      [
        [0, -12],
        [14, 12],
        [-14, 12]
      ],
      '#fff',
      SIGNAL.rot,
      3.6
    );
  },
  // Schrift passt sich der Breite an und steht nie auf dem Kopf
  schrift(x, t, b, px, f, rot = 0, y = 0.6) {
    x.save();
    const r = ((rot % 360) + 360) % 360;
    if (r > 90 && r <= 270) x.rotate(Math.PI);
    x.font = `bold ${px}px Arial`;
    const w = x.measureText(t).width;
    Z.text(x, t, w > b ? (px * b) / w : px, f, y);
    x.restore();
  },
  kasten(x, w, h) {
    x.beginPath();
    x.roundRect(-w / 2, -h / 2, w, h, 2);
    x.fillStyle = '#fff';
    x.fill();
    x.strokeStyle = SIGNAL.anlass;
    x.lineWidth = 1.8;
    x.stroke();
  }
};
const VS = 'Signale und Umleitung',
  AN = 'Anlass';
Object.assign(SYM, {
  vfahrverbot: {
    g: VS,
    name: 'Fahrverbot',
    w: 28,
    h: 28,
    z(x) {
      V.verbot(x);
    }
  },
  veinfahrt: {
    g: VS,
    name: 'Einfahrt verboten',
    w: 28,
    h: 28,
    z(x) {
      Z.kreis(x, 0, 0, 13.4, SIGNAL.rot, '#fff', 1);
      x.fillStyle = '#fff';
      x.fillRect(-9, -2.6, 18, 5.2);
    }
  },
  vumleitung: {
    g: VS,
    name: 'Wegweiser Umleitung',
    w: 66,
    h: 22,
    dreh: 1,
    text: 'Umleitung',
    max: 16,
    z(x, s) {
      Z.poly(
        x,
        [
          [-32, -10],
          [22, -10],
          [32, 0],
          [22, 10],
          [-32, 10]
        ],
        SIGNAL.orange,
        '#111',
        1.2
      );
      x.save();
      x.translate(-4, 0);
      V.schrift(x, s?.text || 'Umleitung', 50, 11, '#111', s?.rot);
      x.restore();
    }
  },
  vumpfeil: {
    g: VS,
    name: 'Umleitungspfeil',
    w: 28,
    h: 28,
    dreh: 1,
    z(x) {
      x.beginPath();
      x.roundRect(-13, -13, 26, 26, 2.5);
      x.fillStyle = SIGNAL.orange;
      x.fill();
      x.strokeStyle = '#111';
      x.lineWidth = 1.2;
      x.stroke();
      V.pfeil(x, '#111');
    }
  },
  vrichtung: {
    g: VS,
    name: 'Fahrtrichtung',
    w: 28,
    h: 28,
    dreh: 1,
    z(x) {
      V.gebot(x);
      V.pfeil(x);
    }
  },
  veinbahn: {
    g: VS,
    name: 'Einbahnstrasse',
    w: 28,
    h: 28,
    dreh: 1,
    z(x) {
      V.tafel(x);
      V.pfeil(x);
    }
  },
  vsackgasse: {
    g: VS,
    name: 'Sackgasse',
    w: 28,
    h: 28,
    z(x) {
      V.tafel(x);
      Z.linie(
        x,
        [
          [0, 10],
          [0, -3]
        ],
        '#fff',
        4.4
      );
      x.fillStyle = SIGNAL.rot;
      x.fillRect(-7.5, -8, 15, 5);
      x.strokeStyle = '#fff';
      x.lineWidth = 0.8;
      x.strokeRect(-7.5, -8, 15, 5);
    }
  },
  vparkverbot: {
    g: VS,
    name: 'Parkieren verboten',
    w: 28,
    h: 28,
    z(x) {
      V.parkverbot(x);
    }
  },
  vhalteverbot: {
    g: VS,
    name: 'Halten verboten',
    w: 28,
    h: 28,
    z(x) {
      V.parkverbot(x, true);
    }
  },
  vparkplatz: {
    g: VS,
    name: 'Parkplatz',
    w: 28,
    h: 28,
    z(x) {
      V.tafel(x);
      Z.text(x, 'P', 19, '#fff', 1);
    }
  },
  vtempo: {
    g: VS,
    name: 'Höchstgeschwindigkeit',
    w: 28,
    h: 28,
    text: '30',
    max: 3,
    z(x, s) {
      V.verbot(x);
      V.schrift(x, s?.text || '30', 16, 13, '#111');
    }
  },
  vgefahr: {
    g: VS,
    name: 'Andere Gefahren',
    w: 32,
    h: 30,
    z(x) {
      V.warnung(x);
      Z.text(x, '!', 15, '#111', 3.4);
    }
  },
  vbus: {
    g: VS,
    name: 'Haltestelle',
    w: 30,
    h: 28,
    text: 'BUS',
    max: 8,
    z(x, s) {
      V.tafel(x, 28, 26);
      V.schrift(x, s?.text || 'BUS', 23, 11, '#fff');
    }
  },
  vfalt: {
    g: VS,
    name: 'Faltsignal Feuerwehr',
    w: 50,
    h: 46,
    text: 'Feuerwehr',
    max: 14,
    z(x, s) {
      for (const a of [-1, 1])
        Z.linie(
          x,
          [
            [a * 12, 14],
            [a * 17, 22]
          ],
          '#444',
          2
        );
      x.lineJoin = 'round';
      Z.poly(
        x,
        [
          [0, -20],
          [15, 5],
          [-15, 5]
        ],
        '#fff',
        SIGNAL.rot,
        3.8
      );
      Z.text(x, '!', 15, '#111', -3.2);
      x.beginPath();
      x.roundRect(-24, 6, 48, 11, 1.5);
      x.fillStyle = SIGNAL.rot;
      x.fill();
      x.strokeStyle = '#fff';
      x.lineWidth = 0.8;
      x.stroke();
      V.schrift(x, s?.text || 'Feuerwehr', 44, 8.8, '#fff', 0, 12);
    }
  },
  vlatte: {
    g: VS,
    name: 'Abschrankung',
    w: 52,
    h: 18,
    dreh: 1,
    z(x) {
      for (const a of [-17, 17])
        Z.linie(
          x,
          [
            [a, -2],
            [a, 8]
          ],
          '#444',
          2.2
        );
      x.fillStyle = '#fff';
      x.fillRect(-25, -7, 50, 9);
      x.save();
      x.beginPath();
      x.rect(-25, -7, 50, 9);
      x.clip();
      for (let i = -28; i < 28; i += 14)
        Z.poly(
          x,
          [
            [i, 2],
            [i + 7, 2],
            [i + 12, -7],
            [i + 5, -7]
          ],
          SIGNAL.rot
        );
      x.restore();
      x.strokeStyle = '#333';
      x.lineWidth = 0.8;
      x.strokeRect(-25, -7, 50, 9);
    }
  },
  vkegel: {
    g: VS,
    name: 'Leitkegel',
    w: 20,
    h: 24,
    z(x) {
      Z.poly(
        x,
        [
          [-2, -10],
          [2, -10],
          [6.5, 7],
          [-6.5, 7]
        ],
        SIGNAL.orange,
        '#7a3b00',
        0.8
      );
      Z.poly(
        x,
        [
          [-3.4, -4.5],
          [3.4, -4.5],
          [4.7, 0.5],
          [-4.7, 0.5]
        ],
        '#fff'
      );
      x.fillStyle = SIGNAL.orange;
      x.fillRect(-9, 7, 18, 3.4);
    }
  },
  vblock: {
    g: VS,
    name: 'Fahrzeugsperre',
    w: 44,
    h: 18,
    dreh: 1,
    z(x) {
      Z.poly(
        x,
        [
          [-21, 7],
          [-17, -7],
          [17, -7],
          [21, 7]
        ],
        '#8b929b',
        '#111',
        1.2
      );
      Z.linie(
        x,
        [
          [0, -7],
          [0, 7]
        ],
        '#111',
        1
      );
    }
  },
  vdienst: {
    g: VS,
    name: 'Verkehrsdienst',
    w: 28,
    h: 34,
    z(x) {
      Z.kreis(x, 0, -10.5, 4.4, '#ffd9b8', '#111', 1);
      Z.poly(
        x,
        [
          [-6.5, -4.5],
          [6.5, -4.5],
          [6.5, 8],
          [-6.5, 8]
        ],
        SIGNAL.orange,
        '#111',
        1
      );
      Z.linie(
        x,
        [
          [-6, 1],
          [6, 1]
        ],
        '#fff',
        2
      );
      Z.linie(
        x,
        [
          [6.5, -3],
          [12.5, -9]
        ],
        '#111',
        2.2
      );
      for (const a of [-3, 3])
        Z.linie(
          x,
          [
            [a, 8],
            [a, 15.5]
          ],
          '#111',
          2.4
        );
    }
  },
  abuehne: {
    g: AN,
    name: 'Bühne',
    w: 52,
    h: 26,
    dreh: 1,
    text: 'Bühne',
    max: 14,
    z(x, s) {
      V.kasten(x, 50, 24);
      x.fillStyle = SIGNAL.anlass;
      x.fillRect(-25, 8, 50, 4);
      x.save();
      V.schrift(
        x,
        s?.text || 'Bühne',
        44,
        11.5,
        SIGNAL.anlass,
        s?.rot,
        (((s?.rot || 0) % 360) + 360) % 360 > 90 && (((s?.rot || 0) % 360) + 360) % 360 <= 270 ? 2.4 : -1.6
      );
      x.restore();
    }
  },
  azelt: {
    g: AN,
    name: 'Zelt',
    w: 36,
    h: 30,
    z(x) {
      Z.poly(
        x,
        [
          [0, -13],
          [16, -1],
          [13, -1],
          [13, 13],
          [-13, 13],
          [-13, -1],
          [-16, -1]
        ],
        '#fff',
        SIGNAL.anlass,
        1.8
      );
      Z.poly(
        x,
        [
          [0, 1],
          [5, 13],
          [-5, 13]
        ],
        SIGNAL.anlass
      );
    }
  },
  astand: {
    g: AN,
    name: 'Verkaufsstand',
    w: 34,
    h: 30,
    z(x) {
      V.kasten(x, 28, 24);
      for (let i = 0; i < 5; i++) {
        x.beginPath();
        x.arc(-12.8 + i * 6.4, -5, 3.2, 0, Math.PI);
        x.fillStyle = i % 2 ? '#fff' : SIGNAL.anlass;
        x.fill();
        x.strokeStyle = SIGNAL.anlass;
        x.lineWidth = 1;
        x.stroke();
      }
      x.fillStyle = SIGNAL.anlass;
      x.fillRect(-16, -12, 32, 7);
      x.fillRect(-14, 5, 28, 2);
    }
  },
  akasse: {
    g: AN,
    name: 'Eingang, Kasse',
    w: 48,
    h: 22,
    text: 'Eingang',
    max: 14,
    z(x, s) {
      V.kasten(x, 46, 20);
      V.schrift(x, s?.text || 'Eingang', 40, 11, SIGNAL.anlass);
    }
  },
  awc: {
    g: AN,
    name: 'WC',
    w: 30,
    h: 24,
    z(x) {
      V.kasten(x, 28, 22);
      Z.text(x, 'WC', 12.5, SIGNAL.anlass, 0.8);
    }
  }
});
Object.assign(LINIEN, {
  umleitung: { name: 'Umleitung', farbe: SIGNAL.orange, lw: 4, spitze: 'voll', kurve: 1 },
  sperrung: { name: 'Gesperrte Strecke', farbe: SIGNAL.rot, lw: 7, spitze: 'band' }
});

GRUPPEN.splice(GRUPPEN.indexOf('Verkehr') + 1, 0, VS, AN);
