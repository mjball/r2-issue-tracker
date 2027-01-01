// Downloads NHTSA's complaint file and returns its Rivian R2 complaints as tracker rows.
import { execFileSync, spawn } from 'node:child_process';
import { createWriteStream, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import '../site/rules.js';
const { sortIssue } = globalThis.R2Rules;

const BASE = 'https://static.nhtsa.gov/odi/ffdd/cmpl/';
const LINK = 'https://www.nhtsa.gov/vehicle/2027/RIVIAN/R2';
const iso = s => /^\d{8}$/.test(s) ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6)}` : '';
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

// NHTSA puts the year in the file name, so the name changes over time. Use the most recently updated match.
export async function pickFile(now = new Date(), get = fetch) {
  const names = [0, 1].map(back => `COMPLAINTS_RECEIVED_2025-${now.getUTCFullYear() - back}.zip`);
  const found = [];
  for (const n of names) {
    const r = await get(BASE + n, { method: 'HEAD' });
    if (r.ok) found.push([Date.parse(r.headers.get('last-modified')) || 0, n]);
  }
  found.sort((a, b) => b[0] - a[0]);
  return BASE + (found[0]?.[1] ?? 'FLAT_CMPL.zip'); // the full file is larger but always there
}

// "delivered September 5, 2026" -> 2026-09-05. Only full dates, so nothing is guessed.
export function deliveredOn(text) {
  const m = /deliver(?:ed|y)(?: on)?\s+([a-z]+)\s+(\d{1,2}),?\s+(20\d\d)/i.exec(text);
  const mo = m ? MONTHS.indexOf(m[1].toLowerCase()) + 1 : 0;
  return mo ? `${m[3]}-${String(mo).padStart(2, '0')}-${m[2].padStart(2, '0')}` : '';
}

export function shorten(text, max = 260) {
  const t = text.replace(/\s+/g, ' ').trim();
  return t.length <= max ? t : t.slice(0, max).replace(/\s+\S*$/, '') + '…';
}

// Columns are fixed by https://static.nhtsa.gov/odi/ffdd/cmpl/CMPL.txt. One complaint has a line per component.
export async function parse(lines) {
  const byId = new Map();
  for await (const line of lines) {
    if (!line.includes('\tRIVIAN\t')) continue;
    const f = line.split('\t');
    if (f.length < 46 || f[3] !== 'RIVIAN' || !/^R2\b/i.test(f[4])) continue;
    const c = byId.get(f[1]) ?? { id: f[1], parts: [], text: f[19], city: f[12], state: f[13], vin11: f[14].toUpperCase(), happened: iso(f[7]), filed: iso(f[16]) };
    c.parts.push(f[11]);
    byId.set(f[1], c);
  }
  return [...byId.values()].sort((a, b) => a.filed.localeCompare(b.filed) || a.id.localeCompare(b.id)).map(c => ({
    id: 'N' + c.id, source: 'NHTSA', source_id: c.id, url: LINK, status: 'Approved',
    issue: sortIssue(c.text, c.parts.join(' | ')), state: c.state.toUpperCase(), city: c.city,
    vin11: c.vin11, issue_date: c.happened, reported_date: c.filed, delivery_date: deliveredOn(c.text),
    note: shorten(c.text),
  }));
}

export async function fetchComplaints() {
  const dir = mkdtempSync(join(tmpdir(), 'nhtsa-'));
  try {
    const url = await pickFile(), zip = join(dir, 'c.zip');
    const res = await fetch(url);
    if (!res.ok) throw new Error(`NHTSA answered ${res.status} for ${url}`);
    await pipeline(Readable.fromWeb(res.body), createWriteStream(zip));
    execFileSync('unzip', ['-tqq', zip]);
    const un = spawn('unzip', ['-p', zip], { stdio: ['ignore', 'pipe', 'inherit'] });
    const rows = await parse(createInterface({ input: un.stdout.setEncoding('utf8'), crlfDelay: Infinity }));
    return { rows, url };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
