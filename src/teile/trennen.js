// Lange Wörter an der richtigen Stelle trennen: Der Browser kennt die deutschen Regeln nicht
const FUGE =
  /(?<=[a-zäöü]{2}|^Ab)(?=abzug|achse|achtungs|angriff|anlage|anschluss|bahn|bezug|depot|breitung|dienst|digkeit|digung|entnahme|fahrzeug|gefahr|geschwindigkeit|hilfs|hydrant|klappe|kontakt|kreis|lande|leiter|leitung|lift|lösch|melde|mations|platz|pfeil|posten|punkt|raum|retter|richtung|rettungs|rohr|sammel|schieber|schrankung|schutz|signal|sperre|spritze|stand|stelle|strasse|tableau|voltaik|wehr|werfer|wärtiges|zentrale|zentrum|zerstörung|zone)|(?<=schrif)(?=tung)/g;
export const trennen = name => name.replace(FUGE, '\u00ad');
