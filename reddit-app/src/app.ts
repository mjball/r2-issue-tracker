import { Hono } from 'hono';
import { context, reddit, settings } from '@devvit/web/server';
import type { Form, MenuItemRequest, OnCommentCreateRequest, OnPostCreateRequest, OnPostDeleteRequest, UiResponse } from '@devvit/web/shared';
import { CENTERS, ISSUES, NAME, STATES, readPost } from './rules.js';
import { NO_DETAILS, exportRows, forget, getReport, isUp, onPost, onReply, recheck, save, withdraw } from './tracker.js';

const FOUND = ['Before handover', 'At delivery', 'After delivery'], FIXED = ['Yes', 'No', 'Waiting'];
export const app = new Hono();
type T3 = `t3_${string}`;

app.post('/internal/on/post-create', async c => {
  const { post } = await c.req.json<OnPostCreateRequest>();
  if (post?.id) console.log('New post', post.id, await onPost(post.id));
  return c.json({ status: 'ok' });
});
app.post('/internal/on/comment-create', async c => {
  const { comment, author } = await c.req.json<OnCommentCreateRequest>();
  if (comment?.postId && author?.id) {
    const r = await onReply({ postId: comment.postId, parentId: comment.parentId, body: comment.body, authorId: author.id });
    if (r !== 'not for us') console.log('Reply on', comment.postId, r);
  }
  return c.json({ status: 'ok' });
});
app.post('/internal/on/post-delete', async c => {
  const { postId } = await c.req.json<OnPostDeleteRequest>();
  await forget(postId);
  console.log('Forgot', postId);
  return c.json({ status: 'ok' });
});
app.post('/internal/recheck', async c => { console.log('Recheck', await recheck()); return c.json({}); });

const pick = (list: string[]) => list.map(v => ({ label: v, value: v }));
// Empty stays empty. Null means it is not a real date, or is still to come (a day's slack covers time zones).
const day = (v: unknown) => {
  const s = typeof v === 'string' ? v.trim() : '';
  if (!s) return '';
  const t = /^20\d\d-\d\d-\d\d$/.test(s) ? Date.parse(s) : NaN;
  return t <= Date.now() + 864e5 && new Date(t).toISOString().startsWith(s) ? s : null;
};
const one = (v: string) => v ? [v] : [];

// The author's form. Sending it is their yes, so it says exactly what becomes public.
app.post('/internal/menu/mine', async c => {
  const { targetId } = await c.req.json<MenuItemRequest>();
  const post = await reddit.getPostById(targetId as T3);
  if (!context.userId || post.authorId !== context.userId) return c.json<UiResponse>({ showToast: 'Only the person who wrote this post can add it.' });
  if (!isUp(post)) return c.json<UiResponse>({ showToast: 'This post is not public right now, so it can’t be added.' });
  const old = await getReport(post.id);
  const v = readPost(post.title, post.body ?? '', false);
  const known = old ?? { ...(v.invite ? v.guess : { issue: '', state: '', center: '' }), ...NO_DETAILS };
  const form: Form = {
    title: old ? 'Change or remove your report' : `Add your post to ${NAME}`,
    description: `${NAME} will publish a link to your post, its date, and the answers below. It will not copy your text, photos or username. Deleting your post removes it.`,
    acceptLabel: old ? 'Save' : 'Add my post',
    cancelLabel: 'Cancel',
    fields: [
      { type: 'select', name: 'issue', label: 'Issue', required: true, options: pick(ISSUES), defaultValue: one(known.issue) },
      { type: 'select', name: 'state', label: 'Your state', required: true, options: pick(STATES), defaultValue: one(known.state) },
      { type: 'select', name: 'center', label: 'Delivery center (optional)', options: pick(CENTERS), defaultValue: one(known.center) },
      { type: 'select', name: 'found', label: 'When was it found? (optional)', options: pick(FOUND), defaultValue: one(known.found) },
      { type: 'select', name: 'fixed', label: 'Is it fixed? (optional)', options: pick(FIXED), defaultValue: one(known.fixed) },
      { type: 'string', name: 'delivered', label: 'Delivery date (optional)', placeholder: 'YYYY-MM-DD', defaultValue: known.delivered },
      { type: 'string', name: 'happened', label: 'Date the issue appeared (optional)', placeholder: 'YYYY-MM-DD', defaultValue: known.happened },
      ...(old ? [{ type: 'boolean' as const, name: 'remove', label: `Remove my post from ${NAME}`, defaultValue: false }] : []),
      { type: 'string', name: 'targetId', label: 'Post', disabled: true, defaultValue: post.id },
    ],
  };
  return c.json<UiResponse>({ showForm: { name: 'report', form } });
});

app.post('/internal/form/report', async c => {
  const f = await c.req.json<Record<string, unknown>>();
  const id = context.postId ?? f.targetId;
  if (typeof id !== 'string' || !id.startsWith('t3_')) return c.json<UiResponse>({ showToast: 'That did not work. Please open the menu on your post again.' });
  const post = await reddit.getPostById(id as T3);
  if (!context.userId || post.authorId !== context.userId) return c.json<UiResponse>({ showToast: 'Only the person who wrote this post can add it.' });
  if (f.remove === true) { await withdraw(post.id); return c.json<UiResponse>({ showToast: `Removed from ${NAME}.` }); }
  if (!isUp(post)) return c.json<UiResponse>({ showToast: 'This post is not public right now, so it can’t be added.' });
  // Only answers from the lists are kept, whatever was sent.
  const val = (name: string, list: string[]) => { const v = Array.isArray(f[name]) ? f[name][0] : f[name]; return list.find(x => x === v) ?? ''; };
  const facts = { issue: val('issue', ISSUES), state: val('state', STATES), center: val('center', CENTERS), found: val('found', FOUND), fixed: val('fixed', FIXED), happened: day(f.happened), delivered: day(f.delivered) };
  if (!facts.issue || !facts.state) return c.json<UiResponse>({ showToast: 'Please choose an issue and a state.' });
  if (facts.happened === null || facts.delivered === null) return c.json<UiResponse>({ showToast: 'Please write dates like 2026-12-31, and not in the future.' });
  if (facts.issue === 'No problems') facts.found = facts.fixed = facts.happened = '';
  await save(post, { ...facts, happened: facts.happened, delivered: facts.delivered });
  return c.json<UiResponse>({ showToast: { text: 'Saved. Thank you!', appearance: 'success' } });
});

app.post('/internal/menu/test', async c => {
  const { targetId } = await c.req.json<MenuItemRequest>();
  const post = await reddit.getPostById(targetId as T3);
  const v = readPost(post.title, post.body ?? '', await settings.get<boolean>('needR2') !== false);
  return c.json<UiResponse>({ showToast: v.invite ? `Would invite: ${[v.guess.issue, v.guess.state || 'no state', v.guess.center].filter(Boolean).join(' · ')}` : `Would not invite: ${v.why}.` });
});

app.post('/internal/menu/stored', async c => {
  const rows = await exportRows(), shown = rows.slice(0, 50);
  const text = shown.map(r => [r.reported_date, r.issue, r.state || 'no state', r.delivery_center, r.url].filter(Boolean).join(' | ')).join('\n');
  return c.json<UiResponse>({ showForm: { name: 'stored', form: {
    title: 'Posts added by their authors',
    description: rows.length > shown.length ? `Showing the newest ${shown.length} of ${rows.length}.` : `${rows.length} stored.`,
    acceptLabel: 'Close',
    fields: [{ type: 'paragraph', name: 'rows', label: 'Date, issue, state, center, link', lineHeight: 12, defaultValue: text || 'Nothing yet.' }],
  } } });
});
app.post('/internal/form/stored', c => c.json<UiResponse>({}));

// For the tracker's daily job. Reddit must first approve external endpoints, and until this path is
// declared in devvit.json nothing outside Reddit can reach it. See TRY-IT.md.
app.on(['GET', 'POST'], '/external/reports', async c => c.json({ posts: await exportRows() }));
