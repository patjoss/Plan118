/* Schnittstelle für LAGORIS (Einsatzführung, lagoris.ch). LAGORIS liest dieselben Dateien wie die Online-Seite, hat aber ein eigenes Passwort.
   Plan118 würfelt es, zeigt es einmal und legt es zu den Zugangsdaten in einstellungen.json. So kann jeder Computer hochladen, ohne dass es jemand sieht.
   Ein neues Kennwort der Online-Seite ändert daran nichts.
   Auf dem Webserver liegt dafür eine zusätzliche Datei: die Liste der Einsatzpläne und der Schlüssel der Dateien, verschlüsselt mit diesem Passwort. */
const ZEICHEN = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', // 32 Zeichen ohne I, O, 0 und 1
  text = s => new TextEncoder().encode(s),
  // 30 Zeichen zu 5 Bit, das errät niemand
  inGruppen = b =>
    [...b]
      .map(x => ZEICHEN[x % 32])
      .join('')
      .replace(/(.{5})(?=.)/g, '$1-');

export const neuesPasswort = () => inGruppen(crypto.getRandomValues(new Uint8Array(30)));

/* Welches Passwort gilt? Leer heisst: keines.
   lagorisSeit steht da, sobald es ein eigenes gibt. Fehlt das Passwort trotzdem, ging es mit dem Kennwort der Organisation verloren. */
export const geltendes = async (o, kennwort, runden) =>
  !o?.lagoris
    ? ''
    : o.lagorisPasswort || (o.lagorisSeit === undefined ? lagorisPasswort(kennwort, o.salz, runden) : '');

// Bis 1.3.0-dev.3 entstand es aus dem Kennwort der Online-Seite. Das gilt weiter, bis jemand ein neues erstellt.
export async function lagorisPasswort(kennwort, salz, runden) {
  const roh = await crypto.subtle.importKey('raw', text(kennwort.normalize('NFC')), 'PBKDF2', false, ['deriveBits']),
    s = Uint8Array.from(atob(salz), c => c.charCodeAt(0)),
    b = new Uint8Array(
      await crypto.subtle.deriveBits(
        { name: 'PBKDF2', hash: 'SHA-256', salt: new Uint8Array([...s, ...text('lagoris')]), iterations: runden },
        roh,
        256
      )
    );
  return inGruppen(b.slice(0, 30));
}

/* Was LAGORIS über die Einsatzpläne wissen muss. V: Einträge der Online-Seite mit ihren Dateien.
   Das Dossier steht zuerst. Ist es LAGORIS zu gross, nimmt es den Einsatzplan. */
export const lagorisListe = V =>
  V.filter(x => x.gruppe === 'Einsatzpläne').map(x => ({
    id: x.id,
    nr: x.nr,
    name: x.name,
    adressen: x.adressen,
    ort: x.ort,
    pos: x.pos || null,
    fassung: x.fassung,
    datum: x.datum,
    dateien: ['dossier', 'plan'].flatMap(art =>
      x.pdf.filter(p => p.art === art).map(p => ({ art, datei: p.datei, gross: p.gross }))
    )
  }));
