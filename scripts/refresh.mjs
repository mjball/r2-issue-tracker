// The daily job. No AI: download, sort by fixed rules, save.
//   node scripts/refresh.mjs
// SHEET_URL and SHEET_TOKEN are optional. Without them the site shows NHTSA complaints only.
import { readFileSync, writeFileSync } from 'node:fs';
import { fetchComplaints } from './nhtsa.mjs';
import { assign, toEntries } from './build.mjs';

const FILE = new URL('../site/data/reports.json', import.meta.url);
const { SHEET_URL, SHEET_TOKEN } = process.env;
let old = { entries: [], nhtsa_complaints: 0 };
try { old = JSON.parse(readFileSync(FILE, 'utf8')); } catch {}

const { rows: nhtsa, url } = await fetchComplaints();
// A half-empty download must not wipe the site.
if (nhtsa.length < old.nhtsa_complaints * 0.8) throw new Error(`Only ${nhtsa.length} R2 complaints, had ${old.nhtsa_complaints}. Keeping the old data.`);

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
writeFileSync(FILE, JSON.stringify({ checked: new Date().toISOString(), nhtsa_complaints: nhtsa.length, entries }, null, 1) + '\n');
console.log(`${nhtsa.length} complaints from ${url}\n${entries.length} entries, ${entries.filter(e => e.maybe_same_as).length} possible duplicates`);
