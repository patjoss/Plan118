'use strict';
/* Unterschreibt die Pakete eines Releases und trägt die Unterschriften in latest*.yml ein. Dort liest sie das Programm.
     PLAN118_SIGNATUR=<geheimer Schlüssel, PEM> node bau/signieren.js <Ordner> <Version> */
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { OEFFENTLICH, pruefen, pruefsumme, signieren } = require('../desktop/signatur');

async function ordnerSignieren(ordner, version, geheim, oeffentlich = OEFFENTLICH) {
  if (!geheim) throw new Error('Das Secret PLAN118_SIGNATUR fehlt.');
  const schluessel = crypto.createPrivateKey(geheim);
  for (const yml of fs.readdirSync(ordner).filter(n => /^latest.*\.yml$/.test(n))) {
    const pfad = path.join(ordner, yml);
    let text = fs.readFileSync(pfad, 'utf8');
    const eintraege = text.match(/^ {2}- url: .*\n(?: {4}.*\n)*/gm) || [];
    if (!eintraege.length) throw new Error(`In ${yml} steht kein Paket.`);
    for (const e of eintraege) {
      const name = e.match(/^ {2}- url: (.*)\n/)[1].trim(),
        datei = path.join(ordner, name),
        signatur = signieren(schluessel, version, name, await pruefsumme(datei));
      // Passt der geheime Schlüssel nicht zum öffentlichen im Programm, entsteht kein Release
      await pruefen({ datei, version, name, signatur }, oeffentlich);
      text = text.replace(e, () => `${e}    signatur: ${signatur}\n`);
    }
    fs.writeFileSync(pfad, text);
  }
}
module.exports = { ordnerSignieren };
if (require.main === module)
  ordnerSignieren(process.argv[2], process.argv[3], process.env.PLAN118_SIGNATUR).catch(e => {
    console.error(e.message);
    process.exit(1);
  });
