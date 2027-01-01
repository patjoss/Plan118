/* Schreibt eine Excel-Datei: pro Gruppe ein Blatt mit farbigem Kopf, Logo, fixierten Titeln und Filterknöpfen. */
import { hinweis } from './lizenz.js';

const M = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main',
  R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
  P = 'http://schemas.openxmlformats.org/package/2006/',
  A = 'http://schemas.openxmlformats.org/drawingml/2006/',
  K = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n',
  CT = 'application/vnd.openxmlformats-officedocument.';
const x = t =>
  String(t)
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
    .replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const sp = i => String.fromCharCode(65 + i);
const rel = (id, art, ziel) => `<Relationship Id="${id}" Type="${R}/${art}" Target="${ziel}"/>`,
  rels = t => `${K}<Relationships xmlns="${P}relationships">${t}</Relationships>`;

// Blattnamen: höchstens 31 Zeichen, ohne Sonderzeichen, jeder nur einmal
function blattnamen(gruppen) {
  const namen = new Set();
  return gruppen.map(({ name }) => {
    const s =
      name
        .replace(/[\\/?*[\]:]/g, '-')
        .replace(/^'+|'+$/g, '')
        .slice(0, 28) || 'Blatt';
    let n = s,
      i = 2;
    while (namen.has(n.toLowerCase())) n = `${s} ${i++}`;
    namen.add(n.toLowerCase());
    return n;
  });
}

/* Die Formate der Zellen, in dieser Reihenfolge: Schrift, Füllung, Rand, Ausrichtung */
const FORMATE = {
  leer: [0, 0, 0, 'left'],
  titel: [2, 2, 0, 'left'],
  unter: [3, 2, 0, 'left'],
  kopf: [1, 3, 0, 'left'],
  text: [0, 0, 1, 'left'],
  mitte: [0, 0, 1, 'center'],
  nr: [4, 0, 1, 'left'],
  gruen: [5, 4, 1, 'center'],
  gelb: [6, 5, 1, 'center'],
  rot: [7, 6, 1, 'center'],
  grau: [8, 7, 1, 'center']
};
const stil = Object.fromEntries(Object.keys(FORMATE).map((k, i) => [k, i]));
function formate(farbe, auf) {
  const schrift = (g, c, fett) =>
      `<font>${fett ? '<b/>' : ''}<sz val="${g}"/><color rgb="FF${c}"/><name val="Calibri"/><family val="2"/></font>`,
    voll = c =>
      `<fill><patternFill patternType="solid"><fgColor rgb="FF${c}"/><bgColor indexed="64"/></patternFill></fill>`,
    schriften = [
      schrift(11, '16181D'),
      schrift(11, 'FFFFFF', 1),
      schrift(18, auf, 1),
      schrift(11, auf),
      schrift(11, '16181D', 1),
      schrift(11, '166534', 1),
      schrift(11, '854D0E', 1),
      schrift(11, 'B91C1C', 1),
      schrift(11, '4B5159', 1)
    ],
    flaechen = [
      '<fill><patternFill patternType="none"/></fill>',
      '<fill><patternFill patternType="gray125"/></fill>',
      ...[farbe, '2A2F37', 'DCFCE7', 'FEF3C7', 'FEE2E2', 'E8EAED'].map(voll)
    ];
  return `${K}<styleSheet xmlns="${M}"><fonts count="${schriften.length}">${schriften.join('')}</fonts><fills count="${flaechen.length}">${flaechen.join('')}</fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/><bottom style="thin"><color rgb="FFD9DCE1"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${Object.keys(FORMATE).length}">${Object.entries(
    FORMATE
  )
    .map(
      ([k, [s, f, r, h]]) =>
        `<xf numFmtId="0" fontId="${s}" fillId="${f}" borderId="${r}" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="${h}" vertical="${k === 'titel' ? 'bottom' : k === 'unter' ? 'top' : 'center'}"${k === 'titel' || k === 'unter' ? '' : ' wrapText="1"'}/></xf>`
    )
    .join(
      ''
    )}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
}

const KOPF = 3; // Zeile mit den Spaltentiteln
function zelle(w, s, z, st) {
  const wo = `<c r="${sp(s)}${z}" s="${stil[st]}"`;
  if (w === '' || w == null) return wo + '/>';
  if (typeof w === 'number') return `${wo}><v>${w}</v></c>`;
  return `${wo} t="inlineStr"><is><t xml:space="preserve">${x(w)}</t></is></c>`;
}
function blatt({ titel, org, stand, spalten }, gruppe, name, i) {
  const ende = sp(spalten.length - 1),
    // Der Titel steht rechts vom Logo
    oben = (t, st, z) => spalten.map((_, s) => zelle(s === 1 ? t : '', s, z, st)).join(''),
    werte = gruppe.zeilen
      .map(
        (r, n) =>
          `<row r="${n + KOPF + 1}">${r
            .map((w, s) => zelle(w?.t ?? w, s, n + KOPF + 1, w?.farbe || spalten[s].art || 'text'))
            .join('')}</row>`
      )
      .join('');
  return `${K}<worksheet xmlns="${M}" xmlns:r="${R}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="A1:${ende}${gruppe.zeilen.length + KOPF}"/><sheetViews><sheetView showGridLines="0" workbookViewId="0"${i ? '' : ' tabSelected="1"'}><pane ySplit="${KOPF}" topLeftCell="A${KOPF + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="20"/><cols>${spalten
    .map(({ breite }, s) => `<col min="${s + 1}" max="${s + 1}" width="${breite}" customWidth="1"/>`)
    .join(
      ''
    )}</cols><sheetData><row r="1" ht="30" customHeight="1">${oben(`${titel}, ${gruppe.name}`, 'titel', 1)}</row><row r="2" ht="24" customHeight="1">${oben(`${org}   ·   Stand ${stand}`, 'unter', 2)}</row><row r="${KOPF}" ht="26" customHeight="1">${spalten.map((c, s) => zelle(c.name, s, KOPF, 'kopf')).join('')}</row>${werte}</sheetData><pageMargins left="0.4" right="0.4" top="0.4" bottom="0.6" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToHeight="0"/><headerFooter><oddFooter>&amp;L${x(name.replaceAll('&', '&&'))}&amp;C${hinweis()}&amp;RSeite &amp;P von &amp;N</oddFooter></headerFooter><drawing r:id="rId2"/><tableParts count="1"><tablePart r:id="rId1"/></tableParts></worksheet>`;
}
function tabelle(spalten, n, zeilen) {
  const ref = `A${KOPF}:${sp(spalten.length - 1)}${zeilen + KOPF}`;
  return `${K}<table xmlns="${M}" id="${n}" name="Uebersicht${n}" displayName="Uebersicht${n}" ref="${ref}" totalsRowShown="0"><autoFilter ref="${ref}"/><tableColumns count="${spalten.length}">${spalten.map((c, s) => `<tableColumn id="${s + 1}" name="${x(c.name)}"/>`).join('')}</tableColumns></table>`;
}
// Das Logo steht in den ersten zwei Zeilen links. Masse in EMU, 9525 pro Pixel.
function logoBild({ w, h }) {
  const f = Math.min(100 / w, 58 / h);
  return `${K}<xdr:wsDr xmlns:xdr="${A}spreadsheetDrawing" xmlns:a="${A}main"><xdr:oneCellAnchor><xdr:from><xdr:col>0</xdr:col><xdr:colOff>95250</xdr:colOff><xdr:row>0</xdr:row><xdr:rowOff>66675</xdr:rowOff></xdr:from><xdr:ext cx="${Math.round(w * f * 9525)}" cy="${Math.round(h * f * 9525)}"/><xdr:pic><xdr:nvPicPr><xdr:cNvPr id="1" name="Logo"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr><xdr:blipFill><a:blip xmlns:r="${R}" r:embed="rId1"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill><xdr:spPr><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor></xdr:wsDr>`;
}

/* liste: { titel, org, stand, farbe: 'C8102E', auf: 'FFFFFF', logo: { png: Uint8Array, w, h },
   spalten: [{ name, breite, art }], gruppen: [{ name, zeilen: [[Text, Zahl oder { t, farbe }]] }] } */
export function xlsx(liste) {
  const { gruppen, spalten, logo } = liste,
    namen = blattnamen(gruppen),
    alle = f => gruppen.map((_, i) => f(i + 1, namen[i])).join(''),
    teil = (wo, art) => `<Override PartName="/xl/${wo}.xml" ContentType="${CT}${art}+xml"/>`;
  const d = {
    '[Content_Types].xml': `${K}<Types xmlns="${P}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>${teil('workbook', 'spreadsheetml.sheet.main')}${teil('styles', 'spreadsheetml.styles')}${alle(n => teil(`worksheets/sheet${n}`, 'spreadsheetml.worksheet') + teil(`tables/table${n}`, 'spreadsheetml.table') + teil(`drawings/drawing${n}`, 'drawing'))}</Types>`,
    '_rels/.rels': rels(rel('rId1', 'officeDocument', 'xl/workbook.xml')),
    'xl/workbook.xml': `${K}<workbook xmlns="${M}" xmlns:r="${R}"><sheets>${alle((n, t) => `<sheet name="${x(t)}" sheetId="${n}" r:id="rId${n}"/>`)}</sheets><definedNames>${alle((n, t) => `<definedName name="_xlnm.Print_Titles" localSheetId="${n - 1}">'${x(t.replaceAll("'", "''"))}'!$1:$${KOPF}</definedName>`)}</definedNames></workbook>`,
    'xl/_rels/workbook.xml.rels': rels(
      alle(n => rel(`rId${n}`, 'worksheet', `worksheets/sheet${n}.xml`)) +
        rel(`rId${gruppen.length + 1}`, 'styles', 'styles.xml')
    ),
    'xl/styles.xml': formate(liste.farbe, liste.auf)
  };
  gruppen.forEach((g, i) => {
    const n = i + 1;
    d[`xl/worksheets/sheet${n}.xml`] = blatt(liste, g, namen[i], i);
    d[`xl/worksheets/_rels/sheet${n}.xml.rels`] = rels(
      rel('rId1', 'table', `../tables/table${n}.xml`) + rel('rId2', 'drawing', `../drawings/drawing${n}.xml`)
    );
    d[`xl/tables/table${n}.xml`] = tabelle(spalten, n, g.zeilen.length);
    d[`xl/drawings/drawing${n}.xml`] = logoBild(logo);
    d[`xl/drawings/_rels/drawing${n}.xml.rels`] = rels(rel('rId1', 'image', '../media/logo.png'));
  });
  return new Blob(
    [
      fflate.zipSync({
        ...Object.fromEntries(Object.entries(d).map(([k, v]) => [k, fflate.strToU8(v)])),
        'xl/media/logo.png': logo.png
      })
    ],
    { type: CT + 'spreadsheetml.sheet' }
  );
}
