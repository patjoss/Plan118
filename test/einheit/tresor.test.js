'use strict';
const test = require('node:test'),
  gleich = require('node:assert/strict'),
  fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path'),
  crypto = require('node:crypto'),
  { Nachlauf, summeVon } = require('../../desktop/nachlauf'),
  { Tresor, tresore, istZu } = require('../../desktop/tresor');

const klar = Buffer.from('Schulstrasse 1, Schlüsselrohr');
// Ein Schlüsselbund, der sich sperren lässt
function bund(sicher = true) {
  const w = new Map(),
    b = {
      sicher,
      zu: new Set(),
      hat: k => w.has(k),
      lesen: k => (b.zu.has(w.get(k)) ? null : w.get(k)),
      setzen: (k, x) => w.set(k, x),
      verschieben: (k, nach) => w.set(nach, w.get(k))
    };
  return b;
}
const ordner = t => {
  const o = fs.mkdtempSync(path.join(os.tmpdir(), 'tresor-'));
  t.after(() => fs.rmSync(o, { recursive: true, force: true }));
  return o;
};

test('Tresor: verschlüsselt, erkennt Veränderungen und liest Dateien früherer Versionen', () => {
  const a = new Tresor(crypto.randomBytes(32)),
    b = a.zu(klar);
  gleich.ok(istZu(b) && !b.includes('Schulstrasse'));
  gleich.deepEqual(a.auf(b), klar);
  gleich.deepEqual(a.auf(a.zu(Buffer.alloc(0))), Buffer.alloc(0));
  gleich.notDeepEqual(a.zu(klar), b); // jedes Mal ein anderer Zufallswert
  gleich.deepEqual(a.auf(klar), klar);
  b[b.length - 1] ^= 1;
  gleich.throws(() => a.auf(b), /entschlüsseln/);
  gleich.throws(() => new Tresor(crypto.randomBytes(32)).auf(a.zu(klar)), /entschlüsseln/);
});

test('Tresor: der Schlüssel bleibt im Schlüsselbund und geht nicht verloren', () => {
  const b = bund(),
    erst = tresore(b),
    datei = erst.wartendes.zu(klar);
  gleich.ok(erst.bleibt);
  gleich.deepEqual(tresore(b).wartendes.auf(datei), klar);
  // Der Eintrag ist einmal nicht lesbar: neuer Schlüssel, der alte bleibt aufgehoben
  b.zu.add(b.lesen('lager'));
  const neu = tresore(b).wartendes.zu(klar);
  b.zu.clear();
  const { wartendes } = tresore(b);
  gleich.deepEqual(wartendes.auf(datei), klar);
  gleich.deepEqual(wartendes.auf(neu), klar);
  // Der Schlüsselbund fehlt vorübergehend: nichts wird ersetzt
  const vorher = b.lesen('lager');
  b.sicher = false;
  b.zu.add(vorher);
  gleich.equal(tresore(b).bleibt, false);
  b.zu.clear();
  gleich.equal(b.lesen('lager'), vorher);
});

test('Tresor: ohne Schlüsselbund sind Kopien trotzdem zu, wartende Änderungen überstehen einen Absturz', () => {
  const { bleibt, kopien, wartendes } = tresore(bund(false));
  gleich.equal(bleibt, false);
  gleich.ok(istZu(kopien.zu(klar)));
  gleich.deepEqual(wartendes.zu(klar), klar);
});

test('Nachlauf: wartende Änderungen liegen verschlüsselt, auch solche aus einer früheren Version', async t => {
  const o = path.join(ordner(t), 'ausstehend'),
    ort = { art: 'drive', id: 'x' },
    teile = ['daten', 'EP_1.json'],
    dort = new Map([[teile.join('/'), Buffer.from('alt')]]);
  let aus = true;
  const a = {
      lesen: async w => ({ inhalt: dort.get(w.join('/')), geaendert: 1 }),
      async summe(w) {
        if (aus) throw new Error('Keine Verbindung');
        return summeVon(dort.get(w.join('/')));
      },
      schreiben: async (w, b) => dort.set(w.join('/'), Buffer.from(b))
    },
    neu = tresor => new Nachlauf({ ordner: o, tresor, bauen: () => a, ruhe: 0, nochmals: [20] }),
    zu = () => fs.readdirSync(o).map(n => istZu(fs.readFileSync(path.join(o, n)))),
    schluessel = crypto.randomBytes(32),
    // Das Programm ist zu: nichts läuft mehr weiter
    schliessen = async n => {
      n.planen = () => {};
      for (const e of n.offen.values()) await n.anhalten(e);
      await n.platte;
    };
  const frueher = neu(),
    h = frueher.huelle(ort, a);
  await h.lesen(teile);
  await h.schreibenBald(teile, klar);
  await schliessen(frueher);
  gleich.deepEqual(zu(), [false, false]);

  const n = neu(new Tresor(schluessel));
  await n.laden();
  await n.platte;
  gleich.deepEqual(zu(), [true, true]);
  await schliessen(n);

  aus = false;
  const n2 = neu(new Tresor(schluessel));
  await n2.laden();
  for (let i = 0; i < 200 && n2.stand().offen; i++) await new Promise(r => setTimeout(r, 10));
  await n2.platte;
  gleich.deepEqual(dort.get(teile.join('/')), klar);
  gleich.deepEqual(fs.readdirSync(o), []);
});
