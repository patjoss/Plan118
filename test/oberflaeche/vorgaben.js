'use strict';
// Die IT gibt den Speicherort vor: Der erste Benutzer richtet ihn ein, alle weiteren nennen nur ihren Namen.
const gleich = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  h = require('./start');
module.exports = async schritt => {
  const netz = path.dirname(h.ordner('netz')),
    ort = path.join(netz, 'Feuerwehr', 'Plan118'),
    datei = path.join(netz, 'vorgaben.json'),
    vorgeben = o => fs.writeFileSync(datei, JSON.stringify({ Updates: 'aus', ...o })),
    bereit = s => s.getByRole('heading', { name: 'Zuletzt bearbeitet' }).waitFor(),
    daten = h.ordner('daten');
  vorgeben({ Speicherort: ort });
  await schritt('Netzlaufwerk fehlt: verständliche Meldung, und nichts entsteht am falschen Ort', async () => {
    const a = await h.start({ daten, vorgaben: datei });
    try {
      await a.s.getByRole('heading', { name: 'Der Speicherort ist nicht erreichbar' }).waitFor();
      await a.s.getByText(ort).waitFor();
      gleich.ok(!fs.existsSync(path.dirname(ort)));
      await h.bild(a.s, 'vorgaben-fehlt');
      fs.mkdirSync(path.dirname(ort));
      await a.s.getByRole('button', { name: 'Nochmals versuchen' }).click();
      await a.s.getByText('Dort ist Plan118 noch nicht eingerichtet.').waitFor();
      await h.bild(a.s, 'vorgaben-erster');
    } finally {
      await a.app.close();
    }
  });
  await schritt('erster Benutzer: Organisation und Ortschaft, die Ordner entstehen im vorgegebenen', async () => {
    const a = await h.start({ daten, vorgaben: datei });
    try {
      await a.s.getByLabel('Name').first().fill('Feuerwehr Musterwil');
      await a.s.getByRole('button', { name: 'Weiter' }).click();
      await a.s.getByLabel('Ortschaft 1', { exact: true }).fill('8953 Dietikon');
      await a.s.getByRole('button', { name: 'Fertigstellen' }).click();
      await a.s.getByLabel('Dein Name').fill('Anna');
      await a.s.getByRole('button', { name: 'Plan118 öffnen' }).click();
      await bereit(a.s);
      gleich.deepEqual(fs.readdirSync(ort).sort(), ['Arbeitsordner', 'Veröffentlicht']);
      await h.einstellung(a.s, 'Speicherort');
      await a.s.getByText('Eure IT gibt den Speicherort vor.').waitFor();
      gleich.equal(await a.s.getByRole('button', { name: 'Wechseln' }).count(), 0);
      await h.bild(a.s, 'vorgaben-einstellung');
      await h.einstellung(a.s, 'Version und Update');
      await a.s.getByText('Neue Versionen verteilt eure IT.').waitFor();
      gleich.equal(await a.s.getByRole('button', { name: 'Nach Updates suchen' }).count(), 0);
    } finally {
      await a.app.close();
    }
  });
  await schritt('zweiter Benutzer: nur der Name, alles andere ist da', async () => {
    const a = await h.start({ vorgaben: datei });
    try {
      await a.s.getByLabel('Dein Name').fill('Beat');
      await a.s.getByRole('button', { name: 'Plan118 öffnen' }).click();
      await bereit(a.s);
      await a.s.locator('nav .org', { hasText: 'Feuerwehr Musterwil' }).waitFor();
    } finally {
      await a.app.close();
    }
  });
  await schritt('neuere Version im Einsatz: zuerst nur ein Hinweis, bei anderen Daten eine Sperre', async () => {
    const einst = path.join(ort, 'Arbeitsordner', 'einstellungen.json'),
      lies = () => JSON.parse(fs.readFileSync(einst, 'utf8')),
      eigene = require('../../package.json').version;
    gleich.deepEqual(lies().datenstand, { nr: 1, version: eigene });
    const setze = d => fs.writeFileSync(einst, JSON.stringify({ ...lies(), datenstand: d })),
      balken = a => a.s.locator('#n-veraltet');
    setze({ nr: 1, version: '99.1.0' });
    let a = await h.start({ daten, vorgaben: datei });
    try {
      await bereit(a.s);
      await balken(a).getByText('Andere arbeiten schon mit 99.1.0').waitFor();
      await h.bild(a.s, 'vorgaben-aelter');
      await h.neuerPlan(a, 'Werkhof');
      await h.gespeichert(a.t);
      gleich.deepEqual(lies().datenstand, { nr: 1, version: '99.1.0' });
    } finally {
      await a.app.close();
    }
    setze({ nr: 2, version: '99.2.0' });
    a = await h.start({ daten, vorgaben: datei });
    try {
      await bereit(a.s);
      await balken(a).getByText('speichern erst wieder ab Version 99.2.0').waitFor();
      const plaene = path.join(ort, 'Arbeitsordner', 'daten'),
        stand = () => fs.readdirSync(plaene).map(n => fs.readFileSync(path.join(plaene, n), 'utf8')),
        vorher = stand();
      await a.s.locator('#nav').getByRole('button', { name: 'Einsatzpläne' }).click();
      await a.t.getByText('Werkhof').first().click();
      await a.t.locator('[name=nutzung]').fill('Lager');
      await a.t
        .getByText(/Dein Plan118 ist zu alt/)
        .first()
        .waitFor();
      await h.bild(a.s, 'vorgaben-gesperrt');
      gleich.deepEqual(stand(), vorher);
    } finally {
      await a.app.close();
    }
    setze({ nr: 1, version: eigene });
  });
  await schritt('die IT zieht um und nennt beide Ordner einzeln: Plan118 folgt ohne Rückfrage', async () => {
    const neu = path.join(netz, 'Umzug');
    fs.cpSync(ort, neu, { recursive: true });
    vorgeben({
      Arbeitsordner: path.join(neu, 'Arbeitsordner'),
      Veroeffentlichungsordner: path.join(neu, 'Veröffentlicht')
    });
    const a = await h.start({ daten, vorgaben: datei });
    try {
      await bereit(a.s);
      await h.einstellung(a.s, 'Speicherort');
      await a.s.getByText(path.join(neu, 'Arbeitsordner')).waitFor();
      await a.s.getByText(path.join(neu, 'Veröffentlicht')).waitFor();
    } finally {
      await a.app.close();
    }
  });
};
