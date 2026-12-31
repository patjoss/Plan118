// Signaturen nachgezeichnet nach: FKS «Behelf Einsatzführung» 11/2022 (S. 35/36), farbige Fassungen nach den
// Leitfäden Einsatzplanung von Basel-Stadt (2019) und Liechtenstein (2023). Mittelpunkt bei 0/0, Masse in Kartenpixeln.
export const ROT = '#e30613',
  BLAU = '#1f2fd0',
  GELB = '#ffed00',
  ORANGE = '#ee7f00',
  GRUEN = '#00943d',
  HELLBLAU = '#3b8fd0';
export const Z = {
  feld(x, w, h, f, rand = '#111', lw = 1.2) {
    x.fillStyle = f;
    x.fillRect(-w / 2, -h / 2, w, h);
    if (rand) {
      x.strokeStyle = rand;
      x.lineWidth = lw;
      x.strokeRect(-w / 2 + lw / 2, -h / 2 + lw / 2, w - lw, h - lw);
    }
  },
  text(x, t, px, f, y = 0, xx = 0) {
    x.fillStyle = f;
    x.font = `bold ${px}px Arial`;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText(t, xx, y);
  },
  poly(x, p, f, s, lw = 1) {
    x.beginPath();
    p.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b)));
    x.closePath();
    if (f) {
      x.fillStyle = f;
      x.fill();
    }
    if (s) {
      x.strokeStyle = s;
      x.lineWidth = lw;
      x.stroke();
    }
  },
  linie(x, p, s, lw) {
    x.beginPath();
    p.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b)));
    x.strokeStyle = s;
    x.lineWidth = lw;
    x.stroke();
  },
  kreis(x, a, b, r, f, s, lw = 1) {
    x.beginPath();
    x.arc(a, b, r, 0, 7);
    if (f) {
      x.fillStyle = f;
      x.fill();
    }
    if (s) {
      x.strokeStyle = s;
      x.lineWidth = lw;
      x.stroke();
    }
  },
  schieber(x, y, b, h, f) {
    Z.poly(
      x,
      [
        [-b, y - h],
        [0, y],
        [-b, y + h]
      ],
      f
    );
    Z.poly(
      x,
      [
        [b, y - h],
        [0, y],
        [b, y + h]
      ],
      f
    );
  },
  titel(x, t, y, px = 9) {
    x.font = `bold ${px}px Arial`;
    const w = x.measureText(t).width + 4;
    x.fillStyle = '#fffffff0';
    x.fillRect(-w / 2, y - px / 2 - 1, w, px + 1);
    Z.text(x, t, px, '#111', y);
  },
  blitz(x, f, k = 1) {
    Z.linie(
      x,
      [
        [5 * k, -8 * k],
        [-3 * k, 0],
        [4 * k, -1 * k],
        [-3 * k, 6 * k]
      ],
      f,
      1.8 * k
    );
    Z.poly(
      x,
      [
        [-6 * k, 9 * k],
        [-5.4 * k, 3 * k],
        [-1 * k, 7 * k]
      ],
      f
    );
  },
  dreieck(x) {
    Z.poly(
      x,
      [
        [0, -13],
        [15, 12],
        [-15, 12]
      ],
      '#fff',
      ORANGE,
      3.4
    );
  },
  pfeil(x, t, f) {
    Z.linie(
      x,
      [
        [0, 22],
        [0, -12]
      ],
      f,
      3.4
    );
    Z.poly(
      x,
      [
        [0, -23],
        [6, -10],
        [-6, -10]
      ],
      f
    );
    if (t) {
      x.save();
      x.translate(0, 5);
      x.fillStyle = '#fff';
      x.fillRect(-12, -6, 24, 12);
      Z.text(x, t, 11, f === ROT ? ROT : '#111', 0.6);
      x.restore();
    }
  }
};
export const SYM = {
  objekt: {
    name: 'Objekt',
    w: 26,
    h: 26,
    z(x) {
      Z.kreis(x, 0, 0, 9.5, '#fff', '#d9001b', 4);
      Z.kreis(x, 0, 0, 4.5, '#d9001b');
    }
  },
  schluessel: {
    name: 'Schlüsselrohr',
    w: 34,
    h: 34,
    z(x) {
      x.fillStyle = '#ccc';
      x.fillRect(-17, -17, 34, 34);
      x.strokeStyle = '#777';
      x.lineWidth = 0.8;
      x.strokeRect(-16.6, -16.6, 33.2, 33.2);
      x.fillStyle = '#e8242f';
      x.fillRect(-13.5, -13.5, 27, 27);
      x.strokeStyle = '#fff';
      x.lineWidth = 2.8;
      x.beginPath();
      x.arc(0, -6, 3.8, 0, 7);
      x.moveTo(0, -2.2);
      x.lineTo(0, 10.5);
      x.moveTo(0, 9.1);
      x.lineTo(6, 9.1);
      x.moveTo(0, 3.6);
      x.lineTo(4.4, 3.6);
      x.stroke();
    }
  },
  eingang: {
    name: 'Zugang',
    w: 30,
    h: 30,
    dreh: 1,
    z(x) {
      x.shadowColor = '#fff';
      x.shadowBlur = 3;
      Z.linie(
        x,
        [
          [-9, -8],
          [9, -8]
        ],
        '#111',
        2
      );
      Z.poly(
        x,
        [
          [0, -7],
          [7.5, 8],
          [-7.5, 8]
        ],
        '#111'
      );
    }
  },
  hydrant: {
    name: 'Hydrant',
    w: 20,
    h: 20,
    z(x) {
      Z.kreis(x, 0, 0, 8.6, '#fff', '#2d4a9b', 1.6);
      Z.kreis(x, 0, 0, 5, '#2d4a9b');
    }
  },
  anfahrt: {
    g: 'Anfahrt und Stellflächen',
    name: 'Anfahrt Feuerwehr',
    w: 26,
    h: 48,
    dreh: 1,
    z(x) {
      Z.pfeil(x, 'FEU', ROT);
    }
  },
  adl: {
    g: 'Anfahrt und Stellflächen',
    name: 'Standort ADL',
    w: 26,
    h: 46,
    dreh: 1,
    z(x) {
      Z.feld(x, 22, 42, '#fff', HELLBLAU, 1.8);
      Z.linie(
        x,
        [
          [-10, -8],
          [10, -8]
        ],
        HELLBLAU,
        1.8
      );
      Z.linie(
        x,
        [
          [-10, -8],
          [0, -20],
          [10, -8]
        ],
        HELLBLAU,
        1.8
      );
      for (const a of [-5, 5])
        Z.linie(
          x,
          [
            [a, -8],
            [a, 20]
          ],
          HELLBLAU,
          1.8
        );
      for (let y = -3; y < 20; y += 5)
        Z.linie(
          x,
          [
            [-5, y],
            [5, y]
          ],
          HELLBLAU,
          1.4
        );
    }
  },
  flaeche: {
    g: 'Anfahrt und Stellflächen',
    name: 'Stellfläche',
    w: 34,
    h: 22,
    dreh: 1,
    masse: 1,
    z(x) {
      Z.stell(x, 32, 20);
    }
  },
  luefter: {
    g: 'Anfahrt und Stellflächen',
    name: 'Standort Lüfter',
    w: 26,
    h: 40,
    dreh: 1,
    z(x) {
      Z.poly(
        x,
        [
          [-6, 18],
          [6, 18],
          [6, 12],
          [-6, 12]
        ],
        '#fff',
        HELLBLAU,
        2
      );
      Z.poly(
        x,
        [
          [-6, 12],
          [6, 12],
          [11, 6],
          [-11, 6]
        ],
        '#fff',
        HELLBLAU,
        2
      );
      for (const a of [-3, 3])
        Z.linie(
          x,
          [
            [a, 3],
            [a, -8]
          ],
          HELLBLAU,
          2
        );
      Z.poly(
        x,
        [
          [0, -18],
          [8, -8],
          [-8, -8]
        ],
        HELLBLAU
      );
    }
  },
  rwa: {
    g: 'Rauchabzug',
    name: 'RWA, Rauchabzugsklappe',
    w: 26,
    h: 36,
    z(x) {
      x.save();
      x.translate(0, 5);
      Z.feld(x, 24, 24, '#fff', '#111', 1.2);
      Z.poly(
        x,
        [
          [-12, -12],
          [12, 12],
          [-12, 12]
        ],
        '#111'
      );
      x.restore();
      Z.titel(x, 'RWA', -12.5, 10);
    }
  },
  rwabs: {
    g: 'Rauchabzug',
    name: 'RWA-Bedienstelle',
    w: 48,
    h: 18,
    z(x) {
      Z.feld(x, 46, 16, GELB);
      Z.text(x, 'RWA-BS', 10.5, '#111', 0.6);
    }
  },
  bmz: {
    g: 'Alarm und Löschanlagen',
    name: 'Brandmeldezentrale',
    w: 36,
    h: 22,
    z(x) {
      Z.feld(x, 34, 20, ROT);
      x.fillStyle = '#fff';
      x.fillRect(-13, -7, 4, 9);
      x.fillRect(-13, 4, 4, 3.4);
    }
  },
  fst: {
    g: 'Alarm und Löschanlagen',
    name: 'Fernsignaltableau',
    w: 36,
    h: 22,
    z(x) {
      Z.feld(x, 34, 20, ROT);
      Z.kreis(x, -7, 0, 6, null, '#fff', 1.4);
      Z.linie(
        x,
        [
          [-11.2, -4.2],
          [-2.8, 4.2]
        ],
        '#fff',
        1.3
      );
      Z.linie(
        x,
        [
          [-11.2, 4.2],
          [-2.8, -4.2]
        ],
        '#fff',
        1.3
      );
    }
  },
  spa: {
    g: 'Alarm und Löschanlagen',
    name: 'Sprinklerzentrale',
    w: 38,
    h: 32,
    z(x) {
      x.fillStyle = BLAU;
      x.fillRect(-15, -5, 30, 20);
      Z.poly(
        x,
        [
          [-15, -5],
          [0, -13],
          [15, -5]
        ],
        BLAU
      );
      Z.linie(
        x,
        [
          [-17, -4],
          [0, -13.5],
          [17, -4]
        ],
        '#111',
        2.4
      );
      Z.schieber(x, 5, 10, 6, '#fff');
      Z.kreis(x, -12, -2, 2, null, '#fff', 1);
      Z.kreis(x, 12, 12, 2, null, '#fff', 1);
    }
  },
  spschieber: {
    g: 'Alarm und Löschanlagen',
    name: 'Sprinklerschieber',
    w: 36,
    h: 22,
    z(x) {
      Z.feld(x, 34, 20, BLAU, null);
      Z.schieber(x, 0, 10, 6, '#fff');
      Z.kreis(x, -13.5, -6.5, 2, null, '#fff', 1);
      Z.kreis(x, 13.5, 6.5, 2, null, '#fff', 1);
    }
  },
  gas: {
    g: 'Abschaltungen',
    name: 'Gasschieber',
    w: 36,
    h: 32,
    z(x) {
      x.save();
      x.translate(0, 5);
      Z.feld(x, 34, 20, ROT, null);
      Z.schieber(x, 0, 13, 7, '#fff');
      x.restore();
      Z.titel(x, 'Gas', -10.5, 10);
    }
  },
  wasser: {
    g: 'Abschaltungen',
    name: 'Wasserschieber',
    w: 42,
    h: 32,
    z(x) {
      x.save();
      x.translate(0, 5);
      Z.feld(x, 34, 20, BLAU, null);
      Z.schieber(x, 0, 13, 7, '#fff');
      x.restore();
      Z.titel(x, 'Wasser', -10.5, 10);
    }
  },
  strom: {
    g: 'Abschaltungen',
    name: 'Elektrotableau',
    w: 26,
    h: 26,
    z(x) {
      Z.feld(x, 24, 24, ROT);
      Z.blitz(x, '#111');
    }
  },
  pv: {
    g: 'Abschaltungen',
    name: 'Freischalter PV',
    w: 30,
    h: 30,
    z(x) {
      Z.feld(x, 28, 28, '#fff', '#c8202f', 3.2);
      Z.linie(
        x,
        [
          [-1, -10],
          [-1, -6]
        ],
        '#111',
        2
      );
      Z.linie(
        x,
        [
          [4, -5],
          [-1, 4]
        ],
        '#111',
        2
      );
      Z.kreis(x, -1, 5, 1.8, '#fff', '#111', 1.4);
      Z.linie(
        x,
        [
          [-1, 7],
          [-1, 10]
        ],
        '#111',
        2
      );
      Z.linie(
        x,
        [
          [-9, 0],
          [-3, 0]
        ],
        '#111',
        1.6
      );
      Z.poly(
        x,
        [
          [0, 0],
          [-4, -2.6],
          [-4, 2.6]
        ],
        '#111'
      );
      Z.text(x, 'PV', 8, '#111', 7, 6);
    }
  },
  ufh: {
    g: 'Löschwasser',
    name: 'Unterflurhydrant',
    w: 20,
    h: 20,
    z(x) {
      Z.kreis(x, 0, 0, 7.4, '#fff', BLAU, 3.4);
    }
  },
  wlp: {
    g: 'Löschwasser',
    name: 'Wasserlöschposten',
    w: 36,
    h: 22,
    z(x) {
      Z.feld(x, 34, 20, '#fff', BLAU, 2);
      Z.kreis(x, 0, 0, 7, '#fff', BLAU, 1.2);
      x.fillStyle = BLAU;
      x.beginPath();
      x.arc(0, 0, 7, Math.PI / 2, Math.PI * 1.5);
      x.fill();
    }
  },
  innen: {
    g: 'Löschwasser',
    name: 'Innenhydrant Storz',
    w: 20,
    h: 20,
    z(x) {
      Z.kreis(x, 0, 0, 8, '#fff', BLAU, 1.6);
      x.fillStyle = BLAU;
      x.beginPath();
      x.arc(0, 0, 8, Math.PI / 2, Math.PI * 1.5);
      x.fill();
    }
  },
  steig: {
    g: 'Löschwasser',
    name: 'Steigleitung',
    w: 20,
    h: 38,
    z(x) {
      Z.kreis(x, 0, 10, 6.5, '#fff', BLAU, 2);
      Z.linie(
        x,
        [
          [0, 3.5],
          [0, -9]
        ],
        BLAU,
        2
      );
      Z.poly(
        x,
        [
          [0, -18],
          [4, -8],
          [-4, -8]
        ],
        BLAU
      );
    }
  },
  wbz: {
    g: 'Löschwasser',
    name: 'Wasserbezugsort',
    w: 36,
    h: 20,
    z(x) {
      Z.poly(
        x,
        [
          [-13.5, -2],
          [13.5, -2],
          [11, 8],
          [-11, 8]
        ],
        BLAU
      );
      Z.linie(
        x,
        [
          [-16, -8],
          [-11, 8],
          [11, 8],
          [16, -8]
        ],
        BLAU,
        1.4
      );
    }
  },
  sammel: {
    g: 'Personen',
    name: 'Fluchtsammelplatz',
    w: 30,
    h: 30,
    z(x) {
      Z.feld(x, 28, 28, GRUEN);
      x.fillStyle = '#fff';
      for (const [a, b] of [
        [-4, -1],
        [4, -1],
        [0, -3]
      ]) {
        Z.kreis(x, a, b, 1.9, '#fff');
        x.fillRect(a - 1.7, b + 2.2, 3.4, 5);
      }
      for (const [a, b] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1]
      ]) {
        Z.linie(
          x,
          [
            [a * 11, b * 11],
            [a * 8, b * 8]
          ],
          '#fff',
          1.8
        );
        Z.poly(
          x,
          [
            [a * 5.8, b * 5.8],
            [a * 9.6, b * 6.2],
            [a * 6.2, b * 9.6]
          ],
          '#fff'
        );
      }
    }
  },
  fwsammel: {
    g: 'Personen',
    name: 'Sammelplatz Feuerwehr',
    w: 32,
    h: 24,
    z(x) {
      Z.feld(x, 30, 22, '#fff', '#2aa5a0', 2);
      Z.text(x, 'S', 13, '#2aa5a0', 0.8);
    }
  },
  notausgang: {
    g: 'Personen',
    name: 'Notausgang',
    w: 26,
    h: 48,
    dreh: 1,
    z(x) {
      Z.pfeil(x, 'NA', '#00c000');
    }
  },
  lift: {
    g: 'Personen',
    name: 'Lift',
    w: 26,
    h: 26,
    z(x) {
      Z.feld(x, 24, 24, '#fff', '#111', 1.4);
      Z.linie(
        x,
        [
          [-12, -12],
          [12, 12]
        ],
        '#111',
        1.2
      );
      Z.linie(
        x,
        [
          [-12, 12],
          [12, -12]
        ],
        '#111',
        1.2
      );
    }
  },
  fwlift: {
    g: 'Personen',
    name: 'Feuerwehrlift',
    w: 26,
    h: 26,
    z(x) {
      SYM.lift.z(x);
      x.fillStyle = '#fff';
      x.fillRect(-9, -6, 18, 12);
      Z.text(x, 'FA', 13, ROT, 0.8);
    }
  },
  gfachtung: {
    g: 'Gefahren',
    name: 'Achtung',
    w: 36,
    h: 32,
    z(x) {
      Z.dreieck(x);
      Z.text(x, '!', 16, '#111', 3);
    }
  },
  gfgas: {
    g: 'Gefahren',
    name: 'Gefahr Gas',
    w: 36,
    h: 32,
    z(x) {
      Z.dreieck(x);
      Z.text(x, 'G', 12, '#111', 4.5);
    }
  },
  gfchem: {
    g: 'Gefahren',
    name: 'Chemische Stoffe',
    w: 36,
    h: 32,
    z(x) {
      Z.dreieck(x);
      Z.text(x, 'C', 12, '#111', 4.5);
    }
  },
  gfpv: {
    g: 'Gefahren',
    name: 'Photovoltaik',
    w: 40,
    h: 36,
    z(x) {
      x.save();
      x.scale(1.12, 1.12);
      Z.dreieck(x);
      x.restore();
      x.save();
      x.translate(0, 1);
      Z.poly(
        x,
        [
          [-8, 4],
          [3, 4],
          [3, 12],
          [-8, 12]
        ],
        '#fff',
        '#111',
        1
      );
      Z.poly(
        x,
        [
          [3, 4],
          [8, 1],
          [8, 9],
          [3, 12]
        ],
        '#ddd',
        '#111',
        1
      );
      Z.poly(
        x,
        [
          [-8, 4],
          [-2.5, -4.5],
          [4.5, -6.5],
          [8, 1],
          [3, 4]
        ],
        '#111',
        '#111',
        1
      );
      for (const t of [0.33, 0.66])
        Z.linie(
          x,
          [
            [-8 + 11 * t, 4],
            [-2.5 + 7 * t, -4.5 - 2 * t]
          ],
          '#fff',
          0.7
        );
      Z.linie(
        x,
        [
          [-5.2, -0.4],
          [5.6, -1.5]
        ],
        '#fff',
        0.7
      );
      x.restore();
      Z.text(x, 'PV', 6.5, '#111', 9.4, -2.5);
    }
  },
  gfex: {
    g: 'Gefahren',
    name: 'Explosionsgefahr',
    w: 36,
    h: 32,
    z(x) {
      Z.dreieck(x);
      Z.text(x, 'Ex', 10, '#111', 5);
    }
  },
  gfstrom: {
    g: 'Gefahren',
    name: 'Gefahr Elektrizität',
    w: 36,
    h: 32,
    z(x) {
      Z.dreieck(x);
      x.save();
      x.translate(0, 3);
      Z.blitz(x, '#111', 0.8);
      x.restore();
    }
  },
  gfwasser: {
    g: 'Gefahren',
    name: 'Nicht mit Wasser löschen',
    w: 36,
    h: 32,
    z(x) {
      Z.dreieck(x);
      Z.text(x, 'W', 11, '#111', 4.5);
      Z.linie(
        x,
        [
          [-6, 0],
          [6, 9]
        ],
        ORANGE,
        1.8
      );
      Z.linie(
        x,
        [
          [-6, 9],
          [6, 0]
        ],
        ORANGE,
        1.8
      );
    }
  }
};
Z.stell = (x, w, h) => {
  x.save();
  x.beginPath();
  x.rect(-w / 2, -h / 2, w, h);
  x.fillStyle = '#e3061326';
  x.fill();
  x.save();
  x.clip();
  for (let i = -(w + h); i < w + h; i += 9)
    Z.linie(
      x,
      [
        [i - h / 2, h / 2],
        [i + h / 2, -h / 2]
      ],
      '#e3061399',
      1.2
    );
  x.restore();
  x.strokeStyle = ROT;
  x.lineWidth = 2;
  x.strokeRect(-w / 2 + 1, -h / 2 + 1, w - 2, h - 2);
  x.restore();
};
export const SYMNAME = Object.fromEntries(Object.entries(SYM).map(([k, v]) => [k, v.name]));
