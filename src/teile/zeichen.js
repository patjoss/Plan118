import { GRUEN, ORANGE, ROT, SYM, Z } from './signaturen.js';

// Eigene Mittel, Plätze und Schäden, nachgezeichnet nach FKS «Einsatzführung» 11/2022 (Faltkarte Signaturen).
// Mittelpunkt bei 0/0, Masse in Punkten auf dem A3-Plan. dreh: drehbar, beschriftbar: Text im Zeichen änderbar.
export const MITTEL = '#0070c0';
const M = {
  rahmen(x, w, h) {
    x.fillStyle = '#fff';
    x.fillRect(-w / 2, -h / 2, w, h);
    x.strokeStyle = MITTEL;
    x.lineWidth = 1.6;
    x.strokeRect(-w / 2, -h / 2, w, h);
  },
  l(x, p, lw = 1.6) {
    Z.linie(x, p, MITTEL, lw);
  },
  t(x, t, px, y = 0, xx = 0) {
    Z.text(x, t, px, MITTEL, y, xx);
  },
  rund(x, t, px = 11) {
    Z.kreis(x, 0, 0, 13, '#fff', MITTEL, 1.6);
    M.t(x, t, px, 0.7);
  },
  fahrzeug(x) {
    M.rahmen(x, 46, 22);
    M.l(x, [
      [11, -11],
      [11, 11]
    ]);
    M.l(x, [
      [11, -11],
      [23, 0],
      [11, 11]
    ]);
  },
  fahne(x, n) {
    Z.kreis(x, -4, 11, 5.4, '#fff', MITTEL, 1.8);
    M.l(
      x,
      [
        [-4, 5.6],
        [-4, -17]
      ],
      1.8
    );
    for (let i = 0; i < n; i++)
      M.l(
        x,
        [
          [-4, -16.2 + i * 5.4],
          [9, -16.2 + i * 5.4]
        ],
        1.8
      );
  },
  sprossen(x, b, y1, y2) {
    for (const a of [-b, b])
      M.l(x, [
        [a, y1],
        [a, y2]
      ]);
    for (let y = y1 + 3; y < y2; y += 5)
      M.l(
        x,
        [
          [-b, y],
          [b, y]
        ],
        1.3
      );
  },
  schaden(x, t, f) {
    Z.kreis(x, 0, 0, 13, f, '#111', 1);
    Z.text(x, t, 15, f === '#ffed00' || f === ORANGE ? '#111' : '#fff', 0.8);
  },
  striche(x, n) {
    for (let i = 0; i < n; i++) {
      const d = (i - (n - 1) / 2) * 8;
      Z.linie(
        x,
        [
          [-13 + d, 13],
          [13 + d, -13]
        ],
        ROT,
        1.8
      );
      Z.linie(
        x,
        [
          [-13 + d, -13],
          [13 + d, 13]
        ],
        ROT,
        1.8
      );
    }
  }
};
const EIGENE = {
  el: {
    g: 'Führung',
    name: 'Einsatzleitung',
    w: 30,
    h: 38,
    z(x) {
      M.fahne(x, 3);
    }
  },
  of: {
    g: 'Führung',
    name: 'Offizier, Abschnittsleiter',
    w: 30,
    h: 38,
    z(x) {
      M.fahne(x, 2);
    }
  },
  kpf: {
    g: 'Führung',
    name: 'KP Front',
    w: 26,
    h: 44,
    z(x) {
      M.l(x, [
        [-10, -9],
        [-10, 20]
      ]);
      Z.kreis(x, 0, -9, 10, '#fff', MITTEL, 1.6);
      M.t(x, 'F', 11, -8.4);
    }
  },
  kpr: {
    g: 'Führung',
    name: 'KP Rückwärtiges',
    w: 26,
    h: 44,
    z(x) {
      M.l(x, [
        [-10, -9],
        [-10, 20]
      ]);
      Z.kreis(x, 0, -9, 10, '#fff', MITTEL, 1.6);
      M.t(x, 'R', 11, -8.4);
    }
  },
  info: {
    g: 'Führung',
    name: 'Informationszentrum',
    w: 32,
    h: 32,
    z(x) {
      Z.poly(
        x,
        [
          [0, -15],
          [15, 0],
          [0, 15],
          [-15, 0]
        ],
        '#fff',
        MITTEL,
        1.6
      );
      M.t(x, 'i', 13, 0.6);
    }
  },
  medien: {
    g: 'Führung',
    name: 'Medienkontaktstelle',
    w: 22,
    h: 32,
    z(x) {
      M.rahmen(x, 20, 30);
      M.t(x, 'i', 13);
    }
  },
  beob: {
    g: 'Führung',
    name: 'Beobachtungsposten',
    w: 36,
    h: 32,
    z(x) {
      Z.poly(
        x,
        [
          [0, -14],
          [16, 13],
          [-16, 13]
        ],
        '#fff',
        MITTEL,
        1.6
      );
      M.t(x, 'FW', 9, 6);
    }
  },
  tlf: {
    g: 'Fahrzeuge',
    name: 'Tanklöschfahrzeug',
    w: 48,
    h: 24,
    dreh: 1,
    text: 'TLF',
    z(x, s) {
      M.fahrzeug(x);
      M.schrift(x, s);
    }
  },
  klf: {
    g: 'Fahrzeuge',
    name: 'Kleinlöschfahrzeug',
    w: 48,
    h: 24,
    dreh: 1,
    text: 'KLF',
    z(x, s) {
      M.fahrzeug(x);
      M.schrift(x, s);
    }
  },
  fzg: {
    g: 'Fahrzeuge',
    name: 'Fahrzeug',
    w: 48,
    h: 24,
    dreh: 1,
    text: 'FZG',
    z(x, s) {
      M.fahrzeug(x);
      M.schrift(x, s);
    }
  },
  adlf: {
    g: 'Fahrzeuge',
    name: 'Autodrehleiter',
    w: 48,
    h: 24,
    dreh: 1,
    z(x) {
      M.fahrzeug(x);
      for (const y of [-5, 5])
        M.l(
          x,
          [
            [-23, y],
            [11, y]
          ],
          1.3
        );
      for (let a = -18; a < 11; a += 5.6)
        M.l(
          x,
          [
            [a, -5],
            [a, 5]
          ],
          1.3
        );
    }
  },
  hrf: {
    g: 'Fahrzeuge',
    name: 'Hubrettungsfahrzeug',
    w: 48,
    h: 24,
    dreh: 1,
    z(x) {
      M.fahrzeug(x);
      M.l(
        x,
        [
          [-23, -3],
          [2, 5],
          [-23, 9]
        ],
        1.3
      );
    }
  },
  ms: {
    g: 'Löschwasser und Geräte',
    name: 'Motorspritze',
    w: 28,
    h: 28,
    z(x) {
      M.rahmen(x, 26, 26);
      M.t(x, 'MS', 12, -3);
    }
  },
  teil: {
    g: 'Löschwasser und Geräte',
    name: 'Teilstück',
    w: 14,
    h: 26,
    dreh: 1,
    z(x) {
      M.l(
        x,
        [
          [-5, 0],
          [2, 0]
        ],
        2.2
      );
      M.l(
        x,
        [
          [6, -11],
          [2, -11],
          [2, 11],
          [6, 11]
        ],
        2.2
      );
    }
  },
  rohr: {
    g: 'Löschwasser und Geräte',
    name: 'Wasserwerfer',
    w: 44,
    h: 24,
    dreh: 1,
    text: 'W',
    z(x, s) {
      M.l(
        x,
        [
          [-20, 4],
          [12, 4]
        ],
        2.2
      );
      Z.poly(
        x,
        [
          [21, 4],
          [10, -1.5],
          [10, 9.5]
        ],
        MITTEL
      );
      M.t(x, s?.text || 'W', 10, -5, 2);
    }
  },
  luft: {
    g: 'Löschwasser und Geräte',
    name: 'Lüfter',
    w: 44,
    h: 28,
    dreh: 1,
    z(x) {
      Z.poly(
        x,
        [
          [-20, -6],
          [-13, -6],
          [-13, 6],
          [-20, 6]
        ],
        '#fff',
        MITTEL,
        1.6
      );
      Z.poly(
        x,
        [
          [-13, -6],
          [-6, -12],
          [-6, 12],
          [-13, 6]
        ],
        '#fff',
        MITTEL,
        1.6
      );
      for (const y of [-3, 3])
        M.l(x, [
          [-1, y],
          [11, y]
        ]);
      Z.poly(
        x,
        [
          [20, 0],
          [10, -8],
          [10, 8]
        ],
        MITTEL
      );
    }
  },
  leiter: {
    g: 'Löschwasser und Geräte',
    name: 'Schiebeleiter',
    w: 16,
    h: 32,
    dreh: 1,
    z(x) {
      M.sprossen(x, 5, -14, 14);
    }
  },
  strebe: {
    g: 'Löschwasser und Geräte',
    name: 'Leiter mit Stützen',
    w: 26,
    h: 32,
    dreh: 1,
    z(x) {
      M.sprossen(x, 5, -14, 14);
      M.l(x, [
        [-5, -14],
        [-11, 14]
      ]);
      M.l(x, [
        [5, -14],
        [11, 14]
      ]);
    }
  },
  sprung: {
    g: 'Löschwasser und Geräte',
    name: 'Sprungretter',
    w: 30,
    h: 30,
    z(x) {
      M.rahmen(x, 27, 27);
      for (const [a, b] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1]
      ])
        M.l(
          x,
          [
            [a * 13, b * 13],
            [a * 6, b * 6]
          ],
          1.3
        );
    }
  },
  sperre: {
    g: 'Verkehr',
    name: 'Absperrung',
    w: 24,
    h: 44,
    dreh: 1,
    z(x) {
      x.strokeStyle = MITTEL;
      x.lineWidth = 2.8;
      x.beginPath();
      x.moveTo(5, -13);
      x.quadraticCurveTo(-9, 0, 5, 13);
      x.stroke();
      Z.poly(
        x,
        [
          [10, -19],
          [7, -8.5],
          [0, -14]
        ],
        MITTEL
      );
      Z.poly(
        x,
        [
          [10, 19],
          [7, 8.5],
          [0, 14]
        ],
        MITTEL
      );
    }
  },
  kontrolle: {
    g: 'Verkehr',
    name: 'Kontrollstelle',
    w: 24,
    h: 32,
    z(x) {
      M.rahmen(x, 22, 30);
      x.strokeStyle = MITTEL;
      x.lineWidth = 1.3;
      x.beginPath();
      x.moveTo(-11, 0);
      x.quadraticCurveTo(0, -12, 11, 0);
      x.quadraticCurveTo(0, 12, -11, 0);
      x.stroke();
      Z.kreis(x, 0, 0, 2, MITTEL);
    }
  },
  heli: {
    g: 'Verkehr',
    name: 'Helikopterlandeplatz',
    w: 44,
    h: 30,
    z(x) {
      M.rahmen(x, 42, 28);
      M.l(x, [
        [-21, 2],
        [21, 2]
      ]);
      for (const a of [-1, 1]) {
        x.beginPath();
        x.ellipse(a * 6, -6, 6, 3.2, 0, 0, 7);
        x.lineWidth = 1.4;
        x.stroke();
      }
    }
  },
  warte: {
    g: 'Verkehr',
    name: 'Warteraum',
    w: 26,
    h: 26,
    z(x) {
      M.rahmen(x, 24, 24);
      M.t(x, 'W', 14, 0.8);
    }
  },
  san: {
    g: 'Partner und Plätze',
    name: 'Sanität',
    w: 30,
    h: 30,
    z(x) {
      M.rund(x, 'SAN', 9.5);
    }
  },
  pol: {
    g: 'Partner und Plätze',
    name: 'Polizei',
    w: 30,
    h: 30,
    z(x) {
      M.rund(x, 'P', 14);
    }
  },
  fw: {
    g: 'Partner und Plätze',
    name: 'Feuerwehr',
    w: 30,
    h: 30,
    z(x) {
      M.rund(x, 'FW');
    }
  },
  cw: {
    g: 'Partner und Plätze',
    name: 'Chemiewehr',
    w: 30,
    h: 30,
    z(x) {
      M.rund(x, 'CW');
    }
  },
  zs: {
    g: 'Partner und Plätze',
    name: 'Zivilschutz',
    w: 30,
    h: 30,
    z(x) {
      M.rund(x, 'ZS');
    }
  },
  mat: {
    g: 'Partner und Plätze',
    name: 'Materialdepot',
    w: 30,
    h: 30,
    z(x) {
      M.rund(x, 'M', 14);
    }
  },
  splatz: {
    g: 'Partner und Plätze',
    name: 'Sammelplatz',
    w: 36,
    h: 26,
    z(x) {
      M.rahmen(x, 34, 24);
      M.t(x, 'S', 14, 0.8);
    }
  },
  psst: {
    g: 'Partner und Plätze',
    name: 'Patientensammelstelle',
    w: 24,
    h: 34,
    z(x) {
      M.rahmen(x, 22, 32);
      M.l(x, [
        [0, -16],
        [0, 16]
      ]);
      M.l(x, [
        [-11, 0],
        [11, 0]
      ]);
    }
  },
  hist: {
    g: 'Partner und Plätze',
    name: 'Sanitätshilfsstelle',
    w: 24,
    h: 34,
    z(x) {
      M.rahmen(x, 22, 32);
      M.l(x, [
        [0, -16],
        [0, 16]
      ]);
      for (const y of [-2.5, 2.5])
        M.l(x, [
          [-11, y],
          [11, y]
        ]);
    }
  },
  unverl: {
    g: 'Partner und Plätze',
    name: 'Unverletzte',
    w: 24,
    h: 34,
    z(x) {
      M.rahmen(x, 22, 32);
      for (const y of [-2.5, 2.5])
        M.l(x, [
          [-11, y],
          [11, y]
        ]);
    }
  },
  toten: {
    g: 'Partner und Plätze',
    name: 'Totensammelstelle',
    w: 24,
    h: 34,
    z(x) {
      M.rahmen(x, 22, 32);
      M.l(x, [
        [0, -9],
        [0, 9]
      ]);
      M.l(x, [
        [-5, -3],
        [5, -3]
      ]);
    }
  },
  sR: {
    g: 'Ereignis',
    name: 'Rettungen',
    w: 28,
    h: 28,
    z(x) {
      M.schaden(x, 'R', '#ffed00');
    }
  },
  sF: {
    g: 'Ereignis',
    name: 'Feuer, Brandherd',
    w: 28,
    h: 28,
    z(x) {
      M.schaden(x, 'F', ROT);
    }
  },
  sU: {
    g: 'Ereignis',
    name: 'Unfall',
    w: 28,
    h: 28,
    z(x) {
      M.schaden(x, 'U', GRUEN);
    }
  },
  sC: {
    g: 'Ereignis',
    name: 'Gefährliche Stoffe',
    w: 28,
    h: 28,
    z(x) {
      M.schaden(x, 'C', ORANGE);
    }
  },
  sW: {
    g: 'Ereignis',
    name: 'Wasser',
    w: 28,
    h: 28,
    z(x) {
      M.schaden(x, 'W', '#0062b0');
    }
  },
  entw: {
    g: 'Ereignis',
    name: 'Ausbreitung',
    w: 42,
    h: 20,
    dreh: 1,
    z(x) {
      Z.poly(
        x,
        [
          [-19, -4],
          [7, -4],
          [7, -9],
          [20, 0],
          [7, 9],
          [7, 4],
          [-19, 4]
        ],
        '#fff',
        ROT,
        1.8
      );
    }
  },
  besch: {
    g: 'Ereignis',
    name: 'Beschädigung',
    w: 30,
    h: 30,
    z(x) {
      M.striche(x, 1);
    }
  },
  teilz: {
    g: 'Ereignis',
    name: 'Teilzerstörung',
    w: 40,
    h: 30,
    z(x) {
      M.striche(x, 2);
    }
  },
  totalz: {
    g: 'Ereignis',
    name: 'Totalzerstörung',
    w: 48,
    h: 30,
    z(x) {
      M.striche(x, 3);
    }
  }
};
Object.assign(SYM, EIGENE);
export const GRUPPEN = [
  'Führung',
  'Fahrzeuge',
  'Löschwasser und Geräte',
  'Verkehr',
  'Partner und Plätze',
  'Ereignis',
  'Gefahren',
  'Objekt'
];
export const LINIEN = {
  schlauch: { name: 'Transportleitung', farbe: MITTEL, lw: 2.4, kurve: 1, mass: 1 },
  druck: { name: 'Druckleitung', farbe: MITTEL, lw: 2.4, kurve: 1, mass: 1, spitze: 'voll' },
  anfahrt: { name: 'Anfahrt', farbe: ROT, lw: 3.2, spitze: 'offen' },
  flucht: { name: 'Fluchtweg', farbe: ROT, lw: 2.4, spitze: 'offen', kurve: 1 },
  rettung: { name: 'Rettungsachse', farbe: MITTEL, lw: 2.4, spitze: 'voll', zeichen: 'R', kurve: 1 },
  strich: { name: 'Linie', farbe: '#111111', lw: 2 }
};
export const FLAECHEN = {
  abschnitt: { name: 'Abschnitt', farbe: MITTEL, lw: 1.6 },
  perimeter: { name: 'Perimeter', farbe: ROT, lw: 2.6, strich: [9, 6] },
  gefahr: { name: 'Gefahrenzone', farbe: ROT, lw: 2, fuell: '#e3061322' },
  platz: { name: 'Fläche', farbe: MITTEL, lw: 1.6, fuell: '#0070c022' }
};
export const TEXTE = {
  weiss: ['#fff', '#111', '#111'],
  rot: [ROT, '#fff', '#111'],
  gelb: ['#ffe600', '#111', '#111'],
  blau: [null, MITTEL, null]
};

// Text im Fahrzeug bleibt lesbar: steht er auf dem Kopf, wird er um 180 Grad gedreht
M.schrift = (x, s) => {
  x.save();
  x.translate(-6, 0);
  const r = (((s?.rot || 0) % 360) + 360) % 360;
  if (r > 90 && r <= 270) x.rotate(Math.PI);
  const t = s?.text || '';
  let px = 13;
  x.font = `bold ${px}px Arial`;
  const w = x.measureText(t).width;
  if (w > 31) px *= 31 / w;
  M.t(x, t, px, 0.7);
  x.restore();
};

for (const d of Object.values(SYM)) d.g ??= 'Objekt';

delete SYM.luefter;

delete SYM.adl;

delete SYM.anfahrt; // ersetzt durch die Einsatzzeichen und die gezeichneten Pfeile

SYM.innen.g = SYM.steig.g = SYM.wlp.g = 'Objekt';

SYM.ufh.g = SYM.wbz.g = SYM.hydrant.g = 'Löschwasser und Geräte';

for (const k of Object.keys(SYM))
  if (
    ['Alarm und Löschanlagen', 'Abschaltungen', 'Rauchabzug', 'Personen', 'Anfahrt und Stellflächen'].includes(SYM[k].g)
  )
    SYM[k].g = 'Objekt';

SYM.objekt.name = 'Objekt';

EIGENE.radius = {
  g: 'Verkehr',
  name: 'Absperrkreis',
  w: 34,
  h: 34,
  kreis: 1,
  z(x) {
    x.save();
    x.setLineDash([5, 3]);
    Z.kreis(x, 0, 0, 15, '#e3061314', ROT, 2);
    x.restore();
    Z.kreis(x, 0, 0, 1.8, ROT);
    Z.text(x, 'm', 9, ROT, -6);
  }
};
