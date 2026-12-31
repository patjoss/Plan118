/* ---------- Telefonnummern einheitlich als +41 79 123 45 67 ----------
   Kurzwahlen (118, 144, 1414) und alles, was nicht eindeutig eine Schweizer Nummer ist, bleibt, wie es eingegeben wurde. */
const T = "[\\s'’./-]*",
  NUMMER = new RegExp(
    `(?<!\\d|\\+[\\d\\s()]*)(?:(?:\\+|00)41${T}(?:\\(0\\)|0)?|0)${T}([1-9](?:${T}\\d){8})(?!\\d)`,
    'g'
  );
export const telefonForm = t =>
  String(t || '').replace(NUMMER, (_, roh) => {
    const n = roh.replace(/\D/g, '');
    return /^(800|84\d|90\d)/.test(n)
      ? `+41 ${n.slice(0, 3)} ${n.slice(3, 6)} ${n.slice(6)}`
      : `+41 ${n.slice(0, 2)} ${n.slice(2, 5)} ${n.slice(5, 7)} ${n.slice(7)}`;
  });
// Zum Suchen auch so, wie viele tippen: 079 123 45 67 und 0791234567
export const telefonSuche = t => {
  const form = telefonForm(t),
    hier = form.replace(/\+41 /g, '0');
  return hier === form ? form : [form, hier, hier.replace(/\s/g, '')].join(' ');
};
