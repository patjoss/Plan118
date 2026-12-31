'use strict';
const test = require('node:test'),
  gleich = require('node:assert/strict');
const lade = import('../../src/gemeinsam/nummern.js');
// Ordner im Speicher, der eine Datei wie das Dateisystem zuerst leer anlegt und erst danach füllt
function ordner(verzoegerung = 0) {
  const m = new Map(),
    fehlt = () => Object.assign(new Error('fehlt'), { name: 'NotFoundError' });
  return {
    m,
    async neu(n, inhalt) {
      if (m.has(n)) return false;
      const d = { text: '', lastModified: Date.now() };
      m.set(n, d);
      await new Promise(f => setTimeout(f, verzoegerung));
      d.text = inhalt;
      return true;
    },
    async getFileHandle(n) {
      if (!m.has(n)) throw fehlt();
      return { getFile: async () => ({ lastModified: m.get(n).lastModified, text: async () => m.get(n).text }) };
    },
    async removeEntry(n) {
      if (!m.delete(n)) throw fehlt();
    }
  };
}
test('Reservation: Eine Datei, die gerade geschrieben wird, gilt schon', async () => {
  const { Nummern } = await lade,
    o = ordner(150),
    r = await Promise.all(['a', 'b'].map(u => Nummern.reservieren(o, 'EP', '8953-0001', u, u)));
  gleich.deepEqual(r, [{ gut: true }, { gut: false, von: 'a' }]);
});
test('Reservation: abgelaufene gleichzeitig ersetzen gibt nur einer Person die Nummer', async () => {
  const { Nummern } = await lade,
    o = ordner(5);
  o.m.set('EP_8953-1.json', { text: '{"uid":"alt","zeit":"2020-01-01T00:00:00Z"}', lastModified: 0 });
  const r = await Promise.all(['a', 'b'].map(u => Nummern.reservieren(o, 'EP', '8953-0001', u, u)));
  gleich.equal(r.filter(x => x.gut).length, 1);
});
test('Reservation: unlesbare Datei gilt nach ihrem Datum', async () => {
  const { Nummern } = await lade,
    o = ordner();
  o.m.set('EP_8953-1.json', { text: '', lastModified: Date.now() });
  gleich.equal((await Nummern.reservieren(o, 'EP', '8953-0001', 'a', 'a')).gut, false);
  o.m.get('EP_8953-1.json').lastModified = 1000;
  gleich.equal((await Nummern.reservieren(o, 'EP', '8953-0001', 'a', 'a')).gut, true);
});
