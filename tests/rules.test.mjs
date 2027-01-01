import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse, pickFile, deliveredOn } from '../scripts/nhtsa.mjs';
import { assign, correct, readStarting, toEntries } from '../scripts/build.mjs';
const { sortIssue, vinRange, cleanUrl, matchReport } = globalThis.R2Rules;
const read = p => readFileSync(new URL(p, import.meta.url), 'utf8');

test('the sheet uses the same rules as the site', () => assert.equal(read('../sheet/Rules.gs'), read('../site/rules.js')));

test('VIN digits become a range only', () => {
  assert.equal(vinRange('023456'), '23,000s'); assert.equal(vinRange('000123'), 'Under 1,000');
  assert.equal(vinRange('23456'), ''); assert.equal(vinRange('abc123'), '');
});

test('links to the same post are recognised, unsafe ones refused', () => {
  const a = cleanUrl('https://www.reddit.com/r/RivianR2/comments/abc/title/?utm_source=x');
  assert.equal(a, cleanUrl('https://old.reddit.com/r/RivianR2/comments/abc/title'));
  assert.notEqual(cleanUrl('https://rivianforums.com/t/1#post-5'), cleanUrl('https://rivianforums.com/t/1#post-6'));
  for (const bad of ['javascript:alert(1)', 'http://x.com/a', 'https://a@evil.com/', 'https://x.com/"><script>']) assert.equal(cleanUrl(bad), '');
});

test('NHTSA wording is sorted into plain issues', () => {
  assert.equal(sortIssue('The front passenger door window became detached from its track mechanism', 'VISIBILITY/WIPER'), 'Window separation');
  assert.equal(sortIssue('my vehicle began accelerating unintentionally', 'SERVICE BRAKES'), 'Unintended acceleration');
  assert.equal(sortIssue('ABS stopped working', 'SERVICE BRAKES'), 'Brakes');
  assert.equal(sortIssue('The windshield cracked and fell', 'VISIBILITY'), 'Lights, wipers & visibility');
});

const line = (id, comp, over = {}) => { const f = Array(51).fill(''); Object.assign(f, { 1: id, 3: 'RIVIAN', 4: 'R2', 5: '2027', 7: '20261210', 11: comp, 12: 'Westminster', 13: 'CO', 14: '7PD2EAABXVN', 16: '20261211', 19: 'window came off its track' }, over); return f.join('\t'); };
test('a complaint listed under several components is one row, and other cars are ignored', async () => {
  const rows = await parse([line('1', 'BRAKES'), line('1', 'STEERING'), line('2', 'X', { 4: 'R1S' }), line('3', 'X', { 3: 'FORD' })]);
  assert.equal(rows.length, 1); assert.equal(rows[0].issue, 'Window separation'); assert.equal(rows[0].issue_date, '2026-12-10');
});

test('the newest NHTSA file is used when the name changes with the year', async () => {
  const at = m => async u => ({ ok: u in m, headers: new Headers({ 'last-modified': m[u] ?? '' }) });
  const stem = 'cmpl/COMPLAINTS_RECEIVED_2025-', b = 'https://static.nhtsa.gov/odi/ffdd/' + stem, now = new Date('2027-02-01');
  const last = at({ [b + '2026.zip']: 'Thu, 31 Dec 2026 09:00:00 GMT' });
  assert.equal(await pickFile(stem, 'cmpl/FLAT_CMPL.zip', new Date('2027-01-05'), last), b + '2026.zip');
  assert.match(await pickFile(stem, 'cmpl/FLAT_CMPL.zip', now, last), /FLAT_CMPL\.zip$/); // a file NHTSA stopped updating is not trusted
  assert.equal(await pickFile(stem, 'cmpl/FLAT_CMPL.zip', now, at({ [b + '2026.zip']: 'Thu, 31 Dec 2026 09:00:00 GMT', [b + '2027.zip']: 'Mon, 01 Feb 2027 09:00:00 GMT' })), b + '2027.zip');
  assert.match(await pickFile(stem, 'cmpl/FLAT_CMPL.zip', now, at({})), /FLAT_CMPL\.zip$/);
});

test('delivery dates are read only when written in full', () => {
  assert.equal(deliveredOn('R2, delivered September 5, 2026.'), '2026-09-05'); assert.equal(deliveredOn('delivered last week'), '');
});

const asheville = [
  { id: 'N11768472', source: 'NHTSA', source_id: '11768472', status: 'Approved', issue: 'Unintended acceleration', state: 'NC', city: 'Asheville', vin11: '7PD2EAAB8VN', issue_date: '2026-09-07' },
  { id: 'N11767515', source: 'NHTSA', source_id: '11767515', status: 'Approved', issue: 'Unintended acceleration', state: 'NC', city: 'Asheville', vin11: '7PD2EAAB8VN', issue_date: '2026-09-14' }];
test('Asheville: two likely-same complaints are flagged, not merged', () => {
  const e = toEntries(assign(asheville));
  assert.equal(e.length, 2); assert.equal(e.filter(x => x.maybe_same_as).length, 1);
});

const window_ = { id: 'N11784687', entry: 'N11784687', source: 'NHTSA', source_id: '11784687', status: 'Approved', issue: 'Window separation', state: 'CO', city: 'Westminster', vin11: '7PD2EAABXVN', issue_date: '2026-12-10' };
test('Colorado window: owner who gives the complaint number joins it; without it, flagged', () => {
  const own = { id: 'R1', source: 'Owner', issue: 'Window separation', state: 'CO', issue_date: '2026-12-11' };
  assert.equal(matchReport({ ...own, nhtsa_id: '11784687' }, [window_]).kind, 'merge');
  assert.equal(matchReport(own, [window_]).kind, 'flag');
  assert.equal(matchReport({ ...own, state: 'GA' }, [window_]).kind, 'new');
  assert.equal(matchReport({ ...own, issue: 'Brakes' }, [window_]).kind, 'new');
});

test('rising needs three recent reports and a doubling', () => {
  const e = (issue, issue_date, state = 'CO') => ({ issue, issue_date, state }), { rising } = globalThis.R2Rules;
  const r = rising([e('Brakes', '2026-12-20'), e('Brakes', '2026-12-22', 'TX'), e('Brakes', '2026-12-26'), e('Brakes', '2026-11-20'),
    e('Window separation', '2026-12-20'), e('Window separation', '2026-12-21'), e('Other', ''), e('Other', '2027-02-01')], '2027-01-01T05:00:00Z');
  assert.deepEqual(r, [{ issue: 'Brakes', now: 3, before: 1, states: ['CO', 'TX'] }]);
});

test('starting reports are checked before they are used', () => {
  const ok = { id: 'evxl-1', source: 'News', url: 'https://evxl.co/a/', issue: 'Panel gaps & alignment', part: 'Hood', reported_date: '2026-12-01', vin_range: '23,000s' };
  const [e] = toEntries(assign(readStarting([ok]))); assert.equal(e.part, 'Hood'); assert.equal(e.vin_range, '23,000s');
  assert.equal(toEntries(assign(readStarting([ok, { ...ok, id: 'evxl-2' }]))).length, 2); // one article can describe two cars
  assert.throws(() => readStarting([ok, ok]));
  for (const over of [{ id: '' }, { source: 'NHTSA' }, { url: 'x' }, { issue: 'Windows' }, { part: 'Flux' }, { reported_date: '' }, { vin_range: '23456' }, { state: 'Ohio' }, { note: 'x'.repeat(281) }]) assert.throws(() => readStarting([{ ...ok, ...over }]));
});
test('the starting reports in this repository are valid', () => readStarting(JSON.parse(read('../data/starting-reports.json'))));
test('build problems in plain words are told apart', () => {
  assert.equal(sortIssue('hood misaligned with uneven gaps', ''), 'Panel gaps & alignment'); assert.equal(sortIssue('arrived with a scratched bumper', ''), 'Scuffs, scratches & dents'); assert.equal(sortIssue('water leak at the tailgate', ''), 'Water leaks');
});
test('when a problem showed up comes from the report, then the dates, else it is not known', () => {
  const { timing } = globalThis.R2Rules, d = (issue_date, found = '') => timing({ found, issue_date, delivery_date: '2026-12-01' });
  assert.equal(d('2026-12-08'), 'First week'); assert.equal(d('2026-12-09'), 'Later'); assert.equal(d('2026-11-30'), 'Not known'); assert.equal(d(''), 'Not known');
  assert.equal(d('2026-12-20', 'At delivery'), 'At delivery'); assert.equal(d('2026-12-02', 'After delivery'), 'First week');
});
test('one complaint can hold several problems, and the corrections file is valid', () => {
  const rows = correct([{ id: 'N11778999', source: 'NHTSA', source_id: '11778999', status: 'Approved', issue: 'Electrical & shutdowns', state: 'CA' }], JSON.parse(read('../data/corrections.json')));
  assert.equal(toEntries(assign([...rows, ...rows])).length, 4); assert.throws(() => correct([{ source_id: '1' }], { 1: { set: { issue: 'Nope' } } }));
});
test('several problems on one car count as one car', () => {
  const p = (id, issue, car) => ({ id, car, source: 'News', url: 'https://x.com/a', issue, reported_date: '2026-12-01' });
  const e = toEntries(assign(readStarting([p('aaa', 'Seats', 'one-car'), p('bbb', 'Brakes', 'one-car'), p('ccc', 'Brakes')]))); assert.equal(e.length, 3); assert.equal(new Set(e.map(x => x.car)).size, 2);
  const j = toEntries([{ id: 'A', entry: 'A', car: 'x', source: 'Owner', status: 'Approved', issue: 'Seats' }, { id: 'B', entry: 'A', car: 'y', source: 'NHTSA', status: 'Approved', issue: 'Seats' }, { id: 'C', entry: 'C', car: 'y', source: 'NHTSA', status: 'Approved', issue: 'Brakes' }].map(r => ({ reported_date: '', ...r })));
  assert.equal(j.length, 2); assert.equal(j[0].car, j[1].car); // a merged entry ties both cars together
});
