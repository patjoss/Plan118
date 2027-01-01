/* ---------- Was im Gebäuderegister steht, verglichen mit dem Plan ----------
   Ohne Oberfläche und ohne Netz, damit es sich einzeln prüfen lässt. Die Abfragen stehen in gwr.js, das Fenster in gwrabgleich.js. */
import { heute } from '../gemeinsam/dom.js';

export const GWR_KLASSE = {
  1110: 'Einfamilienhaus',
  1121: 'Zweifamilienhaus',
  1122: 'Mehrfamilienhaus',
  1130: 'Wohnheim',
  1211: 'Hotel',
  1212: 'Beherbergung',
  1220: 'Büro',
  1230: 'Verkauf',
  1231: 'Restaurant',
  1241: 'Bahnhof, Verkehr',
  1242: 'Garage, Parkhaus',
  1251: 'Industrie, Gewerbe',
  1252: 'Lager',
  1261: 'Kultur, Freizeit',
  1262: 'Museum, Bibliothek',
  1263: 'Schule',
  1264: 'Spital, Heim',
  1265: 'Sporthalle',
  1271: 'Landwirtschaft',
  1272: 'Kirche',
  1276: 'Landwirtschaft',
  1277: 'Landwirtschaft',
  1278: 'Landwirtschaft'
};
export const GWR_ENERGIE = {
  7500: 'keine',
  7501: 'Luft',
  7510: 'Erdwärme',
  7511: 'Erdwärme',
  7512: 'Erdwärme',
  7513: 'Wasser',
  7520: 'Gas',
  7530: 'Heizöl',
  7540: 'Holz',
  7541: 'Holz',
  7542: 'Pellets',
  7543: 'Holzschnitzel',
  7550: 'Abwärme',
  7560: 'Elektrizität',
  7570: 'Sonne',
  7580: 'Fernwärme',
  7581: 'Fernwärme',
  7582: 'Fernwärme'
};
export const GWR_FELDER = {
  nutzung: 'Nutzung',
  geschosse: 'Geschosse',
  wohnungen: 'Wohnungen',
  baujahr: 'Baujahr',
  heizung: 'Heizung'
};
export function gwrWerte(haeuser) {
  const einzeln = haeuser.some(x => x.mehrere) ? 0 : 4; // Nummern allein sind bei mehreren Strassen nicht eindeutig
  const eins = a => [...new Set(a.filter(Boolean))],
    nr = x => x.nrn.join('+'),
    mit = k => haeuser.filter(x => x[k] > 0);
  // gleiche Werte einmal, bis vier Häuser einzeln, sonst als Bereich
  const zahl = k => {
    const l = mit(k),
      v = eins(l.map(x => x[k]));
    if (!v.length) return '';
    if (v.length === 1 && l.length === haeuser.length) return String(v[0]);
    if (l.length <= einzeln) return l.map(x => `Nr. ${nr(x)}: ${x[k]}`).join(', ');
    return v.length === 1 ? String(v[0]) : `${Math.min(...v)} bis ${Math.max(...v)}`;
  };
  const w = mit('wohnungen'),
    summe = w.reduce((s, x) => s + x.wohnungen, 0),
    b = eins(haeuser.map(x => x.baujahr));
  return {
    nutzung: eins(haeuser.map(x => GWR_KLASSE[x.klasse])).join(', '),
    geschosse: zahl('geschosse'),
    wohnungen: !summe
      ? ''
      : w.length === 1
        ? String(summe)
        : `${summe} (${w.length <= einzeln ? w.map(x => `Nr. ${nr(x)}: ${x.wohnungen}`).join(', ') : `in ${w.length} Häusern`})`,
    baujahr: !b.length ? '' : b.length === 1 ? String(b[0]) : `${Math.min(...b)} bis ${Math.max(...b)}`,
    heizung: eins(haeuser.flatMap(x => x.energie)).join(', ')
  };
}
// Füllt leere Felder und solche, die noch den letzten GWR-Wert tragen. Eigene Eingaben bleiben stehen und werden gemeldet.
// Name aus der Nutzung im Gebäuderegister, solange niemand einen eigenen eingetragen hat
export const nutzungName = p => (p.gwr?.werte?.nutzung || '').split(',')[0].trim();
export function gwrEintragen(p, g) {
  const neu = gwrWerte(g.haeuser),
    alt = p.gwr?.werte || {},
    weg = p.gwr?.verworfen || {},
    behalten = [];
  let n = 0;
  for (const k in GWR_FELDER) {
    if (!neu[k]) {
      if (p[k] && p[k] === alt[k]) {
        p[k] = '';
        n++;
      }
      continue;
    }
    // Verworfenes bleibt verworfen, bis das Register etwas anderes sagt
    if ((!p[k] || p[k] === alt[k]) && weg[k] !== neu[k]) {
      if (p[k] !== neu[k]) n++;
      p[k] = neu[k];
    } else if (p[k] !== neu[k]) behalten.push(`${GWR_FELDER[k]} (GWR: ${neu[k]})`);
  }
  const autoName = !p.name.trim() || p.name === nutzungName(p);
  p.gwr = { stand: heute(), egid: g.haeuser.map(x => x.egid), werte: neu, fehlt: g.fehlt, verworfen: weg };
  if (autoName && nutzungName(p) && p.name !== nutzungName(p)) {
    p.name = nutzungName(p);
    n++;
  }
  return { n, behalten };
}
export const gwrGasHinweis = p => /\bGas\b/.test(p.gwr?.werte?.heizung || '') && p.erdgas === 'Nein';

export const pvText = a =>
  `${a.anzahl > 1 ? a.anzahl + ' Photovoltaik-Anlagen' : 'Photovoltaik-Anlage'}${a.kw ? ` mit ${a.kw} kW` : ''}${a.seit ? `, seit ${a.seit}` : ''}`;
export const pvBlatt = p => (p.pv === 'Ja' && p.pvBund?.kw ? `Ja, ${Math.round(p.pvBund.kw) || p.pvBund.kw} kW` : p.pv);

/* ---------- Abgleich ---------- */
export const ARTEN = {
  grundlage: 'Hydranten und Leitungen',
  geaendert: 'Register geändert',
  ergaenzt: 'Fehlt im Plan',
  eigen: 'Von Hand abweichend',
  hinweis: 'Gebäude prüfen',
  umgebung: 'Zusätzlich gefunden'
};
const STATUS = {
  1001: 'erst projektiert',
  1002: 'bewilligt, noch nicht gebaut',
  1003: 'im Bau',
  1005: 'nicht nutzbar',
  1007: 'abgebrochen',
  1008: 'nicht realisiert'
};
const text = v => String(v ?? '').trim(),
  ja = v => /^ja\b/i.test(text(v));
// «2 UG, EG, 3 OG» sind für das Register vier Geschosse. Ob ein Dachgeschoss zählt, ist dort verschieden.
function geschosse(t) {
  const eg = /\bEG\b/i.test(t),
    og = t.match(/(\d+)\s*OG\b/i);
  if (!eg && !og) return [];
  const n = (eg ? 1 : 0) + (og ? +og[1] : 0);
  return /\bDG\b|dach|attika/i.test(t) ? [n, n + 1] : [n];
}
const gleichviel = (k, a, b) =>
  a.toLowerCase() === b.toLowerCase() || (k === 'geschosse' && geschosse(a).map(String).includes(b));
function gebaeudeHinweise(p, g) {
  const alt = p.gwr?.egid?.map(String),
    nr = x => `Nr. ${x.nrn.join('+')}`,
    da = g.haeuser.map(x => String(x.egid)),
    neu = alt ? g.haeuser.filter(x => !alt.includes(String(x.egid))) : [],
    weg = alt ? alt.filter(id => !da.includes(id)) : [];
  // «bleibt» meldet das Register jedes Mal, «wechsel» nur, bis der neue Stand im Plan steht
  const bleibt = [
    ...g.haeuser.filter(x => STATUS[x.status]).map(x => `${nr(x)} ist laut Register ${STATUS[x.status]}.`),
    ...(g.fehlt.length ? [`Nicht im Register gefunden: Nr. ${g.fehlt.join(', ')}.`] : [])
  ].join(' ');
  const wechsel = [
    ...neu.map(x => `${nr(x)} ist neu im Register (EGID ${x.egid}).`),
    ...weg.map(id => `Ein früher gefundenes Gebäude steht nicht mehr an dieser Adresse (EGID ${id}).`)
  ].join(' ');
  return { bleibt, wechsel };
}
/* Eine Zeile pro Abweichung: { k, name, ist, soll, art, vorschlag, verworfen, info }.
   vorschlag: Das lässt sich ohne Bedenken übernehmen. Was jemand von Hand eingetragen hat, gehört nie dazu.
   pv: Anlage aus dem Verzeichnis des Bundes, null ohne Eintrag, undefined ohne Antwort. */
export function gwrVergleichen(p, g, pv) {
  const neu = gwrWerte(g.haeuser),
    alt = p.gwr?.werte || {},
    weg = p.gwr?.verworfen || {},
    // Fehlt ein Haus oder steht es noch nicht, stimmen auch Summen und Bereiche nicht
    sicher = !g.fehlt.length && !g.haeuser.some(x => STATUS[x.status]),
    l = [],
    dazu = z => l.push({ info: '', verworfen: weg[z.k] === z.merken, ...z, vorschlag: !!z.vorschlag && sicher });
  for (const [k, name] of Object.entries(GWR_FELDER)) {
    const ist = text(p[k]),
      soll = neu[k],
      vorher = alt[k];
    if (gleichviel(k, ist, soll)) continue;
    const vomRegister = !!ist && ist === vorher;
    if (!soll && !vomRegister) continue;
    const art = vomRegister ? 'geaendert' : ist || vorher === soll ? 'eigen' : 'ergaenzt';
    dazu({
      k,
      name,
      ist,
      soll,
      art,
      merken: soll,
      vorschlag: art !== 'eigen' && !!soll,
      info:
        art === 'eigen' && vorher && vorher !== soll
          ? `Das Register meldete bisher «${vorher}».`
          : art === 'eigen' && !ist
            ? 'Im Plan gelöscht.'
            : k === 'nutzung' && soll && p.name === nutzungName(p)
              ? 'Der Name des Plans ändert sich mit.'
              : ''
    });
  }
  if (pv) {
    const soll = pvBlatt({ pv: 'Ja', pvBund: pv }),
      ist = pvBlatt(p);
    if (!ja(p.pv))
      dazu({
        k: 'pv',
        name: 'PV-Anlage',
        ist: text(p.pv),
        soll,
        merken: soll,
        art: text(p.pv) === 'Nein' ? 'eigen' : 'ergaenzt',
        vorschlag: text(p.pv) !== 'Nein',
        info: `Laut Bund: ${pvText(pv)}.`
      });
    else if (p.pv === 'Ja' && ist !== soll)
      dazu({
        k: 'pv',
        name: 'PV-Anlage',
        ist,
        soll,
        merken: soll,
        art: p.pvBund ? 'geaendert' : 'ergaenzt',
        vorschlag: true,
        info: `Laut Bund: ${pvText(pv)}.`
      });
  }
  if (/\bGas\b/.test(neu.heizung) && !ja(p.erdgas))
    dazu({
      k: 'erdgas',
      name: 'Erdgas',
      ist: text(p.erdgas),
      soll: 'Ja',
      merken: 'Gas',
      art: text(p.erdgas) === 'Nein' ? 'eigen' : 'ergaenzt',
      vorschlag: text(p.erdgas) !== 'Nein',
      info: 'Laut Register wird mit Gas geheizt.'
    });
  const { bleibt, wechsel } = gebaeudeHinweise(p, g);
  if (bleibt || wechsel)
    dazu({
      k: 'gebaeude',
      name: 'Gebäude',
      ist: '',
      soll: [wechsel, bleibt].filter(Boolean).join(' '),
      art: 'hinweis',
      merken: bleibt,
      verworfen: !wechsel && weg.gebaeude === bleibt
    });
  return l;
}
// Eine Zeile mehr in den Hinweisen. Was ein früherer Abgleich dort zum gleichen Thema eingetragen hat, wird ersetzt.
function hinweisEintragen(p, z) {
  const l = text(p.hinweise) ? p.hinweise.split('\n') : [],
    i = z.ist ? l.findIndex(t => t.trim() === z.ist) : -1;
  if (i >= 0) l[i] = z.soll;
  else if (!l.some(t => t.trim() === z.soll)) l.push(z.soll);
  p.hinweise = l.join('\n');
  if (p.bausteine && !p.bausteine.includes('hinweise')) p.bausteine = [...p.bausteine, 'hinweise'];
}
/* Trägt die Entscheide in den frisch gelesenen Plan ein. wahl: «ja» übernehmen, «nein» verwerfen, sonst bleibt die Zeile offen
   und kommt beim nächsten Abgleich wieder. Hat inzwischen jemand ein Feld geändert, bleibt es, wie es ist. */
export function gwrEntscheiden(p, zeilen, g, pv) {
  const neu = gwrWerte(g.haeuser),
    gwr = p.gwr || {},
    werte = { ...gwr.werte },
    verworfen = { ...gwr.verworfen },
    autoName = !!text(p.name) && p.name === nutzungName(p),
    jetzt = k => (k === 'pv' ? text(p.pv === 'Ja' ? pvBlatt(p) : p.pv) : text(p[k])),
    n = { ja: 0, nein: 0, druck: 0, ueberholt: [] };
  let gebaeudeOffen = false;
  for (const k in GWR_FELDER) if (neu[k] && text(p[k]) === neu[k]) werte[k] = neu[k];
  for (const z of zeilen) {
    if (z.wahl !== 'ja' && z.wahl !== 'nein') {
      if (z.k === 'gebaeude') gebaeudeOffen = true;
      continue;
    }
    if (z.art === 'umgebung') {
      n[z.wahl]++;
      if (z.wahl === 'ja') {
        hinweisEintragen(p, z);
        n.druck++;
      }
      verworfen[z.k] = z.merken;
      continue;
    }
    if (z.k !== 'gebaeude' && jetzt(z.k) !== z.ist) {
      n.ueberholt.push(z.name);
      continue;
    }
    n[z.wahl]++;
    if (z.k in GWR_FELDER) werte[z.k] = z.soll;
    if (z.wahl === 'nein' || z.k === 'gebaeude') verworfen[z.k] = z.merken;
    else delete verworfen[z.k];
    if (z.wahl === 'nein') continue;
    if (z.k === 'gebaeude') {
      p.offen = [text(p.offen), 'Gebäuderegister: ' + z.soll].filter(Boolean).join('\n');
      continue;
    }
    n.druck++;
    if (z.k === 'pv') {
      p.pv = 'Ja';
      p.pvBund = pv;
    } else p[z.k] = z.soll;
  }
  p.gwr = {
    stand: heute(),
    // Solange der Hinweis offen ist, bleibt der alte Stand zum Vergleichen
    egid: gebaeudeOffen && gwr.egid ? gwr.egid : g.haeuser.map(x => x.egid),
    fehlt: gebaeudeOffen && gwr.fehlt ? gwr.fehlt : g.fehlt,
    werte,
    verworfen
  };
  const nutzung = zeilen.find(z => z.k === 'nutzung');
  if (autoName && nutzung?.wahl === 'ja' && p.nutzung === nutzung.soll && nutzungName(p)) p.name = nutzungName(p);
  return n;
}
