/* Kennwort der Online-Seite: Vorschlag und Prüfung.
   Die verschlüsselten Dateien liegen offen im Internet. Wer sie kopiert, kann beliebig oft raten, darum muss das Kennwort viel aushalten. */
const MIN = 16, // Zeichen
  VERSCHIEDEN = 8, // verschiedene Zeichen
  ANZAHL = 6; // Wörter im Vorschlag
const WORTE =
  'Abend Acker Adler Ahorn Ampel Anker Apfel Arena Atlas Auster Balken Balkon Ballon Banane Basar Becher Beere Biber Biene Birke Birne Blume Boden Bogen Bohne Brief Brille Brosche Brunnen Butter Dachs Dampf Distel Donner Dorf Drache Eiche Eimer Eisen Elster Ente Erbse Esel Eule Fackel Faden Falke Farbe Farn Feder Feige Felsen Fenster Ferien Fichte Finger Fisch Flasche Flocke Fluss Forelle Frosch Fuchs Gabel Garten Geige Gemse Gipfel Giraffe Glocke Gondel Gurke Hafen Hafer Hagel Hammer Handschuh Hase Haube Hecht Heidel Herbst Himmel Hirsch Hobel Holz Honig Hummel Igel Insel Jacke Jaguar Kabel Kaffee Kamin Kamel Kanne Karotte Kasten Katze Keller Kerze Kessel Kette Kiefer Kirsche Kissen Klee Koffer Kompass Korb Kragen Krebs Kreide Krone Kuchen Kugel Kupfer Lampe Laterne Laub Lawine Leiter Lerche Linde Linse Luchs Magnet Mantel Marder Marmor Mauer Melone Messer Mohn Mond Moos Morgen Motor Mulde Muschel Nadel Nagel Nebel Nelke Nuss Ofen Olive Orange Orgel Otter Paddel Palme Papier Pappel Pfanne Pfeffer Pfirsich Pflaume Pilz Pinsel Planet Pokal Pudel Quelle Rabe Rakete Regen Reh Reifen Ring Roggen Rose Rucksack Ruder Sattel Schaf Schaufel Schere Schiff Schilf Schlitten Schnee Schraube Segel Seife Sichel Silber Socke Sommer Sonne Spaten Specht Spiegel Spinat Stein Stern Stiefel Storch Strand Strauss Stuhl Tanne Tasse Teich Teller Tiger Tisch Tomate Traube Treppe Trommel Tulpe Tunnel Turm Uhr Ulme Vase Veilchen Vogel Vulkan Wagen Wald Walnuss Wasser Weide Weizen Welle Wiese Winter Wolke Wolle Wurzel Zange Zaun Zebra Zelt Ziege Zimt Zirkel Zitrone Zucker Zwiebel'.split(
    ' '
  );
// Steht auf jeder Liste, die jemand zuerst durchprobiert
const ALLERWELT = ['118', 'feuerwehr', 'einsatzplan', 'kennwort', 'passwort', 'qwertz', '12345'];

const FUELLWORT = /^(der|die|das|und|für|von|am|an|im|in|bei|ob)$/i;

// Ohne Umlaute, Akzente und Trennzeichen, damit «Zürich», «Zuerich» und «z-u-r-i-c-h» gleich gelten
const glatt = t =>
    String(t || '')
      .toLowerCase()
      .replace(/ß/g, 'ss')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/([aou])e/g, '$1')
      .replace(/[^\p{L}\d]/gu, ''),
  teile = t =>
    String(t || '')
      .split(/[^\p{L}\d]+/u)
      .filter(Boolean);

/* Warum taugt das Kennwort nicht? Leer heisst: Es ist gut. org ist der Name der Organisation, orte sind «8999 Untermusterwil» usw. */
export function mangel(kw, { org = '', orte = [] } = {}) {
  if (kw.length < MIN) return `Das Kennwort braucht mindestens ${MIN} Zeichen.`;
  if (new Set(kw.toLowerCase()).size < VERSCHIEDEN) return 'Das Kennwort besteht aus zu wenig verschiedenen Zeichen.';
  const ganz = glatt(kw),
    worte = teile(kw).map(glatt),
    // Kurze Namen wie «Au» oder «Wil» stecken in vielen Wörtern. Sie zählen nur für sich allein, auch mit einer Zahl daran.
    drin = w =>
      w && (w.length < 4 && !/^\d+$/.test(w) ? worte.some(x => x.replace(/\d+/g, '') === w) : ganz.includes(w)),
    genannt = l => l.find(w => w.length > 1 && !FUELLWORT.test(w) && drin(glatt(w)));
  const f = genannt(teile(org)) || genannt(orte.flatMap(teile)) || genannt(ALLERWELT);
  return f
    ? `Das Kennwort enthält «${f}». Name der Organisation, Ortschaft, Postleitzahl, 118 und ähnlich Naheliegendes probiert man zuerst aus.`
    : '';
}

// Gleichmässig gezogen, ohne Rest
const wuerfel = n => {
  const g = 2 ** 32 - (2 ** 32 % n);
  for (;;) {
    const [z] = crypto.getRandomValues(new Uint32Array(1));
    if (z < g) return z % n;
  }
};
export function vorschlag(wer) {
  for (;;) {
    const kw = [...Array.from({ length: ANZAHL }, () => WORTE[wuerfel(WORTE.length)]), String(10 + wuerfel(90))].join(
      '-'
    );
    if (!mangel(kw, wer)) return kw;
  }
}
