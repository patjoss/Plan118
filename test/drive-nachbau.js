'use strict';
// Kleiner Nachbau von Google-Anmeldung und Drive für Tests. Erlaubt wie das Original mehrere Dateien mit gleichem Namen.
const http = require('node:http'),
  crypto = require('node:crypto');
const ORDNER = 'application/vnd.google-apps.folder';
module.exports = async function driveNachbau() {
  const dateien = new Map([['root', { id: 'root', name: 'Meine Ablage', mimeType: ORDNER, parents: [] }]]),
    codes = new Map();
  let nr = 0,
    uhr = Date.parse('2026-01-01T08:00:00Z'),
    stoerung = null;
  const z = { rufe: [], token: 'zugang-1', dateien, verzug: 0 };
  const zeit = () => new Date((uhr += 1000)).toISOString();
  z.stoeren = f => {
    stoerung = f;
  };
  z.anlegen = (name, eltern = 'root', inhalt) => {
    const id = 'd' + ++nr,
      t = zeit();
    dateien.set(id, {
      id,
      name,
      parents: [eltern],
      mimeType: inhalt === undefined ? ORDNER : 'application/json',
      createdTime: t,
      modifiedTime: t,
      inhalt: inhalt === undefined ? undefined : Buffer.from(inhalt)
    });
    return id;
  };
  const zeig = f => ({
    id: f.id,
    name: f.name,
    mimeType: f.mimeType,
    createdTime: f.createdTime,
    modifiedTime: f.modifiedTime,
    ...(f.inhalt
      ? { md5Checksum: crypto.createHash('md5').update(f.inhalt).digest('hex'), size: String(f.inhalt.length) }
      : {})
  });
  const server = http.createServer(async (q, a) => {
    const teile = [];
    for await (const t of q) teile.push(t);
    const roh = Buffer.concat(teile),
      u = new URL(q.url, 'http://x'),
      p = u.searchParams,
      json = (o, s = 200) => {
        a.writeHead(s, { 'content-type': 'application/json' });
        a.end(JSON.stringify(o));
      };
    z.rufe.push(q.method + ' ' + u.pathname);
    if (z.verzug) await new Promise(r => setTimeout(r, z.verzug));
    if (u.pathname === '/auth') {
      const c = crypto.randomUUID();
      codes.set(c, p.get('code_challenge'));
      a.writeHead(302, { location: `${p.get('redirect_uri')}/?state=${encodeURIComponent(p.get('state'))}&code=${c}` });
      return a.end();
    }
    if (u.pathname === '/token') {
      const f = new URLSearchParams(roh.toString());
      if (f.get('grant_type') === 'refresh_token')
        return f.get('refresh_token') === 'dauer-1'
          ? json({ access_token: z.token, expires_in: 3600 })
          : json({ error: 'invalid_grant' }, 400);
      if (
        codes.get(f.get('code')) !==
        crypto
          .createHash('sha256')
          .update(f.get('code_verifier') || '')
          .digest('base64url')
      )
        return json({ error: 'invalid_grant' }, 400);
      return json({
        access_token: z.token,
        expires_in: 3600,
        refresh_token: 'dauer-1',
        scope: 'openid email https://www.googleapis.com/auth/drive',
        id_token: 'x.' + Buffer.from('{"email":"test@feuerwehr-musterwil.example"}').toString('base64url') + '.x'
      });
    }
    if (u.pathname === '/revoke') return json({});
    if (q.headers.authorization !== 'Bearer ' + z.token) return json({ error: { code: 401 } }, 401);
    const s = stoerung?.(q, u);
    if (s) return json(s.koerper || {}, s.status);
    if (u.pathname === '/drive/v3/drives') return json({ drives: [] });
    if (u.pathname === '/drive/v3/files' && q.method === 'GET') {
      const eltern = p.get('q').match(/^'(.+?)' in parents/)?.[1],
        nurOrdner = p.get('q').includes('mimeType =');
      if (!eltern) return json({ files: [] });
      if (!dateien.has(eltern)) return json({}, 404);
      return json({
        files: [...dateien.values()]
          .filter(f => !f.trashed && f.parents.includes(eltern) && (!nurOrdner || f.mimeType === ORDNER))
          .map(zeig)
      });
    }
    if (u.pathname === '/drive/v3/files' && q.method === 'POST') {
      const m = JSON.parse(roh);
      return json(zeig(dateien.get(z.anlegen(m.name, m.parents[0]))));
    }
    if (u.pathname === '/upload/drive/v3/files' && q.method === 'POST') {
      const g = '--' + q.headers['content-type'].match(/boundary=(.+)$/)[1],
        kopf = roh.indexOf('\r\n\r\n') + 4,
        m = JSON.parse(roh.subarray(kopf, roh.indexOf('\r\n' + g, kopf))),
        start = roh.indexOf('\r\n\r\n', kopf) + 4;
      return json(zeig(dateien.get(z.anlegen(m.name, m.parents[0], roh.subarray(start, roh.lastIndexOf('\r\n' + g))))));
    }
    const f = dateien.get(decodeURIComponent(u.pathname.split('/').pop()));
    if (!f) return json({}, 404);
    if (q.method === 'GET') {
      if (p.get('alt') !== 'media') return json({ ...zeig(f), trashed: !!f.trashed });
      a.writeHead(200);
      return a.end(f.inhalt);
    }
    if (u.pathname.startsWith('/upload/')) {
      f.inhalt = roh;
      f.modifiedTime = zeit();
    } else Object.assign(f, JSON.parse(roh));
    json(zeig(f));
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const b = `http://127.0.0.1:${server.address().port}`;
  z.adressen = { anmelden: b + '/auth', token: b + '/token', widerrufen: b + '/revoke', api: b };
  z.zu = () => {
    server.closeAllConnections();
    return new Promise(r => server.close(r));
  };
  return z;
};
