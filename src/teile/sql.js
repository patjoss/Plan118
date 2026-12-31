/* Liest GeoPackage-Dateien. sql.js wird erst beim ersten Einlesen geladen. */
let bereit;
export const sqlLaden = () => (bereit ??= initSqlJs({ locateFile: () => '../fremd/sql-wasm.wasm' }));
