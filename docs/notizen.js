'use strict';
// Gibt den Abschnitt der aktuellen Version aus CHANGELOG.md aus. Er steht im Release und im Programm unter «Version und Update».
const fs = require('node:fs'),
  path = require('node:path');
const { version } = require('../package.json');
const abschnitt = fs
  .readFileSync(path.join(__dirname, '../CHANGELOG.md'), 'utf8')
  .split(/^## /m)
  .find(a => a.startsWith(version + '\n'));
if (!abschnitt) throw new Error(`In CHANGELOG.md fehlt der Abschnitt «## ${version}».`);
console.log(abschnitt.slice(version.length).trim());
