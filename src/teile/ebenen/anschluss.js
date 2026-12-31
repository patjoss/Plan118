/* Was das Werkzeug den Kartenebenen liefert. Ohne eigene Importe, damit es beim Start in jeder Reihenfolge bereitsteht. */
export const EB = {
  lies: async () => null,
  schreibe: async () => {},
  geaendert() {},
  dienste: async l => l,
  gebiet: () => null
};
