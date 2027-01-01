'use strict';
/* eslint-disable no-template-curly-in-string -- Platzhalter von electron-builder */
/* Einstellungen für electron-builder. Eine Version mit «-dev», zum Beispiel 1.1.0-dev.1, wird zu «Plan118 Dev»: ein eigenes
   Programm mit eigenen Daten, das neben der normalen Version installiert ist und sich nicht selbst aktualisiert. */
const { build, version } = require('../package.json');

const kopie = structuredClone(build);
if (version.includes('-dev')) {
  const name = 'Plan118 Dev';
  Object.assign(kopie, {
    appId: 'ch.plan118.dev',
    productName: name,
    extraMetadata: { name: 'plan118-dev', productName: name, desktopName: 'plan118-dev.desktop' },
    publish: null
  });
  kopie.nsis.artifactName = 'Plan118-Dev-${version}-Windows.${ext}';
  Object.assign(kopie.linux, { artifactName: 'Plan118-Dev-${version}.${ext}', executableName: 'plan118-dev' });
  // Diese Dateien gehören der normalen Version, zwei Pakete dürfen nicht dieselben mitbringen
  delete kopie.linux.desktop;
  delete kopie.deb;
  // Auch die Verweise auf die Build-Nummern nicht: Electron ist in beiden gleich, rpm würde das zweite Paket ablehnen
  kopie.rpm.fpm = ['--rpm-rpmbuild-define=_build_id_links none'];
}
module.exports = kopie;
