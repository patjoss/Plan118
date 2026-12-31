'use strict';
// Kleiner WebDAV-Server für Tests. Wie bei Nextcloud liegt er unter «/remote.php/webdav/», Ordner und Dateien stehen im Speicher.
const http = require('node:http');
const crypto = require('node:crypto');

module.exports = async ({ name = 'anna', kennwort = 'geheim-äöü', bedingt = true } = {}) => {
  const BASIS = '/remote.php/webdav',
    dateien = new Map([['', null]]), // Pfad → null (Ordner) oder {inhalt, etag, zeit}
    log = [],
    server = {};
  const kinder = p => [...dateien.keys()].filter(k => k && (p ? k.startsWith(p + '/') : true));
  const direkt = p => kinder(p).filter(k => !k.slice(p ? p.length + 1 : 0).includes('/'));
  const eltern = p => p.split('/').slice(0, -1).join('/');
  const eintrag = p => {
    const d = dateien.get(p),
      weg = `${BASIS}/${p.split('/').map(encodeURIComponent).join('/')}${d || !p ? '' : '/'}`;
    return `<d:response><d:href>${weg}</d:href><d:propstat><d:prop>${d ? `<d:resourcetype/><d:getetag>&quot;${d.etag}&quot;</d:getetag>` : '<d:resourcetype><d:collection/></d:resourcetype>'}</d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>`;
  };
  const s = http.createServer(async (q, a) => {
    const teile = [];
    for await (const t of q) teile.push(t);
    const u = decodeURIComponent(new URL(q.url, 'http://x').pathname),
      ende = (n, text = '', kopf = {}) => a.writeHead(n, kopf).end(text);
    log.push(`${q.method} ${u}`);
    if (!u.startsWith(BASIS)) return ende(405);
    if (q.headers.authorization !== 'Basic ' + Buffer.from(`${name}:${server.kennwort}`).toString('base64'))
      return ende(401, '', { 'www-authenticate': 'Basic realm="Test"' });
    const p = u.slice(BASIS.length).replace(/^\/|\/$/g, ''),
      da = dateien.has(p),
      d = dateien.get(p);
    if (q.method === 'PROPFIND')
      return da
        ? ende(
            207,
            `<?xml version="1.0"?><d:multistatus xmlns:d="DAV:">${[p, ...(d ? [] : direkt(p))].map(eintrag).join('')}</d:multistatus>`,
            { 'content-type': 'application/xml' }
          )
        : ende(404);
    if (q.method === 'GET') {
      if (!d) return ende(404);
      const kopf = { etag: `"${d.etag}"`, 'last-modified': d.zeit.toUTCString() };
      return q.headers['if-none-match'] === kopf.etag ? ende(304, '', kopf) : ende(200, d.inhalt, kopf);
    }
    if (q.method === 'DELETE') {
      if (!da) return ende(404);
      for (const k of [p, ...kinder(p)]) dateien.delete(k);
      return ende(204);
    }
    if (dateien.get(eltern(p)) !== null) return ende(409);
    if (q.method === 'MKCOL') {
      if (da) return ende(405);
      dateien.set(p, null);
      return ende(201);
    }
    if (q.method === 'PUT') {
      if (da && !d) return ende(405);
      if (d && bedingt && q.headers['if-none-match'] === '*') return ende(412);
      dateien.set(p, { inhalt: Buffer.concat(teile), etag: crypto.randomUUID(), zeit: new Date() });
      return ende(d ? 204 : 201);
    }
    ende(405);
  });
  await new Promise(r => s.listen(0, '127.0.0.1', r));
  return Object.assign(server, {
    adresse: `http://127.0.0.1:${s.address().port}/`,
    name,
    kennwort,
    dateien,
    log,
    zu: () => {
      s.close();
      s.closeAllConnections();
    }
  });
};
