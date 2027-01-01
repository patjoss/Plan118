'use strict';
// Stellt die Oberfläche im Ordner «web» zusammen: ein Programm für die Hülle und eines pro Werkzeug (src/<Name>/main.js).
// Mit «--test» sind die Funktionen der Werkzeuge zusätzlich von aussen erreichbar, damit die Tests sie aufrufen können.
const fs = require('node:fs'),
  path = require('node:path');
const lies = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const web = path.join(__dirname, 'web'),
  schreibe = (f, t) => {
    const d = path.join(web, f);
    fs.mkdirSync(path.dirname(d), { recursive: true });
    fs.writeFileSync(d, t);
  };
const esbuild = require('esbuild');
const { Linter } = require('eslint');
const farben = require('./dunkel');
const anleitung = require('./bau/anleitung');
const modul = f => path.join(__dirname, 'node_modules', f);

fs.rmSync(web, { recursive: true, force: true });
// Der Google-Zugang von Plan118 kommt beim Bauen aus PLAN118_GOOGLE und liegt nie im Repository
if (process.env.PLAN118_GOOGLE) {
  require('./desktop/drive').zugangLesen(process.env.PLAN118_GOOGLE);
  fs.writeFileSync(path.join(__dirname, 'desktop/google-client.json'), process.env.PLAN118_GOOGLE);
}

const FREMD = {
  'maplibre-gl.js': 'maplibre-gl/dist/maplibre-gl.js',
  'maplibre-gl.css': 'maplibre-gl/dist/maplibre-gl.css',
  'jspdf.js': 'jspdf/dist/jspdf.umd.min.js',
  'proj4.js': 'proj4/dist/proj4.js',
  'pdf-lib.js': 'pdf-lib/dist/pdf-lib.min.js',
  'sql-wasm.js': 'sql.js/dist/sql-wasm-browser.js',
  'sql-wasm.wasm': 'sql.js/dist/sql-wasm-browser.wasm',
  'fflate.js': 'fflate/umd/index.js',
  'qrcode.js': 'qrcode-generator/dist/qrcode.js'
};
for (const [n, f] of Object.entries(FREMD))
  schreibe(
    'fremd/' + n,
    /\.wasm$/.test(n)
      ? fs.readFileSync(modul(f))
      : fs.readFileSync(modul(f), 'utf8').replace(/\/\/# sourceMappingURL.*/g, '')
  );
// PDF-Anzeige fürs Online-Paket. Mit der Endung .js, weil manche Webserver .mjs nicht als Programm ausliefern.
const PDFJS = { 'pdf.js': 'legacy/build/pdf.min.mjs', 'pdf.worker.js': 'legacy/build/pdf.worker.min.mjs' };
for (const d of ['standard_fonts', 'wasm'])
  for (const n of fs.readdirSync(modul('pdfjs-dist/' + d))) if (!n.startsWith('quickjs')) PDFJS[n] = d + '/' + n;
for (const [n, f] of Object.entries(PDFJS)) schreibe('fremd/pdf/' + n, fs.readFileSync(modul('pdfjs-dist/' + f)));
schreibe('fremd/pdf/dateien.json', JSON.stringify(Object.keys(PDFJS)));
for (const g of [400, 500, 600, 700])
  schreibe(
    `fremd/barlow-${g}.woff2`,
    fs.readFileSync(modul(`@fontsource/barlow/files/barlow-latin-${g}-normal.woff2`))
  );

// Liberation Sans für die PDF der Einsatzkonzepte, unverändert (SIL Open Font License)
for (const f of ['LiberationSans-Regular.ttf', 'LiberationSans-Bold.ttf'])
  schreibe('fremd/' + f, fs.readFileSync(path.join(__dirname, 'src/schriften', f)));

// Die Lizenztexte der mitgelieferten Bibliotheken gehören zum Programm
const PAKETE = [
  ...new Set([
    ...Object.values(FREMD).map(f => f.split('/')[0]),
    ...['@fontsource/barlow', 'pdfjs-dist', '@mapbox/vector-tile', '@mapbox/point-geometry', 'pbf'],
    ...['ssh2', 'asn1', 'bcrypt-pbkdf', 'safer-buffer', 'tweetnacl', 'basic-ftp'], // desktop/fremd
    // Was electron-builder als node_modules mitgibt
    ...Object.entries(JSON.parse(lies('package-lock.json')).packages)
      .filter(([ort, p]) => ort.startsWith('node_modules/') && !p.dev && !p.optional)
      .map(([ort]) => ort.slice('node_modules/'.length))
  ])
];
// Diese Pakete stehen unter MIT, liefern den Lizenztext aber nicht mit
const OHNE_TEXT = { 'qrcode-generator': '2009 Kazuhiko Arase', 'lazy-val': 'Vladimir Krivosheev' };
const MIT = wer => `Copyright (c) ${wer}

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
`;
schreibe(
  'fremd/LIZENZEN.txt',
  PAKETE.map(p => {
    const d = fs.readdirSync(modul(p)).find(n => /^licen[cs]e/i.test(n)),
      j = JSON.parse(fs.readFileSync(modul(p + '/package.json'), 'utf8'));
    if (!d && !OHNE_TEXT[p]) throw new Error(`Zu ${p} fehlt der Lizenztext.`);
    return (
      `==== ${j.name} ${j.version} (${j.license || 'siehe Text'}) ====\n` +
      (d ? fs.readFileSync(modul(p + '/' + d), 'utf8') : MIT(OHNE_TEXT[p]))
    );
  }).join('\n\n') +
    '\n\n==== Liberation Sans ====\n' +
    lies('src/schriften/LIZENZ.txt')
);
// Zweites Exemplar für den Programmordner (extraFiles): Was dort steht, lässt electron-builder im Programm selbst weg
fs.copyFileSync(path.join(web, 'fremd/LIZENZEN.txt'), path.join(__dirname, 'bau/LIZENZEN.txt'));

// Unveränderte Dateien und Stile. Aus jedem Stylesheet entsteht eines für hell und dunkel (dunkel.js).
const WERKZEUGE = ['einsatzplan', 'feuerwehrplan', 'einsatzkonzept', 'waldkarten', 'einsatzinfo', 'hochwasser'];
const kopie = (von, nach) => schreibe(nach, fs.readFileSync(path.join(__dirname, 'src', von)));
const stil = (von, nach, { davor = '', danach = '' } = {}) =>
  schreibe(
    nach,
    farben(
      lies('src/gemeinsam/meldung.css') +
        davor +
        lies('src/' + von) +
        lies('src/gemeinsam/bedienung.css') +
        lies('src/gemeinsam/kopf.css') +
        danach
    )
  );
for (const f of ['index.html', 'plan118.svg']) kopie('huelle/' + f, f);
// Bild am Mauszeiger, wenn jemand Dateien in ein anderes Programm zieht
schreibe('ziehen.png', fs.readFileSync(path.join(__dirname, 'bau/ziehen.png')));
schreibe('icon.png', fs.readFileSync(path.join(__dirname, 'bau/icon.png')));
schreibe('logo.svg', fs.readFileSync(path.join(__dirname, 'bau/logo.svg')));
stil('huelle/huelle.css', 'huelle.css');
const { gruppen, bilder } = anleitung.lesen();
schreibe('anleitung/inhalt.json', JSON.stringify(gruppen));
for (const b of bilder) schreibe('anleitung/bilder/' + path.basename(b), fs.readFileSync(b));
kopie('gemeinsam/papier.css', 'gemeinsam/papier.css');
kopie('gemeinsam/lader.svg', 'gemeinsam/lader.svg');
const GRUNDLAGE = {
  waldkarten: ['grundlage'],
  einsatzinfo: ['grundlage', 'werkzeug'],
  hochwasser: ['grundlage', 'werkzeug']
};
for (const w of WERKZEUGE) {
  kopie(w + '/index.html', w + '/index.html');
  stil(w + '/style.css', w + '/style.css', {
    davor: (GRUNDLAGE[w] || []).map(n => lies(`src/gemeinsam/${n}.css`)).join(''),
    danach: lies('src/gemeinsam/liste.css') + lies('src/gemeinsam/import.css') + lies('src/teile/ortsmarke.css')
  });
}
fs.cpSync(path.join(__dirname, 'src/hochwasser/zeichen'), path.join(web, 'hochwasser/zeichen'), { recursive: true });

// Die gemeinsamen Teile holen sich über «#werkzeug», was sie vom jeweiligen Werkzeug brauchen
const werkzeugTeile = name => ({
  name: 'werkzeug',
  setup: b =>
    b.onResolve({ filter: /^#werkzeug$/ }, () => ({ path: path.join(__dirname, `src/${name}/fuer-teile.js`) }))
});
// import text from './datei?text' liefert den Inhalt einer Datei
const alsText = {
  name: 'text',
  setup(b) {
    b.onResolve({ filter: /\?text$/ }, a => ({
      path: path.join(a.resolveDir, a.path.replace(/\?text$/, '')),
      namespace: 'text'
    }));
    b.onLoad({ filter: /.*/, namespace: 'text' }, a => ({ contents: fs.readFileSync(a.path, 'utf8'), loader: 'text' }));
  }
};
const TEST = process.argv.includes('--test'),
  EINSTELLUNG = {
    bundle: true,
    format: 'iife',
    target: 'chrome140',
    charset: 'utf8',
    legalComments: 'none',
    define: { TESTBAU: String(TEST) },
    logLevel: 'warning'
  };
/* Für die Tests: alles, was ein Modul weitergibt, steht als globaler Name bereit. Nur Module, die das Werkzeug auch im
   fertigen Programm lädt. Sonst fällt nicht auf, wenn ihm dort eines fehlt. */
async function mitTestzugang(name) {
  const ordner = path.join(__dirname, 'src', name),
    { metafile } = await esbuild.build({
      ...EINSTELLUNG,
      entryPoints: [path.join(ordner, 'main.js')],
      plugins: [werkzeugTeile(name), alsText],
      absWorkingDir: __dirname,
      metafile: true,
      write: false
    }),
    module = Object.keys(metafile.inputs)
      // «Hochwasser» braucht nur wenige gemeinsame Teile und prüft sie nicht einzeln
      .filter(f => f.startsWith(`src/${name}/`) || (name !== 'hochwasser' && f.startsWith('src/teile/')))
      .filter(f => f.endsWith('.js') && !/(main|arbeiter)\.js$/.test(f))
      .sort()
      .map(f => path.relative(ordner, path.join(__dirname, f)).replaceAll('\\', '/'))
      .map(f => (f.startsWith('.') ? f : './' + f));
  return `import './main.js';
${module.map((f, i) => `import * as m${i} from '${f}';`).join('\n')}
for (const m of [${module.map((_, i) => 'm' + i).join()}])
  for (const n of Object.keys(m))
    if (n === 'zustand' || n === 'geteilt')
      for (const k of Object.keys(m[n]))
        Object.defineProperty(globalThis, k, { configurable: true, get: () => m[n][k], set: w => (m[n][k] = w) });
    else Object.defineProperty(globalThis, n, { configurable: true, get: () => m[n] });`;
}
function programm(quelle, ziel, { werkzeug, text, name } = {}) {
  return esbuild.build({
    ...EINSTELLUNG,
    ...(text
      ? { stdin: { contents: text, resolveDir: path.join(__dirname, 'src', werkzeug), sourcefile: 'testzugang.js' } }
      : { entryPoints: [path.join(__dirname, 'src', quelle)] }),
    outfile: path.join(web, ziel),
    globalName: name,
    plugins: [werkzeugTeile(werkzeug), alsText]
  });
}

/* Importieren sich Module gegenseitig, kann ein Wert beim Laden noch fehlen. Gebündelt gibt das keinen Fehler, sondern still
   «undefined». Darum bricht der Bau ab, wenn ein Programm Werte liest, die erst weiter unten zugewiesen werden. */
function reihenfolgePruefen(ziel) {
  const funde = new Linter().verify(
    fs.readFileSync(path.join(web, ziel), 'utf8'),
    {
      languageOptions: { ecmaVersion: 2025, sourceType: 'script' },
      rules: { 'no-use-before-define': ['error', { functions: false, classes: true, variables: false }] }
    },
    { allowInlineConfig: false }
  );
  if (funde.length) throw new Error(`${ziel}: beim Laden fehlt noch ein Wert\n` + funde.map(f => f.message).join('\n'));
}

// SFTP und FTPS für den Hauptprozess, je in einer Datei. Die beschleunigten Teile von ssh2 sind freiwillig und bleiben weg.
const verbindung = (paket, ziel) =>
  esbuild.build({
    entryPoints: [modul(paket)],
    outfile: path.join(__dirname, 'desktop/fremd', ziel),
    bundle: true,
    platform: 'node',
    target: 'node22',
    external: ['*.node', 'cpu-features'],
    legalComments: 'none',
    logLevel: 'error'
  });

Promise.all([
  verbindung('ssh2', 'ssh2.js'),
  verbindung('basic-ftp', 'ftp.js'),
  programm('gemeinsam/modus.js', 'modus.js'),
  programm('huelle/main.js', 'app.js'),
  // «AV farbig» für die Karte im Online-Paket
  programm('teile/avonline.js', 'fremd/avfarbig.js', { name: 'AvFarbig' }),
  // Standort und BORS-Feld in den Waldbrandkarten des Online-Pakets
  programm('teile/planquadrat.js', 'fremd/planquadrat.js', { name: 'Planquadrat' }),
  // Lädt für «Hochwasser» die Karte einer Gemeinde, ohne die Oberfläche aufzuhalten
  programm('hochwasser/arbeiter.js', 'hochwasser/arbeiter.js'),
  ...WERKZEUGE.map(async w =>
    programm(w + '/main.js', w + '/app.js', { werkzeug: w, text: TEST ? await mitTestzugang(w) : null })
  )
])
  .then(() => ['app.js', ...WERKZEUGE.map(w => w + '/app.js')].forEach(reihenfolgePruefen))
  .then(
    () => console.log('Oberfläche zusammengestellt: ' + path.relative(process.cwd(), web)),
    e => {
      console.error(e.message);
      process.exit(1);
    }
  );
