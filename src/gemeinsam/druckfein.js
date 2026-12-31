/* global TESTBAU */
// Bildpunkte je Kartenpunkt im Druck. Die Tests rechnen ohne Grafikkarte und zeichnen darum gröber (test/oberflaeche/start.js).
export const druckfein = f => (TESTBAU && globalThis.testFein) || f;
