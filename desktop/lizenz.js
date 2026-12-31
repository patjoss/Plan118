'use strict';
/* Liest einen Lizenzschlüssel und prüft, ob er wirklich von uns stammt. Das geht ohne Internet: Im Schlüssel stehen Nummer,
   Name der Feuerwehr und Ablauf, unterschrieben mit einem geheimen Schlüssel. Den hat nur der Herausgeber,
   hier steht der öffentliche. Es ist ein anderer als für die Updates (signatur.js). */
const crypto = require('node:crypto');

// Der geheime Teil liegt nur beim Herausgeber. Leer: Es gilt kein Schlüssel.
const OEFFENTLICH = 'MCowBQYDK2VwAyEAlsqKi1ypc/CoMuru00TznmG/zsYiJeMPMJ3/IuQLFm4=';

const AUFBAU = /^P118-([\w-]+)\.([\w-]+)$/;

function lesen(text, oeffentlich = OEFFENTLICH) {
  if (!oeffentlich) throw new Error('Diese Version von Plan118 nimmt noch keine Lizenzschlüssel an.');
  // Mailprogramme brechen lange Zeilen um
  const [, inhalt, unterschrift] =
    String(text ?? '')
      .replace(/\s+/g, '')
      .match(AUFBAU) || [];
  if (!inhalt) throw new Error('Das ist kein vollständiger Lizenzschlüssel. Er beginnt mit «P118-».');
  const roh = Buffer.from(inhalt, 'base64url'),
    schluessel = crypto.createPublicKey({ key: Buffer.from(oeffentlich, 'base64'), format: 'der', type: 'spki' });
  if (!crypto.verify(null, roh, schluessel, Buffer.from(unterschrift, 'base64url')))
    throw new Error('Dieser Lizenzschlüssel ist nicht gültig. Bitte den ganzen Schlüssel aus der Mail kopieren.');
  const { nr, name, bis } = JSON.parse(roh.toString('utf8'));
  return { nr, name, bis };
}
module.exports = { lesen };
