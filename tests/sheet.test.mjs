// Runs the real sheet script against a small stand-in for Google's services.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { toEntries } from '../scripts/build.mjs';

function start() {
  const grid = [], props = {};
  const sh = {
    getRange: (r, c, n = 1) => { const o = { setValues(v) { v.forEach((l, i) => grid[r - 1 + i] = [...l]); return o; }, setFontWeight: () => o, setNumberFormat: () => o, setDataValidation: () => o }; return o; },
    setFrozenRows() {}, getMaxRows: () => 1000, getLastRow: () => grid.length, insertRowsAfter() {}, getDataRange: () => ({ getDisplayValues: () => grid.map(l => [...l]) }),
  };
  const rule = { requireValueInList: () => rule, build: () => ({}) };
  const g = {
    SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: () => sh, insertSheet: () => sh }), newDataValidation: () => rule },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] ?? null, setProperty: (k, v) => props[k] = v }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) }, Logger: { log() {} }, console: { error() {} },
    Utilities: { getUuid: randomUUID, formatDate: () => '2027-01-02' },
    ContentService: { MimeType: { JSON: 1 }, createTextOutput: t => ({ setMimeType: () => JSON.parse(t) }) },
  };
  vm.createContext(g);
  for (const f of ['Rules', 'Code']) vm.runInContext(readFileSync(new URL(`../sheet/${f}.gs`, import.meta.url), 'utf8'), g);
  g.setup();
  const col = n => grid[0].indexOf(n);
  return { grid, token: props.TOKEN, get: () => g.doGet().rows, post: o => g.doPost({ postData: { contents: typeof o === 'string' ? o : JSON.stringify(o) } }),
    cell: (i, n, v) => v === undefined ? grid[i][col(n)] : (grid[i][col(n)] = v) };
}
const own = (over = {}, seconds = 30) => ({ action: 'report', seconds, row: { source: 'Owner', issue: 'Window separation', state: 'CO', vin6: '022123', email: 'me@example.com', note: 'Window dropped', ...over } });
const n = { id: 'N11784687', source: 'NHTSA', source_id: '11784687', issue: 'Window separation', state: 'CO', city: 'Westminster', issue_date: '2026-12-10' };

test('nothing is public until approved, and private details never leave', () => {
  const s = start(); assert.equal(s.post(own()).ok, true); assert.equal(s.get().length, 0);
  s.cell(1, 'status', 'Approved'); const [r] = s.get();
  assert.equal(r.vin_range, '22,000s'); assert.ok(!/022123|example\.com/.test(JSON.stringify(r)));
  assert.deepEqual(['vin6', 'vin11', 'email', 'nhtsa_id'].filter(k => k in r), []);
});
test('same car and issue joins one entry; a second issue does not', () => {
  const s = start(); s.post(own()); s.post(own({ note: 'again' })); s.post(own({ issue: 'Brakes' }));
  for (const i of [1, 2, 3]) s.cell(i, 'status', 'Approved');
  const e = toEntries(s.get()); assert.equal(e.length, 2); assert.equal(e[0].car, e[1].car); assert.equal(e.find(x => x.issue === 'Window separation').sources.length, 2);
});
test('the Colorado window car ends up as one entry', () => {
  const s = start(), load = () => s.post({ action: 'import', token: s.token, rows: [n] });
  assert.equal(load().added, 1); assert.equal(load().added, 0);
  s.post(own({ nhtsa_id: '11784687' }));
  s.post({ action: 'report', seconds: 30, row: { source: 'Post', issue: 'Window separation', state: 'CO', issue_date: '2026-12-10', url: 'https://www.rivianforums.com/forum/threads/x.1/' } });
  assert.equal(s.cell(3, 'maybe_same_as'), 'N11784687');
  s.cell(3, 'entry', 'N11784687'); // what the reviewer does
  s.cell(2, 'status', 'Approved'); s.cell(3, 'status', 'Approved');
  const e = toEntries(s.get()); assert.equal(e.length, 1); assert.equal(e[0].sources.length, 3); assert.equal(e[0].maybe_same_as, '');
});
test('a reviewer edit survives the next import', () => {
  const s = start(), load = () => s.post({ action: 'import', token: s.token, rows: [n] }); load(); s.cell(1, 'issue', 'Other'); load(); assert.equal(s.get()[0].issue, 'Other');
});
test('the same post is not stored twice', () => {
  const s = start(), p = u => s.post({ action: 'report', seconds: 30, row: { source: 'Post', issue: 'Window separation', state: 'CO', url: u } });
  p('https://www.reddit.com/r/RivianR2/comments/a/b/?x=1'); assert.equal(p('https://old.reddit.com/r/RivianR2/comments/a/b').kind, 'same'); assert.equal(s.grid.length, 2);
});
test('contact details and tracking never reach public text, and odd links cannot break the page', () => {
  const s = start(); s.post(own({ note: 'Call 303-555-0147 or me@example.com, VIN 7PDSGABA1TN012345 \u202e' }));
  assert.equal(s.cell(1, 'note'), 'Call [phone removed] or [email removed], VIN [VIN removed]');
  const p = url => s.post({ action: 'report', seconds: 30, row: { source: 'Post', issue: 'Window separation', state: 'CO', url } });
  for (const bad of ['https://[x/', 'https://1.2.3.999/a', 'https://a@evil.com/', 'javascript:alert(1)', 'http://x.com/a']) assert.equal(p(bad).ok, false, bad);
  p('https://www.facebook.com/permalink.php?story_fbid=1&id=2&fbclid=me'); assert.equal(s.cell(2, 'url'), 'https://www.facebook.com/permalink.php?story_fbid=1&id=2'.replace('story_fbid=1&id=2', 'id=2&story_fbid=1'));
  assert.equal(p('https://www.facebook.com/permalink.php?story_fbid=9&id=2').kind, 'new'); assert.equal(s.grid.length, 4);
});
test('a borrowed NHTSA number from another state does not join that complaint', () => {
  const s = start(); s.post({ action: 'import', token: s.token, rows: [n] }); s.post(own({ nhtsa_id: '11784687', state: 'TX' })); assert.notEqual(s.cell(2, 'entry'), 'N11784687');
});
test('bad requests are refused', () => {
  const s = start();
  assert.equal(s.post({ action: 'import', token: 'guess', rows: [n] }).ok, false); assert.equal(s.post('not json').ok, false);
  assert.equal(s.post(own({ issue: '<b>x' })).ok, false); assert.equal(s.post(own({ state: 'zz' })).ok, false);
  s.post(own({ website: 'spam' })); s.post(own({}, 1)); assert.equal(s.grid.length, 1);
  s.post(own({ note: '=IMPORTXML("http://x")', found: 'evil', fixed: 'evil' })); assert.match(s.cell(1, 'note'), /^ =/); assert.equal(s.cell(1, 'found'), '');
});
