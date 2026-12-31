'use strict';
/* Macht aus docs/anleitung/*.md die Anleitung im Programm. README.md dort ist das Inhaltsverzeichnis: Es bestimmt, welche
   Themen es gibt und in welcher Reihenfolge. Dieselben Dateien lassen sich auf GitHub lesen. */
const fs = require('node:fs'),
  path = require('node:path'),
  { Marked } = require('marked');
const ORDNER = path.join(__dirname, '../docs/anleitung');
const sicher = t => String(t).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);

// Bilder liegen neben der Anleitung oder, wenn das README sie auch zeigt, in docs/bilder
const bilder = new Map();
function bild(href) {
  const datei = path.join(ORDNER, href),
    name = path.basename(datei);
  if (!fs.existsSync(datei)) throw new Error(`Anleitung: Das Bild ${href} fehlt`);
  if ((bilder.get(name) || datei) !== datei) throw new Error(`Anleitung: Zwei Bilder heissen ${name}`);
  bilder.set(name, datei);
  return datei;
}
const marked = new Marked({
  renderer: {
    // Eine Verknüpfung auf eine andere Datei der Anleitung öffnet dort das Thema
    link({ href, tokens }) {
      const text = this.parser.parseInline(tokens),
        thema = href.match(/^([a-z-]+)\.md$/)?.[1];
      return thema
        ? `<a href="#${thema}" data-thema="${thema}">${text}</a>`
        : `<a href="${sicher(href)}" target="_blank" rel="noreferrer">${text}</a>`;
    },
    image: ({ href, text }) =>
      `<img src="anleitung/bilder/${path.basename(bild(href))}" alt="${sicher(text)}" loading="lazy">`,
    blockquote({ tokens }) {
      return `<div class="tipp">${this.parser.parse(tokens)}</div>`;
    },
    html: () => '' // Kommentare für GitHub
  }
});

exports.ORDNER = ORDNER;
// Windows kann beim Auschecken andere Zeilenenden setzen
const text = datei => fs.readFileSync(path.join(ORDNER, datei), 'utf8').replaceAll('\r\n', '\n');
exports.lesen = () => {
  const gruppen = [];
  for (const z of text('README.md').split('\n')) {
    const gruppe = z.match(/^## (.+)/),
      thema = z.match(/^- \[(.+)\]\(([a-z-]+)\.md\)/);
    if (gruppe) gruppen.push({ name: gruppe[1], themen: [] });
    if (!thema) continue;
    const roh = text(thema[2] + '.md'),
      [, titel, inhalt] = roh.match(/^# (.+)\n([\s\S]*)$/);
    gruppen.at(-1).themen.push({ k: thema[2], titel, html: marked.parse(inhalt) });
  }
  return { gruppen, bilder: [...bilder.values()] };
};
