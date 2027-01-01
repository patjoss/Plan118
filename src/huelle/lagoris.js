/* Schnittstelle für LAGORIS (Einsatzführung, lagoris.ch). LAGORIS liest dieselben Dateien wie die Online-Seite, hat aber ein eigenes Passwort.
   Es entsteht aus dem Kennwort der Online-Seite. Alle Computer mit diesem Kennwort zeigen darum dasselbe an, und ein neues Kennwort sperrt auch LAGORIS aus.
   Auf dem Webserver liegt dafür eine zusätzliche Datei: die Liste der Einsatzpläne und der Schlüssel der Dateien, verschlüsselt mit diesem Passwort. */
const ZEICHEN = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', // 32 Zeichen ohne I, O, 0 und 1
  text = s => new TextEncoder().encode(s);

// 30 Zeichen zu 5 Bit, das errät niemand. Aus dem Passwort lässt sich das Kennwort nicht zurückrechnen.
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
  return [...b.slice(0, 30)]
    .map(x => ZEICHEN[x % 32])
    .join('')
    .replace(/(.{5})(?=.)/g, '$1-');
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
