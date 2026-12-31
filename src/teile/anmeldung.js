/* ---------- Anmeldung bei Kartendiensten ---------- */
export const anmeldeKopf = d =>
  d.user
    ? {
        Authorization:
          'Basic ' + btoa(String.fromCharCode(...new TextEncoder().encode(d.user.trim() + ':' + (d.pass || ''))))
      }
    : {};
// Ohne https kann im gleichen Netz jeder das Passwort mitlesen
export const offenHinweis = d =>
  d.user && /^\s*http:/i.test(d.url || '')
    ? ' Achtung: Die Adresse beginnt mit http, das Passwort wird unverschlüsselt übertragen. Falls der Dienst es kann, bitte https eintragen.'
    : '';
