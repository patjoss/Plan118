'use strict';
// Kleiner SFTP-Server im Arbeitsspeicher, nur für die Tests
const { Server, utils } = require('ssh2'),
  { OPEN_MODE, STATUS_CODE } = utils.sftp;
module.exports = async ({ schluessel = utils.generateKeyPairSync('ed25519').private, port = 0 } = {}) => {
  const dateien = new Map([['plaene-seite', null]]), // null ist ein Ordner
    g = {
      dateien,
      name: 'web',
      kennwort: 'Probe-Passwort',
      schluessel,
      versuche: [],
      geschrieben: [],
      fehlend: [],
      sperren: false
    },
    norm = p => p.replace(/^(\.?\/)+|\/+$|^\.$/g, ''),
    attrs = b => ({ mode: b ? 0o100644 : 0o40755, size: b?.length || 0, uid: 0, gid: 0, atime: 0, mtime: 0 });
  const leitungen = new Set();
  const s = new Server({ hostKeys: [schluessel] }, c => {
    leitungen.add(c);
    c.setNoDelay(true);
    c.on('close', () => leitungen.delete(c)).on('error', () => {});
    c.on('authentication', a => {
      if (a.method !== 'password') return a.reject(['password']);
      g.versuche.push(a.password);
      if (a.username === g.name && a.password === g.kennwort) a.accept();
      else a.reject(['password']);
    });
    c.on('session', ja => {
      ja().on('sftp', ja => {
        const f = ja(),
          offen = new Map();
        let nr = 0;
        const griff = x => {
            const b = Buffer.alloc(4);
            b.writeUInt32BE(++nr);
            offen.set(nr, x);
            return b;
          },
          zu = h => offen.get(h.readUInt32BE(0)),
          ok = id => f.status(id, STATUS_CODE.OK),
          fehlt = id => f.status(id, STATUS_CODE.NO_SUCH_FILE);
        const umbenennen = (id, von, nach) => {
          dateien.set(norm(nach), dateien.get(norm(von)));
          dateien.delete(norm(von));
          g.geschrieben.push(norm(nach));
          ok(id);
        };
        f.on('OPENDIR', (id, p) =>
          norm(p) && !dateien.has(norm(p)) ? fehlt(id) : f.handle(id, griff({ ordner: norm(p) }))
        );
        f.on('READDIR', (id, h) => {
          const x = zu(h);
          if (x.fertig) return f.status(id, STATUS_CODE.EOF);
          x.fertig = true;
          const vor = x.ordner && x.ordner + '/';
          f.name(
            id,
            [...dateien]
              .filter(([k]) => k.startsWith(vor) && k !== x.ordner && !k.slice(vor.length).includes('/'))
              .map(([k, b]) => ({ filename: k.slice(vor.length), longname: k, attrs: attrs(b) }))
          );
        });
        f.on('OPEN', (id, p, flags) => {
          if (g.sperren) return f.status(id, STATUS_CODE.PERMISSION_DENIED);
          if (flags & OPEN_MODE.WRITE) dateien.set(norm(p), Buffer.alloc(0));
          else if (!dateien.get(norm(p))) {
            g.fehlend.push(norm(p));
            return fehlt(id);
          }
          f.handle(id, griff({ p: norm(p) }));
        });
        f.on('WRITE', (id, h, ab, b) => {
          const { p } = zu(h),
            alt = dateien.get(p),
            neu = Buffer.alloc(Math.max(alt.length, ab + b.length));
          alt.copy(neu);
          b.copy(neu, ab);
          dateien.set(p, neu);
          ok(id);
        });
        f.on('READ', (id, h, ab, n) => {
          const b = dateien.get(zu(h).p);
          if (ab >= b.length) f.status(id, STATUS_CODE.EOF);
          else f.data(id, b.subarray(ab, ab + n));
        });
        for (const x of ['STAT', 'LSTAT'])
          f.on(x, (id, p) => (dateien.has(norm(p)) ? f.attrs(id, attrs(dateien.get(norm(p)))) : fehlt(id)));
        f.on('FSTAT', (id, h) => f.attrs(id, attrs(dateien.get(zu(h).p))));
        f.on('FSETSTAT', ok).on('SETSTAT', ok).on('CLOSE', ok);
        f.on('RENAME', umbenennen);
        f.on('REMOVE', (id, p) => (dateien.delete(norm(p)) ? ok(id) : fehlt(id)));
        f.on('RMDIR', (id, p) => {
          const o = norm(p);
          if ([...dateien.keys()].some(k => k.startsWith(o + '/'))) return f.status(id, STATUS_CODE.FAILURE);
          dateien.delete(o);
          ok(id);
        });
        f.on('MKDIR', (id, p) => {
          dateien.set(norm(p), null);
          ok(id);
        });
      });
    });
  });
  await new Promise(r => s.listen(port, '127.0.0.1', r));
  g.port = s.address().port;
  g.unterbrechen = () => leitungen.forEach(c => c.end());
  g.ende = () => {
    g.unterbrechen();
    return new Promise(r => s.close(r));
  };
  return g;
};
