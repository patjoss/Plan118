'use strict';
// Hochladen der Online-Seite gegen einen kleinen SFTP-Server
const test = require('node:test'),
  gleich = require('node:assert/strict'),
  crypto = require('node:crypto'),
  nachbau = require('../sftp-nachbau'),
  { Hochladen, Leitung, SchluesselFrage, angabenPruefen, seitePruefen } = require('../../desktop/server');
const datei = i => `plaene/${crypto.createHash('md5').update(String(i)).digest('hex')}.bin`,
  TAG = 864e5;

test('Server: nur vollständige und sichere Angaben gelten', () => {
  const gut = { art: 'sftp', host: ' sftp://ftp.example.ch/ ', name: 'web', kennwort: 'x', ordner: 'a/b/' },
    z = angabenPruefen(gut);
  gleich.deepEqual([z.host, z.port, z.ordner, z.seite], ['ftp.example.ch', 22, 'a/b', '']);
  gleich.equal(angabenPruefen({ ...gut, art: 'ftps' }).port, 21);
  gleich.equal(
    angabenPruefen({ ...gut, seite: 'https://example.ch/plaene/index.html' }).seite,
    'https://example.ch/plaene/'
  );
  for (const falsch of [
    { art: 'ftp' },
    { host: '' },
    { host: 'a b' },
    { port: 'x' + 1, host: 'a;b' },
    { port: 70000 },
    { name: '' },
    { name: 'a\r\nDELE b' },
    { kennwort: '' },
    { kennwort: 'a\r\nDELE b' },
    { ordner: 'a/../..' },
    { ordner: 'a\nb' },
    { seite: 'http://example.ch' }
  ])
    gleich.throws(() => angabenPruefen({ ...gut, ...falsch }), Error, JSON.stringify(falsch));
});

test('Server: hochladen, ersetzen und aufräumen', async t => {
  const g = await nachbau(),
    z = mehr =>
      angabenPruefen({
        art: 'sftp',
        host: '127.0.0.1',
        port: g.port,
        name: g.name,
        kennwort: g.kennwort,
        ordner: 'plaene-seite',
        ...mehr
      }),
    leitungen = [],
    neu = mehr => {
      const l = new Leitung(z(mehr));
      leitungen.push(l);
      return new Hochladen(l);
    };
  t.after(async () => {
    leitungen.forEach(l => l.schliessen());
    await g.ende();
  });
  const da = n => g.dateien.has('plaene-seite/' + n);

  // Ein unbekannter Server bekommt das Passwort nicht
  const frage = await neu()
    .ansehen()
    .catch(e => e);
  gleich.ok(frage instanceof SchluesselFrage);
  gleich.match(frage.abdruck, /^SHA256:[\w+/]{43}$/);
  gleich.deepEqual(g.versuche, []);
  const { abdruck } = frage;

  await gleich.rejects(neu({ abdruck, kennwort: 'falsch' }).ansehen(), /nimmt Benutzername oder Passwort nicht an/);
  await gleich.rejects(neu({ abdruck, ordner: 'nein' }).ansehen(), /gibt es auf dem Server nicht/);
  g.dateien.set('plaene-seite/index.html', Buffer.from('fremd'));
  await gleich.rejects(neu({ abdruck }).ansehen(), /schon eine andere Webseite/);
  g.dateien.delete('plaene-seite/index.html');

  const h = neu({ abdruck });
  gleich.deepEqual(await h.beginnen({ kennung: 'k1' }), {
    da: [],
    fassung: '',
    bekannt: false,
    wechsel: false,
    inhalt: '',
    alteOrdner: []
  });
  await h.datei(datei(1), Buffer.from('eins'));
  g.unterbrechen(); // die Leitung fällt aus, es geht trotzdem weiter
  await h.datei(datei(2), Buffer.alloc(300000, 7));
  await h.datei('pdf/pdf.js', Buffer.from('x'));
  for (const falsch of ['../x', 'a/b/c', '.htaccess', 'a\nb', '/etc/x'])
    await gleich.rejects(h.datei(falsch, Buffer.from('x')), /Ungültiger Dateiname/);
  await gleich.rejects(h.datei('LIZENZEN.txt', Buffer.alloc(0)), /«LIZENZEN.txt» ist leer/);
  gleich.ok(!da('paket.json'));
  gleich.deepEqual(await h.fertig({ plan118: 1, fassung: 'f1', inhalt: 'i1' }, [datei(1), datei(2)]), {});
  gleich.equal(g.geschrieben.at(-1), 'plaene-seite/paket.json');
  gleich.equal(g.dateien.get('plaene-seite/' + datei(2)).length, 300000);
  gleich.ok(![...g.dateien.keys()].some(n => n.endsWith('.teil')));

  // Zweites Paket: Was wegfällt, bleibt einen Tag
  g.dateien.set('plaene-seite/plaene/notiz.txt', Buffer.from('nicht von uns'));
  const h2 = neu({ abdruck }),
    b = await h2.beginnen({ kennung: 'k1', selbst: true });
  gleich.ok(b.bekannt);
  gleich.deepEqual([b.da.length, b.fassung, b.inhalt], [2, 'f1', 'i1']);
  const seit = await h2.fertig({ plan118: 1, fassung: 'f1' }, [datei(1)], {}, 1000);
  gleich.deepEqual(Object.values(seit), [1000]);
  gleich.ok(da(datei(2)));
  const h3 = neu({ abdruck });
  await h3.beginnen({ kennung: 'k1', selbst: true });
  gleich.deepEqual(await h3.fertig({ plan118: 1, fassung: 'f1' }, [datei(1)], seit, 1000 + TAG), {});
  gleich.ok(!da(datei(2)) && da(datei(1)) && da('plaene/notiz.txt'));

  // Zwei gleichzeitig: Der zweite überschreibt den ersten nicht
  const e1 = neu({ abdruck }),
    e2 = neu({ abdruck });
  await e1.beginnen({ kennung: 'k1' });
  await e2.beginnen({ kennung: 'k1' });
  await e1.fertig({ plan118: 1, fassung: 'f1', inhalt: 'e1' }, [datei(1)]);
  await gleich.rejects(e2.fertig({ plan118: 1, fassung: 'f1', inhalt: 'e2' }, [datei(1)]), {
    name: 'GleichzeitigError'
  });
  gleich.equal(JSON.parse(g.dateien.get('plaene-seite/paket.json')).inhalt, 'e1');

  // Anderes Kennwort: von selbst nie, von Hand ja, und die alten Dateien gehen sofort weg
  await gleich.rejects(neu({ abdruck }).beginnen({ kennung: 'k2', selbst: true }), /anderes Kennwort/);
  const h4 = neu({ abdruck });
  const b4 = await h4.beginnen({ kennung: 'k2' });
  gleich.deepEqual([b4.inhalt, b4.bekannt], ['', false]);
  await h4.datei(datei(4), Buffer.from('vier'));
  await h4.fertig({ plan118: 1, fassung: 'f1' }, [datei(4)]);
  gleich.ok(!da(datei(1)) && da(datei(4)) && da('plaene/notiz.txt'));

  // Ordner früherer Pakete: Eigenes geht weg, Fremdes bleibt
  const alt = ['plaene-2026-01-01-aaaa', 'plaene-2026-01-02-bbbb', 'plaene-privat'];
  for (const o of alt) {
    g.dateien.set('plaene-seite/' + o, null);
    g.dateien.set(`plaene-seite/${o}/${datei(1).split('/')[1]}`, Buffer.from('x'));
  }
  g.dateien.set(`plaene-seite/${alt[1]}/notiz.txt`, Buffer.from('nicht von uns'));
  gleich.deepEqual(await neu({ abdruck }).aufraeumen(), { geloescht: 2, bleibt: [alt[1]] });
  gleich.ok(!da(alt[0]) && da(alt[1] + '/notiz.txt') && da(alt[2] + '/' + datei(1).split('/')[1]) && da(datei(4)));

  g.sperren = true;
  await gleich.rejects(h4.datei(datei(5), Buffer.from('x')), /erlaubt das in diesem Verzeichnis nicht/);
  g.sperren = false;
  const n = g.versuche.length;
  await gleich.rejects(neu({ abdruck: 'SHA256:falsch' }).ansehen(), /anderen Schlüssel als bisher/);
  gleich.equal(g.versuche.length, n);
});

test('Server: lehnt FTPS eine Datei ab, geht es mit einer neuen Verbindung weiter', async () => {
  const z = { art: 'ftps', host: 'h', port: 21, ordner: '' },
    fehler = code => Object.assign(new Error(code + ' Unable to build data connection'), { code });
  let verbunden = 0,
    beendet = 0;
  // Jede Verbindung schafft nur zwei Dateien
  const knapp = async () => {
      verbunden++;
      let n = 0;
      return { schreiben: async () => (n++ < 2 ? 'gut' : Promise.reject(fehler(425))), ende: () => beendet++ };
    },
    l = new Leitung(z, knapp);
  for (let i = 0; i < 7; i++) gleich.equal(await l.tun('schreiben'), 'gut');
  gleich.deepEqual([verbunden, beendet], [4, 3]);

  // Dauerhaft abgelehnt: nach vier Versuchen eine klare Meldung, später nochmals
  let versuche = 0;
  const nie = new Leitung(z, async () => ({ schreiben: () => (versuche++, Promise.reject(fehler(425))), ende() {} })),
    e = await nie.tun('schreiben').catch(x => x);
  gleich.equal(versuche, 4);
  gleich.match(e.message, /bricht die Übertragung immer wieder ab.*SFTP/);
  gleich.equal(e.name, 'NetworkError');

  // Andere Antworten des Servers wiederholt Plan118 nicht
  versuche = 0;
  const voll = new Leitung(z, async () => ({ schreiben: () => (versuche++, Promise.reject(fehler(552))), ende() {} }));
  await gleich.rejects(voll.tun('schreiben'), /kein Platz mehr/);
  gleich.equal(versuche, 1);
});

test('Server: die .htaccess bleibt nur, wenn die Seite danach noch erscheint', async t => {
  const g = await nachbau(),
    z = angabenPruefen({
      art: 'sftp',
      host: '127.0.0.1',
      port: g.port,
      name: g.name,
      kennwort: g.kennwort,
      ordner: 'plaene-seite',
      seite: 'https://x/'
    }),
    frage = await new Hochladen(new Leitung(z)).ansehen().catch(e => e),
    leitung = new Leitung({ ...z, abdruck: frage.abdruck }),
    h = new Hochladen(leitung),
    ort = 'plaene-seite/.htaccess',
    text = '# Plan118: Schutz',
    paket = { verzeichnis: 'a' },
    da = () => g.dateien.get(ort) && String(g.dateien.get(ort)),
    kopf = { 'x-frame-options': 'DENY', 'x-content-type-options': 'nosniff' },
    // Wie bei Plesk: Die Kopfzeilen der .htaccess kommen nur bei HEAD an
    beachtet = async (u, o) => Response.json(paket, { headers: da() && o?.method === 'HEAD' ? kopf : {} }),
    egal = async () => Response.json(paket),
    vertraegtNicht = async () => (da() ? new Response('', { status: 500 }) : Response.json(paket)),
    weg = () => Promise.reject(new Error('weg'));
  t.after(async () => {
    leitung.schliessen();
    await g.ende();
  });
  gleich.equal(await h.schuetzen(text, paket, vertraegtNicht), 'abgelehnt');
  gleich.equal(da(), undefined);
  gleich.equal(await h.schuetzen(text, paket, beachtet, true), 'abgelehnt'); // nicht nochmals ausprobieren
  gleich.equal(await h.schuetzen(text, paket, weg), 'offen');
  gleich.equal(da(), undefined);
  gleich.equal(await h.schuetzen(text, paket, egal), 'wirkungslos');
  gleich.equal(await h.schuetzen(text, paket, beachtet), 'gut');
  gleich.equal(da(), text);
  // Eine neue Fassung ersetzt die alte. Verträgt der Webserver sie nicht, kommt die alte zurück.
  const nurAlt = async () => (da() === text ? Response.json(paket) : new Response('', { status: 500 }));
  gleich.equal(await h.schuetzen(text + ' 2', paket, nurAlt), 'abgelehnt');
  gleich.equal(da(), text);
  gleich.equal(await h.schuetzen(text + ' 2', paket, beachtet), 'gut');
  gleich.equal(da(), text + ' 2');
  // Eine fremde bleibt
  g.dateien.set(ort, Buffer.from('AuthType Basic'));
  gleich.equal(await h.schuetzen(text, paket, beachtet), 'fremd');
  gleich.equal(da(), 'AuthType Basic');
  g.dateien.delete(ort);
  leitung.z.seite = '';
  gleich.equal(await h.schuetzen(text, paket, beachtet), 'adresse');
  // ProFTPD trennt die Leitung, wenn man eine fehlende Datei liest
  gleich.deepEqual(g.fehlend, []);
  gleich.equal(da(), undefined);
});

test('Server: unter der Adresse liegt das neue Paket, ein altes oder keines', async () => {
  const holen = o => async () => Response.json(o);
  gleich.equal(await seitePruefen('https://x/', { verzeichnis: 'a' }, holen({ verzeichnis: 'a' })), 'gut');
  gleich.equal(await seitePruefen('https://x/', { verzeichnis: 'a' }, holen({ verzeichnis: 'b' })), 'anders');
  gleich.equal(await seitePruefen('https://x/', {}, async () => new Response('', { status: 404 })), 'fehlt');
  gleich.equal(await seitePruefen('https://x/', {}, () => Promise.reject(new Error('weg'))), 'fehlt');
});

test('Server: ein Zertifikat für einen anderen Namen zeigt, welcher es ist', async () => {
  const satz = (code, subjectaltname) =>
    new Leitung({ art: 'ftps', host: '192.0.2.1', port: 21 }, async () => {
      throw Object.assign(new Error('x'), { code, cert: { subjectaltname } });
    })
      .tun('liste', '')
      .catch(e => e.message);
  const anders = 'ERR_TLS_CERT_ALTNAME_INVALID';
  gleich.match(await satz(anders, 'DNS:web1.example.ch'), /lautet auf web1\.example\.ch\. Gehört/);
  gleich.match(await satz(anders, 'DNS:*.example.ch, DNS:example.ch'), /\*\.example\.ch oder example\.ch.*Sterns/);
  gleich.match(await satz(anders, 'DNS:<b>x</b>.ch'), /zu einem anderen Namen/);
  gleich.match(await satz('CERT_HAS_EXPIRED'), /abgelaufen/);
});
