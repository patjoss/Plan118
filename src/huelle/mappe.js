/* Ordner drucken: ein PDF mit Deckblatt, Inhaltsverzeichnis, Registern und Verweisen aus allem, was veröffentlicht ist.
   mappen.json im Arbeitsordner: [{id, name, orte, arten, wahl, nurWahl, anhaenge, doppel, ordner: [{id, name, stand, offen}]}]
   Ein Eintrag ist ein Dossier mit einem oder mehreren Ordnern auf Papier. Der Stand hält fest, was darin liegt: {zeit, doppel, reg: [Art], l: {id: {f, v, s, reg, nr, name}}}
   offen ist der Stand eines PDF, das noch niemand als eingelegt bestätigt hat. Von Hand gesetzt: {ab: 'JJJJ-MM-TT'}.
   Alle bestätigten Stände bleiben in mappen/<Ordner>.json, damit sich auch ein alter Ordner nachführen lässt.
   f ist die Fassung des Plans, v der Inhalt seines Vorblatts, s eine Prüfzahl pro Seite. Daraus entsteht «Nur Änderungen». */
import { hausnummern } from './hausnummern.js';
import { Ablage } from '../gemeinsam/ablage.js';
import { a4, druckseite } from '../gemeinsam/druckblatt.js';
import { heute, isoTag } from '../gemeinsam/dom.js';
import { Organisation } from '../gemeinsam/organisation.js';
import { linksKuerzen, seitenLinks, seitenMarken } from '../gemeinsam/pdfseiten.js';
import { $, bild, dialog, el, feld, frage, haken, knopf, lauf, melde } from './grund.js';
import { Huelle } from './huelle.js';
import { pdfLib } from './pdflib.js';
import { gleicherOrt, zuordnung } from './mappenwahl.js';
import { plaeneWaehlen, planListe } from './planwahl.js';
import { auftrag } from './speicherort.js';
import {
  MIT_ORT,
  ZIEL,
  blattVergleich,
  ganzerName,
  nameVon,
  standText,
  strasse,
  unterschied,
  vorlagen
} from './mappenblaetter.js';

export const Mappe = (() => {
  const DATEI = 'mappen.json',
    ARTEN = ['einsatzplan', 'feuerwehrplan', 'einsatzkonzept', 'waldkarten', 'hochwasser'],
    GROSS = 1.2e9,
    STUECK = 16e6;
  const wurzel = () => Ablage.wurzel('arbeit', ''),
    vergleich = (a, b) => a.localeCompare(b, 'de', { numeric: true });
  let l = [],
    vorrat = null, // was veröffentlicht ist, beim Öffnen der Seite gelesen
    laeuft = null;

  // Bis 0.23 gehörte der Stand zum Ordner selbst, daraus wird der erste Ordner des Dossiers
  const mitOrdnern = ({ stand, offen, vorher: _, ...m }) =>
    m.ordner ? m : { ...m, ordner: [{ id: m.id, name: '', stand, offen }] };
  const lesen = async () => (l = JSON.parse((await Ablage.lies(wurzel(), DATEI, true)) || '[]').map(mitOrdnern));
  // Ein Ordner mit allem, was sein Dossier festlegt
  const papierordner = (m, x) => ({ ...m, dossier: m.id, id: x.id, ordner: x.name, stand: x.stand, offen: x.offen });
  const suche = (l, m) => l.find(o => o.id === m.dossier)?.ordner.find(x => x.id === m.id);
  // Immer vom gespeicherten Stand aus, damit niemand die Ordner der anderen überschreibt
  const aendern = f =>
    navigator.locks.request('mappen', async () => {
      // Bis alles gespeichert ist, würde ein Klick noch mit dem alten Dossier drucken
      $('mappe').inert = true;
      try {
        await lesen();
        await f(l);
        await Ablage.schreibe(wurzel(), DATEI, JSON.stringify(l, null, 1));
      } finally {
        $('mappe').inert = false;
      }
    });

  /* ---------- Frühere Stände ---------- */
  const verlaufOrdner = () => wurzel().getDirectoryHandle('mappen', { create: true });
  const verlauf = async m => JSON.parse((await Ablage.lies(await verlaufOrdner(), m.id + '.json', true)) || '[]');
  async function verlaufDazu(m, ...neu) {
    const l = await verlauf(m),
      dazu = neu.filter(s => s?.zeit && !l.some(x => x.zeit === s.zeit));
    if (dazu.length) await Ablage.schreibe(await verlaufOrdner(), m.id + '.json', JSON.stringify([...l, ...dazu]));
  }
  async function verlaufWeg(l) {
    const o = l.length && (await verlaufOrdner());
    for (const x of l)
      await o.removeEntry(x.id + '.json').catch(e => {
        if (e.name !== 'NotFoundError') throw e;
      });
  }
  // Das PDF ist gedruckt und liegt im Ordner: Ab jetzt gilt sein Stand
  async function eingelegt(m, zeit) {
    await aendern(async l => {
      const x = suche(l, m);
      if (x?.offen?.zeit !== zeit) throw new Error('Inzwischen wurde ein neueres PDF erstellt. Bitte dieses einlegen.');
      await verlaufDazu(x, x.stand, x.offen);
      x.stand = x.offen;
      delete x.offen;
    });
    zeichnen();
  }
  async function standWaehlen(m) {
    const l = [...(await verlauf(m))];
    if (m.stand?.zeit && !l.some(x => x.zeit === m.stand.zeit)) l.push(m.stand);
    l.sort((a, b) => b.zeit.localeCompare(a.zeit));
    const tag = el('input', { type: 'date', max: heute() });
    const s = await dialog(
      el(
        'div',
        { className: 'stapel eng' },
        el('h2', {}, 'Welcher Stand liegt im Ordner?'),
        el('p', {}, 'Er steht auf dem Papier unten auf dem Inhaltsverzeichnis. Von dort aus rechnet «Nur Änderungen».')
      ),
      zu =>
        el(
          'div',
          { className: 'stapel eng', style: 'margin-top:16px' },
          !!l.length &&
            el(
              'div',
              { className: 'staende stapel eng' },
              ...l.map(x => {
                const n = Object.keys(x.l).length,
                  b = el(
                    'button',
                    { type: 'button', className: 'wahl', onclick: () => zu(x) },
                    bild('ordner'),
                    el(
                      'span',
                      {},
                      el('b', {}, standText(x)),
                      el('small', {}, `${n === 1 ? '1 Plan' : n + ' Pläne'}, druckt nur die geänderten Blätter`)
                    )
                  );
                b.setAttribute('aria-pressed', x.zeit === m.stand?.zeit);
                return b;
              })
            ),
          el(
            'div',
            { className: 'zeile', style: 'align-items:flex-end' },
            feld(l.length ? 'Anderes Datum' : 'Datum', tag),
            el(
              'button',
              {
                type: 'button',
                onclick: () => {
                  if (!tag.value || tag.value > heute())
                    return melde('Bitte ein Datum wählen, das nicht in der Zukunft liegt.', true);
                  // Kennt Plan118 von diesem Tag genau einen Stand, ist der genauer
                  const da = l.filter(x => isoTag(new Date(x.zeit)) === tag.value);
                  zu(da.length === 1 ? da[0] : { ab: tag.value, doppel: m.doppel, reg: [], l: {} });
                }
              },
              'Datum übernehmen'
            )
          ),
          el(
            'small',
            {},
            'Bei einem anderen Datum kommt jeder Plan ganz, der seit diesem Tag veröffentlicht wurde. Was nicht mehr im neuen Inhaltsverzeichnis steht, nimmst du heraus.'
          ),
          el('button', { type: 'button', onclick: () => zu(null) }, 'Abbrechen')
        )
    );
    if (!s) return;
    await aendern(async l => {
      const x = suche(l, m);
      if (!x) return;
      await verlaufDazu(x, x.stand);
      x.stand = s;
      delete x.offen; // rechnete noch vom anderen Stand aus
    });
    zeichnen();
  }

  /* ---------- Inhalt ---------- */
  async function vorratLesen() {
    const v = {},
      einst = JSON.parse((await Ablage.lies(wurzel(), 'einstellungen.json', true)) || '{}');
    for (const a of ARTEN) {
      const w = await Huelle.werkzeug(a);
      v[a] = await (w.blaetter ? w.blaetter() : w.paket({}));
    }
    v.nummer = (art, s) => (Huelle.geladen[art].nummer ? Huelle.geladen[art].nummer(s) : s);
    // Jede Ortschaft einmal, so geschrieben wie in den Einstellungen
    v.orte = [];
    for (const o of [...(einst.orte || []), ...MIT_ORT.flatMap(a => v[a].l.map(x => x.ort)), ...l.flatMap(m => m.orte)])
      if (o.trim() && !v.orte.some(x => gleicherOrt(x, o))) v.orte.push(o.trim());
    return v;
  }
  const zugeordnet = (m, art, x) => zuordnung(m, art, x, vorrat.orte, vorrat.einsatzplan.l);
  // Kommt es schon mit den Anhängen eines Einsatzplans in den Ordner, dann nicht nochmals separat
  const beimPlan = (m, art, x) =>
    m.anhaenge && m.arten.includes('einsatzplan') && ['einsatzkonzept', 'feuerwehrplan'].includes(art)
      ? vorrat.einsatzplan.l.filter(
          p =>
            p.enthaelt.includes(art === 'feuerwehrplan' ? x.datei : x.schluessel) &&
            zugeordnet(m, 'einsatzplan', p).dabei
        )
      : [];
  function gehoert(m, art, x) {
    const z = zugeordnet(m, art, x),
      bei = beimPlan(m, art, x);
    if (!bei.length) return z;
    return {
      ...z,
      dabei: z.vonHand && z.dabei,
      vorgabe: false,
      unklar: false,
      beimPlan: true,
      grund: `Schon dabei mit ${bei.map(p => p.nr).join(', ')}`
    };
  }
  // «Schulstrasse 9 + 11, 8953 Musterdorf» wird «Schulstrasse»
  const adressen = x => hausnummern(x.ort, x.adresse);
  // Alles, was in diesen Ordner gehört, in der Reihenfolge der Register und mit den Verweisen
  function inhalt(m) {
    const reg = ARTEN.filter(a => m.arten.includes(a)),
      liste = reg.flatMap((art, i) =>
        vorrat[art].l
          .filter(x => gehoert(m, art, x).dabei)
          .map(x => {
            const pdf = (!m.anhaenge && x.pdf.find(p => p.art === 'plan')) || x.pdf.at(-1);
            return (
              pdf && { ...x, id: `${art}:${x.schluessel}`, art, reg: i + 1, pdf, fassung: `${pdf.art} ${x.fassung}` }
            );
          })
          .filter(Boolean)
          .sort((a, b) =>
            MIT_ORT.includes(art)
              ? vergleich(a.ort, b.ort) || vergleich(strasse(a), strasse(b)) || vergleich(a.adresse, b.adresse)
              : art === 'hochwasser'
                ? 0
                : vergleich(a.nr, b.nr) || vergleich(a.name, b.name)
          )
      );
    const plaene = liste.filter(x => MIT_ORT.includes(x.art)),
      siehe = new Map(liste.map(x => [x, new Set()])),
      paar = (a, b) => {
        siehe.get(a).add(b);
        siehe.get(b).add(a);
      };
    for (const [i, a] of plaene.entries())
      for (const b of plaene.slice(i + 1)) {
        const gleicheNr = a.art !== b.art && a.schluessel === b.schluessel,
          orte = new Set(adressen(a));
        if (gleicheNr || adressen(b).some(x => orte.has(x))) paar(a, b);
      }
    for (const k of liste.filter(x => x.art === 'einsatzkonzept'))
      for (const p of plaene.filter(p => p.konzepte?.includes(k.schluessel))) paar(p, k);
    for (const x of liste) {
      x.siehe = [...siehe.get(x)].sort((a, b) => a.reg - b.reg || vergleich(a.nr, b.nr));
      x.vorblatt = JSON.stringify([x.reg, x.nr, x.name, x.adresse, ...x.siehe.map(y => [y.reg, y.nr, y.name])]);
    }
    return { reg, liste };
  }
  const merke = (x, s) => ({ f: x.fassung, v: x.vorblatt, s, reg: x.reg, nr: x.nr, name: x.name });
  const anzahl = u => u.neu.length + u.ersetzt.length + u.nurVorblatt.length + u.raus.length;

  /* ---------- PDF ---------- */
  const halt = () => {
    if (laeuft.abbruch) throw new DOMException('Abgebrochen', 'AbortError');
  };
  // Teile in der Reihenfolge des Ordners: {id?, html: [Blätter], plan?, welche?: [Seiten daraus]}
  async function bauen(m, art, schritt) {
    const { PDFDocument, PDFName, PDFString, PDFHexString } = await pdfLib(),
      einst = JSON.parse((await Ablage.lies(wurzel(), 'einstellungen.json')) || '{}'),
      logo = await Organisation.alsPng(Organisation.logo(einst.org)),
      alles = art === 'alles',
      weg = [];
    let { reg, liste } = inhalt(m),
      u = unterschied(m, { reg, liste });
    // Zuerst alle Dateien holen. Fehlt eine, darf sie nicht im Verzeichnis stehen.
    const holen = alles ? liste : [...u.neu, ...u.ersetzt],
      dateien = new Map();
    let summe = 0;
    for (const [i, x] of holen.entries()) {
      halt();
      schritt(`${i + 1} von ${holen.length}: ${x.nr} ${x.name}`, (i / holen.length) * 0.8);
      const f = await x.pdf.hole().catch(e => {
        if (e.name === 'NotFoundError') return null;
        throw new Error(`${x.nr} ${x.name}: ${e.message}`, { cause: e });
      });
      if (!f?.size) {
        weg.push({ nr: x.nr, name: x.name, grund: 'das PDF liegt nicht mehr im Veröffentlichungsordner' });
        continue;
      }
      if ((summe += f.size) > GROSS)
        throw new Error(
          'Das Dossier wird zu gross für ein PDF. Bitte auf mehrere Dossiers verteilen, zum Beispiel pro Ortschaft.'
        );
      const q = await PDFDocument.load(new Uint8Array(await f.arrayBuffer())).catch(e => {
        throw new Error(`Das PDF von ${x.nr} ${x.name} lässt sich nicht lesen.`, { cause: e });
      });
      dateien.set(x.id, { q, marken: seitenMarken(q) });
    }
    if (weg.length) {
      const fehlt = new Set(holen.filter(x => !dateien.has(x.id)).map(x => x.id));
      for (const a of ARTEN)
        if (vorrat[a]) vorrat[a] = { ...vorrat[a], l: vorrat[a].l.filter(x => !fehlt.has(`${a}:${x.schluessel}`)) };
      ({ reg, liste } = inhalt(m));
      u = unterschied(m, { reg, liste });
    }
    const je = m.doppel ? 2 : 1,
      alt = m.stand?.l || {},
      stand = {
        zeit: new Date().toISOString(),
        doppel: m.doppel,
        reg,
        l: Object.fromEntries(liste.map(x => [x.id, merke(x, dateien.get(x.id)?.marken || alt[x.id]?.s)]))
      };
    // Vom geänderten Plan kommen nur die Blätter, auf denen etwas anders ist
    if (!alles) {
      for (const x of u.ersetzt) {
        const { marken, q } = dateien.get(x.id),
          vorher = alt[x.id].s;
        x.blaetter =
          vorher && m.stand.doppel === m.doppel
            ? blattVergleich(vorher, marken, je)
            : { welche: q.getPageIndices(), text: 'alle' };
      }
      const gleich = u.ersetzt.filter(x => !x.blaetter.text);
      u.ersetzt = u.ersetzt.filter(x => x.blaetter.text);
      u.nurVorblatt.push(...gleich.filter(x => alt[x.id].v !== x.vorblatt));
    }
    if (alles ? !liste.length : !anzahl(u)) return { leer: true, weg, stand: !alles && stand };
    halt();
    schritt('Verzeichnis und Register werden erstellt …', 0.82);
    const V = vorlagen(m, reg, liste, einst.org, logo, stand.zeit),
      teile = alles
        ? [{ html: V.deck() }, { id: 'inhalt', html: V.verzeichnis() }]
        : [{ html: V.aenderungen(u) }, ...(liste.length ? [{ id: 'inhalt', html: V.verzeichnis() }] : [])];
    for (const a of reg) {
      const da = liste.filter(x => x.art === a);
      if (!da.length) continue;
      if (
        alles ||
        u.reg.includes(a) ||
        (!m.stand.ab && !Object.values(m.stand.l).some(x => x.reg === reg.indexOf(a) + 1))
      )
        teile.push({ html: V.register(a) });
      for (const x of da) {
        const ganz = alles || u.neu.includes(x),
          welche = ganz ? dateien.get(x.id).q.getPageIndices() : (u.ersetzt.includes(x) && x.blaetter.welche) || [],
          // Ein Vorblatt, das noch stimmt, bleibt im Ordner
          vorblatt =
            x.siehe.length &&
            (ganz || u.nurVorblatt.includes(x) || (u.ersetzt.includes(x) && alt[x.id].v !== x.vorblatt));
        if (welche.length || vorblatt) teile.push({ id: x.id, html: vorblatt ? V.vorblatt(x) : [], plan: x, welche });
      }
    }
    // Alle eigenen Blätter in einem Durchgang drucken, danach auf ihre Plätze verteilen
    const blaetter = teile.flatMap(t => t.html),
      vorn = await PDFDocument.load(
        new Uint8Array(
          await auftrag('drucken', await druckseite(a4(blaetter.join('')), { org: einst.org, css: CSS, wurzel: '' }))
        )
      );
    if (vorn.getPageCount() !== blaetter.length) throw new Error('Das Verzeichnis lässt sich nicht richtig aufteilen.');
    const aus = await PDFDocument.create(),
      eigene = await aus.copyPages(vorn, vorn.getPageIndices()),
      ziele = new Map();
    let k = 0;
    for (const [i, t] of teile.entries()) {
      halt();
      schritt('Das PDF wird zusammengestellt …', 0.85 + (i / teile.length) * 0.1);
      // Jeder Teil beginnt auf einer Vorderseite, sonst lässt er sich später nicht einzeln ersetzen
      const seiten = eigene.slice(k, (k += t.html.length));
      if (t.welche?.length) {
        const { q } = dateien.get(t.plan.id);
        linksKuerzen(q, t.welche);
        const s = await aus.copyPages(q, t.welche);
        dateien.delete(t.plan.id);
        seitenLinks(q, s, t.welche);
        // Der Plan selbst beginnt nach dem Vorblatt wieder vorn
        if (m.doppel && seiten.length % 2) seiten.push(null);
        seiten.push(...s);
      }
      if (!seiten.length) continue;
      if (m.doppel && aus.getPageCount() % 2) aus.addPage([595.28, 841.89]);
      if (t.id) ziele.set(t.id, seiten[0]);
      for (const s of seiten) s ? aus.addPage(s) : aus.addPage([595.28, 841.89]);
    }
    for (const s of eigene) {
      const a = s.node.Annots();
      if (!a) continue;
      for (let i = a.size() - 1; i >= 0; i--) {
        const n = a.lookup(i),
          uri = n?.lookup(PDFName.of('A'))?.lookup?.(PDFName.of('URI'));
        if (!(uri instanceof PDFString || uri instanceof PDFHexString) || !uri.decodeText().startsWith(ZIEL)) continue;
        const z = ziele.get(decodeURIComponent(uri.decodeText().slice(ZIEL.length)));
        // Bei «Nur Änderungen» liegt das Ziel nicht immer bei
        if (!z) {
          a.remove(i);
          continue;
        }
        n.delete(PDFName.of('A'));
        n.set(PDFName.of('Dest'), aus.context.obj([z.ref, PDFName.of('Fit')]));
      }
    }
    aus.setTitle(ganzerName(m) + (alles ? '' : ', Änderungen'));
    aus.setCreator('Plan118');
    aus.setProducer('Plan118');
    schritt('Das PDF wird gespeichert …', 0.96);
    const pdf = await aus.save();
    return {
      pdf,
      weg,
      u,
      seiten: aus.getPageCount(),
      stand
    };
  }
  const CSS =
    'a{color:inherit;text-decoration:underline;text-underline-offset:2px}.inhalt h2{margin:26px 0 6px;font-size:34px;line-height:1.1}.gross{margin:0 0 26px;font-size:17px}.fest{table-layout:fixed}.fest td{overflow:hidden;white-space:nowrap;text-overflow:ellipsis}.zurueck{font-size:16px;font-weight:500}';

  async function erstellen(m, art) {
    if (laeuft) throw new Error('Es wird gerade ein Ordner erstellt. Bitte warten.');
    const tag = heute(),
      datei = await auftrag(
        'dateiBeginnen',
        'Wo soll das PDF gespeichert werden?',
        `${ganzerName(m)
          .replace(/[\\/:*?"<>|]/g, ' ')
          .trim()}${art === 'alles' ? '' : ' Änderungen'} ${tag}.pdf`
      );
    if (!datei) return;
    laeuft = { id: m.id, text: 'Die Pläne werden gelesen …', teil: 0, abbruch: false };
    zeichnen();
    let fertig = false;
    try {
      vorrat = await vorratLesen();
      const r = await bauen(m, art, (text, teil) => {
        Object.assign(laeuft, { text, teil });
        fortschritt();
      });
      if (r.leer) {
        // Neu veröffentlicht, aber auf dem Papier gleich
        if (r.stand)
          await aendern(l => {
            const x = suche(l, m);
            if (x?.stand?.zeit && x.stand.zeit === m.stand.zeit) x.stand = { ...r.stand, zeit: x.stand.zeit };
          });
        melde(
          art === 'alles'
            ? 'Dafür ist noch nichts veröffentlicht.'
            : 'Der Ordner ist aktuell, es gibt nichts zu drucken.'
        );
        return;
      }
      for (let i = 0; i < r.pdf.length; i += STUECK)
        await auftrag('dateiSchreiben', datei.id, r.pdf.slice(i, i + STUECK));
      await auftrag('dateiFertig', datei.id);
      fertig = true;
      await aendern(l => {
        const x = suche(l, m);
        if (x) x.offen = r.stand;
      });
      laeuft = null;
      zeichnen();
      if (await fertigZeigen(datei, r)) await eingelegt(m, r.stand.zeit);
    } catch (e) {
      if (e.name !== 'AbortError') throw e;
      melde('Abgebrochen.');
    } finally {
      laeuft = null;
      if (!fertig) await auftrag('dateiVerwerfen', datei.id).catch(e => console.warn(e));
      zeichnen();
    }
  }
  const fertigZeigen = (datei, r) =>
    dialog(
      el(
        'div',
        { className: 'stapel eng' },
        el('h2', {}, 'Das PDF ist bereit'),
        el('p', {}, `${datei.name}, ${r.seiten} Seiten`),
        !!r.weg.length &&
          el(
            'p',
            { className: 'klein' },
            `Nicht dabei: ${r.weg.map(x => `${x.nr} ${x.name} (${x.grund})`).join(', ')}.`
          ),
        el(
          'p',
          {},
          'Sind die Blätter gedruckt und im Ordner? Erst dann gilt der neue Stand. Du kannst das auch später bestätigen.'
        )
      ),
      zu =>
        el(
          'div',
          { className: 'zeile', style: 'margin-top:24px' },
          knopf('Im Ordner zeigen', () => auftrag('dateiZeigen', datei.id)),
          el('div', { className: 'sp' }),
          el('button', { type: 'button', onclick: () => zu(false) }, 'Später'),
          el('button', { type: 'button', className: 'haupt', onclick: () => zu(true) }, 'Gedruckt und eingelegt')
        )
    );

  /* ---------- Seite ---------- */
  const fehltText = l =>
    `Gewählt, aber noch nicht veröffentlicht: ${l
      .slice(0, 12)
      .map(p => p.nr)
      .join(', ')}${l.length > 12 ? ` und ${l.length - 12} weitere` : ''}. Nach dem Veröffentlichen kommen sie dazu.`;
  // vorwahl: Pläne, die in der Liste eines Werkzeugs markiert sind, {arten, wahl}
  async function bearbeiten(m, vorwahl) {
    const neu = !m,
      d = structuredClone(
        m || {
          id: crypto.randomUUID().slice(0, 8),
          name: '',
          orte: [],
          arten: ARTEN.slice(0, 3),
          anhaenge: true,
          doppel: true,
          ordner: [{ id: crypto.randomUUID().slice(0, 8), name: '' }],
          ...(vorwahl && { ...vorwahl, nurWahl: true })
        }
      ),
      orte = vorrat.orte,
      name = el('input', { value: d.name, maxLength: 60, placeholder: 'zum Beispiel eine Ortschaft' }),
      ordnerFelder = el('div', { className: 'stapel eng' }),
      umschalten = (liste, x) => an => {
        d[liste] = an ? [...d[liste], x] : d[liste].filter(y => y !== x);
        wahlZeigen();
      },
      wahlFelder = el('div', { className: 'stapel eng' }),
      ortFelder = el('div', { className: 'stapel eng' });
    d.orte = d.orte.map(o => orte.find(x => gleicherOrt(x, o)) || o);
    d.wahl ??= {};
    const arten = () => ARTEN.filter(a => d.arten.includes(a));
    // Je Register, wie viel davon hineinkommt
    function wahlZeigen() {
      const alle = planListe(d, arten(), vorrat),
        fehlt = alle.filter(p => !p.x);
      ortFelder.hidden = !!d.nurWahl;
      wahlFelder.replaceChildren(
        el(
          'small',
          {},
          d.nurWahl
            ? 'Neue Pläne kommen nicht von selbst dazu.'
            : 'Hier lassen sich einzelne Pläne und Konzepte weglassen oder dazunehmen.'
        ),
        ...arten().flatMap(a => {
          const l = alle.filter(p => p.x && p.art === a).map(p => gehoert(d, a, p.x)),
            offen = l.filter(z => z.unklar && !z.vonHand).length;
          return l.length
            ? [
                el(
                  'span',
                  {},
                  `${nameVon(a)}: ${l.filter(z => z.dabei).length} von ${l.length}${offen ? `, ${offen} ohne Ortschaft` : ''}`
                )
              ]
            : [];
        }),
        fehlt.length ? el('span', {}, fehltText(fehlt)) : '',
        el(
          'div',
          { className: 'zeile' },
          knopf(
            'Pläne wählen …',
            async () => {
              await plaeneWaehlen(d, arten(), vorrat, gehoert, nameVon);
              wahlZeigen();
            },
            { disabled: !alle.length }
          )
        )
      );
    }
    ortFelder.append(
      el('b', {}, 'Ortschaften'),
      el('small', {}, 'Es kommt nur hinein, was dort gilt. Ohne Auswahl kommt alles hinein.'),
      ...orte.map(o => haken(o, d.orte.includes(o), umschalten('orte', o)))
    );
    const inhaltWahl = (text, an) =>
      el(
        'label',
        { className: 'ck' },
        el('input', {
          type: 'radio',
          name: 'inhalt',
          checked: !!d.nurWahl === an,
          onchange() {
            d.nurWahl = an;
            wahlZeigen();
          }
        }),
        text
      );
    wahlZeigen();
    const ordnerZeigen = (letztes = false) => {
      ordnerFelder.replaceChildren(
        ...d.ordner.map((x, i) => {
          const e = el('input', {
            value: x.name,
            maxLength: 40,
            ariaLabel: `Ordner ${i + 1}`,
            placeholder: 'zum Beispiel TLF, KLF oder Zentrale'
          });
          e.oninput = () => (x.name = e.value);
          return el(
            'div',
            { className: 'zeile ordnername' },
            e,
            el(
              'button',
              {
                type: 'button',
                ariaLabel: `Ordner ${i + 1} entfernen`,
                disabled: d.ordner.length === 1,
                onclick: () => {
                  d.ordner.splice(i, 1);
                  ordnerZeigen();
                }
              },
              '×'
            )
          );
        }),
        el(
          'button',
          {
            type: 'button',
            onclick: () => {
              d.ordner.push({ id: crypto.randomUUID().slice(0, 8), name: '' });
              ordnerZeigen(true);
            }
          },
          '+ Ordner'
        )
      );
      if (letztes) [...ordnerFelder.querySelectorAll('input')].at(-1).focus();
    };
    ordnerZeigen();
    const ok = await dialog(
      el(
        'div',
        { className: 'stapel eng' },
        el('h2', {}, neu ? 'Neues Dossier' : 'Dossier anpassen'),
        feld('Name', name),
        el('b', {}, 'Ordner'),
        el(
          'small',
          {},
          'Das gleiche Dossier für mehrere Fahrzeuge oder Standorte. Jeder Ordner wird für sich gedruckt und aktualisiert.'
        ),
        ordnerFelder,
        el('b', {}, 'Register'),
        ...ARTEN.map(a => haken(nameVon(a), d.arten.includes(a), umschalten('arten', a))),
        el('b', {}, 'Inhalt'),
        inhaltWahl('Alle Pläne, auf Wunsch nach Ortschaft', false),
        inhaltWahl('Nur ausgewählte Pläne', true),
        ortFelder,
        el('b', {}, 'Genaue Auswahl'),
        wahlFelder,
        el('b', {}, 'Druck'),
        haken('Einsatzpläne mit allen Anhängen', d.anhaenge, an => {
          d.anhaenge = an;
          wahlZeigen();
        }),
        el('small', {}, 'Konzepte und Feuerwehrpläne, die dort schon dabei sind, kommen nicht nochmals separat.'),
        haken('Doppelseitig: jeder Plan beginnt auf einem neuen Blatt', d.doppel, an => (d.doppel = an))
      ),
      zu =>
        el(
          'div',
          { className: 'zeile', style: 'margin-top:24px' },
          el('div', { className: 'sp' }),
          el('button', { type: 'button', onclick: () => zu(false) }, 'Abbrechen'),
          el(
            'button',
            {
              type: 'button',
              className: 'haupt',
              onclick: () => {
                d.name = name.value.trim();
                if (!d.name) return name.focus();
                if (!d.arten.length) return melde('Bitte mindestens ein Register wählen.', true);
                if (d.nurWahl && !planListe(d, arten(), vorrat).some(p => d.wahl[p.id]))
                  return melde('Bitte mindestens einen Plan wählen.', true);
                for (const x of d.ordner) x.name = x.name.trim();
                const namen = d.ordner.map(x => x.name.toLowerCase());
                if (namen.length > 1 && (namen.includes('') || new Set(namen).size < namen.length))
                  return melde('Bitte jedem Ordner einen eigenen Namen geben.', true);
                zu(true);
              }
            },
            'Speichern'
          )
        )
    );
    if (!ok) return;
    const weg = (m?.ordner || []).filter(x => !d.ordner.some(y => y.id === x.id));
    if (
      weg.some(x => x.stand) &&
      !(await frage(
        `${weg.map(x => `«${x.name || 'Ohne Namen'}»`).join(' und ')} entfernen?`,
        'Plan118 weiss danach nicht mehr, was in diesem Ordner liegt.',
        'Entfernen'
      ))
    )
      return;
    await aendern(l => {
      const i = l.findIndex(x => x.id === d.id);
      if (i < 0) return l.push(d);
      // Den Druckstand kann inzwischen jemand anderes nachgeführt haben
      const da = new Map(l[i].ordner.map(x => [x.id, x]));
      l[i] = { ...d, ordner: d.ordner.map(x => ({ ...(da.get(x.id) || x), name: x.name })) };
    });
    zeichnen();
    await verlaufWeg(weg);
  }
  async function loeschen(m) {
    if (
      !(await frage(
        `«${m.name}» löschen?`,
        'Die Pläne und fertige PDF bleiben. Plan118 weiss danach nicht mehr, was in den Ordnern liegt.',
        'Löschen'
      ))
    )
      return;
    await aendern(l => l.splice(0, l.length, ...l.filter(x => x.id !== m.id)));
    zeichnen();
    await verlaufWeg(m.ordner);
  }
  const fortschritt = () => {
    const t = $('mp-text');
    if (!t) return;
    t.textContent = laeuft.text;
    $('mp-balken').value = laeuft.teil;
  };
  function karte(m) {
    const i = vorrat && inhalt(m),
      zahl =
        i &&
        i.reg
          .map(a => [i.liste.filter(x => x.art === a).length, a === 'hochwasser' ? 'Blätter Hochwasser' : nameVon(a)])
          .filter(([n]) => n)
          .map(x => x.join(' '))
          .join(', '),
      unklar = i
        ? new Set(
            i.liste
              .filter(x => (z => z.unklar && !z.vonHand)(gehoert(m, x.art, x)))
              .map(x => (x.art === 'einsatzkonzept' ? x.nr : `${x.nr} ${x.name}`))
          )
        : new Set(),
      fehlt = i ? planListe(m, i.reg, vorrat).filter(p => !p.x) : [];
    return el(
      'section',
      { className: 'einstkarte stapel eng' },
      el(
        'div',
        { className: 'zeile' },
        el('h2', {}, m.name),
        el('div', { className: 'sp' }),
        knopf('Anpassen', () => bearbeiten(m), { disabled: !vorrat || !!laeuft }),
        knopf('Löschen', () => loeschen(m), { disabled: !!laeuft })
      ),
      el(
        'p',
        {},
        [m.nurWahl ? 'Ausgewählte Pläne' : m.orte.join(', ') || 'Alle Ortschaften', zahl].filter(Boolean).join(': ')
      ),
      fehlt.length > 0 && el('p', { className: 'klein' }, fehltText(fehlt)),
      unklar.size > 0 &&
        el(
          'p',
          { className: 'klein' },
          `Ohne Ortschaft und darum vorerst dabei: ${[...unklar].slice(0, 12).join(', ')}${unklar.size > 12 ? ` und ${unklar.size - 12} weitere` : ''}. Unter «Anpassen», «Pläne wählen» legst du fest, was hineingehört.`
        ),
      ...m.ordner.map(x => ordnerZeile(papierordner(m, x), i))
    );
  }
  function ordnerZeile(m, i) {
    const u = i && m.stand && unterschied(m, i),
      n = u ? anzahl(u) : 0;
    return el(
      'div',
      { className: 'papierordner stapel eng' },
      m.ordner && el('h3', {}, m.ordner),
      el(
        'p',
        {},
        !m.stand
          ? 'Noch nie gedruckt. '
          : `Im Ordner liegt der Stand vom ${standText(m.stand)}. ${
              !u
                ? ''
                : n
                  ? `Seither ${n === 1 ? '1 Änderung' : n + ' Änderungen'}: ${[
                      [m.stand.ab ? 'neu oder zu ersetzen' : 'neu', u.neu],
                      ['zu ersetzen', u.ersetzt],
                      ['nur das Vorblatt', u.nurVorblatt],
                      ['herauszunehmen', u.raus]
                    ]
                      .filter(x => x[1].length)
                      .map(([t, x]) => `${x.length} ${t}`)
                      .join(', ')}. `
                  : 'Der Ordner ist aktuell. '
            }`,
        !laeuft && knopf(m.stand ? 'Stand ändern' : 'Stand angeben', () => standWaehlen(m), { className: 'link' })
      ),
      m.offen &&
        !laeuft &&
        el(
          'div',
          { className: 'zeile offen' },
          el('span', {}, `PDF vom ${standText(m.offen)}: Liegen die Blätter im Ordner?`),
          el('div', { className: 'sp' }),
          knopf('Gedruckt und eingelegt', () => eingelegt(m, m.offen.zeit))
        ),
      laeuft?.id === m.id
        ? el(
            'div',
            { className: 'stapel eng', role: 'status' },
            el('span', { id: 'mp-text' }, laeuft.text),
            el('progress', { id: 'mp-balken', max: 1, value: laeuft.teil }),
            el(
              'div',
              { className: 'zeile' },
              el('button', { type: 'button', onclick: () => (laeuft.abbruch = true) }, 'Abbrechen')
            )
          )
        : el(
            'div',
            { className: 'zeile' },
            knopf('Alles drucken', () => erstellen(m, 'alles'), {
              className: m.stand ? '' : 'haupt',
              disabled: !vorrat || !!laeuft
            }),
            m.stand &&
              knopf('Nur Änderungen', () => erstellen(m, 'neu'), {
                className: 'haupt',
                disabled: !vorrat || !!laeuft || !n
              })
          )
    );
  }
  function zeichnen() {
    if (Huelle.seite !== 'mappe') return;
    $('mappe').replaceChildren(
      el(
        'header',
        { className: 'seitenkopf' },
        el(
          'div',
          {},
          el('h1', {}, 'Ordner drucken'),
          el('p', {}, 'Alle veröffentlichten Pläne auf Papier, mit Register und Verweisen')
        ),
        el(
          'div',
          { className: 'kopf-ende', style: 'margin-left:auto' },
          knopf('Neues Dossier', () => bearbeiten(), { className: 'haupt', disabled: !vorrat })
        )
      ),
      el(
        'div',
        { className: 'mappen stapel' },
        ...(l.length
          ? l.map(karte)
          : [
              el(
                'section',
                { className: 'einstkarte stapel eng' },
                el('h2', {}, 'Noch kein Dossier'),
                el(
                  'p',
                  {},
                  'Ein Dossier legt fest, was hineinkommt, zum Beispiel alle Pläne einer Ortschaft oder nur ausgewählte. Darunter führst du beliebig viele Ordner auf Papier, zum Beispiel pro Fahrzeug. Plan118 erstellt daraus ein PDF mit Deckblatt, Inhaltsverzeichnis und Trennblättern. Es merkt sich, was in jedem Ordner liegt, und druckt beim nächsten Mal auf Wunsch nur die Änderungen.'
                )
              )
            ])
      )
    );
  }
  async function zeige() {
    if (laeuft) return zeichnen();
    vorrat = null;
    // Die Knöpfe vom letzten Besuch sofort sperren, sie arbeiten mit dem alten Stand
    if (l.length) zeichnen();
    await lesen();
    zeichnen();
    vorrat = await vorratLesen();
    zeichnen();
  }
  return {
    zeige: () => lauf(zeige)(),
    // Aus der Liste eines Werkzeugs: Dossier mit den markierten Plänen
    async neu(art, schluessel) {
      if (laeuft) throw new Error('Ein Ordner wird gerade erstellt. Bitte warten oder abbrechen.');
      await Huelle.zeige('mappe');
      if (vorrat && Huelle.seite === 'mappe')
        await bearbeiten(null, { arten: [art], wahl: Object.fromEntries(schluessel.map(s => [`${art}:${s}`, true])) });
    },
    beschaeftigt: () => laeuft && 'Ein Ordner wird gerade erstellt. Bitte warten oder abbrechen.'
  };
})();
