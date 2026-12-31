/* Signaturen für Auftragsblätter, selbst gezeichnet. Bedeutung wie im Leitfaden «Einsatzplan Hochwasser» des AWEL Kanton Zürich. */
export const ZEICHEN = {
  beobachten: 'Beobachtungsposten',
  warnmarke: 'Markierung',
  'strasse-sperren': 'Strasse sperren',
  'warnung-verkehrsteilnehmer': 'Verkehr warnen',
  objektschutz: 'Objektschutz',
  'wassersperre-fw': 'Wassersperre',
  'wasser-ableiten': 'Wasser ableiten',
  motorspritze: 'Motorspritze',
  'schaufel-pickel': 'Handarbeit',
  maschineneinsatz: 'Maschineneinsatz',
  sammelplatz: 'Sammelplatz',
  fluchtweg: 'Fluchtweg',
  warteraum: 'Warteraum Feuerwehr',
  gleisunterbruch: 'Gleisunterbruch',
  sonderrisiko: 'Besondere Gefahr'
};
export const zeichenAdresse = s => `zeichen/${s}.svg`;
