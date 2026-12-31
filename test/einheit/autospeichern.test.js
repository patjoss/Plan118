'use strict';
const test = require('node:test'),
  gleich = require('node:assert/strict'),
  { Autospeichern } = require('../../src/gemeinsam/autospeichern.js');
const warte = ms => new Promise(r => setTimeout(r, ms));
// Auf langsamen Computern dauert es länger, darum auf das Ergebnis warten und nicht auf die Zeit
const bis = async f => {
  for (let i = 0; i < 300 && !f(); i++) await warte(10);
};
function bau(mehr = {}) {
  const x = { offen: false, n: 0, arten: [], fehlt: '' };
  x.a = Autospeichern({
    offen: () => x.offen,
    fehlt: () => x.fehlt,
    sichern: async () => {
      x.n++;
      x.offen = false;
      await warte(5);
      return true;
    },
    zeigen: a => x.arten.push(a),
    pause: 20,
    hoechstens: 70,
    nochmals: [15],
    ...mehr
  });
  x.tippen = () => {
    x.offen = true;
    x.a.angestossen();
  };
  return x;
}
test('mehrere Änderungen kurz nacheinander werden einmal gespeichert', async () => {
  const x = bau();
  x.tippen();
  x.tippen();
  x.tippen();
  await bis(() => x.arten.at(-1) === 'gut');
  await warte(60);
  gleich.equal(x.n, 1);
  gleich.equal(x.arten.at(-1), 'gut');
});
test('wer ohne Pause arbeitet, wird trotzdem gespeichert', async () => {
  const x = bau();
  for (let i = 0; i < 12; i++) {
    x.tippen();
    await warte(10);
  }
  gleich.ok(x.n >= 1);
  x.a.stopp();
});
test('eine Änderung während des Speicherns geht nicht verloren', async () => {
  const x = bau({
    sichern: async () => {
      x.n++;
      x.offen = false;
      if (x.n === 1) {
        await warte(5);
        x.tippen();
      }
      return true;
    }
  });
  x.tippen();
  await bis(() => x.n === 2);
  gleich.equal(x.n, 2);
  gleich.equal(x.offen, false);
});
test('solange etwas fehlt, wird gewartet', async () => {
  const x = bau();
  x.fehlt = 'Name';
  x.tippen();
  await warte(40);
  gleich.equal(x.n, 0);
  gleich.equal(await x.a.jetzt(), false);
  x.fehlt = '';
  gleich.equal(await x.a.jetzt(), true);
  gleich.equal(x.n, 1);
});
test('nach einem Fehler wird es nochmals versucht', async () => {
  const x = bau({
    sichern: async () => {
      if (++x.n === 1) throw new Error('kein Netz');
      x.offen = false;
      return true;
    }
  });
  x.tippen();
  await bis(() => x.arten.at(-1) === 'gut');
  gleich.equal(x.n, 2);
  gleich.ok(x.arten.includes('fehler'));
  gleich.equal(x.arten.at(-1), 'gut');
});
test('nach einem Konflikt wird nicht weiter gefragt, bis die Person es will', async () => {
  const x = bau({
    sichern: async () => {
      x.n++;
      return false;
    }
  });
  x.tippen();
  await bis(() => x.arten.at(-1) === 'halt');
  x.tippen();
  await warte(40);
  gleich.equal(x.n, 1);
  gleich.equal(x.arten.at(-1), 'halt');
  gleich.equal(await x.a.jetzt(), false);
  gleich.equal(x.n, 2);
});
test('während des Veröffentlichens wird nicht gespeichert, danach schon', async () => {
  const x = bau();
  await x.a.exklusiv(async () => {
    x.tippen();
    await warte(50);
    gleich.equal(x.n, 0);
  });
  await bis(() => x.n);
  gleich.equal(x.n, 1);
});
test('während die Person etwas zieht, wird gewartet, danach zählt der letzte Stand', async () => {
  let zieht = true;
  const x = bau({ mitten: () => zieht });
  x.tippen();
  await warte(70);
  gleich.equal(x.n, 0);
  zieht = false;
  await bis(() => x.n);
  gleich.equal(x.n, 1);
});
