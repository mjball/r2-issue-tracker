import test from 'node:test';
import assert from 'node:assert/strict';
import { parseForum, parseReddit, stateIn, postIssue, fetchMentions } from '../scripts/feeds.mjs';
import { parseRecalls, parseBulletins, noticeIssue } from '../scripts/notices.mjs';
const { cleanUrl } = globalThis.R2Rules;

// Invented posts in the shape of a forum RSS feed. None of this is real forum content.
const item = (n, title, body, link = `https://www.rivianforums.com/forum/threads/sample-${n}.${n}/`) =>
  `<item><title>${title}</title><pubDate>Fri, 01 Jan 2027 0${n}:00:00 +0000</pubDate><link>${link}</link><dc:creator>SampleUser</dc:creator><content:encoded><![CDATA[${body}]]></content:encoded></item>`;
const xml = `<rss><channel><title>Sample</title>${[
  item(1, 'Window fell off its track', '<p>Picked up in Denver, CO &amp; it dropped.</p>'),
  item(2, 'Anyone like the seats?', '<p>They are great.</p>'),
  item(3, 'Brake fault warning', '<blockquote>window off track</blockquote><p>Saw it in Ohio and again in Texas.</p>'),
  item(4, 'Window stuck', 'x', 'https://evil.example/a'), item(5, 'Window stuck', 'x', 'javascript:alert(1)')].join('')}</channel></rss>`;

test('forum feed keeps only the link, date, issue and state', () => {
  const m = parseForum(xml);
  assert.deepEqual(m, [
    { from: 'Rivian Forums', url: 'https://rivianforums.com/forum/threads/sample-1.1', issue: 'Windows', state: 'CO', date: '2027-01-01' },
    { from: 'Rivian Forums', url: 'https://rivianforums.com/forum/threads/sample-3.3', issue: 'Brakes', state: '', date: '2027-01-01' }]);
  assert.ok(!/SampleUser|Picked|dropped/.test(JSON.stringify(m)));
});
test('a state is used only when exactly one is named', () => {
  assert.equal(stateIn('in West Virginia'), 'WV'); assert.equal(stateIn('Ohio to Texas'), ''); assert.equal(stateIn('Portland, OR'), 'OR'); assert.equal(stateIn('this OR that, OK'), 'OK'); assert.equal(stateIn('none'), '');
});
test('chatter is not taken for a problem', () => {
  for (const t of ['Window sticker prices?', 'Best window tint shop', 'Which brakes do you prefer', 'Loving my R2']) assert.equal(postIssue(t), '', t);
});
test('Reddit links match however they were copied', () => {
  const a = 'https://reddit.com/r/rivianr2/comments/abc12';
  for (const u of ['https://www.reddit.com/r/RivianR2/comments/abc12/my_window_fell/', 'https://old.reddit.com/r/RivianR2/comments/abc12/?share_id=x', a]) assert.equal(cleanUrl(u), a);
  assert.equal(cleanUrl('https://www.reddit.com/r/RivianR2/comments/abc12/title/k9z/'), cleanUrl('https://reddit.com/r/RivianR2/comments/abc12/comment/k9z'));
  assert.notEqual(cleanUrl('https://reddit.com/r/RivianR2/comments/abc12/comment/k9z'), a);
});
test('Reddit list is checked field by field', () => {
  const ok = { url: 'https://reddit.com/r/RivianR2/comments/abc12', issue: 'Windows', state: '', issue_date: '', reported_date: '2027-01-01' };
  assert.equal(parseReddit({ posts: [ok, { ...ok, issue: '<b>' }, { ...ok, url: 'https://x.com/a' }, null] }).length, 1);
  assert.throws(() => parseReddit({}));
});
test('both feeds stay off without settings, and nothing is requested', async () => {
  const real = globalThis.fetch; let calls = 0; globalThis.fetch = () => { calls++; throw new Error('no'); };
  try { assert.deepEqual(await fetchMentions({}, [{ from: 'Reddit', url: 'x' }]), { mentions: [], failed: [] }); assert.equal(calls, 0); } finally { globalThis.fetch = real; }
});
test('deleted Reddit posts disappear; a feed that is down keeps its old posts', async () => {
  const real = globalThis.fetch, post = id => ({ from: 'Reddit', url: `https://reddit.com/r/rivianr2/comments/${id}`, issue: 'Windows', state: '', date: '2027-01-01' });
  const env = { REDDIT_FEED_URL: 'https://app.example/list', REDDIT_FEED_TOKEN: 't' }; let sent;
  try {
    globalThis.fetch = async (u, i) => { sent = i; return new Response(JSON.stringify({ posts: [{ ...post('a'), reported_date: '2027-01-01' }] })); };
    assert.deepEqual((await fetchMentions(env, [post('a'), post('b')])).mentions.map(m => m.url.at(-1)), ['a']);
    assert.equal(sent.method, 'POST'); assert.equal(sent.headers.authorization, 'Bearer t');
    globalThis.fetch = async () => new Response('', { status: 500 });
    const r = await fetchMentions(env, [post('a'), post('b')]); assert.equal(r.mentions.length, 2); assert.equal(r.failed.length, 1);
  } finally { globalThis.fetch = real; }
});
test('recalls and bulletins are read, trimmed and sorted by part', async () => {
  const f = Array(29).fill(''); Object.assign(f, { 1: '26V1', 2: 'RIVIAN', 3: 'R2', 11: '14', 15: '20260929', 19: 'Rivian Automotive, LLC (Rivian) is recalling certain 2027 R2 vehicles. A high voltage battery fastener may be loose.', 21: 'Rivian will repair it. Call FSAM-1888.' });
  const [r] = await parseRecalls([f.join('\t'), f.join('\t')]); assert.equal(r.text, 'A high voltage battery fastener may be loose. Rivian will repair it.'); assert.equal(r.issue, 'Battery & charging'); assert.equal(r.rivian_id, 'FSAM-1888');
  const b = Array(14).fill(''); Object.assign(b, { 3: 'RCA-1', 4: '20260910', 5: 'FSAM-1', 7: 'RIVIAN', 8: 'R2', 13: 'Rivian is initiating a customer satisfaction campaign for some model year 2027 R2 vehicles that have mismatched repeater lamps. Rivian is launching this campaign for customer satisfaction and to ensure the quality of Rivian vehicles.' });
  const [n] = await parseBulletins([b.join('\t')]); assert.equal(n.text, 'Some R2s have mismatched repeater lamps.'); assert.equal(noticeIssue('windshield'), 'Other');
});
