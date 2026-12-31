'use strict';
const test = require('node:test'),
  gleich = require('node:assert/strict'),
  { EventEmitter } = require('node:events'),
  { neuStarten, ohneRechte, paketInstallieren } = require('../../desktop/paket'),
  { PrivateGitHubProvider } = require('electron-updater/out/providers/PrivateGitHubProvider'),
  { findFile } = require('electron-updater/out/providers/Provider'),
  { rpmZuerst } = require('../../bau/rpm-zuerst'),
  { Updates } = require('../../desktop/update');

function aufbau({ suche, laden = async () => ['/tmp/Plan118.rpm'], echt = async () => {}, paket, paketArt } = {}) {
  const quellen = [],
    meldungen = [];
  let installiert = 0,
    neuStart = 0;
  const updater = {
    on() {},
    setFeedURL: q => quellen.push(q),
    checkForUpdates: suche,
    downloadUpdate: laden,
    quitAndInstall: () => installiert++
  };
  const u = new Updates({
    version: '1.0.0',
    updater,
    melden: s => meldungen.push(s),
    echt,
    paket,
    paketArt,
    neuStarten: () => neuStart++
  });
  return {
    u,
    quellen,
    meldungen,
    updater,
    installiert: () => installiert,
    neuStart: () => neuStart
  };
}
const neu = async () => ({
  isUpdateAvailable: true,
  updateInfo: {
    version: '1.1.0',
    releaseNotes: '<p>Neu:  mehr</p>',
    files: [{ url: 'Plan118.rpm', signatur: 'abc' }]
  }
});
const mitFehler = text => async () => {
  throw new Error(text);
};

test('Update: finden, laden, installieren', async () => {
  const a = aufbau({ suche: neu });
  gleich.deepEqual(a.quellen, [{ provider: 'github', owner: 'patjoss', repo: 'Plan118' }]);
  const s = await a.u.pruefen();
  gleich.deepEqual([s.art, s.neu, s.text], ['neu', '1.1.0', 'Neu: mehr']);
  await a.u.installieren();
  await new Promise(setImmediate);
  gleich.equal(a.installiert(), 1);
  gleich.equal(a.updater.autoDownload, false);
});
test('Update: verständlicher Grund, wenn es nicht geht', async () => {
  const art = async text => (await aufbau({ suche: mitFehler(text) }).u.pruefen()).art;
  gleich.equal(await art('HttpError: 404'), 'keine');
  gleich.equal(await art('HttpError: 401 Unauthorized'), 'fehler');
  gleich.equal(await art('net::ERR_INTERNET_DISCONNECTED'), 'fehler');
});
test('Update: nach einem Abbruch beim Laden geht es nochmals', async () => {
  const a = aufbau({ suche: neu, laden: mitFehler('net::ERR_CONNECTION_RESET') });
  await a.u.pruefen();
  await gleich.rejects(a.u.installieren(), /nicht geladen/);
  gleich.equal(a.u.stand.art, 'neu');
  gleich.equal(a.installiert(), 0);
});
test('Update unter Linux: Paket installieren, dann neu starten. Ein Fehler kommt an und lässt einen zweiten Versuch zu', async () => {
  const dateien = [],
    a = aufbau({ suche: neu, paket: async d => void dateien.push(d) });
  await a.u.pruefen();
  await a.u.installieren();
  await new Promise(setImmediate);
  gleich.deepEqual([dateien, a.neuStart(), a.installiert()], [['/tmp/Plan118.rpm'], 1, 0]);
  gleich.equal(a.meldungen.at(-1).art, 'installiert');
  const b = aufbau({ suche: neu, paket: mitFehler('Paketquelle gestört') });
  await b.u.pruefen();
  await gleich.rejects(b.u.installieren(), /Paketquelle gestört/);
  await new Promise(setImmediate);
  gleich.deepEqual([b.u.stand.art, b.neuStart()], ['neu', 0]);
});
test('Paket: Datei geht als eigenes Argument mit, Abbruch und Fehler sind verständlich', async () => {
  const aufrufe = [],
    ende =
      (code, text = '') =>
      (cmd, args) => {
        aufrufe.push([cmd, args]);
        const p = Object.assign(new EventEmitter(), { stdout: new EventEmitter(), stderr: new EventEmitter() });
        setImmediate(() => {
          p.stderr.emit('data', text);
          p.emit('close', code);
        });
        return p;
      };
  const datei = "/home/a b/$(x)'.rpm";
  await paketInstallieren('rpm', datei, ende(0), false);
  gleich.equal(aufrufe[0][0], 'pkexec');
  gleich.equal(aufrufe[0][1].at(-1), datei);
  gleich.ok(!aufrufe[0][1][2].includes(datei));
  await gleich.rejects(paketInstallieren('deb', datei, ende(126), false), /abgebrochen/);
  await gleich.rejects(
    paketInstallieren('rpm', datei, ende(1, '\x1b[31mFehler\x1b[0m\nnichts liefert gtk3\n'), false),
    /Code 1.*Fehler nichts liefert gtk3/
  );
});

// Wie electron-updater die Datei bei einem privaten Repository aussucht
const gewaehlt = (info, art, nicht) =>
  findFile(PrivateGitHubProvider.prototype.resolveFiles.call({}, info), art, nicht).info.url;
const mitPaketen = () => ({
  version: '1.1.0',
  files: [{ url: 'Plan118.deb' }, { url: 'Plan118.rpm' }],
  assets: [
    { name: 'Plan118.deb', url: 'https://api.github.com/repos/x/y/releases/assets/1' },
    { name: 'Plan118.rpm', url: 'https://api.github.com/repos/x/y/releases/assets/2' }
  ]
});
test('Update unter Linux: jedes System lädt sein eigenes Paket', async () => {
  gleich.equal(gewaehlt(mitPaketen(), 'rpm', ['AppImage', 'deb', 'pacman']), 'Plan118.deb'); // der Fehler ohne nurEigenes
  for (const [art, nicht] of [
    ['rpm', ['AppImage', 'deb', 'pacman']],
    ['deb', ['AppImage', 'rpm', 'pacman']]
  ]) {
    const info = mitPaketen(),
      a = aufbau({ suche: async () => ({ isUpdateAvailable: true, updateInfo: info }), paketArt: art });
    gleich.equal((await a.u.pruefen()).art, 'neu');
    gleich.equal(gewaehlt(info, art, nicht), 'Plan118.' + art);
  }
});
test('Update unter Linux: Ohne passendes Paket wird nichts angeboten', async () => {
  const info = { ...mitPaketen(), files: [{ url: 'Plan118.deb' }] },
    a = aufbau({ suche: async () => ({ isUpdateAvailable: true, updateInfo: info }), paketArt: 'rpm' });
  gleich.equal((await a.u.pruefen()).art, 'fehler');
});
test('Release: Die .rpm steht zuerst, damit Versionen bis 0.10.5 auf Fedora das richtige Paket nehmen', () => {
  const alt =
      "version: 1.1.0\nfiles:\n  - url: Plan118.deb\n    sha512: aa==\n    size: 1\n  - url: Plan118.rpm\n    sha512: bb==\n    size: 2\npath: Plan118.deb\nsha512: aa==\nreleaseDate: '2026-12-28T13:16:26.378Z'\n",
    { load } = require('js-yaml'),
    neu = load(rpmZuerst(alt)),
    vorher = load(alt);
  gleich.deepEqual(neu.files, vorher.files.toReversed());
  gleich.deepEqual({ ...neu, files: 0 }, { ...vorher, files: 0 });
  gleich.equal(rpmZuerst(rpmZuerst(alt)), rpmZuerst(alt));
});

test('Update: Ohne gültige Unterschrift wird nichts installiert', async () => {
  const gefragt = [],
    a = aufbau({
      suche: neu,
      paket: async () => gleich.fail('darf nicht installieren'),
      echt: async x => {
        gefragt.push(x);
        throw new Error('nicht unterschrieben');
      }
    });
  await a.u.pruefen();
  await gleich.rejects(a.u.installieren(), /nicht unterschrieben/);
  gleich.deepEqual(gefragt, [{ datei: '/tmp/Plan118.rpm', version: '1.1.0', name: 'Plan118.rpm', signatur: 'abc' }]);
  gleich.equal(a.u.stand.art, 'neu');
  gleich.equal(a.neuStart(), 0);
});

test('ein gesperrt gestartetes Programm sagt, was zu tun ist, und startet kein pkexec', async () => {
  gleich.equal(ohneRechte('Name:\tplan118\nNoNewPrivs:\t1\n'), true);
  gleich.equal(ohneRechte('Name:\tplan118\nNoNewPrivs:\t0\n'), false);
  const nie = () => gleich.fail('pkexec gestartet');
  await gleich.rejects(paketInstallieren('rpm', '/tmp/x.rpm', nie, true), /Startmenü/);
});

test('der Neustart wartet auf das Ende des alten Programms', () => {
  let ruf;
  neuStarten((...a) => ((ruf = a), { unref() {} }));
  gleich.equal(ruf[1][3], String(process.pid));
  gleich.equal(ruf[1][4], process.execPath);
  gleich.equal(ruf[2].detached, true);
});
