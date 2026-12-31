'use strict';
/* Installiert unter Linux ein geladenes Paket. Nach dem Administratorpasswort fragt das System über pkexec.
   Anders als electron-updater wartet das Fenster nicht mit, und ein Fehler kommt als Meldung an. */
const { spawn } = require('node:child_process');
const fs = require('node:fs');

/* Zuerst nur mit der geladenen Datei: Was Plan118 braucht, ist von der alten Version her da, und eine gestörte oder
   langsame Paketquelle hält das Update nicht auf. Erst wenn das nicht reicht, kommen die Paketquellen dazu.
   Die Datei ist $1 und steht nie im Befehlstext. */
const BEFEHL = {
  rpm: `if command -v zypper >/dev/null; then exec zypper --non-interactive --no-refresh install --allow-unsigned-rpm -f "$1"; fi
for p in dnf yum; do
  if command -v $p >/dev/null; then
    $p install -y --nogpgcheck --disablerepo='*' "$1" && exit 0
    exec $p install -y --nogpgcheck "$1"
  fi
done
exec rpm -U --replacepkgs "$1"`,
  deb: `export DEBIAN_FRONTEND=noninteractive
dpkg -i "$1" && exit 0
exec apt-get install -f -y`
};

const letzteZeilen = t =>
  t
    .replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '')
    .split(/[\r\n]+/)
    .map(z => z.trim())
    .filter(Boolean)
    .slice(-4)
    .join(' ')
    .slice(-400);

// Ein so gestartetes Programm und alles, was es startet, bekommt nie mehr Rechte. pkexec geht dann nicht.
const ohneRechte = (status = fs.readFileSync('/proc/self/status', 'utf8')) => /^NoNewPrivs:\s*1/m.test(status);

/* app.relaunch() von Electron startet das neue Programm mit dieser Sperre, das nächste Update würde scheitern.
   Darum wartet eine Shell, bis das alte Programm beendet ist, und startet dann das neue. */
function neuStarten(starte = spawn) {
  starte(
    '/bin/sh',
    [
      '-c',
      'while kill -0 "$1" 2>/dev/null; do sleep 0.2; done; shift; exec "$@"',
      'plan118',
      String(process.pid),
      process.execPath,
      ...process.argv.slice(1)
    ],
    { detached: true, stdio: 'ignore' }
  ).unref();
}

function paketInstallieren(art, datei, starte = spawn, gesperrt = ohneRechte()) {
  if (gesperrt)
    return Promise.reject(
      new Error('Bitte Plan118 schliessen, über das Startmenü neu öffnen und das Update nochmals installieren.')
    );
  return new Promise((gut, schlecht) => {
    const p = starte('pkexec', ['/bin/sh', '-c', BEFEHL[art], 'plan118', datei], { stdio: ['ignore', 'pipe', 'pipe'] });
    let text = '';
    const dazu = d => (text = (text + d).slice(-8000));
    p.stdout.on('data', dazu);
    p.stderr.on('data', dazu);
    p.on('error', e =>
      schlecht(
        new Error(
          e.code === 'ENOENT'
            ? 'Auf diesem System fehlt «pkexec». Bitte die neue Version von GitHub laden und von Hand installieren.'
            : `Die Installation konnte nicht starten: ${e.message}`
        )
      )
    );
    p.on('close', code => {
      if (code === 0) return gut();
      // 126: Passwortfenster geschlossen, 127: nicht berechtigt oder keine Anmeldung möglich
      if (code === 126) return schlecht(new Error('Die Installation wurde abgebrochen.'));
      schlecht(new Error(`Das Update wurde nicht installiert (Code ${code}). ${letzteZeilen(text)}`.trim()));
    });
  });
}
module.exports = { BEFEHL, neuStarten, ohneRechte, paketInstallieren };
