// Automatic posts from Rivian Forums and Reddit. BOTH ARE OFF until their owners say yes.
// A feed runs only when its settings exist in the repository (Settings > Secrets and variables > Actions).
// What comes in is a "mention": a link, a date and a few facts. Never the post's text, title or author.
import { readFileSync } from 'node:fs';
import '../site/rules.js';
const { ISSUES, sortIssue, cleanUrl } = globalThis.R2Rules;

const STATES = { Alabama: 'AL', Alaska: 'AK', Arizona: 'AZ', Arkansas: 'AR', California: 'CA', Colorado: 'CO', Connecticut: 'CT', Delaware: 'DE', Florida: 'FL', Georgia: 'GA', Hawaii: 'HI', Idaho: 'ID', Illinois: 'IL', Indiana: 'IN', Iowa: 'IA', Kansas: 'KS', Kentucky: 'KY', Louisiana: 'LA', Maine: 'ME', Maryland: 'MD', Massachusetts: 'MA', Michigan: 'MI', Minnesota: 'MN', Mississippi: 'MS', Missouri: 'MO', Montana: 'MT', Nebraska: 'NE', Nevada: 'NV', 'New Hampshire': 'NH', 'New Jersey': 'NJ', 'New Mexico': 'NM', 'New York': 'NY', 'North Carolina': 'NC', 'North Dakota': 'ND', Ohio: 'OH', Oklahoma: 'OK', Oregon: 'OR', Pennsylvania: 'PA', 'Rhode Island': 'RI', 'South Carolina': 'SC', 'South Dakota': 'SD', Tennessee: 'TN', Texas: 'TX', Utah: 'UT', Vermont: 'VT', Virginia: 'VA', Washington: 'WA', 'West Virginia': 'WV', Wisconsin: 'WI', Wyoming: 'WY' };

// Everyday words for each issue. Posts have no component list, so these do the sorting. First match wins.
const WORDS = [
  ['Windows', /\bwindows?\b(?!.{0,12}(sticker|tint))[^.!?]{0,60}\b(track|fell|fall|drop|stuck|regulator|detach|broke|issue|problem|won.?t)|(track|regulator|broken|stuck)[^.!?]{0,30}\bwindow/i],
  ['Brakes', /\b(brakes?|braking|abs)\b[^.!?]{0,60}\b(fail|fault|error|warning|malfunction|not work|stopped work|spongy|issue)/i],
  ['Airbags & seatbelts', /\b(air ?bag|seat ?belt)/i],
  ['Charge port door', /charge (port )?door/i],
  ['Battery & charging', /\b(won.?t|not|stopped|fail\w*)\b[^.!?]{0,20}\bcharg|\b(hv|high.voltage|12v) battery\b[^.!?]{0,40}(error|fault|fail|dead|replac)/i],
  ['AC & heating', /\b(thermal (system )?fault|no heat|heat pump|a\/c|air condition\w*|compressor)\b/i],
  ['Electrical & shutdowns', /\b(bricked|shut ?down|went dark|stuck in park|towed|flatbed)/i],
  ['Driver assistance & cameras', /\b(autonomy|lane (keep|change)|blind.?spot|cameras?)\b[^.!?]{0,50}\b(fog|fail|fault|error|issue|not work|swerv)/i],
  ['Paint & body', /\b(paint|panel gap|misalign\w*|scratch\w*|dent)\b/i],
  ['Doors & locks', /\b(door|liftgate|frunk|key fob|fob)\b[^.!?]{0,40}\b(stuck|won.?t|fail|handle|latch|issue)/i],
  ['Steering & suspension', /\b(steering|suspension|strut|damper|clunk\w*)\b/i],
  ['Lights, wipers & visibility', /\b(wipers?|headlights?)\b[^.!?]{0,40}\b(not work|fail|stuck|issue)/i],
  ['Noises & rattles', /\b(rattl\w*|creak\w*|squeak\w*|rumbl\w*|clicking)\b/i],
];
export function postIssue(text) {
  const t = sortIssue(text, '');
  return t !== 'Other' ? t : WORDS.find(w => w[1].test(text))?.[0] ?? '';
}

const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const point = n => n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
const decode = s => s.replace(/&(?:#(\d+)|#x([0-9a-f]+)|(\w+));/gi, (all, d, h, n) => d ? point(+d) : h ? point(parseInt(h, 16)) : NAMED[n.toLowerCase()] ?? all);
const tag = (xml, name) => { const m = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i').exec(xml); return m ? decode(m[1].replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, '$1')) : ''; };
const words = html => decode(html.replace(/<blockquote[\s\S]*?<\/blockquote>/gi, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

// A state counts only when exactly one is named, so "drove from Ohio to Texas" stays blank.
export function stateIn(text) {
  const t = text.replace(/Washington,? D\.?C\.?/gi, ' ');
  const hit = new Set(Object.entries(STATES).filter(([n]) => new RegExp(`\\b${n}\\b`).test(n === 'Virginia' ? t.replace(/West Virginia/g, ' ') : t)).map(x => x[1]));
  for (const m of t.matchAll(/,\s([A-Z]{2})\b/g)) if (Object.values(STATES).includes(m[1])) hit.add(m[1]);
  return hit.size === 1 ? [...hit][0] : '';
}

export function parseForum(xml) {
  return [...xml.matchAll(/<item[\s>][\s\S]*?<\/item>/gi)].flatMap(([item]) => {
    const text = `${tag(item, 'title')}. ${words(tag(item, 'content:encoded') || tag(item, 'description'))}`;
    const url = cleanUrl(tag(item, 'link').trim()), when = new Date(tag(item, 'pubDate')), issue = postIssue(text);
    if (!url || !issue || isNaN(when) || !/^https:\/\/rivianforums\.com\//.test(url)) return [];
    return [{ from: 'Rivian Forums', url, issue, state: stateIn(text), date: when.toISOString().slice(0, 10) }];
  });
}

const DATE = /^20\d\d-\d\d-\d\d$/;
export function parseReddit(body) {
  if (!Array.isArray(body?.posts)) throw new Error('The Reddit app did not send a list.');
  return body.posts.flatMap(p => {
    const url = cleanUrl(p?.url);
    if (!/^https:\/\/reddit\.com\/r\/\w+\/comments\//.test(url) || !ISSUES.includes(p.issue)) return [];
    const date = [p.issue_date, p.reported_date].find(d => DATE.test(d)) ?? '';
    return [{ from: 'Reddit', url, issue: p.issue, state: /^[A-Z]{2}$/.test(p.state) ? p.state : '', date }];
  });
}

async function ask(url, init) {
  if (!url.startsWith('https://')) throw new Error('A feed address must start with https://');
  const r = await fetch(url, { ...init, redirect: 'error', signal: AbortSignal.timeout(30_000) });
  if (!r.ok) throw new Error(`answered ${r.status}`);
  return r;
}

// `old` is what the site already shows. The forum feed lists only recent threads, so older ones are kept.
// Reddit always sends its full list, so anything missing was deleted there and is dropped here too.
export async function fetchMentions(env, old = []) {
  const kept = from => old.filter(m => m.from === from), out = [], failed = [];
  // Links in site/data/removed.txt (one per line) are never shown, for anyone who asks to be taken off.
  const gone = new Set(readFileSync(new URL('../site/data/removed.txt', import.meta.url), 'utf8').split('\n').map(cleanUrl).filter(Boolean));
  if (env.FORUM_FEED_URL) {
    try { out.push(...parseForum(await (await ask(env.FORUM_FEED_URL)).text())); } catch (e) { failed.push('Rivian Forums ' + e.message); }
    out.push(...kept('Rivian Forums'));
  }
  if (env.REDDIT_FEED_URL) {
    const init = { method: 'POST', body: '{}', headers: { 'content-type': 'application/json', authorization: `Bearer ${env.REDDIT_FEED_TOKEN}` } };
    try { out.push(...parseReddit(await (await ask(env.REDDIT_FEED_URL, init)).json())); } catch (e) { failed.push('Reddit ' + e.message); out.push(...kept('Reddit')); }
  }
  const seen = new Set();
  const mentions = out.filter(m => !gone.has(m.url) && !seen.has(m.url) && seen.add(m.url)).sort((a, b) => b.date.localeCompare(a.date));
  return { mentions, failed };
}
