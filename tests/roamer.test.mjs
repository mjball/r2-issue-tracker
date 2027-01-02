import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8'), d = JSON.parse(read('site/data/roamer.json'));
test('the Roamer copy is complete, dated and credited', () => {
  assert.equal(d.label, 'R2s on Roamer'); assert.equal(d.source, 'https://evroamer.com/r2'); assert.match(d.taken, /^\d{4}-\d\d-\d\d$/);
  d.weeks.forEach(([w, n], i) => { assert.ok(Number.isInteger(n) && n >= 0, w); if (i) assert.equal(Date.parse(w) - Date.parse(d.weeks[i - 1][0]), 7 * 864e5, w); });
  assert.equal(new Set(d.centers.map(c => c[0])).size, d.centers.length);
  d.centers.forEach(([c, n], i) => { assert.match(c, /, [A-Z]{2}$/); assert.ok(Number.isInteger(n) && n >= 5, c); if (i) assert.ok(n <= d.centers[i - 1][1], c); });
});
test('Roamer totals are never mixed with the reports', () => {
  for (const f of ['site/app.js', 'site/guide.js', ...readdirSync(new URL('../scripts', import.meta.url)).map(f => 'scripts/' + f)]) assert.doesNotMatch(read(f), /roamer/i, f);
  assert.doesNotMatch(read('site/roamer.js'), /reports\.json/);
});
