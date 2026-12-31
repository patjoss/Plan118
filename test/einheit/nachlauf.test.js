'use strict';
const test = require('node:test'),
  gleich = require('node:assert/strict'),
  fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path'),
  { Nachlauf, summeVon } = require('../../desktop/nachlauf');

const ORT = { art: 'drive', id: 'x' },
  TEILE = ['daten', 'EP_1.json'],
  text = r => String(Buffer.from(r.inhalt));
// Ein Dienst im Arbeitsspeicher, der ausfallen kann
function dienst() {
  const d = { dateien: new Map(), ordner: [], geschrieben: 0, aus: false, antwortWeg: false, lange: 0, tor: null };
  const da = () => {
    if (d.aus) throw Object.assign(new Error('Keine Verbindung'), { name: 'NetworkError' });
  };
  d.a = {
    async lesen(t) {
      da();
      const inhalt = d.dateien.get(t.join('/'));
      if (!inhalt) throw Object.assign(new Error('fehlt'), { name: 'NotFoundError' });
      return { inhalt, geaendert: 1 };
    },
    async summe(t) {
      da();
      const b = d.dateien.get(t.join('/'));
      return b ? summeVon(b) : null;
    },
    async schreiben(t, b) {
      da();
      await d.tor; // hält ein Hochladen an, bis der Test es freigibt
      await new Promise(r => setTimeout(r, d.lange));
      d.dateien.set(t.join('/'), Buffer.from(b));
      d.geschrieben++;
      if (d.antwortWeg) {
        d.antwortWeg = false;
        throw new Error('Antwort verloren');
      }
    },
    async neu(t, b) {
      if (d.dateien.has(t.join('/'))) return false;
      await d.a.schreiben(t, b);
      return true;
    },
    async ordner(t) {
      da();
      d.ordner.push(t.join('/'));
    },
    async liste() {
      throw Object.assign(new Error('fehlt'), { name: 'NotFoundError' });
    },
    async art() {
      throw Object.assign(new Error('fehlt'), { name: 'NotFoundError' });
    },
    async loeschen(t) {
      da();
      if (!d.dateien.has(t.join('/'))) throw Object.assign(new Error('fehlt'), { name: 'NotFoundError' });
      d.dateien.delete(t.join('/'));
    }
  };
  return d;
}
const bis = async f => {
  for (let i = 0; i < 200; i++) {
    if (f()) return;
    await new Promise(r => setTimeout(r, 10));
  }
  throw new Error('Nicht eingetroffen: ' + f);
};
function aufbau(t, d = dienst(), mehr) {
  const ordner = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'nachlauf-')), 'ausstehend'),
    neu = () => new Nachlauf({ ordner, bauen: () => d.a, ruhe: 0, nochmals: [20], ...mehr }),
    n = neu();
  t.after(() => fs.rmSync(path.dirname(ordner), { recursive: true, force: true }));
  d.dateien.set(TEILE.join('/'), Buffer.from('alt'));
  return { d, n, neu, ordner, h: n.huelle(ORT, d.a), dort: () => String(d.dateien.get(TEILE.join('/'))) };
}

test('Nachlauf: sofort gesichert, danach im Hintergrund oben, viele Änderungen ergeben wenige Uploads', async t => {
  const { d, n, h, dort, ordner } = aufbau(t);
  let frei;
  d.tor = new Promise(r => (frei = r));
  await h.lesen(TEILE);
  for (let i = 1; i <= 10; i++) await h.schreibenBald(TEILE, Buffer.from('neu' + i));
  gleich.equal(dort(), 'alt');
  gleich.equal(text(await h.lesen(TEILE)), 'neu10');
  gleich.equal(n.stand().offen, 1);
  frei();
  await bis(() => !n.stand().offen);
  gleich.equal(dort(), 'neu10');
  gleich.ok(d.geschrieben <= 3, String(d.geschrieben));
  await n.platte;
  gleich.deepEqual(fs.readdirSync(ordner), []);
});

test('Nachlauf: übersteht einen Neustart und eine Zeit ohne Verbindung', async t => {
  const { d, n, h, neu, dort } = aufbau(t);
  await h.lesen(TEILE);
  d.aus = true;
  await h.schreibenBald(TEILE, Buffer.from('unterwegs'));
  await bis(() => n.stand().fehler);
  gleich.equal((await n.jetzt()).offen, 1); // hängt nicht
  for (const e of n.offen.values()) clearTimeout(e.uhr);
  n.planen = () => {}; // das Programm ist zu
  const n2 = neu();
  await n2.laden();
  gleich.equal(text(await n2.huelle(ORT, d.a).lesen(TEILE)), 'unterwegs');
  gleich.equal(dort(), 'alt');
  d.aus = false;
  await bis(() => !n2.stand().offen);
  gleich.equal(dort(), 'unterwegs');
});

test('Nachlauf: ohne Verbindung lässt sich Gelesenes weiter lesen, Unbekanntes nicht', async t => {
  const { d, h } = aufbau(t);
  await h.lesen(TEILE);
  d.aus = true;
  gleich.equal(text(await h.lesen(TEILE)), 'alt');
  await gleich.rejects(h.lesen(['daten', 'EP_2.json']), { name: 'NetworkError' });
});

test('Nachlauf: geht nur die Antwort verloren, ist das kein Konflikt', async t => {
  const { d, n, h, dort } = aufbau(t);
  await h.lesen(TEILE);
  d.antwortWeg = true;
  await h.schreibenBald(TEILE, Buffer.from('a'));
  await bis(() => n.stand().fehler);
  await h.schreibenBald(TEILE, Buffer.from('b'));
  await bis(() => !n.stand().offen);
  gleich.equal(dort(), 'b');
});

test('Nachlauf: die Änderung von jemand anderem wird nie überschrieben', async t => {
  const { d, n, h, dort } = aufbau(t);
  await h.lesen(TEILE);
  d.dateien.set(TEILE.join('/'), Buffer.from('von Anna'));
  await h.schreibenBald(TEILE, Buffer.from('von mir'));
  await bis(() => n.stand().konflikte.length);
  gleich.equal(dort(), 'von Anna');
  await gleich.rejects(h.schreibenBald(TEILE, Buffer.from('x')), { name: 'KonfliktFehler' });
  const name = await n.klaeren(n.stand().konflikte[0].k, 'kopie');
  gleich.match(name, /^EP_1 \(nicht übernommen \d\d\.\d\d\. \d\d\.\d\d\.\d\d\)\.json$/);
  gleich.equal(String(d.dateien.get('daten/' + name)), 'von mir');
  gleich.equal(n.stand().offen, 0);
  gleich.equal(text(await h.lesen(TEILE)), 'von Anna');
  // Auch gelöscht heisst geändert
  await h.lesen(TEILE);
  d.dateien.delete(TEILE.join('/'));
  await h.schreibenBald(TEILE, Buffer.from('von mir'));
  await bis(() => n.stand().konflikte.length);
  await n.klaeren(n.stand().konflikte[0].k, 'offen');
  await gleich.rejects(h.lesen(TEILE), { name: 'NotFoundError' });
});

test('Nachlauf: Löschen nimmt auch mit, was noch nicht oben ist', async t => {
  const { d, n, h } = aufbau(t, dienst(), { ruhe: 0 });
  await h.lesen(TEILE);
  d.lange = 50;
  await h.schreibenBald(TEILE, Buffer.from('a'));
  await new Promise(r => setTimeout(r, 20));
  await h.schreibenBald(TEILE, Buffer.from('b'));
  await h.loeschen(TEILE);
  await new Promise(r => setTimeout(r, 150));
  gleich.ok(!d.dateien.has(TEILE.join('/')));
  gleich.equal(n.stand().offen, 0);
});

const PDF = ['Dietikon', 'Schulstrasse', 'EP_1.pdf'],
  schliessen = n => {
    for (const e of n.offen.values()) clearTimeout(e.uhr);
    n.planen = () => {};
  };
test('Nachlauf: Veröffentlichtes ist sofort lesbar, geht im Hintergrund hinauf und ersetzt die frühere Fassung', async t => {
  const { d, n, h, ordner } = aufbau(t);
  let frei;
  d.tor = new Promise(r => (frei = r));
  d.dateien.set(PDF.join('/'), Buffer.from('von gestern'));
  await h.ablegen(PDF, Buffer.from('a'));
  await h.ablegen([...PDF.slice(0, 2), 'Dossier.pdf'], Buffer.from('dossier'));
  gleich.equal(text(await h.lesen(PDF)), 'a');
  gleich.deepEqual(await h.liste([]), [{ name: 'Dietikon', art: 'ordner' }]);
  gleich.deepEqual(
    (await h.liste(PDF.slice(0, 2))).map(x => x.name),
    ['EP_1.pdf', 'Dossier.pdf']
  );
  gleich.equal(await h.art(PDF.slice(0, 1)), 'ordner');
  gleich.equal(await h.art(PDF), 'datei');
  gleich.equal(n.offen.values().next().value.inhalt, undefined); // nur auf der Platte
  await h.ablegen(PDF, Buffer.from('b')); // während die erste Fassung noch hinaufgeht
  gleich.equal(text(await h.lesen(PDF)), 'b');
  await gleich.rejects(h.loeschen(PDF.slice(0, 2)), { name: 'InvalidModificationError' });
  frei();
  await bis(() => !n.stand().offen);
  gleich.equal(String(d.dateien.get(PDF.join('/'))), 'b');
  gleich.deepEqual(d.ordner, ['Dietikon/Schulstrasse']); // nur einmal angelegt
  await n.platte;
  gleich.deepEqual(fs.readdirSync(ordner), []);
  // Unverändertes geht nicht nochmals hinauf
  const bisher = d.geschrieben;
  await h.ablegen(PDF, Buffer.from('b'));
  await bis(() => !n.stand().offen);
  gleich.equal(d.geschrieben, bisher);
});

test('Nachlauf: Veröffentlichtes übersteht Neustart und Ausfall, Löschen nimmt es mit', async t => {
  const { d, n, h, neu } = aufbau(t);
  d.aus = true;
  await h.ablegen(PDF, Buffer.from('a'));
  await bis(() => n.stand().fehler);
  await n.platte;
  schliessen(n);
  const n2 = neu(),
    h2 = n2.huelle(ORT, d.a);
  await n2.laden();
  gleich.equal(text(await h2.lesen(PDF)), 'a');
  await gleich.rejects(h2.loeschen(PDF), { name: 'NetworkError' });
  gleich.equal(n2.stand().offen, 1);
  schliessen(n2);
  d.aus = false;
  await h2.loeschen(PDF);
  gleich.equal(n2.stand().offen, 0);
  gleich.ok(!d.dateien.has(PDF.join('/')));
});

test('Nachlauf: ohne Platz auf dem Computer geht Veröffentlichtes direkt hinauf', async t => {
  const { d, n, h } = aufbau(t);
  n.ersetzen = async () => {
    throw new Error('Kein Platz');
  };
  await h.ablegen(PDF, Buffer.from('a'));
  gleich.equal(String(d.dateien.get(PDF.join('/'))), 'a');
  gleich.equal(n.stand().offen, 0);
});

test('Nachlauf: viele Dateien gehen höchstens zu dritt hinauf', async t => {
  const { d, n, h } = aufbau(t);
  let jetzt = 0,
    meist = 0;
  const schreiben = d.a.schreiben;
  d.lange = 10;
  d.a.schreiben = async (...w) => {
    meist = Math.max(meist, ++jetzt);
    await schreiben(...w);
    jetzt--;
  };
  await Promise.all(Array.from({ length: 12 }, (_, i) => h.ablegen(['A', i + '.pdf'], Buffer.from('x' + i))));
  gleich.equal((await n.jetzt()).offen, 0);
  gleich.equal(d.geschrieben, 12);
  gleich.equal(meist, 3);
});
