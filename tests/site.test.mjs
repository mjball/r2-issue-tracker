import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
const load = (...f) => { const g = {}; vm.createContext(g); for (const x of f) vm.runInContext(readFileSync(new URL('../site/' + x, import.meta.url), 'utf8'), g); return g; };
test('every state has one square on the map, and none overlap', () => {
  const { STATES, TILES } = load('centers.js', 'map.js');
  assert.deepEqual(TILES.map(t => t[0]).sort().join(), [...STATES].sort().join()); assert.equal(new Set(TILES.map(t => t[1] + ',' + t[2])).size, TILES.length);
});
