/* ---------- Ausgefüllte Vorlage lesen ----------
   Plan118 gibt pro Planart eine leere Vorlage mit Anleitung heraus. Eine beliebige KI füllt sie anhand eines Dokuments aus,
   Plan118 liest sie wieder ein. Der Inhalt kommt von aussen: Übernommen wird nur, was hier geprüft ist, alles andere fällt weg und steht als Hinweis da. */
export const ARTEN = {
  einsatzkonzept: 'Einsatzkonzept',
  einsatzplan: 'Einsatzplan',
  feuerwehrplan: 'Feuerwehrplan',
  einsatzinfo: 'Einsatzinformation'
};
const ANLEITUNG = [
  'Das ist eine Vorlage von Plan118, einem Planungsprogramm für Schweizer Feuerwehren. Fülle den Teil «plan» anhand des mitgelieferten Dokuments aus.',
  'Gib die ganze Datei als gültiges JSON mit der Endung .json zurück. Kannst du keine Dateien erstellen, gib sie vollständig in einem einzigen Codeblock aus. Aufbau und Feldnamen bleiben gleich, neue Felder gibt es nicht.',
  'Erfinde nichts. Telefonnummern, Funkkanäle, Mengen, Masse und Namen stehen nur da, wenn sie im Dokument stehen. Was fehlt oder unklar ist, bleibt leer. Nenne die Lücken in deiner Antwort, nicht in der Datei.',
  'Schreibe Deutsch in Schweizer Rechtschreibung (ss statt ß). Kurze Sätze, die man im Einsatz auf einen Blick versteht. Fachbegriffe aus dem Dokument bleiben.',
  'Text mit mehreren Zeilen ist eine Liste, ein Eintrag pro Zeile. Keine Aufzählungszeichen davor, die setzt Plan118.',
  'Lagen sind Schweizer Koordinaten LV95 als [Ost, Nord], zum Beispiel [2672000, 1251000]. Setze sie nur, wenn du die Stelle sicher kennst, sonst bleibt die Liste leer. Zeichnen kann man danach in Plan118.',
  '«auswahl» zeigt, welche Werte erlaubt sind. «beispiele» zeigt den Aufbau einzelner Teile, sie gehören nicht in den Plan.'
];
export const vorlage = (art, { anleitung = [], ...rest }) => ({
  plan118: art,
  fassung: 1,
  anleitung: [...ANLEITUNG, ...anleitung],
  ...rest
});

const istObjekt = v => !!v && typeof v === 'object' && !Array.isArray(v);
// Nicht jede KI gibt eine Datei zurück. Darum geht auch eine Antwort, in der die Vorlage als Codeblock oder zwischen Sätzen steht.
export function dateiLesen(t) {
  const s = t.replace(/^\uFEFF/, '').trim(),
    stellen = [
      s,
      ...[...s.matchAll(/```\w*\s*\n([\s\S]*?)```/g)].map(m => m[1]),
      s.slice(s.indexOf('{'), s.lastIndexOf('}') + 1)
    ],
    gelesen = stellen.flatMap(x => {
      try {
        return [JSON.parse(x)].filter(d => d !== null);
      } catch {
        return [];
      }
    });
  if (!gelesen.length)
    throw new Error('Das lässt sich nicht lesen. Es braucht die ausgefüllte Vorlage, vollständig und als JSON.');
  const d = gelesen.find(d => istObjekt(d) && d.plan118) || gelesen[0];
  if (!istObjekt(d)) throw new Error('Diese Datei ist keine Vorlage von Plan118.');
  return d;
}
export function planTeil(d, art) {
  if (!Object.hasOwn(ARTEN, String(d.plan118)) || !istObjekt(d.plan))
    throw new Error('Diese Datei ist keine Vorlage von Plan118.');
  if (d.plan118 !== art)
    throw new Error(`Das ist eine Vorlage für «${ARTEN[d.plan118]}». Bitte dort importieren, wo diese Pläne sind.`);
  if (d.fassung !== 1) throw new Error('Diese Vorlage braucht eine neuere Fassung von Plan118.');
  return d.plan;
}
export function leser() {
  const hinweise = [],
    hinweis = t => hinweise.includes(t) || hinweise.push(t),
    kurz = v => {
      const s = typeof v === 'string' ? v : JSON.stringify(v);
      return s.length > 40 ? s.slice(0, 39) + '…' : s;
    },
    roh = (v, name) => {
      if (v == null) return '';
      if (['string', 'number'].includes(typeof v)) return String(v);
      if (Array.isArray(v)) return v.map(x => roh(x, name)).join('\n');
      hinweis(`${name}: kein Text, weggelassen`);
      return '';
    };
  const L = {
    hinweise,
    hinweis,
    // Mehrzeiliger Text
    text(v, name, hoechstens = 6000) {
      const t = roh(v, name)
        .replace(/\r\n?/g, '\n')
        .replace(/[\u0000-\u0008\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '')
        .replace(/ß/g, 'ss')
        .trim();
      if (t.length <= hoechstens) return t;
      hinweis(`${name}: zu lang, gekürzt`);
      return t.slice(0, hoechstens);
    },
    zeile: (v, name, hoechstens = 200) => L.text(v, name, hoechstens).replace(/\s*\n\s*/g, ', '),
    objekt(v, name) {
      if (istObjekt(v)) return v;
      if (v != null && v !== '') hinweis(`${name}: falscher Aufbau, weggelassen`);
      return {};
    },
    liste(v, name, hoechstens = 200) {
      if (v == null || v === '') return [];
      if (!Array.isArray(v)) {
        hinweis(`${name}: keine Liste, weggelassen`);
        return [];
      }
      if (v.length > hoechstens) hinweis(`${name}: nur die ersten ${hoechstens} Einträge übernommen`);
      return v.slice(0, hoechstens);
    },
    // Einer der erlaubten Werte, Gross- und Kleinschreibung egal
    wahl(v, name, erlaubt, sonst) {
      if (v == null || v === '') return sonst;
      const w = erlaubt.find(e => e.toLowerCase() === String(v).trim().toLowerCase());
      if (w !== undefined) return w;
      hinweis(`${name}: «${kurz(v)}» gibt es nicht${sonst ? `, eingesetzt ist «${sonst}»` : ', weggelassen'}`);
      return sonst;
    },
    zahl(v, name, von, bis, sonst) {
      if (v == null || v === '') return sonst;
      const n = typeof v === 'number' ? v : typeof v === 'string' ? +v : NaN;
      if (n >= von && n <= bis) return n;
      hinweis(`${name}: «${kurz(v)}» passt nicht, weggelassen`);
      return sonst;
    },
    janein: (v, name, sonst = false) =>
      typeof v === 'boolean' ? v : { Ja: true, Nein: false }[L.wahl(v, name, ['Ja', 'Nein'], sonst ? 'Ja' : 'Nein')],
    // Punkt in LV95 oder null
    ort(v, name) {
      if (v == null || v === '' || (Array.isArray(v) && !v.length)) return null;
      const [e, n] = Array.isArray(v) && v.length === 2 ? v.map(Number) : [];
      if (e > 2480000 && e < 2840000 && n > 1070000 && n < 1300000)
        return [Math.round(e * 10) / 10, Math.round(n * 10) / 10];
      hinweis(`${name}: «${kurz(v)}» ist keine Lage in LV95, weggelassen`);
      return null;
    },
    orte(v, name, mindestens) {
      const l = L.liste(v, name, 500).map(p => L.ort(p, name));
      if (l.length >= mindestens && l.every(Boolean)) return l;
      if (l.length < mindestens) hinweis(`${name}: braucht mindestens ${mindestens} Punkte, weggelassen`);
      return null;
    },
    // 2027-01-11T07:00
    zeit(v, name) {
      const s = L.zeile(v, name);
      if (!s) return '';
      const m = /^(\d{4}-\d\d-\d\d)[T ](\d\d:\d\d)(:\d\d)?$/.exec(s),
        d = m && new Date(`${m[1]}T${m[2]}:00Z`);
      if (d && !isNaN(d) && d.toISOString().startsWith(`${m[1]}T${m[2]}`)) return `${m[1]}T${m[2]}`;
      hinweis(`${name}: «${kurz(s)}» ist kein Zeitpunkt, weggelassen`);
      return '';
    },
    // Nennt Felder, die es in der Vorlage nicht gibt
    nur(o, namen, wo) {
      for (const k of Object.keys(o)) if (!namen.includes(k)) hinweis(`${wo}: Das Feld «${kurz(k)}» gibt es nicht`);
      return o;
    }
  };
  return L;
}
