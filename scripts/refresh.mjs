// The daily job. No AI: download, sort by fixed rules, save.
//   node scripts/refresh.mjs
// Every setting is optional. Without SHEET_URL the site shows NHTSA data only. The feeds are off without theirs.
import { readFileSync, writeFileSync } from 'node:fs';
import { fetchComplaints } from './nhtsa.mjs';
import { fetchNotices } from './notices.mjs';
import { fetchMentions } from './feeds.mjs';
import { assign, toEntries } from './build.mjs';
import '../site/rules.js';

const FILE = new URL('../site/data/reports.json', import.meta.url);
const { SHEET_URL, SHEET_TOKEN } = process.env;
let old = { entries: [], nhtsa_complaints: 0 };
try { old = JSON.parse(readFileSync(FILE, 'utf8')); } catch {}

const [{ rows: nhtsa, url }, notices] = await Promise.all([fetchComplaints(), fetchNotices()]);
// A half-empty download must not wipe the site.
if (nhtsa.length < old.nhtsa_complaints * 0.8) throw new Error(`Only ${nhtsa.length} R2 complaints, had ${old.nhtsa_complaints}. Keeping the old data.`);

if (notices.length < (old.notices?.length ?? 0) * 0.8) throw new Error(`Only ${notices.length} recalls and bulletins, had ${old.notices.length}. Keeping the old data.`);

async function sheet(init) {
  const r = await fetch(SHEET_URL, init);
  const body = await r.json().catch(() => null);
  if (!r.ok || !body?.ok) throw new Error(`The sheet answered ${r.status}: ${body?.error ?? 'not JSON'}`);
  return body;
}
let rows;
if (SHEET_URL) {
  if (!SHEET_TOKEN) throw new Error('SHEET_URL is set but SHEET_TOKEN is not.');
  const sent = await sheet({ method: 'POST', body: JSON.stringify({ action: 'import', token: SHEET_TOKEN, rows: nhtsa }) });
  console.log(`Sheet: ${sent.added} new NHTSA complaints`);
  rows = (await sheet()).rows;
} else rows = assign(nhtsa);

const entries = toEntries(rows);
// A post that is already a source of a checked report is not listed a second time as a mention.
const used = new Set(entries.flatMap(e => e.sources.map(x => globalThis.R2Rules.cleanUrl(x.url))));
const feeds = await fetchMentions(process.env, old.mentions);
const mentions = feeds.mentions.filter(m => !used.has(m.url));

writeFileSync(FILE, JSON.stringify({ checked: new Date().toISOString(), nhtsa_complaints: nhtsa.length, entries, notices, mentions }, null, 1) + '\n');
console.log(`${nhtsa.length} complaints from ${url}\n${entries.length} entries, ${entries.filter(e => e.maybe_same_as).length} possible duplicates\n${notices.length} recalls and bulletins, ${mentions.length} mentions`);
// A feed that is down never blocks the rest. GitHub shows this as a warning on the run.
for (const f of feeds.failed) console.log(`::warning::Feed problem, kept its older posts: ${f}`);
