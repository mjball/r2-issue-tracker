// Runs the app's real routes against Reddit's own test storage. Only the calls that post comments are faked.
import { createDevvitTest } from '@devvit/test/server/vitest';
import { reddit, redis } from '@devvit/web/server';
import { expect, vi } from 'vitest';
import { app } from '../src/app.js';
import { allReports, isPlaytest, recheck } from '../src/tracker.js';

const test = createDevvitTest({ userId: 't2_owner', username: 'owner', settings: { invite: true, needR2: true } });
const off = createDevvitTest({ userId: 't2_owner', settings: { invite: false } });
const stranger = createDevvitTest({ userId: 't2_else', settings: { invite: true, needR2: true } });

type Said = { id: string; on: string; text: string; deleted: boolean };
function world() {
  const posts = new Map<string, any>(), said: Said[] = [];
  const add = (id: string, over: object = {}) => posts.set(id, {
    id, title: 'My R2 window fell off its track', body: 'Took delivery in Denver, CO. Driver window detached.', authorId: 't2_owner', authorName: 'owner',
    subredditName: 'RivianR2', createdAt: new Date('2026-12-30T10:00:00Z'), removed: false, spam: false, ...over });
  vi.spyOn(reddit, 'getAppUser').mockResolvedValue({ id: 't2_app' } as any);
  vi.spyOn(reddit, 'getPostById').mockImplementation(async id => { const p = posts.get(id); if (!p) throw new Error(`no post ${id}`); return p; });
  vi.spyOn(reddit, 'submitComment').mockImplementation(async (o: any) => { const c = { id: `t1_bot${said.length}`, on: o.id, text: o.text, deleted: false }; said.push(c); return c as any; });
  vi.spyOn(reddit, 'getCommentById').mockImplementation(async id => { const c = said.find(x => x.id === id)!; return { edit: async (o: any) => { c.text = o.text; }, delete: async () => { c.deleted = true; } } as any; });
  return { posts, said, add };
}
const send = async (path: string, body: object) => { const r = await app.request(path, { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }); expect(r.status).toBe(200); return r.json() as Promise<any>; };
const newPost = (id: string) => send('/internal/on/post-create', { type: 'PostCreate', post: { id } });
const reply = (postId: string, body: string, who = 't2_owner', parentId = 't1_bot0') => send('/internal/on/comment-create', { type: 'CommentCreate', comment: { postId, parentId, body }, author: { id: who } });
const url = (id: string) => `https://reddit.com/r/rivianr2/comments/${id}`;
const rows = async () => (await send('/external/reports', {})).posts;

test('invite, yes, then the tracker gets a link and facts only', async () => {
  const w = world(); w.add('t3_a');
  await newPost('t3_a');
  expect(w.said).toHaveLength(1);
  expect(w.said[0]!.text).toContain('Nothing has been added');
  expect(await rows()).toEqual([]);
  await reply('t3_a', 'Yes');
  expect(await rows()).toEqual([{ url: url('a'),
    issue: 'Window separation', state: 'CO', delivery_center: 'Denver, CO', issue_date: '', delivery_date: '', found: '', fixed: '', reported_date: '2026-12-30' }]);
  expect(w.said).toHaveLength(1);
  expect(w.said[0]!.text).toContain('now listed');
  const stored = JSON.stringify(await redis.hGetAll('reports'));
  expect(stored).not.toMatch(/owner|detached|track/);
});

test('nobody else can answer, and a question is not a yes', async () => {
  const w = world(); w.add('t3_a'); await newPost('t3_a');
  await reply('t3_a', 'yes', 't2_else'); await reply('t3_a', 'yes, but who runs this?'); await reply('t3_a', 'yes', 't2_owner', 't1_other');
  expect(await rows()).toEqual([]);
});

test('no, and remove after yes', async () => {
  const w = world(); w.add('t3_a'); await newPost('t3_a');
  await reply('t3_a', 'no'); expect(w.said[0]!.text).toContain('Nothing from this post was added');
  await reply('t3_a', 'yes'); expect(await rows()).toEqual([]);
  w.add('t3_b', { authorId: 't2_two' }); await newPost('t3_b');
  await reply('t3_b', 'yes', 't2_two', 't1_bot1'); expect(await rows()).toHaveLength(1);
  await reply('t3_b', 'remove', 't2_two', 't1_bot1'); expect(await rows()).toEqual([]);
});

test('the same event twice, or a second post that month, means one invitation', async () => {
  const w = world(); w.add('t3_a'); w.add('t3_b');
  await Promise.all([newPost('t3_a'), newPost('t3_a')]); await newPost('t3_b');
  expect(w.said).toHaveLength(1);
});

test('a comment that fails to send can be tried again', async () => {
  const w = world(); w.add('t3_a');
  vi.mocked(reddit.submitComment).mockRejectedValueOnce(new Error('busy'));
  await app.request('/internal/on/post-create', { method: 'POST', body: JSON.stringify({ post: { id: 't3_a' } }) });
  await newPost('t3_a'); expect(w.said).toHaveLength(1);
});

test('deleting the post removes the report, the guess and the comment', async () => {
  const w = world(); w.add('t3_a'); await newPost('t3_a'); await reply('t3_a', 'yes');
  w.posts.delete('t3_a'); await send('/internal/on/post-delete', { type: 'PostDelete', postId: 't3_a' });
  expect(await rows()).toEqual([]); expect(w.said[0]!.deleted).toBe(true);
  expect(await redis.get('guess:t3_a')).toBeUndefined(); expect(await redis.hGet('comments', 't3_a')).toBeUndefined();
});

test('the hourly check catches missed deletions but survives an outage', async () => {
  const w = world(); for (const id of ['t3_a', 't3_b', 't3_c']) { w.add(id); await send('/internal/form/report', { targetId: id, issue: ['Brakes'], state: ['CO'] }); }
  w.posts.get('t3_a').authorName = '[deleted]'; w.posts.get('t3_b').removedByCategory = 'deleted';
  expect(await recheck()).toEqual({ checked: 3, forgotten: 2 });
  w.posts.delete('t3_c'); const now = Date.now();
  expect((await recheck(now)).forgotten).toBe(0);
  w.add('t3_c'); await recheck(now + 864e5); expect((await allReports())[0]![1].missingSince).toBeUndefined();
  w.posts.delete('t3_c'); await recheck(now + 2 * 864e5);
  expect((await recheck(now + 4 * 864e5)).forgotten).toBe(0);
  expect((await recheck(now + 5 * 864e5)).forgotten).toBe(1); expect(await rows()).toEqual([]);
});

test('the form is filled in, corrected, and a later "yes CA" keeps the corrections', async () => {
  const w = world(); w.add('t3_a'); await newPost('t3_a');
  const f = (await send('/internal/menu/mine', { targetId: 't3_a', location: 'post' })).showForm.form;
  expect(f.fields[0].defaultValue).toEqual(['Window separation']); expect(f.fields[1].defaultValue).toEqual(['CO']);
  await send('/internal/form/report', { targetId: 't3_a', issue: ['Brakes'], state: ['NV'], center: ['Made up'], found: ['At delivery'], fixed: ['No'], delivered: '2026-12-01', happened: '' });
  expect((await rows())[0]).toMatchObject({ issue: 'Brakes', state: 'NV', delivery_center: '', found: 'At delivery', fixed: 'No', delivery_date: '2026-12-01' });
  for (const bad of ['12/1/26', '2026-02-31', '2999-01-01']) expect((await send('/internal/form/report', { targetId: 't3_a', issue: ['Brakes'], state: ['NV'], happened: bad })).showToast).toMatch(/dates like/);
  await reply('t3_a', 'yes CA'); expect((await rows())[0]).toMatchObject({ issue: 'Brakes', state: 'CA', found: 'At delivery' });
  await send('/internal/form/report', { targetId: 't3_a', remove: true }); expect(await rows()).toEqual([]);
});

stranger('someone else cannot use the form on a post', async () => {
  const w = world(); w.add('t3_a');
  expect((await send('/internal/menu/mine', { targetId: 't3_a' })).showToast).toMatch(/Only the person/);
  expect((await send('/internal/form/report', { targetId: 't3_a', issue: ['Brakes'], state: ['CO'] })).showToast).toMatch(/Only the person/);
  expect(await rows()).toEqual([]);
});

off('with inviting off, the app stays silent but the moderator test and the form still work', async () => {
  const w = world(); w.add('t3_a'); await newPost('t3_a'); expect(w.said).toHaveLength(0);
  expect((await send('/internal/menu/test', { targetId: 't3_a' })).showToast).toBe('Would invite: Window separation · CO · Denver, CO');
  await send('/internal/form/report', { targetId: 't3_a', issue: ['Window separation'], state: ['CO'] }); expect(w.said).toHaveLength(0);
  expect((await send('/internal/menu/stored', {})).showForm.form.fields[0].defaultValue).toContain('Window separation | CO');
});

test('only playtest versions skip the monthly limit', () => expect([isPlaytest('0.0.1.6'), isPlaytest('0.0.1'), isPlaytest(undefined)]).toEqual([true, false, false]));
