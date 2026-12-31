'use strict';
/* Prüft, ob ein Update wirklich von uns stammt. GitHub signiert beim Veröffentlichen jedes Paket (bau/signieren.js).
   Der geheime Schlüssel liegt nur in den Secrets des Repositorys, hier steht der öffentliche. Unterschrieben sind
   Version, Dateiname und Prüfsumme: Ein älteres Paket lässt sich darum nicht als neues ausgeben. */
const crypto = require('node:crypto');
const fs = require('node:fs');

const OEFFENTLICH = `-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEAGGnRBFeXjyrkfnjEJEhA+ePxNqL2Qqit/dcP7T7Kn24=
-----END PUBLIC KEY-----
`;

const inhalt = (version, name, sha512) => Buffer.from(['Plan118', version, name, sha512].join('\n'));

async function pruefsumme(datei) {
  const h = crypto.createHash('sha512');
  for await (const teil of fs.createReadStream(datei)) h.update(teil);
  return h.digest('base64');
}
const signieren = (geheim, version, name, sha512) =>
  crypto.sign(null, inhalt(version, name, sha512), geheim).toString('base64');

// Wirft, wenn die Unterschrift fehlt oder nicht zu Version, Name und Inhalt der geladenen Datei passt
async function pruefen({ datei, version, name, signatur }, oeffentlich = OEFFENTLICH) {
  const gut =
    typeof signatur === 'string' &&
    crypto.verify(null, inhalt(version, name, await pruefsumme(datei)), oeffentlich, Buffer.from(signatur, 'base64'));
  if (!gut) throw new Error('Das Update ist nicht von Plan118 unterschrieben und wurde nicht installiert.');
}
module.exports = { OEFFENTLICH, pruefen, pruefsumme, signieren };
