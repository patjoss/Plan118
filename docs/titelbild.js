'use strict';
/* Titelbild und PDF-Übersicht fürs README aus den Bildern von docs/bilder.js:
   node docs/titelbild.js <Ordner mit den Bildern>  (braucht pdftoppm und Playwright mit Chromium) */
const { execFileSync } = require('node:child_process'),
  fs = require('node:fs'),
  path = require('node:path'),
  { pathToFileURL } = require('node:url'),
  { chromium } = require('playwright-core');

const ordner = path.resolve(process.argv[2]);
const url = p => pathToFileURL(path.resolve(p)).href;
const seite = name => {
  const ziel = path.join(ordner, name.replace(/\.pdf$/, ''));
  execFileSync('pdftoppm', ['-r', '170', '-l', '1', '-singlefile', '-png', path.join(ordner, name), ziel]);
  return url(`${ziel}.png`);
};
const finde = anfang => seite(fs.readdirSync(ordner).find(n => n.startsWith(anfang) && n.endsWith('.pdf')));
const plan = finde('EP_');
const schrift = d =>
  `@font-face{font-family:Barlow;font-weight:${d};src:url(${url(`node_modules/@fontsource/barlow/files/barlow-latin-${d}-normal.woff2`)})}`;
const logo = fs
  .readFileSync('bau/logo.svg', 'utf8')
  .replaceAll('#D3122E', '#fff')
  .replace('#9E0B20', '#f3bcc4')
  .replace('fill="#fff"/></svg>', 'fill="#c8102e"/></svg>');

const titel = `<style>${schrift(400)}${schrift(600)}${schrift(700)}
  body{margin:0;width:960px;height:480px;position:relative;overflow:hidden;background:#e4e7ec;font-family:Barlow;color:#fff}
  .rot{position:absolute;inset:0 auto 0 0;width:352px;background:#c8102e}
  .text{position:absolute;left:48px;top:84px}
  .text svg{width:92px;display:block;margin-left:-10px}
  h1{font-size:72px;line-height:1;margin:22px 0 14px;font-weight:700;letter-spacing:-1.5px}
  p{margin:0;font-size:23px;line-height:1.3}
  .klein{margin-top:26px;font-size:15px;font-weight:600}
  .fenster{position:absolute;left:398px;top:46px;width:640px;border-radius:9px;box-shadow:0 14px 40px #10182840}
  .blatt{position:absolute;left:722px;top:150px;width:216px;border-radius:3px;box-shadow:0 10px 34px #10182866}
</style><div class="rot"></div>
<div class="text">${logo}<h1>Plan118</h1><p>Einsatzplanung für<br>Schweizer Feuerwehren</p><p class="klein">Windows und Linux · Open Source</p></div>
<img class="fenster" src="${url(path.join(ordner, 'einsatzplan.png'))}"><img class="blatt" src="${plan}">`;

const pdf = `<style>body{margin:0;width:960px;height:908px;background:#e4e7ec;display:grid;grid-template:repeat(2,428px)/303px 1fr;gap:16px;padding:18px;box-sizing:border-box}
  img{width:100%;height:100%;object-fit:contain;background:#fff;border-radius:3px;box-shadow:0 3px 12px #1018281f}</style>
${[plan, finde('FP_'), finde('EK-'), finde('Waldbrandkarte_')].map(b => `<img src="${b}">`).join('')}`;

(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM });
  for (const [name, html, breite, hoehe] of [
    ['titel', titel, 960, 480],
    ['pdf', pdf, 960, 908]
  ]) {
    const s = await b.newPage({ viewport: { width: breite, height: hoehe }, deviceScaleFactor: 2 });
    const datei = path.join(ordner, `${name}.html`);
    fs.writeFileSync(datei, `<!doctype html><meta charset="utf-8">${html}`);
    await s.goto(url(datei), { waitUntil: 'networkidle' });
    await s.evaluate(() => document.fonts.ready);
    await s.screenshot({ path: path.join(ordner, `${name}.png`) });
  }
  await b.close();
})();
