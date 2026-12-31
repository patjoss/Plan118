/* Einsatzinformation als Mail: Tabellen und Stile direkt am Element, damit sie in jedem Mailprogramm gleich aussieht */
import { hinweis } from '../gemeinsam/lizenz.js';
import { ARTEN, legende, plaeneText, punkte } from './texte.js';
import { datumCH } from '../gemeinsam/dom.js';
import { tagLang, uhr } from './zeit.js';

const sicher = t => String(t ?? '').replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`),
  ZEICHEN = { x: '✕', '!': '!', ok: '✓', pfeil: '➜', i: 'i' },
  SCHRIFT = "font-family:'Helvetica Neue',Helvetica,Arial,sans-serif",
  kachel = (a, t) =>
    `<td width="50%" style="background:#f4f5f7;border-radius:12px;padding:14px 18px"><div style="font-size:12px;letter-spacing:.6px;color:#6b7280;font-weight:bold">${a}</div><div style="font-size:20px;font-weight:bold;margin-top:4px">${sicher(tagLang(t))}</div><div style="font-size:16px;color:#374151;margin-top:2px">${sicher(uhr(t))}</div></td>`,
  zeile = ([farbe, z, titel, text]) =>
    `<tr><td width="46" valign="top" style="padding:13px 0"><div style="width:32px;height:32px;border-radius:50%;background:${farbe};color:#fff;text-align:center;line-height:32px;font-weight:bold;font-size:17px">${ZEICHEN[z]}</div></td><td style="padding:11px 0;border-bottom:1px solid #eceef1"><div style="font-size:17px;font-weight:bold">${sicher(titel)}</div>${text ? `<div style="font-size:15px;color:#4b5563;margin-top:2px">${sicher(text)}</div>` : ''}</td></tr>`;
// logo {png, w, h}, karte als Bildadresse, quelle der Karte
export function mailBauen({ d, org, logo, karte, quelle }) {
  const l = plaeneText(d),
    f = logo && Math.min(34 / logo.w, 40 / logo.h),
    fuss = [d.nr, `Stand ${datumCH(d.t || new Date().toISOString())}`, `Karte: ${quelle}`, hinweis()];
  return `<table width="640" cellpadding="0" cellspacing="0" align="center" style="${SCHRIFT};color:#111827;background:#fff;border-radius:18px"><tr><td style="padding:20px 24px 16px"><table width="100%" cellpadding="0" cellspacing="0"><tr>${logo ? `<td width="46"><img src="${sicher(logo.png)}" alt="" width="${Math.round(logo.w * f)}" height="${Math.round(logo.h * f)}" style="display:block"></td>` : ''}<td style="font-size:15px;font-weight:bold">${sicher(org)}</td><td align="right" style="font-size:14px;color:#6b7280">Einsatzplanung</td></tr></table></td></tr>
<tr><td style="padding:0 24px"><div style="background:#ffd500;border-radius:14px;padding:24px 24px 26px"><span style="display:inline-block;background:#111827;color:#fff;border-radius:99px;padding:6px 13px;font-size:12px;font-weight:bold;letter-spacing:.5px">EINSATZINFORMATION</span><div style="font-size:32px;line-height:1.15;font-weight:bold;margin-top:14px">${sicher(d.titel)}</div><div style="font-size:16px;margin-top:7px">${sicher([d.ort, d.art !== 'sperrung' && d.art !== 'andere' && ARTEN[d.art]].filter(Boolean).join(' · '))}</div></div></td></tr>
<tr><td style="padding:12px 24px 4px"><table width="100%" cellpadding="0" cellspacing="0"><tr>${kachel('AB', d.ab)}<td style="width:12px;min-width:12px;font-size:1px"><div style="width:12px">&nbsp;</div></td>${kachel('BIS', d.bis)}</tr></table></td></tr>
<tr><td style="padding:6px 24px 14px"><table width="100%" cellpadding="0" cellspacing="0">${punkte(d).map(zeile).join('')}</table></td></tr>
<tr><td style="padding:4px 24px 0"><img src="${sicher(karte)}" alt="Karte: ${sicher(d.ort)}" width="592" height="388" style="display:block;border-radius:14px"></td></tr>
<tr><td style="padding:10px 24px 0;font-size:13px;color:#4b5563">${legende(d)
    .map(
      ([c, t]) =>
        `<span style="display:inline-block;width:12px;height:12px;border-radius:3px;background:${c}"></span> ${sicher(t)}`
    )
    .join(' &nbsp;&nbsp; ')}</td></tr>
<tr><td style="padding:16px 24px 22px">${l.length ? `<div style="border:1px solid #e5e7eb;border-radius:12px;padding:13px 17px;font-size:15px;margin-bottom:16px"><span style="color:#6b7280">${l.length > 1 ? 'Betroffene Einsatzpläne' : 'Betroffener Einsatzplan'}</span><br><b>${l.map(sicher).join('<br>')}</b></div>` : ''}<div style="font-size:12px;color:#6b7280">${fuss.filter(Boolean).map(sicher).join(' · ')}</div></td></tr></table>`;
}
