import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
const load = (...f) => { const g = {}; vm.createContext(g); for (const x of f) vm.runInContext(readFileSync(new URL('../site/' + x, import.meta.url), 'utf8'), g); return g; };
test('every state has one square on the map, and none overlap', () => {
  const { STATES, TILES } = load('centers.js', 'map.js');
  assert.deepEqual(TILES.map(t => t[0]).sort().join(), [...STATES].sort().join()); assert.equal(new Set(TILES.map(t => t[1] + ',' + t[2])).size, TILES.length);
});
test('publishing gives every style and script a new address', () => {
  const dir = mkdtempSync(tmpdir() + '/r2it-'); cpSync(new URL('../site', import.meta.url), dir, { recursive: true });
  execFileSync(process.execPath, [fileURLToPath(new URL('../scripts/stamp.mjs', import.meta.url)), '12-1', dir]);
  for (const f of ['index.html', 'report.html']) { const s = readFileSync(`${dir}/${f}`, 'utf8'); assert.doesNotMatch(s, /(src|href)="[\w-]+\.(js|css)"/); assert.match(s, /<html data-version="12-1" /); }
  assert.equal(readFileSync(`${dir}/version.txt`, 'utf8'), '12-1\n'); rmSync(dir, { recursive: true });
});

test('every issue a report can have is in the field guide', () => {
  const g = load('rules.js', 'plates.js'), { ISSUES, GROUPS } = g.R2Rules ?? g;
  for (const k of ISSUES.filter(k => !['Other', 'No problems'].includes(k))) {
    assert.equal(g.TEXT[k]?.length, 3, k); const p = g.PLATES[k];
    assert.ok(p && p.spot.length === 2 && p.call[0][3], k); for (const f of [p.art, p.art + '-s']) assert.ok(existsSync(new URL(`../site/art/${f}.webp`, import.meta.url)), f);
  }
  for (const k in g.TEXT) assert.ok(ISSUES.includes(k), k);
  for (const k in g.ALIKE) assert.ok(g.TEXT[g.ALIKE[k][0]], k);
});
