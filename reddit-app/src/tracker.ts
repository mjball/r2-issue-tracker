// What the app remembers, and when it forgets. Everything lives in Reddit's own storage.
//   reports   post id -> link and facts, only after the author agreed
//   comments  post id -> id of the app's one comment there
//   guess:*   facts read from a post, kept 30 days while waiting for an answer
//   asked:*   authors invited in the last 30 days, so nobody is asked twice in a month
import { context, reddit, redis, settings, type Post } from '@devvit/web/server';
import { readPost, readReply, type Guess } from './rules.js';
import * as say from './words.js';

const MONTH = 30 * 86400, MAX_INVITES_A_DAY = 25, GIVE_UP_AFTER = 3 * 864e5, RECHECK = 200;
export type Report = Guess & { url: string; posted: string; found: string; fixed: string; happened: string; delivered: string; checked: number; missingSince?: number };
type Facts = Omit<Report, 'url' | 'posted' | 'checked' | 'missingSince'>;
export const NO_DETAILS = { found: '', fixed: '', happened: '', delivered: '' };
type T3 = `t3_${string}`; type T1 = `t1_${string}`;

// True once per key, even when Reddit delivers the same event twice.
async function first(key: string, seconds: number): Promise<boolean> {
  const n = await redis.incrBy(key, 1);
  if (n === 1) await redis.expire(key, seconds);
  return n === 1;
}

// Playtest builds have four-part versions such as 0.0.1.6. There the monthly limit is off, so one tester can post repeatedly.
export const isPlaytest = (version: string | undefined) => (version ?? '').split('.').length > 3;

// Deleted, removed, or held by a filter all count as gone.
export const isUp = (p: Post) => !!p.authorId && p.authorName !== '[deleted]' && !p.removed && !p.spam && !p.removedByCategory;

export async function getReport(postId: string): Promise<Report | null> {
  const r = await redis.hGet('reports', postId);
  return r ? JSON.parse(r) as Report : null;
}
export async function allReports(): Promise<[string, Report][]> {
  return Object.entries(await redis.hGetAll('reports') ?? {}).map(([id, r]) => [id, JSON.parse(r) as Report]);
}
const put = (postId: string, r: Report) => redis.hSet('reports', { [postId]: JSON.stringify(r) });

export async function save(post: Post, facts: Facts): Promise<void> {
  // The short link. Reddit's usual link ends in words from the title, which the app promises not to copy.
  // Same form as cleanUrl() on the website, so a post that someone also submitted by hand is recognised.
  const url = `https://reddit.com/r/${post.subredditName}/comments/${post.id.slice(3)}`.toLowerCase();
  await put(post.id, { url, posted: post.createdAt.toISOString().slice(0, 10), checked: Date.now(), ...facts });
  await rewrite(post.id, say.added(facts));
}

export async function withdraw(postId: string): Promise<void> {
  await redis.hDel('reports', [postId]);
  await rewrite(postId, say.removed());
}

// The app edits its one comment instead of adding more. A missing comment never blocks the real work.
async function rewrite(postId: string, text: string): Promise<void> {
  const id = await redis.hGet('comments', postId);
  if (!id) return;
  try { await (await reddit.getCommentById(id as T1)).edit({ text }); } catch (e) { console.error('Could not edit the comment', id, e); }
}

export async function onPost(postId: string): Promise<string> {
  if (!await settings.get<boolean>('invite')) return 'inviting is off';
  const post = await reddit.getPostById(postId as T3);
  if (!isUp(post) || post.crosspostParentId) return 'not available';
  if (post.authorId === (await reddit.getAppUser())?.id) return 'own post';
  const v = readPost(post.title, post.body ?? '', await settings.get<boolean>('needR2') !== false);
  if (!v.invite) return v.why;
  if (await getReport(postId)) return 'already added';
  if (!await first(`post:${postId}`, MONTH)) return 'already asked here';
  if (!isPlaytest(context.appVersion) && !await first(`asked:${post.authorId}`, MONTH)) return 'author asked recently';
  const day = `day:${new Date().toISOString().slice(0, 10)}`, n = await redis.incrBy(day, 1);
  if (n === 1) await redis.expire(day, 2 * 86400);
  if (n > MAX_INVITES_A_DAY) { await redis.del(`asked:${post.authorId}`); return 'daily limit'; }
  await redis.set(`guess:${postId}`, JSON.stringify(v.guess), { expiration: new Date(Date.now() + MONTH * 1000) });
  try {
    const c = await reddit.submitComment({ id: post.id, text: say.invited(v.guess), runAs: 'APP' });
    await redis.hSet('comments', { [postId]: c.id });
  } catch (e) {
    await redis.del(`guess:${postId}`, `post:${postId}`, `asked:${post.authorId}`);
    throw e;
  }
  return 'invited';
}

export async function onReply(c: { postId: string; parentId: string; body: string; authorId: string }): Promise<string> {
  const mine = await redis.hGet('comments', c.postId);
  if (!mine || c.parentId !== mine) return 'not for us';
  const reply = readReply(c.body);
  if (!reply) return 'not an answer';
  const post = await reddit.getPostById(c.postId as T3);
  if (!isUp(post)) return 'not available';
  if (post.authorId !== c.authorId) return 'not the author';
  if (reply.answer === 'no' || reply.answer === 'remove') {
    await redis.del(`guess:${c.postId}`);
    if (await getReport(c.postId)) await withdraw(c.postId);
    else await rewrite(c.postId, say.declined());
    return reply.answer;
  }
  // Keep details the author already corrected in the form.
  const old = await getReport(c.postId), stored = await redis.get(`guess:${c.postId}`);
  const known = old ?? (stored ? { ...JSON.parse(stored) as Guess, ...NO_DETAILS } : null);
  if (!known) { await rewrite(c.postId, say.expired()); return 'expired'; }
  const { issue, center, found, fixed, happened, delivered } = known;
  await save(post, { issue, center, found, fixed, happened, delivered, state: reply.state || known.state });
  return 'added';
}

// Facts go first: if Reddit's API is down, they are still gone.
export async function forget(postId: string): Promise<void> {
  await redis.hDel('reports', [postId]);
  await redis.del(`guess:${postId}`);
  const id = await redis.hGet('comments', postId);
  if (!id) return;
  await redis.hDel('comments', [postId]);
  try { await (await reddit.getCommentById(id as T1)).delete(); } catch (e) { console.error('Could not delete the comment', id, e); }
}

// Safety net for missed delete events. A lookup error alone is not proof, so the post gets three days to come back.
export async function recheck(now = Date.now()): Promise<{ checked: number; forgotten: number }> {
  const due = (await allReports()).sort((a, b) => a[1].checked - b[1].checked).slice(0, RECHECK);
  let forgotten = 0;
  for (let i = 0; i < due.length; i += 10) await Promise.all(due.slice(i, i + 10).map(async ([id, r]) => {
    let up: boolean | null = null;
    try { up = isUp(await reddit.getPostById(id as T3)); } catch {}
    const since = r.missingSince ?? now;
    if (up === false || (up === null && now - since >= GIVE_UP_AFTER)) { await forget(id); forgotten++; return; }
    // The author may have removed or changed it meanwhile, so start from what is stored now.
    const fresh = await getReport(id);
    if (!fresh) return;
    const { missingSince: _, ...rest } = fresh;
    await put(id, up ? { ...rest, checked: now } : { ...rest, checked: now, missingSince: since });
  }));
  return { checked: due.length, forgotten };
}

// The rows the website would collect, in the tracker's own column names. No usernames, no post text.
export async function exportRows() {
  return (await allReports()).map(([, r]) => ({
    url: r.url, issue: r.issue, state: r.state,
    delivery_center: r.center, issue_date: r.happened, delivery_date: r.delivered, found: r.found, fixed: r.fixed, reported_date: r.posted,
  })).sort((a, b) => b.reported_date.localeCompare(a.reported_date));
}
