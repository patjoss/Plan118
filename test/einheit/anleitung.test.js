'use strict';
// Die Anleitung passt zum Programm: Themen, Verknüpfungen, Bilder und die Namen der Knöpfe
const { test } = require('node:test'),
  gleich = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  { lesen, ORDNER } = require('../../bau/anleitung');
const { gruppen, bilder } = lesen(),
  themen = gruppen.flatMap(g => g.themen),
  namen = new Set(themen.map(t => t.k)),
  dateien = (d, art) =>
    fs
      .readdirSync(d, { recursive: true })
      .filter(f => art.test(f))
      .map(f => fs.readFileSync(path.join(d, f), 'utf8'))
      .join('\n');
const quelle = dateien(path.join(__dirname, '../../src'), /\.(js|html)$/);

test('Jede Datei steht im Inhaltsverzeichnis, mit demselben Titel', () => {
  const da = fs.readdirSync(ORDNER).filter(f => f.endsWith('.md') && f !== 'README.md');
  gleich.deepEqual(da.map(f => f.slice(0, -3)).sort(), [...namen].sort());
  const verzeichnis = fs.readFileSync(path.join(ORDNER, 'README.md'), 'utf8');
  for (const t of themen) gleich.ok(verzeichnis.includes(`[${t.titel}](${t.k}.md)`), t.titel);
});
test('Verknüpfungen führen zu einem Thema', () => {
  for (const t of themen)
    for (const [, z] of t.html.matchAll(/data-thema="([^"]+)"/g)) gleich.ok(namen.has(z), `${t.k} → ${z}`);
});
test('Jedes Bild wird gebraucht', () => {
  const da = fs.readdirSync(path.join(ORDNER, 'bilder')).map(f => path.join(ORDNER, 'bilder', f));
  gleich.deepEqual(
    da.filter(f => !bilder.includes(f)),
    []
  );
});
test('Jede Seite und jedes Fenster hat ein Thema, das es gibt', () => {
  const hilfe = fs.readFileSync(path.join(__dirname, '../../src/huelle/hilfe.js'), 'utf8'),
    block = hilfe.slice(hilfe.indexOf('export const THEMEN'), hilfe.indexOf('const MIT_KNOPF')),
    ziele = [...block.matchAll(/: '([a-z-]+)'/g)].map(m => m[1]);
  gleich.ok(ziele.length > 30);
  for (const z of ziele) gleich.ok(namen.has(z), z);
  const einst = fs.readFileSync(path.join(__dirname, '../../src/huelle/einstellungen.js'), 'utf8');
  for (const [, k] of einst.matchAll(/^ {8}([a-z]+): \{\n {10}titel:/gm)) gleich.match(block, new RegExp(`\\b${k}: '`));
});
test('Was in «…» steht, heisst im Programm auch so', () => {
  // Beispiele und Texte von Windows
  const andere = ['Schulhaus Muster', 'Weitere Informationen', 'Trotzdem ausführen'];
  for (const t of themen) {
    const roh = fs.readFileSync(path.join(ORDNER, t.k + '.md'), 'utf8');
    for (const [, wort] of roh.matchAll(/«([^»]+)»/g))
      gleich.ok(andere.includes(wort) || quelle.includes(wort), `${t.k}: «${wort}»`);
  }
});
