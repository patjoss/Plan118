'use strict';
/* Plan118 bis 0.10.5 nimmt aus einem privaten Repository das erste Paket in latest-linux.yml, auch wenn es nicht passt.
   Steht die .rpm vorne, klappt das Update auf Fedora trotzdem. Neuere Versionen suchen ihr Paket selbst aus.
     node bau/rpm-zuerst.js <latest-linux.yml> */
const fs = require('node:fs');
function rpmZuerst(text) {
  const eintraege = text.match(/^ {2}- url: .*\n(?: {4}.*\n)*/gm) || [],
    rpm = eintraege.find(e => /^ {2}- url: .*\.rpm\n/.test(e));
  if (!rpm) throw new Error('In latest-linux.yml fehlt die .rpm.');
  return text.replace(eintraege.join(''), () => [rpm, ...eintraege.filter(e => e !== rpm)].join(''));
}
module.exports = { rpmZuerst };
if (require.main === module) fs.writeFileSync(process.argv[2], rpmZuerst(fs.readFileSync(process.argv[2], 'utf8')));
