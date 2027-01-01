/* ---------- Word-Vorlage zum Ausfüllen ----------
   Ein schlichtes Word-Dokument mit den Titeln, die gliedern.js erkennt. Absätze im Stil «Hinweis» überspringt das Einlesen. */
import { zustand } from '../zustand.js';
import { TOKEN } from '../stammwerte.js';
import { VORLAGEN, baustein } from '../vorlagen.js';

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
  P = 'http://schemas.openxmlformats.org/package/2006/',
  OD = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
  WML = 'application/vnd.openxmlformats-officedocument.wordprocessingml.',
  KOPF = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const x = t => t.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]),
  // In Word sagt ein Kürzel niemandem etwas
  name = t => t.replace(TOKEN, (g, k) => zustand.stamm.eintraege.find(e => e.k === k)?.b || g),
  lauf = (t, art = '') =>
    `<w:r>${art ? `<w:rPr>${art}</w:rPr>` : ''}<w:t xml:space="preserve">${x(name(t))}</w:t></w:r>`,
  absatz = (stil, t, art) => `<w:p><w:pPr><w:pStyle w:val="${stil}"/></w:pPr>${lauf(t, art)}</w:p>`,
  titel = t => absatz('Titel1', t),
  schild = t => absatz('Text', t, '<w:b/>'),
  hinweis = t => absatz('Hinweis', t),
  punkte = (l, nummern) =>
    l
      .map(
        t =>
          `<w:p><w:pPr><w:pStyle w:val="Text"/><w:numPr><w:ilvl w:val="0"/><w:numId w:val="${nummern || 1}"/></w:numPr></w:pPr>${lauf(t)}</w:p>`
      )
      .join('');
function tabelle(spalten, zeilen) {
  const summe = spalten.reduce((n, s) => n + s.b, 0),
    b = spalten.map(s => Math.round((s.b / summe) * 9070)),
    zeile = (z, kopf) =>
      `<w:tr>${kopf ? '<w:trPr><w:tblHeader/></w:trPr>' : ''}${z
        .map(
          (t, i) =>
            `<w:tc><w:tcPr><w:tcW w:w="${b[i]}" w:type="dxa"/>${kopf ? '<w:shd w:val="clear" w:color="auto" w:fill="E8EAED"/>' : ''}</w:tcPr>${absatz('Text', t.replace('[]', '☐'), kopf ? '<w:b/>' : '')}</w:tc>`
        )
        .join('')}</w:tr>`,
    rand = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV']
      .map(r => `<w:${r} w:val="single" w:sz="4" w:space="0" w:color="8A919B"/>`)
      .join('');
  return `<w:tbl><w:tblPr><w:tblW w:w="9070" w:type="dxa"/><w:tblBorders>${rand}</w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>${b.map(v => `<w:gridCol w:w="${v}"/>`).join('')}</w:tblGrid>${zeile(
    spalten.map(s => s.t),
    true
  )}${zeilen.map(z => zeile(z)).join('')}</w:tbl>${absatz('Text', '')}`;
}

const STILE = `${KOPF}<w:styles xmlns:w="${W}"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:sz w:val="22"/><w:lang w:val="de-CH"/></w:rPr></w:rPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Text"><w:name w:val="Normal"/><w:pPr><w:spacing w:after="60"/></w:pPr></w:style>
<w:style w:type="paragraph" w:styleId="Titel"><w:name w:val="Title"/><w:basedOn w:val="Text"/><w:next w:val="Text"/><w:pPr><w:spacing w:after="120"/></w:pPr><w:rPr><w:b/><w:sz w:val="44"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Titel1"><w:name w:val="heading 1"/><w:basedOn w:val="Text"/><w:next w:val="Text"/><w:pPr><w:keepNext/><w:spacing w:before="320" w:after="80"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:color w:val="C8102E"/><w:sz w:val="30"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Hinweis"><w:name w:val="Hinweis"/><w:basedOn w:val="Text"/><w:rPr><w:i/><w:color w:val="2E6DB4"/><w:sz w:val="18"/></w:rPr></w:style></w:styles>`;
const ebene = (fmt, text) =>
  `<w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="${fmt}"/><w:lvlText w:val="${text}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="420" w:hanging="420"/></w:pPr></w:lvl>`;

export function wordVorlage(art) {
  const v = VORLAGEN[art],
    s = v.seite1 || {},
    liste = (t, sonst) => (t ? t.split('\n') : sonst),
    bausteine = (v.bausteine || [['auftrag', { titel: 'Auftrag 1: Name des Standorts' }], ['material']]).map(([a, o]) =>
      baustein(a, o || {})
    );
  let nummern = 1;
  const teile = [
    absatz('Titel', art === 'leer' ? 'Titel des Konzepts' : v.name),
    hinweis(
      'Blau und kursiv sind Hinweise. Sie kommen nicht ins Konzept, du musst sie nicht löschen. Die roten Titel auf dieser Seite und die fetten Wörter mit Doppelpunkt bitte stehen lassen.'
    ),
    titel('Auslöser'),
    absatz('Text', s.ausloeser || 'Wann kommt das Konzept zum Einsatz?'),
    titel('Auftrag'),
    absatz('Text', s.auftrag || 'Was soll erreicht werden?'),
    titel('Sofortmassnahmen'),
    punkte(liste(s.sofort, ['Erste Massnahme', 'Zweite Massnahme'])),
    titel('Sicherheit'),
    punkte(liste(s.sicher, ['Worauf müssen alle achten?']))
  ];
  let erklaert = false;
  for (const b of bausteine) {
    if (b.typ === 'blatt') {
      teile.push(titel(b.titel));
      if (!erklaert && b.mitKarte)
        teile.push(
          hinweis(
            'Pro Standort oder Auftrag ein solcher Teil. Für weitere alles ab dem roten Titel kopieren. Ein Bild der Karte kommt unter «Karte:», oder du zeichnest sie später in Plan118.'
          )
        );
      erklaert ||= b.mitKarte;
      if (b.mitKarte) teile.push(schild('Karte:'), absatz('Text', ''));
      for (const a of b.abschnitte) {
        const t = a.text.split('\n').filter(z => z && !z.startsWith('# '));
        teile.push(schild(a.titel));
        if (a.art === 'text') teile.push(absatz('Text', t.join(' ') || '…'));
        else if (a.art === 'nummern')
          teile.push(punkte(t.length ? t : ['Erster Schritt', 'Zweiter Schritt'], ++nummern));
        else teile.push(punkte(t.length ? t : ['…']));
      }
    }
    if (b.typ === 'tabelle' && !b.leer)
      teile.push(
        titel(b.titel),
        tabelle(b.spalten, [
          ...b.zeilen,
          ...Array.from({ length: b.zeilen.length > 3 ? 0 : 3 }, () => b.spalten.map(c => (c.box ? '[]' : '')))
        ])
      );
  }
  const z = {
    '[Content_Types].xml': `${KOPF}<Types xmlns="${P}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="${WML}document.main+xml"/><Override PartName="/word/styles.xml" ContentType="${WML}styles+xml"/><Override PartName="/word/numbering.xml" ContentType="${WML}numbering+xml"/></Types>`,
    '_rels/.rels': `${KOPF}<Relationships xmlns="${P}relationships"><Relationship Id="r1" Type="${OD}/officeDocument" Target="word/document.xml"/></Relationships>`,
    'word/_rels/document.xml.rels': `${KOPF}<Relationships xmlns="${P}relationships"><Relationship Id="r1" Type="${OD}/styles" Target="styles.xml"/><Relationship Id="r2" Type="${OD}/numbering" Target="numbering.xml"/></Relationships>`,
    'word/styles.xml': STILE,
    // Jede nummerierte Liste beginnt wieder bei 1
    'word/numbering.xml': `${KOPF}<w:numbering xmlns:w="${W}"><w:abstractNum w:abstractNumId="0">${ebene('bullet', '•')}</w:abstractNum><w:abstractNum w:abstractNumId="1">${ebene('decimal', '%1.')}</w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>${Array.from({ length: nummern - 1 }, (_, i) => `<w:num w:numId="${i + 2}"><w:abstractNumId w:val="1"/><w:lvlOverride w:ilvl="0"><w:startOverride w:val="1"/></w:lvlOverride></w:num>`).join('')}</w:numbering>`,
    'word/document.xml': `${KOPF}<w:document xmlns:w="${W}"><w:body>${teile.join('')}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1247" w:right="1418" w:bottom="1247" w:left="1418" w:header="709" w:footer="709" w:gutter="0"/></w:sectPr></w:body></w:document>`
  };
  return new Blob([fflate.zipSync(Object.fromEntries(Object.entries(z).map(([n, t]) => [n, fflate.strToU8(t)])))], {
    type: WML + 'document'
  });
}
