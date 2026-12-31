'use strict';
const test = require('node:test');
const gleich = require('node:assert/strict');

test('ein zweiter Aufruf wartet auf den ersten, danach geht es wieder', async () => {
  const { einzeln } = await import('../../src/gemeinsam/einzeln.js');
  let n = 0,
    fertig;
  const f = einzeln(async () => {
    n++;
    await new Promise(r => (fertig = r));
    return n;
  });
  const a = f(),
    b = f();
  fertig();
  gleich.deepEqual(await Promise.all([a, b]), [1, 1]);
  const c = f();
  fertig();
  gleich.equal(await c, 2);
});
